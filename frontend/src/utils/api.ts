import { useAuthStore } from '../store/authStore';
import type {
  AdminOverview,
  AdminUser,
  AdminUserPage,
  AuthResponse,
  ChatConnection,
  GameRecordDetail,
  GameRecordItem,
  GameRecordRequest,
  GameStats,
  User,
} from '../types';

const API_BASE = '/api';

let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  const { refreshToken } = useAuthStore.getState();
  if (!refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) return null;
      const data: AuthResponse = await response.json();
      const currentUser = useAuthStore.getState().user;
      useAuthStore.getState().setAuth({
        ...data,
        user: data.user || currentUser!,
      });
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function request<T>(endpoint: string, options: RequestInit = {}, retry = true): Promise<T> {
  const { accessToken } = useAuthStore.getState();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401 && retry && !endpoint.startsWith('/auth/refresh')) {
    const newToken = await tryRefreshToken();
    if (newToken) {
      return request<T>(endpoint, options, false);
    }
    useAuthStore.getState().logout();
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    let message = `API Error: ${response.status}`;
    try {
      const errorBody = await response.json();
      if (errorBody?.message) message = errorBody.message;
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  const text = await response.text();
  return text ? JSON.parse(text) : (undefined as T);
}

export const api = {
  auth: {
    getConfig: () => request<{ devLoginEnabled: boolean }>('/auth/config'),
    getChzzkAuthUrl: () => request<{ url: string; authUrl: string }>('/auth/chzzk/url'),
    callback: (code: string, state: string) =>
      request<AuthResponse>('/auth/chzzk/callback', {
        method: 'POST',
        body: JSON.stringify({ code, state }),
      }),
    devLogin: (body: { nickname?: string; channelId?: string }) =>
      request<AuthResponse>('/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    logout: () => request<void>('/auth/logout', { method: 'POST' }),
    getCurrentUser: () => request<User>('/auth/me'),
  },

  chat: {
    getConnection: () => request<ChatConnection>('/chat/connection'),
    send: (message: string) =>
      request<void>('/chat/send', {
        method: 'POST',
        body: JSON.stringify({ message }),
      }),
  },

  games: {
    save: (data: GameRecordRequest) =>
      request<GameRecordItem>('/games', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    get: (id: number) => request<GameRecordDetail>(`/games/${id}`),
    getStats: () => request<GameStats>('/games/stats'),
  },

  admin: {
    overview: () => request<AdminOverview>('/admin/overview'),
    users: (query: string, page: number) =>
      request<AdminUserPage>(`/admin/users?${new URLSearchParams({ query, page: String(page) })}`),
    setActive: (id: number, active: boolean) =>
      request<AdminUser>(`/admin/users/${id}/active`, { method: 'PATCH', body: JSON.stringify({ active }) }),
    resetRecords: (id: number) => request<AdminUser>(`/admin/users/${id}/records`, { method: 'DELETE' }),
    remove: (id: number) => request<void>(`/admin/users/${id}`, { method: 'DELETE' }),
  },
};
