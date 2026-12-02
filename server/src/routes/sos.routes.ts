import { Router } from 'express';
import multer from 'multer';
import { COLLECTIONS, FASTSTORE_PREFIX, STREAM_TOPICS } from '../config/constants';
import { AuthedRequest, requireApprovedMentor, requireAuth, requireSynapseReady } from '../middleware/auth';
import { recordMentorshipEdge, syncUserGraphNode } from '../services/graph.service';
import { getSynapseClient, isSynapseStatus } from '../synapse/client';
import { getOnlineMentors, uploadChatAttachmentToOcs } from '../synapse/helpers';
import { sendAppNotification } from '../synapse/notifications';
import { publishRealtimeEvent } from '../synapse/realtime';
import { ChatAttachment, ChatMessageDoc, SosTicketDoc, UserDoc } from '../types/models';
import { newId } from '../utils/crypto';
import { getDocOrNull, listAllDocs, saveDoc } from '../utils/documents';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
});

router.use(requireSynapseReady, requireAuth);

function computeEffectiveStatus(ticket: SosTicketDoc): SosTicketDoc {
  if (ticket.status === 'CLAIMED' && ticket.expiresAt) {
    if (Date.now() > Date.parse(ticket.expiresAt)) {
      return { ...ticket, status: 'EXPIRED' };
    }
  }
  return ticket;
}

// GET /api/sos — list SOS tickets + online mentors info
router.get('/', async (req: AuthedRequest, res) => {
  try {
    const all = (await listAllDocs<SosTicketDoc>(COLLECTIONS.SOS_TICKETS))
      .map((w) => computeEffectiveStatus(w.data))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    // Fetch online mentors from Synapse Faststore
    const onlineMentors = await getOnlineMentors();

    const user = req.user!;
    const myTickets = all.filter((t) => t.menteeId === user.id || t.mentorId === user.id);
    const radarTickets = user.isMentor || user.role === 'ADMIN' ? all.slice(0, 30) : myTickets;

    res.json({
      tickets: radarTickets,
      myTickets,
      onlineMentorsCount: onlineMentors.length,
      onlineMentors,
    });
  } catch (err) {
    res.status(500).json({ error: 'LIST_SOS_FAILED', message: (err as Error).message });
  }
});

// POST /api/sos — Mentee fires an SOS 15-minute urgent request
router.post('/', async (req: AuthedRequest, res) => {
  try {
    const user = req.userDoc!;
    const tag = String(req.body?.tag || '').trim();
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();

    if (!tag || !description) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Vui lòng chọn lĩnh vực chuyên môn và mô tả vấn đề cần hỗ trợ.',
      });
      return;
    }

    const now = new Date().toISOString();
    const ticket: SosTicketDoc = {
      id: newId('sos'),
      menteeId: user.id,
      menteeName: user.fullName,
      menteeStudentId: user.studentId,
      menteeMajor: user.majorCode,
      tag,
      title: title || `SOS ${tag}: ${description.slice(0, 55)}`,
      description,
      status: 'OPEN',
      createdAt: now,
      updatedAt: now,
    };

    await saveDoc(COLLECTIONS.SOS_TICKETS, ticket.id, ticket as unknown as Record<string, unknown>);

    // Broadcast realtime signal via SynapseStream to online Mentors + Mentee in one unified event
    await publishRealtimeEvent(STREAM_TOPICS.SOS, 'SOS_CREATED', ticket, {
      key: ticket.id,
      targetMentorsOnly: true,
      includeUserIds: [user.id],
    });

    // Notify approved mentors matching the tag (best-effort)
    try {
      const allUsers = (await listAllDocs<UserDoc>(COLLECTIONS.USERS)).map((w) => w.data);
      const tagLower = tag.toLowerCase();
      const matchedMentors = allUsers.filter(
        (m) =>
          m.approvalStatus === 'APPROVED' &&
          m.id !== user.id &&
          (m.skills.some((s) => tagLower.includes(s.toLowerCase()) || s.toLowerCase().includes(tagLower)) ||
            m.majorCode === user.majorCode)
      );
      const targets = (matchedMentors.length > 0 ? matchedMentors : allUsers.filter((m) => m.approvalStatus === 'APPROVED' && m.id !== user.id)).slice(0, 5);
      for (const m of targets) {
        await sendAppNotification({
          userId: m.id,
          recipientEmail: m.email,
          type: 'SOS',
          title: `🚨 Yêu cầu SOS 15p [${tag}] từ ${user.fullName}`,
          body: `${ticket.title} — Truy cập mục SOS 15p để tiếp nhận phiên hỗ trợ.`,
          link: '/sos',
          idempotencyKey: `sos-alert:${ticket.id}:${m.id}`,
        });
      }
    } catch {
      // non-fatal
    }

    res.status(201).json({ ticket });
  } catch (err) {
    res.status(500).json({ error: 'CREATE_SOS_FAILED', message: (err as Error).message });
  }
});

// POST /api/sos/:id/claim — Grab-style race-safe SOS Claim using Synapse Faststore Distributed Lock + Base ifVersion
router.post('/:id/claim', requireApprovedMentor, async (req: AuthedRequest, res) => {
  const ticketId = String(req.params.id);
  const mentor = req.userDoc!;
  const synapse = getSynapseClient();
  const lockName = `${FASTSTORE_PREFIX.SOS_LOCK}${ticketId}`;

  let lockToken: string | undefined;

  try {
    // Layer 1: Synapse Faststore Distributed Lock (waitMs: 0 -> immediate race winner!)
    const lock = await synapse.faststore.lockAcquire(lockName, {
      ttlSeconds: 30,
      waitMs: 0,
    });

    if (!lock?.acquired) {
      res.status(409).json({
        error: 'ALREADY_CLAIMED',
        message: 'Yêu cầu SOS này đang được một Cố vấn khác tiếp nhận (Synapse Faststore Distributed Lock).',
      });
      return;
    }
    lockToken = lock.token;

    // Layer 2: Read latest version & guard with SynapseBase optimistic concurrency (ifVersion)
    const wrapped = await getDocOrNull<SosTicketDoc>(COLLECTIONS.SOS_TICKETS, ticketId);
    if (!wrapped?.data) {
      res.status(404).json({ error: 'SOS_NOT_FOUND', message: 'Không tìm thấy yêu cầu SOS này.' });
      return;
    }

    const current = wrapped.data;
    if (current.menteeId === mentor.id) {
      res.status(400).json({ error: 'SELF_CLAIM', message: 'Bạn không thể tự tiếp nhận yêu cầu SOS do chính mình tạo.' });
      return;
    }

    if (current.status !== 'OPEN') {
      res.status(409).json({
        error: 'ALREADY_CLAIMED',
        message: `Yêu cầu SOS này đã được tiếp nhận bởi ${current.mentorName || 'Cố vấn khác'}.`,
        ticket: current,
      });
      return;
    }

    const nowMs = Date.now();
    const claimedAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + 15 * 60 * 1000).toISOString(); // Exact 15-minute countdown

    const updated: SosTicketDoc = {
      ...current,
      status: 'CLAIMED',
      mentorId: mentor.id,
      mentorName: mentor.fullName,
      mentorStudentId: mentor.studentId,
      lockTokenUsed: true,
      claimedAt,
      expiresAt,
      updatedAt: claimedAt,
    };

    try {
      await saveDoc(
        COLLECTIONS.SOS_TICKETS,
        ticketId,
        updated as unknown as Record<string, unknown>,
        wrapped.version
      );
    } catch (err) {
      if (isSynapseStatus(err, 409)) {
        res.status(409).json({
          error: 'ALREADY_CLAIMED',
          message: 'Yêu cầu SOS vừa được Cố vấn khác tiếp nhận (Optimistic Concurrency conflict).',
        });
        return;
      }
      throw err;
    }

    // Create initial system message in SOS 15-minute chat room
    const sysMsg: ChatMessageDoc = {
      id: newId('msg'),
      roomType: 'SOS',
      roomId: ticketId,
      senderId: 'system',
      senderName: 'Unimentor SOS',
      senderRole: 'SYSTEM',
      content: `⚡ Cố vấn ${mentor.fullName} (${mentor.studentId}) đã tiếp nhận phiên hỗ trợ SOS! Phòng trao đổi 15 phút đã mở — vui lòng gửi thông báo lỗi hoặc hình ảnh liên quan để được hỗ trợ ngay.`,
      createdAt: claimedAt,
    };
    await saveDoc(COLLECTIONS.CHAT_MESSAGES, sysMsg.id, sysMsg as unknown as Record<string, unknown>);

    // Broadcast SOS_CLAIMED to ALL mentors & to the Mentee
    await publishRealtimeEvent(STREAM_TOPICS.SOS, 'SOS_CLAIMED', updated, {
      key: ticketId,
      targetMentorsOnly: true,
      includeUserIds: [current.menteeId, mentor.id],
    });
    await publishRealtimeEvent(STREAM_TOPICS.CHAT, 'CHAT_MESSAGE', sysMsg, {
      key: ticketId,
      targetUserIds: [current.menteeId, mentor.id],
    });

    await sendAppNotification({
      userId: current.menteeId,
      type: 'SOS',
      title: `⚡ Cố vấn ${mentor.fullName} đã tiếp nhận phiên SOS của bạn`,
      body: `Phòng trao đổi đếm ngược 15 phút đã mở cho lĩnh vực [${current.tag}]. Vào trao đổi ngay.`,
      link: `/sos?ticket=${ticketId}`,
      idempotencyKey: `sos-claimed:${ticketId}`,
    });

    res.json({ ticket: updated, systemMessage: sysMsg });
  } catch (err) {
    res.status(500).json({ error: 'CLAIM_SOS_FAILED', message: (err as Error).message });
  } finally {
    if (lockToken) {
      await synapse.faststore.lockRelease(lockName, lockToken).catch(() => {});
    }
  }
});

// POST /api/sos/:id/resolve — Close an active SOS session and update Knowledge Graph
router.post('/:id/resolve', async (req: AuthedRequest, res) => {
  try {
    const wrapped = await getDocOrNull<SosTicketDoc>(COLLECTIONS.SOS_TICKETS, String(req.params.id));
    if (!wrapped?.data) {
      res.status(404).json({ error: 'SOS_NOT_FOUND', message: 'Không tìm thấy yêu cầu SOS.' });
      return;
    }

    const ticket = wrapped.data;
    if (ticket.menteeId !== req.user!.id && ticket.mentorId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn không thuộc phòng SOS này.' });
      return;
    }

    const now = new Date().toISOString();
    const updated: SosTicketDoc = {
      ...ticket,
      status: 'RESOLVED',
      resolvedAt: now,
      updatedAt: now,
    };
    await saveDoc(COLLECTIONS.SOS_TICKETS, ticket.id, updated as unknown as Record<string, unknown>);

    // Update mentor stats & SynapseBase Knowledge Graph edge if claimed
    if (ticket.mentorId) {
      const [mentorWrap, menteeWrap] = await Promise.all([
        getDocOrNull<UserDoc>(COLLECTIONS.USERS, ticket.mentorId),
        getDocOrNull<UserDoc>(COLLECTIONS.USERS, ticket.menteeId),
      ]);
      if (mentorWrap?.data) {
        const nextMentor: UserDoc = {
          ...mentorWrap.data,
          sosResolved: (mentorWrap.data.sosResolved || 0) + 1,
          updatedAt: now,
        };
        await saveDoc(COLLECTIONS.USERS, nextMentor.id, nextMentor as unknown as Record<string, unknown>);
        await syncUserGraphNode(nextMentor);
        if (menteeWrap?.data) {
          await recordMentorshipEdge(nextMentor, menteeWrap.data, { topic: `SOS ${ticket.tag}` });
        }
      }
    }

    await publishRealtimeEvent(STREAM_TOPICS.SOS, 'SOS_RESOLVED', updated, {
      key: ticket.id,
      targetUserIds: [ticket.menteeId, ...(ticket.mentorId ? [ticket.mentorId] : [])],
    });

    res.json({ ticket: updated });
  } catch (err) {
    res.status(500).json({ error: 'RESOLVE_SOS_FAILED', message: (err as Error).message });
  }
});

// GET /api/sos/:id/messages — Load SOS 15-min room messages
router.get('/:id/messages', async (req: AuthedRequest, res) => {
  try {
    const wrapped = await getDocOrNull<SosTicketDoc>(COLLECTIONS.SOS_TICKETS, String(req.params.id));
    if (!wrapped?.data) {
      res.status(404).json({ error: 'SOS_NOT_FOUND', message: 'Không tìm thấy phòng SOS.' });
      return;
    }
    const ticket = computeEffectiveStatus(wrapped.data);
    if (ticket.menteeId !== req.user!.id && ticket.mentorId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Chỉ Mentee và Cố vấn tiếp nhận phiên mới có quyền truy cập phòng trao đổi này.' });
      return;
    }

    const messages = (await listAllDocs<ChatMessageDoc>(COLLECTIONS.CHAT_MESSAGES))
      .map((w) => w.data)
      .filter((m) => m.roomType === 'SOS' && m.roomId === ticket.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    res.json({ ticket, messages });
  } catch (err) {
    res.status(500).json({ error: 'SOS_MESSAGES_FAILED', message: (err as Error).message });
  }
});

// POST /api/sos/:id/messages — Send message (+ optional 1 image/file via SynapseOCS) in SOS 15-min chat
router.post('/:id/messages', upload.single('attachment'), async (req: AuthedRequest, res) => {
  try {
    const wrapped = await getDocOrNull<SosTicketDoc>(COLLECTIONS.SOS_TICKETS, String(req.params.id));
    if (!wrapped?.data) {
      res.status(404).json({ error: 'SOS_NOT_FOUND', message: 'Không tìm thấy phòng SOS.' });
      return;
    }

    const ticket = computeEffectiveStatus(wrapped.data);
    if (ticket.status !== 'CLAIMED') {
      res.status(400).json({
        error: 'ROOM_CLOSED',
        message: ticket.status === 'EXPIRED' ? 'Phiên SOS 15 phút đã hết giờ.' : 'Phòng SOS chưa mở hoặc đã kết thúc.',
      });
      return;
    }

    const user = req.user!;
    if (ticket.menteeId !== user.id && ticket.mentorId !== user.id) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn không phải thành viên phòng SOS này.' });
      return;
    }

    const content = String(req.body?.content || '').trim();
    if (!content && !req.file) {
      res.status(400).json({ error: 'EMPTY_MESSAGE', message: 'Vui lòng nhập nội dung hoặc đính kèm tệp.' });
      return;
    }

    const attachment: ChatAttachment | undefined = req.file
      ? await uploadChatAttachmentToOcs(`sos-chat/${ticket.id}`, req.file)
      : undefined;

    const msg: ChatMessageDoc = {
      id: newId('msg'),
      roomType: 'SOS',
      roomId: ticket.id,
      senderId: user.id,
      senderName: user.fullName,
      senderRole: ticket.mentorId === user.id ? 'MENTOR' : 'MENTEE',
      content: content || (attachment ? `Đã gửi tệp: ${attachment.fileName}` : ''),
      attachment,
      createdAt: new Date().toISOString(),
    };

    await saveDoc(COLLECTIONS.CHAT_MESSAGES, msg.id, msg as unknown as Record<string, unknown>);

    await publishRealtimeEvent(STREAM_TOPICS.CHAT, 'CHAT_MESSAGE', msg, {
      key: ticket.id,
      targetUserIds: [ticket.menteeId, ticket.mentorId!],
    });

    res.status(201).json({ message: msg });
  } catch (err) {
    res.status(500).json({ error: 'SEND_SOS_MSG_FAILED', message: (err as Error).message });
  }
});

export default router;
