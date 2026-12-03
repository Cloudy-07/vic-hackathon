import { Router } from 'express';
import multer from 'multer';
import { COLLECTIONS, STREAM_TOPICS } from '../config/constants';
import { AuthedRequest, requireAuth, requireSynapseReady } from '../middleware/auth';
import { chatWithMentorTwin, matchTopMentors } from '../services/ai.service';
import { buildMentorWeeklySchedule } from '../services/schedule.service';
import { getSynapseClient } from '../synapse/client';
import { getOnlineMentorIds, isMentorOnline, uploadMentorFileToOcs } from '../synapse/helpers';
import { sendAppNotification } from '../synapse/notifications';
import { publishRealtimeEvent } from '../synapse/realtime';
import {
  BookingDoc,
  KnowledgeChunkDoc,
  MentorApplicationDoc,
  MentorFileRef,
  ReviewDoc,
  UserDoc,
  toPublicUser,
} from '../types/models';
import { newId, verifySessionToken } from '../utils/crypto';
import { extractTextFromUpload, getDocOrNull, listAllDocs, saveDoc } from '../utils/documents';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

router.use(requireSynapseReady);

// GET /api/mentors/public-overview — Public stats & featured mentors for the Landing Page
router.get('/public-overview', async (_req, res) => {
  try {
    const [allUsersWrap, allReviewsWrap, allBookingsWrap, allSosWrap] = await Promise.all([
      listAllDocs<UserDoc>(COLLECTIONS.USERS),
      listAllDocs<ReviewDoc>(COLLECTIONS.REVIEWS),
      listAllDocs<{ status?: string }>(COLLECTIONS.BOOKINGS),
      listAllDocs<{ status?: string }>(COLLECTIONS.SOS_TICKETS),
    ]);

    const users = allUsersWrap.map((w) => w.data);
    const approvedMentors = users.filter((u) => u.approvalStatus === 'APPROVED');
    const reviews = allReviewsWrap
      .map((w) => w.data)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const onlineSet = await getOnlineMentorIds();

    const totalSessions =
      approvedMentors.reduce((sum, m) => sum + (m.sessionsCompleted || 0) + (m.sosResolved || 0), 0) ||
      allBookingsWrap.filter((b) => b.data.status === 'COMPLETED').length +
        allSosWrap.filter((s) => s.data.status === 'RESOLVED').length;

    const avgRating =
      approvedMentors.length > 0
        ? Number(
            (
              approvedMentors.reduce((sum, m) => sum + (m.ratingAvg || 5), 0) / approvedMentors.length
            ).toFixed(2)
          )
        : 5.0;

    const featuredMentors = [...approvedMentors]
      .sort((a, b) => (b.ratingAvg || 5) - (a.ratingAvg || 5) || (b.sessionsCompleted || 0) - (a.sessionsCompleted || 0))
      .slice(0, 6)
      .map((m) => toPublicUser(m, onlineSet.has(m.id)));

    const mentorNameMap = new Map(approvedMentors.map((m) => [m.id, m.fullName]));

    res.json({
      stats: {
        mentorCount: approvedMentors.length,
        memberCount: users.filter((u) => u.role !== 'ADMIN').length,
        sessionsCompleted: totalSessions,
        avgRating,
        onlineMentorsCount: approvedMentors.filter((m) => onlineSet.has(m.id)).length,
      },
      featuredMentors,
      recentReviews: reviews.slice(0, 4).map((r) => ({
        ...r,
        mentorName: mentorNameMap.get(r.mentorId) || 'Mentor Unimentor',
      })),
    });
  } catch (err) {
    res.status(500).json({ error: 'PUBLIC_OVERVIEW_FAILED', message: (err as Error).message });
  }
});

// GET /api/mentors — list all approved mentors with live Faststore online status
router.get('/', async (req, res) => {
  try {
    const major = typeof req.query.major === 'string' ? req.query.major.trim().toUpperCase() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const allUsers = (await listAllDocs<UserDoc>(COLLECTIONS.USERS)).map((w) => w.data);
    let mentors = allUsers.filter((u) => u.approvalStatus === 'APPROVED');

    if (major) {
      mentors = mentors.filter((m) => m.majorCode === major);
    }
    if (q) {
      mentors = mentors.filter((m) => {
        const hay = `${m.fullName} ${m.studentId} ${m.majorCode} ${m.majorName} ${m.headline} ${(m.skills || []).join(' ')} ${m.bio}`.toLowerCase();
        return hay.includes(q);
      });
    }

    // Read online presence keys from Synapse Faststore
    const onlineSet = await getOnlineMentorIds();

    mentors.sort((a, b) => {
      const onlineDiff = Number(onlineSet.has(b.id)) - Number(onlineSet.has(a.id));
      if (onlineDiff !== 0) return onlineDiff;
      return (b.sessionsCompleted || 0) - (a.sessionsCompleted || 0);
    });

    res.json({
      mentors: mentors.map((m) => toPublicUser(m, onlineSet.has(m.id))),
      onlineCount: mentors.filter((m) => onlineSet.has(m.id)).length,
    });
  } catch (err) {
    res.status(500).json({ error: 'LIST_MENTORS_FAILED', message: (err as Error).message });
  }
});

// POST /api/mentors/match — Feature B1: AI Matching (Natural language -> Top 3 Mentors + reason + 3 sample questions)
router.post('/match', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const query = String(req.body?.query || '').trim();
    const major = typeof req.body?.major === 'string' ? req.body.major.trim().toUpperCase() : undefined;

    if (query.length < 4) {
      res.status(400).json({
        error: 'QUERY_TOO_SHORT',
        message: 'Hãy mô tả nhu cầu học tập hoặc khó khăn của bạn (tối thiểu 4 ký tự).',
      });
      return;
    }

    const result = await matchTopMentors(query, major || undefined);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'AI_MATCH_FAILED', message: (err as Error).message });
  }
});

// GET /api/mentors/my-application — Current user's latest Mentor application & Admin review note
router.get('/my-application', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const apps = (await listAllDocs<MentorApplicationDoc>(COLLECTIONS.MENTOR_APPLICATIONS))
      .map((w) => w.data)
      .filter((a) => a.userId === req.user!.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ application: apps[0] || null });
  } catch (err) {
    res.status(500).json({ error: 'GET_APPLICATION_FAILED', message: (err as Error).message });
  }
});

// POST /api/mentors/apply — Mentee submits Mentor application with optional CV/study notes file (SynapseOCS + Human Task)
router.post('/apply', requireAuth, upload.single('knowledgeFile'), async (req: AuthedRequest, res) => {
  try {
    const user = req.userDoc!;
    if (user.approvalStatus === 'APPROVED') {
      res.status(400).json({ error: 'ALREADY_MENTOR', message: 'Tài khoản của bạn đã là Mentor chính thức rồi!' });
      return;
    }

    const existingApps = (await listAllDocs<MentorApplicationDoc>(COLLECTIONS.MENTOR_APPLICATIONS))
      .map((w) => w.data)
      .filter((a) => a.userId === user.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const activePending = existingApps.find((a) => a.status === 'PENDING');
    if (activePending) {
      res.status(409).json({
        error: 'APPLICATION_PENDING',
        message: 'Hồ sơ đăng ký cố vấn của bạn hiện đang chờ Ban quản trị thẩm định. Vui lòng chờ kết quả phê duyệt.',
        application: activePending,
      });
      return;
    }

    const headline = String(req.body?.headline || '').trim();
    const experience = String(req.body?.experience || '').trim();
    const knowledgeNotes = String(req.body?.knowledgeNotes || '').trim();
    const rawSkills = req.body?.skills;

    const skills: string[] = Array.isArray(rawSkills)
      ? rawSkills.map((s) => String(s).trim()).filter(Boolean)
      : String(rawSkills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    if (!headline || skills.length === 0 || !experience) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập Chức danh nổi bật, ít nhất 1 Kỹ năng chuyên môn và Kinh nghiệm.',
      });
      return;
    }

    const cvFiles: MentorFileRef[] = [];
    let extractedFileText = '';

    if (req.file) {
      const isPdf =
        req.file.originalname.toLowerCase().endsWith('.pdf') || req.file.mimetype === 'application/pdf';
      if (!isPdf) {
        res.status(400).json({
          error: 'INVALID_FILE_FORMAT',
          message: 'Tài liệu CV / ghi chú học tập đính kèm phải đúng định dạng chuẩn PDF (.pdf).',
        });
        return;
      }
      const uploaded = await uploadMentorFileToOcs(user.id, req.file);
      cvFiles.push(uploaded);
      extractedFileText = extractTextFromUpload(req.file.buffer, req.file.originalname, uploaded.contentType);
    }

    const combinedKnowledge = [
      knowledgeNotes,
      extractedFileText ? `\n--- Trích xuất từ tệp ${req.file?.originalname} ---\n${extractedFileText}` : '',
    ]
      .filter(Boolean)
      .join('\n')
      .trim();

    if (combinedKnowledge.length < 20) {
      res.status(400).json({
        error: 'KNOWLEDGE_REQUIRED',
        message:
          'Vui lòng nhập ghi chú học tập/FAQ hoặc tải lên tệp CV/tài liệu chuẩn định dạng PDF (.pdf) để huấn luyện Mentor AI Twin 24/7.',
      });
      return;
    }

    const now = new Date().toISOString();
    const appId = newId('app');

    // Create durable SynapseFlow Human Task for Admin approval audit
    let humanTaskId: string | undefined;
    try {
      const task = (await getSynapseClient().workflow.createHumanTask({
        title: `Duyệt hồ sơ Mentor: ${user.fullName} (${user.studentId})`,
        description: `Ngành ${user.majorName} · Kỹ năng: ${skills.join(', ')}`,
        assignee: 'admin@unimentor.edu.vn',
        payload: { applicationId: appId, userId: user.id, studentId: user.studentId },
      })) as { id?: string; task?: { id?: string } };
      humanTaskId = task?.id || task?.task?.id;
    } catch {
      // Non-fatal if human task endpoint restricted
    }

    const application: MentorApplicationDoc = {
      id: appId,
      userId: user.id,
      userName: user.fullName,
      userEmail: user.email,
      studentId: user.studentId,
      cohort: user.cohort,
      majorCode: user.majorCode,
      majorName: user.majorName,
      headline,
      skills: skills.slice(0, 12),
      experience,
      knowledgeText: combinedKnowledge,
      cvFiles,
      status: 'PENDING',
      reviewNote: '',
      humanTaskId,
      createdAt: now,
      updatedAt: now,
    };

    await saveDoc(COLLECTIONS.MENTOR_APPLICATIONS, appId, application as unknown as Record<string, unknown>);

    const updatedUser: UserDoc = {
      ...user,
      approvalStatus: 'PENDING',
      headline,
      skills: skills.slice(0, 12),
      experience,
      cvFiles: [...(user.cvFiles || []), ...cvFiles],
      updatedAt: now,
    };
    await saveDoc(COLLECTIONS.USERS, user.id, updatedUser as unknown as Record<string, unknown>);

    // Notify Admins
    const allUsers = (await listAllDocs<UserDoc>(COLLECTIONS.USERS)).map((w) => w.data);
    const admins = allUsers.filter((u) => u.role === 'ADMIN');
    for (const admin of admins) {
      await sendAppNotification({
        userId: admin.id,
        recipientEmail: admin.email,
        type: 'APPROVAL',
        title: `Hồ sơ đăng ký Mentor mới: ${user.fullName} (${user.studentId})`,
        body: `Chuyên môn: ${skills.slice(0, 4).join(', ')}. Truy cập trang Quản trị để thẩm định hồ sơ.`,
        link: '/admin',
      });
    }

    await publishRealtimeEvent(STREAM_TOPICS.NOTIFICATION, 'MENTOR_APPLICATION_NEW', application, {
      key: appId,
      targetUserIds: admins.map((a) => a.id),
    });

    res.status(201).json({
      application,
      user: toPublicUser(updatedUser),
    });
  } catch (err) {
    res.status(500).json({ error: 'APPLY_MENTOR_FAILED', message: (err as Error).message });
  }
});

function getOptionalViewerId(req: AuthedRequest): string | undefined {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!bearer) return undefined;
  return verifySessionToken(bearer)?.sub;
}

// GET /api/mentors/:id/schedule?weekOffset=0 — Mentor's weekly availability derived from Google Calendar busy blocks
router.get('/:id/schedule', async (req: AuthedRequest, res) => {
  try {
    const weekOffset = Math.max(0, Math.min(8, Number(req.query.weekOffset || 0) || 0));
    const wrapped = await getDocOrNull<UserDoc>(COLLECTIONS.USERS, String(req.params.id));
    if (!wrapped?.data || wrapped.data.approvalStatus !== 'APPROVED') {
      res.status(404).json({ error: 'MENTOR_NOT_FOUND', message: 'Không tìm thấy hồ sơ Mentor này.' });
      return;
    }
    const mentor = wrapped.data;
    const viewerUserId = getOptionalViewerId(req);
    const allBookings = (await listAllDocs<BookingDoc>(COLLECTIONS.BOOKINGS)).map((w) => w.data);
    const mentorBookings = allBookings.filter((b) => b.mentorId === mentor.id);
    const ownAsMenteeBookings =
      viewerUserId === mentor.id ? allBookings.filter((b) => b.menteeId === mentor.id) : undefined;

    const schedule = buildMentorWeeklySchedule(mentor, mentorBookings, weekOffset, new Date(), {
      viewerUserId,
      ownAsMenteeBookings,
    });
    const myBookingsWithMentor = viewerUserId
      ? mentorBookings
          .filter((b) => b.menteeId === viewerUserId && b.status !== 'REJECTED')
          .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))
      : [];

    res.json({ schedule, myBookingsWithMentor });
  } catch (err) {
    res.status(500).json({ error: 'GET_MENTOR_SCHEDULE_FAILED', message: (err as Error).message });
  }
});

// GET /api/mentors/:id — Mentor full detail + weekly schedule + available slots + reviews + knowledge chunks count
router.get('/:id', async (req: AuthedRequest, res) => {
  try {
    const wrapped = await getDocOrNull<UserDoc>(COLLECTIONS.USERS, String(req.params.id));
    if (!wrapped?.data || wrapped.data.approvalStatus !== 'APPROVED') {
      res.status(404).json({ error: 'MENTOR_NOT_FOUND', message: 'Không tìm thấy hồ sơ Mentor này.' });
      return;
    }

    const mentor = wrapped.data;
    const viewerUserId = getOptionalViewerId(req);
    const weekOffset = Math.max(0, Math.min(8, Number(req.query.weekOffset || 0) || 0));
    const isOnline = await isMentorOnline(mentor.id);

    const [allBookings, allReviews, allChunks] = await Promise.all([
      listAllDocs<BookingDoc>(COLLECTIONS.BOOKINGS),
      listAllDocs<ReviewDoc>(COLLECTIONS.REVIEWS),
      listAllDocs<KnowledgeChunkDoc>(COLLECTIONS.KNOWLEDGE_CHUNKS),
    ]);

    const bookingDocs = allBookings.map((w) => w.data);
    const mentorBookings = bookingDocs.filter((b) => b.mentorId === mentor.id);
    const ownAsMenteeBookings =
      viewerUserId === mentor.id ? bookingDocs.filter((b) => b.menteeId === mentor.id) : undefined;

    const weeklySchedule = buildMentorWeeklySchedule(mentor, mentorBookings, weekOffset, new Date(), {
      viewerUserId,
      ownAsMenteeBookings,
    });
    // If current week has few remaining slots (e.g. Sunday evening), automatically include next week's available slots too
    const nextWeekSchedule = buildMentorWeeklySchedule(mentor, mentorBookings, weekOffset + 1, new Date(), {
      viewerUserId,
      ownAsMenteeBookings,
    });
    const slots = [...weeklySchedule.availableSlots, ...nextWeekSchedule.availableSlots];
    const myBookingsWithMentor = viewerUserId
      ? mentorBookings
          .filter((b) => b.menteeId === viewerUserId && b.status !== 'REJECTED')
          .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))
      : [];

    const reviews = allReviews
      .map((w) => w.data)
      .filter((r) => r.mentorId === mentor.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const mentorChunks = allChunks.map((w) => w.data).filter((c) => c.mentorId === mentor.id);
    const knowledgeSources = Array.from(new Set(mentorChunks.map((c) => c.sourceName)));

    res.json({
      mentor: toPublicUser(mentor, isOnline),
      weeklySchedule,
      slots,
      myBookingsWithMentor,
      reviews,
      aiTwinMeta: {
        chunksCount: mentorChunks.length,
        sources: knowledgeSources,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'GET_MENTOR_FAILED', message: (err as Error).message });
  }
});

// GET /api/mentors/:id/twin/history — Current mentee's chat history with this Mentor's AI Twin
router.get('/:id/twin/history', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const threadId = `twin_${req.params.id}_${req.user!.id}`;
    const doc = await getDocOrNull<{
      id: string;
      mentorId: string;
      menteeId: string;
      messages: Array<{
        id: string;
        role: 'user' | 'assistant';
        content: string;
        citations?: Array<{ sourceName: string; excerpt: string; similarity?: number }>;
        needsHumanMentor?: boolean;
        escalationReason?: string;
        createdAt: string;
      }>;
    }>(COLLECTIONS.AI_TWIN_CHATS, threadId);

    res.json({ messages: doc?.data?.messages || [] });
  } catch (err) {
    res.status(500).json({ error: 'TWIN_HISTORY_FAILED', message: (err as Error).message });
  }
});

// POST /api/mentors/:id/twin/chat — Feature B2: Chat 24/7 with Mentor AI Twin
router.post('/:id/twin/chat', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const message = String(req.body?.message || '').trim();
    if (!message) {
      res.status(400).json({ error: 'EMPTY_MESSAGE', message: 'Vui lòng nhập câu hỏi cho Mentor AI Twin.' });
      return;
    }

    const mentorWrap = await getDocOrNull<UserDoc>(COLLECTIONS.USERS, String(req.params.id));
    if (!mentorWrap?.data || mentorWrap.data.approvalStatus !== 'APPROVED') {
      res.status(404).json({ error: 'MENTOR_NOT_FOUND', message: 'Mentor không tồn tại hoặc chưa được duyệt.' });
      return;
    }

    const mentor = mentorWrap.data;
    const threadId = `twin_${mentor.id}_${req.user!.id}`;
    const existingWrap = await getDocOrNull<{
      id: string;
      mentorId: string;
      menteeId: string;
      messages: Array<{
        id: string;
        role: 'user' | 'assistant';
        content: string;
        citations?: Array<{ sourceName: string; excerpt: string; similarity?: number }>;
        needsHumanMentor?: boolean;
        escalationReason?: string;
        createdAt: string;
      }>;
      updatedAt: string;
    }>(COLLECTIONS.AI_TWIN_CHATS, threadId);

    const prevMessages = existingWrap?.data?.messages || [];

    const aiResult = await chatWithMentorTwin({
      mentor,
      mentee: req.user!,
      message,
      history: prevMessages.map((m) => ({ role: m.role, content: m.content })),
    });

    const now = new Date().toISOString();
    const userMsg = {
      id: newId('tmsg'),
      role: 'user' as const,
      content: message,
      createdAt: now,
    };
    const botMsg = {
      id: newId('tmsg'),
      role: 'assistant' as const,
      content: aiResult.reply,
      citations: aiResult.citations,
      needsHumanMentor: aiResult.needsHumanMentor,
      escalationReason: aiResult.escalationReason,
      createdAt: new Date().toISOString(),
    };

    const nextMessages = [...prevMessages, userMsg, botMsg].slice(-40);
    await saveDoc(COLLECTIONS.AI_TWIN_CHATS, threadId, {
      id: threadId,
      mentorId: mentor.id,
      menteeId: req.user!.id,
      messages: nextMessages,
      updatedAt: new Date().toISOString(),
    });

    res.json({
      userMessage: userMsg,
      assistantMessage: botMsg,
      needsHumanMentor: aiResult.needsHumanMentor,
      escalationReason: aiResult.escalationReason,
      citations: aiResult.citations,
    });
  } catch (err) {
    res.status(500).json({ error: 'TWIN_CHAT_FAILED', message: (err as Error).message });
  }
});

export default router;
