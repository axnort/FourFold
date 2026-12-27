import type { StreakEntry, StreakBoard, GameFinishedSummary } from '@card-room/shared';

export class Streaks {
  private scores = new Map<string, StreakEntry>();
  private leaders: StreakEntry[] = [];

  private online = new Set<string>();
  private offline = new Map<string, ReturnType<typeof setTimeout>>();

  connected(key: string) {
    this.online.add(key);
    clearTimeout(this.offline.get(key));
    this.offline.delete(key);
  }

  disconnected(key: string) {
    this.online.delete(key);
    if (this.offline.has(key)) return;
    const timer = setTimeout(() => {
      this.scores.delete(key);
      this.offline.delete(key);
      this.rank();
    }, 180_000);
    timer.unref?.();
    this.offline.set(key, timer);
  }

  private rank() {
    this.leaders = [...this.scores.values()]
      .sort((a, b) => b.current - a.current || a.name.localeCompare(b.name))
      .slice(0, 10);
  }

  list(key: string): StreakBoard {
    return { leaders: this.leaders, mine: this.scores.get(key) ?? null };
  }

  record(
    players: ReadonlyMap<string, { visitorKey?: string; nickname: string }>,
    result: Pick<GameFinishedSummary, 'winnerId' | 'reason'> & {
      standings: Pick<GameFinishedSummary['standings'][number], 'playerId' | 'cardCount'>[];
    },
  ) {
    if (!result.winnerId || result.reason === 'playerDisconnected' || !players.has(result.winnerId))
      return;
    const winners = new Set(
      result.standings.filter((p) => p.cardCount === 0).map((p) => p.playerId),
    );
    if (result.reason === 'boom') winners.add(result.winnerId);
    const keys = [...players.values()].map((p) => p.visitorKey);
    if (keys.length !== 4 || keys.includes(undefined) || new Set(keys).size !== 4) return;
    for (const [id, player] of players) {
      const key = player.visitorKey!;
      if (!winners.has(id)) {
        this.scores.delete(key);
      } else if (this.online.has(key) || this.offline.has(key)) {
        const current = (this.scores.get(key)?.current ?? 0) + 1;
        this.scores.set(key, { name: player.nickname, current });
      }
    }
    this.rank();
  }
}
