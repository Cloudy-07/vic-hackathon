import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  ListChecks,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';
import { NetworkCanvas } from '../components/NetworkCanvas';
import { useAuth } from '../context/AuthContext';
import { COVERS, getUserAvatar } from '../lib/media';
import { MAJORS, parseStudentIdClient } from '../types';

const DEMO_ACCOUNTS = [
  {
    label: 'Mentor Minh Anh (Mẫu)',
    email: 'minhanh.mentor@unimentor.vn',
    pass: 'Unimentor@2026',
    badge: 'MENTOR',
  },
  {
    label: 'Mentee Mai Chi (K24 IT)',
    email: 'mentee@unimentor.edu.vn',
    pass: 'Student@123',
    badge: 'MEMBER',
  },
  {
    label: 'Mentor Minh Khôi (K20 IT)',
    email: 'khoi.mentor@unimentor.edu.vn',
    pass: 'Mentor@123',
    badge: 'MENTOR',
  },
  {
    label: 'Admin Quản trị hệ thống',
    email: 'admin@unimentor.edu.vn',
    pass: 'Unimentor@2026',
    badge: 'ADMIN',
  },
];

export const AuthPage: React.FC<{ initialMode?: 'login' | 'register' }> = ({ initialMode = 'login' }) => {
  const { login, register, systemStatus } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('minhanh.mentor@unimentor.vn');
  const [password, setPassword] = useState('Unimentor@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [bio, setBio] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode]);

  const parsedId = parseStudentIdClient(studentId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        if (!parsedId) {
          setError(
            'Mã sinh viên cần đúng chuẩn: 2 số khóa (15–26) + mã ngành (IT, GT, DA, EF, EL, DM, CE) + 3 số. VD: 23IT432'
          );
          setSubmitting(false);
          return;
        }
        await register({ email, password, fullName, studentId: parsedId.studentId, bio });
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Đã có lỗi xảy ra.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#f5f8f7] flex flex-col items-center justify-center p-4 sm:p-6">
      <NetworkCanvas />

      <div className="relative z-10 mb-4 flex w-full max-w-5xl items-center justify-between">
        <Link
          to="/welcome"
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 border border-[#d2e4de] px-3.5 py-2 text-xs font-bold text-[#0A5C36] shadow-sm hover:bg-[#eaf4f1] transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Trang chủ
        </Link>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-[#d2e4de] px-3 py-1 font-mono text-[11px] font-semibold text-[#4e6b63]">
          <span
            className={`h-2 w-2 rounded-full ${
              systemStatus?.synapse.connected ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          {systemStatus?.synapse.connected ? 'SynapseOne Live' : 'Đang kết nối'}
        </span>
      </div>

      <div className="elevate-3d relative z-10 grid w-full max-w-5xl overflow-hidden rounded-3xl border border-[#d2e4de] bg-white md:grid-cols-12">
        {/* Left Editorial Photo Cover Panel */}
        <div className="relative flex flex-col justify-between overflow-hidden p-7 lg:p-8 text-white md:col-span-5 min-h-[300px]">
          <img
            src={COVERS.teamWorkshop}
            alt="Buổi cố vấn nhóm Unimentor"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#063b22]/95 via-[#0a5c36]/80 to-[#063b22]/65" />

          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md border border-white/20">
              <Sparkles className="h-3.5 w-3.5 text-[#FF69B4]" />
              <span>AI Mentorship Platform</span>
            </span>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight">
              Uni<span className="text-[#FF69B4]">mentor</span>
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-pine-100/95 leading-relaxed">
              Không gian kết nối Mentor – Mentee 1–1 riêng tư, khoa học và tức thời dành cho sinh viên.
            </p>
          </div>

          <div className="relative z-10 mt-8 space-y-2.5">
            {[
              { icon: Bot, text: 'Giải đáp học thuật 24/7 qua AI Twin theo hồ sơ xác thực' },
              { icon: Zap, text: 'Điều động hỗ trợ khẩn cấp 20 phút & tự chuyển hàng chờ nếu chưa có người nhận' },
              { icon: ListChecks, text: 'Tổng hợp lộ trình học tập tự động sau buổi cố vấn 1–1' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.text}
                  className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/12 px-3.5 py-2.5 text-xs font-semibold backdrop-blur-md"
                >
                  <Icon className="h-4 w-4 shrink-0 text-[#FF69B4]" />
                  <span>{item.text}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex flex-col justify-center p-6 lg:p-9 md:col-span-7">
          <div className="flex rounded-2xl bg-[#edf4f1] p-1 border border-[#d2e4de]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 rounded-xl py-2.5 text-sm font-bold transition ${
                mode === 'login' ? 'bg-white text-[#0A5C36] shadow-sm' : 'text-[#4e6b63] hover:text-[#08211b]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 rounded-xl py-2.5 text-sm font-bold transition ${
                mode === 'register' ? 'bg-white text-[#0A5C36] shadow-sm' : 'text-[#4e6b63] hover:text-[#08211b]'
              }`}
            >
              Đăng ký Sinh viên
            </button>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#08211b] mb-1.5">Họ và tên *</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Văn Minh"
                      className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0A5C36] focus:bg-white transition"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-[#08211b]">Mã sinh viên *</label>
                      <span className="text-[11px] text-[#708c84] font-mono">VD: 23IT432</span>
                    </div>
                    <input
                      type="text"
                      required
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value.toUpperCase())}
                      placeholder="23IT432"
                      maxLength={7}
                      className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider outline-none focus:border-[#0A5C36] focus:bg-white transition"
                    />
                  </div>
                </div>

                {studentId.length > 0 && (
                  <div>
                    {parsedId ? (
                      <div className="inline-flex items-center gap-2 rounded-xl bg-[#eaf4f1] border border-[#a8cac0] px-3 py-1.5 text-xs font-semibold text-[#0A5C36]">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          {parsedId.cohort} · {parsedId.majorName}
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-amber-700">
                        Chuẩn mã SV: Khóa (15–26) + Ngành ({Object.keys(MAJORS).join(', ')}) + 3 số.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-[#08211b] mb-1.5">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="minhanh.mentor@unimentor.vn"
                className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0A5C36] focus:bg-white transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#08211b] mb-1.5">Mật khẩu *</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-[#0A5C36] focus:bg-white transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#708c84] hover:text-[#0A5C36]"
                  aria-label="Hiện/ẩn mật khẩu"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-bold text-[#08211b] mb-1.5">Mục tiêu học tập (tùy chọn)</label>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="VD: Muốn ôn CTDL&GT và chuẩn bị CV thực tập..."
                  className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#0A5C36] focus:bg-white transition"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0A5C36] px-5 py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#063B22] disabled:opacity-50 transition"
            >
              <span>{submitting ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-5 border-t border-[#eaf4f1] pt-4">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#4e6b63] mb-2.5">
                <UserCheck className="h-3.5 w-3.5 text-[#FF69B4]" />
                <span>Tài khoản mẫu (chọn để điền nhanh):</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const active = email === acc.email;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(acc.pass);
                        setError('');
                      }}
                      className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                        active
                          ? 'border-[#0A5C36] bg-[#eaf4f1]'
                          : 'border-[#d2e4de] bg-[#f5f8f7] hover:border-[#0A5C36]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0 pr-1.5">
                        <img
                          src={getUserAvatar({ email: acc.email })}
                          alt={acc.label}
                          className="h-6 w-6 shrink-0 rounded-full object-cover object-top border border-white shadow-sm"
                        />
                        <span className="font-semibold text-[#08211b] truncate">{acc.label}</span>
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold ${
                          acc.badge === 'ADMIN'
                            ? 'bg-slate-800 text-white'
                            : acc.badge === 'MENTOR'
                              ? 'bg-[#0A5C36] text-white'
                              : 'bg-blossom-100 text-[#d1247a]'
                        }`}
                      >
                        {acc.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
