import { COLLECTIONS, STREAM_TOPICS } from '../config/constants';
import { AppNotificationDoc } from '../types/models';
import { newId } from '../utils/crypto';
import { saveDoc } from '../utils/documents';
import { ensureSynapseAuth, getSynapseClient } from './client';
import { publishRealtimeEvent } from './realtime';

export async function sendAppNotification(params: {
  userId: string;
  recipientEmail?: string;
  type: AppNotificationDoc['type'];
  title: string;
  body: string;
  link?: string;
  idempotencyKey?: string;
}): Promise<AppNotificationDoc> {
  let synapseNotificationId: string | undefined;

  // 1. Dispatch via SynapseNotifications (outbox + audit log)
  try {
    const auth = await ensureSynapseAuth();
    if (auth.connected) {
      const res = await getSynapseClient().notifications.send({
        channels: ['log'],
        recipient: {
          userId: params.userId,
          ...(params.recipientEmail ? { email: params.recipientEmail } : {}),
        },
        subject: params.title,
        body: params.body,
        idempotencyKey: params.idempotencyKey || `${params.type}:${params.userId}:${Date.now()}`,
      });
      synapseNotificationId = res?.notifications?.[0]?.id;
    }
  } catch (err) {
    console.warn('[SynapseNotifications] warning:', (err as Error).message);
  }

  // 2. Persist in-app notification in SynapseBase
  const doc: AppNotificationDoc = {
    id: newId('notif'),
    userId: params.userId,
    type: params.type,
    title: params.title,
    body: params.body,
    link: params.link,
    read: false,
    synapseNotificationId,
    createdAt: new Date().toISOString(),
  };

  try {
    await saveDoc(COLLECTIONS.NOTIFICATIONS, doc.id, doc as unknown as Record<string, unknown>);
  } catch (err) {
    console.warn('[SynapseBase] save notification warning:', (err as Error).message);
  }

  // 3. Push live via SynapseStream + SSE
  await publishRealtimeEvent(STREAM_TOPICS.NOTIFICATION, 'NOTIFICATION_NEW', doc, {
    key: params.userId,
    targetUserIds: [params.userId],
  });

  return doc;
}
