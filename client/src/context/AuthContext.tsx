import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../lib/api';
import { AppNotification, PublicUser, SystemStatusResponse } from '../types';

export interface RealtimeMessage {
  id: string;
  topic: string;
  eventType: string;
  data: unknown;
  timestamp: string;
}

type RealtimeListener = (msg: RealtimeMessage) => void;

interface ToastItem {
  id: string;
  title: string;
  body?: string;
  tone?: 'pine' | 'blossom' | 'error';
}

interface AuthContextValue {
  user: PublicUser | null;
  loading: boolean;
  systemStatus: SystemStatusResponse | null;
  sseConnected: boolean;
  notifications: AppNotification[];
  unreadCount: number;
  toasts: ToastItem[];
  pushToast: (title: string, body?: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { email: string; password: string; fullName: string; studentId: string; bio?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshSystemStatus: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  toggleOnline: (online: boolean) => Promise<void>;
  subscribeRealtime: (listener: RealtimeListener) => () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [systemStatus, setSystemStatus] = useState<SystemStatusResponse | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const listenersRef = useRef<Set<RealtimeListener>>(new Set());

  const pushToast = useCallback((title: string, body?: string, tone: ToastItem['tone'] = 'pine') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, body, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshSystemStatus = useCallback(async () => {
    try {
      const data = await apiRequest<SystemStatusResponse>('/api/system/status');
      setSystemStatus(data);
    } catch {
      // ignore
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const res = await apiRequest<{ notifications: AppNotification[] }>('/api/system/notifications');
      setNotifications(res.notifications || []);
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/auth/me');
      setUser(res.user);
      await refreshNotifications();
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    refreshSystemStatus();
    refreshUser();
  }, [refreshSystemStatus, refreshUser]);

  // Connect live SSE bridge to SynapseStream whenever authenticated
  useEffect(() => {
    const token = getStoredToken();
    if (!user || !token) {
      setSseConnected(false);
      return;
    }

    const es = new EventSource(`/api/system/realtime?token=${encodeURIComponent(token)}`);
    const eventTypes = [
      'SOS_CREATED',
      'SOS_WAITING',
      'SOS_REDISPATCHED',
      'SOS_CLAIMED',
      'SOS_RESOLVED',
      'CHAT_MESSAGE',
      'BOOKING_CREATED',
      'BOOKING_UPDATED',
      'BOOKING_COMPLETED',
      'MENTOR_SCHEDULE_UPDATED',
      'NOTIFICATION_NEW',
      'MENTOR_APPLICATION_NEW',
    ];

    es.addEventListener('CONNECTED', () => setSseConnected(true));
    es.onerror = () => setSseConnected(false);

    const handler = (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as RealtimeMessage;
        listenersRef.current.forEach((fn) => fn(parsed));

        if (parsed.eventType === 'NOTIFICATION_NEW') {
          const notif = parsed.data as AppNotification;
          setNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)].slice(0, 30));
          pushToast(notif.title, notif.body, notif.type === 'SOS' ? 'blossom' : 'pine');
        }
      } catch {
        // ignore malformed event
      }
    };

    for (const type of eventTypes) {
      es.addEventListener(type, handler as EventListener);
    }

    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [user?.id, pushToast]);

  // Keep Mentor online presence heartbeat alive in Synapse Faststore
  useEffect(() => {
    if (!user?.isMentor || !user?.isOnline) return;
    const timer = setInterval(() => {
      apiRequest('/api/auth/presence', { method: 'POST', body: JSON.stringify({ online: true }) }).catch(() => {});
    }, 90_000);
    return () => clearInterval(timer);
  }, [user?.id, user?.isMentor, user?.isOnline]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.token);
    setUser(res.user);
    await refreshNotifications();
    pushToast(`Chào mừng trở lại, ${res.user.fullName}!`, `${res.user.studentId} · ${res.user.majorName}`);
  };

  const register = async (input: {
    email: string;
    password: string;
    fullName: string;
    studentId: string;
    bio?: string;
  }) => {
    const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setStoredToken(res.token);
    setUser(res.user);
    pushToast('Đăng ký tài khoản thành công!', 'Bạn có thể tìm Mentor AI hoặc gọi SOS ngay bây giờ.');
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setNotifications([]);
  };

  const toggleOnline = async (online: boolean) => {
    await apiRequest('/api/auth/presence', {
      method: 'POST',
      body: JSON.stringify({ online }),
    });
    setUser((prev) => (prev ? { ...prev, isOnline: online } : prev));
    pushToast(
      online ? 'Đã bật trạng thái trực tuyến hỗ trợ SOS' : 'Đã tạm tắt trạng thái trực tuyến SOS',
      online ? 'Trạng thái được đồng bộ qua Synapse Faststore' : undefined,
      online ? 'pine' : 'blossom'
    );
  };

  const markAllNotificationsRead = async () => {
    await apiRequest('/api/system/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const subscribeRealtime = useCallback((listener: RealtimeListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        systemStatus,
        sseConnected,
        notifications,
        unreadCount,
        toasts,
        pushToast,
        dismissToast,
        login,
        register,
        logout,
        refreshUser,
        refreshSystemStatus,
        refreshNotifications,
        markAllNotificationsRead,
        toggleOnline,
        subscribeRealtime,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
