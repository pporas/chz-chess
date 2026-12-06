export interface User {
  id: number;
  chzzkUserId: string;
  nickname: string;
  profileImageUrl: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface Game {
  id: string;
  whitePlayer: User | null;
  blackPlayer: User | null;
  currentTurn: 'WHITE' | 'BLACK';
  status: 'WAITING' | 'IN_PROGRESS' | 'FINISHED';
  fen: string;
  pgn: string;
  whiteRating: number;
  blackRating: number;
  result: 'WHITE_WIN' | 'BLACK_WIN' | 'DRAW' | null;
  chatChannelId: string;
  createdAt: string;
  updatedAt: string;
  lastMoveAt: string;
}

export interface Move {
  id: number;
  gameId: string;
  playerId: number;
  moveNumber: number;
  uci: string;
  san: string;
  fenAfterMove: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  gameId: string;
  senderId: number;
  senderNickname: string;
  senderProfileImageUrl: string;
  content: string;
  messageType: 'CHAT' | 'MOVE' | 'SYSTEM' | 'DRAW_OFFER' | 'RESIGN';
  moveData?: Move;
  createdAt: string;
}

export interface GameCreateRequest {
  timeControl: number;
  increment: number;
  isRated: boolean;
  playAsWhite: boolean;
}

export interface MoveRequest {
  gameId: string;
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface WebSocketMessage {
  destination: string;
  body: string;
}