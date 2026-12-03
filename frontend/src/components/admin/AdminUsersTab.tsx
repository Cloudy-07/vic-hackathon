import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Search, Star, UserMinus, UserPlus } from 'lucide-react';
import { getUserAvatar } from '../../lib/media';
import { MAJORS, MajorCode, PublicUser } from '../../types';

interface Props {
  users: PublicUser[];
  updatingUserId: string | null;
  onToggleMentor: (u: PublicUser) => void;
}

export const AdminUsersTab: React.FC<Props> = ({ users, updatingUserId, onToggleMentor }) => {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'MENTOR' | 'MENTEE' | 'PENDING'>('ALL');
  const [majorFilter, setMajorFilter] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => u.role !== 'ADMIN')
      .filter((u) => {
        if (roleFilter === 'MENTOR' && !u.isMentor) return false;
        if (roleFilter === 'MENTEE' && (u.isMentor || u.approvalStatus === 'PENDING')) return false;
        if (roleFilter === 'PENDING' && u.approvalStatus !== 'PENDING') return false;
        if (majorFilter && u.majorCode !== majorFilter) return false;
        if (q) {
          return (
            u.fullName.toLowerCase().includes(q) ||
            u.studentId.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [users, roleFilter, majorFilter, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stroke bg-white p-4 shadow-sm">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên, mã sinh viên, email..."
            className="w-full rounded-xl border border-stroke bg-canvas py-2 pl-9 pr-3 text-xs outline-none focus:border-primary-800 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'MENTOR', 'MENTEE', 'PENDING'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                roleFilter === r
                  ? 'bg-primary-800 text-white'
                  : 'bg-canvas border border-stroke text-secondary'
              }`}
            >
              {r === 'ALL' ? 'Tất cả' : r === 'MENTOR' ? 'Mentor' : r === 'MENTEE' ? 'Mentee' : 'Chờ duyệt'}
            </button>
          ))}

          <select
            value={majorFilter}
            onChange={(e) => setMajorFilter(e.target.value)}
            className="rounded-xl border border-stroke bg-white px-3 py-1.5 text-xs font-semibold text-ink outline-none"
          >
            <option value="">Tất cả 7 ngành</option>
            {(Object.keys(MAJORS) as MajorCode[]).map((code) => (
              <option key={code} value={code}>
                {code} · {MAJORS[code].shortName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-3xl border border-stroke bg-white shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-primary-50 bg-canvas text-[11px] uppercase text-muted">
                <th className="py-3.5 pl-5 pr-3">Thành viên</th>
                <th className="py-3.5 px-3">MSSV · Khóa</th>
                <th className="py-3.5 px-3">Chuyên ngành</th>
                <th className="py-3.5 px-3">Vai trò</th>
                <th className="py-3.5 px-3">Hiệu suất</th>
                <th className="py-3.5 pl-3 pr-5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-primary-50">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-canvas/70 transition">
                  <td className="py-3.5 pl-5 pr-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={getUserAvatar(u)}
                        alt={u.fullName}
                        className="h-9 w-9 shrink-0 rounded-xl object-cover object-top border border-stroke"
                      />
                      <div className="min-w-0">
                        <p className="font-extrabold text-ink truncate">{u.fullName}</p>
                        <p className="text-[11px] text-muted truncate">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 font-mono font-semibold text-ink whitespace-nowrap">
                    {u.studentId} · {u.cohort}
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <span
                      className="rounded-lg px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: MAJORS[u.majorCode]?.color || 'rgb(var(--primary-800))' }}
                    >
                      {MAJORS[u.majorCode]?.shortName || u.majorCode}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    {u.isMentor ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 border border-stroke-strong px-2.5 py-0.5 text-[11px] font-bold text-primary-800">
                        <span className={`h-1.5 w-1.5 rounded-full ${u.isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        Mentor
                      </span>
                    ) : u.approvalStatus === 'PENDING' ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        Chờ duyệt
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        Mentee
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap text-secondary">
                    {u.isMentor ? (
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <span>{u.sessionsCompleted || 0} buổi</span>
                        <span>·</span>
                        <span>{u.sosResolved || 0} SOS</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {(u.ratingAvg || 5).toFixed(1)}
                        </span>
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted">Thành viên học tập</span>
                    )}
                  </td>
                  <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {u.isMentor && (
                        <Link
                          to={`/mentors/${u.id}`}
                          className="rounded-lg border border-stroke bg-white px-2.5 py-1 text-[11px] font-bold text-primary-800 hover:border-primary-800"
                        >
                          Hồ sơ
                        </Link>
                      )}
                      <button
                        type="button"
                        disabled={updatingUserId === u.id}
                        onClick={() => onToggleMentor(u)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          u.isMentor
                            ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'bg-primary-800 text-white hover:bg-primary-600'
                        }`}
                      >
                        {updatingUserId === u.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : u.isMentor ? (
                          <>
                            <UserMinus className="h-3 w-3" /> Thu hồi Mentor
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3 w-3" /> Cấp Mentor
                          </>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
