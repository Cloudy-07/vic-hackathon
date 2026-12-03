import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUp,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cloud,
  ListChecks,
  Network,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { MentorCard } from '../components/MentorCard';
import { SynapseStatusModal } from '../components/SynapseStatusModal';
import { TiltCard } from '../components/TiltCard';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { COVERS, getUserAvatar } from '../lib/media';
import { PublicUser } from '../types';

interface OverviewResponse {
  stats: {
    mentorCount: number;
    memberCount: number;
    sessionsCompleted: number;
    avgRating: number;
    onlineMentorsCount: number;
  };
  featuredMentors: PublicUser[];
  recentReviews: Array<{
    id: string;
    mentorId: string;
    mentorName: string;
    menteeName: string;
    menteeStudentId: string;
    rating: number;
    comment: string;
  }>;
}

const FEATURES = [
  {
    id: 'twin' as const,
    icon: Bot,
    title: 'Mentor AI Twin 24/7',
    desc: 'Hỏi đáp tức thì từ CV và sổ tay riêng của từng Mentor, kèm trích dẫn nguồn xác thực.',
  },
  {
    id: 'sos' as const,
    icon: Zap,
    title: 'Điều động khẩn cấp 20 phút',
    desc: 'Gửi yêu cầu giải đáp kỹ thuật khẩn cấp, kết nối trực tiếp với Cố vấn đang trực tuyến trong phòng trao đổi đếm ngược.',
  },
  {
    id: 'roadmap' as const,
    icon: ListChecks,
    title: 'Lộ trình AI tự động',
    desc: 'Tự động tổng hợp buổi tư vấn 1–1 thành checklist hành động có hạn chót và nhắc tiến độ.',
  },
  {
    id: 'graph' as const,
    icon: Network,
    title: 'Cây gia phả tri thức',
    desc: 'Trực quan hóa hành trình Mentee trưởng thành và tiếp nối dìu dắt các thế hệ khóa sau.',
  },
];

const FeaturePreview: React.FC<{ kind: (typeof FEATURES)[number]['id'] }> = ({ kind }) => {
  if (kind === 'twin') {
    return (
      <div className="w-52 rounded-2xl border border-stroke bg-white p-3 shadow-sm">
        <div className="flex items-center justify-between border-b border-primary-50 pb-1.5 mb-2">
          <div className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
          </div>
          <span className="rounded-full bg-accent-50 px-2 py-0.5 text-[9px] font-bold text-accent-700">
            AI Twin · 24/7
          </span>
        </div>
        <div className="space-y-1.5">
          <div className="ml-auto w-32 rounded-xl bg-primary-50 px-2.5 py-1 text-[10px] font-semibold text-ink">
            Cách tối ưu React Hook?
          </div>
          <div className="flex items-center gap-1.5 rounded-xl bg-primary-800 px-2.5 py-1.5 text-[10px] text-white">
            <Bot className="h-3.5 w-3.5 shrink-0 text-accent-400" />
            <span>Trích dẫn 3 mục sổ tay ✓</span>
          </div>
        </div>
      </div>
    );
  }
  if (kind === 'sos') {
    return (
      <div className="flex items-center gap-3.5 rounded-2xl border border-stroke bg-white px-4 py-3 shadow-sm">
        <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-error-soft text-error-ink">
          <Zap className="h-5 w-5" />
          <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-error px-2 py-0.5 font-mono text-[10px] font-extrabold text-white">
              14:58
            </span>
            <span className="text-[10px] font-bold text-success-ink">Đã kết nối</span>
          </div>
          <p className="mt-1 text-[10px] font-medium text-secondary">#DSA · Phòng hỗ trợ đã mở</p>
        </div>
      </div>
    );
  }
  if (kind === 'roadmap') {
    return (
      <div className="w-52 rounded-2xl border border-stroke bg-white p-3 shadow-sm space-y-2">
        <div className="flex items-center justify-between text-[10px] font-extrabold text-primary-800">
          <span>Tiến độ lộ trình</span>
          <span className="text-accent-700">75%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-primary-50">
          <div className="h-full w-3/4 rounded-full bg-primary-800" />
        </div>
        <div className="flex items-center justify-between text-[10px] text-secondary">
          <span className="inline-flex items-center gap-1 font-semibold text-ink">
            <CheckCircle2 className="h-3 w-3 text-primary-800" /> 3/4 mục hoàn thành
          </span>
          <span className="font-mono text-[9px] text-muted">Hạn T6</span>
        </div>
      </div>
    );
  }
  return (
    <svg viewBox="0 0 190 88" className="h-[88px] w-[190px]" aria-hidden="true">
      <path d="M95 22 C95 44, 48 36, 48 58" fill="none" stroke="rgb(var(--stroke-strong))" strokeWidth="2.2" />
      <path d="M95 22 C95 44, 142 36, 142 58" fill="none" stroke="rgb(var(--accent-300))" strokeWidth="2.2" />
      <circle cx="95" cy="18" r="13" fill="rgb(var(--primary-800))" stroke="#ffffff" strokeWidth="2.5" />
      <text x="95" y="21" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="800">
        F0
      </text>
      <circle cx="48" cy="62" r="12" fill="rgb(var(--primary-50))" stroke="rgb(var(--primary-800))" strokeWidth="2" />
      <text x="48" y="65" textAnchor="middle" fill="rgb(var(--primary-800))" fontSize="8.5" fontWeight="800">
        F1
      </text>
      <circle cx="142" cy="62" r="12" fill="rgb(var(--accent-50))" stroke="rgb(var(--accent-400))" strokeWidth="2" />
      <text x="142" y="65" textAnchor="middle" fill="rgb(var(--accent-700))" fontSize="8.5" fontWeight="800">
        F2
      </text>
    </svg>
  );
};

const STEPS = [
  {
    num: '1',
    icon: Search,
    title: 'Tìm Mentor phù hợp',
    desc: 'Mô tả mục tiêu học tập để AI gợi ý Top 3 Mentor đúng chuyên ngành.',
  },
  {
    num: '2',
    icon: Zap,
    title: 'Hỏi AI Twin & SOS 20p',
    desc: 'Trao đổi 24/7 cùng AI Twin hoặc kích hoạt điều động khẩn cấp 20 phút khi cần giải đáp chuyên môn ngay.',
  },
  {
    num: '3',
    icon: Calendar,
    title: 'Tư vấn 1–1 riêng tư',
    desc: 'Đặt lịch trống và trò chuyện trực tiếp, chia sẻ tài liệu ngay trong phòng học.',
  },
  {
    num: '4',
    icon: ListChecks,
    title: 'Theo dõi Lộ trình',
    desc: 'Nhận checklist tự động sau buổi hẹn và lưu dấu ấn trên Cây tri thức.',
  },
];

const FAQS = [
  {
    q: 'AI Twin trên Unimentor khác gì công cụ chat AI thông thường?',
    a: 'Mỗi AI Twin chỉ trả lời dựa trên CV, tài liệu và kinh nghiệm thực tế của chính Mentor đã được Admin xác thực, đồng thời tự gợi ý đặt lịch 1–1 khi cần kèm sâu.',
  },
  {
    q: 'Chế độ điều động SOS 20 phút hoạt động như thế nào?',
    a: 'Khi học viên gửi yêu cầu, hệ thống điều động và cảnh báo khẩn cấp tới các Cố vấn trực tuyến trong 20 phút để tiếp nhận nhanh nhất; nếu hết 20 phút chưa có người nhận, yêu cầu sẽ tự động lui về hàng chờ và tiếp tục đợi.',
  },
  {
    q: 'Sinh viên khóa dưới có thể đăng ký trở thành Mentor không?',
    a: 'Có. Mọi sinh viên đều có thể nộp hồ sơ kèm tài liệu chuyên môn tại mục “Làm Mentor” để Admin thẩm định và kích hoạt AI Twin riêng.',
  },
];

export const LandingPage: React.FC = () => {
  const { user, systemStatus } = useAuth();
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [synapseModal, setSynapseModal] = useState(false);

  useEffect(() => {
    apiRequest<OverviewResponse>('/api/mentors/public-overview')
      .then((res) => setOverview(res))
      .catch(() => {});
  }, []);

  const stats = overview?.stats || {
    mentorCount: 6,
    memberCount: 8,
    sessionsCompleted: 60,
    avgRating: 4.94,
    onlineMentorsCount: 6,
  };

  const featuredMentors = (overview?.featuredMentors || []).slice(0, 6);
  const reviews = (overview?.recentReviews || []).slice(0, 2);

  return (
    <div id="top" className="relative min-h-screen w-full max-w-full overflow-x-clip bg-canvas text-ink">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-stroke bg-surface">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/welcome" className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-primary-800 text-white shadow-sm sm:h-9 sm:w-9">
              <Sparkles className="h-5 w-5 text-accent-400" />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-accent-400" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-primary-800 sm:text-lg">
              Uni<span className="text-accent-600">mentor</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-secondary">
            <a href="#problems" className="hover:text-accent-700 transition">
              Tính năng
            </a>
            <a href="#mentors" className="hover:text-accent-700 transition">
              Đội ngũ Mentor
            </a>
            <a href="#process" className="hover:text-accent-700 transition">
              Quy trình
            </a>
            <a href="#faq" className="hover:text-accent-700 transition">
              Hỏi đáp
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSynapseModal(true)}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-stroke bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-800 hover:bg-primary-100 transition"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>SynapseOne</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  systemStatus?.synapse.connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </button>

            {user ? (
              <Link
                to={user.role === 'ADMIN' ? '/admin' : '/'}
                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary-800 px-2.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-primary-600 transition sm:px-4 sm:text-sm"
              >
                {user.role === 'ADMIN' ? 'Vào Admin Portal' : 'Vào không gian học'}{' '}
                <ArrowRight className="hidden h-3.5 w-3.5 min-[360px]:block" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden sm:inline-flex rounded-xl px-4 py-2 text-sm font-bold text-primary-800 hover:bg-primary-50 transition"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-primary-800 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-primary-600 transition"
                >
                  Đăng ký
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Campus hero */}
      <section className="relative z-10 overflow-hidden bg-primary-800 pt-16 pb-28 sm:pt-20 sm:pb-32 text-white">
        <img
          src={COVERS.heroCampus}
          alt="Sinh viên trao đổi học tập cùng Mentor"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[70%_24%]"
        />
        <div className="banner-scrim pointer-events-none absolute inset-0" />

        <div className="relative z-10 mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary-500 bg-primary-700 px-3.5 py-1.5 text-xs font-semibold text-stroke">
              <span className="h-2 w-2 rounded-full bg-accent-400" />
              <span>Nền tảng Cố vấn học tập 1–1 & AI cho sinh viên</span>
            </div>

            <h1 className="mt-5 text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.15]">
              Kết nối đúng Mentor,
              <span className="block text-accent-400 mt-1.5">vững bước hành trình đại học</span>
            </h1>

            <p className="mt-4 text-sm sm:text-base text-inverse-secondary max-w-xl leading-relaxed">
              Đồng hành cùng đội ngũ cố vấn học tập đã xác thực trong không gian trao đổi riêng tư — tích hợp AI Twin 24/7, điều động SOS khẩn cấp 20 phút và lộ trình cá nhân hóa.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <Link
                to={user ? '/' : '/login'}
                className="inline-flex items-center gap-2 rounded-lg bg-accent-400 px-6 py-3.5 text-sm font-extrabold text-primary-800 hover:bg-accent-300 transition"
              >
                <Sparkles className="h-4 w-4" />
                Khám phá Mentor
              </Link>
              <a
                href="#process"
                className="inline-flex items-center gap-2 rounded-lg border border-primary-400 px-5 py-3.5 text-sm font-bold text-white hover:bg-primary-700 transition"
              >
                Xem cách hoạt động
                <ChevronDown className="h-4 w-4" />
              </a>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-5 text-xs font-medium text-inverse-secondary">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-accent-400" /> Hồ sơ Admin xác thực
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-accent-400" /> Phòng học riêng tư 1–1
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-red-300" /> Điều động SOS 20 phút
              </span>
            </div>
          </div>

          <div className="mt-8 flex justify-center">
            <a
              href="#problems"
              aria-label="Cuộn xuống"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/35 bg-white/10 text-white backdrop-blur hover:bg-white/25 hover:translate-y-0.5 transition"
            >
              <ChevronDown className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* 2. Floating 4-Stat Strip */}
      <section className="relative z-20 -mt-14 px-4 sm:px-6">
        <div className="mx-auto max-w-[1200px] rounded-2xl border border-stroke bg-surface px-6 py-6 shadow-card">
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4 md:gap-0 md:divide-x md:divide-stroke">
            {[
              { value: stats.mentorCount, label: 'Mentor đã xác thực' },
              { value: stats.memberCount, label: 'Thành viên tham gia' },
              { value: stats.sessionsCompleted, label: 'Buổi tư vấn hoàn thành' },
              { value: stats.avgRating.toFixed(2), label: 'Điểm hài lòng trung bình' },
            ].map((item) => (
              <div key={item.label} className="text-center px-4">
                <p className="text-3xl sm:text-4xl font-extrabold text-primary-800 tabular-nums">{item.value}</p>
                <p className="mt-1 text-xs font-semibold text-secondary">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. 4 Core Pillars (Equal-Height 2x2 3D Grid) */}
      <section id="problems" className="relative z-10 py-16 px-4 sm:px-6">
        <div className="mx-auto max-w-[1200px]">
          <div className="text-center max-w-xl mx-auto">
            <span className="inline-flex items-center rounded-full bg-accent-100 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-accent-700">
              Giải pháp cốt lõi
            </span>
            <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
              Đồng hành thông minh ở mọi giai đoạn học tập
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-secondary">
              Kết hợp hài hòa giữa kinh nghiệm thực tế của anh chị khóa trên và công nghệ AI thời gian thực.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 items-stretch">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <TiltCard
                  key={item.id}
                  maxTilt={4}
                  className="h-full flex flex-col rounded-3xl border border-stroke bg-white p-6"
                >
                  <div className="mb-5 flex h-32 items-center justify-center rounded-2xl bg-subtle border border-stroke px-4 shrink-0">
                    <FeaturePreview kind={item.id} />
                  </div>

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-100 text-accent-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3.5 text-base font-extrabold text-ink">{item.title}</h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-secondary leading-relaxed line-clamp-2">{item.desc}</p>
                </TiltCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Featured Mentors Symmetrical 3x2 Grid */}
      <section id="mentors" className="relative z-10 border-y border-stroke bg-surface py-16 px-4 sm:px-6">
        <div className="mx-auto max-w-[1200px]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center rounded-full bg-accent-100 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-accent-700">
                Đội ngũ cố vấn
              </span>
              <h2 className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-ink">Mentor tiêu biểu</h2>
              <p className="mt-1 text-xs sm:text-sm text-secondary">
                Hồ sơ đã xác thực, sẵn sàng hỗ trợ qua AI Twin 24/7 và lịch hẹn 1–1.
              </p>
            </div>

            <Link
              to={user ? '/' : '/login'}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-primary-800 bg-white px-4 py-2.5 text-xs font-bold text-primary-800 hover:bg-primary-800 hover:text-white transition"
            >
              Xem tất cả Mentor <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {featuredMentors.length === 0 ? (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-96 animate-pulse rounded-3xl border border-stroke bg-white" />
              ))}
            </div>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 items-stretch">
              {featuredMentors.map((mentor) => (
                <MentorCard
                  key={mentor.id}
                  mentor={mentor}
                  to={user ? `/mentors/${mentor.id}` : '/login'}
                  ctaLabel={user ? 'Xem hồ sơ & AI Twin' : 'Đăng nhập để kết nối'}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 5. 4-Step Process (Equal-Height 3D Cards) */}
      <section id="process" className="relative z-10 py-16 px-4 sm:px-6">
        <div className="mx-auto max-w-[1200px]">
          <div className="text-center max-w-lg mx-auto">
            <span className="inline-flex items-center rounded-full bg-accent-50 border border-accent-200 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-accent-700">
              Chỉ 4 bước
            </span>
            <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold text-ink">Quy trình hoạt động</h2>
            <p className="mt-1.5 text-xs sm:text-sm text-secondary">
              Từ lúc tìm Mentor đến khi hoàn thành lộ trình, mọi bước đều trực quan và riêng tư.
            </p>
          </div>

          <div className="relative mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
            <div className="hidden lg:block absolute top-14 left-[12%] right-[12%] border-t-2 border-dashed border-stroke-strong z-0" />
            {STEPS.map((st) => {
              const StepIcon = st.icon;
              return (
                <TiltCard
                  key={st.num}
                  maxTilt={5}
                  className="z-10 h-full flex flex-col items-center rounded-3xl border border-stroke bg-white p-6 text-center"
                >
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-800 text-accent-400 ring-4 ring-canvas">
                    <StepIcon className="h-6 w-6" />
                    <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary-800 text-[11px] font-extrabold text-white border-2 border-accent-400 shadow-sm">
                      {st.num}
                    </span>
                  </div>
                  <h3 className="mt-4 text-sm font-extrabold text-ink">{st.title}</h3>
                  <p className="mt-2 text-xs text-secondary leading-relaxed">{st.desc}</p>
                </TiltCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Testimonials + Concise FAQ */}
      <section id="faq" className="relative z-10 border-t border-stroke bg-surface py-16 px-4 sm:px-6">
        <div className="mx-auto max-w-[1200px] grid gap-10 lg:grid-cols-12 items-start">
          {/* Reviews */}
          <div className="lg:col-span-5 space-y-4">
            <span className="inline-flex items-center rounded-full bg-white border border-stroke px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-primary-800">
              Phản hồi thực tế
            </span>
            <h2 className="text-2xl font-extrabold text-ink">Chia sẻ từ Mentee</h2>
            <div className="space-y-4">
              {(reviews.length > 0
                ? reviews
                : [
                    {
                      id: 'r1',
                      mentorId: 'usr_mentor_2',
                      mentorName: 'Lê Ngọc Hân',
                      menteeName: 'Lê Mai Chi',
                      menteeStudentId: '24IT108',
                      rating: 5,
                      comment:
                        'Chị Hân góp ý bố cục rất rõ ràng và hướng dẫn chuyển thẳng sang Tailwind CSS, giao diện đồ án gọn đẹp hẳn!',
                    },
                  ]
              ).map((r) => (
                <TiltCard key={r.id} maxTilt={3.5} className="rounded-3xl border border-stroke bg-white p-5">
                  <div className="flex items-center gap-1 text-amber-400">
                    {Array.from({ length: r.rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <p className="mt-2.5 text-xs sm:text-sm text-ink leading-relaxed line-clamp-3">“{r.comment}”</p>
                  <div className="mt-4 flex items-center justify-between border-t border-primary-50 pt-3 text-xs">
                    <div className="flex items-center gap-2">
                      <img
                        src={getUserAvatar({ studentId: r.menteeStudentId })}
                        alt={r.menteeName}
                        className="h-7 w-7 rounded-full object-cover object-top border border-stroke"
                      />
                      <span className="font-bold text-ink">
                        {r.menteeName} <span className="font-mono text-[11px] text-muted">· {r.menteeStudentId}</span>
                      </span>
                    </div>
                    <span className="font-semibold text-primary-800">{r.mentorName}</span>
                  </div>
                </TiltCard>
              ))}
            </div>
          </div>

          {/* FAQ Accordion */}
          <div className="lg:col-span-7 space-y-4">
            <span className="inline-flex items-center rounded-full bg-accent-50 border border-accent-200 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-accent-700">
              Giải đáp nhanh
            </span>
            <h2 className="text-2xl font-extrabold text-ink">Câu hỏi thường gặp</h2>
            <div className="space-y-3">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className={`rounded-2xl border bg-white transition ${
                      isOpen ? 'border-primary-800 shadow-md' : 'border-stroke'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    >
                      <span className="text-sm font-bold text-ink">{item.q}</span>
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                          isOpen ? 'bg-accent-50 text-accent-700' : 'bg-primary-50 text-primary-800'
                        }`}
                      >
                        {isOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="border-t border-primary-50 px-5 py-3.5 text-xs sm:text-sm text-secondary leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 7. Final CTA */}
      <section className="relative z-10 py-14 px-4 sm:px-6">
        <div className="relative mx-auto max-w-[1200px] overflow-hidden rounded-3xl bg-primary-800 px-6 py-12 sm:px-12 text-center text-white">
          <div className="relative z-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold">Sẵn sàng kết nối người đồng hành?</h2>
            <p className="mt-2 text-sm text-inverse-secondary max-w-lg mx-auto">
              Bắt đầu ngay với tài khoản mẫu hoặc đăng ký bằng Mã sinh viên của bạn.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to={user ? '/' : '/login'}
                className="rounded-lg bg-accent-400 px-6 py-3 text-sm font-extrabold text-primary-800 hover:bg-accent-300 transition"
              >
                {user ? 'Vào không gian học' : 'Trải nghiệm ngay'}
              </Link>
              {!user && (
                <Link
                  to="/register"
                  className="rounded-lg border border-primary-400 px-6 py-3 text-sm font-bold text-white hover:bg-primary-700 transition"
                >
                  Tạo tài khoản mới
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 8. Footer */}
      <footer className="relative z-10 bg-primary-900 text-white">
        <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-inverse-secondary">
          <div className="flex items-center gap-2 font-extrabold text-sm text-white">
            <Sparkles className="h-4 w-4 text-accent-400" />
            <span>Unimentor</span>
            <span className="font-normal text-inverse-muted">· Nền tảng Mentor AI 1–1 cho sinh viên</span>
          </div>
          <a href="#top" className="inline-flex items-center gap-1 font-bold hover:text-accent-400 transition">
            Lên đầu trang <ArrowUp className="h-3.5 w-3.5" />
          </a>
        </div>
      </footer>

      <SynapseStatusModal open={synapseModal} onClose={() => setSynapseModal(false)} />
    </div>
  );
};
