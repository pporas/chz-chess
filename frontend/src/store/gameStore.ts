import { create } from 'zustand';
import { Game, Move, ChatMessage, User } from '../types';

interface GameState {
  currentGame: Game | null;
  moves: Move[];
  chatMessages: ChatMessage[];
  isConnected: boolean;
  myColor: 'WHITE' | 'BLACK' | null;
  opponent: User | null;
  setCurrentGame: (game: Game | null) => void;
  updateGame: (game: Partial<Game>) => void;
  addMove: (move: Move) => void;
  setMoves: (moves: Move[]) => void;
  addChatMessage: (message: ChatMessage) => void;
  setChatMessages: (messages: ChatMessage[]) => void;
  setConnected: (connected: boolean) => void;
  setMyColor: (color: 'WHITE' | 'BLACK' | null) => void;
  setOpponent: (opponent: User | null) => void;
  reset: () => void;
}

export const useGameStore = create<GameState>((set) => ({
  currentGame: null,
  moves: [],
  chatMessages: [],
  isConnected: false,
  myColor: null,
  opponent: null,
  setCurrentGame: (game) => set({ currentGame: game }),
  updateGame: (game) =>
    set((state) => ({
      currentGame: state.currentGame ? { ...state.currentGame, ...game } : null,
    })),
  addMove: (move) =>
    set((state) => ({ moves: [...state.moves, move] })),
  setMoves: (moves) => set({ moves }),
  addChatMessage: (message) =>
    set((state) => ({ chatMessages: [...state.chatMessages, message] })),
  setChatMessages: (messages) => set({ chatMessages: messages }),
  setConnected: (connected) => set({ isConnected: connected }),
  setMyColor: (color) => set({ myColor: color }),
  setOpponent: (opponent) => set({ opponent }),
  reset: () =>
    set({
      currentGame: null,
      moves: [],
      chatMessages: [],
      isConnected: false,
      myColor: null,
      opponent: null,
    }),
}));