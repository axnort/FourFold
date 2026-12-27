import type {
  AckResponse,
  LiveTable,
  PublicLobby,
  StreakBoard,
  ChatMessage,
  EvaluatedCombination,
  GameFinishedSummary,
  GamePublicState,
  PrivateHandPayload,
  RoomPublicState,
  SessionInfo,
} from '../types/index.js';
import type {
  ChatSendInput,
  ChatTypingInput,
  GamePassInput,
  GamePlayInput,
  GameRematchInput,
  GameSyncInput,
  RoomCreateInput,
  RoomJoinInput,
  RoomLeaveInput,
  RoomReadyInput,
  RoomStartInput,
  SessionResumeInput,
} from '../schemas/index.js';

export interface SessionRestoredPayload {
  room: RoomPublicState;
  session: SessionInfo;
  privateHand: PrivateHandPayload | null;
  chatHistory: ChatMessage[];
}

export interface RoomCreatedPayload {
  room: RoomPublicState;
  session: SessionInfo;
  chatHistory: ChatMessage[];
}

export interface RoomJoinedPayload {
  room: RoomPublicState;
  session: SessionInfo;
  chatHistory: ChatMessage[];
}

export interface ClientToServerEvents {
  'streaks:list': (ack: (board: StreakBoard) => void) => void;
  'presence:count': (ack: (count: number) => void) => void;
  'room:listLobbies': (ack: (tables: PublicLobby[]) => void) => void;
  'room:listLive': (ack: (tables: LiveTable[]) => void) => void;
  'room:watch': (
    code: string | { gameId: string },
    ack: (response: AckResponse<RoomPublicState>) => void,
  ) => void;
  'room:create': (
    payload: RoomCreateInput,
    ack?: (response: AckResponse<RoomCreatedPayload>) => void,
  ) => void;
  'room:join': (
    payload: RoomJoinInput,
    ack?: (response: AckResponse<RoomJoinedPayload>) => void,
  ) => void;
  'room:leave': (
    payload: RoomLeaveInput,
    ack?: (response: AckResponse<{ left: true }>) => void,
  ) => void;
  'room:ready': (
    payload: RoomReadyInput,
    ack?: (response: AckResponse<{ ready: boolean }>) => void,
  ) => void;
  'room:start': (
    payload: RoomStartInput,
    ack?: (response: AckResponse<{ started: true }>) => void,
  ) => void;
  'game:handOrder': (gameId:string,descending:boolean)=>void;
  'game:discardThrees': (
    gameId: string,
    ack: (response: AckResponse<{ discarded: true }>) => void,
  ) => void;
  'game:play': (
    payload: GamePlayInput,
    ack?: (response: AckResponse<{ stateVersion: number }>) => void,
  ) => void;
  'game:pass': (
    payload: GamePassInput,
    ack?: (response: AckResponse<{ stateVersion: number }>) => void,
  ) => void;
  'game:sync': (
    payload: GameSyncInput,
    ack?: (response: AckResponse<SessionRestoredPayload>) => void,
  ) => void;
  'game:rematch': (
    payload: GameRematchInput,
    ack?: (response: AckResponse<{ reset: true }>) => void,
  ) => void;
  'chat:spectator': (text: string, ack: (response: AckResponse<ChatMessage>) => void) => void;
  'chat:send': (payload: ChatSendInput, ack?: (response: AckResponse<ChatMessage>) => void) => void;
  'chat:typing': (payload: ChatTypingInput) => void;
  'chat:stopTyping': (payload: ChatTypingInput) => void;
  'session:resume': (
    payload: SessionResumeInput,
    ack?: (response: AckResponse<SessionRestoredPayload>) => void,
  ) => void;
  'latency:ping': (sentAt: number, ack?: (serverTime: number) => void) => void;
}

export interface ServerToClientEvents {
  'room:created': (payload: RoomCreatedPayload) => void;
  'room:joined': (payload: RoomJoinedPayload) => void;
  'room:updated': (payload: RoomPublicState) => void;
  'room:closed': (payload: { roomCode: string; reason: string }) => void;
  'game:started': (payload: GamePublicState) => void;
  'game:state': (payload: GamePublicState) => void;
  'game:privateHand': (payload: PrivateHandPayload) => void;
  'game:cardsPlayed': (payload: {
    playerId: string;
    nickname: string;
    combination: EvaluatedCombination;
    stateVersion: number;
  }) => void;
  'game:playerPassed': (payload: {
    playerId: string;
    nickname: string;
    stateVersion: number;
  }) => void;
  'game:turnChanged': (payload: {
    currentTurnPlayerId: string;
    turnDeadline: number;
    isNewTrick: boolean;
    stateVersion: number;
  }) => void;
  'game:trickEnded': (payload: {
    winnerId: string;
    winnerNickname: string;
    trickNumber: number;
    stateVersion: number;
  }) => void;
  'game:finished': (payload: GameFinishedSummary) => void;
  'game:invalidMove': (payload: { code: string; message: string; actionId?: string }) => void;
  'chat:history': (messages: ChatMessage[]) => void;
  'chat:message': (payload: ChatMessage) => void;
  'chat:typing': (payload: { playerId: string; nickname: string }) => void;
  'chat:stopTyping': (payload: { playerId: string }) => void;
  'player:connected': (payload: { playerId: string; nickname: string }) => void;
  'player:disconnected': (payload: {
    playerId: string;
    nickname: string;
    graceSeconds: number;
  }) => void;
  'session:restored': (payload: SessionRestoredPayload) => void;
  'server:error': (payload: { code: string; message: string }) => void;
}
