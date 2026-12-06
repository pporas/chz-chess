import { useAuthStore } from '../store/authStore';
import { Game, GameCreateRequest, MoveRequest, AuthResponse, User, ChatMessage } from '../types';

const API_BASE = '/api';

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const { accessToken } = useAuthStore.getState();

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (accessToken) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    if (response.status === 401) {
      useAuthStore.getState().logout();
      window.location.href = '/login';
    }
    throw new Error(`API Error: ${response.status}`);
  }

  return response.json();
}

export const api = {
  auth: {
    getChzzkAuthUrl: () => request<{ authUrl: string }>('/auth/chzzk'),
    callback: (code: string, state: string) => request<AuthResponse>(`/auth/chzzk/callback?code=${code}&state=${state}`),
    refresh: (refreshToken: string) => request<AuthResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),
    logout: () => request<void>('/auth/logout', { method: 'POST' }),
    getCurrentUser: () => request<User>('/auth/me'),
  },

  games: {
    create: (data: GameCreateRequest) => request<Game>('/games', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
    join: (gameId: string) => request<Game>(`/games/${gameId}/join`, { method: 'POST' }),
    makeMove: (gameId: string, data: MoveRequest) => request<Game>(`/games/${gameId}/move`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
    get: (gameId: string) => request<Game>(`/games/${gameId}`),
    getMyGames: () => request<Game[]>('/games'),
  },
};