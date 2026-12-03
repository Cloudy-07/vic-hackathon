import { COLLECTIONS, QUEUES, STREAM_TOPICS } from '../config/constants';
import { RoadmapDoc, SosTicketDoc, UserDoc } from '../types/models';
import { getDocOrNull, listAllDocs, saveDoc } from '../utils/documents';
import { ensureSynapseAuth, getSynapseClient, isSynapseStatus } from './client';
import { sendAppNotification } from './notifications';
import { publishRealtimeEvent } from './realtime';

let workerTimer: NodeJS.Timeout | null = null;
let workerBusy = false;
let backoffUntil = 0;

let sosMonitorTimer: NodeJS.Timeout | null = null;
let sosMonitorBusy = false;
let sosBackoffUntil = 0;

interface RoadmapReminderPayload {
  roadmapId: string;
  menteeId: string;
  mentorName: string;
  roadmapTitle: string;
}

/**
 * Background worker consuming delayed reminder messages from SynapseQueue.
 * When a scheduled Auto-Roadmap progress reminder becomes ready, it inspects
 * remaining tasks in SynapseBase, sends a SynapseNotification + SSE toast, and acks the job.
 */
export function startRoadmapReminderWorker() {
  if (workerTimer) return;

  workerTimer = setInterval(async () => {
    if (workerBusy || Date.now() < backoffUntil) return;
    workerBusy = true;
    try {
      const auth = await ensureSynapseAuth();
      if (!auth.connected) return;

      const synapse = getSynapseClient();
      const consumed = await synapse.queue.consume(QUEUES.ROADMAP_REMINDERS, {
        maxMessages: 10,
        visibilityTimeoutSeconds: 30,
        consumer: 'unimentor-roadmap-worker',
      });

      const messages = consumed?.messages || [];
      for (const msg of messages) {
        const receipt = msg?.receipt;
        const payload = (msg?.payload || {}) as Partial<RoadmapReminderPayload>;

        try {
          if (payload.roadmapId && payload.menteeId) {
            const roadmapWrap = await getDocOrNull<RoadmapDoc>(COLLECTIONS.ROADMAPS, payload.roadmapId);
            if (roadmapWrap) {
              const roadmap = roadmapWrap.data;
              const remaining = (roadmap.items || []).filter((i) => !i.completed).length;
              if (remaining > 0) {
                const menteeWrap = await getDocOrNull<UserDoc>(COLLECTIONS.USERS, payload.menteeId);
                await sendAppNotification({
                  userId: payload.menteeId,
                  recipientEmail: menteeWrap?.data?.email,
                  type: 'REMINDER',
                  title: `Nhắc tiến độ Auto-Roadmap: ${roadmap.title}`,
                  body: `Bạn còn ${remaining}/${roadmap.items.length} hạng mục chưa hoàn thành từ buổi cố vấn với ${roadmap.mentorName}. Vui lòng cập nhật tiến độ học tập định kỳ.`,
                  link: '/roadmaps',
                  idempotencyKey: `roadmap-rem:${roadmap.id}:${msg.id || Date.now()}`,
                });

                await saveDoc(COLLECTIONS.ROADMAPS, roadmap.id, {
                  ...roadmap,
                  reminderSentAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                } as unknown as Record<string, unknown>);
              }
            }
          }
          if (receipt) {
            await synapse.queue.ack(QUEUES.ROADMAP_REMINDERS, receipt);
          }
        } catch (err) {
          console.warn('[RoadmapWorker] job failed:', (err as Error).message);
          if (receipt) {
            await synapse.queue.nack(QUEUES.ROADMAP_REMINDERS, receipt, {
              requeue: true,
              delaySeconds: 30,
              error: (err as Error).message,
            });
          }
        }
      }
    } catch (err) {
      if (isSynapseStatus(err, 429)) {
        backoffUntil = Date.now() + 20_000;
      }
    } finally {
      workerBusy = false;
    }
  }, 12_000);
}

export function stopRoadmapReminderWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}

/**
 * Background monitor for 20-minute urgent SOS dispatch windows.
 * If an OPEN SOS ticket is unclaimed after 20 minutes, automatically moves it
 * back to WAITING queue ("lui về hàng chờ tiếp tục đợi") and notifies Mentee + Mentors via SynapseStream.
 */
export function startSosDispatchMonitor() {
  if (sosMonitorTimer) return;

  sosMonitorTimer = setInterval(async () => {
    if (sosMonitorBusy || Date.now() < sosBackoffUntil) return;
    sosMonitorBusy = true;
    try {
      const auth = await ensureSynapseAuth();
      if (!auth.connected) return;

      const tickets = await listAllDocs<SosTicketDoc>(COLLECTIONS.SOS_TICKETS);
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      for (const w of tickets) {
        const t = w.data;
        if (t.status === 'OPEN' && t.dispatchExpiresAt && nowMs > Date.parse(t.dispatchExpiresAt)) {
          const updated: SosTicketDoc = {
            ...t,
            status: 'WAITING',
            returnedToQueueAt: nowIso,
            updatedAt: nowIso,
          };
          await saveDoc(COLLECTIONS.SOS_TICKETS, updated.id, updated as unknown as Record<string, unknown>);
          await publishRealtimeEvent(STREAM_TOPICS.SOS, 'SOS_WAITING', updated, {
            key: updated.id,
            targetMentorsOnly: true,
            includeUserIds: [updated.menteeId],
          });
          await sendAppNotification({
            userId: updated.menteeId,
            type: 'SOS',
            title: `Yêu cầu SOS [${updated.tag}] đã chuyển về hàng chờ`,
            body: 'Hết 20 phút điều động khẩn cấp nhưng chưa có Cố vấn tiếp nhận. Yêu cầu đang tiếp tục đợi trong hàng chờ — bạn có thể chờ Cố vấn trực tuyến nhận hoặc kích hoạt điều động lại 20 phút.',
            link: `/sos?ticket=${updated.id}`,
            idempotencyKey: `sos-wait:${updated.id}:r${updated.dispatchRound || 1}`,
          });
        }
      }
    } catch (err) {
      if (isSynapseStatus(err, 429)) {
        sosBackoffUntil = Date.now() + 25_000;
      }
    } finally {
      sosMonitorBusy = false;
    }
  }, 15_000);
}

export function stopSosDispatchMonitor() {
  if (sosMonitorTimer) {
    clearInterval(sosMonitorTimer);
    sosMonitorTimer = null;
  }
}
