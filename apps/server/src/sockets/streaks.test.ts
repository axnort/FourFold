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

it('counts consecutive firsts, ignores cancelled games and clears losers', () => {
  const { board, players } = setup();
  for (let i = 0; i < 4; i++) board.record(players, { winnerId: 'a', reason: 'winner' });
  board.record(players, { winnerId: null, reason: 'playerDisconnected' });
  expect(board.list('a').leaders).toEqual([{ name: 'Pemain a', current: 4 }]);
  board.record(players, { winnerId: 'b', reason: 'boom' });
  expect(board.list('a').mine).toBeNull();
  expect(board.list('b').mine?.current).toBe(1);
});

it('cancels expiry on return and removes offline winners at three minutes', () => {
  vi.useFakeTimers();
  const { board, players } = setup();
  board.disconnected('a');
  board.record(players, { winnerId: 'a', reason: 'winner' });
  vi.advanceTimersByTime(179999);
  board.connected('a');
  vi.advanceTimersByTime(180000);
  expect(board.list('a').mine?.current).toBe(1);
  board.disconnected('a');
  vi.advanceTimersByTime(179999);
  expect(board.list('a').leaders).toHaveLength(1);
  vi.advanceTimersByTime(1);
  board.connected('a');
  expect(board.list('a')).toEqual({ leaders: [], mine: null });
});
