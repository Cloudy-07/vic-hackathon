import { COLLECTIONS, QUEUES, STREAM_TOPICS } from '../config/constants';
import { env } from '../config/env';
import { ensureSynapseAuth, formatSynapseError, getBase, getSynapseClient, isSynapseStatus } from './client';

export interface BootstrapSummary {
  ready: boolean;
  collections: string[];
  bucket: string;
  topics: string[];
  queues: string[];
  workflowId?: string;
  warnings: string[];
}

let cachedWorkflowId: string | undefined;
let bootDone = false;

export function getPostSessionWorkflowId(): string | undefined {
  return cachedWorkflowId;
}

async function ignoreConflict(fn: () => Promise<unknown>, label: string, warnings: string[]) {
  try {
    await fn();
  } catch (err) {
    if (isSynapseStatus(err, 409) || isSynapseStatus(err, 400)) {
      const msg = formatSynapseError(err).toLowerCase();
      if (msg.includes('exist') || msg.includes('already') || msg.includes('duplicate')) {
        return;
      }
    }
    warnings.push(`${label}: ${formatSynapseError(err)}`);
  }
}

export async function bootstrapSynapseInfrastructure(force = false): Promise<BootstrapSummary> {
  const warnings: string[] = [];
  const auth = await ensureSynapseAuth();
  if (!auth.connected) {
    return {
      ready: false,
      collections: [],
      bucket: env.synapse.ocsBucket,
      topics: [],
      queues: [],
      warnings: [auth.error || 'Chưa kết nối được SynapseOne'],
    };
  }

  if (bootDone && !force) {
    return {
      ready: true,
      collections: Object.values(COLLECTIONS),
      bucket: env.synapse.ocsBucket,
      topics: Object.values(STREAM_TOPICS),
      queues: Object.values(QUEUES),
      workflowId: cachedWorkflowId,
      warnings,
    };
  }

  const client = getSynapseClient();
  const base = getBase();

  // 0. Create custom SynapseBase database namespace if configured
  if (env.synapse.baseDatabase) {
    await ignoreConflict(
      () =>
        client.base.createDatabase({
          name: env.synapse.baseDatabase!,
          description: 'Unimentor Hackathon Database',
        }),
      `database:${env.synapse.baseDatabase}`,
      warnings
    );
  }

  // 1. SynapseBase collections (with vector mapping on vector-searchable collections)
  const existingCollections = new Set<string>();
  try {
    const list = await base.listCollections();
    for (const c of list || []) {
      if (c?.name) existingCollections.add(c.name);
    }
  } catch (err) {
    warnings.push(`listCollections: ${formatSynapseError(err)}`);
  }

  const vectorCollections = new Set<string>([COLLECTIONS.KNOWLEDGE_CHUNKS, COLLECTIONS.USERS]);

  for (const name of Object.values(COLLECTIONS)) {
    if (existingCollections.has(name)) continue;
    await ignoreConflict(
      () =>
        base.createCollection({
          name,
          description: `Unimentor collection: ${name}`,
          ...(vectorCollections.has(name)
            ? {
                mapping: {
                  additional: true,
                  fields:
                    name === COLLECTIONS.KNOWLEDGE_CHUNKS
                      ? {
                          embedding: { path: 'embedding', type: 'vector', metric: 'cosine' },
                        }
                      : {
                          mentorEmbedding: { path: 'mentorEmbedding', type: 'vector', metric: 'cosine' },
                        },
                },
              }
            : {}),
        }),
      `collection:${name}`,
      warnings
    );
  }

  // 2. SynapseOCS bucket
  try {
    const head = await client.ocs.headBucket(env.synapse.ocsBucket);
    if (!head) {
      await ignoreConflict(
        () => client.ocs.createBucket(env.synapse.ocsBucket, { quotaBytes: 512 * 1024 * 1024 }),
        `ocsBucket:${env.synapse.ocsBucket}`,
        warnings
      );
    }
  } catch {
    await ignoreConflict(
      () => client.ocs.createBucket(env.synapse.ocsBucket, { quotaBytes: 512 * 1024 * 1024 }),
      `ocsBucket:${env.synapse.ocsBucket}`,
      warnings
    );
  }

  // 3. SynapseStream topics
  for (const topic of Object.values(STREAM_TOPICS)) {
    await ignoreConflict(
      () => client.stream.createTopic(topic, { maxLen: 20_000, retentionMs: 7 * 24 * 3600 * 1000 }),
      `streamTopic:${topic}`,
      warnings
    );
  }

  // 4. SynapseQueue for Auto-Roadmap reminders
  for (const queue of Object.values(QUEUES)) {
    await ignoreConflict(
      () => client.queue.createQueue(queue, { maxAttempts: 5, visibilityTimeoutSeconds: 30 }),
      `queue:${queue}`,
      warnings
    );
  }

  // 5. SynapseNotifications templates (best-effort)
  const templates = [
    {
      slug: 'unimentor-mentor-approved',
      name: 'Unimentor - Phê duyệt hồ sơ Mentor',
      subject: '[Unimentor] Hồ sơ cố vấn của {{name}} đã được phê duyệt',
      body: 'Kính chào {{name}}, hồ sơ Mentor của bạn đã được Ban quản trị phê duyệt. Bạn có thể kích hoạt Trợ lý AI Twin, tiếp nhận phiên hỗ trợ SOS 20 phút và quản lý lịch cố vấn 1–1.',
    },
    {
      slug: 'unimentor-booking-created',
      name: 'Unimentor - Yêu cầu đặt lịch cố vấn mới',
      subject: '[Unimentor] {{menteeName}} đã gửi yêu cầu lịch hẹn 1–1 vào {{date}} {{startTime}}',
      body: 'Mục tiêu buổi cố vấn: {{goal}}. Vui lòng truy cập mục Lịch hẹn để xem và xác nhận.',
    },
    {
      slug: 'unimentor-roadmap-reminder',
      name: 'Unimentor - Nhắc tiến độ lộ trình học tập',
      subject: '[Unimentor] Cập nhật tiến độ lộ trình "{{roadmapTitle}}"',
      body: 'Xin chào {{menteeName}}, bạn còn {{remaining}} hạng mục chưa hoàn thành trong lộ trình từ Cố vấn {{mentorName}}. Vui lòng cập nhật tiến độ học tập định kỳ.',
    },
  ];
  for (const tpl of templates) {
    await ignoreConflict(() => client.notifications.createTemplate(tpl), `notifTemplate:${tpl.slug}`, warnings);
  }

  // 6. SynapseFlow post-session automation workflow (best-effort)
  try {
    const raw = (await client.workflow.listWorkflows()) as unknown;
    const wfList: Array<{ id: string; name: string }> = Array.isArray(raw)
      ? raw
      : Array.isArray((raw as { data?: unknown[] })?.data)
        ? ((raw as { data: Array<{ id: string; name: string }> }).data)
        : [];
    const existing = wfList.find((w) => w.name === 'unimentor-post-session-roadmap');
    if (existing) {
      cachedWorkflowId = existing.id;
    } else {
      const created = (await client.workflow.createWorkflowFromTemplate(
        'code-transform',
        'unimentor-post-session-roadmap'
      )) as { id?: string };
      if (created?.id) {
        cachedWorkflowId = created.id;
        await ignoreConflict(() => client.workflow.activateWorkflow(created.id!), 'workflow:activate', warnings);
      }
    }
  } catch (err) {
    warnings.push(`workflow: ${formatSynapseError(err)}`);
  }

  bootDone = true;
  return {
    ready: true,
    collections: Object.values(COLLECTIONS),
    bucket: env.synapse.ocsBucket,
    topics: Object.values(STREAM_TOPICS),
    queues: Object.values(QUEUES),
    workflowId: cachedWorkflowId,
    warnings,
  };
}
