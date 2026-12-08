import { create } from 'zustand';

export type ChatStatus = 'vote' | 'duplicate' | 'invalid' | 'chat';

export interface FeedItem {
  id: number;
  nickname: string;
  text: string;
  status: ChatStatus;
  san?: string;
  /** 스트리머 본인이 쓴 채팅 */
  streamer?: boolean;
}

const MAX_ITEMS = 80;
let seq = 0;

interface ChatFeedState {
  items: FeedItem[];
  push: (item: Omit<FeedItem, 'id'>) => void;
  clear: () => void;
}

// 채팅은 초당 수십 개가 올 수 있어 게임 화면과 분리된 스토어에 두고,
// 들어온 메시지를 모아 프레임당 한 번만 반영한다.
export const useChatFeedStore = create<ChatFeedState>()((set) => {
  let pending: FeedItem[] = [];
  let frame = 0;

  const flush = () => {
    frame = 0;
    const batch = pending;
    pending = [];
    set((state) => {
      const next = state.items.concat(batch);
      return { items: next.length > MAX_ITEMS ? next.slice(-MAX_ITEMS) : next };
    });
  };

  return {
    items: [],
    push: (item) => {
      pending.push({ ...item, id: ++seq });
      if (!frame) frame = requestAnimationFrame(flush);
    },
    clear: () => {
      cancelAnimationFrame(frame);
      frame = 0;
      pending = [];
      set({ items: [] });
    },
  };
});
