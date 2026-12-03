import { NextFunction, Request, Response } from 'express';
import { COLLECTIONS, FASTSTORE_PREFIX } from '../config/constants';
import { ensureSynapseAuth, getSynapseClient, isSynapseStatus } from '../synapse/client';
import { PublicUser, UserDoc, toPublicUser } from '../types/models';
import { verifySessionToken } from '../utils/crypto';
import { getDocOrNull } from '../utils/documents';

export interface AuthedRequest extends Request {
  user?: PublicUser;
  userDoc?: UserDoc;
  sessionJti?: string;
}

export async function requireSynapseReady(_req: Request, res: Response, next: NextFunction) {
  const auth = await ensureSynapseAuth();
  if (!auth.connected) {
    res.status(503).json({
      error: 'SYNAPSEONE_NOT_CONFIGURED',
      message:
        auth.error ||
        'Chưa kết nối được SynapseOne. Hãy điền SYNAPSEONE_API_KEY vào tệp .env rồi khởi động lại server.',
    });
    return;
  }
  next();
}

export async function authenticateToken(token: string): Promise<{
  userDoc: UserDoc;
  publicUser: PublicUser;
  jti: string;
} | null> {
  const payload = verifySessionToken(token);
  if (!payload?.sub || !payload?.jti) return null;

  // Verify active session in Synapse Faststore (enables instant logout/revocation)
  try {
    const exists = await getSynapseClient().faststore.exists(`${FASTSTORE_PREFIX.SESSION}${payload.jti}`);
    if (!exists) return null;
  } catch (err) {
    if (isSynapseStatus(err, 404)) return null;
    // If Faststore has a transient issue, still verify user exists in Base
  }

  const wrapped = await getDocOrNull<UserDoc>(COLLECTIONS.USERS, payload.sub);
  if (!wrapped?.data) return null;

  return {
    userDoc: wrapped.data,
    publicUser: toPublicUser(wrapped.data),
    jti: payload.jti,
  };
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const token = bearer || queryToken;

  if (!token) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Vui lòng đăng nhập để tiếp tục.' });
    return;
  }

  try {
    const result = await authenticateToken(token);
    if (!result) {
      res.status(401).json({ error: 'SESSION_EXPIRED', message: 'Phiên đăng nhập đã hết hạn hoặc đã đăng xuất.' });
      return;
    }
    req.user = result.publicUser;
    req.userDoc = result.userDoc;
    req.sessionJti = result.jti;
    next();
  } catch (err) {
    res.status(500).json({ error: 'AUTH_ERROR', message: (err as Error).message });
  }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'ADMIN') {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Chỉ tài khoản ADMIN mới có quyền thao tác này.' });
    return;
  }
  next();
}

export function requireApprovedMentor(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user || (!req.user.isMentor && req.user.role !== 'ADMIN')) {
    res.status(403).json({
      error: 'MENTOR_REQUIRED',
      message: 'Tính năng này chỉ mở khóa cho sinh viên đã được Admin duyệt làm Mentor.',
    });
    return;
  }
  next();
}
