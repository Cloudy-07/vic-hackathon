import { Booking, ContentSubmission, MajorCode, MentorApplication, PublicUser, SosTicket } from '../../types';

export type AdminTab = 'overview' | 'applications' | 'content' | 'users' | 'sessions';

export interface LeaderboardMentor extends PublicUser {
  score: number;
  tier: string;
}

export interface AdminDashboardData {
  kpis: {
    totalUsers: number;
    totalMentors: number;
    onlineMentors: number;
    totalMentees: number;
    pendingApplications: number;
    approvedApplications: number;
    rejectedApplications: number;
    pendingPosts: number;
    pendingDocuments: number;
    pendingContent: number;
    pendingTotal: number;
    totalBookings: number;
    completedBookings: number;
    confirmedBookings: number;
    pendingBookings: number;
    totalSos: number;
    resolvedSos: number;
    totalRoadmaps: number;
    totalReviews: number;
    totalKnowledgeChunks: number;
    avgRating: number;
  };
  majorBreakdown: Array<{
    code: MajorCode;
    name: string;
    color: string;
    total: number;
    mentors: number;
    mentees: number;
  }>;
  leaderboard: LeaderboardMentor[];
  users: PublicUser[];
  applications: MentorApplication[];
  contentItems: ContentSubmission[];
  bookings: Booking[];
  sosTickets: SosTicket[];
}
