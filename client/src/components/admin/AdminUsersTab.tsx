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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d2e4de] bg-white p-4 shadow-sm">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#708c84]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên, mã sinh viên, email..."
            className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] py-2 pl-9 pr-3 text-xs outline-none focus:border-[#0A5C36] focus:bg-white"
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
                  ? 'bg-[#0A5C36] text-white'
                  : 'bg-[#f5f8f7] border border-[#d2e4de] text-[#4e6b63]'
              }`}
            >
              {r === 'ALL' ? 'Tất cả' : r === 'MENTOR' ? 'Mentor' : r === 'MENTEE' ? 'Mentee' : 'Chờ duyệt'}
            </button>
          ))}

          <select
            value={majorFilter}
            onChange={(e) => setMajorFilter(e.target.value)}
            className="rounded-xl border border-[#d2e4de] bg-white px-3 py-1.5 text-xs font-semibold text-[#08211b] outline-none"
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

      <div className="rounded-3xl border border-[#d2e4de] bg-white shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#eaf4f1] bg-[#f5f8f7] text-[11px] uppercase text-[#708c84]">
                <th className="py-3.5 pl-5 pr-3">Thành viên</th>
                <th className="py-3.5 px-3">MSSV · Khóa</th>
                <th className="py-3.5 px-3">Chuyên ngành</th>
                <th className="py-3.5 px-3">Vai trò</th>
                <th className="py-3.5 px-3">Hiệu suất</th>
                <th className="py-3.5 pl-3 pr-5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eaf4f1]">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-[#f5f8f7]/70 transition">
                  <td className="py-3.5 pl-5 pr-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={getUserAvatar(u)}
                        alt={u.fullName}
                        className="h-9 w-9 shrink-0 rounded-xl object-cover object-top border border-[#d2e4de]"
                      />
                      <div className="min-w-0">
                        <p className="font-extrabold text-[#08211b] truncate">{u.fullName}</p>
                        <p className="text-[11px] text-[#708c84] truncate">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 font-mono font-semibold text-[#08211b] whitespace-nowrap">
                    {u.studentId} · {u.cohort}
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <span
                      className="rounded-lg px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: MAJORS[u.majorCode]?.color || '#0A5C36' }}
                    >
                      {MAJORS[u.majorCode]?.shortName || u.majorCode}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    {u.isMentor ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf4f1] border border-[#a8cac0] px-2.5 py-0.5 text-[11px] font-bold text-[#0A5C36]">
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
                  <td className="py-3.5 px-3 whitespace-nowrap text-[#4e6b63]">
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
                      <span className="text-[11px] text-[#708c84]">Thành viên học tập</span>
                    )}
                  </td>
                  <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {u.isMentor && (
                        <Link
                          to={`/mentors/${u.id}`}
                          className="rounded-lg border border-[#d2e4de] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0A5C36] hover:border-[#0A5C36]"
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
                            : 'bg-[#0A5C36] text-white hover:bg-[#063B22]'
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
