import { createHash } from 'node:crypto';
import { Streaks } from './streaks.js';
import {
  chatSendSchema,
  chatTypingSchema,
  gamePassSchema,
  gamePlaySchema,
  gameRematchSchema,
  gameSyncSchema,
  roomCodeSchema,
  roomCreateSchema,
  roomJoinSchema,
  roomLeaveSchema,
  roomReadySchema,
  roomStartSchema,
  sessionResumeSchema,
  type ChatMessage,
  type RoomPublicState,
  type AckError,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@card-room/shared';
import type { Server, Socket } from 'socket.io';
import type { ChatManager } from '../chat/chat-manager.js';
import { RateLimiter } from '../middleware/rate-limiter.js';
import type { InternalRoom, RoomManager } from '../rooms/room-manager.js';

type TypedIO = Server<ClientToServerEvents, ServerToClientEvents>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

function errAck(code: string, message: string): AckError {
  return { ok: false, error: { code, message } };
}

function sendPrivateHands(io: TypedIO, room: InternalRoom): void {
  if (!room.game) return;
  for (const player of room.players.values()) {
    if (!player.socketId) continue;
    const hand = room.game.getPrivateHand(player.id);
    if (hand) {
      io.to(player.socketId).emit('game:privateHand', hand);
    }
  }
}

export interface SocketHandlerContext {
  io: TypedIO;
  roomManager: RoomManager;
  chatManager: ChatManager;
  reconnectGraceSeconds: number;
}

export function registerSocketHandlers(ctx: SocketHandlerContext): () => void {
  const { io, roomManager, chatManager, reconnectGraceSeconds } = ctx;

  const createLimiter = new RateLimiter(8, 60_000);
  const joinLimiter = new RateLimiter(15, 60_000);
  const chatLimiter = new RateLimiter(10, 10_000);
  const actionLimiter = new RateLimiter(20, 5_000);

  function publishChat(message: ChatMessage) {
    const { roomCode } = message;
    io.to(roomCode).emit('chat:message', message);
    io.to('watch:' + roomCode)
      .to('live:' + roomCode)
      .emit('chat:message', { ...message, roomCode: '' });
  }

  function closeLive(code: string) {
    const channel = 'live:' + code;
    io.to(channel).emit('room:closed', { roomCode: '', reason: 'Pertandingan sudah berakhir.' });
    io.in(channel).socketsLeave(channel);
  }

  function publishRoom(state: RoomPublicState) {
    io.to(state.code)
      .to('watch:' + state.code)
      .emit('room:updated', state);
    if (state.status === 'lobby') closeLive(state.code);
    else io.to('live:' + state.code).emit('room:updated', { ...state, code: '' });
  }

  function closeAudience(code: string) {
    closeLive(code);
    const channel = 'watch:' + code;
    io.to(channel).emit('room:closed', { roomCode: code, reason: 'Room closed.' });
    io.in(channel).socketsLeave(channel);
  }

  const cleanupInterval = setInterval(() => {
    createLimiter.cleanup();
    joinLimiter.cleanup();
    chatLimiter.cleanup();
    actionLimiter.cleanup();
    const expired = roomManager.cleanupExpiredRooms();
    for (const code of expired) {
      closeAudience(code);
      chatManager.deleteRoom(code);
    }
  }, 60_000);
  if (typeof cleanupInterval.unref === 'function') cleanupInterval.unref();

  function broadcastSystemChat(roomCode: string, text: string): void {
    const msg = chatManager.addSystemMessage(roomCode, text);
    io.to(roomCode).emit('chat:message', msg);
  }

  function scheduleNextTurnTimer(room: InternalRoom): void {
    roomManager.scheduleTurnTimer(room, () => {
      if (!room.game || room.game.getStatus() !== 'playing') return;
      const timedOutId = room.game.getCurrentTurnPlayerId();
      const timedOutPlayer = room.players.get(timedOutId);
      const result = room.game.handleTimeout();
      if (!result.ok) return;

      const gameState = room.game.getPublicState();
      if (result.combination && timedOutPlayer) {
        io.to(room.code).emit('game:cardsPlayed', {
          playerId: timedOutId,
          nickname: timedOutPlayer.nickname,
          combination: result.combination,
          stateVersion: gameState.stateVersion,
        });
        broadcastSystemChat(
          room.code,
          timedOutPlayer.nickname + ' kehabisan waktu. Kartu paling kiri otomatis dimainkan.',
        );
      }
      if (result.actionType === 'pass' && timedOutPlayer) {
        io.to(room.code).emit('game:playerPassed', {
          playerId: timedOutPlayer.id,
          nickname: timedOutPlayer.nickname,
          stateVersion: gameState.stateVersion,
        });
        broadcastSystemChat(
          room.code,
          `${timedOutPlayer.nickname} kehabisan waktu. Giliran dilewati.`,
        );
      } else if (result.actionType === 'trickReset') {
        io.to(room.code).emit('game:trickEnded', {
          winnerId: result.trickWinnerId ?? '',
          winnerNickname: result.trickWinnerNickname ?? '',
          trickNumber: gameState.trickNumber,
          stateVersion: gameState.stateVersion,
        });
        broadcastSystemChat(
          room.code,
          `Trick cleared. ${result.trickWinnerNickname} leads Trick ${gameState.trickNumber}.`,
        );
      } else if (result.actionType === 'finished' && result.finished) {
        room.status = 'finished';
        room.stateVersion++;
        roomManager.clearTurnTimer(room);
        streaks.record(room.players, result.finished);
        io.to(room.code).emit('game:finished', result.finished);
        broadcastSystemChat(room.code, `${result.finished.winnerNickname} won the game!`);
      }

      sendPrivateHands(io, room);
      io.to(room.code).emit('game:state', gameState);
      publishRoom(roomManager.toPublicState(room));
      if (room.game.getStatus() === 'playing') {
        io.to(room.code).emit('game:turnChanged', {
          currentTurnPlayerId: gameState.currentTurnPlayerId,
          turnDeadline: gameState.turnDeadline,
          isNewTrick: gameState.isNewTrick,
          stateVersion: gameState.stateVersion,
        });
        scheduleNextTurnTimer(room);
      }
    });
  }

  const streaks = new Streaks();
  const visitors = new Map<string, number>();
  io.on('connection', (socket: TypedSocket) => {
    const id = socket.handshake.auth?.visitorId;
    const key = typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id) ? id : socket.id;
    const visitorKey = createHash('sha256').update(key).digest('hex');
    socket.on('streaks:list', (ack) => {
      if (typeof ack === 'function') ack(streaks.list(visitorKey));
    });
    streaks.connected(visitorKey);
    visitors.set(key, (visitors.get(key) ?? 0) + 1);
    socket.once('disconnect', () => {
      const remaining = (visitors.get(key) ?? 1) - 1;
      if (remaining) visitors.set(key, remaining);
      else {
        visitors.delete(key);
        streaks.disconnected(visitorKey);
      }
    });
    socket.on('presence:count', (ack) => {
      if (typeof ack === 'function') ack(visitors.size);
    });

    const clientIp = socket.handshake.address || socket.id;

    socket.on('latency:ping', (sentAt, ack) => {
      if (typeof ack === 'function') ack(sentAt);
    });

    let lastLobbyList = 0;
    socket.on('room:listLobbies', (ack) => {
      if (typeof ack !== 'function') return;
      if (Date.now() - lastLobbyList < 1000) return ack([]);
      lastLobbyList = Date.now();
      ack(roomManager.publicLobbies());
    });

    let lastList = 0;
    socket.on('room:listLive', (ack) => {
      if (typeof ack !== 'function' || Date.now() - lastList < 1000) return;
      lastList = Date.now();
      ack(
        roomManager.liveRooms().map((r) => ({
          gameId: r.game!.gameId,
          round: r.game!.roundNumber,
          names: [...r.players.values()].map((p) => p.nickname),
        })),
      );
    });
    let watching: string | undefined;
    socket.on('room:watch', (code, ack) => {
      if (typeof ack !== 'function') return;
      if (!joinLimiter.allow(clientIp)) return ack(errAck('RATE_LIMIT', 'Try again in a minute.'));
      const parsed = roomCodeSchema.safeParse(code);
      const live = typeof code === 'object' && code !== null && typeof code.gameId === 'string';
      const room = parsed.success
        ? roomManager.getRoom(parsed.data)
        : live
          ? roomManager.liveRooms().find((r) => r.game?.gameId === code.gameId)
          : undefined;
      if (!room) return ack(errAck('NOT_FOUND', 'Room not found.'));
      if (watching) socket.leave(watching);
      watching = (live ? 'live:' : 'watch:') + room.code;
      socket.join(watching);
      socket.emit(
        'chat:history',
        chatManager
          .getHistory(room.code)
          .filter((msg) => msg.type === 'user')
          .map((msg) => ({ ...msg, roomCode: '' })),
      );
      const state = roomManager.toPublicState(room);
      ack({ ok: true, data: live ? { ...state, code: '' } : state });
    });

    socket.on('room:create', (rawPayload, ack) => {
      if (!createLimiter.allow(clientIp)) {
        const err = errAck('RATE_LIMITED', 'Too many rooms created. Please wait a moment.');
        socket.emit('server:error', err.error);
        ack?.(err);
        return;
      }

      const parsed = roomCreateSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? 'Invalid room request.';
        const err = errAck('VALIDATION_ERROR', msg);
        socket.emit('server:error', err.error);
        ack?.(err);
        return;
      }

      const { room, player } = roomManager.createRoom(parsed.data.nickname, socket.id);
      player.visitorKey = visitorKey;
      socket.join(room.code);
      chatManager.addSystemMessage(room.code, `${player.nickname} opened the table.`);

      const response = {
        room: roomManager.toPublicState(room),
        session: {
          sessionToken: player.sessionToken,
          playerId: player.id,
          roomCode: room.code,
          nickname: player.nickname,
        },
        chatHistory: chatManager.getHistory(room.code),
      };

      socket.emit('room:created', response);
      ack?.({ ok: true, data: response });
    });

    socket.on('room:join', (rawPayload, ack) => {
      if (!joinLimiter.allow(clientIp)) {
        const err = errAck('RATE_LIMITED', 'Too many join attempts. Please wait a moment.');
        socket.emit('server:error', err.error);
        ack?.(err);
        return;
      }

      const parsed = roomJoinSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? 'Invalid join request.';
        const err = errAck('VALIDATION_ERROR', msg);
        socket.emit('server:error', err.error);
        ack?.(err);
        return;
      }

      const result = roomManager.joinRoom(parsed.data.roomCode, parsed.data.nickname, socket.id);
      if (!result.ok) {
        const err = errAck(result.code, result.message);
        socket.emit('server:error', err.error);
        ack?.(err);
        return;
      }

      const { room, player } = result;
      player.visitorKey = visitorKey;
      socket.join(room.code);
      broadcastSystemChat(room.code, `${player.nickname} joined the room.`);

      const publicRoom = roomManager.toPublicState(room);
      const response = {
        room: publicRoom,
        session: {
          sessionToken: player.sessionToken,
          playerId: player.id,
          roomCode: room.code,
          nickname: player.nickname,
        },
        chatHistory: chatManager.getHistory(room.code),
      };

      socket.emit('room:joined', response);
      publishRoom(publicRoom);
      io.to(room.code).emit('player:connected', {
        playerId: player.id,
        nickname: player.nickname,
      });
      ack?.({ ok: true, data: response });
    });

    socket.on('session:resume', (rawPayload, ack) => {
      const parsed = sessionResumeSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.(errAck('INVALID_SESSION', 'Invalid session credentials.'));
        return;
      }
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) {
        ack?.(errAck('SESSION_NOT_FOUND', 'Room expired or session no longer valid.'));
        return;
      }

      const { room, player } = auth;
      const oldSocketId = roomManager.bindSocket(room, player, socket.id);
      if (oldSocketId) {
        const oldSocket = io.sockets.sockets.get(oldSocketId);
        if (oldSocket) {
          oldSocket.leave(room.code);
          oldSocket.disconnect(true);
        }
      }
      socket.join(room.code);

      const privateHand = room.game ? room.game.getPrivateHand(player.id) : null;
      const restored = {
        room: roomManager.toPublicState(room),
        session: {
          sessionToken: player.sessionToken,
          playerId: player.id,
          roomCode: room.code,
          nickname: player.nickname,
        },
        privateHand,
        chatHistory: chatManager.getHistory(room.code),
      };

      socket.emit('session:restored', restored);
      if (privateHand) {
        socket.emit('game:privateHand', privateHand);
      }
      publishRoom(restored.room);
      io.to(room.code).emit('player:connected', {
        playerId: player.id,
        nickname: player.nickname,
      });
      ack?.({ ok: true, data: restored });
    });

    socket.on('game:sync', (rawPayload, ack) => {
      const parsed = gameSyncSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.(errAck('VALIDATION_ERROR', 'Invalid sync request.'));
        return;
      }
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) {
        ack?.(errAck('SESSION_NOT_FOUND', 'Session not found.'));
        return;
      }
      const { room, player } = auth;
      const privateHand = room.game ? room.game.getPrivateHand(player.id) : null;
      const payload = {
        room: roomManager.toPublicState(room),
        session: {
          sessionToken: player.sessionToken,
          playerId: player.id,
          roomCode: room.code,
          nickname: player.nickname,
        },
        privateHand,
        chatHistory: chatManager.getHistory(room.code),
      };
      if (privateHand) {
        socket.emit('game:privateHand', privateHand);
      }
      ack?.({ ok: true, data: payload });
    });

    socket.on('room:ready', (rawPayload, ack) => {
      const parsed = roomReadySchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.(errAck('VALIDATION_ERROR', 'Invalid ready payload.'));
        return;
      }
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) {
        ack?.(errAck('UNAUTHORIZED', 'Invalid session.'));
        return;
      }
      const { room, player } = auth;
      if (room.status !== 'lobby') {
        ack?.(errAck('INVALID_STATE', 'Cannot change ready status during a game.'));
        return;
      }
      player.isReady = parsed.data.ready;
      room.stateVersion++;
      room.lastActivityAt = Date.now();
      publishRoom(roomManager.toPublicState(room));
      ack?.({ ok: true, data: { ready: player.isReady } });
    });

    socket.on('room:start', (rawPayload, ack) => {
      const parsed = roomStartSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.(errAck('VALIDATION_ERROR', 'Invalid start payload.'));
        return;
      }
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) {
        ack?.(errAck('UNAUTHORIZED', 'Invalid session.'));
        return;
      }
      const { room, player } = auth;
      const started = roomManager.startGame(room, player.id);
      if (!started.ok) {
        const err = errAck(started.code, started.message);
        socket.emit('server:error', err.error);
        ack?.(err);
        return;
      }

      const gameState = started.game.getPublicState();
      broadcastSystemChat(
        room.code,
        `Buang semua kartu 3 tanpa menunggu giliran. ${gameState.players.find((p) => p.id === gameState.openingPlayerId)?.nickname} memegang 3♠ dan akan mulai.`,
      );
      sendPrivateHands(io, room);
      io.to(room.code).emit('game:started', gameState);
      io.to(room.code).emit('game:state', gameState);
      publishRoom(roomManager.toPublicState(room));
      scheduleNextTurnTimer(room);
      ack?.({ ok: true, data: { started: true } });
    });

    socket.on('game:handOrder', (gameId, descending) => {
      const member = roomManager.getBySocket(socket.id);
      if (!member || typeof descending !== 'boolean' || member.room.game?.gameId !== gameId) return;
      member.room.game?.setHandOrder(member.player.id, descending);
    });

    socket.on('game:discardThrees', (gameId, ack) => {
      if (typeof ack !== 'function') return;
      const member = roomManager.getBySocket(socket.id);
      if (
        !member ||
        !member.room.game ||
        member.room.game.gameId !== gameId ||
        !actionLimiter.allow(socket.id)
      )
        return ack(errAck('INVALID_GAME', 'Permainan tidak tersedia.'));
      const { room, player } = member;
      const game = member.room.game;
      const result = game.discardThrees(player.id);
      if (!result.ok)
        return ack(errAck('INVALID_DISCARD', result.message ?? 'Tidak bisa membuang kartu.'));
      room.lastActivityAt = Date.now();
      const state = game.getPublicState();
      socket.emit('game:privateHand', game.getPrivateHand(player.id)!);
      io.to(room.code).emit('game:state', state);
      publishRoom(roomManager.toPublicState(room));
      if (!state.discardingThrees) scheduleNextTurnTimer(room);
      ack({ ok: true, data: { discarded: true } });
    });

    socket.on('game:play', (rawPayload, ack) => {
      if (!actionLimiter.allow(socket.id)) {
        ack?.(errAck('RATE_LIMITED', 'Too many actions. Slow down.'));
        return;
      }
      const parsed = gamePlaySchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.(errAck('VALIDATION_ERROR', 'Invalid play request.'));
        return;
      }
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) {
        ack?.(errAck('UNAUTHORIZED', 'Invalid session.'));
        return;
      }
      const { room, player } = auth;
      if (!room.game) {
        ack?.(errAck('NO_ACTIVE_GAME', 'No active game in this room.'));
        return;
      }

      const result = room.game.playCards({
        playerId: player.id,
        cardIds: parsed.data.cardIds,
        expectedStateVersion: parsed.data.expectedStateVersion,
        actionId: parsed.data.actionId,
      });

      if (!result.ok) {
        socket.emit('game:invalidMove', {
          code: result.code ?? 'INVALID_MOVE',
          message: result.message ?? 'Invalid move.',
          actionId: parsed.data.actionId,
        });
        ack?.(errAck(result.code ?? 'INVALID_MOVE', result.message ?? 'Invalid move.'));
        return;
      }

      room.lastActivityAt = Date.now();
      const gameState = room.game.getPublicState();

      if (result.combination) {
        io.to(room.code).emit('game:cardsPlayed', {
          playerId: player.id,
          nickname: player.nickname,
          combination: result.combination,
          stateVersion: gameState.stateVersion,
        });
      }

      if (result.actionType === 'finished' && result.finished) {
        room.status = 'finished';
        room.stateVersion++;
        roomManager.clearTurnTimer(room);
        streaks.record(room.players, result.finished);
        io.to(room.code).emit('game:finished', result.finished);
        broadcastSystemChat(
          room.code,
          result.finished.reason === 'boom'
            ? result.finished.winnerNickname + ' menang langsung dengan Boom melawan Poker!'
            : `${result.finished.winnerNickname} finished first. ${result.finished.standings.at(-1)?.nickname} lost.`,
        );
      } else {
        io.to(room.code).emit('game:turnChanged', {
          currentTurnPlayerId: gameState.currentTurnPlayerId,
          turnDeadline: gameState.turnDeadline,
          isNewTrick: gameState.isNewTrick,
          stateVersion: gameState.stateVersion,
        });
        scheduleNextTurnTimer(room);
      }

      sendPrivateHands(io, room);
      io.to(room.code).emit('game:state', gameState);
      publishRoom(roomManager.toPublicState(room));
      ack?.({ ok: true, data: { stateVersion: gameState.stateVersion } });
    });

    socket.on('game:pass', (rawPayload, ack) => {
      if (!actionLimiter.allow(socket.id)) {
        ack?.(errAck('RATE_LIMITED', 'Too many actions. Slow down.'));
        return;
      }
      const parsed = gamePassSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.(errAck('VALIDATION_ERROR', 'Invalid pass request.'));
        return;
      }
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) {
        ack?.(errAck('UNAUTHORIZED', 'Invalid session.'));
        return;
      }
      const { room, player } = auth;
      if (!room.game) {
        ack?.(errAck('NO_ACTIVE_GAME', 'No active game in this room.'));
        return;
      }

      const result = room.game.passTurn({
        playerId: player.id,
        expectedStateVersion: parsed.data.expectedStateVersion,
        actionId: parsed.data.actionId,
      });

      if (!result.ok) {
        socket.emit('game:invalidMove', {
          code: result.code ?? 'INVALID_PASS',
          message: result.message ?? 'Cannot pass.',
          actionId: parsed.data.actionId,
        });
        ack?.(errAck(result.code ?? 'INVALID_PASS', result.message ?? 'Cannot pass.'));
        return;
      }

      room.lastActivityAt = Date.now();
      const gameState = room.game.getPublicState();

      if (result.actionType === 'trickReset') {
        io.to(room.code).emit('game:playerPassed', {
          playerId: player.id,
          nickname: player.nickname,
          stateVersion: gameState.stateVersion,
        });
        io.to(room.code).emit('game:trickEnded', {
          winnerId: result.trickWinnerId ?? '',
          winnerNickname: result.trickWinnerNickname ?? '',
          trickNumber: gameState.trickNumber,
          stateVersion: gameState.stateVersion,
        });
        broadcastSystemChat(
          room.code,
          `Table cleared. ${result.trickWinnerNickname} leads Trick ${gameState.trickNumber}.`,
        );
      } else {
        io.to(room.code).emit('game:playerPassed', {
          playerId: player.id,
          nickname: player.nickname,
          stateVersion: gameState.stateVersion,
        });
      }

      io.to(room.code).emit('game:turnChanged', {
        currentTurnPlayerId: gameState.currentTurnPlayerId,
        turnDeadline: gameState.turnDeadline,
        isNewTrick: gameState.isNewTrick,
        stateVersion: gameState.stateVersion,
      });
      io.to(room.code).emit('game:state', gameState);
      publishRoom(roomManager.toPublicState(room));
      scheduleNextTurnTimer(room);
      ack?.({ ok: true, data: { stateVersion: gameState.stateVersion } });
    });

    socket.on('game:rematch', (rawPayload, ack) => {
      const parsed = gameRematchSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.(errAck('VALIDATION_ERROR', 'Invalid rematch request.'));
        return;
      }
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) {
        ack?.(errAck('UNAUTHORIZED', 'Invalid session.'));
        return;
      }
      const { room } = auth;
      if (room.status === 'playing')
        return ack?.(errAck('NOT_FINISHED', 'Wait until the round ends.'));
      roomManager.resetToLobby(room);
      broadcastSystemChat(room.code, 'Returned to the lobby for a rematch.');
      publishRoom(roomManager.toPublicState(room));
      ack?.({ ok: true, data: { reset: true } });
    });

    socket.on('room:leave', (rawPayload, ack) => {
      const parsed = roomLeaveSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.(errAck('VALIDATION_ERROR', 'Invalid leave request.'));
        return;
      }
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) {
        ack?.({ ok: true, data: { left: true } });
        return;
      }
      const { room, player } = auth;
      const wasPlaying =
        room.status === 'playing' && Boolean(room.game?.getPrivateHand(player.id)?.cards.length);
      socket.leave(room.code);
      const removal = roomManager.removePlayer(room.code, player.id);

      if (removal.roomDeleted) {
        closeAudience(room.code);
        chatManager.deleteRoom(room.code);
        io.to(room.code).emit('room:closed', { roomCode: room.code, reason: 'Room is empty.' });
      } else if (removal.room) {
        broadcastSystemChat(removal.room.code, `${player.nickname} left the room.`);
        if (removal.newHost) {
          broadcastSystemChat(removal.room.code, `${removal.newHost.nickname} is now the host.`);
        }
        if (wasPlaying && removal.room.game) {
          const summary = removal.room.game.abortForDisconnect(player.id);
          io.to(removal.room.code).emit('game:finished', summary);
          broadcastSystemChat(
            removal.room.code,
            `${player.nickname} left mid-game. Returning everyone to the lobby.`,
          );
          roomManager.resetToLobby(removal.room);
        }
        publishRoom(roomManager.toPublicState(removal.room));
      }

      ack?.({ ok: true, data: { left: true } });
    });

    socket.on('chat:spectator', (text, ack) => {
      if (typeof ack !== 'function') return;
      if (!watching || !socket.rooms.has(watching))
        return ack(errAck('UNAUTHORIZED', 'Masuk sebagai penonton dulu.'));
      const room = roomManager.getRoom(watching.split(':')[1]);
      if (!room) return ack(errAck('NOT_FOUND', 'Room sudah ditutup.'));
      if (!chatLimiter.allow(visitorKey))
        return ack(errAck('RATE_LIMITED', 'Tunggu sebentar sebelum mengirim lagi.'));
      const parsed = chatSendSchema.shape.text.safeParse(text);
      if (!parsed.success) return ack(errAck('VALIDATION_ERROR', 'Pesan tidak valid.'));
      const tag = socket.id.slice(-4);
      const message = chatManager.addUserMessage({
        roomCode: room.code,
        senderId: 'watch:' + tag,
        senderName: 'Penonton ' + tag,
        senderInitials: 'PT',
        senderColor: '#755225',
        text: parsed.data,
      });
      publishChat(message);
      ack({ ok: true, data: { ...message, roomCode: '' } });
    });

    socket.on('chat:send', (rawPayload, ack) => {
      if (!chatLimiter.allow(socket.id)) {
        ack?.(errAck('RATE_LIMITED', 'Sending messages too quickly.'));
        return;
      }
      const parsed = chatSendSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? 'Invalid message.';
        ack?.(errAck('VALIDATION_ERROR', msg));
        return;
      }
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) {
        ack?.(errAck('UNAUTHORIZED', 'Invalid session.'));
        return;
      }
      const { room, player } = auth;
      const message = chatManager.addUserMessage({
        roomCode: room.code,
        senderId: player.id,
        senderName: player.nickname,
        senderInitials: player.initials,
        senderColor: player.avatarColor,
        text: parsed.data.text,
      });
      publishChat(message);
      ack?.({ ok: true, data: message });
    });

    socket.on('chat:typing', (rawPayload) => {
      const parsed = chatTypingSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) return;
      socket.to(auth.room.code).emit('chat:typing', {
        playerId: auth.player.id,
        nickname: auth.player.nickname,
      });
    });

    socket.on('chat:stopTyping', (rawPayload) => {
      const parsed = chatTypingSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const auth = roomManager.authenticate(parsed.data.roomCode, parsed.data.sessionToken);
      if (!auth) return;
      socket.to(auth.room.code).emit('chat:stopTyping', {
        playerId: auth.player.id,
      });
    });

    socket.on('disconnect', () => {
      const info = roomManager.unbindSocket(socket.id);
      if (!info) return;
      const { room, player } = info;

      io.to(room.code).emit('player:disconnected', {
        playerId: player.id,
        nickname: player.nickname,
        graceSeconds: reconnectGraceSeconds,
      });
      publishRoom(roomManager.toPublicState(room));

      player.disconnectTimer = setTimeout(() => {
        player.disconnectTimer = null;
        if (player.isOnline) return;

        const wasPlaying =
          room.status === 'playing' && Boolean(room.game?.getPrivateHand(player.id)?.cards.length);
        const removal = roomManager.removePlayer(room.code, player.id);
        if (removal.roomDeleted) {
          closeAudience(room.code);
          chatManager.deleteRoom(room.code);
          return;
        }
        if (!removal.room) return;

        broadcastSystemChat(removal.room.code, `${player.nickname} disconnected permanently.`);
        if (removal.newHost) {
          broadcastSystemChat(removal.room.code, `${removal.newHost.nickname} is now the host.`);
        }
        if (wasPlaying && removal.room.game) {
          const summary = removal.room.game.abortForDisconnect(player.id);
          io.to(removal.room.code).emit('game:finished', summary);
          broadcastSystemChat(
            removal.room.code,
            `Match ended without a winner. Returning to lobby.`,
          );
          roomManager.resetToLobby(removal.room);
        }
        publishRoom(roomManager.toPublicState(removal.room));
      }, reconnectGraceSeconds * 1000);
      if (typeof player.disconnectTimer.unref === 'function') {
        player.disconnectTimer.unref();
      }
    });
  });

  return () => {
    clearInterval(cleanupInterval);
  };
}
