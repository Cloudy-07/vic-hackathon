import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Lock,
  Paperclip,
  Radio,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  Zap,
  Loader2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { ChatMessage, SOS_TAGS, SosTicket } from '../types';

function formatCountdown(expiresAt?: string): { text: string; secondsLeft: number } {
  if (!expiresAt) return { text: '15:00', secondsLeft: 900 };
  const diff = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
  const mins = String(Math.floor(diff / 60)).padStart(2, '0');
  const secs = String(diff % 60).padStart(2, '0');
  return { text: `${mins}:${secs}`, secondsLeft: diff };
}

export const SosPage: React.FC = () => {
  const { user, sseConnected, subscribeRealtime, toggleOnline, pushToast } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tickets, setTickets] = useState<SosTicket[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Create SOS form
  const [tag, setTag] = useState<string>('React');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Claiming state
  const [claimingId, setClaimingId] = useState<string | null>(null);

  // Active SOS Chat Room
  const [activeTicketId, setActiveTicketId] = useState<string>(searchParams.get('ticket') || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatFile, setChatFile] = useState<File | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [tickNow, setTickNow] = useState(Date.now());
  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiRequest<{
        tickets: SosTicket[];
        onlineMentorsCount: number;
      }>('/api/sos');
      const list = res.tickets || [];
      setTickets(list);
      setOnlineCount(res.onlineMentorsCount || 0);
      setActiveTicketId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        const mineActive = list.find(
          (t) =>
            (t.menteeId === user?.id || t.mentorId === user?.id) &&
            (t.status === 'CLAIMED' || t.status === 'OPEN')
        );
        return mineActive?.id || prev;
      });
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  const loadMessages = useCallback(async (ticketId: string) => {
    if (!ticketId) return;
    try {
      const res = await apiRequest<{ ticket: SosTicket; messages: ChatMessage[] }>(`/api/sos/${ticketId}/messages`);
      setMessages(res.messages || []);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
    } catch {
      // ignore if user not member of room
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (activeTicketId) {
      loadMessages(activeTicketId);
      setSearchParams({ ticket: activeTicketId }, { replace: true });
    }
  }, [activeTicketId, loadMessages, setSearchParams]);

  // Countdown tick every second
  useEffect(() => {
    const t = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Live SynapseStream SSE subscription!
  useEffect(() => {
    return subscribeRealtime((ev) => {
      if (ev.eventType === 'SOS_CREATED') {
        const created = ev.data as SosTicket;
        setTickets((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
      } else if (ev.eventType === 'SOS_CLAIMED' || ev.eventType === 'SOS_RESOLVED') {
        const updated = ev.data as SosTicket;
        setTickets((prev) => [updated, ...prev.filter((t) => t.id !== updated.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        if (ev.eventType === 'SOS_CLAIMED' && (updated.menteeId === user?.id || updated.mentorId === user?.id)) {
          setActiveTicketId(updated.id);
          loadMessages(updated.id);
        }
      } else if (ev.eventType === 'CHAT_MESSAGE') {
        const msg = ev.data as ChatMessage;
        if (msg.roomType === 'SOS' && msg.roomId === activeTicketId) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
      }
    });
  }, [subscribeRealtime, activeTicketId, user?.id, loadMessages]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleCreateSos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    setCreating(true);
    try {
      const res = await apiRequest<{ ticket: SosTicket }>('/api/sos', {
        method: 'POST',
        body: JSON.stringify({ tag, title: title.trim(), description: description.trim() }),
      });
      setTickets((prev) => [res.ticket, ...prev.filter((t) => t.id !== res.ticket.id)]);
      setTitle('');
      setDescription('');
      setActiveTicketId(res.ticket.id);
      pushToast(
        '🚨 Đã phát tín hiệu SOS 15 phút!',
        'SynapseStream đang đẩy cảnh báo realtime tới các Mentor online đúng chuyên môn.',
        'blossom'
      );
    } catch (err) {
      pushToast('Không thể phát SOS', (err as Error).message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleClaimSos = async (ticketId: string) => {
    setClaimingId(ticketId);
    try {
      const res = await apiRequest<{ ticket: SosTicket }>(`/api/sos/${ticketId}/claim`, {
        method: 'POST',
      });
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
      setActiveTicketId(ticketId);
      await loadMessages(ticketId);
      pushToast(
        '⚡ Tiếp nhận phiên hỗ trợ thành công',
        'Phòng trao đổi đếm ngược 15 phút đã mở — khóa đồng thời đã xác nhận quyền tiếp nhận cho bạn.'
      );
    } catch (err) {
      pushToast('Không thể tiếp nhận phiên', (err as Error).message, 'error');
      loadTickets();
    } finally {
      setClaimingId(null);
    }
  };

  const handleResolveSos = async (ticketId: string) => {
    try {
      const res = await apiRequest<{ ticket: SosTicket }>(`/api/sos/${ticketId}/resolve`, {
        method: 'POST',
      });
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
      pushToast('✅ Đã đóng phiên SOS!', 'Hệ thống đã tự động ghi nhận kết nối vào Cây gia phả tri thức.');
    } catch (err) {
      pushToast('Lỗi đóng phiên SOS', (err as Error).message, 'error');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicketId || (!chatInput.trim() && !chatFile)) return;
    setSendingMsg(true);
    try {
      const fd = new FormData();
      fd.append('content', chatInput.trim());
      if (chatFile) fd.append('attachment', chatFile);

      const res = await apiRequest<{ message: ChatMessage }>(`/api/sos/${activeTicketId}/messages`, {
        method: 'POST',
        formData: fd,
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setChatInput('');
      setChatFile(null);
    } catch (err) {
      pushToast('Không gửi được tin nhắn', (err as Error).message, 'error');
    } finally {
      setSendingMsg(false);
    }
  };

  const activeTicket = tickets.find((t) => t.id === activeTicketId) || null;
  const canChatInActive =
    activeTicket &&
    (activeTicket.menteeId === user?.id || activeTicket.mentorId === user?.id) &&
    activeTicket.status !== 'OPEN';

  // Use tickNow so countdown recalculates every second
  void tickNow;
  const countdown = formatCountdown(activeTicket?.expiresAt);

  return (
    <div className="space-y-6">
      {/* Top SOS Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-pine-700 via-pine-600 to-blossom-600 p-6 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
            <Zap className="h-3.5 w-3.5 text-blossom-200" />
            <span>Hỗ trợ học thuật khẩn cấp · 15:00</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold">Giải đáp chuyên môn & Xử lý sự cố trong 15 phút</h1>
          <p className="mt-1 text-xs sm:text-sm text-white/90">
            Gửi yêu cầu theo lĩnh vực để kết nối trực tiếp với Cố vấn đang trực tuyến trong phòng trao đổi riêng tư.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-2xl bg-white/15 backdrop-blur px-4 py-2.5 border border-white/20 text-center">
            <p className="text-lg font-extrabold flex items-center justify-center gap-1.5">
              <Users className="h-4 w-4 text-blossom-200" /> {onlineCount}
            </p>
            <p className="text-[10px] text-white/80">Mentor Online</p>
          </div>

          <div className="rounded-2xl bg-white/15 backdrop-blur px-4 py-2.5 border border-white/20 text-center">
            <p className="text-xs font-bold flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${sseConnected ? 'bg-emerald-300 animate-pulse' : 'bg-amber-300'}`} />
              {sseConnected ? 'Stream Live' : 'Đang kết nối'}
            </p>
            <p className="text-[10px] text-white/80 mt-0.5">SynapseStream</p>
          </div>

          {user?.isMentor && (
            <button
              onClick={() => toggleOnline(!user.isOnline)}
              className={`rounded-2xl px-4 py-2.5 text-xs font-bold shadow transition flex items-center gap-2 ${
                user.isOnline
                  ? 'bg-white text-pine-700 hover:bg-pine-50'
                  : 'bg-slate-900/50 text-white border border-white/30'
              }`}
            >
              <Radio className={`h-4 w-4 ${user.isOnline ? 'text-emerald-600 animate-pulse' : ''}`} />
              {user.isOnline ? 'Đang trực tuyến tiếp nhận SOS' : 'Bật trực tuyến hỗ trợ SOS'}
            </button>
          )}
        </div>
      </div>

      {/* Main 12-col Layout: Left = Call SOS + Radar List | Right = 15-min Countdown Chat Room */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN */}
        <div className="min-w-0 lg:col-span-5 space-y-5">
          {/* Emergency SOS Form (Every member/mentee can call SOS) */}
          <form onSubmit={handleCreateSos} className="rounded-3xl border border-blossom-200 bg-white p-5 shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-blossom-500 text-white">
                  <Zap className="h-4 w-4" />
                </span>
                Gửi yêu cầu hỗ trợ khẩn cấp
              </h2>
              <span className="text-[11px] font-semibold text-blossom-600">Phiên 15 phút</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">Chọn lĩnh vực chuyên môn:</label>
              <div className="flex flex-wrap gap-1.5">
                {SOS_TAGS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTag(t)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      tag === t
                        ? 'bg-blossom-500 text-white shadow-sm'
                        : 'bg-surface border border-slate-200 text-slate-600 hover:border-blossom-300'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu đề ngắn (tùy chọn)</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`VD: Lỗi ${tag} không hiển thị dữ liệu trong đồ án`}
                className="w-full rounded-xl border border-slate-200 bg-surface/60 px-3.5 py-2 text-xs outline-none focus:border-blossom-400 focus:bg-white transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả vấn đề hoặc lỗi kỹ thuật</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Nhập thông báo lỗi, đoạn mã nguồn hoặc câu hỏi chuyên môn cần giải đáp..."
                className="w-full rounded-xl border border-slate-200 bg-surface/60 px-3.5 py-2 text-xs outline-none focus:border-blossom-400 focus:bg-white transition"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-blossom-500 px-4 py-3 text-xs font-extrabold text-white shadow-lg shadow-blossom-500/25 hover:bg-blossom-600 disabled:opacity-50 transition animate-pulse-soft"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
              {creating ? 'Đang gửi yêu cầu hỗ trợ...' : 'GỬI YÊU CẦU HỖ TRỢ KHẨN CẤP'}
            </button>
          </form>

          {/* SOS Radar Feed */}
          <div className="rounded-3xl border border-[#d2e4de] bg-white p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#08211b] flex items-center gap-2">
                <Radio className="h-4 w-4 text-[#0A5C36]" />
                {user?.isMentor ? 'Danh sách yêu cầu SOS trực tuyến' : 'Yêu cầu SOS của bạn'} ({tickets.length})
              </h2>
              <button onClick={loadTickets} className="text-[11px] font-bold text-[#0A5C36] hover:underline">
                Làm mới
              </button>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-[#708c84]">Đang tải danh sách yêu cầu SOS...</div>
            ) : tickets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d2e4de] bg-[#f5f8f7] p-6 text-center text-xs text-[#4e6b63]">
                Hiện chưa có yêu cầu SOS nào. Bạn có thể tạo một yêu cầu ở biểu mẫu phía trên để kết nối trực tiếp với Cố vấn trực tuyến.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {tickets.map((t) => {
                  const isMine = t.menteeId === user?.id || t.mentorId === user?.id;
                  const isSelected = activeTicketId === t.id;
                  const canClaim = user?.isMentor && t.status === 'OPEN' && t.menteeId !== user.id;

                  return (
                    <div
                      key={t.id}
                      onClick={() => isMine && setActiveTicketId(t.id)}
                      className={`rounded-2xl border p-3.5 transition ${
                        isSelected
                          ? 'border-[#0A5C36] bg-[#eaf4f1]/60 ring-2 ring-[#0A5C36]/15'
                          : 'border-[#d2e4de] bg-white hover:border-[#0A5C36]'
                      } ${isMine ? 'cursor-pointer' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-blossom-50 border border-blossom-200 px-2 py-0.5 text-[10px] font-bold text-blossom-600">
                            #{t.tag}
                          </span>
                          {t.status === 'OPEN' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-ping" />
                              Đang chờ Mentor
                            </span>
                          )}
                          {t.status === 'CLAIMED' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-pine-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              <Lock className="h-2.5 w-2.5" />
                              {t.mentorId === user?.id
                                ? 'Bạn đang xử lý'
                                : `Đã có người nhận (${t.mentorName})`}
                            </span>
                          )}
                          {t.status === 'RESOLVED' && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              ✓ Hoàn tất hỗ trợ
                            </span>
                          )}
                          {t.status === 'EXPIRED' && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                              Hết 15 phút
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {new Date(t.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <h3 className="mt-2 text-xs font-bold text-slate-900">{t.title}</h3>
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">{t.description}</p>

                      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          SV: <strong>{t.menteeName}</strong> ({t.menteeStudentId})
                        </span>

                        {canClaim ? (
                          <button
                            type="button"
                            disabled={claimingId === t.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClaimSos(t.id);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-pine-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-pine-700 disabled:opacity-50 transition"
                          >
                            {claimingId === t.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Zap className="h-3.5 w-3.5 text-blossom-300" />
                            )}
                            Tiếp nhận phiên
                          </button>
                        ) : t.status === 'CLAIMED' && !isMine ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                            <Lock className="h-3 w-3" /> Đã có Cố vấn tiếp nhận
                          </span>
                        ) : isMine && t.status !== 'OPEN' ? (
                          <span className="font-bold text-pine-600">Mở phòng trao đổi →</span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Active 15-Minute Countdown Chat Room */}
        <div className="min-w-0 lg:col-span-7">
          <div className="rounded-3xl border border-[#d2e4de] bg-white shadow-card overflow-hidden flex flex-col min-h-[600px]">
            {!activeTicket ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#fff0f7] text-[#FF69B4] border border-blossom-200 mb-4">
                  <Zap className="h-8 w-8" />
                </div>
                <h3 className="text-base font-extrabold text-[#08211b]">Phòng Hỗ trợ SOS 15 phút</h3>
                <p className="mt-1.5 max-w-sm text-xs text-[#4e6b63] leading-relaxed">
                  Gửi yêu cầu hỗ trợ ở cột bên trái hoặc chọn <strong>“Tiếp nhận phiên”</strong> (với tài khoản Cố vấn) để mở phòng trao đổi đếm ngược 15 phút theo thời gian thực.
                </p>
                <div className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-[#eaf4f1] border border-[#d2e4de] px-4 py-2 text-[11px] font-semibold text-[#0A5C36]">
                  <ShieldAlert className="h-4 w-4 text-[#0A5C36]" />
                  Điều phối chống trùng lặp bằng Synapse Faststore Distributed Lock
                </div>
              </div>
            ) : activeTicket.status === 'OPEN' ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-blossom-50 text-blossom-500 mb-5">
                  <span className="absolute inset-0 animate-ping rounded-full bg-blossom-300/40" />
                  <Radio className="h-9 w-9 relative z-10" />
                </div>
                <span className="rounded-full bg-blossom-100 px-3 py-1 text-xs font-bold text-blossom-600">
                  #{activeTicket.tag}
                </span>
                <h3 className="mt-3 text-lg font-extrabold text-slate-900">{activeTicket.title}</h3>
                <p className="mt-1.5 max-w-md text-xs text-slate-600">{activeTicket.description}</p>
                <p className="mt-4 text-xs font-semibold text-pine-700 flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang gửi thông báo thời gian thực tới {onlineCount} Cố vấn trực tuyến... Phòng trao đổi sẽ tự động mở khi có Cố vấn tiếp nhận.
                </p>
                {activeTicket.menteeId === user?.id && (
                  <button
                    type="button"
                    onClick={() => handleResolveSos(activeTicket.id)}
                    className="mt-4 rounded-xl border border-slate-200 bg-surface px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-rose-300 hover:text-rose-600 transition"
                  >
                    Hủy yêu cầu SOS này
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Room Header + 15:00 Live Countdown */}
                <div className="border-b border-slate-100 bg-surface/80 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-blossom-500 px-2.5 py-0.5 text-[10px] font-bold text-white">
                        SOS #{activeTicket.tag}
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-900">{activeTicket.title}</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Mentor <strong>{activeTicket.mentorName}</strong> ↔ Mentee <strong>{activeTicket.menteeName}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {activeTicket.status === 'CLAIMED' ? (
                      <>
                        <div
                          className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 font-mono text-sm font-extrabold shadow-sm ${
                            countdown.secondsLeft <= 180
                              ? 'bg-rose-600 text-white animate-pulse'
                              : 'bg-pine-600 text-white'
                          }`}
                        >
                          <Clock className="h-4 w-4" />
                          {countdown.text}
                        </div>
                        <button
                          onClick={() => handleResolveSos(activeTicket.id)}
                          className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Hoàn tất hỗ trợ
                        </button>
                      </>
                    ) : (
                      <span className="rounded-2xl bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-800">
                        {activeTicket.status === 'RESOLVED' ? '✓ Phiên SOS đã hoàn thành' : '⏱ Hết thời gian 15 phút'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Progress bar of remaining 15m */}
                {activeTicket.status === 'CLAIMED' && (
                  <div className="h-1.5 w-full bg-slate-100">
                    <div
                      className={`h-full transition-all duration-1000 ${
                        countdown.secondsLeft <= 180 ? 'bg-blossom-500' : 'bg-pine-500'
                      }`}
                      style={{ width: `${Math.min(100, (countdown.secondsLeft / 900) * 100)}%` }}
                    />
                  </div>
                )}

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-surface/40 max-h-[430px]">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                    <strong>Mô tả lỗi từ Mentee:</strong> {activeTicket.description}
                  </div>

                  {messages.map((m) => {
                    if (m.senderRole === 'SYSTEM') {
                      return (
                        <div key={m.id} className="text-center">
                          <span className="inline-block rounded-2xl bg-pine-50 border border-pine-100 px-3.5 py-1.5 text-[11px] font-medium text-pine-800">
                            {m.content}
                          </span>
                        </div>
                      );
                    }
                    const mine = m.senderId === user?.id;
                    return (
                      <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                        <span className="mb-1 text-[10px] font-semibold text-slate-400">
                          {m.senderName} · {m.senderRole === 'MENTOR' ? 'Mentor' : 'Mentee'}
                        </span>
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                            mine
                              ? 'bg-pine-600 text-white rounded-br-sm'
                              : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                          }`}
                        >
                          {m.content}
                          {m.attachment && (
                            <div className="mt-2">
                              {m.attachment.contentType.startsWith('image/') ? (
                                <a href={m.attachment.url} target="_blank" rel="noreferrer">
                                  <img
                                    src={m.attachment.url}
                                    alt={m.attachment.fileName}
                                    className="max-h-48 rounded-xl border border-white/20 object-contain"
                                  />
                                </a>
                              ) : (
                                <a
                                  href={m.attachment.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-black/10 px-2.5 py-1 text-[11px] font-semibold underline"
                                >
                                  <Paperclip className="h-3 w-3" /> {m.attachment.fileName}
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>

                {/* Chat Input */}
                {canChatInActive && activeTicket.status === 'CLAIMED' && countdown.secondsLeft > 0 ? (
                  <form onSubmit={handleSendChat} className="border-t border-slate-200 bg-white p-3.5 space-y-2">
                    {chatFile && (
                      <div className="flex items-center justify-between rounded-xl bg-pine-50 px-3 py-1.5 text-xs text-pine-800">
                        <span className="truncate font-medium">📎 {chatFile.name}</span>
                        <button type="button" onClick={() => setChatFile(null)}>
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <label className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-surface text-slate-600 hover:border-pine-400 hover:text-pine-700 transition">
                        <Paperclip className="h-4 w-4" />
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => setChatFile(e.target.files?.[0] || null)}
                        />
                      </label>
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Nhập hướng dẫn giải quyết hoặc đoạn mã nguồn..."
                        className="flex-1 rounded-xl border border-slate-200 bg-surface/60 px-3.5 py-2.5 text-xs outline-none focus:border-pine-500 focus:bg-white transition"
                      />
                      <button
                        type="submit"
                        disabled={sendingMsg || (!chatInput.trim() && !chatFile)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-pine-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-pine-700 disabled:opacity-50 transition"
                      >
                        {sendingMsg ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                        Gửi
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="border-t border-slate-100 bg-surface p-3.5 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-pine-600" />
                    Phiên SOS đã khép lại. Bạn có thể xem lại lịch sử trao đổi phía trên.
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
