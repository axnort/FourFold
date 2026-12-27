import { afterEach, expect, it, vi } from 'vitest';
import { Streaks } from './streaks.js';

afterEach(() => {
  vi.useRealTimers();
});
function setup() {
  const board = new Streaks();
  const players = new Map(
    ['a', 'b', 'c', 'd'].map((id) => [id, { visitorKey: id, nickname: 'Pemain ' + id }]),
  );
  for (const id of players.keys()) board.connected(id);
  return { board, players };
}

function normal(order = 'abcd') {
  return {
    winnerId: order[0],
    reason: 'winner' as const,
    standings: [...order].map((playerId, i) => ({ playerId, cardCount: i === 3 ? 5 : 0 })),
  };
}

it('counts each finisher from 1x regardless of place and resets only the last player', () => {
  const { board, players } = setup();
  for (const [i, order] of ['abcd', 'bcad', 'cabd'].entries()) {
    board.record(players, normal(order));
    for (const id of 'abc') expect(board.list(id).mine?.current).toBe(i + 1);
    expect(board.list('d').mine).toBeNull();
  }
  board.record(players, { winnerId: null, reason: 'playerDisconnected', standings: [] });
  board.record(players, normal('dbca'));
  expect(board.list('a').mine).toBeNull();
  expect(board.list('b').mine?.current).toBe(4);
  expect(board.list('c').mine?.current).toBe(4);
  expect(board.list('d').mine?.current).toBe(1);
});

it('credits a Boom winner and players who already emptied their hand', () => {
  const { board, players } = setup();
  board.record(players, {
    winnerId: 'b',
    reason: 'boom',
    standings: [...'abcd'].map((playerId) => ({ playerId, cardCount: playerId === 'a' ? 0 : 2 })),
  });
  expect(board.list('a').leaders.map((p) => p.name)).toEqual(['Pemain a', 'Pemain b']);
});

it('cancels expiry on return and removes offline winners at three minutes', () => {
  vi.useFakeTimers();
  const { board, players } = setup();
  board.disconnected('a');
  board.record(players, normal());
  vi.advanceTimersByTime(179999);
  board.connected('a');
  vi.advanceTimersByTime(180000);
  expect(board.list('a').mine?.current).toBe(1);
  board.disconnected('a');
  vi.advanceTimersByTime(179999);
  expect(board.list('a').leaders).toHaveLength(3);
  vi.advanceTimersByTime(1);
  board.connected('a');
  expect(board.list('a').mine).toBeNull();
  expect(board.list('a').leaders).toHaveLength(2);
});
