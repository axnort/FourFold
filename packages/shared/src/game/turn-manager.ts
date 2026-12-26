export class TurnManager {
  static getNextPlayerIndex(currentIndex: number, playerCount: number): number {
    return (currentIndex + 1) % playerCount;
  }

  static shouldResetTrick(consecutivePasses: number, playerCount: number): boolean {
    return consecutivePasses >= playerCount - 1;
  }

  static computeTurnDeadline(now: number, durationSeconds: number): number {
    return now + durationSeconds * 1000;
  }
}
