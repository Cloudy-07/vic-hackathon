export const MAJORS = {
  IT: { code: 'IT', name: 'Công nghệ phần mềm (CNPM)', shortName: 'CNPM', color: '#0A5C36' },
  GT: { code: 'GT', name: 'Công nghệ game', shortName: 'Game Tech', color: '#0E7490' },
  DA: { code: 'DA', name: 'Thiết kế mỹ thuật số', shortName: 'Digital Art', color: '#DB2777' },
  EF: { code: 'EF', name: 'Quản trị kinh doanh (QTKD)', shortName: 'QTKD', color: '#B45309' },
  EL: { code: 'EL', name: 'E-Logistics', shortName: 'E-Logistics', color: '#4F46E5' },
  DM: { code: 'DM', name: 'Marketing số (Marketing)', shortName: 'Marketing', color: '#E11D48' },
  CE: { code: 'CE', name: 'Kỹ thuật máy tính', shortName: 'KTMT', color: '#047857' },
} as const;

export type MajorCode = keyof typeof MAJORS;

// 2 số khóa K15–K26 + 2 chữ mã ngành + 3 số (VD: 23IT432)
export const STUDENT_ID_REGEX = /^(1[5-9]|2[0-6])(IT|GT|DA|EF|EL|DM|CE)(\d{3})$/i;

export interface ParsedStudentId {
  studentId: string;
  cohortNumber: number;
  cohort: string;
  majorCode: MajorCode;
  majorName: string;
  sequence: string;
}

export function parseStudentId(raw: string): ParsedStudentId | null {
  const cleaned = String(raw || '').trim().toUpperCase();
  const match = STUDENT_ID_REGEX.exec(cleaned);
  if (!match) return null;
  const cohortNumber = Number(match[1]);
  const majorCode = match[2] as MajorCode;
  const sequence = match[3];
  return {
    studentId: cleaned,
    cohortNumber,
    cohort: `K${cohortNumber}`,
    majorCode,
    majorName: MAJORS[majorCode].name,
    sequence,
  };
}

export const SOS_TAGS = [
  'React',
  'TypeScript',
  'Node.js',
  'SQL',
  'Python',
  'C++ / DSA',
  'Unity / Game',
  'UI/UX / Figma',
  'IELTS / English',
  'Marketing / Pitch',
  'E-Logistics',
  'Embedded / IoT',
] as const;

export const COLLECTIONS = {
  USERS: 'unimentor_users',
  MENTOR_APPLICATIONS: 'unimentor_mentor_applications',
  KNOWLEDGE_CHUNKS: 'unimentor_knowledge_chunks',
  SLOTS: 'unimentor_slots',
  BOOKINGS: 'unimentor_bookings',
  SOS_TICKETS: 'unimentor_sos_tickets',
  CHAT_MESSAGES: 'unimentor_chat_messages',
  ROADMAPS: 'unimentor_roadmaps',
  REVIEWS: 'unimentor_reviews',
  AI_TWIN_CHATS: 'unimentor_ai_twin_chats',
  GRAPH: 'unimentor_graph',
  NOTIFICATIONS: 'unimentor_app_notifications',
  CONTENT_SUBMISSIONS: 'unimentor_content_submissions',
} as const;

export const STREAM_TOPICS = {
  SOS: 'unimentor-sos-events',
  CHAT: 'unimentor-chat-events',
  BOOKING: 'unimentor-booking-events',
  NOTIFICATION: 'unimentor-notification-events',
} as const;

export const QUEUES = {
  ROADMAP_REMINDERS: 'unimentor-roadmap-reminders',
} as const;

export const FASTSTORE_PREFIX = {
  SESSION: 'unimentor:session:',
  MENTOR_ONLINE: 'unimentor:presence:mentor:',
  SOS_LOCK: 'unimentor-sos-claim-',
  SLOT_LOCK: 'unimentor-slot-book-',
  AI_CACHE: 'unimentor:cache:match:',
} as const;

export const SYNAPSE_SERVICE_MAPPING = [
  {
    feature: 'Hạ tầng & Xác thực kết nối',
    code: 'CORE',
    services: ['Synapse Gateway', 'Synapse IAM'],
    endpoints: ['/health', '/ready', '/v1/auth/verify'],
    reason: 'Xác thực X-API-Key/JWT của ứng dụng Tier-2, kiểm tra độ sẵn sàng toàn cụm dịch vụ theo thời gian thực.',
  },
  {
    feature: 'A. Xác thực, Hồ sơ & Duyệt Mentor nhanh',
    code: 'A',
    services: ['SynapseBase', 'Synapse Faststore', 'SynapseOCS', 'SynapseFlow (Human Tasks)', 'SynapseNotifications'],
    endpoints: [
      '/v1/base/collections/unimentor_users/*',
      '/v1/faststore/keys/unimentor:session:*',
      '/v1/ocs/buckets/unimentor-files/objects/*',
      '/v1/human-tasks',
      '/v1/notifications',
    ],
    reason: 'Lưu hồ sơ chuẩn hóa mã SV trên SynapseBase, thu hồi phiên tức thì bằng Faststore TTL, lưu CV/ghi chú lên SynapseOCS và ghi vết phê duyệt Admin bền vững qua Human Tasks.',
  },
  {
    feature: 'B. Gợi ý Mentor AI & Mentor AI Twin 24/7',
    code: 'B',
    services: ['SynapseInference (Chat + Embeddings + Decision)', 'SynapseBase (Vector Search)', 'SynapseSearch (Hybrid)', 'Synapse Faststore'],
    endpoints: [
      '/v1/inference/embeddings',
      '/v1/base/collections/unimentor_knowledge_chunks/vector-search',
      '/v1/search',
      '/v1/inference/chat/completions',
      '/v1/inference/decision/route',
    ],
    reason: 'Nhúng ngữ nghĩa hồ sơ & CV Mentor để tìm kiếm Vector/Hybrid chính xác, vận hành RAG AI Twin trả lời 24/7 theo tri thức riêng của từng Mentor và tự nhận diện khi cần đặt lịch gặp Mentor thật.',
  },
  {
    feature: 'C. Hỗ trợ khẩn cấp SOS 20 phút (Điều động tức thời & Hàng chờ)',
    code: 'C',
    services: ['Synapse Faststore (Distributed Locks + Presence)', 'SynapseStream', 'SynapseBase', 'SynapseNotifications'],
    endpoints: [
      '/v1/faststore/locks/:name/acquire',
      '/v1/faststore/keys/unimentor:presence:mentor:*',
      '/v1/stream/topics/unimentor-sos-events/events',
      '/v1/base/collections/unimentor_sos_tickets/*',
    ],
    reason: 'Trong 20 phút đầu, hệ thống ưu tiên điều động & thông báo khẩn cấp tới các Cố vấn trực tuyến; khóa phân tán Faststore + ifVersion chống tiếp nhận trùng; nếu hết 20 phút chưa có Cố vấn nhận sẽ tự động lui về hàng chờ để tiếp tục đợi.',
  },
  {
    feature: 'D. Đặt lịch 1–1, Chat Realtime & Auto-Roadmap',
    code: 'D',
    services: ['SynapseBase', 'SynapseFaststore (Slot Lock)', 'SynapseStream', 'SynapseOCS', 'SynapseInference', 'SynapseQueue', 'SynapseFlow', 'SynapseNotifications'],
    endpoints: [
      '/v1/faststore/locks/unimentor-slot-book-*',
      '/v1/stream/topics/unimentor-chat-events/*',
      '/v1/ocs/buckets/unimentor-files/objects/*',
      '/v1/inference/chat/completions',
      '/v1/queue/queues/unimentor-roadmap-reminders/messages',
      '/v1/workflows',
      '/v1/notifications',
    ],
    reason: 'Chống đặt trùng khung giờ bằng lock, lưu file đính kèm chat lên OCS, truyền tin realtime qua Stream, dùng Inference trích xuất Checklist có hạn chót khi hoàn thành buổi học và hẹn lịch nhắc tiến độ tự động qua SynapseQueue + SynapseFlow + Notifications.',
  },
  {
    feature: 'E. Cây gia phả tri thức (Knowledge Graph)',
    code: 'E',
    services: ['SynapseBase Property Graph'],
    endpoints: [
      '/v1/base/collections/unimentor_graph/graph/nodes',
      '/v1/base/collections/unimentor_graph/graph/edges',
      '/v1/base/collections/unimentor_graph/graph/query',
      '/v1/base/collections/unimentor_graph/graph/stats',
    ],
    reason: 'Lưu trữ và duyệt đồ thị có hướng Mentor → Mentee → Mentor kế cận trực tiếp bằng Property Graph native của SynapseBase, tự động cập nhật cạnh lan tỏa tri thức sau mỗi buổi hướng dẫn hoàn thành.',
  },
];
