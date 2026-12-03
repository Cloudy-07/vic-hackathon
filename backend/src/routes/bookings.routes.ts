import { Router } from 'express';
import multer from 'multer';
import { COLLECTIONS, FASTSTORE_PREFIX, QUEUES, STREAM_TOPICS } from '../config/constants';
import { env } from '../config/env';
import { AuthedRequest, requireApprovedMentor, requireAuth, requireSynapseReady } from '../middleware/auth';
import { generateAutoRoadmapFromSession } from '../services/ai.service';
import { recordMentorshipEdge, syncUserGraphNode } from '../services/graph.service';
import {
  buildMenteeWeeklyAgenda,
  buildMentorWeeklySchedule,
  mergeMentorWeekBusySlots,
  parseCanonicalSlotId,
} from '../services/schedule.service';
import { getPostSessionWorkflowId } from '../synapse/bootstrap';
import { getSynapseClient } from '../synapse/client';
import { uploadChatAttachmentToOcs } from '../synapse/helpers';
import { sendAppNotification } from '../synapse/notifications';
import { publishRealtimeEvent } from '../synapse/realtime';
import {
  AvailabilitySlotDoc,
  BookingDoc,
  ChatAttachment,
  ChatMessageDoc,
  ReviewDoc,
  RoadmapDoc,
  UserDoc,
} from '../types/models';
import { newId } from '../utils/crypto';
import { getDocOrNull, listAllDocs, removeDoc, saveDoc } from '../utils/documents';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

router.use(requireSynapseReady, requireAuth);

// GET /api/bookings/sync?weekOffset=0 — Single-shot synchronized bookings + weekly calendar payload (saves SynapseBase quota)
router.get('/sync', async (req: AuthedRequest, res) => {
  try {
    const weekOffset = Math.max(-1, Math.min(8, Number(req.query.weekOffset || 0) || 0));
    const userId = req.user!.id;
    const allUserBookings = (await listAllDocs<BookingDoc>(COLLECTIONS.BOOKINGS))
      .map((w) => w.data)
      .filter((b) => b.menteeId === userId || b.mentorId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const asMentee = allUserBookings.filter((b) => b.menteeId === userId);
    const asMentor = allUserBookings.filter((b) => b.mentorId === userId);

    const menteeSchedule = buildMenteeWeeklyAgenda(asMentee, weekOffset);
    const weeklySchedule =
      req.user!.isMentor && req.userDoc
        ? buildMentorWeeklySchedule(req.userDoc, asMentor, weekOffset, new Date(), {
            viewerUserId: userId,
            ownAsMenteeBookings: asMentee,
          })
        : null;

    res.json({
      bookings: allUserBookings,
      asMentee,
      asMentor,
      menteeSchedule,
      weeklySchedule,
    });
  } catch (err) {
    res.status(500).json({ error: 'SYNC_BOOKINGS_FAILED', message: (err as Error).message });
  }
});

// GET /api/bookings/mentee-schedule?weekOffset=0 — Synchronized 7-day agenda for Mentee's booked sessions
router.get('/mentee-schedule', async (req: AuthedRequest, res) => {
  try {
    const weekOffset = Math.max(-1, Math.min(8, Number(req.query.weekOffset || 0) || 0));
    const menteeBookings = (await listAllDocs<BookingDoc>(COLLECTIONS.BOOKINGS))
      .map((w) => w.data)
      .filter((b) => b.menteeId === req.user!.id);

    const schedule = buildMenteeWeeklyAgenda(menteeBookings, weekOffset);
    res.json({ schedule });
  } catch (err) {
    res.status(500).json({ error: 'GET_MENTEE_SCHEDULE_FAILED', message: (err as Error).message });
  }
});

// GET /api/bookings/weekly-schedule?weekOffset=0 — Mentor's Google Calendar 7-day grid (includes own Mentee bookings too)
router.get('/weekly-schedule', requireApprovedMentor, async (req: AuthedRequest, res) => {
  try {
    const weekOffset = Math.max(-1, Math.min(8, Number(req.query.weekOffset || 0) || 0));
    const mentor = req.userDoc!;
    const allBookings = (await listAllDocs<BookingDoc>(COLLECTIONS.BOOKINGS)).map((w) => w.data);
    const mentorBookings = allBookings.filter((b) => b.mentorId === mentor.id);
    const ownAsMenteeBookings = allBookings.filter((b) => b.menteeId === mentor.id);

    const schedule = buildMentorWeeklySchedule(mentor, mentorBookings, weekOffset, new Date(), {
      viewerUserId: mentor.id,
      ownAsMenteeBookings,
    });
    res.json({ schedule });
  } catch (err) {
    res.status(500).json({ error: 'GET_WEEKLY_SCHEDULE_FAILED', message: (err as Error).message });
  }
});

// PUT /api/bookings/weekly-schedule — Mentor updates BUSY blocks on Google Calendar 7-day grid
router.put('/weekly-schedule', requireApprovedMentor, async (req: AuthedRequest, res) => {
  try {
    const weekOffset = Math.max(-1, Math.min(8, Number(req.body?.weekOffset || 0) || 0));
    const rawBusyKeys = Array.isArray(req.body?.busyKeys) ? req.body.busyKeys.map(String) : [];
    const preferredMode: 'ONLINE' | 'CAMPUS' =
      req.body?.preferredMode === 'CAMPUS'
        ? 'CAMPUS'
        : req.body?.preferredMode === 'ONLINE'
          ? 'ONLINE'
          : req.userDoc!.preferredMode || 'ONLINE';

    const mentor = req.userDoc!;
    const merged = mergeMentorWeekBusySlots(mentor, weekOffset, rawBusyKeys);
    const now = new Date().toISOString();

    const updatedMentor: UserDoc = {
      ...mentor,
      busySlots: merged.busySlots,
      initializedWeeks: merged.initializedWeeks,
      busyScheduleInitialized: true,
      preferredMode,
      updatedAt: now,
    };

    await saveDoc(COLLECTIONS.USERS, mentor.id, updatedMentor as unknown as Record<string, unknown>);

    const allBookings = (await listAllDocs<BookingDoc>(COLLECTIONS.BOOKINGS)).map((w) => w.data);
    const mentorBookings = allBookings.filter((b) => b.mentorId === mentor.id);
    const ownAsMenteeBookings = allBookings.filter((b) => b.menteeId === mentor.id);

    const schedule = buildMentorWeeklySchedule(updatedMentor, mentorBookings, weekOffset, new Date(), {
      viewerUserId: mentor.id,
      ownAsMenteeBookings,
    });

    await publishRealtimeEvent(
      STREAM_TOPICS.BOOKING,
      'MENTOR_SCHEDULE_UPDATED',
      { mentorId: mentor.id, weekOffset },
      { key: mentor.id }
    );

    res.json({ schedule });
  } catch (err) {
    res.status(500).json({ error: 'UPDATE_WEEKLY_SCHEDULE_FAILED', message: (err as Error).message });
  }
});

// GET /api/bookings/slots/my — Mentor lists their own slots
router.get('/slots/my', requireApprovedMentor, async (req: AuthedRequest, res) => {
  try {
    const slots = (await listAllDocs<AvailabilitySlotDoc>(COLLECTIONS.SLOTS))
      .map((w) => w.data)
      .filter((s) => s.mentorId === req.user!.id)
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
    res.json({ slots });
  } catch (err) {
    res.status(500).json({ error: 'LIST_SLOTS_FAILED', message: (err as Error).message });
  }
});

// POST /api/bookings/slots — Mentor creates an AVAILABLE slot
router.post('/slots', requireApprovedMentor, async (req: AuthedRequest, res) => {
  try {
    const date = String(req.body?.date || '').trim();
    const startTime = String(req.body?.startTime || '').trim();
    const endTime = String(req.body?.endTime || '').trim();
    const mode = req.body?.mode === 'CAMPUS' ? 'CAMPUS' : 'ONLINE';
    const note = String(req.body?.note || '').trim().slice(0, 160);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Ngày hoặc khung giờ không hợp lệ.' });
      return;
    }
    if (endTime <= startTime) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Giờ kết thúc phải sau giờ bắt đầu.' });
      return;
    }

    const slot: AvailabilitySlotDoc = {
      id: newId('slot'),
      mentorId: req.user!.id,
      mentorName: req.user!.fullName,
      date,
      startTime,
      endTime,
      mode,
      note: note || (mode === 'ONLINE' ? 'Trao đổi Online trên Unimentor Chat' : 'Gặp trực tiếp tại thư viện trường'),
      status: 'AVAILABLE',
      createdAt: new Date().toISOString(),
    };

    await saveDoc(COLLECTIONS.SLOTS, slot.id, slot as unknown as Record<string, unknown>);
    res.status(201).json({ slot });
  } catch (err) {
    res.status(500).json({ error: 'CREATE_SLOT_FAILED', message: (err as Error).message });
  }
});

// DELETE /api/bookings/slots/:slotId — Mentor deletes an AVAILABLE slot
router.delete('/slots/:slotId', requireApprovedMentor, async (req: AuthedRequest, res) => {
  try {
    const wrapped = await getDocOrNull<AvailabilitySlotDoc>(COLLECTIONS.SLOTS, String(req.params.slotId));
    if (!wrapped?.data) {
      res.status(404).json({ error: 'SLOT_NOT_FOUND', message: 'Không tìm thấy khung giờ.' });
      return;
    }
    if (wrapped.data.mentorId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn chỉ có thể xóa khung giờ của chính mình.' });
      return;
    }
    if (wrapped.data.status !== 'AVAILABLE') {
      res.status(400).json({ error: 'SLOT_BOOKED', message: 'Khung giờ đã có sinh viên đặt, không thể xóa.' });
      return;
    }

    await removeDoc(COLLECTIONS.SLOTS, wrapped.data.id);
    res.json({ ok: true, id: wrapped.data.id });
  } catch (err) {
    res.status(500).json({ error: 'DELETE_SLOT_FAILED', message: (err as Error).message });
  }
});

// GET /api/bookings — List all bookings for current user (both as Mentee and as Mentor)
router.get('/', async (req: AuthedRequest, res) => {
  try {
    const all = (await listAllDocs<BookingDoc>(COLLECTIONS.BOOKINGS))
      .map((w) => w.data)
      .filter((b) => b.menteeId === req.user!.id || b.mentorId === req.user!.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({
      bookings: all,
      asMentee: all.filter((b) => b.menteeId === req.user!.id),
      asMentor: all.filter((b) => b.mentorId === req.user!.id),
    });
  } catch (err) {
    res.status(500).json({ error: 'LIST_BOOKINGS_FAILED', message: (err as Error).message });
  }
});

// POST /api/bookings — Mentee books an AVAILABLE slot (supports Google Calendar canonical slots + legacy slots, race-protected by Faststore Distributed Lock)
router.post('/', async (req: AuthedRequest, res) => {
  const slotId = String(req.body?.slotId || '').trim();
  const goal = String(req.body?.goal || '').trim();
  const requestedMode: 'ONLINE' | 'CAMPUS' | undefined =
    req.body?.mode === 'CAMPUS' ? 'CAMPUS' : req.body?.mode === 'ONLINE' ? 'ONLINE' : undefined;

  if (!slotId || goal.length < 5) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Vui lòng chọn khung giờ còn trống và nhập mục tiêu buổi học (tối thiểu 5 ký tự).',
    });
    return;
  }

  const parsedCal = parseCanonicalSlotId(slotId);
  const synapse = getSynapseClient();
  const lockKey = parsedCal
    ? `${FASTSTORE_PREFIX.SLOT_LOCK}${parsedCal.mentorId}_${parsedCal.date}_${parsedCal.startTime}`
    : `${FASTSTORE_PREFIX.SLOT_LOCK}${slotId}`;
  let lockToken: string | undefined;

  try {
    const lock = await synapse.faststore.lockAcquire(lockKey, { ttlSeconds: 20, waitMs: 2000 });
    if (!lock?.acquired) {
      res.status(409).json({
        error: 'SLOT_BUSY',
        message: 'Khung giờ này đang có sinh viên khác đặt. Vui lòng chọn khung giờ khác!',
      });
      return;
    }
    lockToken = lock.token;

    let mentorId: string;
    let date: string;
    let startTime: string;
    let endTime: string;
    let mode: 'ONLINE' | 'CAMPUS';
    let legacySlotWrap: Awaited<ReturnType<typeof getDocOrNull<AvailabilitySlotDoc>>> = null;

    if (parsedCal) {
      mentorId = parsedCal.mentorId;
      date = parsedCal.date;
      startTime = parsedCal.startTime;
      endTime = parsedCal.endTime;
      mode = requestedMode || 'ONLINE';
    } else {
      legacySlotWrap = await getDocOrNull<AvailabilitySlotDoc>(COLLECTIONS.SLOTS, slotId);
      if (!legacySlotWrap?.data) {
        res.status(404).json({ error: 'SLOT_NOT_FOUND', message: 'Không tìm thấy khung giờ rảnh.' });
        return;
      }
      if (legacySlotWrap.data.status !== 'AVAILABLE') {
        res.status(409).json({ error: 'SLOT_ALREADY_BOOKED', message: 'Khung giờ này đã được đặt rồi.' });
        return;
      }
      mentorId = legacySlotWrap.data.mentorId;
      date = legacySlotWrap.data.date;
      startTime = legacySlotWrap.data.startTime;
      endTime = legacySlotWrap.data.endTime;
      mode = requestedMode || legacySlotWrap.data.mode;
    }

    if (mentorId === req.user!.id) {
      res.status(400).json({ error: 'SELF_BOOKING', message: 'Bạn không thể tự đặt lịch của chính mình.' });
      return;
    }

    const mentorWrap = await getDocOrNull<UserDoc>(COLLECTIONS.USERS, mentorId);
    if (!mentorWrap?.data || mentorWrap.data.approvalStatus !== 'APPROVED') {
      res.status(404).json({ error: 'MENTOR_NOT_FOUND', message: 'Không tìm thấy thông tin Mentor.' });
      return;
    }
    const mentor = mentorWrap.data;
    if (!requestedMode && parsedCal && mentor.preferredMode) {
      mode = mentor.preferredMode;
    }

    const everyBooking = (await listAllDocs<BookingDoc>(COLLECTIONS.BOOKINGS)).map((w) => w.data);
    const allBookings = everyBooking.filter((b) => b.mentorId === mentor.id);

    // Verify Mentee doesn't already have another active booking at the exact same date & time
    const menteeConflict = everyBooking.find(
      (b) =>
        b.menteeId === req.user!.id &&
        b.date === date &&
        b.startTime === startTime &&
        (b.status === 'PENDING' || b.status === 'CONFIRMED')
    );
    if (menteeConflict) {
      res.status(409).json({
        error: 'MENTEE_SCHEDULE_CONFLICT',
        message: `Bạn đã có lịch hẹn khác với ${menteeConflict.mentorName} vào khung giờ ${date} (${startTime}–${endTime}).`,
      });
      return;
    }

    // Verify not marked BUSY in Mentor's Google Calendar and not already booked
    const conflictBooking = allBookings.find(
      (b) => b.date === date && b.startTime === startTime && (b.status === 'PENDING' || b.status === 'CONFIRMED')
    );
    if (conflictBooking) {
      res.status(409).json({ error: 'SLOT_ALREADY_BOOKED', message: 'Khung giờ này vừa có sinh viên khác đặt.' });
      return;
    }

    if (parsedCal) {
      // Check against Mentor's weekly busy schedule across weeks 0..8
      for (let wOff = 0; wOff <= 8; wOff++) {
        const sched = buildMentorWeeklySchedule(mentor, allBookings, wOff);
        if (date >= sched.weekStart && date <= sched.weekEnd) {
          const cell = sched.cells.find((c) => c.date === date && c.startTime === startTime);
          if (!cell || cell.state !== 'AVAILABLE') {
            res.status(409).json({
              error: 'SLOT_NOT_AVAILABLE',
              message: 'Khung giờ này Cố vấn đã bận hoặc đã qua. Vui lòng chọn khung giờ trống khác.',
            });
            return;
          }
          break;
        }
      }
    }

    const mentee = req.userDoc!;
    const now = new Date().toISOString();
    const bookingId = newId('bkg');

    const booking: BookingDoc = {
      id: bookingId,
      slotId,
      mentorId: mentor.id,
      mentorName: mentor.fullName,
      mentorStudentId: mentor.studentId,
      mentorMajor: mentor.majorCode,
      menteeId: mentee.id,
      menteeName: mentee.fullName,
      menteeStudentId: mentee.studentId,
      menteeMajor: mentee.majorCode,
      date,
      startTime,
      endTime,
      mode,
      goal,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    };

    if (legacySlotWrap?.data) {
      const updatedSlot: AvailabilitySlotDoc = {
        ...legacySlotWrap.data,
        status: 'BOOKED',
        bookingId,
      };
      await saveDoc(
        COLLECTIONS.SLOTS,
        legacySlotWrap.data.id,
        updatedSlot as unknown as Record<string, unknown>,
        legacySlotWrap.version
      );
    }

    await saveDoc(COLLECTIONS.BOOKINGS, bookingId, booking as unknown as Record<string, unknown>);

    await publishRealtimeEvent(STREAM_TOPICS.BOOKING, 'BOOKING_CREATED', booking, {
      key: bookingId,
      targetUserIds: [mentor.id, mentee.id],
    });
    await publishRealtimeEvent(
      STREAM_TOPICS.BOOKING,
      'MENTOR_SCHEDULE_UPDATED',
      { mentorId: mentor.id, bookingId, date, startTime, status: 'PENDING' },
      { key: mentor.id }
    );

    await sendAppNotification({
      userId: mentor.id,
      recipientEmail: mentor.email,
      type: 'BOOKING',
      title: `📅 Yêu cầu đặt lịch 1–1 mới từ ${mentee.fullName}`,
      body: `Khung giờ ${date} (${startTime}–${endTime}) · Mục tiêu: ${goal}`,
      link: '/sessions',
      idempotencyKey: `booking-new:${bookingId}`,
    });

    res.status(201).json({ booking });
  } catch (err) {
    res.status(500).json({ error: 'CREATE_BOOKING_FAILED', message: (err as Error).message });
  } finally {
    if (lockToken) {
      await synapse.faststore.lockRelease(lockKey, lockToken).catch(() => {});
    }
  }
});

// POST /api/bookings/:id/status — Mentor confirms, rejects, or completes a session (triggers Auto-Roadmap!)
router.post('/:id/status', requireApprovedMentor, async (req: AuthedRequest, res) => {
  try {
    const nextStatus = String(req.body?.status || '').toUpperCase();
    const rejectReason = String(req.body?.rejectReason || '').trim();

    if (!['CONFIRMED', 'REJECTED', 'COMPLETED'].includes(nextStatus)) {
      res.status(400).json({ error: 'INVALID_STATUS', message: 'Trạng thái phải là CONFIRMED, REJECTED hoặc COMPLETED.' });
      return;
    }

    const wrap = await getDocOrNull<BookingDoc>(COLLECTIONS.BOOKINGS, String(req.params.id));
    if (!wrap?.data) {
      res.status(404).json({ error: 'BOOKING_NOT_FOUND', message: 'Không tìm thấy lịch hẹn.' });
      return;
    }

    const booking = wrap.data;
    if (booking.mentorId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Chỉ Mentor của buổi hẹn mới có thể cập nhật trạng thái.' });
      return;
    }

    // Strict state transition guards to prevent duplicate Roadmaps or double-counting
    if (booking.status === 'COMPLETED' && nextStatus === 'COMPLETED') {
      const existingRoadmap = booking.roadmapId
        ? (await getDocOrNull<RoadmapDoc>(COLLECTIONS.ROADMAPS, booking.roadmapId))?.data
        : undefined;
      res.json({ booking, roadmap: existingRoadmap });
      return;
    }
    if ((nextStatus === 'CONFIRMED' || nextStatus === 'REJECTED') && booking.status !== 'PENDING') {
      res.status(409).json({
        error: 'INVALID_TRANSITION',
        message: `Chỉ lịch hẹn đang chờ (PENDING) mới có thể chuyển sang ${nextStatus}.`,
      });
      return;
    }
    if (nextStatus === 'COMPLETED' && booking.status !== 'CONFIRMED') {
      res.status(409).json({
        error: 'INVALID_TRANSITION',
        message: 'Chỉ buổi cố vấn đã xác nhận (CONFIRMED) mới có thể chuyển sang trạng thái Hoàn thành.',
      });
      return;
    }

    const now = new Date().toISOString();
    const updatedBooking: BookingDoc = {
      ...booking,
      status: nextStatus as BookingDoc['status'],
      ...(nextStatus === 'REJECTED' ? { rejectReason } : {}),
      ...(nextStatus === 'COMPLETED' ? { completedAt: now } : {}),
      updatedAt: now,
    };

    // If REJECTED, release slot back to AVAILABLE
    if (nextStatus === 'REJECTED') {
      const slotWrap = await getDocOrNull<AvailabilitySlotDoc>(COLLECTIONS.SLOTS, booking.slotId);
      if (slotWrap?.data) {
        await saveDoc(COLLECTIONS.SLOTS, slotWrap.data.id, {
          ...slotWrap.data,
          status: 'AVAILABLE',
          bookingId: undefined,
        });
      }
      await saveDoc(COLLECTIONS.BOOKINGS, booking.id, updatedBooking as unknown as Record<string, unknown>);

      await sendAppNotification({
        userId: booking.menteeId,
        type: 'BOOKING',
        title: `Lịch hẹn với Mentor ${booking.mentorName} đã bị từ chối`,
        body: rejectReason || 'Cố vấn có lịch công tác đột xuất trong khung giờ này. Vui lòng lựa chọn khung giờ khác phù hợp.',
        link: `/mentors/${booking.mentorId}`,
      });

      await publishRealtimeEvent(STREAM_TOPICS.BOOKING, 'BOOKING_UPDATED', updatedBooking, {
        key: booking.id,
        targetUserIds: [booking.mentorId, booking.menteeId],
      });
      await publishRealtimeEvent(
        STREAM_TOPICS.BOOKING,
        'MENTOR_SCHEDULE_UPDATED',
        { mentorId: booking.mentorId, bookingId: booking.id, date: booking.date, startTime: booking.startTime, status: 'REJECTED' },
        { key: booking.mentorId }
      );

      res.json({ booking: updatedBooking });
      return;
    }

    // If CONFIRMED, unlock 1-1 chat room with system greeting
    if (nextStatus === 'CONFIRMED') {
      await saveDoc(COLLECTIONS.BOOKINGS, booking.id, updatedBooking as unknown as Record<string, unknown>);

      const sysMsg: ChatMessageDoc = {
        id: newId('msg'),
        roomType: 'BOOKING',
        roomId: booking.id,
        senderId: 'system',
        senderName: 'Unimentor',
        senderRole: 'SYSTEM',
        content: `✅ Cố vấn ${booking.mentorName} đã xác nhận lịch hẹn (${booking.date} · ${booking.startTime}–${booking.endTime}). Phòng trao đổi 1–1 đã mở khóa — hai bên có thể nhắn tin và gửi tài liệu PDF/hình ảnh đính kèm.`,
        createdAt: now,
      };
      await saveDoc(COLLECTIONS.CHAT_MESSAGES, sysMsg.id, sysMsg as unknown as Record<string, unknown>);

      await sendAppNotification({
        userId: booking.menteeId,
        type: 'BOOKING',
        title: `✅ Cố vấn ${booking.mentorName} đã xác nhận lịch 1–1`,
        body: `Phòng trao đổi 1–1 cho buổi cố vấn ${booking.date} ${booking.startTime} đã mở khóa.`,
        link: `/sessions?booking=${booking.id}`,
      });

      await publishRealtimeEvent(STREAM_TOPICS.BOOKING, 'BOOKING_UPDATED', updatedBooking, {
        key: booking.id,
        targetUserIds: [booking.mentorId, booking.menteeId],
      });
      await publishRealtimeEvent(
        STREAM_TOPICS.BOOKING,
        'MENTOR_SCHEDULE_UPDATED',
        { mentorId: booking.mentorId, bookingId: booking.id, date: booking.date, startTime: booking.startTime, status: 'CONFIRMED' },
        { key: booking.mentorId }
      );
      await publishRealtimeEvent(STREAM_TOPICS.CHAT, 'CHAT_MESSAGE', sysMsg, {
        key: booking.id,
        targetUserIds: [booking.mentorId, booking.menteeId],
      });

      res.json({ booking: updatedBooking });
      return;
    }

    // =========================================================================
    // If COMPLETED -> Full Auto-Roadmap AI Pipeline + SynapseQueue + SynapseFlow + Graph Update!
    // =========================================================================
    const chatMessages = (await listAllDocs<ChatMessageDoc>(COLLECTIONS.CHAT_MESSAGES))
      .map((w) => w.data)
      .filter((m) => m.roomType === 'BOOKING' && m.roomId === booking.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const extracted = await generateAutoRoadmapFromSession(updatedBooking, chatMessages);

    const roadmapId = newId('rmap');
    const reminderScheduledFor = new Date(Date.now() + env.roadmapReminderDelaySeconds * 1000).toISOString();

    // Enqueue delayed reminder job in SynapseQueue
    let reminderQueueMessageId: string | undefined;
    try {
      const qRes = (await getSynapseClient().queue.publish(
        QUEUES.ROADMAP_REMINDERS,
        {
          roadmapId,
          bookingId: booking.id,
          menteeId: booking.menteeId,
          mentorName: booking.mentorName,
          roadmapTitle: extracted.title,
        },
        {
          delaySeconds: env.roadmapReminderDelaySeconds,
          dedupeKey: `roadmap-reminder:${roadmapId}`,
        }
      )) as { id?: string; message?: { id?: string } };
      reminderQueueMessageId = qRes?.id || qRes?.message?.id;
    } catch (err) {
      console.warn('[SynapseQueue] schedule reminder warning:', (err as Error).message);
    }

    // Execute SynapseFlow post-session workflow (best-effort audit automation)
    let workflowExecutionId: string | undefined;
    const wfId = getPostSessionWorkflowId();
    if (wfId) {
      try {
        const exec = (await getSynapseClient().workflow.executeWorkflow(wfId, {
          bookingId: booking.id,
          roadmapId,
          mentorId: booking.mentorId,
          menteeId: booking.menteeId,
          tasksCount: extracted.items.length,
        })) as { id?: string; executionId?: string };
        workflowExecutionId = exec?.id || exec?.executionId;
      } catch {
        // Non-fatal
      }
    }

    const roadmap: RoadmapDoc = {
      id: roadmapId,
      bookingId: booking.id,
      mentorId: booking.mentorId,
      mentorName: booking.mentorName,
      menteeId: booking.menteeId,
      menteeName: booking.menteeName,
      title: extracted.title,
      summary: extracted.summary,
      items: extracted.items,
      reminderQueueMessageId,
      workflowExecutionId,
      reminderScheduledFor,
      createdAt: now,
      updatedAt: now,
    };

    updatedBooking.roadmapId = roadmapId;
    updatedBooking.workflowExecutionId = workflowExecutionId;

    await saveDoc(COLLECTIONS.ROADMAPS, roadmapId, roadmap as unknown as Record<string, unknown>);
    await saveDoc(COLLECTIONS.BOOKINGS, booking.id, updatedBooking as unknown as Record<string, unknown>);

    // Update Mentor session count & SynapseBase Property Graph edge (Mentor -> Mentee)
    const [mentorWrap, menteeWrap] = await Promise.all([
      getDocOrNull<UserDoc>(COLLECTIONS.USERS, booking.mentorId),
      getDocOrNull<UserDoc>(COLLECTIONS.USERS, booking.menteeId),
    ]);

    if (mentorWrap?.data) {
      const nextMentor: UserDoc = {
        ...mentorWrap.data,
        sessionsCompleted: (mentorWrap.data.sessionsCompleted || 0) + 1,
        updatedAt: now,
      };
      await saveDoc(COLLECTIONS.USERS, nextMentor.id, nextMentor as unknown as Record<string, unknown>);
      await syncUserGraphNode(nextMentor);
      if (menteeWrap?.data) {
        await recordMentorshipEdge(nextMentor, menteeWrap.data, {
          topic: booking.goal.slice(0, 60),
        });
      }
    }

    // System message announcing Auto-Roadmap inside the chat room
    const sysMsg: ChatMessageDoc = {
      id: newId('msg'),
      roomType: 'BOOKING',
      roomId: booking.id,
      senderId: 'system',
      senderName: 'Unimentor AI',
      senderRole: 'SYSTEM',
      content: `Buổi cố vấn đã hoàn tất. Hệ thống AI đã tự động trích xuất lộ trình học tập "${roadmap.title}" gồm ${roadmap.items.length} hạng mục kèm mốc thời gian và thiết lập nhắc nhở tự động qua SynapseQueue. Mời học viên gửi đánh giá (1–5 sao) cho cố vấn.`,
      createdAt: new Date().toISOString(),
    };
    await saveDoc(COLLECTIONS.CHAT_MESSAGES, sysMsg.id, sysMsg as unknown as Record<string, unknown>);

    await sendAppNotification({
      userId: booking.menteeId,
      recipientEmail: menteeWrap?.data?.email,
      type: 'ROADMAP',
      title: `Lộ trình học tập tự động đã sẵn sàng: ${roadmap.title}`,
      body: `Hệ thống AI đã tạo ${roadmap.items.length} hạng mục kèm hạn hoàn thành từ buổi cố vấn với ${booking.mentorName}. Vui lòng cập nhật tiến độ và gửi đánh giá buổi học.`,
      link: '/roadmaps',
      idempotencyKey: `roadmap-created:${roadmapId}`,
    });

    await publishRealtimeEvent(STREAM_TOPICS.BOOKING, 'BOOKING_COMPLETED', { booking: updatedBooking, roadmap }, {
      key: booking.id,
      targetUserIds: [booking.mentorId, booking.menteeId],
    });
    await publishRealtimeEvent(
      STREAM_TOPICS.BOOKING,
      'MENTOR_SCHEDULE_UPDATED',
      { mentorId: booking.mentorId, bookingId: booking.id, date: booking.date, startTime: booking.startTime, status: 'COMPLETED' },
      { key: booking.mentorId }
    );
    await publishRealtimeEvent(STREAM_TOPICS.CHAT, 'CHAT_MESSAGE', sysMsg, {
      key: booking.id,
      targetUserIds: [booking.mentorId, booking.menteeId],
    });

    res.json({ booking: updatedBooking, roadmap });
  } catch (err) {
    res.status(500).json({ error: 'UPDATE_BOOKING_STATUS_FAILED', message: (err as Error).message });
  }
});

// GET /api/bookings/:id/messages — Load 1-1 booking chat messages
router.get('/:id/messages', async (req: AuthedRequest, res) => {
  try {
    const wrap = await getDocOrNull<BookingDoc>(COLLECTIONS.BOOKINGS, String(req.params.id));
    if (!wrap?.data) {
      res.status(404).json({ error: 'BOOKING_NOT_FOUND', message: 'Không tìm thấy buổi hẹn.' });
      return;
    }
    const booking = wrap.data;
    if (booking.menteeId !== req.user!.id && booking.mentorId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn không có quyền xem phòng chat này.' });
      return;
    }
    if (!['CONFIRMED', 'COMPLETED'].includes(booking.status)) {
      res.status(403).json({
        error: 'CHAT_LOCKED',
        message: 'Phòng Chat 1–1 chỉ mở khóa khi Mentor xác nhận lịch hẹn (CONFIRMED).',
      });
      return;
    }

    const messages = (await listAllDocs<ChatMessageDoc>(COLLECTIONS.CHAT_MESSAGES))
      .map((w) => w.data)
      .filter((m) => m.roomType === 'BOOKING' && m.roomId === booking.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    res.json({ booking, messages });
  } catch (err) {
    res.status(500).json({ error: 'LIST_MESSAGES_FAILED', message: (err as Error).message });
  }
});

// POST /api/bookings/:id/messages — Send realtime 1-1 message (+ optional 1 image/file via SynapseOCS)
router.post('/:id/messages', upload.single('attachment'), async (req: AuthedRequest, res) => {
  try {
    const wrap = await getDocOrNull<BookingDoc>(COLLECTIONS.BOOKINGS, String(req.params.id));
    if (!wrap?.data) {
      res.status(404).json({ error: 'BOOKING_NOT_FOUND', message: 'Không tìm thấy buổi hẹn.' });
      return;
    }
    const booking = wrap.data;
    const user = req.user!;
    if (booking.menteeId !== user.id && booking.mentorId !== user.id) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn không phải thành viên buổi hẹn này.' });
      return;
    }
    if (!['CONFIRMED', 'COMPLETED'].includes(booking.status)) {
      res.status(403).json({ error: 'CHAT_LOCKED', message: 'Phòng chat chưa được mở khóa.' });
      return;
    }

    const content = String(req.body?.content || '').trim();
    if (!content && !req.file) {
      res.status(400).json({ error: 'EMPTY_MESSAGE', message: 'Vui lòng nhập nội dung hoặc đính kèm 1 ảnh/tệp.' });
      return;
    }

    const attachment: ChatAttachment | undefined = req.file
      ? await uploadChatAttachmentToOcs(`booking-chat/${booking.id}`, req.file)
      : undefined;

    const msg: ChatMessageDoc = {
      id: newId('msg'),
      roomType: 'BOOKING',
      roomId: booking.id,
      senderId: user.id,
      senderName: user.fullName,
      senderRole: booking.mentorId === user.id ? 'MENTOR' : 'MENTEE',
      content: content || (attachment ? `Đã gửi tệp đính kèm: ${attachment.fileName}` : ''),
      attachment,
      createdAt: new Date().toISOString(),
    };

    await saveDoc(COLLECTIONS.CHAT_MESSAGES, msg.id, msg as unknown as Record<string, unknown>);

    await publishRealtimeEvent(STREAM_TOPICS.CHAT, 'CHAT_MESSAGE', msg, {
      key: booking.id,
      targetUserIds: [booking.mentorId, booking.menteeId],
    });

    res.status(201).json({ message: msg });
  } catch (err) {
    res.status(500).json({ error: 'SEND_MESSAGE_FAILED', message: (err as Error).message });
  }
});

// POST /api/bookings/:id/review — Mentee rates Mentor 1-5 stars after COMPLETED
router.post('/:id/review', async (req: AuthedRequest, res) => {
  try {
    const rating = Number(req.body?.rating);
    const comment = String(req.body?.comment || '').trim().slice(0, 600);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'INVALID_RATING', message: 'Điểm đánh giá phải từ 1 đến 5 sao.' });
      return;
    }

    const wrap = await getDocOrNull<BookingDoc>(COLLECTIONS.BOOKINGS, String(req.params.id));
    if (!wrap?.data) {
      res.status(404).json({ error: 'BOOKING_NOT_FOUND', message: 'Không tìm thấy buổi hẹn.' });
      return;
    }
    const booking = wrap.data;
    if (booking.menteeId !== req.user!.id) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Chỉ Mentee của buổi học mới có thể gửi đánh giá.' });
      return;
    }
    if (booking.status !== 'COMPLETED') {
      res.status(400).json({ error: 'NOT_COMPLETED', message: 'Chỉ đánh giá sau khi buổi học đã hoàn thành.' });
      return;
    }
    if (booking.reviewId) {
      res.status(409).json({ error: 'ALREADY_REVIEWED', message: 'Bạn đã đánh giá buổi học này rồi.' });
      return;
    }

    const now = new Date().toISOString();
    const review: ReviewDoc = {
      id: newId('rev'),
      bookingId: booking.id,
      mentorId: booking.mentorId,
      menteeId: req.user!.id,
      menteeName: req.user!.fullName,
      menteeStudentId: req.user!.studentId,
      rating,
      comment: comment || 'Buổi cố vấn rất hữu ích và rõ ràng!',
      createdAt: now,
    };

    await saveDoc(COLLECTIONS.REVIEWS, review.id, review as unknown as Record<string, unknown>);
    await saveDoc(COLLECTIONS.BOOKINGS, booking.id, {
      ...booking,
      reviewId: review.id,
      updatedAt: now,
    });

    // Recompute Mentor rating average
    const mentorWrap = await getDocOrNull<UserDoc>(COLLECTIONS.USERS, booking.mentorId);
    if (mentorWrap?.data) {
      const mentorReviews = (await listAllDocs<ReviewDoc>(COLLECTIONS.REVIEWS))
        .map((w) => w.data)
        .filter((r) => r.mentorId === booking.mentorId);
      const count = mentorReviews.length;
      const avg = count > 0 ? Number((mentorReviews.reduce((s, r) => s + r.rating, 0) / count).toFixed(2)) : rating;

      const updatedMentor: UserDoc = {
        ...mentorWrap.data,
        ratingAvg: avg,
        ratingCount: count,
        updatedAt: now,
      };
      await saveDoc(COLLECTIONS.USERS, updatedMentor.id, updatedMentor as unknown as Record<string, unknown>);
      await syncUserGraphNode(updatedMentor);
    }

    res.status(201).json({ review });
  } catch (err) {
    res.status(500).json({ error: 'CREATE_REVIEW_FAILED', message: (err as Error).message });
  }
});

export default router;
