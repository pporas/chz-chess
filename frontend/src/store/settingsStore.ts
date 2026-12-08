import { create } from 'zustand';
import type { TimePreset } from '../lib/timeControl';
import type { Side } from '../types';

export type ColorChoice = Side | 'RANDOM';
export type NoVoteAction = 'extend' | 'random' | 'forfeit';
/** 기물 조작: 끌어서 놓기 / 클릭해서 고른 뒤 칸 클릭 / 둘 다 */
export type MoveInput = 'drag' | 'click' | 'both';

export interface GameSettings {
  streamerColor: ColorChoice;
  voteSeconds: number;
  noVoteAction: NoVoteAction;
  showArrows: boolean;
  autoSwitchView: boolean;
  timePreset: TimePreset;
  sound: boolean;
  /** 시청자 투표 중에 내 다음 수를 미리 예약 */
  premove: boolean;
  moveInput: MoveInput;
}

interface SettingsState extends GameSettings {
  update: (patch: Partial<GameSettings>) => void;
}

// 게임 설정은 저장하지 않는다. 페이지를 열 때마다 항상 기본값에서 시작한다.
export const useSettingsStore = create<SettingsState>()((set) => ({
  streamerColor: 'WHITE',
  voteSeconds: 30,
  noVoteAction: 'forfeit',
  showArrows: true,
  autoSwitchView: true,
  timePreset: 'blitz',
  sound: true,
  premove: false,
  moveInput: 'drag',
  update: (patch) => set(patch),
}));
