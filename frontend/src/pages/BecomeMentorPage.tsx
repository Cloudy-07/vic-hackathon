import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  CheckCircle2,
  Clock,
  FileUp,
  GraduationCap,
  Loader2,
  Sparkles,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { MentorApplication, SOS_TAGS } from '../types';

export const BecomeMentorPage: React.FC = () => {
  const { user, refreshUser, pushToast } = useAuth();
  const [headline, setHeadline] = useState(user?.headline || '');
  const [selectedSkills, setSelectedSkills] = useState<string[]>(user?.skills || []);
  const [customSkill, setCustomSkill] = useState('');
  const [experience, setExperience] = useState(user?.experience || '');
  const [knowledgeNotes, setKnowledgeNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [latestApp, setLatestApp] = useState<MentorApplication | null>(null);

  useEffect(() => {
    apiRequest<{ application: MentorApplication | null }>('/api/mentors/my-application')
      .then((res) => setLatestApp(res.application))
      .catch(() => {});
  }, [user?.approvalStatus]);

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill].slice(0, 12)
    );
  };

  const addCustomSkill = () => {
    const cleaned = customSkill.trim();
    if (!cleaned) return;
    if (!selectedSkills.includes(cleaned)) {
      setSelectedSkills((prev) => [...prev, cleaned].slice(0, 12));
    }
    setCustomSkill('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSkills.length === 0) {
      pushToast('Thiếu kỹ năng chuyên môn', 'Hãy chọn ít nhất 1 kỹ năng bạn tự tin hỗ trợ.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('headline', headline.trim());
      fd.append('skills', selectedSkills.join(','));
      fd.append('experience', experience.trim());
      fd.append('knowledgeNotes', knowledgeNotes.trim());
      if (file) fd.append('knowledgeFile', file);

      await apiRequest('/api/mentors/apply', {
        method: 'POST',
        formData: fd,
      });

      await refreshUser();
      pushToast(
        '🎉 Đã gửi hồ sơ đăng ký Mentor!',
        'CV/ghi chú đã lưu trên SynapseOCS & tạo Human Task chờ Admin duyệt nhanh.',
        'pine'
      );
    } catch (err) {
      pushToast('Nộp hồ sơ thất bại', (err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (user?.isMentor) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-primary-200 bg-white p-8 text-center shadow-card">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-primary-50 text-primary-600 mb-4">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">Bạn đã là Mentor chính thức trên Unimentor!</h1>
        <p className="mt-2 text-xs text-slate-600 leading-relaxed">
          Tài khoản của bạn đã được kích hoạt đầy đủ quyền Cố vấn (Trợ lý AI Twin 24/7, tiếp nhận phiên hỗ trợ SOS 20 phút, quản lý lịch cố vấn 1–1) và vẫn giữ trọn vẹn quyền Mentee.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to={`/mentors/${user.id}`}
            className="inline-flex items-center gap-2 rounded-2xl bg-primary-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-primary-700"
          >
            <Bot className="h-4 w-4 text-accent-200" /> Xem AI Twin của tôi
          </Link>
          <Link
            to="/sessions"
            className="inline-flex items-center gap-2 rounded-2xl border border-primary-200 bg-primary-50 px-5 py-2.5 text-xs font-bold text-primary-700"
          >
            Quản lý khung giờ rảnh →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="bg-primary-800 rounded-3xl p-6 text-white shadow-xl">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
          <GraduationCap className="h-3.5 w-3.5 text-accent-300" />
          <span>Đăng ký trở thành Mentor</span>
        </div>
        <h1 className="mt-2.5 text-2xl font-extrabold">Chia sẻ kinh nghiệm & Kích hoạt AI Twin riêng</h1>
        <p className="mt-1 text-xs sm:text-sm text-primary-100">
          Cập nhật kỹ năng và tải lên hồ sơ CV / tài liệu học tập chuẩn định dạng <strong>PDF (.pdf)</strong> để Quản trị viên thẩm định và kích hoạt hồ sơ Cố vấn.
        </p>
      </div>

      {/* Status Banner if PENDING or REJECTED */}
      {user?.approvalStatus === 'PENDING' && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Hồ sơ của bạn đang chờ Admin phê duyệt (PENDING)</p>
            <p className="mt-0.5">
              Để kiểm thử luồng phê duyệt, vui lòng đăng nhập tài khoản <strong>Quản trị viên</strong> (<code className="font-mono">admin@unimentor.edu.vn</code>) và chọn <strong>Duyệt</strong> tại trang Quản trị.
            </p>
          </div>
        </div>
      )}

      {user?.approvalStatus === 'REJECTED' && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-bold">Hồ sơ lần trước chưa được duyệt (REJECTED)</p>
            {latestApp?.reviewNote && (
              <p className="mt-1 font-semibold text-rose-800">Lý do từ Admin: “{latestApp.reviewNote}”</p>
            )}
            <p className="mt-0.5">Bạn có thể bổ sung thêm kinh nghiệm hoặc tài liệu học tập bên dưới để nộp lại ngay.</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-3xl border border-stroke bg-white p-6 shadow-card space-y-5">
        <div>
          <label className="block text-xs font-bold text-ink mb-1.5">
            Chức danh / Câu giới thiệu nổi bật (Headline) *
          </label>
          <input
            type="text"
            required
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="VD: Frontend React & TypeScript Mentor · Giải Nhất Hackathon 2025"
            className="w-full rounded-2xl border border-stroke bg-canvas px-4 py-2.5 text-sm text-ink outline-none focus:border-primary-800 focus:bg-white transition"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-ink mb-2">
            Kỹ năng chuyên môn bạn có thể hỗ trợ (chọn hoặc thêm mới) *
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2.5">
            {SOS_TAGS.map((tag) => {
              const active = selectedSkills.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleSkill(tag)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-primary-800 text-white shadow-sm'
                      : 'bg-canvas border border-stroke text-secondary hover:border-primary-800'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {tag}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={customSkill}
              onChange={(e) => setCustomSkill(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomSkill();
                }
              }}
              placeholder="Thêm kỹ năng khác (VD: Docker, Next.js, TOEIC)..."
              className="flex-1 rounded-xl border border-stroke bg-canvas px-3.5 py-2 text-xs text-ink outline-none focus:border-primary-800 focus:bg-white transition"
            />
            <button
              type="button"
              onClick={addCustomSkill}
              className="rounded-xl bg-primary-50 border border-stroke px-3.5 py-2 text-xs font-bold text-primary-800 hover:bg-stroke/60 transition"
            >
              Thêm
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-ink mb-1.5">
            Kinh nghiệm học tập, dự án & thành tích *
          </label>
          <textarea
            rows={3}
            required
            value={experience}
            onChange={(e) => setExperience(e.target.value)}
            placeholder="VD: Thực tập sinh Backend tại công ty X, GPA 3.6/4.0, từng làm trợ giảng môn CTDL&GT và hướng dẫn 5 nhóm đồ án..."
            className="w-full rounded-2xl border border-stroke bg-canvas px-4 py-2.5 text-xs text-ink outline-none focus:border-primary-800 focus:bg-white transition"
          />
        </div>

        <div className="rounded-2xl border border-accent-200 bg-accent-50/50 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-accent-700">
            <Sparkles className="h-4 w-4 text-accent-700" />
            <span>Nguồn tri thức huấn luyện Mentor AI Twin 24/7 (RAG)</span>
          </div>
          <p className="text-[11px] text-secondary">
            Nhập ghi chú học tập, mẹo xử lý sự cố, câu hỏi thường gặp và/hoặc tải lên tệp CV / tài liệu học tập chuẩn <strong>PDF (.pdf)</strong>. Tệp được lưu trên <strong>SynapseOCS</strong> và nhúng vector vào <strong>SynapseBase</strong>.
          </p>

          <textarea
            rows={5}
            value={knowledgeNotes}
            onChange={(e) => setKnowledgeNotes(e.target.value)}
            placeholder={`VD:\n- Lộ trình ôn tập React/SQL bài bản trong 4 tuần...\n- 3 lỗi kỹ thuật sinh viên K24-K25 thường gặp và hướng khắc phục...\n- Kinh nghiệm hoàn thiện hồ sơ thực tập ngành ${user?.majorCode || 'IT'}...`}
            className="w-full rounded-2xl border border-stroke bg-white px-4 py-3 text-xs text-ink outline-none focus:border-accent-400 transition"
          />

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-dashed border-stroke-strong bg-white px-4 py-3 hover:bg-primary-50/60 transition">
            <div className="flex items-center gap-3">
              <UploadCloud className="h-5 w-5 text-primary-800" />
              <div className="text-xs">
                <p className="font-bold text-ink">
                  {file ? `Đã chọn (PDF): ${file.name}` : 'Tải lên CV hoặc Tài liệu học tập (Chuẩn định dạng .pdf)'}
                </p>
                <p className="text-[11px] text-muted">Chỉ chấp nhận tệp PDF (.pdf) · Tối đa 8 MB · Lưu trực tiếp trên SynapseOCS</p>
              </div>
            </div>
            <span className="rounded-xl bg-primary-50 px-3 py-1.5 text-xs font-bold text-primary-800 inline-flex items-center gap-1">
              <FileUp className="h-3.5 w-3.5" /> Chọn PDF
            </span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                if (picked && !picked.name.toLowerCase().endsWith('.pdf') && picked.type !== 'application/pdf') {
                  pushToast('Định dạng chưa đúng chuẩn PDF', 'Vui lòng chọn tệp tài liệu có đuôi .pdf.', 'error');
                  e.target.value = '';
                  return;
                }
                setFile(picked);
              }}
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting || user?.approvalStatus === 'PENDING'}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-800 px-5 py-3.5 text-sm font-bold text-white shadow-md hover:bg-primary-600 disabled:opacity-50 transition"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <GraduationCap className="h-4 w-4" />}
          {user?.approvalStatus === 'PENDING'
            ? 'Hồ sơ đang chờ Admin duyệt...'
            : submitting
              ? 'Đang tải tệp lên SynapseOCS & Gửi hồ sơ...'
              : 'Nộp hồ sơ đăng ký làm Mentor'}
        </button>
      </form>
    </div>
  );
};
