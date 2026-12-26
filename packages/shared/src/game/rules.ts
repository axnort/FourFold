import {
  DEFAULT_GAME_RULES,
  RANK_VALUES,
  SUIT_VALUES,
  type GameRulesConfig,
  type Rank,
  type Suit,
} from '../constants/index.js';
import type { Card } from '../types/index.js';

export function resolveRulesConfig(overrides?: Partial<GameRulesConfig>): GameRulesConfig {
  return {
    ...DEFAULT_GAME_RULES,
    ...overrides,
  };
}

export function getRankValue(rank: Rank, config: GameRulesConfig = DEFAULT_GAME_RULES): number {
  if (config.rankOrder === DEFAULT_GAME_RULES.rankOrder) {
    return RANK_VALUES[rank];
  }
  return config.rankOrder.indexOf(rank);
}

export function getSuitValue(suit: Suit, config: GameRulesConfig = DEFAULT_GAME_RULES): number {
  if (config.suitOrder === DEFAULT_GAME_RULES.suitOrder) {
    return SUIT_VALUES[suit];
  }
  return config.suitOrder.indexOf(suit);
}

export function compareCards(a: Card, b: Card, config: GameRulesConfig = DEFAULT_GAME_RULES): number {
  const rankDiff = getRankValue(a.rank, config) - getRankValue(b.rank, config);
  if (rankDiff !== 0) return rankDiff;
  return getSuitValue(a.suit, config) - getSuitValue(b.suit, config);
}

export function sortCards(cards: Card[], config: GameRulesConfig = DEFAULT_GAME_RULES): Card[] {
  return [...cards].sort((a, b) => compareCards(a, b, config));
}

export function highestSuit(cards: Card[], config: GameRulesConfig = DEFAULT_GAME_RULES): number {
  return cards.reduce((max, c) => Math.max(max, getSuitValue(c.suit, config)), -1);
}

export function hasDuplicateCards(cards: Card[]): boolean {
  const seen = new Set<string>();
  for (const c of cards) {
    if (seen.has(c.id)) return true;
    seen.add(c.id);
  }
  return false;
}

export function createCard(rank: Rank, suit: Suit): Card {
  return { id: `${rank}${suit}`, rank, suit };
}
