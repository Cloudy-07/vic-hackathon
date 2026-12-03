import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { COLLECTIONS } from '../src/config/constants';
import { env } from '../src/config/env';
import { ensureSynapseAuth, getBase, getSynapseClient } from '../src/synapse/client';
import { ChatMessageDoc, KnowledgeChunkDoc, UserDoc } from '../src/types/models';
import { newId } from '../src/utils/crypto';
import { getDocOrNull, listAllDocs, removeDoc, saveDoc } from '../src/utils/documents';
import { buildUnimentorPdfBuffer } from '../src/utils/pdf';

const API_BASE = (process.env.TEST_API_URL || 'http://localhost:4200').replace(/\/$/, '');

async function api<T = Record<string, unknown>>(
  path: string,
  opts: { method?: string; token?: string; body?: unknown; formData?: FormData } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined && !opts.formData) headers['Content-Type'] = 'application/json';
  if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.formData ? opts.formData : opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data: data as T };
}

async function loginAs(
  email: string,
  password: string
): Promise<{ token: string; user: { id: string; role: string; isMentor: boolean } }> {
  const res = await api<{ token: string; user: { id: string; role: string; isMentor: boolean }; message?: string }>(
    '/api/auth/login',
    { method: 'POST', body: { email, password } }
  );
  assert.equal(res.status, 200, `Đăng nhập ${email} thất bại: ${JSON.stringify(res.data)}`);
  return { token: res.data.token, user: res.data.user };
}

const createdTempUserIds: string[] = [];
const createdTempSosIds: string[] = [];
const createdTempBookingIds: string[] = [];
const createdTempRoadmapIds: string[] = [];
const createdTempReviewIds: string[] = [];
const createdTempApplicationIds: string[] = [];
const createdTempOcsKeys: string[] = [];
const activeTokensToLogout: string[] = [];

describe(`Kiểm định End-to-End API Unimentor (${API_BASE})`, () => {
  let menteeSession: { token: string; user: { id: string; role: string; isMentor: boolean } };
  let mentor1Session: { token: string; user: { id: string; role: string; isMentor: boolean } };
  let mentor2Session: { token: string; user: { id: string; role: string; isMentor: boolean } };
  let adminSession: { token: string; user: { id: string; role: string; isMentor: boolean } };
  let mentor1Snapshot: UserDoc | null = null;
  let mentor2Snapshot: UserDoc | null = null;

  before(async () => {
    const health = await api<{ ok: boolean }>('/api/health');
    assert.equal(health.status, 200, `Backend chưa chạy tại ${API_BASE}. Hãy chạy "npm run dev" trước.`);
    assert.equal(health.data.ok, true);

    menteeSession = await loginAs('mentee@unimentor.edu.vn', 'Student@123');
    mentor1Session = await loginAs('minhanh.mentor@unimentor.vn', 'Unimentor@2026');
    mentor2Session = await loginAs('khoi.mentor@unimentor.edu.vn', 'Mentor@123');
    adminSession = await loginAs('admin@unimentor.edu.vn', 'Unimentor@2026');
    activeTokensToLogout.push(menteeSession.token, mentor1Session.token, mentor2Session.token, adminSession.token);

    const auth = await ensureSynapseAuth();
    if (auth.connected) {
      mentor1Snapshot = (await getDocOrNull<UserDoc>(COLLECTIONS.USERS, mentor1Session.user.id))?.data || null;
      mentor2Snapshot = (await getDocOrNull<UserDoc>(COLLECTIONS.USERS, mentor2Session.user.id))?.data || null;
    }
  });

  after(async () => {
    for (const token of activeTokensToLogout) {
      await api('/api/auth/logout', { method: 'POST', token }).catch(() => {});
    }
    const auth = await ensureSynapseAuth();
    if (auth.connected) {
      const base = getBase();
      const synapse = getSynapseClient();

      // Remove chat messages linked to temp bookings or SOS tickets
      const tempRoomIds = new Set([...createdTempBookingIds, ...createdTempSosIds]);
      if (tempRoomIds.size > 0) {
        const allMsgs = await listAllDocs<ChatMessageDoc>(COLLECTIONS.CHAT_MESSAGES).catch(() => []);
        for (const m of allMsgs) {
          if (tempRoomIds.has(m.data.roomId)) {
            await removeDoc(COLLECTIONS.CHAT_MESSAGES, m.id).catch(() => {});
          }
        }
      }

      // Remove knowledge chunks linked to temp users
      const tempUserSet = new Set(createdTempUserIds);
      if (tempUserSet.size > 0) {
        const allChunks = await listAllDocs<KnowledgeChunkDoc>(COLLECTIONS.KNOWLEDGE_CHUNKS).catch(() => []);
        for (const c of allChunks) {
          if (tempUserSet.has(c.data.mentorId)) {
            await removeDoc(COLLECTIONS.KNOWLEDGE_CHUNKS, c.id).catch(() => {});
          }
        }
      }

      for (const id of createdTempBookingIds) await removeDoc(COLLECTIONS.BOOKINGS, id).catch(() => {});
      for (const id of createdTempRoadmapIds) await removeDoc(COLLECTIONS.ROADMAPS, id).catch(() => {});
      for (const id of createdTempReviewIds) await removeDoc(COLLECTIONS.REVIEWS, id).catch(() => {});
      for (const id of createdTempApplicationIds) await removeDoc(COLLECTIONS.MENTOR_APPLICATIONS, id).catch(() => {});
      for (const id of createdTempSosIds) await removeDoc(COLLECTIONS.SOS_TICKETS, id).catch(() => {});
      for (const uid of createdTempUserIds) {
        await removeDoc(COLLECTIONS.USERS, uid).catch(() => {});
        await base.graphDeleteNode(COLLECTIONS.GRAPH, uid).catch(() => {});
      }
      for (const key of createdTempOcsKeys) {
        await synapse.ocs.deleteObject(env.synapse.ocsBucket, key).catch(() => {});
      }

      // Restore original mentor counters so E2E runs never distort demo metrics
      if (mentor1Snapshot) {
        await saveDoc(COLLECTIONS.USERS, mentor1Snapshot.id, mentor1Snapshot as unknown as Record<string, unknown>).catch(() => {});
      }
      if (mentor2Snapshot) {
        await saveDoc(COLLECTIONS.USERS, mentor2Snapshot.id, mentor2Snapshot as unknown as Record<string, unknown>).catch(() => {});
      }
    }
  });

  it('1. System Status: Kết nối SynapseOne sẵn sàng và ánh xạ đầy đủ tính năng A → E', async () => {
    const res = await api<{
      synapse: { connected: boolean; gatewayReady: { status: string } };
      serviceMapping: Array<{ code: string }>;
    }>('/api/system/status');

    assert.equal(res.status, 200);
    assert.equal(res.data.synapse.connected, true);
    assert.equal(res.data.synapse.gatewayReady.status, 'ready');
    const codes = res.data.serviceMapping.map((s) => s.code);
    for (const code of ['CORE', 'A', 'B', 'C', 'D', 'E']) {
      assert.ok(codes.includes(code), `Thiếu ánh xạ dịch vụ ${code}`);
    }
  });

  it('2. Luồng A1 — Đăng ký, Xác thực Faststore Session & Thu hồi tức thì khi Đăng xuất', async () => {
    const rand3 = String(Math.floor(100 + Math.random() * 899));
    const uniqueEmail = `e2e.${newId('u')}@unimentor.edu.vn`;

    const badReg = await api('/api/auth/register', {
      method: 'POST',
      body: { email: uniqueEmail, password: 'Password@123', fullName: 'SV Test', studentId: '99XX001' },
    });
    assert.equal(badReg.status, 400);

    const reg = await api<{ token: string; user: { id: string; studentId: string; role: string } }>('/api/auth/register', {
      method: 'POST',
      body: {
        email: uniqueEmail,
        password: 'Password@123',
        fullName: 'Nguyễn Kiểm Thử',
        studentId: `25IT${rand3}`,
      },
    });
    assert.equal(reg.status, 201, `Đăng ký thất bại: ${JSON.stringify(reg.data)}`);
    createdTempUserIds.push(reg.data.user.id);
    assert.equal(reg.data.user.role, 'MEMBER');

    const meBefore = await api<{ user: { id: string } }>('/api/auth/me', { token: reg.data.token });
    assert.equal(meBefore.status, 200);
    assert.equal(meBefore.data.user.id, reg.data.user.id);

    const logout = await api('/api/auth/logout', { method: 'POST', token: reg.data.token });
    assert.equal(logout.status, 200);

    const meAfter = await api<{ error: string }>('/api/auth/me', { token: reg.data.token });
    assert.equal(meAfter.status, 401);
    assert.equal(meAfter.data.error, 'SESSION_EXPIRED');
  });

  it('3. Phân quyền RBAC: Chặn Mentee truy cập Admin Portal và cho phép Admin', async () => {
    const unauth = await api('/api/admin/dashboard');
    assert.equal(unauth.status, 401);

    const asMentee = await api('/api/admin/dashboard', { token: menteeSession.token });
    assert.equal(asMentee.status, 403);

    const asAdmin = await api<{
      kpis: { totalMentors: number; totalUsers: number };
      applications: unknown[];
      contentItems: unknown[];
    }>('/api/admin/dashboard', { token: adminSession.token });
    assert.equal(asAdmin.status, 200);
    assert.ok(asAdmin.data.kpis.totalMentors >= 5);
    assert.ok(Array.isArray(asAdmin.data.applications));
    assert.ok(Array.isArray(asAdmin.data.contentItems));
  });

  it('4. Luồng B — AI Matching (Top 3 Mentor + 3 câu hỏi mẫu) & Mentor AI Twin 24/7', async () => {
    const matchRes = await api<{
      recommendations: Array<{ mentor: { id: string }; reason: string; sampleQuestions: string[] }>;
      engineUsed: string[];
    }>('/api/mentors/match', {
      method: 'POST',
      token: menteeSession.token,
      body: { query: 'Tôi cần cố vấn về React Hooks, TypeScript và tối ưu truy vấn SQL' },
    });
    assert.equal(matchRes.status, 200);
    assert.equal(matchRes.data.recommendations.length, 3, 'AI Matching phải trả về Top 3 Cố vấn');
    for (const rec of matchRes.data.recommendations) {
      assert.ok(rec.reason.length > 10);
      assert.equal(rec.sampleQuestions.length, 3, 'Mỗi gợi ý phải có đúng 3 câu hỏi mẫu');
    }

    const targetMentorId = matchRes.data.recommendations[0].mentor.id;
    const twinRes = await api<{
      assistantMessage: { content: string };
      citations: unknown[];
      needsHumanMentor: boolean;
    }>(`/api/mentors/${targetMentorId}/twin/chat`, {
      method: 'POST',
      token: menteeSession.token,
      body: { message: 'Anh/chị có thể tư vấn lộ trình học React và review CV thực tập 1-1 giúp tôi không?' },
    });
    assert.equal(twinRes.status, 200);
    assert.ok(twinRes.data.assistantMessage.content.length > 20);
    assert.ok(Array.isArray(twinRes.data.citations));
    assert.equal(typeof twinRes.data.needsHumanMentor, 'boolean');
  });

  it('5. Luồng C — SOS 20 phút: Điều động khẩn cấp → Lui về hàng chờ → Điều động lại → Đua tiếp nhận (200 vs 409)', async () => {
    const createRes = await api<{
      ticket: { id: string; status: string; dispatchWindowMinutes?: number; dispatchRound?: number };
    }>('/api/sos', {
      method: 'POST',
      token: menteeSession.token,
      body: {
        tag: 'React',
        title: '[E2E Test] Kiểm định điều động SOS 20 phút & hàng chờ',
        description: 'Kiểm thử điều động khẩn cấp 20 phút, chuyển về hàng chờ WAITING, điều động lại và khóa phân tán.',
      },
    });
    assert.equal(createRes.status, 201);
    const ticketId = createRes.data.ticket.id;
    createdTempSosIds.push(ticketId);
    assert.equal(createRes.data.ticket.status, 'OPEN');
    assert.equal(createRes.data.ticket.dispatchWindowMinutes, 20);
    assert.equal(createRes.data.ticket.dispatchRound, 1);

    // Chuyển sang hàng chờ WAITING (mô phỏng hết 20p chưa ai nhận -> lui về tiếp tục đợi)
    const waitRes = await api<{ ticket: { status: string; returnedToQueueAt?: string } }>(
      `/api/sos/${ticketId}/wait`,
      { method: 'POST', token: menteeSession.token }
    );
    assert.equal(waitRes.status, 200);
    assert.equal(waitRes.data.ticket.status, 'WAITING');
    assert.ok(waitRes.data.ticket.returnedToQueueAt);

    // Điều động khẩn cấp lại Đợt #2 (20 phút mới)
    const redispRes = await api<{ ticket: { status: string; dispatchRound?: number } }>(
      `/api/sos/${ticketId}/redispatch`,
      { method: 'POST', token: menteeSession.token }
    );
    assert.equal(redispRes.status, 200);
    assert.equal(redispRes.data.ticket.status, 'OPEN');
    assert.equal(redispRes.data.ticket.dispatchRound, 2);

    const [claim1, claim2] = await Promise.all([
      api<{ ticket?: { mentorId: string; status: string }; error?: string }>(`/api/sos/${ticketId}/claim`, {
        method: 'POST',
        token: mentor1Session.token,
      }),
      api<{ ticket?: { mentorId: string; status: string }; error?: string }>(`/api/sos/${ticketId}/claim`, {
        method: 'POST',
        token: mentor2Session.token,
      }),
    ]);

    const statuses = [claim1.status, claim2.status].sort((a, b) => a - b);
    assert.deepEqual(
      statuses,
      [200, 409],
      `Bắt buộc đúng 1 Cố vấn thắng (200) và 1 Cố vấn nhận 409 Conflict; thực tế: [${claim1.status}, ${claim2.status}]`
    );

    const winnerToken = claim1.status === 200 ? mentor1Session.token : mentor2Session.token;
    const resolveRes = await api<{ ticket: { status: string } }>(`/api/sos/${ticketId}/resolve`, {
      method: 'POST',
      token: winnerToken,
    });
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.data.ticket.status, 'RESOLVED');
  });

  it('6. Luồng D1 — Đồng bộ lịch tuần kiểu Google Calendar giữa Mentor và Mentee', async () => {
    const mentorSched = await api<{ schedule: { cells: unknown[]; availableSlots: unknown[] } }>(
      '/api/bookings/weekly-schedule?weekOffset=1',
      { token: mentor1Session.token }
    );
    assert.equal(mentorSched.status, 200);
    assert.equal(mentorSched.data.schedule.cells.length, 63);

    const publicSched = await api<{ schedule: { cells: unknown[]; availableSlots: unknown[] } }>(
      `/api/mentors/${mentor1Session.user.id}/schedule?weekOffset=1`
    );
    assert.equal(publicSched.status, 200);
    assert.equal(publicSched.data.schedule.cells.length, 63);
    assert.ok(publicSched.data.schedule.availableSlots.length > 0);

    const menteeSched = await api<{ schedule: { cells: unknown[] } }>(
      '/api/bookings/mentee-schedule?weekOffset=1',
      { token: menteeSession.token }
    );
    assert.equal(menteeSched.status, 200);
    assert.equal(menteeSched.data.schedule.cells.length, 63);

    const syncRes = await api<{
      bookings: unknown[];
      menteeSchedule: { cells: unknown[] };
      weeklySchedule: { cells: unknown[] } | null;
    }>('/api/bookings/sync?weekOffset=0', { token: mentor1Session.token });
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.data.menteeSchedule.cells.length, 63);
    assert.equal(syncRes.data.weeklySchedule?.cells.length, 63);
  });

  it('7. Luồng D2 — Đặt lịch 1–1 → Xác nhận → Chat tệp OCS → Hoàn thành & Auto-Roadmap → Đánh giá 5★', async () => {
    // 1. Lấy 1 khung giờ trống ở tuần +3 để tránh trùng dữ liệu demo
    const schedRes = await api<{ schedule: { availableSlots: Array<{ id: string }> } }>(
      `/api/mentors/${mentor1Session.user.id}/schedule?weekOffset=3`
    );
    assert.equal(schedRes.status, 200);
    const chosenSlot = schedRes.data.schedule.availableSlots[0];
    assert.ok(chosenSlot?.id, 'Cố vấn phải có khung giờ trống ở tuần +3');

    // 2. Mentee gửi yêu cầu đặt lịch (PENDING) -> kiểm tra đồng bộ lịch tuần cả Mentor & Mentee
    const bookRes = await api<{ booking: { id: string; status: string; date: string; startTime: string } }>(
      '/api/bookings',
      {
        method: 'POST',
        token: menteeSession.token,
        body: { slotId: chosenSlot.id, goal: 'Trao đổi kiến trúc React State & tối ưu hóa truy vấn SQL' },
      }
    );
    assert.equal(bookRes.status, 201, `Đặt lịch thất bại: ${JSON.stringify(bookRes.data)}`);
    const bookingId = bookRes.data.booking.id;
    createdTempBookingIds.push(bookingId);
    assert.equal(bookRes.data.booking.status, 'PENDING');

    const syncedKey = `${bookRes.data.booking.date}|${bookRes.data.booking.startTime}`;
    const [mentorWeekSync, menteeWeekSync] = await Promise.all([
      api<{ schedule: { cells: Array<{ key: string; state: string; bookingId?: string }> } }>(
        '/api/bookings/weekly-schedule?weekOffset=3',
        { token: mentor1Session.token }
      ),
      api<{ schedule: { cells: Array<{ key: string; state: string; bookingId?: string }> } }>(
        '/api/bookings/mentee-schedule?weekOffset=3',
        { token: menteeSession.token }
      ),
    ]);
    assert.equal(mentorWeekSync.data.schedule.cells.find((c) => c.key === syncedKey)?.bookingId, bookingId);
    assert.equal(menteeWeekSync.data.schedule.cells.find((c) => c.key === syncedKey)?.bookingId, bookingId);

    // 3. Mentor xác nhận lịch hẹn (CONFIRMED -> mở khóa phòng Chat 1-1)
    const confirmRes = await api<{ booking: { status: string } }>(`/api/bookings/${bookingId}/status`, {
      method: 'POST',
      token: mentor1Session.token,
      body: { status: 'CONFIRMED' },
    });
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.data.booking.status, 'CONFIRMED');

    // 4. Mentee gửi tin nhắn kèm tệp PDF đính kèm lên SynapseOCS và tải lại kiểm tra đúng định dạng PDF
    const attachPdf = await buildUnimentorPdfBuffer({
      title: 'Câu hỏi buổi cố vấn 1-1',
      author: 'Mentee E2E',
      body: `Ghi chú câu hỏi buổi cố vấn 1-1 (${bookingId})\n- React Context\n- SQL Index`,
    });
    const fd = new FormData();
    fd.append('content', 'Em gửi kèm tệp PDF câu hỏi về React Context và SQL Index.');
    fd.append('attachment', new Blob([new Uint8Array(attachPdf)], { type: 'application/pdf' }), 'cau-hoi-e2e.pdf');

    const msgRes = await api<{ message: { attachment?: { key: string; url: string } } }>(
      `/api/bookings/${bookingId}/messages`,
      { method: 'POST', token: menteeSession.token, formData: fd }
    );
    assert.equal(msgRes.status, 201, `Gửi tin nhắn OCS thất bại: ${JSON.stringify(msgRes.data)}`);
    assert.ok(msgRes.data.message.attachment?.key);
    createdTempOcsKeys.push(msgRes.data.message.attachment!.key);

    const downloadRes = await fetch(`${API_BASE}${msgRes.data.message.attachment!.url}`);
    assert.equal(downloadRes.status, 200);
    assert.equal(downloadRes.headers.get('content-type'), 'application/pdf');
    const downloadedBuf = Buffer.from(await downloadRes.arrayBuffer());
    assert.equal(downloadedBuf.subarray(0, 5).toString('ascii'), '%PDF-');

    // 5. Mentor đánh dấu COMPLETED -> kích hoạt Auto-Roadmap + SynapseQueue + Graph
    const completeRes = await api<{
      booking: { status: string; roadmapId?: string };
      roadmap?: { id: string; title: string; items: Array<{ id: string; completed: boolean }> };
    }>(`/api/bookings/${bookingId}/status`, {
      method: 'POST',
      token: mentor1Session.token,
      body: { status: 'COMPLETED' },
    });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.data.booking.status, 'COMPLETED');
    assert.ok(completeRes.data.roadmap?.id, 'Phải sinh Auto-Roadmap sau khi COMPLETED');
    assert.ok(completeRes.data.roadmap!.items.length >= 3, 'Auto-Roadmap phải có ít nhất 3 hạng mục');
    createdTempRoadmapIds.push(completeRes.data.roadmap!.id);

    // 6. Mentee đánh dấu hoàn thành hạng mục đầu tiên trong Auto-Roadmap
    const firstItemId = completeRes.data.roadmap!.items[0].id;
    const toggleRes = await api<{ roadmap: { items: Array<{ id: string; completed: boolean }> } }>(
      `/api/roadmaps/${completeRes.data.roadmap!.id}/items/${firstItemId}`,
      { method: 'PATCH', token: menteeSession.token, body: { completed: true } }
    );
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.data.roadmap.items.find((i) => i.id === firstItemId)?.completed, true);

    // 7. Mentee gửi đánh giá 5 sao sau buổi cố vấn
    const reviewRes = await api<{ review: { id: string; rating: number } }>(`/api/bookings/${bookingId}/review`, {
      method: 'POST',
      token: menteeSession.token,
      body: { rating: 5, comment: 'Cố vấn hướng dẫn rất rõ ràng, lộ trình thực hành cụ thể.' },
    });
    assert.equal(reviewRes.status, 201);
    assert.equal(reviewRes.data.review.rating, 5);
    createdTempReviewIds.push(reviewRes.data.review.id);
  });

  it('8. Luồng A2 — Nộp đơn làm Mentor kèm CV (SynapseOCS) → Admin phê duyệt & kích hoạt AI Twin', async () => {
    const rand3 = String(Math.floor(100 + Math.random() * 899));
    const applicantEmail = `apply.${newId('m')}@unimentor.edu.vn`;

    const reg = await api<{ token: string; user: { id: string } }>('/api/auth/register', {
      method: 'POST',
      body: {
        email: applicantEmail,
        password: 'Password@123',
        fullName: 'Lê Ứng Viên E2E',
        studentId: `22DA${rand3}`,
      },
    });
    assert.equal(reg.status, 201);
    createdTempUserIds.push(reg.data.user.id);
    activeTokensToLogout.push(reg.data.token);

    // Kiểm tra từ chối tệp không phải PDF
    const badFd = new FormData();
    badFd.append('headline', 'Cố vấn Thiết kế UI/UX & Figma');
    badFd.append('skills', 'UI/UX / Figma');
    badFd.append('experience', '2 năm thiết kế giao diện.');
    badFd.append('knowledgeNotes', 'Ghi chú học tập tối thiểu 20 ký tự cho kiểm thử.');
    badFd.append('knowledgeFile', new Blob(['not a pdf'], { type: 'text/markdown' }), 'cv-wrong.md');
    const badApply = await api<{ error: string }>('/api/mentors/apply', {
      method: 'POST',
      token: reg.data.token,
      formData: badFd,
    });
    assert.equal(badApply.status, 400);
    assert.equal(badApply.data.error, 'INVALID_FILE_FORMAT');

    // Gửi đúng tệp PDF chuẩn
    const cvPdf = await buildUnimentorPdfBuffer({
      title: 'CV Ứng tuyển Cố vấn — Lê Ứng Viên E2E',
      author: 'Lê Ứng Viên E2E',
      body: 'Hồ sơ chuyên môn UI/UX Design, Figma Design System 60-30-10 và Responsive Web cho sinh viên K22.',
    });
    const fd = new FormData();
    fd.append('headline', 'Cố vấn Thiết kế UI/UX & Figma');
    fd.append('skills', 'UI/UX / Figma, Design System, CSS');
    fd.append('experience', '2 năm thiết kế giao diện sản phẩm học thuật và hướng dẫn sinh viên khóa dưới.');
    fd.append('knowledgeNotes', 'Hướng dẫn xây dựng Design Token, Auto-Layout trong Figma và kiểm thử độ tương phản WCAG.');
    fd.append('knowledgeFile', new Blob([new Uint8Array(cvPdf)], { type: 'application/pdf' }), 'cv-applicant-e2e.pdf');

    const applyRes = await api<{ application: { id: string; status: string; cvFiles: Array<{ key: string }> } }>(
      '/api/mentors/apply',
      { method: 'POST', token: reg.data.token, formData: fd }
    );
    assert.equal(applyRes.status, 201, `Nộp hồ sơ Mentor thất bại: ${JSON.stringify(applyRes.data)}`);
    assert.equal(applyRes.data.application.status, 'PENDING');
    createdTempApplicationIds.push(applyRes.data.application.id);
    for (const f of applyRes.data.application.cvFiles) createdTempOcsKeys.push(f.key);

    // Admin phê duyệt hồ sơ -> mở khóa quyền Mentor & nạp tri thức AI Twin
    const approveRes = await api<{ application: { status: string }; indexedInfo?: { chunkCount: number } }>(
      `/api/admin/applications/${applyRes.data.application.id}/review`,
      {
        method: 'POST',
        token: adminSession.token,
        body: { decision: 'APPROVED', reviewNote: 'Đạt tiêu chuẩn kiểm định E2E.' },
      }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.application.status, 'APPROVED');
    assert.ok((approveRes.data.indexedInfo?.chunkCount || 0) >= 1, 'AI Twin phải nạp ít nhất 1 khối tri thức');

    // Xác minh tài khoản ứng viên đã mở khóa isMentor = true
    const me = await api<{ user: { isMentor: boolean; approvalStatus: string } }>('/api/auth/me', {
      token: reg.data.token,
    });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.isMentor, true);
    assert.equal(me.data.user.approvalStatus, 'APPROVED');
  });

  it('9. Luồng E — Cây gia phả tri thức (SynapseBase Property Graph)', async () => {
    const graphRes = await api<{
      nodes: Array<{ id: string; generation: number }>;
      edges: Array<{ from: string; to: string; type: string }>;
      stats: { totalNodes: number; totalEdges: number; source: string };
    }>('/api/graph');

    assert.equal(graphRes.status, 200);
    assert.ok(graphRes.data.nodes.length >= 6, 'Đồ thị phải có sẵn các thế hệ Cố vấn & Học viên');
    assert.ok(graphRes.data.edges.length >= 4, 'Đồ thị phải có sẵn các cạnh MENTORED');
    assert.ok(graphRes.data.stats.source.includes('SynapseBase Property Graph'));
  });
});
