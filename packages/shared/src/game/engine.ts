import { DEFAULT_GAME_RULES, type GameRulesConfig } from '../constants/index.js';
import type {
  Card,
  EvaluatedCombination,
  GameFinishedSummary,
  GamePublicState,
  LastPlayInfo,
  PrivateHandPayload,
} from '../types/index.js';
import { createStandardDeck, dealHands, shuffleDeck, type RandomIntFn } from './deck.js';
import { pokerSize } from './combinations.js';
import { TurnManager } from './turn-manager.js';
import { validatePassMove, validatePlayMove } from './validator.js';

export interface EnginePlayerInit {
  id: string;
  nickname: string;
  initials: string;
  avatarColor: string;
  seatIndex: number;
  isOnline?: boolean;
}

interface InternalPlayer extends EnginePlayerInit {
  hand: Card[];
  hasPassed: boolean;
  isOnline: boolean;
}

export interface EngineActionResult {
  ok: boolean;
  code?: string;
  message?: string;
  actionType?: 'play' | 'pass' | 'trickReset' | 'finished' | 'discard';
  combination?: EvaluatedCombination;
  trickWinnerId?: string;
  trickWinnerNickname?: string;
  finished?: GameFinishedSummary;
}

export interface GameEngineOptions {
  gameId: string;
  roundNumber?: number;
  players: EnginePlayerInit[];
  config?: Partial<GameRulesConfig>;
  injectedDeck?: Card[];
  randomInt?: RandomIntFn;
  nowFn?: () => number;
}

export class CardGameEngine {
  readonly gameId: string;
  readonly roundNumber: number;
  readonly config: GameRulesConfig;

  private finishOrder: InternalPlayer[] = [];
  private players: InternalPlayer[];
  private descendingHands = new Set<string>();

  setHandOrder(playerId: string, descending: boolean) {
    if (descending) this.descendingHands.add(playerId);
    else this.descendingHands.delete(playerId);
  }
  private currentTurnIndex: number;
  private openingPlayerId: string;
  private activeCombination: EvaluatedCombination | null = null;
  private lastSuccessfulPlayerId: string | null = null;
  private lastPlay: LastPlayInfo | null = null;
  private consecutivePasses = 0;
  private trickNumber = 1;
  private stateVersion = 1;
  private turnDeadline: number;
  private status: 'playing' | 'finished' = 'playing';
  private finished: GameFinishedSummary | null = null;
  private pendingThrees: number;
  private removedRank3Count: number;
  private unusedCardCount: number;
  private processedActionIds = new Set<string>();
  private lastActionNote: string | null = null;
  private nowFn: () => number;

  constructor(options: GameEngineOptions) {
    this.gameId = options.gameId;
    this.roundNumber = options.roundNumber ?? 1;
    this.config = { ...DEFAULT_GAME_RULES, ...options.config };
    this.nowFn = options.nowFn ?? (() => Date.now());

    const deck = options.injectedDeck
      ? [...options.injectedDeck]
      : shuffleDeck(createStandardDeck(), options.randomInt);

    const deal = dealHands(deck, options.players.length, this.config, options.randomInt);

    this.players = options.players.map((p, idx) => ({
      ...p,
      isOnline: p.isOnline ?? true,
      hand: deal.hands[idx],
      hasPassed: false,
    }));

    this.removedRank3Count = deal.removedRank3Count;
    this.pendingThrees = this.players.flatMap((p) => p.hand).filter((c) => c.rank === '3').length;
    this.unusedCardCount = deal.unusedCards.length;
    this.currentTurnIndex = deal.originalStarterIndex;
    this.openingPlayerId = this.players[this.currentTurnIndex].id;
    this.turnDeadline = TurnManager.computeTurnDeadline(
      this.nowFn(),
      this.config.turnDurationSeconds,
    );
    this.lastActionNote = `${this.players[this.currentTurnIndex].nickname} memegang 3♠ dan akan membuka permainan.`;
  }

  getStateVersion(): number {
    return this.stateVersion;
  }

  getTurnDeadline(): number {
    return this.turnDeadline;
  }

  getStatus(): 'playing' | 'finished' {
    return this.status;
  }

  getCurrentTurnPlayerId(): string {
    return this.players[this.currentTurnIndex].id;
  }

  getPrivateHand(playerId: string): PrivateHandPayload | null {
    const player = this.players.find((p) => p.id === playerId);
    if (!player) return null;
    return {
      gameId: this.gameId,
      stateVersion: this.stateVersion,
      cards: [...player.hand],
      originalThreeSpadesHolder: player.id === this.openingPlayerId,
    };
  }

  setPlayerOnline(playerId: string, isOnline: boolean): void {
    const player = this.players.find((p) => p.id === playerId);
    if (player && player.isOnline !== isOnline) {
      player.isOnline = isOnline;
      this.stateVersion++;
    }
  }

  getPublicState(): GamePublicState {
    const currentPlayerId = this.players[this.currentTurnIndex].id;
    return {
      gameId: this.gameId,
      status: this.status,
      serverNow: this.nowFn(),
      discardingThrees: this.pendingThrees > 0,
      roundNumber: this.roundNumber,
      trickNumber: this.trickNumber,
      stateVersion: this.stateVersion,
      players: this.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        initials: p.initials,
        avatarColor: p.avatarColor,
        seatIndex: p.seatIndex,
        finishPlace: this.finishOrder.indexOf(p) + 1 || null,
        cardCount: p.hand.length,
        isOnline: p.isOnline,
        hasPassed: p.hasPassed,
        isCurrentTurn:
          this.pendingThrees === 0 && this.status === 'playing' && p.id === currentPlayerId,
        isLastPlayed: p.id === this.lastSuccessfulPlayerId,
      })),
      currentTurnPlayerId: currentPlayerId,
      openingPlayerId: this.openingPlayerId,
      activeCombination: this.activeCombination,
      lastSuccessfulPlayerId: this.lastSuccessfulPlayerId,
      lastPlay: this.lastPlay,
      consecutivePasses: this.consecutivePasses,
      isNewTrick: this.activeCombination === null,
      turnDeadline: this.turnDeadline,
      turnDurationSeconds: this.config.turnDurationSeconds,
      removedRank3Count: this.removedRank3Count,
      unusedCardCount: this.unusedCardCount,
      finished: this.finished,
      lastActionNote: this.lastActionNote,
    };
  }

  discardThrees(playerId?: string): EngineActionResult {
    if (this.status !== 'playing' || !this.pendingThrees)
      return { ok: false, message: 'Fase buang 3 sudah selesai.' };
    let count = 0;
    for (const p of this.players) {
      if (playerId !== undefined && p.id !== playerId) continue;
      const before = p.hand.length;
      p.hand = p.hand.filter((c) => c.rank !== '3');
      count += before - p.hand.length;
    }
    if (!count) return { ok: false, message: 'Tidak ada kartu 3 untuk dibuang.' };
    this.pendingThrees -= count;
    this.removedRank3Count += count;
    this.stateVersion++;
    if (!this.pendingThrees) {
      this.turnDeadline = TurnManager.computeTurnDeadline(
        this.nowFn(),
        this.config.turnDurationSeconds,
      );
      this.lastActionNote =
        this.players[this.currentTurnIndex].nickname + ' memegang 3♠. Bebas membuka permainan.';
    }
    return { ok: true, actionType: 'discard' };
  }

  playCards(params: {
    playerId: string;
    cardIds: string[];
    expectedStateVersion?: number;
    actionId?: string;
  }): EngineActionResult {
    if (this.pendingThrees)
      return { ok: false, code: 'DISCARD_FIRST', message: 'Buang semua kartu 3 terlebih dahulu.' };
    if (params.actionId && this.processedActionIds.has(params.actionId)) {
      return { ok: false, code: 'DUPLICATE_ACTION', message: 'Duplicate action ignored.' };
    }
    if (
      params.expectedStateVersion !== undefined &&
      params.expectedStateVersion !== this.stateVersion
    ) {
      return {
        ok: false,
        code: 'STALE_STATE',
        message: 'Game state has changed. Please try again.',
      };
    }

    const playerIndex = this.players.findIndex((p) => p.id === params.playerId);
    if (playerIndex === -1) {
      return { ok: false, code: 'NOT_IN_GAME', message: 'Player is not part of this game.' };
    }

    const player = this.players[playerIndex];
    const validation = validatePlayMove({
      playerHand: player.hand,
      selectedCardIds: params.cardIds,
      activeCombination: this.activeCombination,
      isPlayerTurn: playerIndex === this.currentTurnIndex,
      gameFinished: this.status === 'finished',
      config: this.config,
    });

    if (!validation.valid || !validation.combination) {
      return {
        ok: false,
        code: validation.code ?? 'INVALID_MOVE',
        message: validation.message ?? 'Invalid move.',
      };
    }

    if (params.actionId) this.processedActionIds.add(params.actionId);

    const playedSet = new Set(params.cardIds);
    player.hand = player.hand.filter((c) => !playedSet.has(c.id));
    player.hasPassed = false;

    const now = this.nowFn();
    const instantWin =
      validation.combination.type === 'boom' && pokerSize(this.activeCombination) > 0;
    this.activeCombination = validation.combination;
    this.lastSuccessfulPlayerId = player.id;
    this.lastPlay = {
      playerId: player.id,
      nickname: player.nickname,
      combination: validation.combination,
      timestamp: now,
    };
    this.consecutivePasses = 0;
    this.lastActionNote = `${player.nickname} played ${validation.combination.label}`;
    this.stateVersion++;

    if (instantWin) {
      this.status = 'finished';
      this.finished = this.buildWinnerSummary(player, now, true);
      this.lastActionNote = player.nickname + ' menang langsung dengan Boom melawan Poker!';
      return {
        ok: true,
        actionType: 'finished',
        combination: validation.combination,
        finished: this.finished,
      };
    }

    if (!player.hand.length) {
      this.finishOrder.push(player);
      this.lastActionNote = player.nickname + ' finished #' + this.finishOrder.length + '.';
    }
    if (this.finishOrder.length === this.players.length - 1) {
      const summary = this.buildWinnerSummary(this.finishOrder[0], now);
      this.status = 'finished';
      this.finished = summary;
      this.lastActionNote = summary.standings.at(-1)!.nickname + ' finishes last.';
      return {
        ok: true,
        actionType: 'finished',
        combination: validation.combination,
        finished: summary,
      };
    }

    // Advance turn clockwise
    this.currentTurnIndex = this.nextActive(this.currentTurnIndex);
    this.turnDeadline = TurnManager.computeTurnDeadline(now, this.config.turnDurationSeconds);

    return {
      ok: true,
      actionType: 'play',
      combination: validation.combination,
    };
  }

  private nextActive(index: number): number {
    do {
      index = TurnManager.getNextPlayerIndex(index, this.players.length);
    } while (!this.players[index].hand.length);
    return index;
  }

  passTurn(params: {
    playerId: string;
    expectedStateVersion?: number;
    actionId?: string;
  }): EngineActionResult {
    if (this.pendingThrees)
      return { ok: false, code: 'DISCARD_FIRST', message: 'Buang semua kartu 3 terlebih dahulu.' };
    if (params.actionId && this.processedActionIds.has(params.actionId)) {
      return { ok: false, code: 'DUPLICATE_ACTION', message: 'Duplicate action ignored.' };
    }
    if (
      params.expectedStateVersion !== undefined &&
      params.expectedStateVersion !== this.stateVersion
    ) {
      return {
        ok: false,
        code: 'STALE_STATE',
        message: 'Game state has changed. Please try again.',
      };
    }

    const playerIndex = this.players.findIndex((p) => p.id === params.playerId);
    if (playerIndex === -1) {
      return { ok: false, code: 'NOT_IN_GAME', message: 'Player is not part of this game.' };
    }

    const validation = validatePassMove({
      isPlayerTurn: playerIndex === this.currentTurnIndex,
      isNewTrick: this.activeCombination === null,
      gameFinished: this.status === 'finished',
    });

    if (!validation.valid) {
      return {
        ok: false,
        code: validation.code ?? 'INVALID_PASS',
        message: validation.message ?? 'Cannot pass right now.',
      };
    }

    if (params.actionId) this.processedActionIds.add(params.actionId);

    const player = this.players[playerIndex];
    player.hasPassed = true;
    this.consecutivePasses++;
    const now = this.nowFn();
    this.stateVersion++;

    const responders = this.players.filter(
      (p) => p.hand.length && p.id !== this.lastSuccessfulPlayerId,
    );
    if (this.consecutivePasses >= responders.length) {
      const winnerIndex = this.players.findIndex((p) => p.id === this.lastSuccessfulPlayerId);
      const safeWinnerIndex = this.players[winnerIndex].hand.length
        ? winnerIndex
        : this.nextActive(winnerIndex);
      const trickWinner = this.players[safeWinnerIndex];

      // Clear table and reset trick
      this.activeCombination = null;
      this.consecutivePasses = 0;
      this.trickNumber++;
      for (const p of this.players) {
        p.hasPassed = false;
      }
      this.currentTurnIndex = safeWinnerIndex;
      this.turnDeadline = TurnManager.computeTurnDeadline(now, this.config.turnDurationSeconds);
      this.lastActionNote = `Everyone passed. ${trickWinner.nickname} leads Trick ${this.trickNumber}.`;

      return {
        ok: true,
        actionType: 'trickReset',
        trickWinnerId: trickWinner.id,
        trickWinnerNickname: trickWinner.nickname,
      };
    }

    this.lastActionNote = `${player.nickname} passed.`;
    this.currentTurnIndex = this.nextActive(this.currentTurnIndex);
    this.turnDeadline = TurnManager.computeTurnDeadline(now, this.config.turnDurationSeconds);

    return {
      ok: true,
      actionType: 'pass',
    };
  }

  handleTimeout(): EngineActionResult {
    if (this.status === 'finished') {
      return { ok: false, code: 'GAME_FINISHED', message: 'Game already finished.' };
    }
    if (this.pendingThrees) return this.discardThrees();
    const current = this.players[this.currentTurnIndex];
    if (this.activeCombination === null) {
      if (current.id === this.lastSuccessfulPlayerId) {
        const leftmost = this.descendingHands.has(current.id)
          ? current.hand.at(-1)!
          : current.hand[0];
        return this.playCards({ playerId: current.id, cardIds: [leftmost.id] });
      }
      this.currentTurnIndex = this.nextActive(this.currentTurnIndex);
      this.turnDeadline = TurnManager.computeTurnDeadline(
        this.nowFn(),
        this.config.turnDurationSeconds,
      );
      this.stateVersion++;
      this.lastActionNote = current.nickname + ' kehabisan waktu. Giliran dilewati.';
      return { ok: true, actionType: 'pass' };
    }
    return this.passTurn({
      playerId: current.id,
    });
  }

  abortForDisconnect(disconnectedPlayerId: string): GameFinishedSummary {
    const disconnected = this.players.find((p) => p.id === disconnectedPlayerId);
    const now = this.nowFn();
    const summary: GameFinishedSummary = {
      reason: 'playerDisconnected',
      winnerId: null,
      winnerNickname: null,
      winnerAvatarColor: null,
      winnerInitials: null,
      disconnectedNickname: disconnected?.nickname ?? 'A player',
      standings: this.players
        .map((p) => ({
          playerId: p.id,
          nickname: p.nickname,
          initials: p.initials,
          avatarColor: p.avatarColor,
          cardCount: p.hand.length,
          isWinner: false,
        }))
        .sort((a, b) => a.cardCount - b.cardCount),
      finishedAt: now,
    };
    this.status = 'finished';
    this.finished = summary;
    this.stateVersion++;
    this.lastActionNote = `${summary.disconnectedNickname} disconnected. Match ended without a winner.`;
    return summary;
  }

  private buildWinnerSummary(
    winner: InternalPlayer,
    finishedAt: number,
    boom = false,
  ): GameFinishedSummary {
    const ordered = boom
      ? [winner, ...this.players.filter((p) => p !== winner)]
      : [...this.finishOrder, ...this.players.filter((p) => p.hand.length)];
    return {
      reason: boom ? 'boom' : 'winner',
      winnerId: winner.id,
      winnerNickname: winner.nickname,
      winnerInitials: winner.initials,
      winnerAvatarColor: winner.avatarColor,
      standings: ordered.map((p) => ({
        playerId: p.id,
        nickname: p.nickname,
        initials: p.initials,
        avatarColor: p.avatarColor,
        cardCount: p.hand.length,
        isWinner: p.id === winner.id,
      })),
      finishedAt,
    };
  }
}
