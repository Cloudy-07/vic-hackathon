import { COLLECTIONS, FASTSTORE_PREFIX, parseStudentId } from '../config/constants';
import { env } from '../config/env';
import { indexMentorKnowledge } from '../services/ai.service';
import { recordMentorshipEdge, syncUserGraphNode } from '../services/graph.service';
import { bootstrapSynapseInfrastructure } from '../synapse/bootstrap';
import { getSynapseClient } from '../synapse/client';
import {
  AvailabilitySlotDoc,
  BookingDoc,
  ChatMessageDoc,
  MentorApplicationDoc,
  ReviewDoc,
  RoadmapDoc,
  UserDoc,
} from '../types/models';
import { hashPassword, pickAvatarColor } from '../utils/crypto';
import { saveDoc } from '../utils/documents';
import { buildUnimentorPdfBuffer } from '../utils/pdf';

function futureDate(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface SeedMentorInput {
  id: string;
  email: string;
  password?: string;
  fullName: string;
  studentId: string;
  avatarUrl: string;
  coverUrl: string;
  headline: string;
  bio: string;
  skills: string[];
  experience: string;
  sessionsCompleted: number;
  sosResolved: number;
  ratingAvg: number;
  ratingCount: number;
  cvFileName: string;
  knowledgeText: string;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const SEED_MENTORS: SeedMentorInput[] = [
  {
    id: 'usr_mentor_6',
    email: 'minhanh.mentor@unimentor.vn',
    password: 'Unimentor@2026',
    fullName: 'Nguyễn Minh Anh',
    studentId: '22IT105',
    avatarUrl: '/images/avatars/mentor-minhanh.jpg',
    coverUrl: '/images/covers/mentoring-desk.jpg',
    headline: 'Cấu trúc dữ liệu, Backend & Phỏng vấn thực tập',
    bio: 'Mentor tiêu biểu ngành CNPM, đồng hành cùng sinh viên K23–K26 chinh phục Cấu trúc dữ liệu & Giải thuật, thiết kế API sạch và chuẩn bị CV thực tập.',
    skills: ['C++ / DSA', 'Node.js', 'SQL', 'Python'],
    experience: 'GPA 3.85/4.0 · Trợ giảng môn CTDL&GT, 18 buổi cố vấn 1–1 đạt điểm hài lòng tuyệt đối 5.0.',
    sessionsCompleted: 18,
    sosResolved: 12,
    ratingAvg: 5.0,
    ratingCount: 14,
    cvFileName: 'CV_NguyenMinhAnh_Backend_DSA.pdf',
    knowledgeText: `# Sổ tay CTDL&GT & Phỏng vấn thực tập — Nguyễn Minh Anh (22IT105)

## 1. Lộ trình ôn tập Cấu trúc dữ liệu & Giải thuật (DSA) tinh gọn
- Nắm chắc độ phức tạp thời gian & không gian O(N), O(N log N) trước khi chọn cấu trúc dữ liệu.
- Ưu tiên làm chủ Hash Map, Two Pointers, Stack/Queue, Binary Search và BFS/DFS đồ thị qua 40 bài chọn lọc.

## 2. Chuẩn bị CV & Phỏng vấn thực tập CNPM
- Viết mô tả dự án ngắn gọn theo kết quả đo lường được (latency, số lượng người dùng, test coverage).
- Khi live-coding: luôn xác nhận đầu vào/đầu ra, nêu hướng giải brute-force trước rồi tối ưu dần.`,
  },
  {
    id: 'usr_mentor_1',
    email: 'khoi.mentor@unimentor.edu.vn',
    fullName: 'Trần Minh Khôi',
    studentId: '20IT102',
    avatarUrl: '/images/avatars/mentor-khoi.jpg',
    coverUrl: '/images/covers/hero-campus.jpg',
    headline: 'Fullstack TypeScript & System Design · Quán quân Hackathon',
    bio: 'Sinh viên năm cuối CNPM, thực tập Software Engineer tại FPT Software. Hỗ trợ làm chủ React, Node.js, SQL và kiến trúc hệ thống thực chiến.',
    skills: ['React', 'TypeScript', 'Node.js', 'SQL', 'System Design'],
    experience: '2 năm kinh nghiệm dự án thực tế React/Node.js/PostgreSQL, Giải Nhất Hackathon khu vực miền Trung 2025, đã mentor trực tiếp 12 bạn đạt offer thực tập.',
    sessionsCompleted: 12,
    sosResolved: 9,
    ratingAvg: 4.95,
    ratingCount: 11,
    cvFileName: 'CV_TranMinhKhoi_Fullstack.pdf',
    knowledgeText: `# Ghi chú học tập & FAQ — Trần Minh Khôi (20IT102)

## 1. Lộ trình học React + TypeScript trong 6 tuần cho sinh viên K23-K25
- Tuần 1-2: Nắm chắc JavaScript ES6+ (closure, async/await, array methods) và TypeScript interface/generic cơ bản.
- Tuần 3-4: React Hooks chuẩn bài: useState, useEffect (tránh vòng lặp vô hạn bằng dependency array sạch), useMemo/useCallback chỉ dùng khi có đo đạc, Custom Hooks để tách logic fetch API.
- Tuần 5-6: Xây 1 dự án thực tế có Auth JWT, CRUD, phân trang và deploy lên cloud.

## 2. Mẹo gỡ lỗi (Debug) React & SQL nhanh trước giờ nộp bài
- Lỗi "Too many re-renders" trong React: kiểm tra xem có gọi trực tiếp hàm setState trong thân component hoặc trong onClick={fn()} thay vì onClick={() => fn()} không.
- Lỗi useEffect gọi API 2 lần ở dev mode: đó là React StrictMode, luôn dùng AbortController trong cleanup function.
- Lỗi truy vấn SQL chậm: luôn kiểm tra EXPLAIN ANALYZE, tạo B-Tree index cho cột khóa ngoại (foreign key) và cột hay lọc WHERE/ORDER BY, tránh SELECT *.

## 3. Chuẩn bị CV & Phỏng vấn thực tập Backend/Frontend
- Mỗi dự án trong CV nên viết theo công thức STAR: Bài toán -> Công nghệ dùng -> Con số kết quả (VD: giảm thời gian tải trang 40%, xử lý 500 request đồng thời).
- Khi phỏng vấn kỹ thuật, luôn hỏi lại làm rõ yêu cầu (edge cases) trước khi viết code.`,
  },
  {
    id: 'usr_mentor_2',
    email: 'han.mentor@unimentor.edu.vn',
    fullName: 'Lê Ngọc Hân',
    studentId: '21DA205',
    avatarUrl: '/images/avatars/mentor-han.jpg',
    coverUrl: '/images/covers/mentoring-desk.jpg',
    headline: 'Product Designer & UI/UX · Design System',
    bio: 'Chuyên sâu Product Design & UI/UX Figma. Đồng hành xây dựng Portfolio sắc nét và thiết kế giao diện sản phẩm số hiện đại.',
    skills: ['UI/UX / Figma', 'Design System', 'Tailwind CSS', 'React'],
    experience: 'UI/UX Designer part-time tại Studio sản phẩm số, Top 3 Vietnam Designathon, hỗ trợ 9 sinh viên hoàn thiện Portfolio xin việc.',
    sessionsCompleted: 9,
    sosResolved: 6,
    ratingAvg: 4.9,
    ratingCount: 8,
    cvFileName: 'Guide_UIUX_Portfolio_LeNgocHan.pdf',
    knowledgeText: `# Sổ tay UI/UX & Figma — Lê Ngọc Hân (21DA205)

## 1. Nguyên tắc thiết kế giao diện Hackathon ăn điểm Ban Giám Khảo
- Quy tắc màu 60-30-10: 60% nền sáng sạch (#f5f8f7 hoặc trắng), 30% màu thương hiệu chính (#0A5C36), 10% màu nhấn cho nút hành động chính CTA (#FF69B4).
- Luôn dùng Auto Layout và Spacing theo bội số 4px/8px (8, 12, 16, 24, 32) để developer code Tailwind CSS khớp từng pixel.
- Không nhồi nhét quá nhiều chữ trên một card; ưu tiên phân cấp thị giác rõ ràng (Tiêu đề đậm -> Chỉ số nổi bật -> Nhãn trạng thái).

## 2. Cấu trúc Case Study Portfolio UI/UX chuẩn thực tập
- Không chỉ dán ảnh màn hình đẹp! Hãy kể câu chuyện: Nỗi đau người dùng (Problem) -> Khảo sát/User Flow -> Wireframe -> Giải pháp UI cuối cùng -> Kết quả kiểm thử (Usability Test).
- Chỉ cần 2-3 case study thật sâu còn tốt hơn 10 màn hình rời rạc.

## 3. Handoff Figma sang Frontend (React/Tailwind)
- Đặt tên token màu theo ngữ nghĩa (primary, surface, accent) thay vì đặt tên màu cứng.
- Tạo Component Variants cho đủ trạng thái: Default, Hover, Active, Disabled, Loading, Empty State.`,
  },
  {
    id: 'usr_mentor_3',
    email: 'nam.mentor@unimentor.edu.vn',
    fullName: 'Phạm Hoàng Nam',
    studentId: '21GT314',
    avatarUrl: '/images/avatars/mentor-nam.jpg',
    coverUrl: '/images/covers/team-workshop.jpg',
    headline: 'Unity Game Dev & Thuật toán C++ · Giải Nhì ICPC',
    bio: 'Chuyên sâu phát triển game Unity và giải thuật C++. Hỗ trợ xử lý lỗi vật lý game, tối ưu FPS và ôn tập môn Cấu trúc dữ liệu.',
    skills: ['Unity / Game', 'C++ / DSA', 'Python', 'C#'],
    experience: 'Giải Nhì ICPC cấp khu vực, tác giả 3 tựa game indie trên itch.io (50.000+ lượt chơi), trợ giảng CLB Thuật toán 2 năm.',
    sessionsCompleted: 8,
    sosResolved: 11,
    ratingAvg: 4.88,
    ratingCount: 7,
    cvFileName: 'DSA_Unity_Handbook_PhamHoangNam.pdf',
    knowledgeText: `# Sổ tay DSA & Unity Game Dev — Phạm Hoàng Nam (21GT314)

## 1. Phương pháp học Cấu trúc dữ liệu & Giải thuật (C++ / DSA) không bị ngợp
- Chia 7 dạng bài cốt lõi thi môn học & phỏng vấn: Two Pointers, Sliding Window, Binary Search, BFS/DFS đồ thị, Quy hoạch động cơ bản (Knapsack, LIS), Heap/Priority Queue, Hash Map.
- Với mỗi bài LeetCode/Codeforces: tự suy nghĩ tối đa 25 phút; nếu bí thì đọc gợi ý ý tưởng, tự code lại từ đầu không nhìn đáp án, rồi phân tích độ phức tạp O(N) thời gian & không gian.

## 2. Các lỗi kinh điển trong Unity C# & cách fix nhanh
- NullReferenceException: kiểm tra xem đã kéo SerializeField reference vào Inspector chưa hoặc dùng GetComponent trong Awake() thay vì Start() khi các script gọi lẫn nhau.
- Di chuyển nhân vật bị giật (jitter): đặt toàn bộ thao tác vật lý Rigidbody trong FixedUpdate(), còn đọc Input đặt trong Update().
- Tối ưu FPS: dùng Object Pooling cho đạn/hiệu ứng thay vì Instantiate/Destroy liên tục gây Garbage Collection spike.`,
  },
  {
    id: 'usr_mentor_4',
    email: 'vy.mentor@unimentor.edu.vn',
    fullName: 'Võ Thảo Vy',
    studentId: '22DM418',
    avatarUrl: '/images/avatars/mentor-vy.jpg',
    coverUrl: '/images/covers/mentoring-desk.jpg',
    headline: 'Digital Marketing, Pitch Deck & IELTS 8.0',
    bio: 'Hỗ trợ các đội thi xây dựng Pitch Deck thuyết phục, chiến lược truyền thông sản phẩm và lộ trình đạt IELTS 7.5+.',
    skills: ['Marketing / Pitch', 'IELTS / English', 'Brand Strategy'],
    experience: 'IELTS 8.0 (Speaking 8.0, Writing 7.5), Quán quân cuộc thi Khởi nghiệp Sinh viên 2025, thực tập Growth Marketing.',
    sessionsCompleted: 7,
    sosResolved: 4,
    ratingAvg: 4.92,
    ratingCount: 6,
    cvFileName: 'PitchDeck_IELTS_VoThaoVy.pdf',
    knowledgeText: `# Tài liệu Pitching Hackathon & IELTS — Võ Thảo Vy (22DM418)

## 1. Công thức bài thuyết trình Hackathon 5 phút chinh phục giám khảo
- 30 giây đầu (Hook): Nêu đúng 1 nỗi đau thực tế sinh viên gặp hằng ngày kèm con số cụ thể.
- 60 giây tiếp (Solution): Giới thiệu giải pháp và 3 điểm khác biệt vượt trội.
- 2 phút (Live Demo): Trình diễn luồng người dùng thật mượt mà — chuẩn bị sẵn dữ liệu mẫu để không mất thời gian nhập liệu.
- 60 giây (Tech & Architecture): Nêu bật kiến trúc kỹ thuật (tận dụng sâu các dịch vụ PaaS/AI) và tiềm năng mở rộng.
- 30 giây cuối (Impact & Call to Action): Kết lại bằng tầm nhìn truyền cảm hứng.

## 2. Lộ trình đạt IELTS 7.0+ cho sinh viên khối ngành kỹ thuật
- Listening & Reading: luyện kỹ năng đọc lướt từ khóa (skimming/scanning) và phân tích bảng lỗi sai theo từng dạng câu hỏi (True/False/Not Given, Matching Headings).
- Speaking: trả lời theo khung P-R-E (Point - Reason - Example), ưu tiên nói tự nhiên rõ ý thay vì nhồi từ vựng khó không đúng ngữ cảnh.`,
  },
  {
    id: 'usr_mentor_5',
    email: 'linh.mentor@unimentor.edu.vn',
    fullName: 'Đặng Khánh Linh',
    studentId: '22CE509',
    avatarUrl: '/images/avatars/mentor-linh.jpg',
    coverUrl: '/images/covers/team-workshop.jpg',
    headline: 'Embedded AIoT & Python Data · Quán quân Smart Campus',
    bio: 'Nghiên cứu hệ thống nhúng ESP32, MQTT và Python xử lý dữ liệu thời gian thực cho đồ án IoT & AI ứng dụng.',
    skills: ['Embedded / IoT', 'Python', 'SQL', 'C++ / DSA'],
    experience: 'Quán quân Smart Campus IoT 2025, thông thạo ESP32, MQTT, Python FastAPI & phân tích dữ liệu cảm biến.',
    sessionsCompleted: 6,
    sosResolved: 5,
    ratingAvg: 4.88,
    ratingCount: 5,
    cvFileName: 'IoT_Python_Notes_DangKhanhLinh.pdf',
    knowledgeText: `# Ghi chú Kỹ thuật Máy tính, IoT & Python — Đặng Khánh Linh (22CE509)

## 1. Kiến trúc hệ thống IoT ổn định cho đồ án sinh viên
- Tầng thiết bị: ESP32 đọc cảm biến theo chu kỳ, lọc nhiễu trung bình trượt (moving average) trước khi gửi.
- Tầng truyền tải: dùng MQTT (QoS 1) hoặc HTTP POST nhẹ, luôn có cơ chế reconnect tự động khi mất Wi-Fi.
- Tầng lưu trữ & phân tích: đẩy dữ liệu vào stream/time-series database, tránh ghi trực tiếp tần suất cao vào bảng chính chưa đánh index.

## 2. Mẹo Python cho sinh viên làm dữ liệu & AI
- Luôn tạo virtual environment (venv) và đóng băng phiên bản trong requirements.txt để chạy lại trên máy khác không lỗi.
- Dùng vectorization với NumPy/Pandas thay vì vòng lặp for thuần khi xử lý bảng dữ liệu lớn.`,
  },
];

async function runSeed() {
  console.log('\n🌱 Đang khởi tạo dữ liệu mẫu Unimentor lên SynapseOne...');
  console.log(`   Gateway: ${env.synapse.baseUrl}\n`);

  const boot = await bootstrapSynapseInfrastructure(true);
  if (!boot.ready) {
    console.error('❌ Không thể kết nối SynapseOne:', boot.warnings.join('; '));
    console.error('👉 Hãy kiểm tra tệp d:\\VIC hackathon\\.env và điền SYNAPSEONE_API_KEY trước khi chạy `npm run seed`.');
    process.exit(1);
  }

  const synapse = getSynapseClient();
  const now = new Date().toISOString();

  // 1. Seed Admin Account
  const adminParsed = parseStudentId('20IT001')!;
  const adminUser: UserDoc = {
    id: 'usr_admin',
    email: 'admin@unimentor.edu.vn',
    passwordHash: hashPassword('Unimentor@2026'),
    fullName: 'Quản Trị Hệ Thống',
    studentId: adminParsed.studentId,
    cohort: adminParsed.cohort,
    cohortNumber: adminParsed.cohortNumber,
    majorCode: adminParsed.majorCode,
    majorName: adminParsed.majorName,
    role: 'ADMIN',
    approvalStatus: 'NONE',
    avatarColor: '#0A5C36',
    avatarUrl: '/images/avatars/mentor-khoi.jpg',
    bio: 'Quản trị viên nền tảng Unimentor phụ trách thẩm định và phê duyệt hồ sơ Mentor.',
    headline: 'Quản trị viên Unimentor',
    skills: ['Quản trị hệ thống', 'Thẩm định Mentor'],
    experience: 'Điều phối cộng đồng Mentor – Mentee toàn trường.',
    knowledgeSummary: '',
    cvFiles: [],
    sessionsCompleted: 0,
    sosResolved: 0,
    ratingAvg: 5,
    ratingCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  await saveDoc(COLLECTIONS.USERS, adminUser.id, adminUser as unknown as Record<string, unknown>);
  console.log(`✅ [1/6] Đã tạo tài khoản ADMIN: ${adminUser.email} / Unimentor@2026 (${adminUser.studentId})`);

  // 2. Seed 6 Approved Mentors + Upload formatted PDF CV/Notes to SynapseOCS + Index AI Twin Embeddings + Availability Slots
  const createdMentors: Record<string, UserDoc> = {};

  for (const m of SEED_MENTORS) {
    const parsed = parseStudentId(m.studentId)!;
    const ocsKey = `mentor-cv/${m.id}/${m.cvFileName}`;
    const pdfBuffer = await buildUnimentorPdfBuffer({
      title: `Hồ sơ chuyên môn & Sổ tay Cố vấn — ${m.fullName}`,
      subtitle: `${m.headline} (${parsed.studentId} · ${parsed.cohort})`,
      author: `${m.fullName} (${parsed.studentId})`,
      category: `Tài liệu Cố vấn · ${parsed.majorName}`,
      tags: m.skills,
      body: m.knowledgeText,
    });

    // Upload real formatted PDF file to SynapseOCS
    try {
      await synapse.ocs.putObject(env.synapse.ocsBucket, ocsKey, pdfBuffer, {
        contentType: 'application/pdf',
      });
    } catch (err) {
      console.warn(`   ⚠️ OCS upload warning (${m.cvFileName}):`, (err as Error).message);
    }

    const userDoc: UserDoc = {
      id: m.id,
      email: m.email,
      passwordHash: hashPassword(m.password || 'Mentor@123'),
      fullName: m.fullName,
      studentId: parsed.studentId,
      cohort: parsed.cohort,
      cohortNumber: parsed.cohortNumber,
      majorCode: parsed.majorCode,
      majorName: parsed.majorName,
      role: 'MEMBER',
      approvalStatus: 'APPROVED',
      avatarColor: pickAvatarColor(parsed.studentId),
      avatarUrl: m.avatarUrl,
      coverUrl: m.coverUrl,
      bio: m.bio,
      headline: m.headline,
      skills: m.skills,
      experience: m.experience,
      knowledgeSummary: m.knowledgeText.slice(0, 500),
      cvFiles: [
        {
          key: ocsKey,
          fileName: m.cvFileName,
          contentType: 'application/pdf',
          size: pdfBuffer.length,
          uploadedAt: now,
        },
      ],
      sessionsCompleted: m.sessionsCompleted,
      sosResolved: m.sosResolved,
      ratingAvg: m.ratingAvg,
      ratingCount: m.ratingCount,
      createdAt: now,
      updatedAt: now,
    };

    await saveDoc(COLLECTIONS.USERS, userDoc.id, userDoc as unknown as Record<string, unknown>);
    const indexed = await indexMentorKnowledge(userDoc, m.knowledgeText, m.cvFileName);
    await syncUserGraphNode(userDoc);
    createdMentors[m.id] = userDoc;

    // Mark Mentors online in Synapse Faststore so SOS Radar looks alive immediately
    await synapse.faststore
      .set(
        `${FASTSTORE_PREFIX.MENTOR_ONLINE}${userDoc.id}`,
        {
          userId: userDoc.id,
          fullName: userDoc.fullName,
          skills: userDoc.skills,
          majorCode: userDoc.majorCode,
          updatedAt: now,
        },
        { ttlSeconds: 3600 }
      )
      .catch(() => {});

    // Create 3 ready AVAILABLE slots per mentor
    const slotTimes = [
      { dayOffset: 1, start: '19:30', end: '20:30', mode: 'ONLINE' as const, note: 'Cố vấn 1–1 Online + Review code/bài làm' },
      { dayOffset: 2, start: '15:00', end: '16:00', mode: 'CAMPUS' as const, note: 'Gặp trực tiếp tại Khu tự học Thư viện' },
      { dayOffset: 3, start: '20:00', end: '21:00', mode: 'ONLINE' as const, note: 'Hỏi đáp định hướng nghề nghiệp & Portfolio' },
    ];
    for (let idx = 0; idx < slotTimes.length; idx++) {
      const st = slotTimes[idx];
      const slotId = `slot_${m.id}_${idx + 1}`;
      const slotDoc: AvailabilitySlotDoc = {
        id: slotId,
        mentorId: userDoc.id,
        mentorName: userDoc.fullName,
        date: futureDate(st.dayOffset),
        startTime: st.start,
        endTime: st.end,
        mode: st.mode,
        note: st.note,
        status: 'AVAILABLE',
        createdAt: now,
      };
      await saveDoc(COLLECTIONS.SLOTS, slotId, slotDoc as unknown as Record<string, unknown>);
    }

    console.log(
      `✅ [2/6] Mentor ${userDoc.fullName} (${userDoc.studentId} · ${userDoc.majorCode}) — ${indexed.chunkCount} chunks AI Twin + 3 slots`
    );
    await pause(1200);
  }

  // 3. Seed Demo Mentee Account
  const menteeParsed = parseStudentId('24IT108')!;
  const menteeUser: UserDoc = {
    id: 'usr_mentee_1',
    email: 'mentee@unimentor.edu.vn',
    passwordHash: hashPassword('Student@123'),
    fullName: 'Lê Mai Chi',
    studentId: menteeParsed.studentId,
    cohort: menteeParsed.cohort,
    cohortNumber: menteeParsed.cohortNumber,
    majorCode: menteeParsed.majorCode,
    majorName: menteeParsed.majorName,
    role: 'MEMBER',
    approvalStatus: 'NONE',
    avatarColor: '#D1247A',
    avatarUrl: '/images/avatars/mentor-linh.jpg',
    bio: 'Sinh viên năm 2 CNPM đang học React, TypeScript và chuẩn bị dự án thực tập Frontend.',
    headline: 'Sinh viên K24 · CNPM',
    skills: ['HTML/CSS', 'JavaScript', 'React cơ bản'],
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
  await saveDoc(COLLECTIONS.USERS, menteeUser.id, menteeUser as unknown as Record<string, unknown>);
  await syncUserGraphNode(menteeUser);
  console.log(`✅ [3/6] Đã tạo tài khoản MENTEE: ${menteeUser.email} / Student@123 (${menteeUser.studentId})`);

  // 4. Seed 1 Pending Mentor Applicant (so Admin page can demo 1-click Approve live!)
  const pendingParsed = parseStudentId('22EL306')!;
  const pendingKnowledge = `# Ghi chú chuyên ngành E-Logistics & Chuỗi cung ứng — Huỳnh Tấn Phát (22EL306)
- Kinh nghiệm thực tập Điều phối kho vận & Phân tích dữ liệu vận tải bằng Excel/SQL/PowerBI.
- Đã hoàn thành chứng chỉ Google Data Analytics và hỗ trợ các bạn K24-K25 môn Quản trị chuỗi cung ứng.
- FAQ thường gặp: Cách phân tích bài toán tối ưu tồn kho EOQ, thiết kế dashboard theo dõi tỷ lệ giao hàng đúng hạn (OTIF), và chuẩn bị CV thực tập ngành E-Logistics.`;

  const pendingOcsKey = `mentor-cv/usr_pending_1/CV_HuynhTanPhat_ELogistics.pdf`;
  const pendingPdfBuf = await buildUnimentorPdfBuffer({
    title: 'Hồ sơ ứng tuyển Cố vấn & Sổ tay E-Logistics — Huỳnh Tấn Phát',
    subtitle: 'E-Logistics & Supply Chain Data Analyst (22EL306 · K22)',
    author: 'Huỳnh Tấn Phát (22EL306)',
    category: 'Hồ sơ Cố vấn · E-Logistics',
    tags: ['E-Logistics', 'SQL', 'PowerBI', 'Supply Chain'],
    body: pendingKnowledge,
  });
  await synapse.ocs
    .putObject(env.synapse.ocsBucket, pendingOcsKey, pendingPdfBuf, { contentType: 'application/pdf' })
    .catch(() => {});

  const pendingUser: UserDoc = {
    id: 'usr_pending_1',
    email: 'phat.applicant@unimentor.edu.vn',
    passwordHash: hashPassword('Student@123'),
    fullName: 'Huỳnh Tấn Phát',
    studentId: pendingParsed.studentId,
    cohort: pendingParsed.cohort,
    cohortNumber: pendingParsed.cohortNumber,
    majorCode: pendingParsed.majorCode,
    majorName: pendingParsed.majorName,
    role: 'MEMBER',
    approvalStatus: 'PENDING',
    avatarColor: '#4F46E5',
    bio: 'Sinh viên K22 E-Logistics đam mê tối ưu chuỗi cung ứng và phân tích dữ liệu vận hành.',
    headline: 'E-Logistics & Supply Chain Data Analyst',
    skills: ['E-Logistics', 'SQL', 'PowerBI', 'Supply Chain'],
    experience: 'Thực tập sinh Logistics Data tại Giao Hàng Nhanh, Top 5 cuộc thi Vietnam Young Logistics Talents.',
    knowledgeSummary: pendingKnowledge.slice(0, 400),
    cvFiles: [
      {
        key: pendingOcsKey,
        fileName: 'CV_HuynhTanPhat_ELogistics.pdf',
        contentType: 'application/pdf',
        size: pendingPdfBuf.length,
        uploadedAt: now,
      },
    ],
    sessionsCompleted: 0,
    sosResolved: 0,
    ratingAvg: 5,
    ratingCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  await saveDoc(COLLECTIONS.USERS, pendingUser.id, pendingUser as unknown as Record<string, unknown>);
  await syncUserGraphNode(pendingUser);

  const pendingApp: MentorApplicationDoc = {
    id: 'app_seed_pending_1',
    userId: pendingUser.id,
    userName: pendingUser.fullName,
    userEmail: pendingUser.email,
    studentId: pendingUser.studentId,
    cohort: pendingUser.cohort,
    majorCode: pendingUser.majorCode,
    majorName: pendingUser.majorName,
    headline: pendingUser.headline,
    skills: pendingUser.skills,
    experience: pendingUser.experience,
    knowledgeText: pendingKnowledge,
    cvFiles: pendingUser.cvFiles,
    status: 'PENDING',
    reviewNote: '',
    createdAt: now,
    updatedAt: now,
  };
  await saveDoc(COLLECTIONS.MENTOR_APPLICATIONS, pendingApp.id, pendingApp as unknown as Record<string, unknown>);
  console.log(`✅ [4/6] Đã tạo 1 hồ sơ Mentor chờ duyệt sẵn cho trang Admin: ${pendingUser.fullName} (${pendingUser.studentId})`);

  // 5. Seed Sample Bookings (1 CONFIRMED ready to chat & complete -> Auto-Roadmap; 1 COMPLETED with existing Roadmap & Review)
  const confirmedBooking: BookingDoc = {
    id: 'bkg_seed_confirmed_1',
    slotId: 'slot_seed_booked_1',
    mentorId: createdMentors.usr_mentor_1.id,
    mentorName: createdMentors.usr_mentor_1.fullName,
    mentorStudentId: createdMentors.usr_mentor_1.studentId,
    mentorMajor: createdMentors.usr_mentor_1.majorCode,
    menteeId: menteeUser.id,
    menteeName: menteeUser.fullName,
    menteeStudentId: menteeUser.studentId,
    menteeMajor: menteeUser.majorCode,
    date: futureDate(0),
    startTime: '19:00',
    endTime: '20:00',
    mode: 'ONLINE',
    goal: 'Review kiến trúc React + TypeScript và cách thiết kế REST API chuẩn cho đồ án cuối kỳ',
    status: 'CONFIRMED',
    createdAt: now,
    updatedAt: now,
  };
  await saveDoc(COLLECTIONS.BOOKINGS, confirmedBooking.id, confirmedBooking as unknown as Record<string, unknown>);

  const seedChatMsgs: ChatMessageDoc[] = [
    {
      id: 'msg_seed_1',
      roomType: 'BOOKING',
      roomId: confirmedBooking.id,
      senderId: menteeUser.id,
      senderName: menteeUser.fullName,
      senderRole: 'MENTEE',
      content: 'Em chào anh Khôi ạ! Hiện đồ án React của em đang bị rối phần quản lý state khi gọi API và em chưa biết tách custom hook sao cho sạch.',
      createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    },
    {
      id: 'msg_seed_2',
      roomType: 'BOOKING',
      roomId: confirmedBooking.id,
      senderId: createdMentors.usr_mentor_1.id,
      senderName: createdMentors.usr_mentor_1.fullName,
      senderRole: 'MENTOR',
      content: 'Chào Mai Chi! Anh gợi ý em tách thành 3 bước rõ ràng: (1) Gom toàn bộ fetch API vào thư mục `src/lib/api.ts` có xử lý lỗi tập trung; (2) Viết custom hook `useAsyncData` kèm `AbortController` để tránh leak memory; (3) Thêm index SQL trên cột `user_id` và `created_at` ở backend để query dưới 20ms.',
      createdAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
    },
    {
      id: 'msg_seed_3',
      roomType: 'BOOKING',
      roomId: confirmedBooking.id,
      senderId: menteeUser.id,
      senderName: menteeUser.fullName,
      senderRole: 'MENTEE',
      content: 'Quá rõ luôn anh ơi! Tuần sau em cũng muốn chuẩn bị thêm README và deploy demo để đưa vào CV xin thực tập Frontend ạ.',
      createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    },
  ];
  for (const msg of seedChatMsgs) {
    await saveDoc(COLLECTIONS.CHAT_MESSAGES, msg.id, msg as unknown as Record<string, unknown>);
  }

  // Completed booking + sample Auto-Roadmap + 5-star review
  const completedBooking: BookingDoc = {
    id: 'bkg_seed_completed_1',
    slotId: 'slot_seed_booked_2',
    mentorId: createdMentors.usr_mentor_2.id,
    mentorName: createdMentors.usr_mentor_2.fullName,
    mentorStudentId: createdMentors.usr_mentor_2.studentId,
    mentorMajor: createdMentors.usr_mentor_2.majorCode,
    menteeId: menteeUser.id,
    menteeName: menteeUser.fullName,
    menteeStudentId: menteeUser.studentId,
    menteeMajor: menteeUser.majorCode,
    date: futureDate(-2),
    startTime: '14:00',
    endTime: '15:00',
    mode: 'ONLINE',
    goal: 'Tối ưu giao diện UI/UX và màu sắc cho sản phẩm web thi Hackathon',
    status: 'COMPLETED',
    roadmapId: 'rmap_seed_1',
    reviewId: 'rev_seed_1',
    createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
    completedAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
  };
  await saveDoc(COLLECTIONS.BOOKINGS, completedBooking.id, completedBooking as unknown as Record<string, unknown>);

  const seedRoadmap: RoadmapDoc = {
    id: 'rmap_seed_1',
    bookingId: completedBooking.id,
    mentorId: createdMentors.usr_mentor_2.id,
    mentorName: createdMentors.usr_mentor_2.fullName,
    menteeId: menteeUser.id,
    menteeName: menteeUser.fullName,
    title: 'Hoàn thiện Design System & UI Hackathon chuẩn 60-30-10',
    summary: 'Lộ trình trích xuất tự động từ buổi review UI/UX cùng Mentor Lê Ngọc Hân, tập trung vào phân cấp thị giác, spacing hệ 8px và trạng thái tương tác.',
    items: [
      {
        id: 'task_seed_1',
        title: 'Thiết lập bảng token màu 60-30-10 trong Tailwind Config',
        description: 'Định nghĩa màu nền #f5f8f7, màu chính #0A5C36 và màu nhấn #FF69B4 cho nút CTA.',
        dueDate: futureDate(1),
        priority: 'HIGH',
        resourceHint: 'Tailwind CSS Theme Customization Docs',
        completed: true,
        completedAt: now,
      },
      {
        id: 'task_seed_2',
        title: 'Chuẩn hóa bộ Component Card, Badge và Empty State',
        description: 'Đảm bảo tất cả card đều có bo góc thống nhất, khoảng đệm 20–24px và trạng thái loading skeleton.',
        dueDate: futureDate(3),
        priority: 'HIGH',
        resourceHint: 'Figma Component Variants Handbook',
        completed: false,
      },
      {
        id: 'task_seed_3',
        title: 'Kiểm thử responsive trên màn hình máy chiếu 1280px & di động',
        description: 'Kiểm tra không bị tràn ngang, font Be Vietnam Pro dễ đọc từ khoảng cách xa.',
        dueDate: futureDate(5),
        priority: 'MEDIUM',
        resourceHint: 'Chrome DevTools Device Toolbar',
        completed: false,
      },
      {
        id: 'task_seed_4',
        title: 'Đóng gói 1 Case Study hoàn chỉnh đưa vào Portfolio cá nhân',
        description: 'Ghi lại Before/After giao diện và kết quả test người dùng sau buổi Hackathon.',
        dueDate: futureDate(9),
        priority: 'LOW',
        resourceHint: 'Notion / Behance Case Study Template',
        completed: false,
      },
    ],
    createdAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
    updatedAt: now,
  };
  await saveDoc(COLLECTIONS.ROADMAPS, seedRoadmap.id, seedRoadmap as unknown as Record<string, unknown>);

  const seedReview: ReviewDoc = {
    id: 'rev_seed_1',
    bookingId: completedBooking.id,
    mentorId: createdMentors.usr_mentor_2.id,
    menteeId: menteeUser.id,
    menteeName: menteeUser.fullName,
    menteeStudentId: menteeUser.studentId,
    rating: 5,
    comment: 'Chị Hân góp ý cấu trúc giao diện rất chi tiết và hướng dẫn áp dụng trực tiếp vào Tailwind CSS, chất lượng dự án cải thiện rõ rệt.',
    createdAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
  };
  await saveDoc(COLLECTIONS.REVIEWS, seedReview.id, seedReview as unknown as Record<string, unknown>);
  console.log('✅ [5/6] Đã tạo dữ liệu Lịch hẹn 1–1, Chat mẫu, Auto-Roadmap mẫu & Đánh giá 5 sao.');

  // 6. Seed Multi-Generation Mentorship Knowledge Graph (SynapseBase Property Graph)
  // Chain: Khôi (F0) -> Hân (F1) -> Vy (F2) -> Phát (F3)
  //        Khôi (F0) -> Nam (F1) -> Bảo (F2) -> Minh Anh (F3)
  //        Hân (F1) -> Minh Anh (F2/F3)
  await recordMentorshipEdge(createdMentors.usr_mentor_1, createdMentors.usr_mentor_6, {
    topic: 'Kiến trúc Backend & Tối ưu SQL thực chiến',
    sessions: 4,
  });
  await recordMentorshipEdge(createdMentors.usr_mentor_6, menteeUser, {
    topic: 'Cấu trúc dữ liệu & Định hướng thực tập CNPM',
    sessions: 3,
  });
  await recordMentorshipEdge(createdMentors.usr_mentor_1, createdMentors.usr_mentor_2, {
    topic: 'React + Tailwind & Thiết kế sản phẩm web',
    sessions: 4,
  });
  await recordMentorshipEdge(createdMentors.usr_mentor_1, createdMentors.usr_mentor_3, {
    topic: 'System Design & Kiến trúc Backend cho Game',
    sessions: 3,
  });
  await recordMentorshipEdge(createdMentors.usr_mentor_2, createdMentors.usr_mentor_4, {
    topic: 'Tư duy Product & Pitch Deck trực quan',
    sessions: 3,
  });
  await recordMentorshipEdge(createdMentors.usr_mentor_3, createdMentors.usr_mentor_5, {
    topic: 'C++ / DSA nâng cao & Tối ưu hiệu năng',
    sessions: 4,
  });
  await recordMentorshipEdge(createdMentors.usr_mentor_2, menteeUser, {
    topic: 'UI/UX & Design System cho Web App',
    sessions: 2,
  });
  await recordMentorshipEdge(createdMentors.usr_mentor_4, pendingUser, {
    topic: 'Pitching & Chuẩn bị hồ sơ Mentor',
    sessions: 2,
  });
  await recordMentorshipEdge(createdMentors.usr_mentor_5, menteeUser, {
    topic: 'Tối ưu SQL & Python xử lý dữ liệu',
    sessions: 1,
  });

  console.log('✅ [6/6] Đã xây dựng Cây gia phả tri thức 4 thế hệ (F0 -> F1 -> F2 -> F3) trên SynapseBase Property Graph!');
  console.log('\n🎉 HOÀN TẤT SEED DỮ LIỆU UNIMENTOR!');
  console.log('------------------------------------------------------------');
  console.log('  Tài khoản Demo sẵn sàng:');
  console.log('  • MENTOR (Mẫu) : minhanh.mentor@unimentor.vn   / Unimentor@2026');
  console.log('  • MENTOR       : khoi.mentor@unimentor.edu.vn  / Mentor@123');
  console.log('  • MENTEE       : mentee@unimentor.edu.vn       / Student@123');
  console.log('  • ADMIN        : admin@unimentor.edu.vn        / Unimentor@2026');
  console.log('------------------------------------------------------------\n');
}

runSeed().catch((err) => {
  console.error('❌ Seed thất bại:', err);
  process.exit(1);
});
