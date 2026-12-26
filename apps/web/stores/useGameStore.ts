'use client';

import {
  sortCards,
  type Card,
  type ChatMessage,
  type GameFinishedSummary,
  type GamePublicState,
  type RoomPublicState,
  type SessionInfo,
} from '@card-room/shared';
import { create } from 'zustand';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface ToastNotice {
  id: string;
  tone: 'info' | 'error' | 'success';
  message: string;
}

interface GameStore {
  connectionState: ConnectionState;
  latencyMs: number | null;
  session: SessionInfo | null;
  room: RoomPublicState | null;
  game: GamePublicState | null;
  hand: Card[];
  selectedCardIds: string[];
  originalThreeSpadesHolder: boolean;
  chatMessages: ChatMessage[];
  typingPlayers: Record<string, string>; // playerId -> nickname
  unreadChatCount: number;
  isChatOpen: boolean;
  isPendingAction: boolean;
  sortDescending: boolean;
  toast: ToastNotice | null;
  finishedModal: GameFinishedSummary | null;
  isHowToPlayOpen: boolean;
  reconnectingPlayerBanner: string | null;

  setConnectionState: (state: ConnectionState) => void;
  setLatencyMs: (ms: number | null) => void;
  setSession: (session: SessionInfo | null) => void;
  setRoom: (room: RoomPublicState | null) => void;
  setGame: (game: GamePublicState | null) => void;
  setHand: (cards: Card[], originalThreeSpadesHolder?: boolean) => void;
  toggleSelectCard: (cardId: string) => void;
  setSelectedCardIds: (cardIds: string[]) => void;
  clearSelection: () => void;
  toggleSortOrder: () => void;
  setChatMessages: (messages: ChatMessage[]) => void;
  addChatMessage: (message: ChatMessage) => void;
  setTypingPlayer: (playerId: string, nickname: string) => void;
  clearTypingPlayer: (playerId: string) => void;
  setChatOpen: (open: boolean) => void;
  resetUnreadChat: () => void;
  setPendingAction: (pending: boolean) => void;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  clearToast: () => void;
  setFinishedModal: (summary: GameFinishedSummary | null) => void;
  setHowToPlayOpen: (open: boolean) => void;
  setReconnectingPlayerBanner: (text: string | null) => void;
  resetRoomState: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  connectionState: 'connecting',
  latencyMs: null,
  session: null,
  room: null,
  game: null,
  hand: [],
  selectedCardIds: [],
  originalThreeSpadesHolder: false,
  chatMessages: [],
  typingPlayers: {},
  unreadChatCount: 0,
  isChatOpen: true,
  isPendingAction: false,
  sortDescending: false,
  toast: null,
  finishedModal: null,
  isHowToPlayOpen: false,
  reconnectingPlayerBanner: null,

  setConnectionState: (connectionState) => set({ connectionState }),
  setLatencyMs: (latencyMs) => set({ latencyMs }),
  setSession: (session) => set({ session }),
  setRoom: (room) =>
    set((state) => ({
      room,
      game: room ? room.game : null,
      finishedModal:
        room && room.status === 'lobby'
          ? state.finishedModal?.reason === 'playerDisconnected'
            ? state.finishedModal
            : null
          : room?.game?.finished ?? state.finishedModal,
    })),
  setGame: (game) =>
    set((state) => ({
      game,
      room: state.room ? { ...state.room, game } : null,
      finishedModal: game?.finished ?? (game?.status === 'playing' ? null : state.finishedModal),
    })),
  setHand: (cards, originalThreeSpadesHolder) =>
    set((state) => {
      const sorted = sortCards(cards);
      const ordered = state.sortDescending ? [...sorted].reverse() : sorted;
      const validIds = new Set(ordered.map((c) => c.id));
      return {
        hand: ordered,
        selectedCardIds: state.selectedCardIds.filter((id) => validIds.has(id)),
        originalThreeSpadesHolder:
          originalThreeSpadesHolder ?? state.originalThreeSpadesHolder,
      };
    }),
  toggleSelectCard: (cardId) =>
    set((state) => {
      const exists = state.selectedCardIds.includes(cardId);
      return {
        selectedCardIds: exists
          ? state.selectedCardIds.filter((id) => id !== cardId)
          : [...state.selectedCardIds, cardId],
      };
    }),
  setSelectedCardIds: (selectedCardIds) => set({ selectedCardIds }),
  clearSelection: () => set({ selectedCardIds: [] }),
  toggleSortOrder: () =>
    set((state) => {
      const nextDesc = !state.sortDescending;
      const sorted = sortCards(state.hand);
      return {
        sortDescending: nextDesc,
        hand: nextDesc ? sorted.reverse() : sorted,
      };
    }),
  setChatMessages: (chatMessages) => set({ chatMessages, unreadChatCount: 0 }),
  addChatMessage: (message) =>
    set((state) => {
      if (state.chatMessages.some((m) => m.id === message.id)) return state;
      const next = [...state.chatMessages, message].slice(-100);
      const shouldIncrement = !state.isChatOpen && message.type === 'user';
      return {
        chatMessages: next,
        unreadChatCount: shouldIncrement ? state.unreadChatCount + 1 : state.unreadChatCount,
      };
    }),
  setTypingPlayer: (playerId, nickname) =>
    set((state) => ({
      typingPlayers: { ...state.typingPlayers, [playerId]: nickname },
    })),
  clearTypingPlayer: (playerId) =>
    set((state) => {
      const next = { ...state.typingPlayers };
      delete next[playerId];
      return { typingPlayers: next };
    }),
  setChatOpen: (isChatOpen) =>
    set((state) => ({
      isChatOpen,
      unreadChatCount: isChatOpen ? 0 : state.unreadChatCount,
    })),
  resetUnreadChat: () => set({ unreadChatCount: 0 }),
  setPendingAction: (isPendingAction) => set({ isPendingAction }),
  showToast: (message, tone = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    set({ toast: { id, tone, message } });
    setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 3500);
  },
  clearToast: () => set({ toast: null }),
  setFinishedModal: (finishedModal) => set({ finishedModal }),
  setHowToPlayOpen: (isHowToPlayOpen) => set({ isHowToPlayOpen }),
  setReconnectingPlayerBanner: (reconnectingPlayerBanner) => set({ reconnectingPlayerBanner }),
  resetRoomState: () =>
    set({
      session: null,
      room: null,
      game: null,
      hand: [],
      selectedCardIds: [],
      originalThreeSpadesHolder: false,
      chatMessages: [],
      typingPlayers: {},
      unreadChatCount: 0,
      isPendingAction: false,
      finishedModal: null,
      reconnectingPlayerBanner: null,
    }),
}));
