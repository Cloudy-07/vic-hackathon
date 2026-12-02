import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Circle,
  ListChecks,
  Loader2,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Roadmap } from '../types';

const PRIORITY_STYLE = {
  HIGH: 'bg-blossom-50 text-blossom-600 border-blossom-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  LOW: 'bg-pine-50 text-pine-700 border-pine-200',
};

export const RoadmapsPage: React.FC = () => {
  const { user, subscribeRealtime, pushToast } = useAuth();
  const [roadmaps, setRoadmaps] = useState<Roadmap[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadRoadmaps = async () => {
    try {
      const res = await apiRequest<{ roadmaps: Roadmap[] }>('/api/roadmaps');
      setRoadmaps(res.roadmaps || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoadmaps();
  }, []);

  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (ev.eventType === 'BOOKING_COMPLETED') {
        const payload = ev.data as { roadmap?: Roadmap };
        if (payload?.roadmap) {
          setRoadmaps((prev) => [payload.roadmap!, ...prev.filter((r) => r.id !== payload.roadmap!.id)]);
        }
      }
    });
  }, [subscribeRealtime]);

  const toggleItem = async (roadmapId: string, itemId: string, nextCompleted: boolean) => {
    setTogglingId(itemId);
    try {
      const res = await apiRequest<{ roadmap: Roadmap }>(`/api/roadmaps/${roadmapId}/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: nextCompleted }),
      });
      setRoadmaps((prev) => prev.map((r) => (r.id === roadmapId ? res.roadmap : r)));
      if (nextCompleted) {
        pushToast('🎯 Tuyệt vời! Đã hoàn thành 1 đầu việc trong lộ trình.');
      }
    } catch (err) {
      pushToast('Không cập nhật được tiến độ', (err as Error).message, 'error');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pine-hero-bg rounded-3xl p-6 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-blossom-300" />
            <span>Lộ trình cá nhân hóa sau buổi hẹn</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold">Lộ trình học tập của tôi</h1>
          <p className="mt-1 text-xs sm:text-sm text-pine-100 max-w-xl">
            Checklist mục tiêu và hạn hoàn thành được AI tự động tổng hợp từ buổi tư vấn 1–1.
          </p>
        </div>
        <Link
          to="/sessions"
          className="rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 px-4 py-2.5 text-xs font-bold text-white backdrop-blur transition"
        >
          Về Lịch hẹn 1–1 →
        </Link>
      </div>

      {loading ? (
        <div className="flex h-52 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-pine-600" />
        </div>
      ) : roadmaps.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <ListChecks className="mx-auto h-12 w-12 text-pine-200 mb-3" />
          <h2 className="text-base font-extrabold text-slate-800">Chưa có Auto-Roadmap nào</h2>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Khi Cố vấn xác nhận <strong>Hoàn thành (COMPLETED)</strong> buổi cố vấn 1–1, hệ thống AI sẽ tự động tổng hợp nội dung trao đổi thành danh sách mục tiêu học tập tại đây.
          </p>
          <Link
            to="/sessions"
            className="mt-4 inline-block rounded-2xl bg-pine-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-pine-700"
          >
            Xem các buổi học 1–1
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {roadmaps.map((rm) => {
            const total = rm.items?.length || 0;
            const done = (rm.items || []).filter((i) => i.completed).length;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const canToggle = rm.menteeId === user?.id || user?.role === 'ADMIN';

            return (
              <div key={rm.id} className="rounded-3xl border border-[#d2e4de] bg-white p-6 shadow-card space-y-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#0A5C36] px-2.5 py-0.5 text-[10px] font-bold text-white uppercase">
                        Auto-Roadmap AI
                      </span>
                      <span className="text-xs font-semibold text-[#4e6b63]">
                        Mentor <strong className="text-[#0A5C36]">{rm.mentorName}</strong> → Mentee{' '}
                        <strong className="text-[#08211b]">{rm.menteeName}</strong>
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-extrabold text-[#08211b]">{rm.title}</h2>
                    <p className="mt-1 text-xs text-[#4e6b63] max-w-3xl leading-relaxed">{rm.summary}</p>

                    {/* SynapseQueue & SynapseFlow Telemetry Badges */}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-blossom-50 border border-blossom-200 px-2.5 py-1 text-[11px] font-semibold text-blossom-600">
                        <BellRing className="h-3.5 w-3.5" />
                        {rm.reminderSentAt
                          ? `Đã gửi nhắc tiến độ lúc ${new Date(rm.reminderSentAt).toLocaleTimeString('vi-VN')}`
                          : rm.reminderScheduledFor
                            ? `SynapseQueue đã hẹn nhắc tiến độ tự động`
                            : 'Theo dõi tiến độ tự động'}
                      </span>
                      {rm.workflowExecutionId && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-pine-50 border border-pine-200 px-2.5 py-1 text-[11px] font-mono text-pine-700">
                          <Workflow className="h-3.5 w-3.5" />
                          SynapseFlow #{rm.workflowExecutionId.slice(0, 10)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Progress Pill */}
                  <div className="rounded-2xl bg-[#f5f8f7] border border-[#d2e4de] px-4 py-3 text-center shrink-0 min-w-[140px]">
                    <p className="text-2xl font-extrabold text-[#0A5C36]">{pct}%</p>
                    <p className="text-[11px] font-semibold text-[#4e6b63]">
                      {done}/{total} đầu việc xong
                    </p>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#d2e4de]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0A5C36] to-[#FF69B4] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Checklist Items */}
                <div className="space-y-2.5">
                  {(rm.items || []).map((item) => (
                    <div
                      key={item.id}
                      onClick={() => canToggle && togglingId !== item.id && toggleItem(rm.id, item.id, !item.completed)}
                      className={`group flex items-start gap-3.5 rounded-2xl border p-4 transition ${
                        item.completed
                          ? 'border-[#d2e4de] bg-[#eaf4f1]/60'
                          : 'border-[#d2e4de] bg-white hover:border-[#0A5C36]'
                      } ${canToggle ? 'cursor-pointer' : ''}`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {togglingId === item.id ? (
                          <Loader2 className="h-5 w-5 animate-spin text-pine-600" />
                        ) : item.completed ? (
                          <CheckCircle2 className="h-5 w-5 text-pine-600" />
                        ) : (
                          <Circle className="h-5 w-5 text-slate-300 group-hover:text-blossom-500 transition" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3
                            className={`text-sm font-bold ${
                              item.completed ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {item.title}
                          </h3>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                PRIORITY_STYLE[item.priority] || PRIORITY_STYLE.MEDIUM
                              }`}
                            >
                              {item.priority}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-surface border border-slate-200 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                              <CalendarClock className="h-3 w-3 text-pine-600" />
                              Hạn: {item.dueDate}
                            </span>
                          </div>
                        </div>

                        <p className={`mt-1 text-xs leading-relaxed ${item.completed ? 'text-slate-400' : 'text-slate-600'}`}>
                          {item.description}
                        </p>

                        {item.resourceHint && (
                          <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-pine-700">
                            <BookOpen className="h-3.5 w-3.5 text-blossom-500" />
                            Gợi ý: {item.resourceHint}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
