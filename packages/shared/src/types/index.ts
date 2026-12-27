import type { CombinationType, Rank, Suit } from '../constants/index.js';

export interface Card {
  id: string; // e.g. "4D", "10S", "2H"
  rank: Rank;
  suit: Suit;
}

export interface EvaluatedCombination {
  type: CombinationType;
  cards: Card[];
  length: number;
  primaryRank: number;
  secondaryRank?: number;
  primarySuit: number;
  secondarySuit?: number;
  label: string;
}

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface RoomPlayer {
  id: string;
  nickname: string;
  initials: string;
  avatarColor: string;
  seatIndex: number;
  isHost: boolean;
  isReady: boolean;
  isOnline: boolean;
  disconnectedAt: number | null;
}

export interface GamePlayerPublic {
  id: string;
  nickname: string;
  initials: string;
  avatarColor: string;
  seatIndex: number;
  finishPlace: number | null;
  cardCount: number;
  isOnline: boolean;
  hasPassed: boolean;
  isCurrentTurn: boolean;
  isLastPlayed: boolean;
}

export interface LastPlayInfo {
  playerId: string;
  nickname: string;
  combination: EvaluatedCombination;
  timestamp: number;
}

export interface GameFinishedSummary {
  reason: 'winner' | 'boom' | 'playerDisconnected';
  winnerId: string | null;
  winnerNickname: string | null;
  winnerAvatarColor: string | null;
  winnerInitials: string | null;
  disconnectedNickname?: string;
  standings: Array<{
    playerId: string;
    nickname: string;
    initials: string;
    avatarColor: string;
    cardCount: number;
    isWinner: boolean;
  }>;
  finishedAt: number;
}

export interface GamePublicState {
  serverNow: number;
  discardingThrees: boolean;
  gameId: string;
  status: 'playing' | 'finished';
  roundNumber: number;
  trickNumber: number;
  stateVersion: number;
  players: GamePlayerPublic[];
  currentTurnPlayerId: string;
  openingPlayerId: string;
  activeCombination: EvaluatedCombination | null;
  lastSuccessfulPlayerId: string | null;
  lastPlay: LastPlayInfo | null;
  consecutivePasses: number;
  isNewTrick: boolean;
  turnDeadline: number;
  turnDurationSeconds: number;
  removedRank3Count: number;
  unusedCardCount: number;
  finished: GameFinishedSummary | null;
  lastActionNote: string | null;
}

export interface ChatMessage {
  id: string;
  roomCode: string;
  type: 'user' | 'system';
  senderId?: string;
  senderName?: string;
  senderInitials?: string;
  senderColor?: string;
  text: string;
  timestamp: number;
}

export interface StreakEntry {
  name: string;
  current: number;
}
export interface StreakBoard {
  leaders: StreakEntry[];
  mine: StreakEntry | null;
}

export interface PublicLobby {
  code: string;
  host: string;
  count: number;
  capacity: number;
}

export interface LiveTable {
  gameId: string;
  names: string[];
  round: number;
}

export interface RoomPublicState {
  code: string;
  status: RoomStatus;
  hostId: string;
  players: RoomPlayer[];
  maxPlayers: number;
  minPlayers: number;
  createdAt: number;
  stateVersion: number;
  game: GamePublicState | null;
}

export interface PrivateHandPayload {
  gameId: string;
  stateVersion: number;
  cards: Card[];
  originalThreeSpadesHolder: boolean;
}

export interface SessionInfo {
  sessionToken: string;
  playerId: string;
  roomCode: string;
  nickname: string;
}

export interface AckSuccess<T = unknown> {
  ok: true;
  data: T;
}

export interface AckError {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

export type AckResponse<T = unknown> = AckSuccess<T> | AckError;
