import type { AddressInfo } from 'node:net';
import type {
  ClientToServerEvents,
  PrivateHandPayload,
  RoomCreatedPayload,
  ServerToClientEvents,
} from '@card-room/shared';
import { io as ioc, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCardRoomServer, type ServerInstance } from '../index.js';

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectClient(url: string, visitorId?: string): Promise<TestSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioc(url, { auth: { visitorId }, transports: ['websocket'], forceNew: true });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

describe('Socket.IO Multiplayer Integration', () => {
  let server: ServerInstance;
  let url: string;
  const sockets: TestSocket[] = [];

  beforeAll(async () => {
    server = createCardRoomServer({
      PORT: '0',
      NODE_ENV: 'test',
      CLIENT_ORIGIN: '*',
      RECONNECT_GRACE_SECONDS: '10',
    });
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const addr = server.httpServer.address() as AddressInfo;
    url = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    if (server) await server.close();
  });

  it('counts a browser once across tabs and spectator connections', async () => {
    const id = 'bb2b6bee-9ee9-4bb4-bffd-139624a264c6';
    const first = await connectClient(url, id);
    const extra = await connectClient(url, id);
    const other = await connectClient(url);
    sockets.push(first, extra, other);
    expect(await other.emitWithAck('presence:count')).toBe(2);
    extra.disconnect();
    expect(await other.emitWithAck('presence:count')).toBe(2);
    first.disconnect();
    await expect.poll(() => other.emitWithAck('presence:count')).toBe(1);
    other.disconnect();
  });

  it('supports room create, join, capacity limit, start permissions, private hand isolation, chat isolation, and reconnect', async () => {
    const c1 = await connectClient(url);
    const c2 = await connectClient(url);
    const c3 = await connectClient(url);
    const c4 = await connectClient(url);
    const c5 = await connectClient(url);
    const outsider = await connectClient(url);
    sockets.push(c1, c2, c3, c4, c5, outsider);

    // Create Room A
    const created = await new Promise<RoomCreatedPayload>((resolve, reject) => {
      c1.emit('room:create', { nickname: 'Alice' }, (res) => {
        if (res?.ok) resolve(res.data);
        else reject(new Error(res?.error.message));
      });
    });
    const code = created.room.code;

    // Create separate Room B for chat isolation test
    await new Promise<void>((resolve, reject) => {
      outsider.emit('room:create', { nickname: 'Outsider' }, (res) => {
        if (res?.ok) resolve();
        else reject(new Error(res?.error.message));
      });
    });

    // Join 3 more players into Room A
    const join = (sock: TestSocket, name: string) =>
      new Promise<{ sessionToken: string; playerId: string }>((resolve, reject) => {
        sock.emit('room:join', { roomCode: code, nickname: name }, (res) => {
          if (res?.ok) resolve(res.data.session);
          else reject(new Error(res?.error.message));
        });
      });

    const tryEarlyStart = async (sock: TestSocket, sessionToken: string) => {
      await sock.emitWithAck('room:ready', { roomCode: code, sessionToken, ready: true });
      const start = await c1.emitWithAck('room:start', {
        roomCode: code,
        sessionToken: created.session.sessionToken,
      });
      expect(start).toMatchObject({ ok: false, error: { code: 'NOT_ENOUGH_PLAYERS' } });
    };
    const lobbies = await c5.emitWithAck('room:listLobbies');
    expect(lobbies.find((l) => l.code === code)).toEqual({
      code,
      host: created.room.players[0].nickname,
      count: 1,
      capacity: 4,
    });
    const spectator = await c5.emitWithAck('room:watch', code);
    expect(spectator.ok && spectator.data.players.length).toBe(1);
    const s2 = await join(c2, 'Bob');
    await tryEarlyStart(c2, s2.sessionToken);
    const s3 = await join(c3, 'Cara');
    await tryEarlyStart(c3, s3.sessionToken);
    const s4 = await join(c4, 'Dan');

    // 5th player rejected (ROOM_FULL)
    const fifth = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      c5.emit('room:join', { roomCode: code, nickname: 'Eve' }, (res) => {
        resolve({ ok: Boolean(res?.ok), code: res?.ok ? undefined : res?.error.code });
      });
    });
    expect(fifth.ok).toBe(false);
    expect(fifth.code).toBe('ROOM_FULL');

    // Non-host cannot start
    const nonHostStart = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      c2.emit('room:start', { roomCode: code, sessionToken: s2.sessionToken }, (res) => {
        resolve({ ok: Boolean(res?.ok), code: res?.ok ? undefined : res?.error.code });
      });
    });
    expect(nonHostStart.ok).toBe(false);
    expect(nonHostStart.code).toBe('NOT_HOST');

    // Ready everyone
    for (const [sock, tok] of [
      [c2, s2.sessionToken],
      [c3, s3.sessionToken],
      [c4, s4.sessionToken],
    ] as const) {
      await new Promise<void>((resolve) => {
        sock.emit('room:ready', { roomCode: code, sessionToken: tok, ready: true }, () =>
          resolve(),
        );
      });
    }

    // Listen for private hands before starting
    const waitHand = (sock: TestSocket) =>
      new Promise<PrivateHandPayload>((resolve) => {
        sock.once('game:privateHand', resolve);
      });

    const h1P = waitHand(c1);
    const h2P = waitHand(c2);
    const h3P = waitHand(c3);
    const h4P = waitHand(c4);

    // Host starts game
    const startRes = await new Promise<{ ok: boolean }>((resolve) => {
      c1.emit('room:start', { roomCode: code, sessionToken: created.session.sessionToken }, (res) =>
        resolve({ ok: Boolean(res?.ok) }),
      );
    });
    expect(startRes.ok).toBe(true);

    const [h1, h2, h3, h4] = await Promise.all([h1P, h2P, h3P, h4P]);
    const allIds = [...h1.cards, ...h2.cards, ...h3.cards, ...h4.cards].map((c) => c.id);
    // 52 unique cards, including all threes
    expect(allIds.length).toBe(52);
    expect(new Set(allIds).size).toBe(52);
    expect(allIds.filter((id) => id.startsWith('3'))).toHaveLength(4);
    expect((await outsider.emitWithAck('room:listLobbies')).some((l) => l.code === code)).toBe(
      false,
    );
    const tables = await c5.emitWithAck('room:listLive');
    expect(tables).toHaveLength(1);
    expect(tables[0]).not.toHaveProperty('code');
    const watched = await c5.emitWithAck('room:watch', { gameId: tables[0].gameId });
    if (!watched.ok) throw Error(watched.error.message);
    expect(watched.data.code).toBe('');
    expect(watched.data.players).toHaveLength(4);
    expect(watched.data.game?.players.every((p) => p.cardCount === 13)).toBe(true);
    expect(JSON.stringify(watched.data)).not.toMatch(/sessionToken|privateHand|"hand":/);
    const leaked: string[] = [];
    c5.onAny((event) => leaked.push(event));
    const update = new Promise<string>((resolve) =>
      c5.once('room:updated', (r) => resolve(r.code)),
    );
    const hands = [h1, h2, h3, h4];
    const starter = hands.findIndex((h) => h.cards.some((c) => c.id === '3S'));
    expect(watched.data.game?.currentTurnPlayerId).toBe(watched.data.players[starter].id);
    expect(hands[starter].originalThreeSpadesHolder).toBe(true);
    const clients = [c1, c2, c3, c4];
    const game = watched.data.game!;
    expect(game.discardingThrees).toBe(true);
    const opened = new Promise<void>((resolve) =>
      c5.on('room:updated', (r) => {
        if (r.game && !r.game.discardingThrees) {
          expect(r.game.currentTurnPlayerId).toBe(game.openingPlayerId);
          expect(r.game.activeCombination).toBeNull();
          expect(r.game.removedRank3Count).toBe(4);
          resolve();
        }
      }),
    );
    const acks = await Promise.all(
      clients.map((s, i) =>
        hands[i].cards.some((c) => c.rank === '3')
          ? s.emitWithAck('game:discardThrees', game.gameId)
          : null,
      ),
    );
    expect(acks.every((a) => !a || a.ok)).toBe(true);
    await opened;
    expect(game.turnDurationSeconds).toBe(20);

    // Room-scoped chat isolation
    let outsiderGotMessage = false;
    outsider.on('chat:message', (msg) => {
      if (msg.text === 'secret-room-a-chat') outsiderGotMessage = true;
    });

    const chatReceived = new Promise<string>((resolve) => {
      c2.on('chat:message', (msg) => {
        if (msg.text === 'secret-room-a-chat') resolve(msg.text);
      });
    });

    const spectatorRead = new Promise<string>((resolve) =>
      c5.once('chat:message', (msg) => {
        expect(msg.roomCode).toBe('');
        resolve(msg.text);
      }),
    );
    c1.emit('chat:send', {
      roomCode: code,
      sessionToken: created.session.sessionToken,
      text: 'secret-room-a-chat',
    });

    expect(await chatReceived).toBe('secret-room-a-chat');
    await new Promise((r) => setTimeout(r, 80));
    expect(outsiderGotMessage).toBe(false);
    expect(await spectatorRead).toBe('secret-room-a-chat');
    expect((await outsider.emitWithAck('chat:spectator', 'no access')).ok).toBe(false);
    expect((await c5.emitWithAck('chat:spectator', '  ')).ok).toBe(false);
    const reply = new Promise<string>((resolve) =>
      c1.once('chat:message', (msg) => resolve(msg.text)),
    );
    const sent = await c5.emitWithAck('chat:spectator', 'Halo pemain');
    expect(sent).toMatchObject({
      ok: true,
      data: { roomCode: '', senderName: expect.stringMatching(/^Penonton /) },
    });
    expect(await reply).toBe('Halo pemain');

    // Reconnection & session recovery
    c2.disconnect();
    await new Promise((r) => setTimeout(r, 60));
    const c2New = await connectClient(url);
    sockets.push(c2New);

    const restored = await new Promise<{ ok: boolean; handCount: number }>((resolve) => {
      c2New.emit('session:resume', { roomCode: code, sessionToken: s2.sessionToken }, (res) => {
        resolve({
          ok: Boolean(res?.ok),
          handCount: res?.ok && res.data.privateHand ? res.data.privateHand.cards.length : 0,
        });
      });
    });
    expect(await update).toBe('');
    expect(leaked).not.toContain('game:privateHand');
    expect(restored.ok).toBe(true);
    expect(restored.handCount).toBe(h2.cards.filter((c) => c.rank !== '3').length);
  });
});
