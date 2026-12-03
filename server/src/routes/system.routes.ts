import { Router } from 'express';
import { COLLECTIONS, MAJORS, SOS_TAGS, SYNAPSE_SERVICE_MAPPING } from '../config/constants';
import { AuthedRequest, authenticateToken, requireAuth, requireSynapseReady } from '../middleware/auth';
import { bootstrapSynapseInfrastructure } from '../synapse/bootstrap';
import { ensureSynapseAuth, getSynapseAuthStatus, getSynapseClient } from '../synapse/client';
import { getRealtimeStats, registerSseClient, startSynapseStreamTailer } from '../synapse/realtime';
import { startRoadmapReminderWorker, startSosDispatchMonitor } from '../synapse/workers';
import { AppNotificationDoc } from '../types/models';
import { newId } from '../utils/crypto';
import { listAllDocs, saveDoc } from '../utils/documents';

const router = Router();

// GET /api/system/status — Live SynapseOne health, credentials status, and architecture service map
router.get('/status', async (_req, res) => {
  const auth = await ensureSynapseAuth();
  let gatewayReady: unknown = null;
  try {
    gatewayReady = await getSynapseClient().health.ready({ throwOnDegraded: false, maxAttempts: 2 });
  } catch (err) {
    gatewayReady = { status: 'unreachable', error: (err as Error).message };
  }

  res.json({
    app: 'Unimentor MVP (VIC Hackathon)',
    synapse: {
      ...getSynapseAuthStatus(),
      connected: auth.connected,
      gatewayReady,
    },
    realtime: getRealtimeStats(),
    majors: MAJORS,
    sosTags: SOS_TAGS,
    serviceMapping: SYNAPSE_SERVICE_MAPPING,
  });
});

// POST /api/system/bootstrap — Trigger idempotent SynapseOne setup manually if needed
router.post('/bootstrap', async (_req, res) => {
  const summary = await bootstrapSynapseInfrastructure(true);
  if (summary.ready) {
    startSynapseStreamTailer();
    startRoadmapReminderWorker();
    startSosDispatchMonitor();
  }
  res.status(summary.ready ? 200 : 503).json(summary);
});

// GET /api/system/notifications — User's in-app notifications stored in SynapseBase
router.get('/notifications', requireSynapseReady, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const items = (await listAllDocs<AppNotificationDoc>(COLLECTIONS.NOTIFICATIONS))
      .map((w) => w.data)
      .filter((n) => n.userId === req.user!.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30);

    res.json({
      notifications: items,
      unreadCount: items.filter((n) => !n.read).length,
    });
  } catch (err) {
    res.status(500).json({ error: 'LIST_NOTIFS_FAILED', message: (err as Error).message });
  }
});

// POST /api/system/notifications/read-all — Mark all user's notifications as read
router.post('/notifications/read-all', requireSynapseReady, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const items = (await listAllDocs<AppNotificationDoc>(COLLECTIONS.NOTIFICATIONS))
      .map((w) => w.data)
      .filter((n) => n.userId === req.user!.id && !n.read);

    for (const n of items) {
      await saveDoc(COLLECTIONS.NOTIFICATIONS, n.id, { ...n, read: true } as unknown as Record<string, unknown>);
    }

    res.json({ ok: true, marked: items.length });
  } catch (err) {
    res.status(500).json({ error: 'READ_NOTIFS_FAILED', message: (err as Error).message });
  }
});

// GET /api/system/realtime — Authenticated Server-Sent Events bridge backed by SynapseStream
router.get('/realtime', async (req, res) => {
  const token =
    typeof req.query.token === 'string'
      ? req.query.token.trim()
      : (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();

  if (!token) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }

  const session = await authenticateToken(token).catch(() => null);
  if (!session) {
    res.status(401).json({ error: 'SESSION_EXPIRED' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const unregister = registerSseClient({
    id: newId('sse'),
    userId: session.publicUser.id,
    role: session.publicUser.role,
    isMentor: session.publicUser.isMentor,
    res,
  });

  req.on('close', () => {
    unregister();
  });
});

export default router;
