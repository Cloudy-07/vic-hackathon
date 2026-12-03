import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Bot,
  Calendar,
  Clock,
  Filter,
  GraduationCap,
  Lightbulb,
  Loader2,
  MapPin,
  MessageSquareText,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Video,
  Zap,
} from 'lucide-react';
import { MentorCard } from '../components/MentorCard';
import { TiltCard } from '../components/TiltCard';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { COVERS, getUserAvatar } from '../lib/media';
import { Booking, MAJORS, MajorCode, MentorMatchRecommendation, PublicUser } from '../types';

const SAMPLE_PROMPTS = [
  { label: 'React & CV thực tập', query: 'Tôi là sinh viên K24 CNPM cần hướng dẫn chuyên sâu về React Hooks và chuẩn bị hồ sơ thực tập Frontend' },
  { label: 'UI/UX & Figma', query: 'Tôi cần cố vấn góp ý thiết kế giao diện UI/UX trên Figma và chuẩn hóa Design System' },
  { label: 'C++ / DSA & Unity', query: 'Tôi cần hỗ trợ ôn tập Cấu trúc dữ liệu & Giải thuật C++ và tối ưu hiệu năng dự án Unity C#' },
  { label: 'Pitch Deck & IELTS', query: 'Tôi cần cố vấn hướng dẫn cấu trúc bài thuyết trình Pitch Deck và lộ trình luyện thi IELTS 7.5' },
];

type SortMode = 'rating' | 'sessions' | 'sos' | 'name';

export const ExplorePage: React.FC = () => {
  const navigate = useNavigate();
  const { user, subscribeRealtime } = useAuth();
  const [mentors, setMentors] = useState<PublicUser[]>([]);
  const [upcomingBookings, setUpcomingBookings] = useState<Booking[]>([]);
  const [loadingMentors, setLoadingMentors] = useState(true);
  const [selectedMajor, setSelectedMajor] = useState<string>('');
  const [selectedSkill, setSelectedSkill] = useState<string>('');
  const [minRating, setMinRating] = useState<number>(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('rating');

  // AI Matching states
  const [aiQuery, setAiQuery] = useState('');
  const [matching, setMatching] = useState(false);
  const [matchResults, setMatchResults] = useState<MentorMatchRecommendation[]>([]);
  const [matchEngines, setMatchEngines] = useState<string[]>([]);
  const [matchCached, setMatchCached] = useState(false);
  const [matchError, setMatchError] = useState('');

  const loadMentors = async (major = selectedMajor, q = searchTerm) => {
    setLoadingMentors(true);
    try {
      const qs = new URLSearchParams();
      if (major) qs.set('major', major);
      if (q) qs.set('q', q);
      const res = await apiRequest<{ mentors: PublicUser[] }>(`/api/mentors?${qs.toString()}`);
      setMentors(res.mentors || []);
    } catch {
      setMentors([]);
    } finally {
      setLoadingMentors(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMentors(selectedMajor, searchTerm);
    }, 250);
    return () => clearTimeout(timer);
  }, [selectedMajor, searchTerm]);

  useEffect(() => {
    if (!user || user.role === 'ADMIN') return;
    let active = true;
    const loadMyBookings = () => {
      apiRequest<{ bookings: Booking[] }>('/api/bookings')
        .then((res) => {
          if (!active) return;
          const activeList = (res.bookings || [])
            .filter((b) => b.status === 'CONFIRMED' || b.status === 'PENDING')
            .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
          setUpcomingBookings(activeList);
        })
        .catch(() => {});
    };
    loadMyBookings();
    const unsub = subscribeRealtime((ev) => {
      if (
        ev.eventType === 'BOOKING_CREATED' ||
        ev.eventType === 'BOOKING_UPDATED' ||
        ev.eventType === 'BOOKING_COMPLETED'
      ) {
        loadMyBookings();
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [user, subscribeRealtime]);

  const availableSkills = useMemo(() => {
    const set = new Set<string>();
    for (const m of mentors) {
      for (const s of m.skills || []) set.add(s);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [mentors]);

  const filteredAndSorted = useMemo(() => {
    let list = [...mentors];
    if (onlineOnly) list = list.filter((m) => m.isOnline);
    if (selectedSkill) {
      const target = selectedSkill.toLowerCase();
      list = list.filter((m) => (m.skills || []).some((s) => s.toLowerCase() === target));
    }
    if (minRating > 0) {
      list = list.filter((m) => (m.ratingAvg || 5) >= minRating);
    }
    list.sort((a, b) => {
      if (sortBy === 'rating') return (b.ratingAvg || 5) - (a.ratingAvg || 5) || (b.sessionsCompleted || 0) - (a.sessionsCompleted || 0);
      if (sortBy === 'sessions') return (b.sessionsCompleted || 0) - (a.sessionsCompleted || 0);
      if (sortBy === 'sos') return (b.sosResolved || 0) - (a.sosResolved || 0);
      return a.fullName.localeCompare(b.fullName, 'vi');
    });
    return list;
  }, [mentors, onlineOnly, selectedSkill, minRating, sortBy]);

  const handleAiMatch = async (e?: React.FormEvent, overrideQuery?: string) => {
    e?.preventDefault();
    const q = (overrideQuery ?? aiQuery).trim();
    if (q.length < 4) {
      setMatchError('Hãy mô tả nhu cầu của bạn rõ hơn một chút (ít nhất 4 ký tự).');
      return;
    }
    setAiQuery(q);
    setMatchError('');
    setMatching(true);
    try {
      const res = await apiRequest<{
        recommendations: MentorMatchRecommendation[];
        engineUsed: string[];
        cached: boolean;
      }>('/api/mentors/match', {
        method: 'POST',
        body: JSON.stringify({ query: q, major: selectedMajor || undefined }),
      });
      setMatchResults(res.recommendations || []);
      setMatchEngines(res.engineUsed || []);
      setMatchCached(Boolean(res.cached));
    } catch (err) {
      setMatchError((err as Error).message);
    } finally {
      setMatching(false);
    }
  };

  const resetFilters = () => {
    setSelectedMajor('');
    setSelectedSkill('');
    setMinRating(0);
    setSearchTerm('');
    setOnlineOnly(false);
    setSortBy('rating');
  };

  return (
    <div className="space-y-8">
      {/* Hero: Natural Language AI Matching with Cover Photo */}
      <section className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-xl">
        <img
          src={COVERS.heroCampus}
          alt="Tìm Mentor phù hợp cùng AI"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[75%_24%]"
        />
        <div className="hero-photo-scrim pointer-events-none absolute inset-0" />

        <div className="relative z-10 max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-[#FF69B4]" />
            <span>Gợi ý Mentor thông minh bằng AI</span>
          </div>
          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">
            Mô tả nhu cầu — tìm ngay Top 3 Mentor phù hợp
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-pine-100/95 max-w-xl">
            Nhập môn học, lỗi đang gặp hoặc mục tiêu thực tập để AI gợi ý Mentor kèm câu hỏi mở đầu.
          </p>

          <form onSubmit={handleAiMatch} className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                placeholder="VD: Ôn CTDL&GT C++, sửa lỗi React hooks, review CV thực tập..."
                className="w-full rounded-2xl border-0 bg-white py-3.5 pl-11 pr-4 text-sm text-slate-900 shadow-lg outline-none ring-2 ring-transparent focus:ring-blossom-300 transition"
              />
            </div>
            <button
              type="submit"
              disabled={matching}
              className="btn-blossom-glow inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FF69B4] px-6 py-3.5 text-sm font-extrabold text-white hover:bg-[#f04599] disabled:opacity-60 transition shrink-0"
            >
              {matching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {matching ? 'Đang phân tích...' : 'Tìm Top 3 Mentor'}
            </button>
          </form>

          {/* Concise Topic Chips */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-pine-200">Gợi ý nhanh:</span>
            {SAMPLE_PROMPTS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => handleAiMatch(undefined, p.query)}
                className="rounded-full bg-white/12 px-3 py-1 text-xs font-semibold text-white hover:bg-white/22 border border-white/20 backdrop-blur-sm transition"
              >
                {p.label}
              </button>
            ))}
          </div>

          {matchError && (
            <p className="mt-3 rounded-xl bg-rose-500/20 border border-rose-300/30 px-3.5 py-2 text-xs text-rose-100">
              {matchError}
            </p>
          )}
        </div>

        {/* Quick SOS Shortcut */}
        <Link
          to="/sos"
          className="mt-4 lg:mt-0 lg:absolute lg:right-6 lg:top-6 relative z-10 inline-flex items-center gap-1.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 px-4 py-2 text-xs font-bold text-white backdrop-blur-md transition"
        >
          <Zap className="h-4 w-4 text-[#FF69B4]" />
          <span>SOS 20 phút</span>
        </Link>
      </section>

      {/* Direct Synced Appointments Overview Bar (Mentor <-> Mentee realtime sync) */}
      {upcomingBookings.length > 0 && (
        <section className="rounded-3xl border border-[#a8cac0] bg-white p-4 sm:p-5 shadow-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#08211b] flex items-center gap-2">
                <Calendar className="h-4.5 w-4.5 text-[#0A5C36]" />
                Lịch hẹn 1–1 đã đồng bộ ({upcomingBookings.length})
              </h2>
              <p className="text-[11px] text-[#4e6b63]">
                Hiển thị trực tiếp các buổi cố vấn đang chờ duyệt và đã xác nhận giữa Mentor và Mentee.
              </p>
            </div>
            <Link
              to="/sessions"
              className="inline-flex items-center gap-1 rounded-xl bg-[#eaf4f1] border border-[#a8cac0] px-3 py-1.5 text-xs font-bold text-[#0A5C36] hover:bg-[#0A5C36] hover:text-white transition"
            >
              Mở lịch tuần & Phòng chat →
            </Link>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {upcomingBookings.slice(0, 3).map((b) => {
              const isMentorOfThis = b.mentorId === user?.id;
              const isPending = b.status === 'PENDING';
              return (
                <Link
                  key={b.id}
                  to={`/sessions?booking=${b.id}`}
                  className="flex flex-col justify-between gap-2 rounded-2xl border border-[#d2e4de] bg-[#f8fbfa] p-3.5 hover:border-[#0A5C36] hover:bg-white transition"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-extrabold text-[#0A5C36]">
                        <Clock className="h-3.5 w-3.5" />
                        {b.date.slice(8, 10)}/{b.date.slice(5, 7)} · {b.startTime}–{b.endTime}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          isPending
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-[#0A5C36] text-white border-[#0A5C36]'
                        }`}
                      >
                        {isPending ? 'Chờ duyệt' : 'Đã xác nhận'}
                      </span>
                    </div>

                    <p className="text-xs font-extrabold text-[#08211b] truncate">
                      {isMentorOfThis
                        ? `Mentee: ${b.menteeName} (${b.menteeStudentId})`
                        : `Mentor: ${b.mentorName} (${b.mentorStudentId})`}
                    </p>
                    <p className="text-[11px] text-[#4e6b63] line-clamp-2">{b.goal}</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#eaf4f1] pt-2 text-[10px] font-semibold text-[#708c84]">
                    <span className="inline-flex items-center gap-1">
                      {b.mode === 'ONLINE' ? (
                        <Video className="h-3 w-3 text-sky-600" />
                      ) : (
                        <MapPin className="h-3 w-3 text-amber-600" />
                      )}
                      {b.mode === 'ONLINE' ? 'Online' : 'Tại trường'}
                    </span>
                    <span className="text-[#0A5C36] font-bold">Mở chi tiết →</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* AI Matching Top 3 Results */}
      {matchResults.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-[#08211b] flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#FF69B4]" />
                Top {matchResults.length} Mentor phù hợp nhất
              </h2>
              {matchCached && (
                <span className="rounded-full bg-[#fff0f7] border border-blossom-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#d1247a]">
                  Tức thì
                </span>
              )}
              {matchEngines.slice(0, 1).map((eng) => (
                <span
                  key={eng}
                  className="rounded-full bg-[#eaf4f1] border border-[#d2e4de] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A5C36]"
                >
                  {eng}
                </span>
              ))}
            </div>
            <button
              onClick={() => setMatchResults([])}
              className="text-xs font-semibold text-[#708c84] hover:text-[#08211b]"
            >
              Đóng gợi ý
            </button>
          </div>

          <div className="grid gap-6 lg:grid-cols-3 items-stretch">
            {matchResults.map((rec, idx) => (
              <TiltCard
                key={rec.mentor.id}
                maxTilt={4.5}
                className="h-full flex flex-col justify-between rounded-3xl border border-[#a8cac0] bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={getUserAvatar(rec.mentor)}
                        alt={rec.mentor.fullName}
                        className="h-14 w-14 shrink-0 rounded-2xl object-cover object-[50%_18%] border-2 border-white shadow-md ring-2 ring-[#FF69B4]/50"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-[#0A5C36] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            #{idx + 1}
                          </span>
                          <h3 className="text-sm font-extrabold text-[#08211b] truncate">{rec.mentor.fullName}</h3>
                        </div>
                        <p className="font-mono text-[11px] text-[#4e6b63] mt-0.5">
                          {rec.mentor.studentId} · {rec.mentor.cohort} · {rec.mentor.majorCode}
                        </p>
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#fff0f7] border border-blossom-200 px-2.5 py-1 text-center shrink-0">
                      <span className="block text-sm font-extrabold text-[#d1247a]">{rec.matchScore}%</span>
                      <span className="block text-[9px] font-semibold text-[#FF69B4] uppercase">Khớp</span>
                    </div>
                  </div>

                  <p className="mt-3 truncate text-xs font-semibold text-[#0A5C36]">{rec.mentor.headline}</p>

                  <div className="mt-2.5 rounded-2xl bg-[#eaf4f1] border border-[#d2e4de] p-3 text-xs text-[#08211b] leading-relaxed line-clamp-2 min-h-[54px]">
                    {rec.reason}
                  </div>

                  <div className="mt-3.5">
                    <p className="text-[11px] font-bold text-[#708c84] mb-1.5 flex items-center gap-1">
                      <MessageSquareText className="h-3 w-3 text-[#FF69B4]" /> Hỏi nhanh AI Twin:
                    </p>
                    <div className="space-y-1.5">
                      {rec.sampleQuestions.slice(0, 2).map((q, qIdx) => (
                        <button
                          key={qIdx}
                          onClick={() => navigate(`/mentors/${rec.mentor.id}?ask=${encodeURIComponent(q)}`)}
                          className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] px-3 py-2 text-left text-xs text-[#08211b] hover:border-[#FF69B4] hover:bg-[#fff0f7] transition flex items-center justify-between gap-2 group/q"
                        >
                          <span className="truncate">“{q}”</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#708c84] group-hover/q:text-[#FF69B4]" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#eaf4f1]">
                  <Link
                    to={`/mentors/${rec.mentor.id}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A5C36] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-[#063B22] transition"
                  >
                    <Bot className="h-4 w-4 text-blossom-200" />
                    Xem hồ sơ & AI Twin
                  </Link>
                </div>
              </TiltCard>
            ))}
          </div>
        </section>
      )}

      {/* 2-Column Mentor Directory */}
      <section className="space-y-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#08211b]">Tìm Mentor phù hợp</h2>
          <p className="mt-0.5 text-xs text-[#4e6b63]">
            Lọc theo chuyên ngành, chuyên môn và điểm đánh giá thực tế từ các Mentee trước.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* LEFT STICKY FILTER SIDEBAR */}
          <aside className="min-w-0 lg:col-span-3 lg:sticky lg:top-24 rounded-3xl border border-[#d2e4de] bg-white p-5 shadow-card space-y-5">
            <div className="flex items-center justify-between border-b border-[#eaf4f1] pb-3">
              <h3 className="text-sm font-extrabold text-[#08211b] flex items-center gap-2">
                <Filter className="h-4 w-4 text-[#0A5C36]" /> Bộ lọc
              </h3>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4e6b63] hover:text-[#0A5C36]"
              >
                <RotateCcw className="h-3 w-3" /> Đặt lại
              </button>
            </div>

            {/* Keyword */}
            <div>
              <label className="block text-xs font-bold text-[#08211b] mb-1.5">Từ khóa</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#708c84]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tên, kỹ năng, môn học..."
                  className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] py-2 pl-8 pr-3 text-xs outline-none focus:border-[#0A5C36] focus:bg-white transition"
                />
              </div>
            </div>

            {/* Majors Radio List */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-[#08211b]">Chuyên ngành</label>
                <GraduationCap className="h-3.5 w-3.5 text-[#708c84]" />
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1 text-xs">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-[#eaf4f1]/60">
                  <input
                    type="radio"
                    name="majorFilter"
                    checked={selectedMajor === ''}
                    onChange={() => setSelectedMajor('')}
                    className="accent-[#0A5C36]"
                  />
                  <span className={selectedMajor === '' ? 'font-bold text-[#0A5C36]' : 'text-[#4e6b63]'}>
                    Tất cả chuyên ngành
                  </span>
                </label>
                {(Object.keys(MAJORS) as MajorCode[]).map((code) => (
                  <label
                    key={code}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-[#eaf4f1]/60"
                  >
                    <input
                      type="radio"
                      name="majorFilter"
                      checked={selectedMajor === code}
                      onChange={() => setSelectedMajor(code)}
                      className="accent-[#0A5C36]"
                    />
                    <span className={selectedMajor === code ? 'font-bold text-[#0A5C36]' : 'text-[#4e6b63]'}>
                      {MAJORS[code].name}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Skills / Expertise Radio List */}
            <div className="border-t border-[#eaf4f1] pt-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-[#08211b]">Chuyên môn</label>
                <Lightbulb className="h-3.5 w-3.5 text-[#708c84]" />
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto pr-1 text-xs">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-[#eaf4f1]/60">
                  <input
                    type="radio"
                    name="skillFilter"
                    checked={selectedSkill === ''}
                    onChange={() => setSelectedSkill('')}
                    className="accent-[#0A5C36]"
                  />
                  <span className={selectedSkill === '' ? 'font-bold text-[#0A5C36]' : 'text-[#4e6b63]'}>
                    Tất cả chuyên môn
                  </span>
                </label>
                {availableSkills.map((skill) => (
                  <label
                    key={skill}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-[#eaf4f1]/60"
                  >
                    <input
                      type="radio"
                      name="skillFilter"
                      checked={selectedSkill === skill}
                      onChange={() => setSelectedSkill(skill)}
                      className="accent-[#0A5C36]"
                    />
                    <span className={selectedSkill === skill ? 'font-bold text-[#0A5C36]' : 'text-[#4e6b63]'}>
                      {skill}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Min Rating Slider */}
            <div className="border-t border-[#eaf4f1] pt-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label className="font-bold text-[#08211b] flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" /> Đánh giá tối thiểu
                </label>
                <span className="font-mono font-bold text-[#0A5C36]">{minRating.toFixed(1)}★</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.5}
                value={minRating}
                onChange={(e) => setMinRating(Number(e.target.value))}
                className="w-full accent-[#0A5C36]"
              />
            </div>

            {/* Online SOS checkbox */}
            <div className="border-t border-[#eaf4f1] pt-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#08211b]">
                <input
                  type="checkbox"
                  checked={onlineOnly}
                  onChange={(e) => setOnlineOnly(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0A5C36]"
                />
                <span>Chỉ Mentor đang Online SOS</span>
              </label>
            </div>
          </aside>

          {/* RIGHT TOOLBAR + 3-COLUMN MENTOR GRID */}
          <div className="min-w-0 lg:col-span-9 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d2e4de] bg-white px-4 py-3 shadow-sm">
              <div className="relative flex-1 min-w-[160px] max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#708c84]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm theo tên hoặc kỹ năng..."
                  className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] py-2 pl-9 pr-3 text-xs outline-none focus:border-[#0A5C36] focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-[#4e6b63]">
                  Tìm thấy <strong className="text-[#08211b]">{filteredAndSorted.length}</strong> Mentor
                </span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortMode)}
                  className="rounded-xl border border-[#d2e4de] bg-white px-3 py-2 text-xs font-semibold text-[#08211b] outline-none focus:border-[#0A5C36]"
                >
                  <option value="rating">Đánh giá cao nhất</option>
                  <option value="sessions">Nhiều buổi cố vấn nhất</option>
                  <option value="sos">Nhiều phiên SOS nhất</option>
                  <option value="name">Tên A → Z</option>
                </select>
              </div>
            </div>

            {loadingMentors ? (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-80 animate-pulse rounded-3xl border border-[#d2e4de] bg-white" />
                ))}
              </div>
            ) : filteredAndSorted.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#a8cac0] bg-white p-12 text-center">
                <p className="text-sm font-bold text-[#08211b]">Chưa có Mentor nào khớp bộ lọc này.</p>
                <p className="mt-1 text-xs text-[#4e6b63]">
                  Vui lòng chọn Đặt lại bộ lọc hoặc mô tả nhu cầu học tập ở khung Gợi ý AI phía trên.
                </p>
                <button
                  onClick={resetFilters}
                  className="mt-4 rounded-xl bg-[#0A5C36] px-4 py-2 text-xs font-bold text-white"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3 items-stretch">
                {filteredAndSorted.map((mentor) => (
                  <MentorCard key={mentor.id} mentor={mentor} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
