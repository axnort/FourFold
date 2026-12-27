import {
  AVATAR_COLORS,
  CardGameEngine,
  DEFAULT_GAME_RULES,
  type GameRulesConfig,
  type RoomPlayer,
  type RoomPublicState,
  type RoomStatus,
} from '@card-room/shared';
import { nanoid } from 'nanoid';
import {
  cryptoRandomInt,
  generateRoomCode,
  generateSessionToken,
  getInitials,
} from '../utils/security.js';

export interface InternalRoomPlayer extends RoomPlayer {
  visitorKey?: string;
  sessionToken: string;
  socketId: string | null;
  disconnectTimer: NodeJS.Timeout | null;
}

export interface InternalRoom {
  code: string;
  status: RoomStatus;
  hostId: string;
  players: Map<string, InternalRoomPlayer>;
  playersByToken: Map<string, string>; // sessionToken -> playerId
  createdAt: number;
  lastActivityAt: number;
  stateVersion: number;
  roundNumber: number;
  game: CardGameEngine | null;
  turnTimer: NodeJS.Timeout | null;
}

export interface RoomManagerConfig {
  turnDurationSeconds: number;
  reconnectGraceSeconds: number;
  roomExpirationMinutes: number;
  rulesOverrides?: Partial<GameRulesConfig>;
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private socketIndex = new Map<string, { roomCode: string; playerId: string }>();
  private readonly config: RoomManagerConfig;
  private readonly rules: GameRulesConfig;

  constructor(config?: Partial<RoomManagerConfig>) {
    this.config = {
      turnDurationSeconds: config?.turnDurationSeconds ?? DEFAULT_GAME_RULES.turnDurationSeconds,
      reconnectGraceSeconds:
        config?.reconnectGraceSeconds ?? DEFAULT_GAME_RULES.reconnectGraceSeconds,
      roomExpirationMinutes: config?.roomExpirationMinutes ?? 60,
      rulesOverrides: config?.rulesOverrides,
    };
    this.rules = {
      ...DEFAULT_GAME_RULES,
      turnDurationSeconds: this.config.turnDurationSeconds,
      reconnectGraceSeconds: this.config.reconnectGraceSeconds,
      ...config?.rulesOverrides,
    };
  }

  publicLobbies() {
    return [...this.rooms.values()]
      .filter((r) => r.status === 'lobby' && r.players.get(r.hostId)?.isOnline)
      .map((r) => ({
        code: r.code,
        host: r.players.get(r.hostId)!.nickname,
        count: r.players.size,
        capacity: this.rules.maxPlayers,
      }));
  }

  liveRooms() {
    return [...this.rooms.values()].filter(
      (r) => r.status === 'playing' && r.game?.getStatus() === 'playing',
    );
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(roomCode: string): InternalRoom | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  getBySocket(socketId: string): { room: InternalRoom; player: InternalRoomPlayer } | null {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return null;
    const room = this.rooms.get(ref.roomCode);
    if (!room) {
      this.socketIndex.delete(socketId);
      return null;
    }
    const player = room.players.get(ref.playerId);
    if (!player) {
      this.socketIndex.delete(socketId);
      return null;
    }
    return { room, player };
  }

  createRoom(
    nickname: string,
    socketId: string,
  ): {
    room: InternalRoom;
    player: InternalRoomPlayer;
  } {
    const existingCodes = new Set(this.rooms.keys());
    const code = generateRoomCode(existingCodes);
    const now = Date.now();
    const playerId = nanoid(10);
    const sessionToken = generateSessionToken();

    const player: InternalRoomPlayer = {
      id: playerId,
      nickname: nickname.trim(),
      initials: getInitials(nickname),
      avatarColor: AVATAR_COLORS[0],
      seatIndex: 0,
      isHost: true,
      isReady: true,
      isOnline: true,
      disconnectedAt: null,
      sessionToken,
      socketId,
      disconnectTimer: null,
    };

    const room: InternalRoom = {
      code,
      status: 'lobby',
      hostId: playerId,
      players: new Map([[playerId, player]]),
      playersByToken: new Map([[sessionToken, playerId]]),
      createdAt: now,
      lastActivityAt: now,
      stateVersion: 1,
      roundNumber: 0,
      game: null,
      turnTimer: null,
    };

    this.rooms.set(code, room);
    this.socketIndex.set(socketId, { roomCode: code, playerId });
    return { room, player };
  }

  joinRoom(
    roomCode: string,
    nickname: string,
    socketId: string,
  ):
    | { ok: true; room: InternalRoom; player: InternalRoomPlayer }
    | { ok: false; code: string; message: string } {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found or expired.' };
    }
    if (room.status === 'playing') {
      return {
        ok: false,
        code: 'GAME_IN_PROGRESS',
        message: 'A game is already in progress in this room.',
      };
    }
    if (room.players.size >= this.rules.maxPlayers) {
      return { ok: false, code: 'ROOM_FULL', message: 'This room is full (4/4 players).' };
    }

    const usedSeats = new Set([...room.players.values()].map((p) => p.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex) && seatIndex < this.rules.maxPlayers) {
      seatIndex++;
    }

    const playerId = nanoid(10);
    const sessionToken = generateSessionToken();
    const player: InternalRoomPlayer = {
      id: playerId,
      nickname: nickname.trim(),
      initials: getInitials(nickname),
      avatarColor: AVATAR_COLORS[seatIndex % AVATAR_COLORS.length],
      seatIndex,
      isHost: false,
      isReady: false,
      isOnline: true,
      disconnectedAt: null,
      sessionToken,
      socketId,
      disconnectTimer: null,
    };

    room.players.set(playerId, player);
    room.playersByToken.set(sessionToken, playerId);
    room.lastActivityAt = Date.now();
    room.stateVersion++;
    this.socketIndex.set(socketId, { roomCode: room.code, playerId });

    return { ok: true, room, player };
  }

  authenticate(
    roomCode: string,
    sessionToken: string,
  ): { room: InternalRoom; player: InternalRoomPlayer } | null {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return null;
    const playerId = room.playersByToken.get(sessionToken);
    if (!playerId) return null;
    const player = room.players.get(playerId);
    if (!player) return null;
    return { room, player };
  }

  bindSocket(room: InternalRoom, player: InternalRoomPlayer, newSocketId: string): string | null {
    const previousSocketId = player.socketId;
    if (previousSocketId && previousSocketId !== newSocketId) {
      this.socketIndex.delete(previousSocketId);
    }
    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    player.socketId = newSocketId;
    player.isOnline = true;
    player.disconnectedAt = null;
    this.socketIndex.set(newSocketId, { roomCode: room.code, playerId: player.id });
    if (room.game) {
      room.game.setPlayerOnline(player.id, true);
    }
    room.lastActivityAt = Date.now();
    room.stateVersion++;
    return previousSocketId && previousSocketId !== newSocketId ? previousSocketId : null;
  }

  unbindSocket(socketId: string): { room: InternalRoom; player: InternalRoomPlayer } | null {
    const found = this.getBySocket(socketId);
    this.socketIndex.delete(socketId);
    if (!found) return null;
    const { room, player } = found;
    if (player.socketId === socketId) {
      player.socketId = null;
      player.isOnline = false;
      player.disconnectedAt = Date.now();
      if (room.game) {
        room.game.setPlayerOnline(player.id, false);
      }
      room.stateVersion++;
      room.lastActivityAt = Date.now();
    }
    return found;
  }

  removePlayer(
    roomCode: string,
    playerId: string,
  ): {
    roomDeleted: boolean;
    room: InternalRoom | null;
    removedPlayer: InternalRoomPlayer | null;
    newHost: InternalRoomPlayer | null;
  } {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) {
      return { roomDeleted: true, room: null, removedPlayer: null, newHost: null };
    }
    const player = room.players.get(playerId);
    if (!player) {
      return { roomDeleted: false, room, removedPlayer: null, newHost: null };
    }

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    if (player.socketId) {
      this.socketIndex.delete(player.socketId);
    }

    room.players.delete(playerId);
    room.playersByToken.delete(player.sessionToken);
    room.stateVersion++;
    room.lastActivityAt = Date.now();

    if (room.players.size === 0) {
      this.clearTurnTimer(room);
      this.rooms.delete(room.code);
      return { roomDeleted: true, room: null, removedPlayer: player, newHost: null };
    }

    let newHost: InternalRoomPlayer | null = null;
    if (room.hostId === playerId) {
      const sorted = [...room.players.values()].sort((a, b) => a.seatIndex - b.seatIndex);
      newHost = sorted[0];
      newHost.isHost = true;
      newHost.isReady = true;
      room.hostId = newHost.id;
    }

    return { roomDeleted: false, room, removedPlayer: player, newHost };
  }

  startGame(
    room: InternalRoom,
    requesterId: string,
  ): { ok: true; game: CardGameEngine } | { ok: false; code: string; message: string } {
    if (room.hostId !== requesterId) {
      return { ok: false, code: 'NOT_HOST', message: 'Only the host can start the game.' };
    }
    if (room.status === 'playing') {
      return { ok: false, code: 'ALREADY_PLAYING', message: 'Game is already in progress.' };
    }
    if (room.players.size !== this.rules.maxPlayers) {
      return {
        ok: false,
        code: 'NOT_ENOUGH_PLAYERS',
        message: 'Permainan hanya bisa dimulai dengan tepat 4 pemain.',
      };
    }

    const playersList = [...room.players.values()].sort((a, b) => a.seatIndex - b.seatIndex);
    const allReady = playersList.every((p) => p.isOnline && p.isReady);
    if (!allReady) {
      return {
        ok: false,
        code: 'PLAYERS_NOT_READY',
        message: 'Keempat pemain harus terhubung dan siap.',
      };
    }

    this.clearTurnTimer(room);
    room.roundNumber++;
    room.status = 'playing';
    room.game = new CardGameEngine({
      gameId: nanoid(12),
      roundNumber: room.roundNumber,
      players: playersList.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        initials: p.initials,
        avatarColor: p.avatarColor,
        seatIndex: p.seatIndex,
        isOnline: p.isOnline,
      })),
      config: this.rules,
      randomInt: cryptoRandomInt,
    });
    room.stateVersion++;
    room.lastActivityAt = Date.now();
    return { ok: true, game: room.game };
  }

  resetToLobby(room: InternalRoom): void {
    this.clearTurnTimer(room);
    room.status = 'lobby';
    room.game = null;
    for (const p of room.players.values()) {
      p.isReady = p.isHost;
    }
    room.stateVersion++;
    room.lastActivityAt = Date.now();
  }

  clearTurnTimer(room: InternalRoom): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }
  }

  scheduleTurnTimer(room: InternalRoom, onTimeout: () => void): void {
    this.clearTurnTimer(room);
    if (!room.game || room.game.getStatus() !== 'playing') return;
    const delayMs = Math.max(250, room.game.getTurnDeadline() - Date.now());
    room.turnTimer = setTimeout(() => {
      room.turnTimer = null;
      onTimeout();
    }, delayMs);
    if (typeof room.turnTimer.unref === 'function') {
      room.turnTimer.unref();
    }
  }

  toPublicState(room: InternalRoom): RoomPublicState {
    const players = [...room.players.values()]
      .sort((a, b) => a.seatIndex - b.seatIndex)
      .map((p) => ({
        id: p.id,
        nickname: p.nickname,
        initials: p.initials,
        avatarColor: p.avatarColor,
        seatIndex: p.seatIndex,
        isHost: p.isHost,
        isReady: p.isReady,
        isOnline: p.isOnline,
        disconnectedAt: p.disconnectedAt,
      }));

    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      players,
      maxPlayers: this.rules.maxPlayers,
      minPlayers: this.rules.minPlayers,
      createdAt: room.createdAt,
      stateVersion: room.stateVersion,
      game: room.game ? room.game.getPublicState() : null,
    };
  }

  cleanupExpiredRooms(): string[] {
    const now = Date.now();
    const maxAgeMs = this.config.roomExpirationMinutes * 60 * 1000;
    const deleted: string[] = [];
    for (const [code, room] of this.rooms.entries()) {
      const anyOnline = [...room.players.values()].some((p) => p.isOnline);
      if (!anyOnline && now - room.lastActivityAt > maxAgeMs) {
        this.clearTurnTimer(room);
        for (const p of room.players.values()) {
          if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
        }
        this.rooms.delete(code);
        deleted.push(code);
      }
    }
    return deleted;
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.clearTurnTimer(room);
      for (const p of room.players.values()) {
        if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      }
    }
    this.rooms.clear();
    this.socketIndex.clear();
  }
}
