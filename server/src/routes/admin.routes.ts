import { Router } from 'express';
import { COLLECTIONS, MAJORS, MajorCode } from '../config/constants';
import { env } from '../config/env';
import { AuthedRequest, requireAdmin, requireAuth, requireSynapseReady } from '../middleware/auth';
import { indexMentorKnowledge } from '../services/ai.service';
import { syncUserGraphNode } from '../services/graph.service';
import { getSynapseClient } from '../synapse/client';
import { getOnlineMentorIds, setMentorPresence } from '../synapse/helpers';
import { sendAppNotification } from '../synapse/notifications';
import {
  BookingDoc,
  ContentSubmissionDoc,
  KnowledgeChunkDoc,
  MentorApplicationDoc,
  ReviewDoc,
  RoadmapDoc,
  SosTicketDoc,
  UserDoc,
  toPublicUser,
} from '../types/models';
import { getDocOrNull, listAllDocs, saveDoc } from '../utils/documents';

const router = Router();
router.use(requireSynapseReady, requireAuth, requireAdmin);

async function ensureSeedContentSubmissions(): Promise<ContentSubmissionDoc[]> {
  const existing = (await listAllDocs<ContentSubmissionDoc>(COLLECTIONS.CONTENT_SUBMISSIONS)).map((w) => w.data);
  if (existing.length > 0) return existing;

  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 4 * 3600 * 1000).toISOString();
  const yesterday = new Date(Date.now() - 26 * 3600 * 1000).toISOString();

  const docContent = `# Checklist Digital Marketing & Pitch Deck Hackathon (2026)
1. Xác định 1 nỗi đau thực tế kèm số liệu định lượng.
2. Trình bày cấu trúc giải pháp trong 60 giây đầu.
3. Live Demo liền mạch với dữ liệu mẫu đã chuẩn bị trước.
4. Chuẩn bị 3 câu hỏi phản biện thường gặp của Ban Giám Khảo.`;

  const docKey = 'content-docs/checklist-digital-marketing-pitch.md';
  await getSynapseClient()
    .ocs.putObject(env.synapse.ocsBucket, docKey, docContent, { contentType: 'text/markdown; charset=utf-8' })
    .catch(() => {});

  const initial: ContentSubmissionDoc[] = [
    {
      id: 'cnt_seed_post_1',
      type: 'POST',
      title: 'Kinh nghiệm ôn thi Cấu trúc dữ liệu & Giải thuật đạt A+ trong 3 tuần',
      summary: 'Chia sẻ lộ trình phân nhóm 7 dạng bài trọng tâm và cách tránh lỗi Time Limit Exceeded khi thi thực hành.',
      body: 'Để không bị ngợp trước kỳ thi CTDL&GT, các bạn K24 nên chia bài tập theo 7 mẫu cốt lõi: Two Pointers, Stack/Queue, Binary Search, BFS/DFS đồ thị, Quy hoạch động cơ bản và Hash Map. Mỗi ngày chỉ cần tự code sạch 2 bài và phân tích kỹ độ phức tạp Big-O.',
      category: 'Phương pháp học',
      tags: ['C++ / DSA', 'Kinh nghiệm thi', 'CNPM'],
      authorId: 'usr_mentor_6',
      authorName: 'Nguyễn Minh Anh',
      authorEmail: 'minhanh.mentor@unimentor.vn',
      authorStudentId: '22IT105',
      status: 'PENDING',
      createdAt: earlier,
      updatedAt: earlier,
    },
    {
      id: 'cnt_seed_doc_1',
      type: 'DOCUMENT',
      title: 'Checklist chuẩn bị Pitch Deck & Chiến lược truyền thông dự án sinh viên',
      summary: 'Tài liệu khung 10 slide chuẩn thi khởi nghiệp & Hackathon kèm mẫu kiểm tra trước giờ thuyết trình.',
      body: 'Bộ checklist thực hành gồm cấu trúc Hook 30s, biểu đồ thị trường, demo luồng sản phẩm và phân bổ thời gian thuyết trình 5 phút.',
      category: 'Tài liệu kỹ năng',
      tags: ['Pitch Deck', 'Marketing', 'Hackathon'],
      authorId: 'usr_mentor_4',
      authorName: 'Võ Thảo Vy',
      authorEmail: 'vy.mentor@unimentor.edu.vn',
      authorStudentId: '22DM418',
      fileName: 'checklist-digital-marketing-pitch.md',
      fileSize: '1.4 KB',
      fileKey: docKey,
      status: 'PENDING',
      createdAt: earlier,
      updatedAt: earlier,
    },
    {
      id: 'cnt_seed_doc_2',
      type: 'DOCUMENT',
      title: 'Sổ tay Design System 60-30-10 & Chuyển đổi Figma sang Tailwind CSS',
      summary: 'Tài liệu hướng dẫn đặt token màu ngữ nghĩa và xây dựng bộ component đồng nhất cho đồ án web.',
      body: 'Áp dụng hệ spacing bội số 4px/8px, tỷ lệ tương phản chữ WCAG AA và phân cấp thị giác rõ ràng.',
      category: 'Thiết kế UI/UX',
      tags: ['UI/UX / Figma', 'Tailwind CSS'],
      authorId: 'usr_mentor_2',
      authorName: 'Lê Ngọc Hân',
      authorEmail: 'han.mentor@unimentor.edu.vn',
      authorStudentId: '21DA205',
      fileName: 'Guide_UIUX_Portfolio_LeNgocHan.md',
      fileSize: '2.1 KB',
      fileKey: 'mentor-cv/usr_mentor_2/Guide_UIUX_Portfolio_LeNgocHan.md',
      status: 'APPROVED',
      reviewedBy: 'Quản Trị Hệ Thống',
      reviewedAt: yesterday,
      createdAt: yesterday,
      updatedAt: now,
    },
    {
      id: 'cnt_seed_post_2',
      type: 'POST',
      title: '5 lỗi React Hooks và truy vấn SQL phổ biến nhất của sinh viên năm 2–3',
      summary: 'Tổng hợp nguyên nhân gây vòng lặp vô hạn useEffect và cách tạo B-Tree Index tối ưu tốc độ query.',
      body: 'Kiểm tra dependency array, dọn dẹp request bằng AbortController và luôn chạy EXPLAIN ANALYZE trước khi nộp đồ án.',
      category: 'Kỹ thuật lập trình',
      tags: ['React', 'SQL', 'Fullstack'],
      authorId: 'usr_mentor_1',
      authorName: 'Trần Minh Khôi',
      authorEmail: 'khoi.mentor@unimentor.edu.vn',
      authorStudentId: '20IT102',
      status: 'APPROVED',
      reviewedBy: 'Quản Trị Hệ Thống',
      reviewedAt: yesterday,
      createdAt: yesterday,
      updatedAt: now,
    },
  ];

  for (const item of initial) {
    await saveDoc(COLLECTIONS.CONTENT_SUBMISSIONS, item.id, item as unknown as Record<string, unknown>);
  }
  return initial;
}

// GET /api/admin/dashboard — Comprehensive real-time Admin Portal data from SynapseOne
router.get('/dashboard', async (_req, res) => {
  try {
    const [usersWrap, appsWrap, bookingsWrap, sosWrap, roadmapsWrap, reviewsWrap, chunksWrap, contentItemsRaw] =
      await Promise.all([
        listAllDocs<UserDoc>(COLLECTIONS.USERS),
        listAllDocs<MentorApplicationDoc>(COLLECTIONS.MENTOR_APPLICATIONS),
        listAllDocs<BookingDoc>(COLLECTIONS.BOOKINGS),
        listAllDocs<SosTicketDoc>(COLLECTIONS.SOS_TICKETS),
        listAllDocs<RoadmapDoc>(COLLECTIONS.ROADMAPS),
        listAllDocs<ReviewDoc>(COLLECTIONS.REVIEWS),
        listAllDocs<KnowledgeChunkDoc>(COLLECTIONS.KNOWLEDGE_CHUNKS),
        ensureSeedContentSubmissions(),
      ]);

    const users = usersWrap.map((w) => w.data);
    const applications = appsWrap
      .map((w) => w.data)
      .sort((a, b) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
    const contentItems = [...contentItemsRaw].sort((a, b) => {
      if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
      if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
    const bookings = bookingsWrap.map((w) => w.data).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const sosTickets = sosWrap.map((w) => w.data).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const roadmaps = roadmapsWrap.map((w) => w.data);
    const reviews = reviewsWrap.map((w) => w.data);
    const chunks = chunksWrap.map((w) => w.data);

    const approvedMentors = users.filter((u) => u.approvalStatus === 'APPROVED');
    const onlineSet = await getOnlineMentorIds();

    const publicUsers = users
      .map((u) => toPublicUser(u, onlineSet.has(u.id)))
      .sort((a, b) => {
        if (a.role === 'ADMIN' && b.role !== 'ADMIN') return -1;
        if (a.role !== 'ADMIN' && b.role === 'ADMIN') return 1;
        if (a.isMentor && !b.isMentor) return -1;
        if (!a.isMentor && b.isMentor) return 1;
        return a.fullName.localeCompare(b.fullName, 'vi');
      });

    const majorBreakdown = (Object.keys(MAJORS) as MajorCode[]).map((code) => {
      const inMajor = users.filter((u) => u.majorCode === code && u.role !== 'ADMIN');
      const mentorsInMajor = inMajor.filter((u) => u.approvalStatus === 'APPROVED').length;
      return {
        code,
        name: MAJORS[code].name,
        color: MAJORS[code].color,
        total: inMajor.length,
        mentors: mentorsInMajor,
        mentees: inMajor.length - mentorsInMajor,
      };
    });

    const leaderboard = approvedMentors
      .map((m) => {
        const score = Math.round((m.sessionsCompleted || 0) * 10 + (m.sosResolved || 0) * 6 + (m.ratingAvg || 5) * 15);
        const tier = score >= 240 ? 'Kim cương' : score >= 170 ? 'Vàng' : 'Bạc';
        return {
          ...toPublicUser(m, onlineSet.has(m.id)),
          score,
          tier,
        };
      })
      .sort((a, b) => b.score - a.score);

    const avgRating =
      approvedMentors.length > 0
        ? Number(
            (approvedMentors.reduce((acc, m) => acc + (m.ratingAvg || 5), 0) / approvedMentors.length).toFixed(2)
          )
        : 5;

    const pendingApplications = applications.filter((a) => a.status === 'PENDING').length;
    const pendingPosts = contentItems.filter((c) => c.type === 'POST' && c.status === 'PENDING').length;
    const pendingDocuments = contentItems.filter((c) => c.type === 'DOCUMENT' && c.status === 'PENDING').length;

    res.json({
      kpis: {
        totalUsers: users.filter((u) => u.role !== 'ADMIN').length,
        totalMentors: approvedMentors.length,
        onlineMentors: onlineSet.size,
        totalMentees: users.filter((u) => u.role === 'MEMBER' && u.approvalStatus !== 'APPROVED').length,
        pendingApplications,
        approvedApplications: applications.filter((a) => a.status === 'APPROVED').length,
        rejectedApplications: applications.filter((a) => a.status === 'REJECTED').length,
        pendingPosts,
        pendingDocuments,
        pendingContent: pendingPosts + pendingDocuments,
        pendingTotal: pendingApplications + pendingPosts + pendingDocuments,
        totalBookings: bookings.length,
        completedBookings: bookings.filter((b) => b.status === 'COMPLETED').length,
        confirmedBookings: bookings.filter((b) => b.status === 'CONFIRMED').length,
        pendingBookings: bookings.filter((b) => b.status === 'PENDING').length,
        totalSos: sosTickets.length,
        resolvedSos: sosTickets.filter((s) => s.status === 'RESOLVED').length,
        totalRoadmaps: roadmaps.length,
        totalReviews: reviews.length,
        totalKnowledgeChunks: chunks.length,
        avgRating,
      },
      majorBreakdown,
      leaderboard,
      users: publicUsers,
      applications,
      contentItems,
      bookings: bookings.slice(0, 50),
      sosTickets: sosTickets.slice(0, 50),
    });
  } catch (err) {
    res.status(500).json({ error: 'ADMIN_DASHBOARD_FAILED', message: (err as Error).message });
  }
});

// POST /api/admin/content/:id/review — Approve or Reject a submitted Article or Study Document
router.post('/content/:id/review', async (req: AuthedRequest, res) => {
  try {
    const decision = String(req.body?.decision || '').toUpperCase();
    const reviewNote = String(req.body?.reviewNote || '').trim();
    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      res.status(400).json({ error: 'INVALID_DECISION', message: 'Quyết định phải là APPROVED hoặc REJECTED.' });
      return;
    }

    const wrap = await getDocOrNull<ContentSubmissionDoc>(COLLECTIONS.CONTENT_SUBMISSIONS, String(req.params.id));
    if (!wrap?.data) {
      res.status(404).json({ error: 'CONTENT_NOT_FOUND', message: 'Không tìm thấy bài viết/tài liệu cần duyệt.' });
      return;
    }

    const now = new Date().toISOString();
    const updated: ContentSubmissionDoc = {
      ...wrap.data,
      status: decision,
      reviewNote,
      reviewedBy: req.user!.fullName,
      reviewedAt: now,
      updatedAt: now,
    };

    await saveDoc(COLLECTIONS.CONTENT_SUBMISSIONS, updated.id, updated as unknown as Record<string, unknown>);

    await sendAppNotification({
      userId: updated.authorId,
      recipientEmail: updated.authorEmail,
      type: 'APPROVAL',
      title:
        decision === 'APPROVED'
          ? `✅ Đã duyệt ${updated.type === 'DOCUMENT' ? 'tài liệu' : 'bài viết'}: ${updated.title}`
          : `Nội dung chưa được duyệt: ${updated.title}`,
      body:
        decision === 'APPROVED'
          ? 'Nội dung của bạn đã được Admin phê duyệt và hiển thị cho cộng đồng sinh viên.'
          : reviewNote || 'Vui lòng chỉnh sửa nội dung và gửi lại để kiểm duyệt.',
      link: '/',
    });

    res.json({ item: updated });
  } catch (err) {
    res.status(500).json({ error: 'CONTENT_REVIEW_FAILED', message: (err as Error).message });
  }
});

// GET /api/admin/applications — List Mentor applications
router.get('/applications', async (req, res) => {
  try {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    const apps = (await listAllDocs<MentorApplicationDoc>(COLLECTIONS.MENTOR_APPLICATIONS))
      .map((w) => w.data)
      .filter((a) => !statusFilter || statusFilter === 'ALL' || a.status === statusFilter)
      .sort((a, b) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    res.json({
      applications: apps,
      counts: {
        pending: apps.filter((a) => a.status === 'PENDING').length,
        approved: apps.filter((a) => a.status === 'APPROVED').length,
        rejected: apps.filter((a) => a.status === 'REJECTED').length,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'ADMIN_LIST_FAILED', message: (err as Error).message });
  }
});

// POST /api/admin/users/:id/mentor-status — Toggle/Revoke/Grant Mentor verification directly from User Management
router.post('/users/:id/mentor-status', async (req: AuthedRequest, res) => {
  try {
    const status = String(req.body?.approvalStatus || '').toUpperCase();
    if (!['APPROVED', 'NONE'].includes(status)) {
      res.status(400).json({ error: 'INVALID_STATUS', message: 'Trạng thái không hợp lệ.' });
      return;
    }

    const userWrap = await getDocOrNull<UserDoc>(COLLECTIONS.USERS, String(req.params.id));
    if (!userWrap?.data) {
      res.status(404).json({ error: 'USER_NOT_FOUND', message: 'Không tìm thấy thành viên.' });
      return;
    }
    if (userWrap.data.role === 'ADMIN') {
      res.status(400).json({ error: 'CANNOT_MODIFY_ADMIN', message: 'Không thể đổi trạng thái tài khoản Admin.' });
      return;
    }

    const updated: UserDoc = {
      ...userWrap.data,
      approvalStatus: status as UserDoc['approvalStatus'],
      updatedAt: new Date().toISOString(),
    };
    await saveDoc(COLLECTIONS.USERS, updated.id, updated as unknown as Record<string, unknown>);
    await syncUserGraphNode(updated);

    res.json({ user: toPublicUser(updated) });
  } catch (err) {
    res.status(500).json({ error: 'UPDATE_USER_FAILED', message: (err as Error).message });
  }
});

// POST /api/admin/applications/:id/review — Approve or Reject a Mentor application
router.post('/applications/:id/review', async (req: AuthedRequest, res) => {
  try {
    const decision = String(req.body?.decision || '').toUpperCase();
    const reviewNote = String(req.body?.reviewNote || '').trim();

    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      res.status(400).json({ error: 'INVALID_DECISION', message: 'Quyết định phải là APPROVED hoặc REJECTED.' });
      return;
    }

    const appWrap = await getDocOrNull<MentorApplicationDoc>(COLLECTIONS.MENTOR_APPLICATIONS, String(req.params.id));
    if (!appWrap?.data) {
      res.status(404).json({ error: 'APPLICATION_NOT_FOUND', message: 'Không tìm thấy đơn đăng ký Mentor.' });
      return;
    }

    const app = appWrap.data;
    const userWrap = await getDocOrNull<UserDoc>(COLLECTIONS.USERS, app.userId);
    if (!userWrap?.data) {
      res.status(404).json({ error: 'USER_NOT_FOUND', message: 'Không tìm thấy tài khoản sinh viên tương ứng.' });
      return;
    }

    const now = new Date().toISOString();
    const updatedApp: MentorApplicationDoc = {
      ...app,
      status: decision,
      reviewNote,
      reviewedBy: req.user!.fullName,
      reviewedAt: now,
      updatedAt: now,
    };

    const updatedUser: UserDoc = {
      ...userWrap.data,
      approvalStatus: decision,
      headline: decision === 'APPROVED' ? app.headline : userWrap.data.headline,
      skills: decision === 'APPROVED' ? app.skills : userWrap.data.skills,
      experience: decision === 'APPROVED' ? app.experience : userWrap.data.experience,
      cvFiles: decision === 'APPROVED' ? app.cvFiles : userWrap.data.cvFiles,
      updatedAt: now,
    };

    await saveDoc(COLLECTIONS.MENTOR_APPLICATIONS, app.id, updatedApp as unknown as Record<string, unknown>);
    await saveDoc(COLLECTIONS.USERS, updatedUser.id, updatedUser as unknown as Record<string, unknown>);

    let indexedInfo: { chunkCount: number; profileVectorDim: number } | undefined;

    if (decision === 'APPROVED') {
      indexedInfo = await indexMentorKnowledge(
        updatedUser,
        app.knowledgeText,
        app.cvFiles[0]?.fileName || 'CV & Ghi chú ứng tuyển Mentor'
      );
      await syncUserGraphNode(updatedUser);
      await setMentorPresence(updatedUser, 3600).catch(() => {});
    }

    if (app.humanTaskId) {
      try {
        if (decision === 'APPROVED') {
          await getSynapseClient().workflow.completeHumanTask(
            app.humanTaskId,
            { approved: true, reviewer: req.user!.email },
            reviewNote || 'Approved via Unimentor Admin'
          );
        } else {
          await getSynapseClient().workflow.rejectHumanTask(
            app.humanTaskId,
            reviewNote || 'Rejected via Unimentor Admin',
            { approved: false }
          );
        }
      } catch {
        // Non-fatal
      }
    }

    await sendAppNotification({
      userId: updatedUser.id,
      recipientEmail: updatedUser.email,
      type: 'APPROVAL',
      title:
        decision === 'APPROVED'
          ? 'Chúc mừng! Hồ sơ Mentor của bạn đã được duyệt'
          : 'Hồ sơ đăng ký Mentor chưa được phê duyệt',
      body:
        decision === 'APPROVED'
          ? `Tài khoản của bạn đã kích hoạt đầy đủ quyền Cố vấn: AI Twin 24/7 (${indexedInfo?.chunkCount || 1} khối tri thức), tiếp nhận phiên SOS 15 phút và quản lý lịch cố vấn 1–1.`
          : reviewNote || 'Vui lòng bổ sung thêm kinh nghiệm hoặc tài liệu học tập và nộp lại hồ sơ.',
      link: decision === 'APPROVED' ? `/mentors/${updatedUser.id}` : '/become-mentor',
    });

    res.json({
      application: updatedApp,
      indexedInfo,
    });
  } catch (err) {
    res.status(500).json({ error: 'ADMIN_REVIEW_FAILED', message: (err as Error).message });
  }
});

export default router;
