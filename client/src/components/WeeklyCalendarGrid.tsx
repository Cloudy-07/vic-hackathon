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
  mode: 'mentor-busy' | 'mentee-select';
  schedule: WeeklySchedule | null;
  loading?: boolean;
  saving?: boolean;
  onChangeWeek: (nextOffset: number) => void;
  // Mentor busy mode props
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
            {freeCount} giờ trống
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
            ? 'Nhấn hoặc kéo chuột trên bảng giờ để đánh dấu thời gian Bận. Mentee sẽ chỉ nhìn thấy các khung giờ Còn trống.'
            : 'Chọn một khung giờ Còn trống màu xanh để đặt lịch cố vấn 1–1 với Mentor.'}
        </p>
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#eaf4f1] border border-[#8ab8aa]" /> Còn trống
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#fff0f6] border border-[#f2a7cb]" /> Bận
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#0A5C36]" /> Đã có hẹn
          </span>
        </div>
      </div>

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
                      const shortMentee = cell.menteeName?.split(' ').slice(-2).join(' ') || 'Đã đặt';
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            mode === 'mentor-busy' && cell.bookingId && onSelectBookedSession?.(cell.bookingId)
                          }
                          disabled={mode === 'mentee-select'}
                          className={`min-w-0 border-r last:border-r-0 border-[#e3eeea] p-1 text-left transition ${
                            mode === 'mentor-busy' ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                          }`}
                        >
                          <div
                            className={`h-full min-h-[36px] rounded-lg px-1.5 py-1 text-[10px] font-bold leading-tight flex flex-col justify-center ${
                              cell.bookingStatus === 'PENDING'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-[#0A5C36] text-white shadow-sm'
                            }`}
                          >
                            <span className="truncate">
                              {mode === 'mentor-busy' ? shortMentee : 'Đã kín'}
                            </span>
                            {mode === 'mentor-busy' && (
                              <span className="hidden sm:block text-[9px] opacity-85 truncate">
                                {cell.bookingStatus === 'PENDING' ? 'Chờ duyệt' : 'Đã hẹn'}
                              </span>
                            )}
                          </div>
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
