export const COVERS = {
  heroCampus: '/images/covers/hero-campus.jpg',
  mentoringDesk: '/images/covers/mentoring-desk.jpg',
  teamWorkshop: '/images/covers/team-workshop.jpg',
} as const;

export const AVATAR_MAP: Record<string, string> = {
  usr_mentor_6: '/images/avatars/mentor-minhanh.jpg',
  'minhanh.mentor@unimentor.vn': '/images/avatars/mentor-minhanh.jpg',
  usr_mentor_1: '/images/avatars/mentor-khoi.jpg',
  'khoi.mentor@unimentor.edu.vn': '/images/avatars/mentor-khoi.jpg',
  usr_mentor_2: '/images/avatars/mentor-han.jpg',
  'han.mentor@unimentor.edu.vn': '/images/avatars/mentor-han.jpg',
  usr_mentor_3: '/images/avatars/mentor-nam.jpg',
  'nam.mentor@unimentor.edu.vn': '/images/avatars/mentor-nam.jpg',
  usr_mentor_4: '/images/avatars/mentor-vy.jpg',
  'vy.mentor@unimentor.edu.vn': '/images/avatars/mentor-vy.jpg',
  usr_mentor_5: '/images/avatars/mentor-linh.jpg',
  'linh.mentor@unimentor.edu.vn': '/images/avatars/mentor-linh.jpg',
  'bao.mentor@unimentor.edu.vn': '/images/avatars/mentor-nam.jpg',
  usr_mentee_1: '/images/avatars/mentor-linh.jpg',
  'mentee@unimentor.edu.vn': '/images/avatars/mentor-linh.jpg',
  usr_admin: '/images/avatars/mentor-khoi.jpg',
  'admin@unimentor.edu.vn': '/images/avatars/mentor-khoi.jpg',
};

const FALLBACK_AVATARS = [
  '/images/avatars/mentor-minhanh.jpg',
  '/images/avatars/mentor-khoi.jpg',
  '/images/avatars/mentor-han.jpg',
  '/images/avatars/mentor-nam.jpg',
  '/images/avatars/mentor-vy.jpg',
  '/images/avatars/mentor-linh.jpg',
];

export function getUserAvatar(user?: {
  id?: string;
  email?: string;
  studentId?: string;
  avatarUrl?: string;
} | null): string {
  if (!user) return FALLBACK_AVATARS[0];
  if (user.avatarUrl) return user.avatarUrl;
  if (user.id && AVATAR_MAP[user.id]) return AVATAR_MAP[user.id];
  if (user.email && AVATAR_MAP[user.email.toLowerCase()]) return AVATAR_MAP[user.email.toLowerCase()];

  const seed = user.studentId || user.id || '0';
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_AVATARS[hash % FALLBACK_AVATARS.length];
}

export function getMentorCover(mentor?: { majorCode?: string; coverUrl?: string } | null): string {
  if (mentor?.coverUrl) return mentor.coverUrl;
  if (mentor?.majorCode === 'DA' || mentor?.majorCode === 'DM' || mentor?.majorCode === 'EF') {
    return COVERS.mentoringDesk;
  }
  if (mentor?.majorCode === 'GT' || mentor?.majorCode === 'CE') {
    return COVERS.teamWorkshop;
  }
  return COVERS.heroCampus;
}
