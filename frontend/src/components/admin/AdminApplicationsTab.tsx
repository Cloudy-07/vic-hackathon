import React, { useMemo } from 'react';
import { CheckCircle2, FileText, Loader2, Sparkles, Workflow, XCircle } from 'lucide-react';
import { getUserAvatar } from '../../lib/media';
import { MAJORS, MentorApplication } from '../../types';

interface Props {
  applications: MentorApplication[];
  counts: { pending: number; approved: number; rejected: number };
  filter: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';
  onFilterChange: (next: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED') => void;
  notes: Record<string, string>;
  onNoteChange: (id: string, value: string) => void;
  processingId: string | null;
  onReview: (id: string, decision: 'APPROVED' | 'REJECTED') => void;
}

export const AdminApplicationsTab: React.FC<Props> = ({
  applications,
  counts,
  filter,
  onFilterChange,
  notes,
  onNoteChange,
  processingId,
  onReview,
}) => {
  const filtered = useMemo(
    () => applications.filter((a) => filter === 'ALL' || a.status === filter),
    [applications, filter]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => onFilterChange(st)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              filter === st
                ? 'bg-primary-800 text-white shadow-sm'
                : 'bg-white border border-stroke text-secondary hover:border-primary-800'
            }`}
          >
            {st === 'ALL'
              ? `Tất cả (${applications.length})`
              : st === 'PENDING'
                ? `Chờ duyệt (${counts.pending})`
                : st === 'APPROVED'
                  ? `Đã duyệt (${counts.approved})`
                  : `Từ chối (${counts.rejected})`}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stroke-strong bg-white p-12 text-center text-xs text-secondary">
          Không có hồ sơ nào ở trạng thái này.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((app) => (
            <div
              key={app.id}
              className="rounded-3xl border border-stroke bg-white p-5 sm:p-6 shadow-card space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={getUserAvatar({ id: app.userId, email: app.userEmail, studentId: app.studentId })}
                    alt={app.userName}
                    className="h-12 w-12 rounded-2xl object-cover object-top border border-stroke"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-extrabold text-ink">{app.userName}</h2>
                      <span className="rounded-lg bg-canvas border border-stroke px-2 py-0.5 font-mono text-xs text-secondary">
                        {app.studentId} · {app.cohort}
                      </span>
                      <span
                        className="rounded-lg px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: MAJORS[app.majorCode]?.color || 'rgb(var(--primary-800))' }}
                      >
                        {app.majorName}
                      </span>
                      {app.status === 'PENDING' && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                          Chờ duyệt
                        </span>
                      )}
                      {app.status === 'APPROVED' && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          Đã duyệt
                        </span>
                      )}
                      {app.status === 'REJECTED' && (
                        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                          Từ chối
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-primary-800">{app.headline}</p>
                    <p className="text-[11px] text-muted">{app.userEmail}</p>
                  </div>
                </div>

                {app.humanTaskId && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 border border-stroke px-3 py-1 font-mono text-[11px] text-primary-800">
                    <Workflow className="h-3.5 w-3.5" />
                    Task #{app.humanTaskId.slice(0, 8)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {app.skills.map((s) => (
                  <span key={s} className="rounded-lg bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-800">
                    {s}
                  </span>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl bg-canvas p-3.5 border border-primary-50">
                  <p className="text-[11px] font-bold uppercase text-muted mb-1">Kinh nghiệm & Thành tích</p>
                  <p className="text-xs text-ink leading-relaxed">{app.experience}</p>
                </div>
                <div className="rounded-2xl bg-canvas p-3.5 border border-primary-50">
                  <p className="text-[11px] font-bold uppercase text-muted mb-1 flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-accent-700" /> Dữ liệu huấn luyện AI Twin
                  </p>
                  <p className="text-xs text-secondary whitespace-pre-wrap line-clamp-3 leading-relaxed">
                    {app.knowledgeText}
                  </p>
                  {app.cvFiles?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {app.cvFiles.map((f) => (
                        <a
                          key={f.key}
                          href={`/api/files/${encodeURIComponent(f.key)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-white border border-stroke px-2.5 py-1 text-[11px] font-semibold text-primary-800 hover:border-primary-800"
                        >
                          <FileText className="h-3 w-3 text-rose-600" />
                          <span className="rounded bg-rose-100 px-1 py-0.2 text-[9px] font-extrabold text-rose-700">
                            PDF
                          </span>
                          {f.fileName}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {app.status === 'PENDING' ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 border-t border-primary-50 pt-4">
                  <input
                    type="text"
                    value={notes[app.id] || ''}
                    onChange={(e) => onNoteChange(app.id, e.target.value)}
                    placeholder="Ghi chú thẩm định / lý do từ chối (tùy chọn)..."
                    className="flex-1 rounded-xl border border-stroke bg-canvas px-3.5 py-2 text-xs outline-none focus:border-primary-800"
                  />
                  <button
                    type="button"
                    disabled={processingId === app.id}
                    onClick={() => onReview(app.id, 'APPROVED')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary-800 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary-600 disabled:opacity-50 transition"
                  >
                    {processingId === app.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Duyệt & Kích hoạt AI Twin
                  </button>
                  <button
                    type="button"
                    disabled={processingId === app.id}
                    onClick={() => onReview(app.id, 'REJECTED')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 transition"
                  >
                    <XCircle className="h-4 w-4" /> Từ chối
                  </button>
                </div>
              ) : (
                <div className="border-t border-primary-50 pt-3 text-[11px] text-muted flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Thẩm định bởi <strong>{app.reviewedBy || 'Admin'}</strong>
                    {app.reviewNote ? ` · Ghi chú: "${app.reviewNote}"` : ''}
                  </span>
                  {app.reviewedAt && <span>{new Date(app.reviewedAt).toLocaleString('vi-VN')}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
