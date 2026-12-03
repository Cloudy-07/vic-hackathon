import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  GraduationCap,
  LayoutGrid,
  Loader2,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { WeeklyCalendarGrid } from '../components/WeeklyCalendarGrid';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { getMentorCover, getUserAvatar } from '../lib/media';
import { Booking, CalendarCellSlot, MAJORS, PublicUser, Review, TwinMessage, WeeklySchedule } from '../types';

const SHORT_DAY: Record<number, string> = {
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
  7: 'CN',
};

export const MentorDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, subscribeRealtime, pushToast } = useAuth();

  const [mentor, setMentor] = useState<PublicUser | null>(null);
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklySchedule | null>(null);
  const [myBookingsWithMentor, setMyBookingsWithMentor] = useState<Booking[]>([]);
  const [weekOffset, setWeekOffset] = useState(0);
  const [loadingWeek, setLoadingWeek] = useState(false);
  const [weekModalOpen, setWeekModalOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string>('');
  const [bookingMode, setBookingMode] = useState<'ONLINE' | 'CAMPUS'>('ONLINE');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [aiTwinMeta, setAiTwinMeta] = useState<{ chunksCount: number; sources: string[] }>({
    chunksCount: 0,
    sources: [],
  });
  const [loading, setLoading] = useState(true);

  // AI Twin chat state
  const [messages, setMessages] = useState<TwinMessage[]>([]);
  const [input, setInput] = useState('');
  const [sendingTwin, setSendingTwin] = useState(false);
  const [showEscalation, setShowEscalation] = useState(false);
  const [escalationReason, setEscalationReason] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const bookingSectionRef = useRef<HTMLDivElement>(null);
  const autoAskedRef = useRef(false);

  // Booking form state
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [goal, setGoal] = useState('');
  const [bookingLoading, setBookingLoading] = useState(false);

  const applyScheduleSelection = (sched: WeeklySchedule) => {
    setWeeklySchedule(sched);
    setBookingMode(sched.preferredMode || 'ONLINE');
    const freeCells = sched.cells.filter((c) => c.state === 'AVAILABLE');
    if (freeCells.length > 0) {
      setSelectedDay((prev) =>
        prev && freeCells.some((c) => c.date === prev) ? prev : freeCells[0].date
      );
      setSelectedSlotId((prev) =>
        prev && freeCells.some((c) => c.id === prev) ? prev : freeCells[0].id
      );
    } else {
      setSelectedDay(sched.days[0]?.date || '');
      setSelectedSlotId('');
    }
  };

  const loadMentorSchedule = async (offset: number) => {
    if (!id) return;
    setLoadingWeek(true);
    try {
      const res = await apiRequest<{ schedule: WeeklySchedule; myBookingsWithMentor?: Booking[] }>(
        `/api/mentors/${id}/schedule?weekOffset=${offset}`
      );
      setWeekOffset(offset);
      if (Array.isArray(res.myBookingsWithMentor)) {
        setMyBookingsWithMentor(res.myBookingsWithMentor);
      }
      applyScheduleSelection(res.schedule);
    } catch {
      // ignore
    } finally {
      setLoadingWeek(false);
    }
  };

  const loadDetail = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [detail, hist] = await Promise.all([
        apiRequest<{
          mentor: PublicUser;
          weeklySchedule: WeeklySchedule;
          myBookingsWithMentor?: Booking[];
          reviews: Review[];
          aiTwinMeta: { chunksCount: number; sources: string[] };
        }>(`/api/mentors/${id}`),
        apiRequest<{ messages: TwinMessage[] }>(`/api/mentors/${id}/twin/history`).catch(() => ({ messages: [] })),
      ]);
      setMentor(detail.mentor);
      setMyBookingsWithMentor(detail.myBookingsWithMentor || []);
      setReviews(detail.reviews || []);
      setAiTwinMeta(detail.aiTwinMeta || { chunksCount: 0, sources: [] });
      setMessages(hist.messages || []);

      const initialSched = detail.weeklySchedule;
      if (initialSched && initialSched.cells.some((c) => c.state === 'AVAILABLE')) {
        setWeekOffset(0);
        applyScheduleSelection(initialSched);
      } else {
        // If current week has no remaining slots (e.g. Sunday night), jump to next week automatically
        await loadMentorSchedule(1);
      }
    } catch (err) {
      pushToast('Không tải được hồ sơ Mentor', (err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    autoAskedRef.current = false;
    loadDetail();
  }, [id]);

  // Live update Mentee's available slots when Mentor updates Google Calendar busy blocks or any booking changes
  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (!id) return;
      if (
        ev.eventType === 'MENTOR_SCHEDULE_UPDATED' &&
        (ev.data as { mentorId?: string })?.mentorId === id
      ) {
        loadMentorSchedule(weekOffset);
      } else if (ev.eventType === 'BOOKING_CREATED' || ev.eventType === 'BOOKING_UPDATED') {
        const b = ev.data as { mentorId?: string };
        if (b?.mentorId === id) {
          loadMentorSchedule(weekOffset);
        }
      } else if (ev.eventType === 'BOOKING_COMPLETED') {
        const payload = ev.data as { booking?: { mentorId?: string } };
        if (payload?.booking?.mentorId === id) {
          loadMentorSchedule(weekOffset);
        }
      }
    });
  }, [subscribeRealtime, id, weekOffset]);

  useEffect(() => {
    const ask = searchParams.get('ask');
    if (ask && mentor && !autoAskedRef.current) {
      autoAskedRef.current = true;
      setSearchParams({}, { replace: true });
      sendToTwin(ask);
    }
  }, [mentor, searchParams, setSearchParams]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sendingTwin]);

  const ratingBreakdown = useMemo(() => {
    const total = reviews.length;
    return [5, 4, 3, 2, 1].map((star) => {
      const count = reviews.filter((r) => r.rating === star).length;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return { star, count, pct };
    });
  }, [reviews]);

  const sendToTwin = async (overrideMsg?: string) => {
    const text = (overrideMsg ?? input).trim();
    if (!text || !id || sendingTwin) return;
    setInput('');
    setSendingTwin(true);

    const optimistic: TwinMessage = {
      id: `tmp-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    try {
      const res = await apiRequest<{
        userMessage: TwinMessage;
        assistantMessage: TwinMessage;
        needsHumanMentor: boolean;
        escalationReason?: string;
      }>(`/api/mentors/${id}/twin/chat`, {
        method: 'POST',
        body: JSON.stringify({ message: text }),
      });

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimistic.id),
        res.userMessage,
        res.assistantMessage,
      ]);

      if (res.needsHumanMentor) {
        setShowEscalation(true);
        setEscalationReason(
          res.escalationReason || 'Vấn đề này cần Mentor xem trực tiếp — hãy đặt lịch 1–1 để được kèm chi tiết!'
        );
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      pushToast('AI Twin tạm bận', (err as Error).message, 'error');
    } finally {
      setSendingTwin(false);
    }
  };

  const handleBookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlotId || goal.trim().length < 5) {
      pushToast('Thiếu thông tin đặt lịch', 'Hãy chọn khung giờ và nhập mục tiêu buổi học.', 'error');
      return;
    }
    setBookingLoading(true);
    try {
      const res = await apiRequest<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          slotId: selectedSlotId,
          mode: bookingMode,
          goal: goal.trim(),
        }),
      });
      pushToast('Đã gửi yêu cầu đặt lịch 1–1!', 'Lịch hẹn đã đồng bộ hai phía giữa bạn và Cố vấn.');
      setGoal('');
      navigate(res.booking?.id ? `/sessions?booking=${res.booking.id}` : '/sessions');
    } catch (err) {
      pushToast('Đặt lịch chưa thành công', (err as Error).message, 'error');
    } finally {
      setBookingLoading(false);
    }
  };

  const scrollToBooking = () => {
    bookingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (loading) {
    return (
      <div className="flex h-72 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary-800" />
      </div>
    );
  }

  if (!mentor) {
    return (
      <div className="rounded-3xl border border-stroke bg-white p-10 text-center">
        <p className="text-sm font-bold text-ink">Không tìm thấy Mentor này.</p>
        <Link to="/" className="mt-3 inline-block text-xs font-bold text-primary-800 hover:underline">
          ← Quay lại danh sách Mentor
        </Link>
      </div>
    );
  }

  const starterPrompts = [
    `Gợi ý lộ trình học ${mentor.skills[0] || 'chuyên ngành'} hiệu quả cho sinh viên?`,
    `Các lỗi thường gặp khi làm ${mentor.skills[1] || mentor.skills[0] || mentor.majorCode}?`,
    `Cần chuẩn bị gì trước buổi review CV & dự án 1–1?`,
  ];

  const coverUrl = getMentorCover(mentor);
  const avatarUrl = getUserAvatar(mentor);

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted">
        <Link to="/" className="inline-flex items-center gap-1 font-semibold hover:text-primary-800 transition">
          <ArrowLeft className="h-3.5 w-3.5" /> Tìm Mentor
        </Link>
        <span>›</span>
        <span className="font-semibold text-ink">{mentor.fullName}</span>
      </div>

      {/* Mentor Hero Card with Real Cover Photo & Portrait Avatar */}
      <div className="elevate-3d overflow-hidden rounded-3xl border border-stroke bg-white">
        {/* Top Cover Photo Banner */}
        <div className="relative h-40 sm:h-48 px-6 pt-4 flex items-start justify-between overflow-hidden">
          <img
            src={coverUrl}
            alt={`Ảnh bìa hồ sơ ${mentor.fullName}`}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="banner-scrim pointer-events-none absolute inset-0" />

          <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-[11px] font-bold text-success-ink shadow-sm">
            <CheckCircle2 className="h-3.5 w-3.5" /> Đã xác thực
          </span>
          {mentor.isOnline && (
            <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-primary-700/75 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md border border-white/20">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              SOS Online
            </span>
          )}
        </div>

        {/* Profile Summary below banner */}
        <div className="px-6 pb-6">
          <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between -mt-14">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4">
              {/* Overlapping XL Portrait Photo with white + pink double ring */}
              <div className="h-28 w-28 sm:h-32 sm:w-32 shrink-0 overflow-hidden rounded-3xl border-4 border-white bg-white shadow-xl ring-2 ring-accent-400/75">
                <img
                  src={avatarUrl}
                  alt={mentor.fullName}
                  className="h-full w-full object-cover object-[50%_16%]"
                />
              </div>

              <div className="pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-extrabold text-ink">{mentor.fullName}</h1>
                  <span className="rounded-full bg-primary-50 border border-stroke-strong px-2.5 py-0.5 text-[11px] font-bold text-primary-800">
                    {MAJORS[mentor.majorCode]?.shortName || mentor.majorCode}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-primary-800">{mentor.headline}</p>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-secondary">
                  <span className="inline-flex items-center gap-1 font-mono font-semibold">
                    <GraduationCap className="h-3.5 w-3.5 text-primary-800" />
                    {mentor.studentId} · {mentor.cohort}
                  </span>
                  <span>{mentor.majorName}</span>
                  <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {(mentor.ratingAvg || 5).toFixed(2)} ({mentor.ratingCount || 1} đánh giá)
                  </span>
                </div>
              </div>
            </div>

            {/* Right Action CTAs */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={scrollToBooking}
                className="inline-flex items-center gap-2 rounded-2xl bg-primary-800 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary-600 transition"
              >
                <Calendar className="h-4 w-4 text-accent-200" />
                Đặt lịch 1–1
              </button>
              <Link
                to="/sos"
                className="inline-flex items-center gap-1.5 rounded-2xl border border-accent-200 bg-accent-50 px-4 py-2.5 text-xs font-bold text-accent-700 hover:bg-accent-100 transition"
              >
                <Zap className="h-4 w-4" /> SOS 20p
              </Link>
            </div>
          </div>

          {/* Bio + Skills + OCS files */}
          <div className="mt-5 grid gap-4 md:grid-cols-12 border-t border-primary-50 pt-4">
            <div className="min-w-0 md:col-span-8 space-y-3">
              <p className="text-xs sm:text-sm text-secondary leading-relaxed">{mentor.bio}</p>
              <div className="flex flex-wrap gap-1.5">
                {mentor.skills.map((s) => (
                  <span
                    key={s}
                    className="rounded-lg bg-primary-50 border border-stroke px-2.5 py-1 text-xs font-semibold text-primary-800"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
            {mentor.cvFiles?.length > 0 && (
              <div className="min-w-0 md:col-span-4 flex flex-col items-start md:items-end justify-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                  Tài liệu chuyên môn
                </span>
                {mentor.cvFiles.map((f) => (
                  <a
                    key={f.key}
                    href={`/api/files/${encodeURIComponent(f.key)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-stroke bg-canvas px-3 py-1.5 text-[11px] font-semibold text-primary-800 hover:border-primary-800 transition"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-extrabold text-rose-700 shrink-0">
                      PDF
                    </span>
                    <span className="truncate">{f.fileName}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="min-w-0 lg:col-span-7 space-y-6">
          {/* Flagship: Mentor AI Twin 24/7 */}
          <div className="elevate-3d flex flex-col rounded-3xl border border-stroke-strong bg-white overflow-hidden">
            <div className="bg-primary-800 px-5 py-4 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={avatarUrl}
                  alt={mentor.fullName}
                  className="h-10 w-10 rounded-2xl object-cover object-top border border-white/40"
                />
                <div>
                  <h2 className="text-sm font-extrabold flex items-center gap-2">
                    AI Twin — {mentor.fullName}
                    <span className="rounded-full bg-accent-400 px-2 py-0.5 text-[10px] font-bold text-primary-800">24/7</span>
                  </h2>
                  <p className="text-[11px] text-primary-100">
                    Trả lời trực tiếp từ {aiTwinMeta.chunksCount || 2} mục sổ tay & kinh nghiệm của Mentor
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-[360px] max-h-[480px] overflow-y-auto p-5 space-y-4 bg-canvas">
              {messages.length === 0 && (
                <div className="space-y-4 py-3">
                  <div className="rounded-2xl border border-stroke bg-white p-4 shadow-sm">
                    <p className="text-xs font-bold text-primary-800 flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-accent-700" />
                      Xin chào {user?.fullName}! Tôi là Trợ lý AI Twin của Cố vấn {mentor.fullName}
                    </p>
                    <p className="mt-1.5 text-xs text-secondary leading-relaxed">
                      Bạn có thể đặt câu hỏi 24/7 về <strong>{mentor.skills.join(', ')}</strong> dựa trên hồ sơ và sổ tay chuyên môn đã xác thực. Với yêu cầu thẩm định bài làm chuyên sâu, hệ thống sẽ đề xuất đặt lịch cố vấn 1–1 trực tiếp.
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2">
                      Câu hỏi gợi ý nhanh:
                    </p>
                    <div className="space-y-2">
                      {starterPrompts.map((p) => (
                        <button
                          key={p}
                          onClick={() => sendToTwin(p)}
                          className="block w-full rounded-xl border border-stroke bg-white px-3.5 py-2.5 text-left text-xs font-medium text-ink hover:border-accent-400 hover:bg-accent-50 transition"
                        >
                          💬 {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-primary-800 text-white rounded-br-md shadow-sm'
                        : 'bg-white text-ink border border-stroke rounded-bl-md shadow-sm'
                    }`}
                  >
                    {m.content}
                  </div>

                  {m.role === 'assistant' && m.citations && m.citations.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[88%]">
                      {m.citations.map((c, i) => (
                        <span
                          key={i}
                          title={c.excerpt}
                          className="inline-flex items-center gap-1 rounded-full bg-primary-50 border border-stroke px-2.5 py-0.5 text-[10px] font-semibold text-primary-800"
                        >
                          <BookOpen className="h-3 w-3" />
                          {c.sourceName}
                          {c.similarity ? ` · ${c.similarity}%` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {sendingTwin && (
                <div className="flex items-center gap-2 text-xs text-secondary">
                  <div className="flex items-center gap-2 rounded-2xl bg-white border border-stroke px-4 py-2.5 shadow-sm">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-700" />
                    <span>AI Twin đang truy xuất ghi chú từ SynapseBase Vector & trả lời...</span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {(showEscalation || messages.length >= 2) && (
              <div
                className={`border-t px-5 py-3 flex flex-wrap items-center justify-between gap-3 ${
                  showEscalation ? 'bg-accent-50 border-accent-200' : 'bg-primary-50 border-stroke'
                }`}
              >
                <div className="text-xs">
                  <p className={`font-bold ${showEscalation ? 'text-accent-700' : 'text-primary-800'}`}>
                    {showEscalation
                      ? '💡 AI Twin gợi ý chuyển sang gặp Mentor thật 1–1!'
                      : 'Cần Mentor xem trực tiếp bài làm hoặc sửa code chuyên sâu?'}
                  </p>
                  {escalationReason && <p className="text-[11px] text-secondary mt-0.5">{escalationReason}</p>}
                </div>
                <button
                  type="button"
                  onClick={scrollToBooking}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary-800 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-primary-600 transition shrink-0"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Đặt lịch gặp Mentor thật
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendToTwin();
              }}
              className="border-t border-stroke bg-white p-3.5 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Hỏi AI Twin của ${mentor.fullName} (24/7)...`}
                className="flex-1 rounded-xl border border-stroke bg-canvas px-4 py-2.5 text-xs outline-none focus:border-primary-800 focus:bg-white transition"
              />
              <button
                type="submit"
                disabled={sendingTwin || !input.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-600 disabled:opacity-50 transition"
              >
                <Send className="h-3.5 w-3.5" /> Gửi
              </button>
            </form>
          </div>

          {/* Experience Detail Section */}
          <div className="rounded-3xl border border-stroke bg-white p-6 shadow-card space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-50 text-primary-800">
                <GraduationCap className="h-4 w-4" />
              </span>
              <h2 className="text-base font-extrabold text-ink">Kinh nghiệm & Thành tích</h2>
            </div>
            <p className="text-xs sm:text-sm text-secondary leading-relaxed">{mentor.experience}</p>
          </div>

          {/* Reviews + 5-star Distribution Bars (matching /mentors/7) */}
          <div className="rounded-3xl border border-stroke bg-white p-6 shadow-card space-y-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-50 text-primary-800">
                <Star className="h-4 w-4" />
              </span>
              <h2 className="text-base font-extrabold text-ink">Đánh giá từ Mentee ({reviews.length})</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-12 rounded-2xl bg-canvas p-4 border border-primary-50 items-center">
              <div className="sm:col-span-4 text-center sm:border-r border-stroke pr-2">
                <p className="text-3xl font-extrabold text-primary-800">{(mentor.ratingAvg || 5).toFixed(2)}</p>
                <div className="mt-1 flex justify-center gap-0.5 text-amber-400">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-muted">{mentor.ratingCount || reviews.length} lượt đánh giá</p>
              </div>
              <div className="sm:col-span-8 space-y-1.5">
                {ratingBreakdown.map((row) => (
                  <div key={row.star} className="flex items-center gap-2 text-[11px]">
                    <span className="w-8 font-bold text-secondary">{row.star}★</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-stroke/70">
                      <div className="h-full rounded-full bg-primary-800" style={{ width: `${row.pct}%` }} />
                    </div>
                    <span className="w-6 text-right font-mono text-muted">{row.count}</span>
                  </div>
                ))}
              </div>
            </div>

            {reviews.length === 0 ? (
              <p className="text-xs text-muted">Chưa có nhận xét chi tiết nào.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-primary-50 bg-canvas p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-ink">
                        {r.menteeName}{' '}
                        <span className="font-mono text-[10px] text-muted">({r.menteeStudentId})</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-bold text-amber-500">
                        {Array.from({ length: r.rating }).map((_, i) => (
                          <Star key={i} className="h-3 w-3 fill-amber-400 text-amber-400" />
                        ))}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-secondary leading-relaxed">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT STICKY SIDEBAR */}
        <aside className="min-w-0 lg:col-span-5 lg:sticky lg:top-24 space-y-5" ref={bookingSectionRef}>
          {/* 1-1 Booking Card — Mentee sees Mentor's remaining FREE slots from Google Calendar */}
          <div className="rounded-3xl border border-stroke bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
                <Calendar className="h-4.5 w-4.5 text-primary-800" />
                Lịch còn trống của Mentor
              </h2>

              {user?.id !== mentor.id && weeklySchedule && (
                <button
                  type="button"
                  onClick={() => setWeekModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary-800/30 bg-primary-50 px-2.5 py-1 text-[11px] font-bold text-primary-800 hover:bg-primary-800 hover:text-white transition"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Xem lịch tuần
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-secondary">
              Tự động lọc trừ lịch bận & lịch đã đặt của Mentor trong tuần.
            </p>

            {/* Direct Synced Appointments between current user and this Mentor */}
            {user?.id !== mentor.id && myBookingsWithMentor.length > 0 && (
              <div className="mt-3 rounded-2xl border border-stroke-strong bg-primary-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-primary-800">
                    📅 Lịch hẹn đã đồng bộ với {mentor.fullName.split(' ').slice(-2).join(' ')} ({myBookingsWithMentor.length})
                  </span>
                  <Link to="/sessions" className="text-[10px] font-bold text-primary-800 hover:underline">
                    Quản lý →
                  </Link>
                </div>
                <div className="space-y-1.5">
                  {myBookingsWithMentor.slice(0, 3).map((b) => {
                    const statusLabel =
                      b.status === 'PENDING'
                        ? 'Chờ duyệt'
                        : b.status === 'COMPLETED'
                          ? 'Hoàn thành'
                          : 'Đã xác nhận';
                    const statusCls =
                      b.status === 'PENDING'
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : b.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : 'bg-primary-800 text-white border-primary-800';
                    return (
                      <Link
                        key={b.id}
                        to={`/sessions?booking=${b.id}`}
                        className="block rounded-xl border border-stroke bg-white px-3 py-2 hover:border-primary-800 transition"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-extrabold text-primary-800">
                            {b.date.slice(8, 10)}/{b.date.slice(5, 7)} · {b.startTime}–{b.endTime}
                          </span>
                          <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusCls}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] font-semibold text-ink line-clamp-1">{b.goal}</p>
                        <span className="text-[10px] text-muted">
                          {b.mode === 'CAMPUS' ? '📍 Tại trường' : '💻 Online'} · Nhấn để mở phòng trao đổi
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {user?.id === mentor.id ? (
              <div className="mt-4 rounded-2xl bg-primary-50 border border-stroke-strong p-4 text-xs text-primary-800 space-y-2">
                <p>
                  Đây là hồ sơ Mentor của bạn (hiện có{' '}
                  <strong>
                    {(weeklySchedule?.cells || []).filter((c) => c.state === 'AVAILABLE').length} khung giờ trống
                  </strong>{' '}
                  trong tuần).
                </p>
                <Link
                  to="/sessions"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-primary-600 transition"
                >
                  <Calendar className="h-3.5 w-3.5" /> Cập nhật lịch bận trên Google Calendar →
                </Link>
              </div>
            ) : !weeklySchedule ? (
              <div className="mt-4 flex h-32 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary-800" />
              </div>
            ) : (
              <form onSubmit={handleBookSlot} className="mt-4 space-y-4">
                {/* Week Switcher */}
                <div className="flex items-center justify-between rounded-2xl border border-stroke bg-canvas px-2.5 py-1.5">
                  <button
                    type="button"
                    disabled={weekOffset <= 0 || loadingWeek}
                    onClick={() => loadMentorSchedule(weekOffset - 1)}
                    className="rounded-lg p-1 text-ink hover:bg-white disabled:opacity-35 transition"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="text-xs font-extrabold text-ink flex items-center gap-1.5">
                    {loadingWeek && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary-800" />}
                    Tuần {weeklySchedule.weekStart.slice(8, 10)}/{weeklySchedule.weekStart.slice(5, 7)} –{' '}
                    {weeklySchedule.weekEnd.slice(8, 10)}/{weeklySchedule.weekEnd.slice(5, 7)}
                  </span>
                  <button
                    type="button"
                    disabled={weekOffset >= 6 || loadingWeek}
                    onClick={() => loadMentorSchedule(weekOffset + 1)}
                    className="rounded-lg p-1 text-ink hover:bg-white disabled:opacity-35 transition"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {/* 7-Day Selector Strip (Zero horizontal overflow) */}
                <div className="grid grid-cols-7 gap-1">
                  {weeklySchedule.days.map((d) => {
                    const dayFree = weeklySchedule.cells.filter(
                      (c) => c.date === d.date && c.state === 'AVAILABLE'
                    );
                    const isSelected = selectedDay === d.date;
                    const disabled = dayFree.length === 0;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          setSelectedDay(d.date);
                          if (dayFree[0]) setSelectedSlotId(dayFree[0].id);
                        }}
                        className={`flex flex-col items-center rounded-xl border py-2 px-0.5 text-center transition ${
                          isSelected
                            ? 'border-primary-800 bg-primary-800 text-white shadow-sm'
                            : disabled
                              ? 'border-primary-50 bg-slate-50 text-slate-300 cursor-not-allowed'
                              : 'border-stroke bg-white text-ink hover:border-primary-800'
                        }`}
                      >
                        <span className={`text-[10px] font-bold ${isSelected ? 'text-primary-100' : 'text-muted'}`}>
                          {SHORT_DAY[d.dayOfWeek]}
                        </span>
                        <span className="mt-0.5 text-xs font-extrabold">{d.date.slice(8, 10)}</span>
                        <span
                          className={`mt-1 rounded-full px-1.5 text-[9px] font-bold ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : disabled
                                ? 'text-slate-300'
                                : 'bg-primary-50 text-primary-800'
                          }`}
                        >
                          {dayFree.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Remaining Available Time Chips for Selected Day */}
                {(() => {
                  const dayFreeCells = weeklySchedule.cells.filter(
                    (c) => c.date === selectedDay && c.state === 'AVAILABLE'
                  );
                  const chosenCell = weeklySchedule.cells.find((c) => c.id === selectedSlotId);

                  if (dayFreeCells.length === 0) {
                    return (
                      <div className="rounded-2xl border border-dashed border-stroke-strong bg-canvas p-4 text-center text-xs text-secondary">
                        Ngày này Mentor đã kín lịch. Hãy chọn ngày khác trên thanh tuần hoặc sang tuần kế tiếp!
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-ink">Khung giờ còn trống:</span>
                        <span className="text-[11px] font-semibold text-primary-800">
                          {dayFreeCells.length} lựa chọn
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {dayFreeCells.map((cell) => {
                          const active = selectedSlotId === cell.id;
                          return (
                            <button
                              key={cell.id}
                              type="button"
                              onClick={() => setSelectedSlotId(cell.id)}
                              className={`rounded-xl border px-2.5 py-2 text-center font-mono text-xs font-bold transition ${
                                active
                                  ? 'border-primary-800 bg-primary-50 text-primary-800 ring-2 ring-primary-800/20'
                                  : 'border-stroke bg-white text-ink hover:border-primary-800'
                              }`}
                            >
                              {cell.startTime} – {cell.endTime}
                            </button>
                          );
                        })}
                      </div>

                      {/* Online vs Campus Mode Selector */}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs font-bold text-ink">Hình thức gặp:</span>
                        <div className="inline-flex rounded-xl border border-stroke bg-canvas p-0.5 text-xs font-bold">
                          <button
                            type="button"
                            onClick={() => setBookingMode('ONLINE')}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                              bookingMode === 'ONLINE'
                                ? 'bg-primary-800 text-white shadow-sm'
                                : 'text-secondary'
                            }`}
                          >
                            <Video className="h-3 w-3" /> Online
                          </button>
                          <button
                            type="button"
                            onClick={() => setBookingMode('CAMPUS')}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                              bookingMode === 'CAMPUS'
                                ? 'bg-primary-800 text-white shadow-sm'
                                : 'text-secondary'
                            }`}
                          >
                            <MapPin className="h-3 w-3" /> Tại trường
                          </button>
                        </div>
                      </div>

                      {chosenCell && (
                        <div className="rounded-xl bg-primary-50/80 border border-stroke px-3 py-2 text-xs text-primary-800 font-semibold flex items-center justify-between">
                          <span>
                            Đã chọn: {SHORT_DAY[chosenCell.dayOfWeek]} {chosenCell.date.slice(8, 10)}/
                            {chosenCell.date.slice(5, 7)} · {chosenCell.startTime}–{chosenCell.endTime}
                          </span>
                          <span className="text-[10px] uppercase font-bold">
                            {bookingMode === 'ONLINE' ? 'Online' : 'Tại trường'}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    Mục tiêu buổi tư vấn *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="VD: Nhờ anh/chị review cấu trúc đồ án và định hướng CV thực tập..."
                    className="w-full rounded-2xl border border-stroke bg-canvas px-3.5 py-2.5 text-xs outline-none focus:border-primary-800 focus:bg-white transition"
                  />
                </div>

                <button
                  type="submit"
                  disabled={bookingLoading || !selectedSlotId}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-800 px-4 py-3 text-xs font-bold text-white shadow-md hover:bg-primary-600 disabled:opacity-50 transition"
                >
                  {bookingLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {bookingLoading ? 'Đang đặt lịch...' : 'Xác nhận đặt khung giờ này'}
                </button>
              </form>
            )}
          </div>

          {/* Quick Facts Card */}
          <div className="rounded-3xl border border-stroke bg-white p-5 shadow-card space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">Thông tin nhanh</h3>
            <div className="divide-y divide-primary-50 text-xs">
              {[
                { label: 'Chuyên ngành', value: mentor.majorName },
                { label: 'Mã sinh viên', value: `${mentor.studentId} (${mentor.cohort})` },
                { label: 'Buổi cố vấn hoàn thành', value: `${mentor.sessionsCompleted} buổi` },
                { label: 'Phiên SOS hoàn tất', value: `${mentor.sosResolved} phiên` },
                { label: 'Điểm đánh giá', value: `${(mentor.ratingAvg || 5).toFixed(2)} / 5.0` },
                { label: 'Tri thức AI Twin', value: `${aiTwinMeta.chunksCount} khối Vector` },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between py-2">
                  <span className="text-secondary">{row.label}</span>
                  <span className="font-bold text-ink">{row.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Privacy Callout matching reference */}
          <div className="rounded-3xl border border-stroke-strong bg-primary-50 p-4 flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-primary-800 mt-0.5" />
            <div className="text-xs text-ink">
              <p className="font-bold text-primary-800">Không gian riêng tư 1–1</p>
              <p className="mt-0.5 text-secondary leading-relaxed">
                Phòng Chat 1–1 chỉ mở khóa giữa bạn và Mentor sau khi lịch hẹn được xác nhận. Sau buổi học, AI tự trích xuất lộ trình riêng cho bạn.
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Full-Week Google Calendar Availability Modal for Mentee */}
      {weekModalOpen && weeklySchedule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setWeekModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl border border-stroke bg-canvas p-4 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-ink">
                  Lịch trống trong tuần — Mentor {mentor.fullName}
                </h3>
                <p className="text-xs text-secondary">
                  Chọn bất kỳ ô <strong className="text-primary-800">Trống</strong> màu xanh nào để điền vào khung đặt lịch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWeekModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-stroke bg-white text-secondary hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <WeeklyCalendarGrid
              mode="mentee-select"
              schedule={weeklySchedule}
              loading={loadingWeek}
              onChangeWeek={(next) => loadMentorSchedule(next)}
              selectedSlotId={selectedSlotId}
              onSelectFreeSlot={(cell: CalendarCellSlot) => {
                setSelectedDay(cell.date);
                setSelectedSlotId(cell.id);
                setWeekModalOpen(false);
              }}
              onSelectBookedSession={(bookingId: string) => {
                setWeekModalOpen(false);
                navigate(`/sessions?booking=${bookingId}`);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
