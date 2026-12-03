import { Router } from 'express';
import multer from 'multer';
import { COLLECTIONS, FASTSTORE_PREFIX, STREAM_TOPICS } from '../config/constants';
import { AuthedRequest, requireApprovedMentor, requireAuth, requireSynapseReady } from '../middleware/auth';
import { recordMentorshipEdge, syncUserGraphNode } from '../services/graph.service';
import { getSynapseClient, isSynapseStatus } from '../synapse/client';
import { getOnlineMentorIds, getOnlineMentors, uploadChatAttachmentToOcs } from '../synapse/helpers';
import { sendAppNotification } from '../synapse/notifications';
import { publishRealtimeEvent } from '../synapse/realtime';
import { ChatAttachment, ChatMessageDoc, SosTicketDoc, UserDoc } from '../types/models';
import { newId } from '../utils/crypto';
import { getDocOrNull, listAllDocs, saveDoc } from '../utils/documents';

export const SOS_WINDOW_MINUTES = 20;
export const SOS_WINDOW_MS = SOS_WINDOW_MINUTES * 60 * 1000;

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
});

router.use(requireSynapseReady, requireAuth);

/**
 * Evaluates time-based SOS transitions:
 * - OPEN + past 20-min dispatchExpiresAt -> WAITING (lui về hàng chờ tiếp tục đợi)
 * - CLAIMED + past 20-min session expiresAt -> EXPIRED
 */
export function computeEffectiveSosStatus(ticket: SosTicketDoc, nowMs = Date.now()): SosTicketDoc {
  if (ticket.status === 'OPEN' && ticket.dispatchExpiresAt) {
    if (nowMs > Date.parse(ticket.dispatchExpiresAt)) {
      return {
        ...ticket,
        status: 'WAITING',
        returnedToQueueAt: ticket.returnedToQueueAt || ticket.dispatchExpiresAt,
      };
    }
  }
  if (ticket.status === 'CLAIMED' && ticket.expiresAt) {
    if (nowMs > Date.parse(ticket.expiresAt)) {
      return { ...ticket, status: 'EXPIRED' };
    }
  }
  return ticket;
}

/**
 * Urgently dispatches SOS notifications prioritizing Online + Matching skill/major Mentors,
 * then other Online Mentors, then Offline matching Mentors so a Mentor can claim as fast as possible.
 */
async function dispatchUrgentSosToMentors(ticket: SosTicketDoc, requesterId: string): Promise<number> {
  try {
    const [allUsersWrap, onlineIds] = await Promise.all([
      listAllDocs<UserDoc>(COLLECTIONS.USERS),
      getOnlineMentorIds(),
    ]);

    const approvedMentors = allUsersWrap
      .map((w) => w.data)
      .filter((m) => m.approvalStatus === 'APPROVED' && m.id !== requesterId);

    const tagLower = ticket.tag.toLowerCase();
    const isMatch = (m: UserDoc) =>
      m.skills.some((s) => tagLower.includes(s.toLowerCase()) || s.toLowerCase().includes(tagLower)) ||
      m.majorCode === ticket.menteeMajor;

    const prioritized = [...approvedMentors].sort((a, b) => {
      const scoreA = (onlineIds.has(a.id) ? 4 : 0) + (isMatch(a) ? 2 : 0);
      const scoreB = (onlineIds.has(b.id) ? 4 : 0) + (isMatch(b) ? 2 : 0);
      return scoreB - scoreA || (b.sosResolved || 0) - (a.sosResolved || 0);
    });

    const targets = prioritized.slice(0, 8);
    const round = ticket.dispatchRound || 1;

    for (const m of targets) {
      await sendAppNotification({
        userId: m.id,
        recipientEmail: m.email,
        type: 'SOS',
        title: `🚨 [KHẨN CẤP ${SOS_WINDOW_MINUTES}p · Đợt #${round}] SOS [${ticket.tag}] từ ${ticket.menteeName}`,
        body: `${ticket.title} — Hệ thống đang điều động khẩn cấp trong ${SOS_WINDOW_MINUTES} phút. Truy cập SOS để tiếp nhận ngay.`,
        link: `/sos?ticket=${ticket.id}`,
        idempotencyKey: `sos-urgent:${ticket.id}:r${round}:${m.id}`,
      });
    }

    return targets.length;
  } catch {
    return 0;
  }
}

// GET /api/sos — list SOS tickets (auto-persisting OPEN -> WAITING when 20m dispatch elapses) + online mentors info
router.get('/', async (req: AuthedRequest, res) => {
  try {
    const rawDocs = await listAllDocs<SosTicketDoc>(COLLECTIONS.SOS_TICKETS);
    const all: SosTicketDoc[] = [];

    for (const w of rawDocs) {
      const effective = computeEffectiveSosStatus(w.data);
      if (effective.status === 'WAITING' && w.data.status === 'OPEN') {
        const persisted: SosTicketDoc = {
          ...effective,
          updatedAt: new Date().toISOString(),
        };
        await saveDoc(COLLECTIONS.SOS_TICKETS, persisted.id, persisted as unknown as Record<string, unknown>).catch(
          () => {}
        );
        all.push(persisted);
      } else {
        all.push(effective);
      }
    }

    all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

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

// POST /api/sos — Mentee initiates a 20-minute urgent SOS dispatch (falls back to WAITING queue if unclaimed)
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

    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const dispatchExpiresAt = new Date(nowMs + SOS_WINDOW_MS).toISOString();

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
      dispatchWindowMinutes: SOS_WINDOW_MINUTES,
      dispatchExpiresAt,
      dispatchRound: 1,
      dispatchedMentorCount: 0,
      lastDispatchedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    const dispatchedCount = await dispatchUrgentSosToMentors(ticket, user.id);
    ticket.dispatchedMentorCount = dispatchedCount;

    await saveDoc(COLLECTIONS.SOS_TICKETS, ticket.id, ticket as unknown as Record<string, unknown>);

    await publishRealtimeEvent(STREAM_TOPICS.SOS, 'SOS_CREATED', ticket, {
      key: ticket.id,
      targetMentorsOnly: true,
      includeUserIds: [user.id],
    });

    res.status(201).json({ ticket });
  } catch (err) {
    res.status(500).json({ error: 'CREATE_SOS_FAILED', message: (err as Error).message });
  }
});

// POST /api/sos/:id/wait — Step back an OPEN SOS request into WAITING queue to keep waiting for an available Mentor
router.post('/:id/wait', async (req: AuthedRequest, res) => {
  try {
    const wrapped = await getDocOrNull<SosTicketDoc>(COLLECTIONS.SOS_TICKETS, String(req.params.id));
    if (!wrapped?.data) {
      res.status(404).json({ error: 'SOS_NOT_FOUND', message: 'Không tìm thấy yêu cầu SOS.' });
      return;
    }
    const ticket = wrapped.data;
    if (ticket.menteeId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Chỉ Học viên tạo yêu cầu hoặc Quản trị viên mới thao tác được.' });
      return;
    }
    if (ticket.status !== 'OPEN') {
      res.status(409).json({
        error: 'INVALID_STATUS',
        message: 'Chỉ yêu cầu đang trong cửa sổ điều động khẩn cấp (OPEN) mới có thể lui về hàng chờ.',
      });
      return;
    }

    const now = new Date().toISOString();
    const updated: SosTicketDoc = {
      ...ticket,
      status: 'WAITING',
      returnedToQueueAt: now,
      updatedAt: now,
    };
    await saveDoc(COLLECTIONS.SOS_TICKETS, ticket.id, updated as unknown as Record<string, unknown>);

    await publishRealtimeEvent(STREAM_TOPICS.SOS, 'SOS_WAITING', updated, {
      key: ticket.id,
      targetMentorsOnly: true,
      includeUserIds: [ticket.menteeId],
    });

    res.json({ ticket: updated });
  } catch (err) {
    res.status(500).json({ error: 'SOS_WAIT_FAILED', message: (err as Error).message });
  }
});

// POST /api/sos/:id/redispatch — Re-trigger a fresh 20-minute urgent dispatch wave from WAITING queue
router.post('/:id/redispatch', async (req: AuthedRequest, res) => {
  try {
    const wrapped = await getDocOrNull<SosTicketDoc>(COLLECTIONS.SOS_TICKETS, String(req.params.id));
    if (!wrapped?.data) {
      res.status(404).json({ error: 'SOS_NOT_FOUND', message: 'Không tìm thấy yêu cầu SOS.' });
      return;
    }
    const ticket = computeEffectiveSosStatus(wrapped.data);
    if (ticket.menteeId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Chỉ Học viên tạo yêu cầu mới có thể điều động lại.' });
      return;
    }
    if (ticket.status !== 'WAITING' && ticket.status !== 'OPEN') {
      res.status(409).json({
        error: 'INVALID_STATUS',
        message: 'Yêu cầu SOS này đã được tiếp nhận hoặc đã đóng.',
      });
      return;
    }

    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const nextRound = (ticket.dispatchRound || 1) + 1;

    const updated: SosTicketDoc = {
      ...ticket,
      status: 'OPEN',
      dispatchWindowMinutes: SOS_WINDOW_MINUTES,
      dispatchExpiresAt: new Date(nowMs + SOS_WINDOW_MS).toISOString(),
      dispatchRound: nextRound,
      lastDispatchedAt: now,
      updatedAt: now,
    };

    updated.dispatchedMentorCount = await dispatchUrgentSosToMentors(updated, ticket.menteeId);
    await saveDoc(COLLECTIONS.SOS_TICKETS, ticket.id, updated as unknown as Record<string, unknown>);

    await publishRealtimeEvent(STREAM_TOPICS.SOS, 'SOS_REDISPATCHED', updated, {
      key: ticket.id,
      targetMentorsOnly: true,
      includeUserIds: [ticket.menteeId],
    });

    res.json({ ticket: updated });
  } catch (err) {
    res.status(500).json({ error: 'SOS_REDISPATCH_FAILED', message: (err as Error).message });
  }
});

// POST /api/sos/:id/claim — Race-safe SOS Claim (supports both OPEN urgent dispatch and WAITING queue)
router.post('/:id/claim', requireApprovedMentor, async (req: AuthedRequest, res) => {
  const ticketId = String(req.params.id);
  const mentor = req.userDoc!;
  const synapse = getSynapseClient();
  const lockName = `${FASTSTORE_PREFIX.SOS_LOCK}${ticketId}`;

  let lockToken: string | undefined;

  try {
    // Layer 1: Synapse Faststore Distributed Lock (waitMs: 0 -> immediate race winner)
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

    const current = computeEffectiveSosStatus(wrapped.data);
    if (current.menteeId === mentor.id) {
      res.status(400).json({ error: 'SELF_CLAIM', message: 'Bạn không thể tự tiếp nhận yêu cầu SOS do chính mình tạo.' });
      return;
    }

    if (current.status !== 'OPEN' && current.status !== 'WAITING') {
      res.status(409).json({
        error: 'ALREADY_CLAIMED',
        message: `Yêu cầu SOS này đã được tiếp nhận bởi ${current.mentorName || 'Cố vấn khác'}.`,
        ticket: current,
      });
      return;
    }

    const nowMs = Date.now();
    const claimedAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + SOS_WINDOW_MS).toISOString(); // Exact 20-minute live session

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

    const sysMsg: ChatMessageDoc = {
      id: newId('msg'),
      roomType: 'SOS',
      roomId: ticketId,
      senderId: 'system',
      senderName: 'Unimentor SOS',
      senderRole: 'SYSTEM',
      content: `⚡ Cố vấn ${mentor.fullName} (${mentor.studentId}) đã tiếp nhận phiên hỗ trợ SOS! Phòng trao đổi ${SOS_WINDOW_MINUTES} phút đã mở — vui lòng gửi thông báo lỗi hoặc tài liệu PDF/hình ảnh liên quan để được hướng dẫn ngay.`,
      createdAt: claimedAt,
    };
    await saveDoc(COLLECTIONS.CHAT_MESSAGES, sysMsg.id, sysMsg as unknown as Record<string, unknown>);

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
      body: `Phòng trao đổi đếm ngược ${SOS_WINDOW_MINUTES} phút đã mở cho lĩnh vực [${current.tag}]. Vào trao đổi ngay.`,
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

// GET /api/sos/:id/messages — Load SOS room messages
router.get('/:id/messages', async (req: AuthedRequest, res) => {
  try {
    const wrapped = await getDocOrNull<SosTicketDoc>(COLLECTIONS.SOS_TICKETS, String(req.params.id));
    if (!wrapped?.data) {
      res.status(404).json({ error: 'SOS_NOT_FOUND', message: 'Không tìm thấy phòng SOS.' });
      return;
    }
    const ticket = computeEffectiveSosStatus(wrapped.data);
    if (ticket.menteeId !== req.user!.id && ticket.mentorId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Chỉ Mentee và Cố vấn tiếp nhận phiên mới có quyền truy cập phòng trao đổi này.',
      });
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

// POST /api/sos/:id/messages — Send message (+ optional attachment via SynapseOCS) in SOS 20-min chat
router.post('/:id/messages', upload.single('attachment'), async (req: AuthedRequest, res) => {
  try {
    const wrapped = await getDocOrNull<SosTicketDoc>(COLLECTIONS.SOS_TICKETS, String(req.params.id));
    if (!wrapped?.data) {
      res.status(404).json({ error: 'SOS_NOT_FOUND', message: 'Không tìm thấy phòng SOS.' });
      return;
    }

    const ticket = computeEffectiveSosStatus(wrapped.data);
    if (ticket.status !== 'CLAIMED') {
      res.status(400).json({
        error: 'ROOM_CLOSED',
        message:
          ticket.status === 'EXPIRED'
            ? `Phiên SOS ${SOS_WINDOW_MINUTES} phút đã hết giờ.`
            : 'Phòng SOS chưa có Cố vấn tiếp nhận hoặc đã kết thúc.',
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
