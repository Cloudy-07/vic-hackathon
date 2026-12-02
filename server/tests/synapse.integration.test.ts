import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { COLLECTIONS, QUEUES, STREAM_TOPICS } from '../src/config/constants';
import { env } from '../src/config/env';
import { bootstrapSynapseInfrastructure } from '../src/synapse/bootstrap';
import { ensureSynapseAuth, getBase, getSynapseClient, isSynapseStatus } from '../src/synapse/client';
import { newId } from '../src/utils/crypto';
import { getDocOrNull, removeDoc, saveDoc } from '../src/utils/documents';

const runSuffix = newId('syn_test');
const cleanupDocs: Array<{ collection: string; id: string }> = [];
const cleanupFaststoreKeys: string[] = [];
const cleanupOcsKeys: string[] = [];
const cleanupGraphNodeIds: string[] = [];

describe('Kiểm định tích hợp toàn diện hạ tầng SynapseOne Tier-1 PaaS', () => {
  before(async () => {
    const auth = await ensureSynapseAuth();
    assert.equal(auth.connected, true, `Không kết nối được SynapseOne: ${auth.error}`);
    const boot = await bootstrapSynapseInfrastructure();
    assert.equal(boot.ready, true, 'Bootstrap hạ tầng SynapseOne phải thành công');
  });

  after(async () => {
    const client = getSynapseClient();
    const base = getBase();
    for (const d of cleanupDocs) {
      await removeDoc(d.collection, d.id).catch(() => {});
    }
    for (const k of cleanupFaststoreKeys) {
      await client.faststore.delete(k).catch(() => {});
    }
    for (const key of cleanupOcsKeys) {
      await client.ocs.deleteObject(env.synapse.ocsBucket, key).catch(() => {});
    }
    for (const nodeId of cleanupGraphNodeIds) {
      await base.graphDeleteNode(COLLECTIONS.GRAPH, nodeId).catch(() => {});
    }
  });

  it('1. Synapse Gateway & IAM: /ready phản hồi ready và /v1/auth/verify hợp lệ', async () => {
    const client = getSynapseClient();
    const ready = (await client.health.ready({ throwOnDegraded: false })) as {
      status?: string;
      criticalOk?: boolean;
      upstreams?: Array<{ name: string; ok: boolean }>;
    };
    assert.equal(ready.status, 'ready');
    assert.equal(ready.criticalOk, true);
    const upstreams = new Map((ready.upstreams || []).map((u) => [u.name, u.ok]));
    for (const svc of ['iam', 'base', 'faststore', 'ocs', 'stream', 'queue', 'workflow', 'inference', 'notifications']) {
      assert.equal(upstreams.get(svc), true, `Dịch vụ upstream "${svc}" phải ở trạng thái ok`);
    }

    const verified = (await client.iam.verify()) as { valid?: boolean };
    assert.equal(verified.valid, true);
  });

  it('2. SynapseBase: CRUD tài liệu và kiểm soát đồng thời lạc quan (ifVersion -> 409)', async () => {
    const docId = `test_doc_${runSuffix}`;
    cleanupDocs.push({ collection: COLLECTIONS.SLOTS, id: docId });

    const created = await saveDoc(COLLECTIONS.SLOTS, docId, {
      id: docId,
      note: 'v1',
      status: 'AVAILABLE',
    });
    assert.equal(created.id, docId);
    assert.ok(created.version >= 1);

    const fetched = await getDocOrNull<{ id: string; note: string }>(COLLECTIONS.SLOTS, docId);
    assert.equal(fetched?.data.note, 'v1');

    // Cập nhật với đúng version -> thành công và tăng version
    const updated = await saveDoc(
      COLLECTIONS.SLOTS,
      docId,
      { id: docId, note: 'v2', status: 'BOOKED' },
      created.version
    );
    assert.equal(updated.data.note, 'v2');
    assert.ok(updated.version > created.version);

    // Cập nhật lại bằng version cũ -> bắt buộc trả về 409 Conflict
    let conflictCaught = false;
    try {
      await saveDoc(COLLECTIONS.SLOTS, docId, { id: docId, note: 'stale' }, created.version);
    } catch (err) {
      conflictCaught = isSynapseStatus(err, 409);
    }
    assert.equal(conflictCaught, true, 'SynapseBase phải từ chối ghi đè version cũ bằng HTTP 409');
  });

  it('3. Synapse Faststore: KV TTL và Distributed Lock chống trùng (SOS / Slot booking)', async () => {
    const fs = getSynapseClient().faststore;
    const kvKey = `unimentor:test:kv:${runSuffix}`;
    cleanupFaststoreKeys.push(kvKey);

    await fs.set(kvKey, { check: 'ok', ts: Date.now() }, { ttlSeconds: 60 });
    assert.equal(await fs.exists(kvKey), true);
    const val = (await fs.get(kvKey)) as { value?: { check?: string } };
    assert.equal(val?.value?.check, 'ok');
    await fs.delete(kvKey);
    assert.equal(await fs.exists(kvKey), false);

    // Kiểm tra khóa phân tán (Distributed Lock) với waitMs: 0
    const lockName = `unimentor-test-lock-${runSuffix}`;
    const lockA = await fs.lockAcquire(lockName, { ttlSeconds: 20, waitMs: 0 });
    assert.equal(lockA.acquired, true, 'Client A phải chiếm được khóa');
    assert.ok(lockA.token);

    try {
      const lockB = await fs.lockAcquire(lockName, { ttlSeconds: 20, waitMs: 0 });
      assert.equal(lockB.acquired, false, 'Client B gọi đồng thời với waitMs=0 phải bị chặn');
    } finally {
      await fs.lockRelease(lockName, lockA.token!);
    }

    // Sau khi giải phóng, Client C có thể lấy khóa
    const lockC = await fs.lockAcquire(lockName, { ttlSeconds: 10, waitMs: 0 });
    assert.equal(lockC.acquired, true, 'Sau khi release phải chiếm lại được khóa');
    await fs.lockRelease(lockName, lockC.token!);
  });

  it('4. SynapseOCS: Lưu trữ, kiểm tra metadata, tải về, presign và xóa tệp', async () => {
    const ocs = getSynapseClient().ocs;
    const key = `test-artifacts/${runSuffix}.txt`;
    const content = `Unimentor SynapseOCS Verification Payload — ${runSuffix}`;
    cleanupOcsKeys.push(key);

    const headBucket = await ocs.headBucket(env.synapse.ocsBucket);
    assert.ok(headBucket, `Bucket ${env.synapse.ocsBucket} phải tồn tại`);

    await ocs.putObject(env.synapse.ocsBucket, key, Buffer.from(content, 'utf8'), {
      contentType: 'text/plain; charset=utf-8',
    });

    const meta = await ocs.headObject(env.synapse.ocsBucket, key);
    assert.ok(meta && meta.size === Buffer.byteLength(content, 'utf8'));

    const bytes = await ocs.getObject(env.synapse.ocsBucket, key);
    assert.equal(Buffer.from(bytes).toString('utf8'), content);

    const signed = await ocs.presign(env.synapse.ocsBucket, key, { method: 'GET', expiresIn: 300 });
    assert.ok(signed.url.startsWith('http'), 'Presigned URL phải hợp lệ');
  });

  it('5. SynapseStream: Phát và đọc lại sự kiện realtime theo topic', async () => {
    const stream = getSynapseClient().stream;
    const marker = `stream_check_${runSuffix}`;

    const pub = await stream.publish(
      STREAM_TOPICS.NOTIFICATION,
      { eventType: 'TEST_PING', marker },
      { key: marker }
    );
    assert.ok(pub.event?.id, 'Publish vào SynapseStream phải trả về event.id');

    const recent = await stream.range(STREAM_TOPICS.NOTIFICATION, {
      start: pub.event.id,
      end: pub.event.id,
      count: 5,
    });
    const matched = (recent.events || []).find((e) => e.id === pub.event.id);
    assert.ok(matched, 'Đọc lại từ SynapseStream phải thấy đúng sự kiện vừa phát');
  });

  it('6. SynapseQueue: Đẩy thông điệp kiểm thử và kiểm tra hàng đợi Auto-Roadmap', async () => {
    const queue = getSynapseClient().queue;
    const stats = await queue.queueStats(QUEUES.ROADMAP_REMINDERS);
    assert.ok(stats, 'Hàng đợi unimentor-roadmap-reminders phải hoạt động');

    // Dùng hàng đợi kiểm thử tách biệt để không ảnh hưởng worker chính
    const tempQueue = `unimentor-test-q-${runSuffix.slice(-8)}`;
    await queue.createQueue(tempQueue, { maxAttempts: 3, visibilityTimeoutSeconds: 15 });
    try {
      await queue.publish(tempQueue, { probe: runSuffix }, { dedupeKey: `probe:${runSuffix}` });
      const consumed = await queue.consume(tempQueue, {
        maxMessages: 5,
        visibilityTimeoutSeconds: 15,
        consumer: 'test-runner',
      });
      const msg = (consumed.messages || []).find(
        (m) => (m?.payload as { probe?: string } | undefined)?.probe === runSuffix
      );
      assert.ok(msg?.receipt, 'Consume phải nhận được thông điệp kèm receipt');
      await queue.ack(tempQueue, msg.receipt);
    } finally {
      await queue.deleteQueue(tempQueue).catch(() => {});
    }
  });

  it('7. SynapseBase Property Graph: Tạo nút/cạnh MENTORED và truy vấn đồ thị', async () => {
    const base = getBase();
    const nodeA = `gnode_a_${runSuffix}`;
    const nodeB = `gnode_b_${runSuffix}`;
    cleanupGraphNodeIds.push(nodeA, nodeB);

    await base.graphUpsertNodes(COLLECTIONS.GRAPH, [
      { id: nodeA, labels: ['Student', 'Mentor'], properties: { name: 'Test Mentor A', isMentor: true } },
      { id: nodeB, labels: ['Student', 'Mentee'], properties: { name: 'Test Mentee B', isMentor: false } },
    ]);

    await base.graphUpsertEdges(COLLECTIONS.GRAPH, [
      { from: nodeA, to: nodeB, type: 'MENTORED', properties: { topic: 'SynapseOne Test', sessions: 1 } },
    ]);

    const query = await base.graphQuery(COLLECTIONS.GRAPH, {
      start: [nodeA],
      depth: 2,
      edgeTypes: ['MENTORED'],
      limit: 20,
    });
    const edgeFound = (query.edges as Array<{ from?: string; to?: string; source?: string; target?: string }>).some(
      (e) => (e.from || e.source) === nodeA && (e.to || e.target) === nodeB
    );
    assert.equal(edgeFound, true, 'Truy vấn Property Graph phải trả về cạnh MENTORED vừa tạo');

    const stats = await base.graphStats(COLLECTIONS.GRAPH);
    assert.ok(stats.nodes >= 2 && stats.edges >= 1);
  });

  it('8. SynapseInference: Health, Embeddings, Decision Route & Chat Completions', async () => {
    const inf = getSynapseClient().inference;
    const health = await inf.health();
    assert.equal(health.status, 'ok');

    const emb = await inf.embeddings(['Sinh viên CNPM cần cố vấn React Hooks và SQL']);
    assert.ok(Array.isArray(emb.data) && emb.data.length === 1);
    assert.ok(emb.data[0].embedding.length >= 64, 'Vector embedding phải có số chiều hợp lệ');

    const routed = await inf.route(
      'Tôi cần cố vấn xem trực tiếp mã nguồn đồ án và phỏng vấn thử 1-1',
      {
        ai_twin_sufficient: 'Câu hỏi lý thuyết cơ bản',
        book_real_mentor: 'Cần review mã nguồn, đồ án thực tế hoặc phỏng vấn thử 1-1 với cố vấn',
      },
      'Chọn hướng xử lý phù hợp'
    );
    assert.ok(['ai_twin_sufficient', 'book_real_mentor'].includes(routed.best_choice));
    assert.equal(typeof routed.confidence, 'number');

    // Default SynapseOne LLM (ERNIE reasoning model) consumes reasoning tokens before message.content
    let reply = '';
    for (let attempt = 0; attempt < 2 && !reply; attempt++) {
      try {
        const chat = await inf.chat(
          [
            { role: 'system', content: 'Trả lời ngắn gọn bằng 1 câu tiếng Việt.' },
            { role: 'user', content: 'Xin chào Unimentor.' },
          ],
          { ...(env.synapse.llmModel ? { model: env.synapse.llmModel } : {}), max_tokens: 512, temperature: 0.2 }
        );
        reply = chat.choices?.[0]?.message?.content?.trim() || '';
      } catch (err) {
        if (attempt === 1) throw err;
      }
    }
    assert.ok(reply.length > 0, 'SynapseInference Chat phải trả về nội dung hợp lệ');
  });

  it('9. SynapseNotifications & SynapseFlow: Gửi thông báo log và kiểm tra workflow', async () => {
    const client = getSynapseClient();

    const notif = await client.notifications.send({
      channels: ['log'],
      recipient: { userId: `test_${runSuffix}`, email: 'verify@unimentor.edu.vn' },
      subject: '[Unimentor Test] Kiểm định SynapseNotifications',
      body: 'Thông điệp kiểm định tự động kênh log.',
      idempotencyKey: `test-notif:${runSuffix}`,
    });
    assert.ok(Array.isArray(notif.notifications) && notif.notifications.length >= 1);

    const rawWfs = (await client.workflow.listWorkflows()) as unknown;
    const wfList = Array.isArray(rawWfs)
      ? rawWfs
      : Array.isArray((rawWfs as { data?: unknown[] })?.data)
        ? (rawWfs as { data: Array<{ name?: string }> }).data
        : [];
    assert.ok(
      wfList.some((w: { name?: string }) => w.name === 'unimentor-post-session-roadmap'),
      'Workflow unimentor-post-session-roadmap phải tồn tại trên SynapseFlow'
    );
  });
});
