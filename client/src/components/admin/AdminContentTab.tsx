import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Download, FileText, Loader2, Newspaper, Search, XCircle } from 'lucide-react';
import { getUserAvatar } from '../../lib/media';
import { ContentSubmission } from '../../types';

interface Props {
  items: ContentSubmission[];
  typeFilter: 'ALL' | 'POST' | 'DOCUMENT';
  statusFilter: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';
  onTypeFilterChange: (next: 'ALL' | 'POST' | 'DOCUMENT') => void;
  onStatusFilterChange: (next: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED') => void;
  notes: Record<string, string>;
  onNoteChange: (id: string, value: string) => void;
  processingId: string | null;
  onReview: (id: string, decision: 'APPROVED' | 'REJECTED') => void;
}

export const AdminContentTab: React.FC<Props> = ({
  items,
  typeFilter,
  statusFilter,
  onTypeFilterChange,
  onStatusFilterChange,
  notes,
  onNoteChange,
  processingId,
  onReview,
}) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((c) => {
      if (typeFilter !== 'ALL' && c.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (q) {
        return (
          c.title.toLowerCase().includes(q) ||
          c.authorName.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [items, typeFilter, statusFilter, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d2e4de] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'ALL', label: `Tất cả (${items.length})` },
              { key: 'POST', label: `Bài viết (${items.filter((c) => c.type === 'POST').length})` },
              { key: 'DOCUMENT', label: `Tài liệu (${items.filter((c) => c.type === 'DOCUMENT').length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => onTypeFilterChange(t.key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                typeFilter === t.key
                  ? 'bg-[#0A5C36] text-white'
                  : 'bg-[#f5f8f7] border border-[#d2e4de] text-[#4e6b63]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#708c84]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tiêu đề, tác giả..."
              className="w-full rounded-xl border border-[#d2e4de] bg-[#f5f8f7] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#0A5C36] focus:bg-white"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED')}
            className="rounded-xl border border-[#d2e4de] bg-white px-3 py-1.5 text-xs font-semibold text-[#08211b] outline-none"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="PENDING">Chờ duyệt</option>
            <option value="APPROVED">Đã duyệt</option>
            <option value="REJECTED">Đã từ chối</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#a8cac0] bg-white p-12 text-center text-xs text-[#4e6b63]">
          Không có bài viết hoặc tài liệu nào khớp bộ lọc.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-3xl border border-[#d2e4de] bg-white p-5 sm:p-6 shadow-card space-y-4"
            >
              <div className="flex items-start gap-3">
                <img
                  src={getUserAvatar({
                    id: item.authorId,
                    email: item.authorEmail,
                    studentId: item.authorStudentId,
                  })}
                  alt={item.authorName}
                  className="h-10 w-10 rounded-xl object-cover object-top border border-[#d2e4de] mt-0.5"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        item.type === 'DOCUMENT'
                          ? 'bg-[#eaf4f1] text-[#0A5C36] border border-[#a8cac0]'
                          : 'bg-[#fff0f7] text-[#d1247a] border border-blossom-200'
                      }`}
                    >
                      {item.type === 'DOCUMENT' ? (
                        <>
                          <BookOpen className="h-3 w-3" /> Tài liệu
                        </>
                      ) : (
                        <>
                          <Newspaper className="h-3 w-3" /> Bài viết
                        </>
                      )}
                    </span>
                    <span className="text-[11px] font-semibold text-[#708c84]">{item.category}</span>
                    {item.status === 'PENDING' && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                        Chờ duyệt
                      </span>
                    )}
                    {item.status === 'APPROVED' && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        Đã duyệt
                      </span>
                    )}
                    {item.status === 'REJECTED' && (
                      <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                        Đã từ chối
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-base font-extrabold text-[#08211b]">{item.title}</h3>
                  <p className="text-[11px] text-[#708c84]">
                    Tác giả: <strong className="text-[#08211b]">{item.authorName}</strong> ({item.authorStudentId}) ·{' '}
                    {item.authorEmail}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#f5f8f7] border border-[#eaf4f1] p-4 space-y-2">
                <p className="text-xs font-semibold text-[#08211b]">{item.summary}</p>
                <p className="text-xs text-[#4e6b63] leading-relaxed">{item.body}</p>

                {item.fileName && item.fileKey && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/files/${encodeURIComponent(item.fileKey)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#d2e4de] bg-white px-3 py-1.5 text-xs font-bold text-[#0A5C36] hover:border-[#0A5C36] transition"
                    >
                      <FileText className="h-3.5 w-3.5 text-rose-600" />
                      <span className="rounded bg-rose-100 px-1.5 py-0.2 text-[9px] font-extrabold text-rose-700">
                        PDF
                      </span>
                      {item.fileName} {item.fileSize ? `(${item.fileSize})` : ''}
                      <Download className="h-3.5 w-3.5 ml-1" />
                    </a>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {item.tags.map((t) => (
                  <span key={t} className="rounded-lg bg-[#eaf4f1] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A5C36]">
                    #{t}
                  </span>
                ))}
              </div>

              {item.status === 'PENDING' ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 border-t border-[#eaf4f1] pt-4">
                  <input
                    type="text"
                    value={notes[item.id] || ''}
                    onChange={(e) => onNoteChange(item.id, e.target.value)}
                    placeholder="Gửi kèm lý do / góp ý chỉnh sửa (tùy chọn)..."
                    className="flex-1 rounded-xl border border-[#d2e4de] bg-[#f5f8f7] px-3.5 py-2 text-xs outline-none focus:border-[#0A5C36]"
                  />
                  <button
                    type="button"
                    disabled={processingId === item.id}
                    onClick={() => onReview(item.id, 'APPROVED')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A5C36] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#063B22] disabled:opacity-50 transition"
                  >
                    {processingId === item.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Duyệt hiển thị
                  </button>
                  <button
                    type="button"
                    disabled={processingId === item.id}
                    onClick={() => onReview(item.id, 'REJECTED')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 transition"
                  >
                    <XCircle className="h-4 w-4" /> Từ chối
                  </button>
                </div>
              ) : (
                <div className="border-t border-[#eaf4f1] pt-3 text-[11px] text-[#708c84] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Kiểm duyệt bởi <strong>{item.reviewedBy || 'Admin'}</strong>
                    {item.reviewNote ? ` · Ghi chú: "${item.reviewNote}"` : ''}
                  </span>
                  {item.reviewedAt && <span>{new Date(item.reviewedAt).toLocaleString('vi-VN')}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
