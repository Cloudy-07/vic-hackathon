import { MajorCode } from '../config/constants';

export type UserRole = 'MEMBER' | 'ADMIN';
export type ApprovalStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface MentorFileRef {
  key: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedAt: string;
}

export interface UserDoc {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  studentId: string;
  cohort: string;
  cohortNumber: number;
  majorCode: MajorCode;
  majorName: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  avatarColor: string;
  avatarUrl?: string;
  coverUrl?: string;
  bio: string;
  // Mentor fields (unlocked when approvalStatus === 'APPROVED')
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
  busyScheduleInitialized?: boolean;
  initializedWeeks?: string[];
  preferredMode?: 'ONLINE' | 'CAMPUS';
  mentorEmbedding?: number[];
  createdAt: string;
  updatedAt: string;
}

export type PublicUser = Omit<UserDoc, 'passwordHash' | 'mentorEmbedding'> & {
  isMentor: boolean;
  isOnline?: boolean;
};

export interface MentorApplicationDoc {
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
  updatedAt: string;
}

export interface KnowledgeChunkDoc {
  id: string;
  mentorId: string;
  mentorName: string;
  sourceName: string;
  chunkIndex: number;
  content: string;
  embedding: number[];
  createdAt: string;
}

export interface AvailabilitySlotDoc {
  id: string;
  mentorId: string;
  mentorName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  mode: 'ONLINE' | 'CAMPUS';
  note: string;
  status: 'AVAILABLE' | 'BOOKED';
  bookingId?: string;
  createdAt: string;
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'COMPLETED';

export interface BookingDoc {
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
  status: BookingStatus;
  rejectReason?: string;
  roadmapId?: string;
  reviewId?: string;
  workflowExecutionId?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export type SosStatus = 'OPEN' | 'WAITING' | 'CLAIMED' | 'RESOLVED' | 'EXPIRED';

export interface SosTicketDoc {
  id: string;
  menteeId: string;
  menteeName: string;
  menteeStudentId: string;
  menteeMajor: string;
  tag: string;
  title: string;
  description: string;
  status: SosStatus;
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
  updatedAt: string;
}

export interface ChatAttachment {
  key: string;
  fileName: string;
  contentType: string;
  size: number;
  url: string;
}

export interface ChatMessageDoc {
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

export interface RoadmapDoc {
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
  updatedAt: string;
}

export interface ReviewDoc {
  id: string;
  bookingId: string;
  mentorId: string;
  menteeId: string;
  menteeName: string;
  menteeStudentId: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
}

export interface AppNotificationDoc {
  id: string;
  userId: string;
  type: 'SOS' | 'BOOKING' | 'APPROVAL' | 'ROADMAP' | 'REMINDER';
  title: string;
  body: string;
  link?: string;
  read: boolean;
  synapseNotificationId?: string;
  createdAt: string;
}

export interface ContentSubmissionDoc {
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

export function toPublicUser(u: UserDoc, isOnline?: boolean): PublicUser {
  const { passwordHash: _p, mentorEmbedding: _e, ...rest } = u;
  return {
    ...rest,
    isMentor: u.approvalStatus === 'APPROVED',
    ...(isOnline !== undefined ? { isOnline } : {}),
  };
}
