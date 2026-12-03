import { AvailabilitySlotDoc, BookingDoc, UserDoc } from '../types/models';

export interface TimeBlockDef {
  startTime: string;
  endTime: string;
  period: 'MORNING' | 'AFTERNOON' | 'EVENING';
}

export const WEEKLY_TIME_BLOCKS: TimeBlockDef[] = [
  { startTime: '08:00', endTime: '09:00', period: 'MORNING' },
  { startTime: '09:00', endTime: '10:00', period: 'MORNING' },
  { startTime: '10:00', endTime: '11:00', period: 'MORNING' },
  { startTime: '14:00', endTime: '15:00', period: 'AFTERNOON' },
  { startTime: '15:00', endTime: '16:00', period: 'AFTERNOON' },
  { startTime: '16:00', endTime: '17:00', period: 'AFTERNOON' },
  { startTime: '19:00', endTime: '20:00', period: 'EVENING' },
  { startTime: '20:00', endTime: '21:00', period: 'EVENING' },
  { startTime: '21:00', endTime: '22:00', period: 'EVENING' },
];

export interface CalendarCellSlot {
  id: string;
  key: string; // YYYY-MM-DD|HH:mm
  mentorId: string;
  mentorName: string;
  mentorStudentId?: string;
  date: string; // YYYY-MM-DD
  dayOfWeek: number; // 1 = Mon .. 7 = Sun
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

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMondayOfWeek(weekOffset = 0, ref = new Date()): Date {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const jsDay = d.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + diffToMonday + weekOffset * 7);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getWeekDates(weekOffset = 0, ref = new Date()): Array<{ date: string; dayOfWeek: number }> {
  const monday = getMondayOfWeek(weekOffset, ref);
  return Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    return {
      date: formatLocalDate(d),
      dayOfWeek: idx + 1, // 1 = Mon .. 7 = Sun
    };
  });
}

/**
 * Generates realistic initial university lecture busy keys for a week
 * when a Mentor has not yet customized their busy calendar.
 */
export function getDefaultBusyKeysForMentor(mentorId: string, dates: Array<{ date: string; dayOfWeek: number }>): string[] {
  let hash = 0;
  for (let i = 0; i < mentorId.length; i++) {
    hash = (hash * 31 + mentorId.charCodeAt(i)) >>> 0;
  }
  const variant = hash % 3;
  const out: string[] = [];

  for (const { date, dayOfWeek } of dates) {
    // Typical university class schedule busy blocks (Mon-Fri mornings/afternoons)
    if (variant === 0) {
      if (dayOfWeek === 1 || dayOfWeek === 3 || dayOfWeek === 5) {
        out.push(`${date}|08:00`, `${date}|09:00`);
      }
      if (dayOfWeek === 2 || dayOfWeek === 4) {
        out.push(`${date}|14:00`, `${date}|15:00`);
      }
    } else if (variant === 1) {
      if (dayOfWeek === 2 || dayOfWeek === 4) {
        out.push(`${date}|08:00`, `${date}|09:00`, `${date}|10:00`);
      }
      if (dayOfWeek === 1 || dayOfWeek === 5) {
        out.push(`${date}|15:00`, `${date}|16:00`);
      }
    } else {
      if (dayOfWeek === 1 || dayOfWeek === 3) {
        out.push(`${date}|09:00`, `${date}|10:00`);
      }
      if (dayOfWeek === 4 || dayOfWeek === 6) {
        out.push(`${date}|14:00`, `${date}|15:00`);
      }
    }
  }
  return out;
}

export function resolveMentorBusySet(
  mentor: UserDoc,
  dates: Array<{ date: string; dayOfWeek: number }>
): Set<string> {
  const weekStart = dates[0]?.date;
  const isWeekInitialized =
    weekStart && Array.isArray(mentor.initializedWeeks)
      ? mentor.initializedWeeks.includes(weekStart)
      : Boolean(mentor.busyScheduleInitialized);

  if (!isWeekInitialized) {
    return new Set(getDefaultBusyKeysForMentor(mentor.id, dates));
  }
  const dateSet = new Set(dates.map((d) => d.date));
  return new Set((mentor.busySlots || []).filter((k) => dateSet.has(k.split('|')[0])));
}

/**
 * Merges busy keys for a specific week into the Mentor's saved `busySlots`,
 * preserving busy keys saved for other weeks.
 */
export function mergeMentorWeekBusySlots(
  mentor: UserDoc,
  weekOffset: number,
  weekBusyKeys: string[],
  now = new Date()
): { busySlots: string[]; initializedWeeks: string[] } {
  const targetDays = getWeekDates(weekOffset, now);
  const weekStart = targetDays[0].date;
  const targetDateSet = new Set(targetDays.map((d) => d.date));
  const validStarts = new Set(WEEKLY_TIME_BLOCKS.map((b) => b.startTime));

  const keptOtherWeeks = (mentor.busySlots || []).filter((k) => {
    const [d] = k.split('|');
    return d && !targetDateSet.has(d);
  });

  const sanitizedThisWeek = weekBusyKeys.filter((k) => {
    const [d, t] = String(k).split('|');
    return targetDateSet.has(d) && validStarts.has(t);
  });

  const initializedWeeks = Array.from(new Set([...(mentor.initializedWeeks || []), weekStart])).sort();

  return {
    busySlots: Array.from(new Set([...keptOtherWeeks, ...sanitizedThisWeek])).sort(),
    initializedWeeks,
  };
}

export function buildCanonicalSlotId(mentorId: string, date: string, startTime: string): string {
  return `cal_${mentorId}_${date}_${startTime.replace(':', '')}`;
}

export function parseCanonicalSlotId(
  slotId: string
): { mentorId: string; date: string; startTime: string; endTime: string } | null {
  const m = /^cal_(.+)_(\d{4}-\d{2}-\d{2})_(\d{2})(\d{2})$/.exec(slotId);
  if (!m) return null;
  const startTime = `${m[3]}:${m[4]}`;
  const block = WEEKLY_TIME_BLOCKS.find((b) => b.startTime === startTime);
  if (!block) return null;
  return {
    mentorId: m[1],
    date: m[2],
    startTime: block.startTime,
    endTime: block.endTime,
  };
}

/**
 * Builds the 7-day Google Calendar grid (63 cells) for a given weekOffset,
 * plus flat `availableSlots` for Mentees.
 */
export function buildMentorWeeklySchedule(
  mentor: UserDoc,
  mentorBookings: BookingDoc[],
  weekOffset = 0,
  now = new Date(),
  options?: {
    viewerUserId?: string;
    ownAsMenteeBookings?: BookingDoc[];
  }
): {
  weekOffset: number;
  weekStart: string;
  weekEnd: string;
  preferredMode: 'ONLINE' | 'CAMPUS';
  days: Array<{ date: string; dayOfWeek: number }>;
  timeBlocks: TimeBlockDef[];
  cells: CalendarCellSlot[];
  availableSlots: AvailabilitySlotDoc[];
  busyKeys: string[];
} {
  const days = getWeekDates(weekOffset, now);
  const busySet = resolveMentorBusySet(mentor, days);
  const preferredMode = mentor.preferredMode || 'ONLINE';
  const viewerUserId = options?.viewerUserId;
  const isMentorSelfView = viewerUserId === mentor.id;

  const activeBookingByKey = new Map<string, { booking: BookingDoc; role: 'MENTOR' | 'MENTEE' }>();
  for (const b of mentorBookings) {
    if (b.status === 'PENDING' || b.status === 'CONFIRMED') {
      activeBookingByKey.set(`${b.date}|${b.startTime}`, { booking: b, role: 'MENTOR' });
    } else if (b.status === 'COMPLETED' && !activeBookingByKey.has(`${b.date}|${b.startTime}`)) {
      activeBookingByKey.set(`${b.date}|${b.startTime}`, { booking: b, role: 'MENTOR' });
    }
  }

  // When a Mentor views their own calendar, also overlay appointments they booked as a Mentee
  if (isMentorSelfView && options?.ownAsMenteeBookings?.length) {
    for (const b of options.ownAsMenteeBookings) {
      const key = `${b.date}|${b.startTime}`;
      if (b.status === 'PENDING' || b.status === 'CONFIRMED') {
        if (!activeBookingByKey.has(key)) {
          activeBookingByKey.set(key, { booking: b, role: 'MENTEE' });
        }
      } else if (b.status === 'COMPLETED' && !activeBookingByKey.has(key)) {
        activeBookingByKey.set(key, { booking: b, role: 'MENTEE' });
      }
    }
  }

  const todayStr = formatLocalDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const cells: CalendarCellSlot[] = [];
  const availableSlots: AvailabilitySlotDoc[] = [];

  for (const day of days) {
    for (const block of WEEKLY_TIME_BLOCKS) {
      const key = `${day.date}|${block.startTime}`;
      const id = buildCanonicalSlotId(mentor.id, day.date, block.startTime);
      const [sh, sm] = block.startTime.split(':').map(Number);
      const blockMinutes = sh * 60 + sm;

      const isPast = day.date < todayStr || (day.date === todayStr && blockMinutes <= nowMinutes + 15);
      const entry = activeBookingByKey.get(key);
      const activeBooking = entry?.booking;
      const isBusy = busySet.has(key);

      let state: CalendarCellSlot['state'] = 'AVAILABLE';
      if (activeBooking) {
        state = 'BOOKED';
      } else if (isPast) {
        state = 'PAST';
      } else if (isBusy) {
        state = 'BUSY';
      }

      const isOwnBooking = Boolean(
        activeBooking &&
          viewerUserId &&
          (activeBooking.menteeId === viewerUserId || activeBooking.mentorId === viewerUserId)
      );
      // Expose full booking details when viewing own calendar OR when a Mentee views their own booking on a Mentor's schedule
      const canSeeDetails = !viewerUserId || isOwnBooking;

      cells.push({
        id,
        key,
        mentorId: activeBooking?.mentorId || mentor.id,
        mentorName: activeBooking?.mentorName || mentor.fullName,
        mentorStudentId: activeBooking?.mentorStudentId || mentor.studentId,
        date: day.date,
        dayOfWeek: day.dayOfWeek,
        startTime: block.startTime,
        endTime: block.endTime,
        period: block.period,
        mode: activeBooking?.mode || preferredMode,
        state,
        ...(activeBooking
          ? {
              bookingId: canSeeDetails ? activeBooking.id : undefined,
              bookingStatus: activeBooking.status as 'PENDING' | 'CONFIRMED' | 'COMPLETED',
              bookingGoal: canSeeDetails ? activeBooking.goal : undefined,
              bookingRole: entry?.role,
              isOwnBooking,
              menteeName: canSeeDetails ? activeBooking.menteeName : undefined,
              menteeStudentId: canSeeDetails ? activeBooking.menteeStudentId : undefined,
            }
          : {}),
      });

      if (state === 'AVAILABLE') {
        availableSlots.push({
          id,
          mentorId: mentor.id,
          mentorName: mentor.fullName,
          date: day.date,
          startTime: block.startTime,
          endTime: block.endTime,
          mode: preferredMode,
          note:
            preferredMode === 'ONLINE'
              ? 'Trao đổi 1–1 Online trên Unimentor'
              : 'Gặp trực tiếp tại khu tự học Thư viện',
          status: 'AVAILABLE',
          createdAt: mentor.updatedAt || now.toISOString(),
        });
      }
    }
  }

  return {
    weekOffset,
    weekStart: days[0].date,
    weekEnd: days[6].date,
    preferredMode,
    days,
    timeBlocks: WEEKLY_TIME_BLOCKS,
    cells,
    availableSlots,
    busyKeys: Array.from(busySet),
  };
}

/**
 * Builds a synchronized 7-day Google Calendar agenda for a Mentee
 * displaying all PENDING, CONFIRMED, and COMPLETED bookings across all Mentors.
 */
export function buildMenteeWeeklyAgenda(
  menteeBookings: BookingDoc[],
  weekOffset = 0,
  now = new Date()
): {
  weekOffset: number;
  weekStart: string;
  weekEnd: string;
  preferredMode: 'ONLINE' | 'CAMPUS';
  days: Array<{ date: string; dayOfWeek: number }>;
  timeBlocks: TimeBlockDef[];
  cells: CalendarCellSlot[];
  availableSlots: AvailabilitySlotDoc[];
  busyKeys: string[];
} {
  const days = getWeekDates(weekOffset, now);
  const bookingByKey = new Map<string, BookingDoc>();
  for (const b of menteeBookings) {
    if (b.status === 'PENDING' || b.status === 'CONFIRMED') {
      bookingByKey.set(`${b.date}|${b.startTime}`, b);
    } else if (b.status === 'COMPLETED' && !bookingByKey.has(`${b.date}|${b.startTime}`)) {
      bookingByKey.set(`${b.date}|${b.startTime}`, b);
    }
  }

  const todayStr = formatLocalDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const cells: CalendarCellSlot[] = [];

  for (const day of days) {
    for (const block of WEEKLY_TIME_BLOCKS) {
      const key = `${day.date}|${block.startTime}`;
      const [sh, sm] = block.startTime.split(':').map(Number);
      const blockMinutes = sh * 60 + sm;
      const isPast = day.date < todayStr || (day.date === todayStr && blockMinutes <= nowMinutes + 15);
      const b = bookingByKey.get(key);

      cells.push({
        id: b?.slotId || `agenda_${day.date}_${block.startTime.replace(':', '')}`,
        key,
        mentorId: b?.mentorId || '',
        mentorName: b?.mentorName || '',
        mentorStudentId: b?.mentorStudentId,
        date: day.date,
        dayOfWeek: day.dayOfWeek,
        startTime: block.startTime,
        endTime: block.endTime,
        period: block.period,
        mode: b?.mode || 'ONLINE',
        state: b ? 'BOOKED' : isPast ? 'PAST' : 'AVAILABLE',
        ...(b
          ? {
              bookingId: b.id,
              bookingStatus: b.status as 'PENDING' | 'CONFIRMED' | 'COMPLETED',
              bookingGoal: b.goal,
              bookingRole: 'MENTEE' as const,
              isOwnBooking: true,
              menteeName: b.menteeName,
              menteeStudentId: b.menteeStudentId,
            }
          : {}),
      });
    }
  }

  return {
    weekOffset,
    weekStart: days[0].date,
    weekEnd: days[6].date,
    preferredMode: 'ONLINE',
    days,
    timeBlocks: WEEKLY_TIME_BLOCKS,
    cells,
    availableSlots: [],
    busyKeys: [],
  };
}
