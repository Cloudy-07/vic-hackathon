import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ListChecks,
  Loader2,
  MapPin,
  MessageCircle,
  Paperclip,
  Send,
  Sparkles,
  Star,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { WeeklyCalendarGrid } from '../components/WeeklyCalendarGrid';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Booking, ChatMessage, Roadmap, WeeklySchedule } from '../types';

const STATUS_BADGE: Record<Booking['status'], { label: string; cls: string }> = {
  PENDING: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  CONFIRMED: { label: 'Đã xác nhận', cls: 'bg-primary-50 text-primary-800 border-stroke-strong' },
  COMPLETED: { label: 'Hoàn thành', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Đã từ chối', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

function parseDateBadge(dateStr: string) {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return { day: dateStr, month: '' };
  return { day: parts[2], month: `Tháng ${Number(parts[1])}` };
}

export const SessionsPage: React.FC = () => {
  const { user, subscribeRealtime, pushToast } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Synchronized Google Calendar state (Mentor unified grid + Mentee booked agenda)
  const [calendarRoleTab, setCalendarRoleTab] = useState<'mentor' | 'mentee'>(user?.isMentor ? 'mentor' : 'mentee');
  const [weekOffset, setWeekOffset] = useState(0);
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklySchedule | null>(null);
  const [menteeSchedule, setMenteeSchedule] = useState<WeeklySchedule | null>(null);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [calendarCollapsed, setCalendarCollapsed] = useState(false);
  const [activeBookingId, setActiveBookingId] = useState(searchParams.get('booking') || '');
  const [bookingInfoOpen, setBookingInfoOpen] = useState(false);
  const panelCloseRef = useRef<HTMLButtonElement>(null);
  const chatPanelRef = useRef<HTMLDivElement>(null);
  const skipFocusRestoreRef = useRef(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatFile, setChatFile] = useState<File | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadSync = useCallback(
    async (offset = weekOffset) => {
      setLoadingSchedule(true);
      setSyncError('');
      try {
        const res = await apiRequest<{
          bookings: Booking[];
          menteeSchedule: WeeklySchedule;
          weeklySchedule: WeeklySchedule | null;
        }>(`/api/bookings/sync?weekOffset=${offset}`);

        const nextBookings = res.bookings || [];
        setBookings(nextBookings);
        setMenteeSchedule(res.menteeSchedule || null);
        if (res.weeklySchedule) {
          setWeeklySchedule(res.weeklySchedule);
        }
        setActiveBookingId((prev) => {
          if (prev && nextBookings.some((b) => b.id === prev)) return prev;
          const firstReady =
            nextBookings.find((b) => b.status === 'CONFIRMED' || b.status === 'PENDING') || nextBookings[0];
          return firstReady ? firstReady.id : '';
        });
      } catch (err) {
        setSyncError((err as Error).message || 'Không đồng bộ được lịch hẹn từ máy chủ.');
      } finally {
        setLoading(false);
        setLoadingSchedule(false);
      }
    },
    [weekOffset]
  );

  const loadChat = useCallback(async (bookingId: string) => {
    if (!bookingId) return;
    try {
      const res = await apiRequest<{ messages: ChatMessage[] }>(`/api/bookings/${bookingId}/messages`);
      setMessages(res.messages || []);
    } catch {
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    setCalendarRoleTab(user?.isMentor ? 'mentor' : 'mentee');
  }, [user?.isMentor]);

  useEffect(() => {
    loadSync(weekOffset);
  }, [weekOffset, loadSync]);

  const activeBookingObj = bookings.find((x) => x.id === activeBookingId);
  const activeBookingStatus = activeBookingObj?.status;

  useEffect(() => {
    if (activeBookingId) {
      setSearchParams({ booking: activeBookingId }, { replace: true });
      if (activeBookingStatus === 'CONFIRMED' || activeBookingStatus === 'COMPLETED') {
        loadChat(activeBookingId);
      } else {
        setMessages([]);
      }
    }
  }, [activeBookingId, activeBookingStatus, loadChat, setSearchParams]);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (ev.eventType === 'BOOKING_CREATED' || ev.eventType === 'BOOKING_UPDATED') {
        const b = ev.data as Booking;
        setBookings((prev) =>
          [b, ...prev.filter((x) => x.id !== b.id)].sort((a, b2) => b2.createdAt.localeCompare(a.createdAt))
        );
        loadSync(weekOffset);
      } else if (ev.eventType === 'BOOKING_COMPLETED') {
        const payload = ev.data as { booking: Booking; roadmap: Roadmap };
        if (payload?.booking) {
          setBookings((prev) => prev.map((x) => (x.id === payload.booking.id ? payload.booking : x)));
          if (payload.booking.menteeId === user?.id && !payload.booking.reviewId) {
            setReviewBooking(payload.booking);
          }
        }
        loadSync(weekOffset);
      } else if (ev.eventType === 'MENTOR_SCHEDULE_UPDATED') {
        loadSync(weekOffset);
      } else if (ev.eventType === 'CHAT_MESSAGE') {
        const msg = ev.data as ChatMessage;
        if (msg.roomType === 'BOOKING' && msg.roomId === activeBookingId) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
      }
    });
  }, [subscribeRealtime, activeBookingId, user?.id, weekOffset, loadSync]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!bookingInfoOpen) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => panelCloseRef.current?.focus());
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBookingInfoOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
      if (skipFocusRestoreRef.current) skipFocusRestoreRef.current = false;
      else previousFocus?.focus();
    };
  }, [bookingInfoOpen]);

  const handleChangeWeek = (nextOffset: number) => {
    setWeekOffset(nextOffset);
  };

  const handleSaveBusy = async (busyKeys: string[], preferredMode: 'ONLINE' | 'CAMPUS') => {
    setSavingSchedule(true);
    try {
      const res = await apiRequest<{ schedule: WeeklySchedule }>('/api/bookings/weekly-schedule', {
        method: 'PUT',
        body: JSON.stringify({
          weekOffset,
          busyKeys,
          preferredMode,
        }),
      });
      setWeeklySchedule(res.schedule);
    } catch (err) {
      pushToast('Không lưu được lịch bận', (err as Error).message, 'error');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleSelectBookedFromCalendar = (bookingId: string) => {
    setActiveBookingId(bookingId);
    setBookingInfoOpen(true);
  };

  const handleChatNow = () => {
    skipFocusRestoreRef.current = true;
    setBookingInfoOpen(false);
    window.requestAnimationFrame(() => {
      chatPanelRef.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center',
      });
    });
  };

  const handleUpdateStatus = async (bookingId: string, status: 'CONFIRMED' | 'REJECTED' | 'COMPLETED') => {
    setUpdatingBookingId(bookingId);
    try {
      const res = await apiRequest<{ booking: Booking; roadmap?: Roadmap }>(`/api/bookings/${bookingId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? res.booking : b)));

      if (status === 'CONFIRMED') {
        setActiveBookingId(bookingId);
        await loadChat(bookingId);
        loadSync(weekOffset);
        pushToast('✅ Đã xác nhận lịch 1–1', 'Phòng trao đổi realtime và lịch tuần hai bên đã được đồng bộ.');
      } else if (status === 'REJECTED') {
        pushToast('Đã từ chối lịch hẹn', 'Khung giờ đã tự động mở trống trở lại cho Học viên.');
        loadSync(weekOffset);
      } else if (status === 'COMPLETED') {
        await loadChat(bookingId);
        loadSync(weekOffset);
        pushToast(
          '🎉 Hoàn thành buổi cố vấn & Tạo Auto-Roadmap thành công',
          `AI đã trích xuất ${res.roadmap?.items?.length || 4} hạng mục có hạn hoàn thành, cập nhật Cây tri thức và hẹn nhắc qua SynapseQueue.`,
          'blossom'
        );
      }
    } catch (err) {
      pushToast('Cập nhật trạng thái thất bại', (err as Error).message, 'error');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBookingId || (!chatText.trim() && !chatFile)) return;
    setSendingMsg(true);
    try {
      const fd = new FormData();
      fd.append('content', chatText.trim());
      if (chatFile) fd.append('attachment', chatFile);
      const res = await apiRequest<{ message: ChatMessage }>(`/api/bookings/${activeBookingId}/messages`, {
        method: 'POST',
        formData: fd,
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setChatText('');
      setChatFile(null);
    } catch (err) {
      pushToast('Không gửi được tin nhắn', (err as Error).message, 'error');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBooking) return;
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{ review: { id: string } }>(`/api/bookings/${reviewBooking.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
      setBookings((prev) =>
        prev.map((b) => (b.id === reviewBooking.id ? { ...b, reviewId: res.review.id } : b))
      );
      setReviewBooking(null);
      setComment('');
      setRating(5);
      pushToast('⭐ Cảm ơn bạn đã đánh giá Mentor!', 'Điểm uy tín của Mentor trên Cây tri thức đã được cập nhật.');
    } catch (err) {
      pushToast('Gửi đánh giá thất bại', (err as Error).message, 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const roleScopedBookings =
    user?.isMentor && calendarRoleTab === 'mentee'
      ? bookings.filter((b) => b.menteeId === user.id)
      : bookings;

  const counts = {
    ALL: roleScopedBookings.length,
    PENDING: roleScopedBookings.filter((b) => b.status === 'PENDING').length,
    CONFIRMED: roleScopedBookings.filter((b) => b.status === 'CONFIRMED').length,
    COMPLETED: roleScopedBookings.filter((b) => b.status === 'COMPLETED').length,
    REJECTED: roleScopedBookings.filter((b) => b.status === 'REJECTED').length,
  };

  const filteredBookings = roleScopedBookings.filter((b) => statusFilter === 'ALL' || b.status === statusFilter);
  const activeBooking = bookings.find((b) => b.id === activeBookingId) || null;
  const chatUnlocked = activeBooking && (activeBooking.status === 'CONFIRMED' || activeBooking.status === 'COMPLETED');

  return (
    <div className="space-y-6">
      {/* Synchronized Weekly Google Calendar for both Mentor & Mentee */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
              <Calendar className="h-4.5 w-4.5 text-primary-800" />
              {user?.isMentor && calendarRoleTab === 'mentor'
                ? 'Lịch cố vấn & Khung giờ bận trong tuần (Đồng bộ thời gian thực)'
                : 'Lịch hẹn trong tuần của bạn (Đồng bộ với Cố vấn)'}
            </h2>
            <p className="text-xs text-secondary">
              {user?.isMentor && calendarRoleTab === 'mentor'
                ? 'Đánh dấu khung giờ bận — hệ thống đồng bộ tức thì lịch trống và các lịch hẹn 1–1 tới Học viên.'
                : 'Mọi lịch hẹn bạn đã đặt và trạng thái xác nhận từ Cố vấn được hiển thị đồng bộ theo tuần.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user?.isMentor && (
              <div className="inline-flex rounded-xl border border-stroke bg-white p-0.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setCalendarRoleTab('mentor')}
                  className={`rounded-lg px-3 py-1 transition ${
                    calendarRoleTab === 'mentor' ? 'bg-primary-800 text-white shadow-sm' : 'text-secondary'
                  }`}
                >
                  Lịch Cố vấn & Tổng hợp
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarRoleTab('mentee')}
                  className={`rounded-lg px-3 py-1 transition ${
                    calendarRoleTab === 'mentee' ? 'bg-primary-800 text-white shadow-sm' : 'text-secondary'
                  }`}
                >
                  Chỉ lịch tôi đặt (Mentee)
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setCalendarCollapsed((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-stroke bg-white px-3 py-1.5 text-xs font-bold text-secondary hover:border-primary-800 hover:text-primary-800 transition"
            >
              {calendarCollapsed ? (
                <>
                  Mở lịch tuần <ChevronDown className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Thu gọn lịch <ChevronUp className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {syncError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <span>⚠️ {syncError}</span>
            <button
              type="button"
              onClick={() => loadSync(weekOffset)}
              className="rounded-xl bg-primary-800 px-3 py-1.5 font-bold text-white hover:bg-primary-600"
            >
              Đồng bộ lại ngay
            </button>
          </div>
        )}

        {!calendarCollapsed &&
          (user?.isMentor && calendarRoleTab === 'mentor' ? (
            <WeeklyCalendarGrid
              mode="mentor-busy"
              schedule={weeklySchedule}
              loading={loadingSchedule && !weeklySchedule}
              saving={savingSchedule}
              activeBookingId={activeBookingId}
              onChangeWeek={handleChangeWeek}
              onSaveBusy={handleSaveBusy}
              onSelectBookedSession={handleSelectBookedFromCalendar}
            />
          ) : (
            <WeeklyCalendarGrid
              mode="mentee-agenda"
              schedule={menteeSchedule}
              loading={loadingSchedule && !menteeSchedule}
              activeBookingId={activeBookingId}
              onChangeWeek={handleChangeWeek}
              onSelectBookedSession={handleSelectBookedFromCalendar}
            />
          ))}
      </section>

      {/* Split Panel: Date-Block Bookings List + 1-1 Realtime Chat */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT: Bookings List with Underline Tabs + Count Pills */}
        <div className="min-w-0 lg:col-span-5 space-y-4">
          <div className="flex flex-wrap gap-1 border-b border-stroke pb-2">
            {[
              { key: 'ALL', label: 'Tất cả', count: counts.ALL },
              { key: 'PENDING', label: 'Chờ duyệt', count: counts.PENDING },
              { key: 'CONFIRMED', label: 'Đã xác nhận', count: counts.CONFIRMED },
              { key: 'COMPLETED', label: 'Hoàn thành', count: counts.COMPLETED },
              { key: 'REJECTED', label: 'Từ chối', count: counts.REJECTED },
            ].map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setStatusFilter(tab.key)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-primary-800 text-white'
                      : 'text-secondary hover:bg-primary-50'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-subtle text-ink'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="rounded-3xl border border-stroke bg-white p-10 text-center text-xs text-muted">
              Đang tải lịch hẹn...
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-stroke-strong bg-white p-8 text-center">
              <p className="text-sm font-bold text-ink">Chưa có lịch hẹn nào.</p>
              <p className="mt-1 text-xs text-secondary">
                Khám phá đội ngũ Mentor và chọn một khung giờ phù hợp để bắt đầu buổi cố vấn 1–1!
              </p>
              <Link
                to="/"
                className="mt-3 inline-block rounded-xl bg-primary-800 px-4 py-2 text-xs font-bold text-white"
              >
                Tìm Mentor ngay
              </Link>
            </div>
          ) : (
            <div className="space-y-3 max-h-[650px] overflow-y-auto pr-1">
              {filteredBookings.map((b) => {
                const isMentorOfThis = b.mentorId === user?.id;
                const selected = activeBookingId === b.id;
                const badge = STATUS_BADGE[b.status];
                const dBadge = parseDateBadge(b.date);

                return (
                  <div
                    key={b.id}
                    onClick={() => setActiveBookingId(b.id)}
                    className={`cursor-pointer rounded-3xl border p-4 transition flex gap-3.5 items-start ${
                      selected
                        ? 'border-primary-800 bg-white ring-2 ring-primary-800/20 shadow-md'
                        : 'border-stroke bg-white hover:border-primary-800 shadow-card'
                    }`}
                  >
                    {/* Left Date Square Block (like /appointments) */}
                    <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-primary-50 border border-stroke py-2 text-center">
                      <span className="text-lg font-extrabold leading-none text-primary-800">{dBadge.day}</span>
                      <span className="mt-1 text-[10px] font-bold text-secondary">{dBadge.month}</span>
                    </div>

                    {/* Center & Actions */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-extrabold text-ink truncate">
                          {isMentorOfThis
                            ? `Mentee: ${b.menteeName} (${b.menteeStudentId})`
                            : `Mentor: ${b.mentorName} (${b.mentorStudentId})`}
                        </p>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-primary-800">
                          <Clock className="h-3 w-3" /> {b.startTime}–{b.endTime}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          {b.mode === 'ONLINE' ? (
                            <Video className="h-3 w-3 text-sky-600" />
                          ) : (
                            <MapPin className="h-3 w-3 text-amber-600" />
                          )}
                          {b.mode === 'ONLINE' ? 'Online' : 'Tại trường'}
                        </span>
                      </div>

                      <p className="mt-2 rounded-xl bg-canvas px-2.5 py-1.5 text-xs text-secondary line-clamp-2">
                        {b.goal}
                      </p>

                      {/* Action Buttons */}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {isMentorOfThis && b.status === 'PENDING' && (
                          <>
                            <button
                              disabled={updatingBookingId === b.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUpdateStatus(b.id, 'CONFIRMED');
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-primary-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-600 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Xác nhận
                            </button>
                            <button
                              disabled={updatingBookingId === b.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUpdateStatus(b.id, 'REJECTED');
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-50 border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Từ chối
                            </button>
                          </>
                        )}

                        {isMentorOfThis && b.status === 'CONFIRMED' && (
                          <button
                            disabled={updatingBookingId === b.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUpdateStatus(b.id, 'COMPLETED');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary-800 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-primary-600 disabled:opacity-50 transition"
                          >
                            {updatingBookingId === b.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            {updatingBookingId === b.id
                              ? 'AI đang tạo Auto-Roadmap...'
                              : 'Hoàn thành & Tạo Auto-Roadmap'}
                          </button>
                        )}

                        {b.status === 'COMPLETED' && b.roadmapId && (
                          <Link
                            to="/roadmaps"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 rounded-xl bg-primary-50 border border-stroke-strong px-3 py-1.5 text-xs font-bold text-primary-800 hover:bg-primary-100"
                          >
                            <ListChecks className="h-3.5 w-3.5" /> Xem Auto-Roadmap
                          </Link>
                        )}

                        {!isMentorOfThis && b.status === 'COMPLETED' && !b.reviewId && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setReviewBooking(b);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-bold text-amber-700 hover:bg-amber-100"
                          >
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" /> Đánh giá 1–5★
                          </button>
                        )}

                        {b.reviewId && (
                          <span className="text-[11px] font-semibold text-emerald-700">✓ Đã đánh giá</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: 1-1 Realtime Chat Room */}
        <div ref={chatPanelRef} tabIndex={-1} className="min-w-0 scroll-mt-24 lg:col-span-7">
          <div
            className="flex min-h-[580px] w-full flex-col overflow-hidden rounded-3xl border border-stroke bg-white shadow-card"
          >
            {!activeBooking ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                <MessageCircle className="h-12 w-12 text-stroke-strong mb-3" />
                <p className="text-sm font-bold text-ink">Chọn một lịch hẹn để mở Phòng Chat 1–1</p>
                <p className="mt-1 text-xs text-secondary max-w-sm">
                  Phòng chat tự động mở khóa khi Mentor xác nhận (CONFIRMED). Mọi trao đổi sẽ được AI tổng hợp thành Auto-Roadmap khi kết thúc buổi học!
                </p>
              </div>
            ) : !chatUnlocked ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                <Clock className="h-12 w-12 text-amber-300 mb-3" />
                <h3 className="text-sm font-extrabold text-ink">
                  {activeBooking.status === 'PENDING'
                    ? 'Đang chờ Mentor xác nhận lịch hẹn'
                    : 'Lịch hẹn này đã bị từ chối'}
                </h3>
                <p className="mt-1 text-xs text-secondary max-w-sm">
                  Phòng Chat 1–1 Realtime chỉ mở khóa khi trạng thái chuyển sang <strong>CONFIRMED</strong>.
                </p>
              </div>
            ) : (
              <>
                <div className="border-b border-primary-50 bg-canvas px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-ink">
                      Phòng Chat 1–1 · {activeBooking.mentorName} ↔ {activeBooking.menteeName}
                    </h3>
                    <p className="text-xs text-secondary mt-0.5 line-clamp-1">Mục tiêu: {activeBooking.goal}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeBooking.mentorId === user?.id && activeBooking.status === 'CONFIRMED' && (
                      <button
                        disabled={updatingBookingId === activeBooking.id}
                        onClick={() => handleUpdateStatus(activeBooking.id, 'COMPLETED')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-600 disabled:opacity-50 transition"
                      >
                        {updatingBookingId === activeBooking.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        Hoàn thành buổi học
                      </button>
                    )}
                    {activeBooking.status === 'COMPLETED' && (
                      <Link
                        to="/roadmaps"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-600"
                      >
                        <ListChecks className="h-3.5 w-3.5" /> Auto-Roadmap →
                      </Link>
                    )}
                  </div>
                </div>

                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-canvas/60 max-h-[420px]">
                  {messages.length === 0 && (
                    <p className="text-center text-xs text-muted py-8">
                      Hãy gửi lời chào và tài liệu/ảnh chụp màn hình để bắt đầu buổi cố vấn 1–1!
                    </p>
                  )}
                  {messages.map((m) => {
                    if (m.senderRole === 'SYSTEM') {
                      return (
                        <div key={m.id} className="text-center">
                          <span className="inline-block rounded-2xl bg-primary-50 border border-stroke px-4 py-2 text-[11px] font-medium text-primary-800 max-w-lg">
                            {m.content}
                          </span>
                        </div>
                      );
                    }
                    const mine = m.senderId === user?.id;
                    return (
                      <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                        <span className="mb-1 text-[10px] font-semibold text-muted">
                          {m.senderName} · {m.senderRole === 'MENTOR' ? 'Mentor' : 'Mentee'}
                        </span>
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                            mine
                              ? 'bg-primary-800 text-white rounded-br-sm'
                              : 'bg-white border border-stroke text-ink rounded-bl-sm'
                          }`}
                        >
                          {m.content}
                          {m.attachment && (
                            <div className="mt-2">
                              {m.attachment.contentType.startsWith('image/') ? (
                                <a href={m.attachment.url} target="_blank" rel="noreferrer">
                                  <img
                                    src={m.attachment.url}
                                    alt={m.attachment.fileName}
                                    className="max-h-52 rounded-xl border border-white/20 object-contain"
                                  />
                                </a>
                              ) : (
                                <a
                                  href={m.attachment.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-black/10 px-2.5 py-1 text-[11px] font-semibold underline"
                                >
                                  <Paperclip className="h-3 w-3" /> {m.attachment.fileName} (SynapseOCS)
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>

                {/* Chat Composer */}
                <form onSubmit={handleSendMessage} className="border-t border-stroke bg-white p-3.5 space-y-2">
                  {chatFile && (
                    <div className="flex items-center justify-between rounded-xl bg-primary-50 px-3 py-1.5 text-xs text-primary-800">
                      <span className="truncate font-medium">📎 {chatFile.name} (lưu SynapseOCS)</span>
                      <button type="button" onClick={() => setChatFile(null)}>
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <label
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stroke bg-canvas text-secondary hover:border-primary-800 hover:text-primary-800 transition"
                      title="Đính kèm 1 ảnh hoặc tệp (SynapseOCS)"
                    >
                      <Paperclip className="h-4 w-4" />
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) => setChatFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Nhập tin nhắn trao đổi 1–1 (có thể đính kèm 1 ảnh/tệp)..."
                      className="flex-1 rounded-xl border border-stroke bg-canvas px-3.5 py-2.5 text-xs outline-none focus:border-primary-800 focus:bg-white transition"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || (!chatText.trim() && !chatFile)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-600 disabled:opacity-50 transition"
                    >
                      {sendingMsg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      Gửi
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>

      {bookingInfoOpen && activeBooking && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-900/55 p-4 backdrop-blur-sm sm:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget) setBookingInfoOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-info-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-3xl border border-stroke bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-stroke px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 id="booking-info-title" className="text-lg font-extrabold text-ink">Chi tiết lịch hẹn</h2>
                <p className="mt-1 text-sm text-secondary">
                  {activeBooking.mentorId === user?.id
                    ? `Mentee: ${activeBooking.menteeName}`
                    : `Mentor: ${activeBooking.mentorName}`}
                </p>
              </div>
              <button
                ref={panelCloseRef}
                type="button"
                onClick={() => setBookingInfoOpen(false)}
                aria-label="Đóng chi tiết lịch hẹn"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stroke bg-white text-secondary transition hover:bg-primary-50 hover:text-primary-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-stroke bg-canvas p-3.5">
                  <p className="text-[11px] font-semibold text-muted">Ngày & giờ</p>
                  <p className="mt-1 text-sm font-bold text-ink">{activeBooking.date}</p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-800">
                    <Clock className="h-3.5 w-3.5" /> {activeBooking.startTime}–{activeBooking.endTime}
                  </p>
                </div>
                <div className="rounded-2xl border border-stroke bg-canvas p-3.5">
                  <p className="text-[11px] font-semibold text-muted">Trạng thái</p>
                  <span className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-xs font-bold ${STATUS_BADGE[activeBooking.status].cls}`}>
                    {STATUS_BADGE[activeBooking.status].label}
                  </span>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-secondary">
                    {activeBooking.mode === 'ONLINE' ? <Video className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
                    {activeBooking.mode === 'ONLINE' ? 'Online' : 'Tại trường'}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-stroke bg-white p-4">
                <p className="text-[11px] font-semibold text-muted">Mục tiêu buổi cố vấn</p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink">{activeBooking.goal}</p>
              </div>

              {activeBooking.status === 'PENDING' && (
                <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                  Lịch hẹn đang chờ Mentor xác nhận. Phòng Chat sẽ mở khi lịch được xác nhận.
                </p>
              )}
              {activeBooking.status === 'REJECTED' && (
                <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800">
                  Lịch hẹn này đã bị từ chối. Bạn vẫn có thể xem trạng thái ở khu vực Chat bên dưới.
                </p>
              )}

              <button
                type="button"
                onClick={handleChatNow}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-primary-600"
              >
                <MessageCircle className="h-4 w-4" /> Chat ngay
              </button>
            </div>
          </section>
        </div>
      )}

      {/* 1-5 Star Review Modal */}
      {reviewBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-3xl border border-stroke bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-ink">Đánh giá buổi cố vấn 1–1</h3>
                <p className="mt-0.5 text-xs text-secondary">
                  Mentor {reviewBooking.mentorName} · {reviewBooking.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewBooking(null)}
                className="text-muted hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 transition hover:scale-110"
                >
                  <Star
                    className={`h-8 w-8 ${
                      star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">Nhận xét gửi tới Mentor</label>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Chia sẻ điều bạn tâm đắc nhất sau buổi học..."
                className="w-full rounded-2xl border border-stroke bg-canvas px-3.5 py-2.5 text-xs outline-none focus:border-primary-800 focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={submittingReview}
              className="w-full rounded-2xl bg-primary-800 py-3 text-xs font-bold text-white hover:bg-primary-600 disabled:opacity-50 transition"
            >
              {submittingReview ? 'Đang lưu đánh giá...' : `Gửi đánh giá ${rating} sao`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
