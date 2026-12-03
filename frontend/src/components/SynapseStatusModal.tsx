import React from 'react';
import { CheckCircle2, Cloud, RefreshCw, Server, X, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export const SynapseStatusModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { systemStatus, refreshSystemStatus, pushToast } = useAuth();
  const [booting, setBooting] = React.useState(false);

  if (!open) return null;

  const handleBootstrap = async () => {
    setBooting(true);
    try {
      await apiRequest('/api/system/bootstrap', { method: 'POST' });
      await refreshSystemStatus();
      pushToast('Đã kiểm tra & khởi tạo lại hạ tầng SynapseOne thành công!');
    } catch (err) {
      pushToast('Chưa thể kết nối SynapseOne', (err as Error).message, 'error');
    } finally {
      setBooting(false);
    }
  };

  const synapse = systemStatus?.synapse;
  const upstreams = synapse?.gatewayReady?.upstreams || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="max-h-[88vh] w-full max-w-4xl overflow-hidden rounded-3xl border border-primary-100 bg-white shadow-2xl flex flex-col">
        <div className="bg-primary-800 flex items-center justify-between px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
              <Cloud className="h-5 w-5 text-accent-200" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Hạ tầng SynapseOne (Tier-1 PaaS)</h2>
              <p className="text-xs text-primary-100 font-mono">{synapse?.baseUrl || 'https://api.synapseone.space'}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-white/80 hover:bg-white/15 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          {/* Connection status card */}
          <div
            className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${
              synapse?.connected
                ? 'border-primary-200 bg-primary-50/70'
                : 'border-amber-200 bg-amber-50'
            }`}
          >
            <div className="flex items-start gap-3">
              {synapse?.connected ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              )}
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {synapse?.connected
                    ? `Đã kết nối & xác thực thành công (${synapse.authMode})`
                    : 'Chưa xác thực với SynapseOne'}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {synapse?.connected
                    ? 'Mọi thao tác đăng ký, AI Matching, AI Twin, SOS Lock, Chat Realtime, Auto-Roadmap & Knowledge Graph đang đọc/ghi thật qua SynapseOne.'
                    : synapse?.lastError || 'Vui lòng cấu hình SYNAPSEONE_API_KEY trong tệp .env và chọn kiểm tra lại kết nối.'}
                </p>
              </div>
            </div>
            <button
              onClick={handleBootstrap}
              disabled={booting}
              className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${booting ? 'animate-spin' : ''}`} />
              {booting ? 'Đang đồng bộ...' : 'Kiểm tra & Khởi tạo'}
            </button>
          </div>

          {/* Live Upstreams */}
          {upstreams.length > 0 && (
            <div>
              <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Server className="h-3.5 w-3.5 text-primary-600" /> Trạng thái Upstream Gateway trực tiếp (/ready)
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5">
                {upstreams.map((u) => (
                  <div
                    key={u.name}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-canvas px-3 py-2"
                  >
                    <span className="text-xs font-medium text-slate-800 capitalize">{u.name}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-mono ${
                        u.ok ? 'text-primary-600' : 'text-rose-600'
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${u.ok ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      {u.ms !== undefined ? `${u.ms}ms` : 'ok'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Service Mapping Table (Deliverable 1 live view!) */}
          <div>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Bảng ánh xạ dịch vụ SynapseOne theo từng tính năng (A → E)
            </h3>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-canvas text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Tính năng</th>
                    <th className="px-4 py-3 font-semibold">Dịch vụ SynapseOne</th>
                    <th className="px-4 py-3 font-semibold">Lý do thiết kế</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(systemStatus?.serviceMapping || []).map((row) => (
                    <tr key={row.code} className="align-top hover:bg-primary-50/30">
                      <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                        <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-primary-600 text-[10px] font-bold text-white">
                          {row.code}
                        </span>
                        {row.feature}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {row.services.map((s) => (
                            <span
                              key={s}
                              className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700 border border-primary-100"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 leading-relaxed">{row.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
