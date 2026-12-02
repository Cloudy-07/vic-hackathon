import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAJORS, parseStudentId } from '../src/config/constants';
import {
  buildCanonicalSlotId,
  buildMentorWeeklySchedule,
  getWeekDates,
  mergeMentorWeekBusySlots,
  parseCanonicalSlotId,
  WEEKLY_TIME_BLOCKS,
} from '../src/services/schedule.service';
import { BookingDoc, toPublicUser, UserDoc } from '../src/types/models';
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from '../src/utils/crypto';
import { chunkText, extractTextFromUpload } from '../src/utils/documents';

describe('1. Chuẩn hóa Mã sinh viên (K15–K26 & 7 ngành)', () => {
  it('nhận diện chính xác cả 7 mã ngành hợp lệ', () => {
    const cases: Array<[string, keyof typeof MAJORS, string]> = [
      ['15IT001', 'IT', 'K15'],
      ['20GT102', 'GT', 'K20'],
      ['21DA205', 'DA', 'K21'],
      ['22EF310', 'EF', 'K22'],
      ['23EL404', 'EL', 'K23'],
      ['24DM512', 'DM', 'K24'],
      ['26CE999', 'CE', 'K26'],
    ];

    for (const [raw, majorCode, cohort] of cases) {
      const parsed = parseStudentId(raw.toLowerCase());
      assert.ok(parsed, `Phải parse được ${raw}`);
      assert.equal(parsed.studentId, raw);
      assert.equal(parsed.majorCode, majorCode);
      assert.equal(parsed.cohort, cohort);
      assert.equal(parsed.majorName, MAJORS[majorCode].name);
    }
  });

  it('từ chối khóa ngoài K15–K26 hoặc mã ngành sai định dạng', () => {
    for (const bad of ['14IT001', '27IT001', '23CS123', '23IT12', '23IT1234', '', 'ABC']) {
      assert.equal(parseStudentId(bad), null, `Phải từ chối ${bad}`);
    }
  });
});

describe('2. Bảo mật mật khẩu, JWT & ẩn dữ liệu nhạy cảm', () => {
  it('hashPassword / verifyPassword hoạt động chính xác với scrypt + salt ngẫu nhiên', () => {
    const h1 = hashPassword('Unimentor@2026');
    const h2 = hashPassword('Unimentor@2026');
    assert.notEqual(h1, h2, 'Mỗi lần băm phải sinh salt khác nhau');
    assert.equal(verifyPassword('Unimentor@2026', h1), true);
    assert.equal(verifyPassword('WrongPass@123', h1), false);
    assert.equal(verifyPassword('Unimentor@2026', 'invalid-format'), false);
  });

  it('signSessionToken / verifySessionToken bảo toàn payload và từ chối token sai', () => {
    const token = signSessionToken({
      sub: 'usr_test_1',
      jti: 'ses_test_1',
      role: 'MEMBER',
      email: 'student@unimentor.edu.vn',
    });
    const decoded = verifySessionToken(token);
    assert.ok(decoded);
    assert.equal(decoded.sub, 'usr_test_1');
    assert.equal(decoded.jti, 'ses_test_1');
    assert.equal(decoded.role, 'MEMBER');
    assert.equal(verifySessionToken(`${token}corrupted`), null);
  });

  it('toPublicUser loại bỏ passwordHash và mentorEmbedding, đồng thời gán isMentor chính xác', () => {
    const rawUser: UserDoc = {
      id: 'usr_demo',
      email: 'demo@unimentor.edu.vn',
      passwordHash: 'salt:secret_hash',
      fullName: 'Trần Minh Khôi',
      studentId: '20IT102',
      cohort: 'K20',
      cohortNumber: 20,
      majorCode: 'IT',
      majorName: MAJORS.IT.name,
      role: 'MEMBER',
      approvalStatus: 'APPROVED',
      avatarColor: '#0A5C36',
      bio: 'Mentor Fullstack',
      headline: 'Senior Web',
      skills: ['React', 'SQL'],
      experience: '2 năm',
      knowledgeSummary: 'Tóm tắt',
      cvFiles: [],
      sessionsCompleted: 5,
      sosResolved: 3,
      ratingAvg: 4.9,
      ratingCount: 5,
      mentorEmbedding: [0.1, 0.2, 0.3],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const pub = toPublicUser(rawUser, true) as Record<string, unknown>;
    assert.equal('passwordHash' in pub, false);
    assert.equal('mentorEmbedding' in pub, false);
    assert.equal(pub.isMentor, true);
    assert.equal(pub.isOnline, true);
  });
});

describe('3. Xử lý tài liệu & Chunking tri thức AI Twin', () => {
  it('trích xuất văn bản UTF-8 từ tệp Markdown/Text và cắt đoạn có overlap', () => {
    const sample = Array.from({ length: 12 }, (_, i) => `Đoạn ${i + 1}: ${'Kiến thức React & SQL '.repeat(8)}`).join(
      '\n\n'
    );
    const extracted = extractTextFromUpload(Buffer.from(sample, 'utf8'), 'notes.md', 'text/markdown');
    assert.ok(extracted.length > 500);

    const chunks = chunkText(extracted, 300, 60);
    assert.ok(chunks.length >= 3, 'Phải chia thành nhiều chunk cho RAG');
    for (const c of chunks) {
      assert.ok(c.length > 0 && c.length <= 300);
    }
  });
});

describe('4. Lịch tuần kiểu Google Calendar (7 ngày × 9 khung giờ)', () => {
  const sampleMentor: UserDoc = {
    id: 'usr_mentor_cal',
    email: 'cal@unimentor.edu.vn',
    passwordHash: 's:h',
    fullName: 'Nguyễn Minh Anh',
    studentId: '22IT105',
    cohort: 'K22',
    cohortNumber: 22,
    majorCode: 'IT',
    majorName: MAJORS.IT.name,
    role: 'MEMBER',
    approvalStatus: 'APPROVED',
    avatarColor: '#0A5C36',
    bio: '',
    headline: '',
    skills: ['React'],
    experience: '',
    knowledgeSummary: '',
    cvFiles: [],
    sessionsCompleted: 0,
    sosResolved: 0,
    ratingAvg: 5,
    ratingCount: 0,
    preferredMode: 'ONLINE',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('tạo và phân tích mã khung giờ chuẩn (canonical slotId)', () => {
    const slotId = buildCanonicalSlotId('usr_mentor_6', '2026-12-08', '19:00');
    assert.equal(slotId, 'cal_usr_mentor_6_2026-12-08_1900');

    const parsed = parseCanonicalSlotId(slotId);
    assert.deepEqual(parsed, {
      mentorId: 'usr_mentor_6',
      date: '2026-12-08',
      startTime: '19:00',
      endTime: '20:00',
    });
    assert.equal(parseCanonicalSlotId('invalid_slot_id'), null);
  });

  it('mergeMentorWeekBusySlots giữ nguyên lịch bận tuần khác và lọc khung giờ hợp lệ', () => {
    const fixedNow = new Date('2026-12-02T09:00:00'); // Thứ Tư
    const nextWeekDates = getWeekDates(1, fixedNow);
    const otherWeekKey = '2026-12-21|08:00';
    const validKey = `${nextWeekDates[0].date}|19:00`;
    const invalidTimeKey = `${nextWeekDates[0].date}|23:30`;

    const merged = mergeMentorWeekBusySlots(
      { ...sampleMentor, busySlots: [otherWeekKey] },
      1,
      [validKey, invalidTimeKey],
      fixedNow
    );

    assert.ok(merged.busySlots.includes(otherWeekKey), 'Phải giữ lịch bận tuần khác');
    assert.ok(merged.busySlots.includes(validKey), 'Phải lưu lịch bận hợp lệ tuần này');
    assert.equal(merged.busySlots.includes(invalidTimeKey), false, 'Phải loại bỏ khung giờ không tồn tại');
    assert.ok(merged.initializedWeeks.includes(nextWeekDates[0].date));
  });

  it('buildMentorWeeklySchedule phân loại đúng 63 ô (AVAILABLE / BUSY / BOOKED / PAST)', () => {
    const fixedNow = new Date('2026-12-02T10:30:00');
    const nextWeek = getWeekDates(1, fixedNow);
    const busyKey = `${nextWeek[0].date}|08:00`;
    const bookedDate = nextWeek[1].date;

    const mentorWithBusy: UserDoc = {
      ...sampleMentor,
      busySlots: [busyKey],
      initializedWeeks: [nextWeek[0].date],
      busyScheduleInitialized: true,
    };

    const activeBooking: BookingDoc = {
      id: 'bkg_cal_1',
      slotId: buildCanonicalSlotId(sampleMentor.id, bookedDate, '20:00'),
      mentorId: sampleMentor.id,
      mentorName: sampleMentor.fullName,
      mentorStudentId: sampleMentor.studentId,
      mentorMajor: 'IT',
      menteeId: 'usr_mentee_1',
      menteeName: 'Học viên A',
      menteeStudentId: '24IT108',
      menteeMajor: 'IT',
      date: bookedDate,
      startTime: '20:00',
      endTime: '21:00',
      mode: 'ONLINE',
      goal: 'Ôn tập React Hooks',
      status: 'CONFIRMED',
      createdAt: fixedNow.toISOString(),
      updatedAt: fixedNow.toISOString(),
    };

    const sched = buildMentorWeeklySchedule(mentorWithBusy, [activeBooking], 1, fixedNow);
    assert.equal(sched.cells.length, 7 * WEEKLY_TIME_BLOCKS.length);
    assert.equal(sched.cells.find((c) => c.key === busyKey)?.state, 'BUSY');
    assert.equal(sched.cells.find((c) => c.key === `${bookedDate}|20:00`)?.state, 'BOOKED');
    assert.equal(sched.availableSlots.length, 63 - 2);
    assert.equal(
      sched.availableSlots.some((s) => s.date === nextWeek[0].date && s.startTime === '08:00'),
      false,
      'Khung giờ BUSY không được hiển thị cho Mentee'
    );
  });
});
