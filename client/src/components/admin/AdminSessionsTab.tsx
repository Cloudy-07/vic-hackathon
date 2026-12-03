import React, { useState } from 'react';
import { CalendarClock, Zap } from 'lucide-react';
import { Booking, SosTicket } from '../../types';

interface Props {
  bookings: Booking[];
  sosTickets: SosTicket[];
}

const BOOKING_STATUS_LABEL: Record<Booking['status'], string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  REJECTED: 'Từ chối',
};

const SOS_STATUS_LABEL: Record<SosTicket['status'], string> = {
  OPEN: 'Điều động khẩn 20p',
  WAITING: 'Hàng chờ · Tiếp tục đợi',
  CLAIMED: 'Đang hỗ trợ',
  RESOLVED: 'Hoàn tất hỗ trợ',
  EXPIRED: 'Hết thời gian',
};

export const AdminSessionsTab: React.FC<Props> = ({ bookings, sosTickets }) => {
  const [subTab, setSubTab] = useState<'BOOKINGS' | 'SOS'>('BOOKINGS');

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('BOOKINGS')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
            subTab === 'BOOKINGS'
              ? 'bg-[#0A5C36] text-white shadow-sm'
              : 'bg-white border border-[#d2e4de] text-[#4e6b63]'
          }`}
        >
          <CalendarClock className="h-4 w-4" />
          Lịch hẹn 1–1 ({bookings.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('SOS')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
            subTab === 'SOS'
              ? 'bg-[#FF69B4] text-white shadow-sm'
              : 'bg-white border border-[#d2e4de] text-[#4e6b63]'
          }`}
        >
          <Zap className="h-4 w-4" />
          Phiên hỗ trợ SOS ({sosTickets.length})
        </button>
      </div>

      {subTab === 'BOOKINGS' ? (
        <div className="rounded-3xl border border-[#d2e4de] bg-white shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#eaf4f1] bg-[#f5f8f7] text-[11px] uppercase text-[#708c84]">
                  <th className="py-3.5 pl-5 pr-3">Ngày & Giờ</th>
                  <th className="py-3.5 px-3">Mentor</th>
                  <th className="py-3.5 px-3">Mentee</th>
                  <th className="py-3.5 px-3">Hình thức</th>
                  <th className="py-3.5 px-3">Mục tiêu</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eaf4f1]">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-[#f5f8f7]/70">
                    <td className="py-3.5 pl-5 pr-3 font-mono font-bold text-[#0A5C36] whitespace-nowrap">
                      {b.date} · {b.startTime}–{b.endTime}
                    </td>
                    <td className="py-3.5 px-3 font-bold text-[#08211b] whitespace-nowrap">
                      {b.mentorName} ({b.mentorStudentId})
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap text-[#4e6b63]">
                      {b.menteeName} ({b.menteeStudentId})
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className="rounded-md bg-[#f5f8f7] border border-[#d2e4de] px-2 py-0.5 text-[10px] font-bold">
                        {b.mode === 'ONLINE' ? 'Online' : 'Tại trường'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 max-w-[260px] truncate text-[#4e6b63]">{b.goal}</td>
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          b.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : b.status === 'CONFIRMED'
                              ? 'bg-[#eaf4f1] text-[#0A5C36]'
                              : b.status === 'PENDING'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {BOOKING_STATUS_LABEL[b.status] || b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-[#d2e4de] bg-white shadow-card overflow-hidden">
          {sosTickets.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#708c84]">
              Chưa có yêu cầu hỗ trợ SOS nào được ghi nhận.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#eaf4f1] bg-[#f5f8f7] text-[11px] uppercase text-[#708c84]">
                    <th className="py-3.5 pl-5 pr-3">Lĩnh vực</th>
                    <th className="py-3.5 px-3">Nội dung yêu cầu</th>
                    <th className="py-3.5 px-3">Mentee</th>
                    <th className="py-3.5 px-3">Cố vấn tiếp nhận</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eaf4f1]">
                  {sosTickets.map((t) => (
                    <tr key={t.id} className="hover:bg-[#f5f8f7]/70">
                      <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                        <span className="rounded-full bg-[#fff0f7] border border-blossom-200 px-2.5 py-0.5 text-[10px] font-bold text-[#d1247a]">
                          #{t.tag}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-bold text-[#08211b] max-w-[260px] truncate">{t.title}</td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-[#4e6b63]">
                        {t.menteeName} ({t.menteeStudentId})
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-semibold text-[#0A5C36]">
                        {t.mentorName || 'Đang chờ tiếp nhận'}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            t.status === 'RESOLVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : t.status === 'CLAIMED'
                                ? 'bg-[#0A5C36] text-white'
                                : t.status === 'WAITING'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {SOS_STATUS_LABEL[t.status] || t.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
