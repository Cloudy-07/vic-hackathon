import { Router } from 'express';
import { z } from 'zod';
import { COLLECTIONS, FASTSTORE_PREFIX, parseStudentId } from '../config/constants';
import { AuthedRequest, requireAuth, requireSynapseReady } from '../middleware/auth';
import { syncUserGraphNode } from '../services/graph.service';
import { getSynapseClient } from '../synapse/client';
import { clearMentorPresence, isMentorOnline, setMentorPresence } from '../synapse/helpers';
import { AppNotificationDoc, UserDoc, toPublicUser } from '../types/models';
import { hashPassword, newId, pickAvatarColor, signSessionToken, verifyPassword } from '../utils/crypto';
import { listAllDocs, saveDoc } from '../utils/documents';

const router = Router();
router.use(requireSynapseReady);

const registerSchema = z.object({
  email: z.string().email('Email không hợp lệ').transform((v) => v.trim().toLowerCase()),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
  fullName: z.string().min(2, 'Họ tên tối thiểu 2 ký tự').max(80),
  studentId: z.string().min(7, 'Mã sinh viên không hợp lệ'),
  bio: z.string().max(400).optional(),
});

const loginSchema = z.object({
  email: z.string().email('Email không hợp lệ').transform((v) => v.trim().toLowerCase()),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

router.post('/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message });
      return;
    }

    const { email, password, fullName, studentId, bio } = parsed.data;
    const parsedId = parseStudentId(studentId);
    if (!parsedId) {
      res.status(400).json({
        error: 'INVALID_STUDENT_ID',
        message:
          'Mã sinh viên phải đúng định dạng: 2 số khóa (15–26) + 2 chữ mã ngành (IT, GT, DA, EF, EL, DM, CE) + 3 số. Ví dụ: 23IT432.',
      });
      return;
    }

    const existingUsers = await listAllDocs<UserDoc>(COLLECTIONS.USERS);
    if (existingUsers.some((u) => u.data.email?.toLowerCase() === email)) {
      res.status(409).json({ error: 'EMAIL_EXISTS', message: 'Email này đã được đăng ký.' });
      return;
    }
    if (existingUsers.some((u) => u.data.studentId?.toUpperCase() === parsedId.studentId)) {
      res.status(409).json({ error: 'STUDENT_ID_EXISTS', message: 'Mã sinh viên này đã tồn tại trên hệ thống.' });
      return;
    }

    const now = new Date().toISOString();
    const user: UserDoc = {
      id: newId('usr'),
      email,
      passwordHash: hashPassword(password),
      fullName: fullName.trim(),
      studentId: parsedId.studentId,
      cohort: parsedId.cohort,
      cohortNumber: parsedId.cohortNumber,
      majorCode: parsedId.majorCode,
      majorName: parsedId.majorName,
      role: 'MEMBER',
      approvalStatus: 'NONE',
      avatarColor: pickAvatarColor(parsedId.studentId),
      bio: bio?.trim() || `Sinh viên ${parsedId.cohort} ngành ${parsedId.majorName}.`,
      headline: `Sinh viên ${parsedId.cohort} · ${parsedId.majorCode}`,
      skills: [],
      experience: '',
      knowledgeSummary: '',
      cvFiles: [],
      sessionsCompleted: 0,
      sosResolved: 0,
      ratingAvg: 5,
      ratingCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    await saveDoc(COLLECTIONS.USERS, user.id, user as unknown as Record<string, unknown>);
    await syncUserGraphNode(user);

    const jti = newId('ses');
    const token = signSessionToken({ sub: user.id, jti, role: user.role, email: user.email });
    await getSynapseClient().faststore.set(
      `${FASTSTORE_PREFIX.SESSION}${jti}`,
      { userId: user.id, role: user.role, createdAt: now },
      { ttlSeconds: 86_400 }
    );

    res.status(201).json({
      token,
      user: toPublicUser(user),
    });
  } catch (err) {
    res.status(500).json({ error: 'REGISTER_FAILED', message: (err as Error).message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message });
      return;
    }

    const { email, password } = parsed.data;
    const users = await listAllDocs<UserDoc>(COLLECTIONS.USERS);
    const match = users.find((u) => u.data.email?.toLowerCase() === email);

    if (!match || !verifyPassword(password, match.data.passwordHash)) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu chưa chính xác.' });
      return;
    }

    const user = match.data;
    const jti = newId('ses');
    const token = signSessionToken({ sub: user.id, jti, role: user.role, email: user.email });

    await getSynapseClient().faststore.set(
      `${FASTSTORE_PREFIX.SESSION}${jti}`,
      { userId: user.id, role: user.role, loginAt: new Date().toISOString() },
      { ttlSeconds: 86_400 }
    );

    // If approved mentor, automatically mark online in Faststore for SOS 15m
    let isOnline = false;
    if (user.approvalStatus === 'APPROVED') {
      isOnline = true;
      await setMentorPresence(user, 180).catch(() => {});
    }

    res.json({
      token,
      user: toPublicUser(user, isOnline),
    });
  } catch (err) {
    res.status(500).json({ error: 'LOGIN_FAILED', message: (err as Error).message });
  }
});

router.post('/logout', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const synapse = getSynapseClient();
    if (req.sessionJti) {
      await synapse.faststore.delete(`${FASTSTORE_PREFIX.SESSION}${req.sessionJti}`).catch(() => {});
    }
    if (req.user?.id) {
      await clearMentorPresence(req.user.id);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'LOGOUT_FAILED', message: (err as Error).message });
  }
});

router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const user = req.userDoc!;
    const isOnline = user.approvalStatus === 'APPROVED' ? await isMentorOnline(user.id) : false;

    const notifs = (await listAllDocs<AppNotificationDoc>(COLLECTIONS.NOTIFICATIONS))
      .map((w) => w.data)
      .filter((n) => n.userId === user.id && !n.read);

    res.json({
      user: toPublicUser(user, isOnline),
      unreadNotifications: notifs.length,
    });
  } catch (err) {
    res.status(500).json({ error: 'ME_FAILED', message: (err as Error).message });
  }
});

router.post('/presence', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const user = req.userDoc!;
    const online = req.body?.online !== false;

    if (user.approvalStatus !== 'APPROVED') {
      res.json({ online: false, message: 'Chỉ Cố vấn đã phê duyệt mới bật trạng thái sẵn sàng hỗ trợ SOS.' });
      return;
    }

    if (online) {
      await setMentorPresence(user, 180);
    } else {
      await clearMentorPresence(user.id);
    }

    res.json({ online, ttlSeconds: online ? 180 : 0 });
  } catch (err) {
    res.status(500).json({ error: 'PRESENCE_FAILED', message: (err as Error).message });
  }
});

router.patch('/profile', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const user = req.userDoc!;
    const bio = typeof req.body?.bio === 'string' ? req.body.bio.trim().slice(0, 500) : user.bio;
    const headline =
      typeof req.body?.headline === 'string' ? req.body.headline.trim().slice(0, 120) : user.headline;
    const skills = Array.isArray(req.body?.skills)
      ? req.body.skills.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 12)
      : user.skills;

    const updated: UserDoc = {
      ...user,
      bio,
      headline,
      skills,
      updatedAt: new Date().toISOString(),
    };
    await saveDoc(COLLECTIONS.USERS, user.id, updated as unknown as Record<string, unknown>);
    await syncUserGraphNode(updated);
    res.json({ user: toPublicUser(updated) });
  } catch (err) {
    res.status(500).json({ error: 'PROFILE_UPDATE_FAILED', message: (err as Error).message });
  }
});

export default router;
