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
              ? 'bg-primary-800 text-white shadow-sm'
              : 'bg-white border border-stroke text-secondary'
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
              ? 'bg-accent-100 text-accent-800'
              : 'bg-white border border-stroke text-secondary'
          }`}
        >
          <Zap className="h-4 w-4" />
          Phiên hỗ trợ SOS ({sosTickets.length})
        </button>
      </div>

      {subTab === 'BOOKINGS' ? (
        <div className="rounded-3xl border border-stroke bg-white shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-primary-50 bg-canvas text-[11px] uppercase text-muted">
                  <th className="py-3.5 pl-5 pr-3">Ngày & Giờ</th>
                  <th className="py-3.5 px-3">Mentor</th>
                  <th className="py-3.5 px-3">Mentee</th>
                  <th className="py-3.5 px-3">Hình thức</th>
                  <th className="py-3.5 px-3">Mục tiêu</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-primary-50">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-canvas/70">
                    <td className="py-3.5 pl-5 pr-3 font-mono font-bold text-primary-800 whitespace-nowrap">
                      {b.date} · {b.startTime}–{b.endTime}
                    </td>
                    <td className="py-3.5 px-3 font-bold text-ink whitespace-nowrap">
                      {b.mentorName} ({b.mentorStudentId})
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap text-secondary">
                      {b.menteeName} ({b.menteeStudentId})
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className="rounded-md bg-canvas border border-stroke px-2 py-0.5 text-[10px] font-bold">
                        {b.mode === 'ONLINE' ? 'Online' : 'Tại trường'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 max-w-[260px] truncate text-secondary">{b.goal}</td>
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          b.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : b.status === 'CONFIRMED'
                              ? 'bg-primary-50 text-primary-800'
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
        <div className="rounded-3xl border border-stroke bg-white shadow-card overflow-hidden">
          {sosTickets.length === 0 ? (
            <div className="p-10 text-center text-xs text-muted">
              Chưa có yêu cầu hỗ trợ SOS nào được ghi nhận.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-primary-50 bg-canvas text-[11px] uppercase text-muted">
                    <th className="py-3.5 pl-5 pr-3">Lĩnh vực</th>
                    <th className="py-3.5 px-3">Nội dung yêu cầu</th>
                    <th className="py-3.5 px-3">Mentee</th>
                    <th className="py-3.5 px-3">Cố vấn tiếp nhận</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary-50">
                  {sosTickets.map((t) => (
                    <tr key={t.id} className="hover:bg-canvas/70">
                      <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                        <span className="rounded-full bg-accent-50 border border-accent-200 px-2.5 py-0.5 text-[10px] font-bold text-accent-700">
                          #{t.tag}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-bold text-ink max-w-[260px] truncate">{t.title}</td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-secondary">
                        {t.menteeName} ({t.menteeStudentId})
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-semibold text-primary-800">
                        {t.mentorName || 'Đang chờ tiếp nhận'}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            t.status === 'RESOLVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : t.status === 'CLAIMED'
                                ? 'bg-primary-800 text-white'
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
