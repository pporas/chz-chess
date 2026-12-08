export type Side = 'WHITE' | 'BLACK';
export type Winner = 'STREAMER' | 'VIEWERS' | 'DRAW';

export interface User {
  id: number;
  chzzkUserId: string;
  nickname: string;
  profileImageUrl?: string;
  hasChzzkChannel: boolean;
  /** 치지직 로그인 토큰이 있어 스트리머 계정으로 채팅을 보낼 수 있음 */
  canSendChat?: boolean;
  role?: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
}

export interface ChatConnection {
  chatChannelId: string;
  accessToken: string;
}

export interface GameRecordRequest {
  streamerColor: Side;
  winner: Winner;
  reason: string;
  pgn: string;
  moveCount: number;
  totalVotes: number;
  timeControl: string | null;
}

export interface GameRecordItem {
  id: number;
  streamerColor: Side;
  winner: Winner;
  reason: string;
  moveCount: number;
  totalVotes: number;
  timeControl: string | null;
  createdAt: string;
}

export interface GameRecordDetail extends GameRecordItem {
  pgn: string | null;
}

export interface AdminUser {
  id: number;
  nickname: string;
  chzzkUserId: string;
  profileImageUrl?: string;
  type: 'CHZZK' | 'TEST';
  active: boolean;
  wins: number;
  losses: number;
  draws: number;
  createdAt: string;
  lastLoginAt: string;
}

export interface AdminUserPage {
  items: AdminUser[];
  page: number;
  totalPages: number;
  totalElements: number;
}

export interface AdminOverview {
  users: number;
  activeUsers: number;
  games: number;
  gamesToday: number;
}

export interface GameStats {
  wins: number;
  losses: number;
  draws: number;
  recent: GameRecordItem[];
}
