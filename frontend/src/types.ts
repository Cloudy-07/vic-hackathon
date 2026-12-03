export type MajorCode = 'IT' | 'GT' | 'DA' | 'EF' | 'EL' | 'DM' | 'CE';

export const MAJORS: Record<MajorCode, { code: MajorCode; name: string; shortName: string; color: string }> = {
  IT: { code: 'IT', name: 'Công nghệ phần mềm (CNPM)', shortName: 'CNPM', color: '#0A5C36' },
  GT: { code: 'GT', name: 'Công nghệ game', shortName: 'Game Tech', color: '#0E7490' },
  DA: { code: 'DA', name: 'Thiết kế mỹ thuật số', shortName: 'Digital Art', color: '#DB2777' },
  EF: { code: 'EF', name: 'Quản trị kinh doanh (QTKD)', shortName: 'QTKD', color: '#B45309' },
  EL: { code: 'EL', name: 'E-Logistics', shortName: 'E-Logistics', color: '#4F46E5' },
  DM: { code: 'DM', name: 'Marketing số (Marketing)', shortName: 'Marketing', color: '#E11D48' },
  CE: { code: 'CE', name: 'Kỹ thuật máy tính', shortName: 'KTMT', color: '#047857' },
};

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

export const STUDENT_ID_REGEX = /^(1[5-9]|2[0-6])(IT|GT|DA|EF|EL|DM|CE)(\d{3})$/i;

export function parseStudentIdClient(raw: string) {
  const cleaned = raw.trim().toUpperCase();
  const match = STUDENT_ID_REGEX.exec(cleaned);
  if (!match) return null;
  const majorCode = match[2] as MajorCode;
  return {
    studentId: cleaned,
    cohort: `K${match[1]}`,
    majorCode,
    majorName: MAJORS[majorCode].name,
  };
}

export interface MentorFileRef {
  key: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  studentId: string;
  cohort: string;
  cohortNumber: number;
  majorCode: MajorCode;
  majorName: string;
  role: 'MEMBER' | 'ADMIN';
  approvalStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  isMentor: boolean;
  isOnline?: boolean;
  avatarColor: string;
  avatarUrl?: string;
  coverUrl?: string;
  bio: string;
  headline: string;
  skills: string[];
  experience: string;
  knowledgeSummary: string;
  cvFiles: MentorFileRef[];
  sessionsCompleted: number;
  sosResolved: number;
  ratingAvg: number;
  ratingCount: number;
  busySlots?: string[];
  preferredMode?: 'ONLINE' | 'CAMPUS';
}

export interface MentorMatchRecommendation {
  mentor: PublicUser;
  matchScore: number;
  reason: string;
  sampleQuestions: string[];
  retrievalSignals: string[];
}

export interface TwinMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Array<{ sourceName: string; excerpt: string; similarity?: number }>;
  needsHumanMentor?: boolean;
  escalationReason?: string;
  createdAt: string;
}

export interface AvailabilitySlot {
  id: string;
  mentorId: string;
  mentorName: string;
  date: string;
  startTime: string;
  endTime: string;
  mode: 'ONLINE' | 'CAMPUS';
  note: string;
  status: 'AVAILABLE' | 'BOOKED';
  bookingId?: string;
}

export interface CalendarCellSlot {
  id: string;
  key: string;
  mentorId: string;
  mentorName: string;
  mentorStudentId?: string;
  date: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  period: 'MORNING' | 'AFTERNOON' | 'EVENING';
  mode: 'ONLINE' | 'CAMPUS';
  state: 'AVAILABLE' | 'BUSY' | 'BOOKED' | 'PAST';
  bookingId?: string;
  bookingStatus?: 'PENDING' | 'CONFIRMED' | 'COMPLETED';
  bookingGoal?: string;
  bookingRole?: 'MENTOR' | 'MENTEE';
  isOwnBooking?: boolean;
  menteeName?: string;
  menteeStudentId?: string;
}

export interface WeeklySchedule {
  weekOffset: number;
  weekStart: string;
  weekEnd: string;
  preferredMode: 'ONLINE' | 'CAMPUS';
  days: Array<{ date: string; dayOfWeek: number }>;
  timeBlocks: Array<{ startTime: string; endTime: string; period: 'MORNING' | 'AFTERNOON' | 'EVENING' }>;
  cells: CalendarCellSlot[];
  availableSlots: AvailabilitySlot[];
  busyKeys: string[];
}

export interface Booking {
  id: string;
  slotId: string;
  mentorId: string;
  mentorName: string;
  mentorStudentId: string;
  mentorMajor: string;
  menteeId: string;
  menteeName: string;
  menteeStudentId: string;
  menteeMajor: string;
  date: string;
  startTime: string;
  endTime: string;
  mode: 'ONLINE' | 'CAMPUS';
  goal: string;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'COMPLETED';
  rejectReason?: string;
  roadmapId?: string;
  reviewId?: string;
  workflowExecutionId?: string;
  createdAt: string;
  completedAt?: string;
}

export interface SosTicket {
  id: string;
  menteeId: string;
  menteeName: string;
  menteeStudentId: string;
  menteeMajor: string;
  tag: string;
  title: string;
  description: string;
  status: 'OPEN' | 'WAITING' | 'CLAIMED' | 'RESOLVED' | 'EXPIRED';
  dispatchWindowMinutes?: number;
  dispatchExpiresAt?: string;
  dispatchRound?: number;
  dispatchedMentorCount?: number;
  lastDispatchedAt?: string;
  returnedToQueueAt?: string;
  mentorId?: string;
  mentorName?: string;
  mentorStudentId?: string;
  lockTokenUsed?: boolean;
  claimedAt?: string;
  expiresAt?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface ChatAttachment {
  key: string;
  fileName: string;
  contentType: string;
  size: number;
  url: string;
}

export interface ChatMessage {
  id: string;
  roomType: 'BOOKING' | 'SOS';
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: 'MENTOR' | 'MENTEE' | 'SYSTEM';
  content: string;
  attachment?: ChatAttachment;
  createdAt: string;
}

export interface RoadmapTaskItem {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  resourceHint: string;
  completed: boolean;
  completedAt?: string;
}

export interface Roadmap {
  id: string;
  bookingId: string;
  mentorId: string;
  mentorName: string;
  menteeId: string;
  menteeName: string;
  title: string;
  summary: string;
  items: RoadmapTaskItem[];
  reminderQueueMessageId?: string;
  workflowExecutionId?: string;
  reminderScheduledFor?: string;
  reminderSentAt?: string;
  createdAt: string;
}

export interface Review {
  id: string;
  bookingId: string;
  mentorId: string;
  menteeId: string;
  menteeName: string;
  menteeStudentId: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface MentorApplication {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  studentId: string;
  cohort: string;
  majorCode: MajorCode;
  majorName: string;
  headline: string;
  skills: string[];
  experience: string;
  knowledgeText: string;
  cvFiles: MentorFileRef[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNote: string;
  reviewedBy?: string;
  reviewedAt?: string;
  humanTaskId?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: 'SOS' | 'BOOKING' | 'APPROVAL' | 'ROADMAP' | 'REMINDER';
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface ContentSubmission {
  id: string;
  type: 'POST' | 'DOCUMENT';
  title: string;
  summary: string;
  body: string;
  category: string;
  tags: string[];
  authorId: string;
  authorName: string;
  authorEmail: string;
  authorStudentId: string;
  fileName?: string;
  fileSize?: string;
  fileKey?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GraphNode {
  id: string;
  labels: string[];
  generation: number;
  inDegree: number;
  outDegree: number;
  properties: {
    userId: string;
    name: string;
    studentId: string;
    cohort: string;
    majorCode: string;
    majorName: string;
    majorColor: string;
    role: string;
    isMentor: boolean;
    headline: string;
    skills: string[];
    sessionsCompleted: number;
    sosResolved: number;
    ratingAvg: number;
    avatarColor: string;
    avatarUrl?: string;
  };
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  type: string;
  properties: {
    topic?: string;
    sessions?: number;
    lastSessionAt?: string;
  };
}

export interface SystemStatusResponse {
  app: string;
  synapse: {
    configured: boolean;
    authenticated: boolean;
    connected: boolean;
    baseUrl: string;
    authMode: string;
    lastError?: string | null;
    gatewayReady?: {
      status?: string;
      upstreams?: Array<{ name: string; ok: boolean; ms?: number }>;
    };
  };
  realtime: {
    connectedSseClients: number;
    trackedTopics: string[];
  };
  serviceMapping: Array<{
    feature: string;
    code: string;
    services: string[];
    endpoints: string[];
    reason: string;
  }>;
}
