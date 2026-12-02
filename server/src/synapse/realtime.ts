import { Response } from 'express';
import { STREAM_TOPICS } from '../config/constants';
import { ensureSynapseAuth, getSynapseClient, isSynapseStatus } from './client';
import { UserRole } from '../types/models';

export interface RealtimeEnvelope {
  id: string;
  topic: string;
  eventType: string;
  data: unknown;
  targetUserIds?: string[];
  includeUserIds?: string[];
  targetMentorsOnly?: boolean;
  timestamp: string;
}

interface SseClient {
  id: string;
  userId: string;
  role: UserRole;
  isMentor: boolean;
  res: Response;
}

const clients = new Map<string, SseClient>();
const seenEventIds = new Set<string>();
const topicCursors = new Map<string, string>();
let pollTimer: NodeJS.Timeout | null = null;
let polling = false;
let backoffUntil = 0;

function rememberEventId(id: string): boolean {
  if (seenEventIds.has(id)) return false;
  seenEventIds.add(id);
  if (seenEventIds.size > 2000) {
    const first = seenEventIds.values().next().value;
    if (first) seenEventIds.delete(first);
  }
  return true;
}

function shouldDeliver(client: SseClient, envelope: RealtimeEnvelope): boolean {
  if (envelope.includeUserIds?.includes(client.userId)) return true;
  if (envelope.targetUserIds && envelope.targetUserIds.length > 0) {
    return envelope.targetUserIds.includes(client.userId);
  }
  if (envelope.targetMentorsOnly) {
    return client.isMentor || client.role === 'ADMIN';
  }
  return true;
}

function dispatchToLocalClients(envelope: RealtimeEnvelope) {
  const payload = `event: ${envelope.eventType}\ndata: ${JSON.stringify(envelope)}\n\n`;
  for (const client of clients.values()) {
    if (!shouldDeliver(client, envelope)) continue;
    try {
      client.res.write(payload);
    } catch {
      clients.delete(client.id);
    }
  }
}

export function registerSseClient(client: SseClient): () => void {
  clients.set(client.id, client);

  try {
    client.res.write(
      `event: CONNECTED\ndata: ${JSON.stringify({
        ok: true,
        userId: client.userId,
        connectedClients: clients.size,
        timestamp: new Date().toISOString(),
      })}\n\n`
    );
  } catch {
    clients.delete(client.id);
  }

  const heartbeat = setInterval(() => {
    try {
      client.res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      clients.delete(client.id);
    }
  }, 20_000);

  return () => {
    clearInterval(heartbeat);
    clients.delete(client.id);
  };
}

/**
 * Publishes an event to SynapseStream AND pushes instantaneously to connected SSE clients.
 */
export async function publishRealtimeEvent(
  topic: string,
  eventType: string,
  data: unknown,
  opts?: {
    key?: string;
    targetUserIds?: string[];
    includeUserIds?: string[];
    targetMentorsOnly?: boolean;
  }
): Promise<RealtimeEnvelope> {
  const timestamp = new Date().toISOString();
  const payload = {
    eventType,
    data,
    targetUserIds: opts?.targetUserIds,
    includeUserIds: opts?.includeUserIds,
    targetMentorsOnly: opts?.targetMentorsOnly,
    timestamp,
  };

  let eventId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  try {
    const auth = await ensureSynapseAuth();
    if (auth.connected) {
      const res = await getSynapseClient().stream.publish(topic, payload, {
        key: opts?.key || eventType,
      });
      if (res?.event?.id) {
        eventId = res.event.id;
        topicCursors.set(topic, eventId);
      }
    }
  } catch (err) {
    console.warn(`[SynapseStream] publish warning (${topic}):`, (err as Error).message);
  }

  const envelope: RealtimeEnvelope = {
    id: eventId,
    topic,
    eventType,
    data,
    targetUserIds: opts?.targetUserIds,
    includeUserIds: opts?.includeUserIds,
    targetMentorsOnly: opts?.targetMentorsOnly,
    timestamp,
  };

  if (rememberEventId(eventId)) {
    dispatchToLocalClients(envelope);
  }

  return envelope;
}

async function advanceCursorToTail(topic: string): Promise<string> {
  const synapse = getSynapseClient();
  let cursor = '0-0';
  for (let page = 0; page < 10; page++) {
    const res = await synapse.stream.read(topic, { fromId: cursor, count: 100 });
    const list = res?.events || [];
    const fresh = list.filter((e) => e?.id && e.id !== cursor);
    if (fresh.length === 0) break;
    cursor = fresh[fresh.length - 1].id;
    if (list.length < 100) break;
  }
  return cursor;
}

/**
 * Tails SynapseStream topics so events published from other instances or CLI/workflows
 * are also pushed to browser SSE clients in realtime.
 */
export function startSynapseStreamTailer() {
  if (pollTimer) return;

  pollTimer = setInterval(async () => {
    if (polling || clients.size === 0 || Date.now() < backoffUntil) return;
    polling = true;
    try {
      const auth = await ensureSynapseAuth();
      if (!auth.connected) return;
      const synapse = getSynapseClient();

      for (const topic of Object.values(STREAM_TOPICS)) {
        try {
          const fromId = topicCursors.get(topic);
          if (!fromId) {
            const tail = await advanceCursorToTail(topic);
            topicCursors.set(topic, tail);
            continue;
          }

          const res = await synapse.stream.read(topic, { fromId, count: 50 });
          const events = res?.events || [];
          for (const ev of events) {
            if (!ev?.id || ev.id === fromId) continue;
            topicCursors.set(topic, ev.id);
            if (!rememberEventId(ev.id)) continue;

            const body = (ev.payload || {}) as Partial<RealtimeEnvelope>;
            if (!body.eventType) continue;

            dispatchToLocalClients({
              id: ev.id,
              topic,
              eventType: body.eventType,
              data: body.data,
              targetUserIds: body.targetUserIds,
              includeUserIds: body.includeUserIds,
              targetMentorsOnly: body.targetMentorsOnly,
              timestamp: body.timestamp || new Date(ev.timestamp || Date.now()).toISOString(),
            });
          }
        } catch (err) {
          if (isSynapseStatus(err, 429)) {
            backoffUntil = Date.now() + 15_000;
            break;
          }
        }
      }
    } finally {
      polling = false;
    }
  }, 4000);
}

export function stopSynapseStreamTailer() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

export function getRealtimeStats() {
  return {
    connectedSseClients: clients.size,
    trackedTopics: Object.values(STREAM_TOPICS),
  };
}
