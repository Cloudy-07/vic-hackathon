import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  CheckCheck,
  ChevronDown,
  Cloud,
  Compass,
  GraduationCap,
  Home,
  ListChecks,
  LogOut,
  Menu,
  Network,
  Radio,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getUserAvatar } from '../lib/media';
import { NetworkCanvas } from './NetworkCanvas';
import { SynapseStatusModal } from './SynapseStatusModal';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    systemStatus,
    sseConnected,
    notifications,
    unreadCount,
    toasts,
    dismissToast,
    logout,
    toggleOnline,
    markAllNotificationsRead,
  } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [synapseOpen, setSynapseOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const isAdmin = user?.role === 'ADMIN';
  const navItems: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accent?: boolean;
  }> = isAdmin
    ? [
        { to: '/welcome', label: 'Trang chủ', icon: Home },
        { to: '/admin', label: 'Quản lý hệ thống', icon: ShieldCheck },
      ]
    : [
        { to: '/welcome', label: 'Trang chủ', icon: Home },
        { to: '/', label: 'Tìm Mentor', icon: Compass },
        { to: '/sos', label: 'SOS 15p', icon: Zap, accent: true },
        { to: '/sessions', label: 'Lịch hẹn', icon: Calendar },
        { to: '/roadmaps', label: 'Lộ trình', icon: ListChecks },
        { to: '/graph', label: 'Cây tri thức', icon: Network },
      ];

  const roleLabel = isAdmin ? 'Quản trị viên' : user?.isMentor ? 'Mentor' : 'Mentee';

  return (
    <div className="relative min-h-screen w-full max-w-full overflow-x-clip bg-[#f5f8f7] flex flex-col">
      <NetworkCanvas />

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 w-full border-b border-[#d2e4de]/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] w-full max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
          {/* Logo */}
          <Link to={isAdmin ? '/admin' : '/'} className="flex shrink-0 items-center gap-2 group">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0A5C36] to-[#063B22] text-white shadow-sm ring-1 ring-blossom-300/40 group-hover:scale-105 transition">
              <Sparkles className="h-5 w-5 text-blossom-200" />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#FF69B4]" />
            </div>
            <div className="leading-tight whitespace-nowrap">
              <span className="text-base font-extrabold tracking-tight text-[#0A5C36]">
                Uni<span className="text-[#FF69B4]">mentor</span>
              </span>
              <span className="hidden 2xl:block text-[10px] font-medium text-[#708c84]">AI Mentorship</span>
            </div>
          </Link>

          {/* Desktop Centered Nav Pills */}
          <nav className="hidden lg:flex min-w-0 items-center gap-0.5 xl:gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 xl:px-3 py-2 text-xs xl:text-[13px] font-semibold transition ${
                      isActive
                        ? item.accent
                          ? 'bg-[#fff0f7] text-[#d1247a] border border-blossom-200 shadow-sm'
                          : 'bg-[#eaf4f1] text-[#0A5C36] border border-[#a8cac0] shadow-sm'
                        : 'text-[#4e6b63] hover:bg-[#eaf4f1]/60 hover:text-[#08211b]'
                    }`
                  }
                >
                  <Icon className={`h-4 w-4 shrink-0 ${item.accent ? 'text-[#FF69B4]' : ''}`} />
                  <span>{item.label}</span>
                  {item.accent && (
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF69B4] opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF69B4]" />
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* SynapseOne Live Pill */}
            <button
              onClick={() => setSynapseOpen(true)}
              className={`hidden 2xl:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                systemStatus?.synapse.connected
                  ? 'border-[#d2e4de] bg-[#eaf4f1] text-[#0A5C36] hover:bg-pine-100'
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
              title="Xem bảng ánh xạ & trạng thái dịch vụ SynapseOne"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>SynapseOne</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  systemStatus?.synapse.connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </button>

            {/* Mentor SOS Online Switch */}
            {user?.isMentor && (
              <button
                onClick={() => toggleOnline(!user.isOnline)}
                className={`hidden xl:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                  user.isOnline
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
                title="Bật/tắt trạng thái trực tuyến tiếp nhận yêu cầu SOS 15 phút"
              >
                <Radio className={`h-3.5 w-3.5 ${user.isOnline ? 'text-emerald-600 animate-pulse' : ''}`} />
                {user.isOnline ? 'SOS Online' : 'SOS Offline'}
              </button>
            )}

            {/* Notification Bell */}
            {user && (
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setAccountOpen(false);
                  }}
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#d2e4de] bg-white text-[#4e6b63] hover:border-[#0A5C36] hover:text-[#0A5C36] transition"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF69B4] px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-[#d2e4de] bg-white shadow-xl overflow-hidden z-50">
                    <div className="flex items-center justify-between border-b border-[#eaf4f1] px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#08211b]">Thông báo</span>
                        {sseConnected && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Live
                          </span>
                        )}
                      </div>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllNotificationsRead}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A5C36] hover:underline"
                        >
                          <CheckCheck className="h-3.5 w-3.5" /> Đã đọc hết
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#eaf4f1]">
                      {notifications.length === 0 ? (
                        <p className="p-6 text-center text-xs text-[#708c84]">Chưa có thông báo nào.</p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              setNotifOpen(false);
                              if (n.link) navigate(n.link);
                            }}
                            className={`w-full px-4 py-3 text-left transition hover:bg-[#f5f8f7] ${
                              !n.read ? 'bg-[#eaf4f1]/60' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-[#08211b]">{n.title}</p>
                              {!n.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#FF69B4]" />}
                            </div>
                            <p className="mt-0.5 text-xs text-[#4e6b63] line-clamp-2">{n.body}</p>
                            <p className="mt-1 text-[10px] text-[#708c84]">
                              {new Date(n.createdAt).toLocaleString('vi-VN')}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Account Pill + Dropdown Menu (matching Unimentor V1 screenshot) */}
            {user && (
              <div className="relative" ref={accountRef}>
                <button
                  onClick={() => {
                    setAccountOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-2xl border border-[#d2e4de] bg-white pl-1.5 pr-2.5 py-1 hover:border-[#0A5C36] transition"
                >
                  <img
                    src={getUserAvatar(user)}
                    alt={user.fullName}
                    className="h-8 w-8 rounded-xl object-cover object-[50%_18%] border border-[#d2e4de]"
                  />
                  <div className="hidden sm:block text-left leading-tight">
                    <span className="block text-xs font-bold text-[#08211b] max-w-[120px] truncate">
                      {user.fullName}
                    </span>
                    <span className="block text-[10px] font-medium text-[#708c84]">
                      {roleLabel} · {user.studentId}
                    </span>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-[#708c84]" />
                </button>

                {accountOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-[#d2e4de] bg-white shadow-xl overflow-hidden z-50">
                    <div className="flex items-center gap-3 border-b border-[#eaf4f1] bg-[#f5f8f7] px-4 py-3">
                      <img
                        src={getUserAvatar(user)}
                        alt={user.fullName}
                        className="h-10 w-10 shrink-0 rounded-xl object-cover object-[50%_18%] border border-[#d2e4de]"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#08211b]">{user.fullName}</p>
                        <p className="truncate text-[11px] text-[#708c84]">{user.email}</p>
                      </div>
                    </div>

                    <div className="p-1.5 space-y-0.5 text-xs font-semibold text-[#08211b]">
                      {isAdmin ? (
                        <>
                          <Link
                            to="/admin"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#eaf4f1] hover:text-[#0A5C36]"
                          >
                            <ShieldCheck className="h-4 w-4 text-[#0A5C36]" /> Quản lý hệ thống
                          </Link>
                          <Link
                            to="/welcome"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#eaf4f1] hover:text-[#0A5C36]"
                          >
                            <Home className="h-4 w-4 text-[#4e6b63]" /> Trang chủ
                          </Link>
                        </>
                      ) : (
                        <>
                          <Link
                            to="/"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#eaf4f1] hover:text-[#0A5C36]"
                          >
                            <Compass className="h-4 w-4 text-[#0A5C36]" /> Tìm Mentor & AI Matching
                          </Link>
                          <Link
                            to="/sessions"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#eaf4f1] hover:text-[#0A5C36]"
                          >
                            <Calendar className="h-4 w-4 text-[#0A5C36]" /> Lịch hẹn 1–1 của tôi
                          </Link>
                          <Link
                            to="/roadmaps"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#eaf4f1] hover:text-[#0A5C36]"
                          >
                            <ListChecks className="h-4 w-4 text-[#0A5C36]" /> Auto-Roadmap học tập
                          </Link>
                          <Link
                            to="/graph"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#eaf4f1] hover:text-[#0A5C36]"
                          >
                            <Network className="h-4 w-4 text-[#0A5C36]" /> Cây gia phả tri thức
                          </Link>
                          {user.isMentor && (
                            <Link
                              to={`/mentors/${user.id}`}
                              onClick={() => setAccountOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#eaf4f1] hover:text-[#0A5C36]"
                            >
                              <Sparkles className="h-4 w-4 text-[#FF69B4]" /> Hồ sơ & AI Twin của tôi
                            </Link>
                          )}
                          {!user.isMentor && (
                            <Link
                              to="/become-mentor"
                              onClick={() => setAccountOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#fff0f7] hover:text-[#d1247a]"
                            >
                              <GraduationCap className="h-4 w-4 text-[#FF69B4]" /> Đăng ký làm Mentor
                            </Link>
                          )}
                          <Link
                            to="/welcome"
                            onClick={() => setAccountOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-[#eaf4f1] hover:text-[#0A5C36]"
                          >
                            <Home className="h-4 w-4 text-[#4e6b63]" /> Trang giới thiệu Unimentor
                          </Link>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          setSynapseOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-[#eaf4f1] hover:text-[#0A5C36]"
                      >
                        <Cloud className="h-4 w-4 text-[#4e6b63]" /> Hạ tầng SynapseOne
                      </button>
                    </div>

                    <div className="border-t border-[#eaf4f1] p-1.5">
                      <button
                        onClick={() => {
                          setAccountOpen(false);
                          logout();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
                      >
                        <LogOut className="h-4 w-4" /> Đăng xuất
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mobile Hamburger */}
            <button
              onClick={() => setMobileMenu((v) => !v)}
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-[#d2e4de] bg-white text-[#08211b]"
            >
              {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenu && (
          <div className="lg:hidden border-t border-[#eaf4f1] bg-white px-4 py-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileMenu(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold ${
                      isActive ? 'bg-[#eaf4f1] text-[#0A5C36]' : 'text-[#4e6b63]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              );
            })}
            {user && !user.isMentor && user.role !== 'ADMIN' && (
              <NavLink
                to="/become-mentor"
                onClick={() => setMobileMenu(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#d1247a]"
              >
                <GraduationCap className="h-4 w-4" /> Làm Mentor
              </NavLink>
            )}
            {user?.role === 'ADMIN' && (
              <NavLink
                to="/admin"
                onClick={() => setMobileMenu(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#0A5C36]"
              >
                <ShieldCheck className="h-4 w-4" /> Duyệt Mentor
              </NavLink>
            )}
          </div>
        )}
      </header>

      {/* Warning banner if SynapseOne credentials missing */}
      {systemStatus && !systemStatus.synapse.connected && (
        <div className="relative z-10 bg-amber-50 border-b border-amber-200 px-4 py-2.5">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span>
              ⚠️ <strong>Chưa kết nối SynapseOne:</strong> Hãy điền <code className="font-mono bg-amber-100 px-1 rounded">SYNAPSEONE_API_KEY</code> vào tệp <code className="font-mono bg-amber-100 px-1 rounded">.env</code> rồi khởi động lại server.
            </span>
            <button
              onClick={() => setSynapseOpen(true)}
              className="rounded-lg bg-amber-700 px-2.5 py-1 font-semibold text-white hover:bg-amber-800"
            >
              Xem chi tiết kết nối
            </button>
          </div>
        </div>
      )}

      {/* Admin Preview Strip when Admin inspects Mentee pages */}
      {isAdmin && (
        <div className="relative z-10 border-b border-[#a8cac0] bg-[#eaf4f1] px-4 py-2">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs text-[#0A5C36]">
            <span className="font-semibold">
              Chế độ kiểm tra giao diện công khai (Quản trị viên)
            </span>
            <Link
              to="/admin"
              className="rounded-lg bg-[#0A5C36] px-3 py-1 font-bold text-white hover:bg-[#063B22] transition"
            >
              ← Quay lại Quản lý hệ thống
            </Link>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 py-6 sm:px-6">{children}</main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#d2e4de] bg-white/80 py-4 text-center text-xs text-[#4e6b63] backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <span>
            <strong className="text-[#0A5C36]">Unimentor</strong> · Next-Gen AI Mentorship Platform (VIC Hackathon MVP)
          </span>
          <div className="flex items-center gap-4">
            <Link to="/welcome" className="font-semibold text-[#4e6b63] hover:text-[#0A5C36]">
              Trang giới thiệu
            </Link>
            <button
              onClick={() => setSynapseOpen(true)}
              className="font-semibold text-[#0A5C36] hover:text-[#FF69B4] transition"
            >
              Kiến trúc 10 dịch vụ SynapseOne ↗
            </button>
          </div>
        </div>
      </footer>

      {/* Live Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] sm:w-full max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 shadow-lg backdrop-blur bg-white/95 ${
              t.tone === 'error'
                ? 'border-rose-200'
                : t.tone === 'blossom'
                  ? 'border-blossom-200'
                  : 'border-[#a8cac0]'
            }`}
          >
            <div>
              <p
                className={`text-xs font-bold ${
                  t.tone === 'error'
                    ? 'text-rose-700'
                    : t.tone === 'blossom'
                      ? 'text-[#d1247a]'
                      : 'text-[#0A5C36]'
                }`}
              >
                {t.title}
              </p>
              {t.body && <p className="mt-0.5 text-xs text-[#4e6b63]">{t.body}</p>}
            </div>
            <button onClick={() => dismissToast(t.id)} className="text-[#708c84] hover:text-[#08211b]">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <SynapseStatusModal open={synapseOpen} onClose={() => setSynapseOpen(false)} />
    </div>
  );
};
