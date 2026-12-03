import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  CheckCheck,
  Cloud,
  ExternalLink,
  FileCheck2,
  Home,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AdminApplicationsTab } from '../components/admin/AdminApplicationsTab';
import { AdminContentTab } from '../components/admin/AdminContentTab';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminSessionsTab } from '../components/admin/AdminSessionsTab';
import { AdminUsersTab } from '../components/admin/AdminUsersTab';
import { PageScrollEffects, SiteFooter } from '../components/PageExperience';
import { AdminDashboardData, AdminTab } from '../components/admin/adminTypes';
import { SynapseStatusModal } from '../components/SynapseStatusModal';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { getUserAvatar } from '../lib/media';
import { ContentSubmission, MentorApplication, PublicUser } from '../types';

const TAB_META: Record<AdminTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Tổng quan quản trị',
    subtitle: 'Theo dõi sức khỏe hệ thống và xử lý nhanh những hạng mục đang chờ.',
  },
  applications: {
    title: 'Hồ sơ Mentor chờ duyệt',
    subtitle: 'Thẩm định năng lực, tài liệu đính kèm và kích hoạt AI Twin 24/7 cho Cố vấn.',
  },
  content: {
    title: 'Duyệt bài viết & Tài liệu',
    subtitle: 'Kiểm duyệt bài chia sẻ kinh nghiệm và tài liệu học tập trước khi hiển thị cho sinh viên.',
  },
  users: {
    title: 'Quản lý tài khoản',
    subtitle: 'Tra cứu thành viên K15–K26, theo dõi hiệu suất và quản lý trạng thái Cố vấn.',
  },
  sessions: {
    title: 'Giám sát Lịch hẹn & Phiên SOS',
    subtitle: 'Theo dõi lịch cố vấn 1–1 và các phiên điều động hỗ trợ khẩn cấp 20 phút trên toàn hệ thống.',
  },
};

export const AdminPage: React.FC = () => {
  const {
    user,
    sseConnected,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    subscribeRealtime,
    pushToast,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const scrollRootRef = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [synapseOpen, setSynapseOpen] = useState(false);

  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [appFilter, setAppFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [appNotes, setAppNotes] = useState<Record<string, string>>({});
  const [processingAppId, setProcessingAppId] = useState<string | null>(null);

  const [contentTypeFilter, setContentTypeFilter] = useState<'ALL' | 'POST' | 'DOCUMENT'>('ALL');
  const [contentStatusFilter, setContentStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [contentNotes, setContentNotes] = useState<Record<string, string>>({});
  const [processingContentId, setProcessingContentId] = useState<string | null>(null);

  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await apiRequest<AdminDashboardData>('/api/admin/dashboard');
        setData(res);
      } catch (err) {
        pushToast('Không tải được dữ liệu quản trị', (err as Error).message, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    if (user?.role === 'ADMIN') loadDashboard();
    else setLoading(false);
  }, [user?.role, loadDashboard]);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (
        [
          'MENTOR_APPLICATION_NEW',
          'BOOKING_CREATED',
          'BOOKING_UPDATED',
          'BOOKING_COMPLETED',
          'SOS_CREATED',
          'SOS_CLAIMED',
          'SOS_RESOLVED',
        ].includes(ev.eventType)
      ) {
        loadDashboard(true);
      }
    });
  }, [subscribeRealtime, loadDashboard]);

  const handleReviewApplication = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setProcessingAppId(id);
    try {
      const res = await apiRequest<{
        application: MentorApplication;
        indexedInfo?: { chunkCount: number };
      }>(`/api/admin/applications/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNote: appNotes[id] || '' }),
      });
      await loadDashboard(true);
      pushToast(
        decision === 'APPROVED'
          ? `Đã phê duyệt Cố vấn ${res.application.userName}`
          : `Đã từ chối hồ sơ ${res.application.userName}`,
        decision === 'APPROVED'
          ? `AI Twin đã nạp ${res.indexedInfo?.chunkCount || 1} khối tri thức và đồng bộ Cây gia phả.`
          : undefined,
        decision === 'APPROVED' ? 'pine' : 'blossom'
      );
    } catch (err) {
      pushToast('Thao tác phê duyệt thất bại', (err as Error).message, 'error');
    } finally {
      setProcessingAppId(null);
    }
  };

  const handleReviewContent = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setProcessingContentId(id);
    try {
      const res = await apiRequest<{ item: ContentSubmission }>(`/api/admin/content/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNote: contentNotes[id] || '' }),
      });
      await loadDashboard(true);
      pushToast(
        decision === 'APPROVED'
          ? `Đã phê duyệt ${res.item.type === 'DOCUMENT' ? 'tài liệu' : 'bài viết'}`
          : `Đã từ chối ${res.item.type === 'DOCUMENT' ? 'tài liệu' : 'bài viết'}`,
        res.item.title,
        decision === 'APPROVED' ? 'pine' : 'blossom'
      );
    } catch (err) {
      pushToast('Không thể kiểm duyệt nội dung', (err as Error).message, 'error');
    } finally {
      setProcessingContentId(null);
    }
  };

  const handleToggleMentorStatus = async (targetUser: PublicUser) => {
    const nextStatus = targetUser.isMentor ? 'NONE' : 'APPROVED';
    setUpdatingUserId(targetUser.id);
    try {
      await apiRequest(`/api/admin/users/${targetUser.id}/mentor-status`, {
        method: 'POST',
        body: JSON.stringify({ approvalStatus: nextStatus }),
      });
      await loadDashboard(true);
      pushToast(
        nextStatus === 'APPROVED'
          ? `Đã cấp quyền Cố vấn cho ${targetUser.fullName}`
          : `Đã thu hồi quyền Cố vấn của ${targetUser.fullName}`
      );
    } catch (err) {
      pushToast('Cập nhật thất bại', (err as Error).message, 'error');
    } finally {
      setUpdatingUserId(null);
    }
  };

  if (user?.role !== 'ADMIN') {
    return (
      <div ref={scrollRootRef} id="admin-shell" className="min-h-screen bg-canvas flex flex-col">
        <PageScrollEffects rootRef={scrollRootRef} topOffset={0} />
        <div className="flex flex-1 items-center justify-center p-6">
          <div data-scroll-reveal className="max-w-md rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-card">
            <ShieldCheck className="mx-auto h-12 w-12 text-rose-400 mb-3" />
            <h1 className="text-base font-extrabold text-ink">Khu vực dành riêng cho Quản trị viên</h1>
            <p className="mt-1.5 text-xs text-secondary">
              Vui lòng đăng nhập bằng tài khoản <code className="font-mono">admin@unimentor.edu.vn</code>.
            </p>
            <Link to="/" className="mt-5 inline-block rounded-xl bg-primary-800 px-4 py-2 text-xs font-bold text-white">
              Về trang chính
            </Link>
          </div>
        </div>
        <SiteFooter />
      </div>
    );
  }

  const kpis = data?.kpis;
  const pendingApps = kpis?.pendingApplications || 0;
  const pendingContent = kpis?.pendingContent || 0;

  const sidebarItems: Array<{
    key: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    pinkBadge?: boolean;
  }> = [
    { key: 'overview', label: 'Thống kê tổng quan', icon: LayoutDashboard },
    { key: 'applications', label: 'Hồ sơ Mentor', icon: UserCheck, badge: pendingApps, pinkBadge: true },
    { key: 'content', label: 'Bài viết & Tài liệu', icon: FileCheck2, badge: pendingContent, pinkBadge: true },
    { key: 'users', label: 'Quản lý tài khoản', icon: Users, badge: kpis?.totalUsers },
    { key: 'sessions', label: 'Lịch hẹn & SOS', icon: CalendarClock },
  ];

  return (
    <div ref={scrollRootRef} id="admin-shell" className="min-h-screen w-full max-w-full overflow-x-clip bg-canvas flex text-ink">
      <PageScrollEffects rootRef={scrollRootRef} topOffset={64} />
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-stroke bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-primary-50 px-5">
          <Link to="/welcome" className="flex items-center gap-2.5 group" title="Về Trang chủ Unimentor">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-primary-800 text-white shadow-sm">
              <Sparkles className="h-4.5 w-4.5 text-accent-200" />
            </div>
            <div className="leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-primary-800">
                Uni<span className="text-accent-600">mentor</span>
              </span>
              <span className="block text-[10px] font-bold text-muted">Quản trị hệ thống</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden rounded-lg p-1 text-secondary hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-4">
          <div className="rounded-2xl border border-stroke-strong bg-primary-50 p-3 flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-800 text-white shadow-sm">
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-primary-800">Khu vực quản trị</p>
              <p className="text-[11px] text-secondary truncate">Duyệt hồ sơ & nội dung</p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div>
            <p className="px-3 mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-muted">
              Quản trị hệ thống
            </p>
            <nav className="space-y-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.key);
                      setSidebarOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                      active
                        ? 'bg-primary-800 text-white shadow-sm'
                        : 'text-secondary hover:bg-primary-50/70 hover:text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className={`h-4 w-4 ${active ? 'text-accent-700' : 'text-primary-800'}`} />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          item.pinkBadge
                            ? 'bg-accent-100 text-accent-800'
                            : active
                              ? 'bg-white/20 text-white'
                              : 'bg-subtle text-primary-800'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div>
            <p className="px-3 mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-muted">
              Kiểm tra trình duyệt
            </p>
            <div className="space-y-1">
              <Link
                to="/welcome"
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold text-secondary hover:bg-primary-50/70 hover:text-primary-800 transition"
              >
                <span className="flex items-center gap-2.5">
                  <Home className="h-4 w-4 text-primary-800" />
                  Trang chủ
                </span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60" />
              </Link>
              <Link
                to="/explore"
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold text-secondary hover:bg-primary-50/70 hover:text-primary-800 transition"
              >
                <span className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 text-primary-800" />
                  Kiểm tra trang Mentee
                </span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60" />
              </Link>
              <button
                type="button"
                onClick={() => setSynapseOpen(true)}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold text-secondary hover:bg-primary-50/70 hover:text-primary-800 transition"
              >
                <span className="flex items-center gap-2.5">
                  <Cloud className="h-4 w-4 text-emerald-600" />
                  Hạ tầng SynapseOne
                </span>
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-primary-50 bg-canvas p-4 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src={getUserAvatar(user)}
              alt={user.fullName}
              className="h-9 w-9 rounded-xl object-cover object-top border border-stroke"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-extrabold text-ink">{user.fullName}</p>
              <p className="truncate text-[10px] text-muted">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
          >
            <LogOut className="h-3.5 w-3.5" /> Đăng xuất
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-stroke bg-white/95 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-stroke bg-white text-ink"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav className="flex items-center gap-1 text-xs font-bold">
              <Link
                to="/welcome"
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-secondary hover:bg-primary-50 hover:text-primary-800 transition whitespace-nowrap"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Trang chủ</span>
              </Link>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary-50 border border-stroke-strong px-3 py-1.5 text-primary-800 whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Quản lý hệ thống</span>
              </button>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-stroke bg-canvas px-3 py-1 text-[11px] font-semibold text-secondary">
              <span className={`h-2 w-2 rounded-full ${sseConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
              Realtime
            </span>

            <button
              type="button"
              onClick={() => loadDashboard()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stroke bg-white px-3 py-1.5 text-xs font-bold text-primary-800 hover:bg-primary-50 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Làm mới</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-stroke bg-white text-secondary hover:border-primary-800"
              >
                <Bell className="h-4 w-4" />
                {(unreadCount > 0 || (kpis?.pendingTotal || 0) > 0) && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent-400 px-1 text-[10px] font-bold text-primary-800">
                    {unreadCount || kpis?.pendingTotal}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-stroke bg-white shadow-xl overflow-hidden z-50">
                  <div className="flex items-center justify-between border-b border-primary-50 px-4 py-3">
                    <span className="text-xs font-extrabold text-ink">Thông báo quản trị</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-primary-800"
                      >
                        <CheckCheck className="h-3.5 w-3.5" /> Đã đọc
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-primary-50">
                    {notifications.length === 0 ? (
                      <p className="p-5 text-center text-xs text-muted">Không có thông báo mới.</p>
                    ) : (
                      notifications.slice(0, 10).map((n) => (
                        <div key={n.id} className="px-4 py-2.5 text-xs">
                          <p className="font-bold text-ink">{n.title}</p>
                          <p className="mt-0.5 text-[11px] text-secondary line-clamp-2">{n.body}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6 space-y-6 max-w-7xl w-full mx-auto">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                <Link to="/welcome" className="hover:text-primary-800">
                  Trang chủ
                </Link>
                <span>›</span>
                <span className="text-secondary">Quản trị hệ thống</span>
                {activeTab !== 'overview' && (
                  <>
                    <span>›</span>
                    <span className="text-primary-800 font-bold">{TAB_META[activeTab].title}</span>
                  </>
                )}
              </div>
              <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                {TAB_META[activeTab].title}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-secondary">{TAB_META[activeTab].subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stroke bg-white px-3.5 py-2 text-xs font-bold text-primary-800 hover:border-primary-800 transition"
              >
                <Users className="h-3.5 w-3.5" /> Người dùng
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('content')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stroke bg-white px-3.5 py-2 text-xs font-bold text-primary-800 hover:border-primary-800 transition"
              >
                <FileCheck2 className="h-3.5 w-3.5" /> Kiểm duyệt
                {pendingContent > 0 && (
                  <span className="rounded-full bg-accent-100 px-1.5 py-0.2 text-[10px] font-extrabold text-accent-700">
                    {pendingContent}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('applications')}
                className="inline-flex items-center gap-2 rounded-xl bg-primary-800 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-primary-600 transition"
              >
                <UserCheck className="h-3.5 w-3.5" /> Duyệt Mentor
                {pendingApps > 0 && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.2 text-[10px] font-extrabold text-amber-900">
                    {pendingApps}
                  </span>
                )}
              </button>
            </div>
          </div>

          {loading || !data || !kpis ? (
            <div className="flex h-64 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary-800" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <AdminOverviewTab
                  data={data}
                  processingAppId={processingAppId}
                  onNavigateTab={setActiveTab}
                  onOpenPendingApps={() => {
                    setAppFilter('PENDING');
                    setActiveTab('applications');
                  }}
                  onOpenPendingContent={(type) => {
                    setContentTypeFilter(type);
                    setContentStatusFilter('PENDING');
                    setActiveTab('content');
                  }}
                  onApproveApplication={(id) => handleReviewApplication(id, 'APPROVED')}
                />
              )}

              {activeTab === 'applications' && (
                <AdminApplicationsTab
                  applications={data.applications}
                  counts={{
                    pending: kpis.pendingApplications,
                    approved: kpis.approvedApplications,
                    rejected: kpis.rejectedApplications,
                  }}
                  filter={appFilter}
                  onFilterChange={setAppFilter}
                  notes={appNotes}
                  onNoteChange={(id, value) => setAppNotes((prev) => ({ ...prev, [id]: value }))}
                  processingId={processingAppId}
                  onReview={handleReviewApplication}
                />
              )}

              {activeTab === 'content' && (
                <AdminContentTab
                  items={data.contentItems}
                  typeFilter={contentTypeFilter}
                  statusFilter={contentStatusFilter}
                  onTypeFilterChange={setContentTypeFilter}
                  onStatusFilterChange={setContentStatusFilter}
                  notes={contentNotes}
                  onNoteChange={(id, value) => setContentNotes((prev) => ({ ...prev, [id]: value }))}
                  processingId={processingContentId}
                  onReview={handleReviewContent}
                />
              )}

              {activeTab === 'users' && (
                <AdminUsersTab
                  users={data.users}
                  updatingUserId={updatingUserId}
                  onToggleMentor={handleToggleMentorStatus}
                />
              )}

              {activeTab === 'sessions' && (
                <AdminSessionsTab bookings={data.bookings} sosTickets={data.sosTickets} />
              )}
            </>
          )}
        </main>
        <SiteFooter onSynapseOpen={() => setSynapseOpen(true)} />
      </div>

      <SynapseStatusModal open={synapseOpen} onClose={() => setSynapseOpen(false)} />
    </div>
  );
};
