import React from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Home,
  Loader2,
  Newspaper,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import { getUserAvatar } from '../../lib/media';
import { MAJORS } from '../../types';
import { AdminDashboardData, AdminTab } from './adminTypes';

interface Props {
  data: AdminDashboardData;
  processingAppId: string | null;
  onNavigateTab: (tab: AdminTab) => void;
  onOpenPendingApps: () => void;
  onOpenPendingContent: (type: 'DOCUMENT' | 'POST') => void;
  onApproveApplication: (id: string) => void;
}

export const AdminOverviewTab: React.FC<Props> = ({
  data,
  processingAppId,
  onNavigateTab,
  onOpenPendingApps,
  onOpenPendingContent,
  onApproveApplication,
}) => {
  const { kpis } = data;
  const pendingApps = kpis.pendingApplications;
  const pendingContent = kpis.pendingContent;

  const totalB = Math.max(1, kpis.totalBookings);
  const pctPendingB = Math.round((kpis.pendingBookings / totalB) * 100);
  const pctConfirmedB = Math.round((kpis.confirmedBookings / totalB) * 100);
  const donutGradient = `conic-gradient(#d97706 0% ${pctPendingB}%, rgb(var(--primary-800)) ${pctPendingB}% ${
    pctPendingB + pctConfirmedB
  }%, rgb(var(--muted)) ${pctPendingB + pctConfirmedB}% 100%)`;

  const maxMajorTotal = Math.max(1, ...data.majorBreakdown.map((x) => x.total));
  const maxSessions = Math.max(1, ...data.leaderboard.map((x) => x.sessionsCompleted || 1));
  const pendingAppList = data.applications.filter((a) => a.status === 'PENDING');

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="elevate-3d rounded-2xl border border-stroke bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-secondary">Người dùng</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-800">
              <Users className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-ink tabular-nums">{kpis.totalUsers}</p>
          <p className="mt-1.5 text-xs font-medium text-secondary">
            {kpis.totalMentors} Mentor · {kpis.totalMentees} Mentee
          </p>
        </div>

        <div className="elevate-3d rounded-2xl border border-stroke bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-secondary">Mentor đã duyệt</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-800">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-ink tabular-nums">{kpis.totalMentors}</p>
          <p className="mt-1.5 text-xs font-semibold text-primary-800">
            {pendingApps} hồ sơ chờ duyệt · {kpis.onlineMentors} SOS Online
          </p>
        </div>

        <div className="elevate-3d rounded-2xl border border-stroke bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-secondary">Buổi tư vấn hoàn thành</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-800">
              <CalendarClock className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-ink tabular-nums">{kpis.completedBookings}</p>
          <p className="mt-1.5 text-xs font-medium text-secondary">
            {kpis.pendingBookings} lịch chờ phản hồi · {kpis.totalSos} SOS
          </p>
        </div>

        <div className="elevate-3d rounded-2xl border border-rose-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-secondary">Cần xử lý ngay</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
              <Clock className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-rose-600 tabular-nums">{kpis.pendingTotal}</p>
          <p className="mt-1.5 text-xs font-semibold text-rose-600">
            {pendingApps} hồ sơ Mentor · {pendingContent} bài/tài liệu
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7 rounded-3xl border border-stroke bg-white p-5 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-ink">Phân bổ theo 7 chuyên ngành</h2>
              <p className="text-[11px] text-muted">Tỷ lệ Mentor và Mentee hoạt động trên hệ thống</p>
            </div>
            <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-bold text-primary-800">
              {kpis.totalKnowledgeChunks} khối AI
            </span>
          </div>

          <div className="space-y-2.5">
            {data.majorBreakdown.map((m) => {
              const pct = Math.round((m.total / maxMajorTotal) * 100);
              return (
                <div key={m.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-ink flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                      <span className="font-mono text-[11px] text-muted">{m.code}</span>
                      <span>{m.name}</span>
                    </span>
                    <span className="text-[11px] text-secondary tabular-nums">
                      <strong>{m.mentors}</strong> Mentor · {m.mentees} Mentee
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(pct, m.total > 0 ? 10 : 0)}%`,
                        backgroundColor: m.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-w-0 lg:col-span-5 rounded-3xl border border-stroke bg-white p-5 shadow-card flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-ink">Trạng thái lịch hẹn 1–1</h2>
            <p className="text-[11px] text-muted">Tỷ trọng trên tổng {kpis.totalBookings} lịch hẹn</p>
          </div>

          <div className="my-5 flex flex-col sm:flex-row items-center justify-center gap-6">
            <div
              className="relative flex h-36 w-36 shrink-0 items-center justify-center rounded-full shadow-inner"
              style={{ background: donutGradient }}
            >
              <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white text-center shadow-sm">
                <span className="text-2xl font-extrabold text-ink tabular-nums">{kpis.totalBookings}</span>
                <span className="text-[10px] font-semibold text-muted">lịch hẹn</span>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 font-semibold text-secondary">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" /> Chờ xác nhận
                </span>
                <strong className="font-mono text-ink">{kpis.pendingBookings}</strong>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 font-semibold text-secondary">
                  <span className="h-2.5 w-2.5 rounded-full bg-primary-800" /> Đã xác nhận
                </span>
                <strong className="font-mono text-ink">{kpis.confirmedBookings}</strong>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 font-semibold text-secondary">
                  <span className="h-2.5 w-2.5 rounded-full bg-muted" /> Hoàn thành
                </span>
                <strong className="font-mono text-ink">{kpis.completedBookings}</strong>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('sessions')}
            className="w-full rounded-xl border border-stroke bg-canvas py-2 text-xs font-bold text-primary-800 hover:bg-primary-50 transition"
          >
            Giám sát chi tiết lịch hẹn & SOS →
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <div className="min-w-0 lg:col-span-8 space-y-5">
          <div className="rounded-3xl border border-stroke bg-white p-5 shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-ink">Hồ sơ Mentor chờ duyệt</h2>
                <p className="text-[11px] text-muted">Ưu tiên xử lý hồ sơ gửi sớm nhất</p>
              </div>
              <button
                type="button"
                onClick={onOpenPendingApps}
                className="text-xs font-bold text-primary-800 hover:underline"
              >
                Xem tất cả →
              </button>
            </div>

            {pendingAppList.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stroke bg-canvas p-6 text-center text-xs text-muted">
                Hiện không còn hồ sơ Mentor nào đang chờ duyệt.
              </div>
            ) : (
              pendingAppList.slice(0, 2).map((app) => (
                <div key={app.id} className="rounded-2xl border border-stroke bg-canvas p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <img
                        src={getUserAvatar({ id: app.userId, studentId: app.studentId })}
                        alt={app.userName}
                        className="h-10 w-10 rounded-xl object-cover object-top border border-stroke"
                      />
                      <div>
                        <p className="text-sm font-extrabold text-ink">{app.userName}</p>
                        <p className="text-[11px] text-muted">
                          {app.studentId} · {app.userEmail}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      Chờ duyệt
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-white border border-primary-50 p-2.5 text-xs">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-muted">Chuyên ngành</span>
                      <span className="font-bold text-ink truncate block">{app.majorName}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-muted">Khóa</span>
                      <span className="font-bold text-ink">{app.cohort}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-muted">Chuyên môn</span>
                      <span className="font-bold text-primary-800 truncate block">{app.skills.slice(0, 2).join(', ')}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('applications')}
                      className="rounded-xl border border-stroke bg-white px-3.5 py-2 text-xs font-bold text-secondary hover:border-primary-800"
                    >
                      Xem hồ sơ
                    </button>
                    <button
                      type="button"
                      disabled={processingAppId === app.id}
                      onClick={() => onApproveApplication(app.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary-800 px-4 py-2 text-xs font-bold text-white hover:bg-primary-600 disabled:opacity-50 transition"
                    >
                      {processingAppId === app.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      Duyệt ngay
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-3xl border border-stroke bg-white p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink flex items-center gap-2">
                <Award className="h-4.5 w-4.5 text-primary-800" />
                Bảng thi đua thành tích Mentor ({data.leaderboard.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('users')}
                className="text-xs font-bold text-primary-800 hover:underline"
              >
                Quản lý Mentor →
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-primary-50 text-[11px] uppercase text-muted">
                    <th className="py-2.5 pr-2">Hạng</th>
                    <th className="py-2.5 px-2">Mentor</th>
                    <th className="py-2.5 px-2">Buổi 1–1</th>
                    <th className="py-2.5 px-2">Đánh giá</th>
                    <th className="py-2.5 px-2 text-right">Điểm</th>
                    <th className="py-2.5 pl-2 text-right">Danh hiệu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary-50">
                  {data.leaderboard.map((m, idx) => (
                    <tr key={m.id} className="hover:bg-canvas">
                      <td className="py-2.5 pr-2 font-extrabold text-primary-800">#{idx + 1}</td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={getUserAvatar(m)}
                            alt={m.fullName}
                            className="h-8 w-8 rounded-lg object-cover object-top border border-stroke"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-ink truncate">{m.fullName}</p>
                            <p className="font-mono text-[10px] text-muted">
                              {m.studentId} · {MAJORS[m.majorCode]?.shortName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-ink w-5">{m.sessionsCompleted}</span>
                          <div className="hidden sm:block h-1.5 w-16 overflow-hidden rounded-full bg-primary-50">
                            <div
                              className="h-full rounded-full bg-primary-800"
                              style={{ width: `${Math.round(((m.sessionsCompleted || 0) / maxSessions) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap font-bold text-amber-600">
                        <span className="inline-flex items-center gap-0.5">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {(m.ratingAvg || 5).toFixed(1)}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-ink">{m.score}</td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            m.tier === 'Kim cương'
                              ? 'bg-primary-50 text-primary-800 border border-stroke-strong'
                              : m.tier === 'Vàng'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {m.tier}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="min-w-0 lg:col-span-4 space-y-5">
          <div className="rounded-3xl border border-stroke bg-white p-5 shadow-card space-y-3">
            <h2 className="text-sm font-extrabold text-ink">Việc cần làm</h2>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onOpenPendingApps}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-primary-50 bg-canvas p-3 text-left hover:border-primary-800 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                    <UserCheck className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-ink">Duyệt hồ sơ Mentor</p>
                    <p className="text-[11px] text-muted">{pendingApps} hồ sơ đang chờ</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted" />
              </button>

              <button
                type="button"
                onClick={() => onOpenPendingContent('DOCUMENT')}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-primary-50 bg-canvas p-3 text-left hover:border-primary-800 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-800">
                    <BookOpen className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-ink">Tài liệu chờ duyệt</p>
                    <p className="text-[11px] text-muted">{kpis.pendingDocuments} tài liệu</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted" />
              </button>

              <button
                type="button"
                onClick={() => onOpenPendingContent('POST')}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-primary-50 bg-canvas p-3 text-left hover:border-primary-800 transition"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-50 text-accent-700">
                    <Newspaper className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-ink">Bài viết chờ kiểm duyệt</p>
                    <p className="text-[11px] text-muted">{kpis.pendingPosts} bài viết</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted" />
              </button>
            </div>
          </div>

          <div className="rounded-3xl border border-stroke bg-white p-5 shadow-card space-y-3">
            <h2 className="text-sm font-extrabold text-ink">Kiểm tra nhanh giao diện</h2>
            <p className="text-xs text-secondary">
              Mở trực tiếp Trang chủ hoặc giao diện Mentee để rà soát hiển thị công khai.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/welcome"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stroke bg-canvas py-2.5 text-xs font-bold text-primary-800 hover:bg-primary-50 transition"
              >
                <Home className="h-3.5 w-3.5" /> Trang chủ
              </Link>
              <Link
                to="/explore"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stroke bg-canvas py-2.5 text-xs font-bold text-primary-800 hover:bg-primary-50 transition"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Trang Mentee
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
