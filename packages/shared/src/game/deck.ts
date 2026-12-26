import { DEFAULT_GAME_RULES, RANKS, SUITS, type GameRulesConfig } from '../constants/index.js';
import type { Card } from '../types/index.js';
import { createCard, sortCards } from './rules.js';

export type RandomIntFn = (minInclusive: number, maxExclusive: number) => number;

export function createStandardDeck(): Card[] {
  const deck: Card[] = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) {
      deck.push(createCard(rank, suit));
    }
  }
  return deck;
}

function defaultRandomInt(minInclusive: number, maxExclusive: number): number {
  const range = maxExclusive - minInclusive;
  if (range <= 0) return minInclusive;
  const g = globalThis as { crypto?: { getRandomValues?: (arr: Uint32Array) => Uint32Array } };
  if (g.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    const maxUint32 = 0x100000000;
    const limit = maxUint32 - (maxUint32 % range);
    let value: number;
    do {
      g.crypto.getRandomValues(arr);
      value = arr[0];
    } while (value >= limit);
    return minInclusive + (value % range);
  }
  return minInclusive + Math.floor(Math.random() * range);
}

/**
 * Fisher-Yates shuffle using an injected randomInt function.
 * On the server, always pass `node:crypto`'s `randomInt`.
 */
export function shuffleDeck(deck: Card[], randomInt: RandomIntFn = defaultRandomInt): Card[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

export interface DealResult {
  hands: Card[][];
  unusedCards: Card[];
  originalStarterIndex: number;
  removedRank3Count: number;
}

/**
 * Deals cards for 2, 3, or 4 players:
 * - 4 players: 13 each
 * - 3 players: 17 each (1 unused; ensures starting card 3S is dealt)
 * - 2 players: 26 each
 * All four threes are dealt, including the opening 3S.
 */
export function dealHands(
  shuffledDeck: Card[],
  playerCount: number,
  config: GameRulesConfig = DEFAULT_GAME_RULES,
  randomInt: RandomIntFn = defaultRandomInt,
): DealResult {
  if (playerCount < config.minPlayers || playerCount > config.maxPlayers) {
    throw new Error(`Player count must be between ${config.minPlayers} and ${config.maxPlayers}`);
  }
  if (shuffledDeck.length !== 52) {
    throw new Error(`Expected 52-card deck, received ${shuffledDeck.length}`);
  }

  const deck = [...shuffledDeck];
  const cardsPerPlayer = Math.floor(deck.length / playerCount);
  const dealtCount = cardsPerPlayer * playerCount;

  // With three players, leave a non-three unused and preserve the opening card.
  if (
    dealtCount < deck.length &&
    (deck[dealtCount].rank === '3' || deck[dealtCount].id === config.startingCardId)
  ) {
    const targets = deck
      .slice(0, dealtCount)
      .flatMap((c, i) => (c.rank !== '3' && c.id !== config.startingCardId ? [i] : []));
    const target = targets[randomInt(0, targets.length)];
    [deck[target], deck[dealtCount]] = [deck[dealtCount], deck[target]];
  }

  const rawHands: Card[][] = Array.from({ length: playerCount }, () => []);
  for (let i = 0; i < dealtCount; i++) {
    rawHands[i % playerCount].push(deck[i]);
  }
  const unusedCards = deck.slice(dealtCount);

  // Identify original holder of startingCardId BEFORE removing rank-3 cards
  let originalStarterIndex = 0;
  for (let i = 0; i < rawHands.length; i++) {
    if (rawHands[i].some((c) => c.id === config.startingCardId)) {
      originalStarterIndex = i;
      break;
    }
  }

  // Remove all rank-3 cards permanently if configured
  let removedRank3Count = 0;
  const finalHands = rawHands.map((hand) => {
    const kept = config.removeRank3AfterDeal
      ? hand.filter((c) => {
          if (c.rank === '3') {
            removedRank3Count++;
            return false;
          }
          return true;
        })
      : hand;
    return sortCards(kept, config);
  });

  return {
    hands: finalHands,
    unusedCards,
    originalStarterIndex,
    removedRank3Count,
  };
}
