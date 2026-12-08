import type { Winner } from '../types';

export const REASON_LABEL: Record<string, string> = {
  CHECKMATE: '체크메이트',
  RESIGN: '기권',
  STALEMATE: '스테일메이트',
  INSUFFICIENT_MATERIAL: '기물 부족',
  THREEFOLD_REPETITION: '3회 동형 반복',
  FIFTY_MOVES: '50수 규칙',
  TIMEOUT: '시간 초과 기권',
  NO_VOTE: '투표 없음 (시청자 기권)',
  DRAW: '무승부',
};

export const reasonLabel = (reason: string) => REASON_LABEL[reason] ?? reason;

export const WINNER_TITLE: Record<Winner, string> = {
  STREAMER: '스트리머 승리',
  VIEWERS: '시청자 승리',
  DRAW: '무승부',
};

export const WINNER_SHORT: Record<Winner, string> = { STREAMER: '승', VIEWERS: '패', DRAW: '무' };
