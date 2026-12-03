import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  RotateCcw,
  Video,
} from 'lucide-react';
import { CalendarCellSlot, WeeklySchedule } from '../types';

const DAY_LABELS: Record<number, string> = {
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
  7: 'CN',
};

function formatShortDate(dateStr: string): { day: string; month: string } {
  const [, m, d] = dateStr.split('-');
  return { day: d || '', month: m || '' };
}

function formatWeekRange(start: string, end: string): string {
  const s = formatShortDate(start);
  const e = formatShortDate(end);
  const year = end.split('-')[0];
  return `${s.day}/${s.month} – ${e.day}/${e.month}/${year}`;
}

function getTodayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface WeeklyCalendarGridProps {
  mode: 'mentor-busy' | 'mentee-select' | 'mentee-agenda';
  schedule: WeeklySchedule | null;
  loading?: boolean;
  saving?: boolean;
  activeBookingId?: string;
  onChangeWeek: (nextOffset: number) => void;
  // Mentor busy / Mentee agenda props
  onSaveBusy?: (busyKeys: string[], preferredMode: 'ONLINE' | 'CAMPUS') => void;
  onSelectBookedSession?: (bookingId: string) => void;
  // Mentee select mode props
  selectedSlotId?: string;
  onSelectFreeSlot?: (cell: CalendarCellSlot) => void;
}

export const WeeklyCalendarGrid: React.FC<WeeklyCalendarGridProps> = ({
  mode,
  schedule,
  loading = false,
  saving = false,
  activeBookingId,
  onChangeWeek,
  onSaveBusy,
  onSelectBookedSession,
  selectedSlotId,
  onSelectFreeSlot,
}) => {
  const [localBusy, setLocalBusy] = useState<Set<string>>(new Set());
  const dragActionRef = useRef<'ADD_BUSY' | 'REMOVE_BUSY' | null>(null);
  const dirtyRef = useRef(false);
  const latestBusyRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const next = new Set(schedule?.busyKeys || []);
    setLocalBusy(next);
    latestBusyRef.current = next;
    dirtyRef.current = false;
  }, [schedule?.weekStart, schedule?.busyKeys]);

  // Global mouseup commits drag-painted busy cells in one clean API request
  useEffect(() => {
    if (mode !== 'mentor-busy') return;
    const handleGlobalMouseUp = () => {
      if (dragActionRef.current && dirtyRef.current && schedule && onSaveBusy) {
        dragActionRef.current = null;
        dirtyRef.current = false;
        onSaveBusy(Array.from(latestBusyRef.current), schedule.preferredMode);
      } else {
        dragActionRef.current = null;
      }
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, [mode, schedule, onSaveBusy]);

  const cellMap = useMemo(() => {
    const m = new Map<string, CalendarCellSlot>();
    for (const c of schedule?.cells || []) {
      m.set(c.key, c);
    }
    return m;
  }, [schedule?.cells]);

  const todayStr = getTodayLocal();

  const applyCellPaint = (key: string, action: 'ADD_BUSY' | 'REMOVE_BUSY') => {
    const cell = cellMap.get(key);
    if (!cell || cell.state === 'BOOKED' || cell.state === 'PAST') return;

    const prev = latestBusyRef.current;
    const has = prev.has(key);
    if ((action === 'ADD_BUSY' && has) || (action === 'REMOVE_BUSY' && !has)) return;

    const next = new Set(prev);
    if (action === 'ADD_BUSY') next.add(key);
    else next.delete(key);
    latestBusyRef.current = next;
    dirtyRef.current = true;
    setLocalBusy(next);
  };

  const toggleFullDayBusy = (dateStr: string) => {
    if (!schedule || !onSaveBusy) return;
    const editableKeys = schedule.timeBlocks
      .map((b) => `${dateStr}|${b.startTime}`)
      .filter((k) => {
        const c = cellMap.get(k);
        return c && c.state !== 'BOOKED' && c.state !== 'PAST';
      });
    if (editableKeys.length === 0) return;

    const allBusy = editableKeys.every((k) => localBusy.has(k));
    const next = new Set(localBusy);
    for (const k of editableKeys) {
      if (allBusy) next.delete(k);
      else next.add(k);
    }
    setLocalBusy(next);
    latestBusyRef.current = next;
    onSaveBusy(Array.from(next), schedule.preferredMode);
  };

  const clearWeekBusy = () => {
    if (!schedule || !onSaveBusy) return;
    const next = new Set<string>();
    setLocalBusy(next);
    latestBusyRef.current = next;
    onSaveBusy([], schedule.preferredMode);
  };

  if (loading || !schedule) {
    return (
      <div className="flex h-64 items-center justify-center rounded-3xl border border-[#d2e4de] bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-[#0A5C36]" />
      </div>
    );
  }

  const freeCount = schedule.cells.filter(
    (c) => c.state !== 'BOOKED' && c.state !== 'PAST' && !localBusy.has(c.key)
  ).length;
  const bookedCells = schedule.cells
    .filter((c) => c.state === 'BOOKED' && (mode !== 'mentee-select' || c.isOwnBooking))
    .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
  const bookedCount = bookedCells.length;

  return (
    <div className="min-w-0 w-full rounded-3xl border border-[#d2e4de] bg-white p-4 sm:p-5 shadow-card select-none">
      {/* Google Calendar Style Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#eaf4f1]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-[#d2e4de] bg-[#f5f8f7] p-0.5">
            <button
              type="button"
              disabled={schedule.weekOffset <= (mode === 'mentee-select' ? 0 : -1)}
              onClick={() => onChangeWeek(schedule.weekOffset - 1)}
              className="rounded-lg p-1.5 text-[#08211b] hover:bg-white disabled:opacity-35 transition"
              title="Tuần trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeWeek(0)}
              className="px-2.5 py-1 text-xs font-bold text-[#0A5C36] hover:bg-white rounded-lg transition"
            >
              Tuần này
            </button>
            <button
              type="button"
              disabled={schedule.weekOffset >= 6}
              onClick={() => onChangeWeek(schedule.weekOffset + 1)}
              className="rounded-lg p-1.5 text-[#08211b] hover:bg-white disabled:opacity-35 transition"
              title="Tuần sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#08211b]">
            <Calendar className="h-4 w-4 text-[#0A5C36]" />
            {formatWeekRange(schedule.weekStart, schedule.weekEnd)}
          </span>

          <span className="rounded-full bg-[#eaf4f1] px-2.5 py-0.5 text-[11px] font-bold text-[#0A5C36]">
            {mode === 'mentee-agenda'
              ? `${bookedCount} lịch hẹn tuần này`
              : `${freeCount} giờ trống · ${bookedCount} lịch hẹn`}
          </span>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'mentor-busy' && onSaveBusy && (
            <>
              <div className="inline-flex rounded-xl border border-[#d2e4de] bg-[#f5f8f7] p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => onSaveBusy(Array.from(localBusy), 'ONLINE')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                    schedule.preferredMode === 'ONLINE'
                      ? 'bg-[#0A5C36] text-white shadow-sm'
                      : 'text-[#4e6b63] hover:text-[#08211b]'
                  }`}
                >
                  <Video className="h-3 w-3" /> Online
                </button>
                <button
                  type="button"
                  onClick={() => onSaveBusy(Array.from(localBusy), 'CAMPUS')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                    schedule.preferredMode === 'CAMPUS'
                      ? 'bg-[#0A5C36] text-white shadow-sm'
                      : 'text-[#4e6b63] hover:text-[#08211b]'
                  }`}
                >
                  <MapPin className="h-3 w-3" /> Tại trường
                </button>
              </div>

              <button
                type="button"
                onClick={clearWeekBusy}
                className="inline-flex items-center gap-1 rounded-xl border border-[#d2e4de] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#4e6b63] hover:border-[#0A5C36] hover:text-[#0A5C36] transition"
                title="Mở trống toàn bộ tuần này"
              >
                <RotateCcw className="h-3 w-3" /> Mở trống tuần
              </button>

              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#708c84] min-w-[78px] justify-end">
                {saving ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin text-[#0A5C36]" /> Đang lưu...
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" /> Tự động lưu
                  </>
                )}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Legend Bar */}
      <div className="mt-2.5 mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4e6b63]">
        <p>
          {mode === 'mentor-busy'
            ? 'Nhấn hoặc kéo chuột trên bảng giờ để đánh dấu thời gian Bận. Lịch trống và lịch hẹn được đồng bộ thời gian thực tới Học viên.'
            : mode === 'mentee-agenda'
              ? 'Lịch cố vấn 1–1 đã đặt của bạn được đồng bộ thời gian thực với lịch của Cố vấn. Nhấn vào ô lịch để mở phòng trao đổi.'
              : 'Chọn một khung giờ Còn trống màu xanh để đặt lịch cố vấn 1–1 với Cố vấn.'}
        </p>
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          {mode !== 'mentee-agenda' && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-[#eaf4f1] border border-[#8ab8aa]" /> Còn trống
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-[#fff0f6] border border-[#f2a7cb]" /> Bận
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-amber-100 border border-amber-300" /> Chờ xác nhận
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#0A5C36]" /> Đã xác nhận
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-emerald-100 border border-emerald-300" /> Hoàn thành
          </span>
        </div>
      </div>

      {/* Direct Synced Appointments Strip for Current Week */}
      {bookedCells.length > 0 && (
        <div className="mb-3 rounded-2xl border border-[#d2e4de] bg-[#f8fbfa] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-[#0A5C36]">
              📅 Lịch hẹn đã đồng bộ trong tuần ({bookedCells.length})
            </span>
            <span className="text-[10px] font-medium text-[#708c84]">
              Nhấn trực tiếp vào từng lịch để mở phòng trao đổi 1–1
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {bookedCells.map((c) => {
              const isAsMentee = mode === 'mentee-agenda' || mode === 'mentee-select' || c.bookingRole === 'MENTEE';
              const partnerLabel = isAsMentee
                ? `Mentor: ${c.mentorName || 'Cố vấn'}`
                : `Mentee: ${c.menteeName || 'Học viên'}`;
              const statusLabel =
                c.bookingStatus === 'PENDING'
                  ? 'Chờ duyệt'
                  : c.bookingStatus === 'COMPLETED'
                    ? 'Hoàn thành'
                    : 'Đã xác nhận';
              const badgeCls =
                c.bookingStatus === 'PENDING'
                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                  : c.bookingStatus === 'COMPLETED'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-[#0A5C36] text-white border-[#0A5C36]';
              const isSelected = Boolean(activeBookingId && c.bookingId === activeBookingId);
              const { day, month } = formatShortDate(c.date);

              return (
                <button
                  key={`strip_${c.key}`}
                  type="button"
                  onClick={() => c.bookingId && onSelectBookedSession?.(c.bookingId)}
                  className={`flex flex-col gap-1 rounded-xl border p-2.5 text-left transition ${
                    isSelected
                      ? 'border-[#0A5C36] bg-[#eaf4f1]/80 ring-2 ring-[#0A5C36]/20'
                      : 'border-[#d2e4de] bg-white hover:border-[#0A5C36] hover:bg-[#f4faf7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-mono text-[10px] font-extrabold text-[#0A5C36]">
                      {DAY_LABELS[c.dayOfWeek]} {day}/{month} · {c.startTime}–{c.endTime}
                    </span>
                    <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${badgeCls}`}>
                      {statusLabel}
                    </span>
                  </div>
                  <p className="text-[11px] font-extrabold text-[#08211b] truncate">{partnerLabel}</p>
                  {c.bookingGoal && (
                    <p className="text-[10px] text-[#4e6b63] line-clamp-1">{c.bookingGoal}</p>
                  )}
                  <span className="text-[9px] font-semibold text-[#708c84]">
                    {c.mode === 'CAMPUS' ? '📍 Tại trường' : '💻 Online'}
                    {c.bookingRole === 'MENTEE' && mode === 'mentor-busy' ? ' · Bạn đặt lịch' : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 7-Day Google Calendar Grid (Fits 100% viewport width, zero horizontal scroll) */}
      <div className="min-w-0 w-full overflow-hidden rounded-2xl border border-[#d2e4de] bg-[#f5f8f7]">
        {/* Day Headers */}
        <div className="grid grid-cols-[48px_repeat(7,minmax(0,1fr))] sm:grid-cols-[62px_repeat(7,minmax(0,1fr))] border-b border-[#d2e4de] bg-white">
          <div className="flex items-center justify-center border-r border-[#eaf4f1] py-2 text-[10px] font-mono font-semibold text-[#708c84]">
            Giờ
          </div>
          {schedule.days.map((d) => {
            const isToday = d.date === todayStr;
            const { day, month } = formatShortDate(d.date);
            return (
              <div
                key={d.date}
                className={`flex flex-col items-center justify-center border-r last:border-r-0 border-[#eaf4f1] py-2 px-0.5 ${
                  isToday ? 'bg-[#eaf4f1]/60' : ''
                }`}
              >
                <span className={`text-[10px] font-bold ${isToday ? 'text-[#0A5C36]' : 'text-[#708c84]'}`}>
                  {DAY_LABELS[d.dayOfWeek]}
                </span>
                <span
                  className={`mt-0.5 flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full text-xs font-extrabold ${
                    isToday ? 'bg-[#0A5C36] text-white shadow-sm' : 'text-[#08211b]'
                  }`}
                >
                  {day}
                </span>
                <span className="hidden sm:block text-[9px] text-[#708c84]">Thg {month}</span>
                {mode === 'mentor-busy' && d.date >= todayStr && (
                  <button
                    type="button"
                    onClick={() => toggleFullDayBusy(d.date)}
                    className="mt-1 rounded-md bg-[#f5f8f7] hover:bg-[#fff0f6] border border-[#d2e4de] px-1.5 py-0.5 text-[9px] font-bold text-[#4e6b63] hover:text-[#d1247a] transition"
                  >
                    Cả ngày
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Time Rows */}
        <div className="divide-y divide-[#e3eeea]">
          {schedule.timeBlocks.map((block, rowIdx) => {
            const prevPeriod = rowIdx > 0 ? schedule.timeBlocks[rowIdx - 1].period : block.period;
            const isNewPeriod = rowIdx > 0 && prevPeriod !== block.period;

            return (
              <React.Fragment key={block.startTime}>
                {isNewPeriod && (
                  <div className="h-1.5 bg-[#e5f0ec] border-y border-[#d2e4de]/60" aria-hidden="true" />
                )}
                <div className="grid grid-cols-[48px_repeat(7,minmax(0,1fr))] sm:grid-cols-[62px_repeat(7,minmax(0,1fr))]">
                  {/* Time Label */}
                  <div className="flex flex-col items-center justify-center border-r border-[#e3eeea] bg-white px-1 py-2 text-center">
                    <span className="font-mono text-[10px] sm:text-[11px] font-bold text-[#08211b]">
                      {block.startTime}
                    </span>
                    <span className="hidden sm:block font-mono text-[9px] text-[#708c84]">{block.endTime}</span>
                  </div>

                  {/* 7 Day Cells */}
                  {schedule.days.map((d) => {
                    const key = `${d.date}|${block.startTime}`;
                    const cell = cellMap.get(key);
                    if (!cell) return <div key={key} className="bg-white" />;

                    const isBusy = cell.state !== 'BOOKED' && cell.state !== 'PAST' && localBusy.has(key);
                    const isBooked = cell.state === 'BOOKED';
                    const isPast = cell.state === 'PAST';
                    const isFree = !isBusy && !isBooked && !isPast;
                    const isSelectedByMentee = mode === 'mentee-select' && selectedSlotId === cell.id;

                    if (isBooked) {
                      const isOwnInSelect = mode === 'mentee-select' && Boolean(cell.isOwnBooking);
                      const canOpenBooking =
                        mode === 'mentor-busy' || mode === 'mentee-agenda' || isOwnInSelect;
                      const isAsMentee =
                        mode === 'mentee-agenda' || isOwnInSelect || cell.bookingRole === 'MENTEE';
                      const peerFull = isAsMentee ? cell.mentorName : cell.menteeName;
                      const rolePrefix = isOwnInSelect
                        ? 'Lịch của bạn'
                        : isAsMentee
                          ? 'Mentor'
                          : 'Mentee';
                      const shortPeer = peerFull?.split(' ').slice(-2).join(' ') || 'Đã đặt';
                      const statusLabel =
                        cell.bookingStatus === 'PENDING'
                          ? 'Chờ duyệt'
                          : cell.bookingStatus === 'COMPLETED'
                            ? 'Hoàn thành'
                            : 'Đã xác nhận';
                      const boxCls =
                        cell.bookingStatus === 'PENDING'
                          ? 'bg-amber-50 text-amber-950 border border-amber-300'
                          : cell.bookingStatus === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-950 border border-emerald-300'
                            : 'bg-[#0A5C36] text-white shadow-sm border border-[#063B22]';
                      const isSelected = Boolean(activeBookingId && cell.bookingId === activeBookingId);
                      const tooltipText = canOpenBooking
                        ? `${rolePrefix}: ${peerFull || ''} (${cell.startTime}–${cell.endTime} · ${
                            cell.mode === 'CAMPUS' ? 'Tại trường' : 'Online'
                          }) — ${statusLabel}${cell.bookingGoal ? `\nMục tiêu: ${cell.bookingGoal}` : ''}`
                        : 'Khung giờ đã có học viên khác đặt';

                      return (
                        <button
                          key={key}
                          type="button"
                          title={tooltipText}
                          onClick={() =>
                            canOpenBooking && cell.bookingId && onSelectBookedSession?.(cell.bookingId)
                          }
                          disabled={!canOpenBooking}
                          className={`min-w-0 border-r last:border-r-0 border-[#e3eeea] p-1 text-left transition ${
                            canOpenBooking ? 'cursor-pointer hover:brightness-95' : 'cursor-not-allowed opacity-65'
                          }`}
                        >
                          {canOpenBooking ? (
                            <div
                              className={`h-full min-h-[54px] rounded-lg px-1.5 py-1 text-[10px] leading-snug flex flex-col justify-between gap-0.5 ${boxCls} ${
                                isSelected ? 'ring-2 ring-[#FF69B4] ring-offset-1' : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 min-w-0">
                                <span className="font-extrabold truncate">
                                  {isOwnInSelect ? '★ Lịch của bạn' : `${rolePrefix}: ${shortPeer}`}
                                </span>
                              </div>
                              {cell.bookingGoal && (
                                <span className="hidden sm:block text-[9px] opacity-90 line-clamp-2 font-medium">
                                  {cell.bookingGoal}
                                </span>
                              )}
                              <div className="flex items-center justify-between gap-1 text-[8.5px] font-bold opacity-85">
                                <span className="truncate">{statusLabel}</span>
                                <span className="hidden md:inline shrink-0">
                                  {cell.mode === 'CAMPUS' ? 'Trường' : 'Online'}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="h-full min-h-[42px] rounded-lg bg-slate-100 border border-slate-200 px-1.5 py-1 text-[10px] font-bold text-slate-500 flex items-center justify-center">
                              <span className="truncate">Đã kín</span>
                            </div>
                          )}
                        </button>
                      );
                    }

                    if (isPast) {
                      return (
                        <div
                          key={key}
                          className="min-h-[42px] border-r last:border-r-0 border-[#e3eeea] bg-slate-100/75 flex items-center justify-center text-[10px] text-slate-300"
                        >
                          —
                        </div>
                      );
                    }

                    if (mode === 'mentee-agenda') {
                      return (
                        <div
                          key={key}
                          className="min-h-[42px] border-r last:border-r-0 border-[#e3eeea] bg-white/80 flex items-center justify-center text-[10px] text-slate-300"
                        >
                          ·
                        </div>
                      );
                    }

                    if (mode === 'mentor-busy') {
                      return (
                        <div
                          key={key}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            const action = isBusy ? 'REMOVE_BUSY' : 'ADD_BUSY';
                            dragActionRef.current = action;
                            applyCellPaint(key, action);
                          }}
                          onMouseEnter={() => {
                            if (dragActionRef.current) {
                              applyCellPaint(key, dragActionRef.current);
                            }
                          }}
                          className="min-h-[42px] min-w-0 border-r last:border-r-0 border-[#e3eeea] bg-white p-1 cursor-pointer"
                        >
                          {isBusy ? (
                            <div className="h-full w-full rounded-lg bg-[#fff0f6] border border-[#f2a7cb] px-1.5 py-1 flex items-center justify-center text-[10px] font-extrabold text-[#c21e6e] shadow-inner transition">
                              <span className="truncate">Bận</span>
                            </div>
                          ) : (
                            <div className="group/cell h-full w-full rounded-lg bg-[#f4faf7] hover:bg-[#dff1ea] border border-transparent hover:border-[#8ab8aa] px-1 py-1 flex items-center justify-center text-[10px] font-semibold text-[#0A5C36]/75 transition">
                              <span className="hidden sm:inline group-hover/cell:hidden">Trống</span>
                              <span className="hidden group-hover/cell:inline text-[#d1247a] font-bold">+ Bận</span>
                            </div>
                          )}
                        </div>
                      );
                    }

                    // Mentee selection mode
                    if (isBusy) {
                      return (
                        <div
                          key={key}
                          className="min-h-[42px] border-r last:border-r-0 border-[#e3eeea] bg-slate-50 p-1 flex items-center justify-center"
                        >
                          <span className="text-[10px] font-medium text-slate-400">Bận</span>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => isFree && onSelectFreeSlot?.(cell)}
                        className="min-h-[42px] min-w-0 border-r last:border-r-0 border-[#e3eeea] bg-white p-1 cursor-pointer"
                      >
                        <div
                          className={`h-full w-full rounded-lg px-1 py-1 flex items-center justify-center text-[10px] font-extrabold transition ${
                            isSelectedByMentee
                              ? 'bg-[#0A5C36] text-white ring-2 ring-[#FF69B4] shadow-sm'
                              : 'bg-[#eaf4f1] hover:bg-[#0A5C36] text-[#0A5C36] hover:text-white border border-[#b7d6cc]'
                          }`}
                        >
                          <span className="truncate">{isSelectedByMentee ? '✓ Chọn' : 'Trống'}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};
