import {
  COMBINATION_LABELS,
  MAX_PLAY_CARDS,
  DEFAULT_GAME_RULES,
  SUIT_SYMBOLS,
  type GameRulesConfig,
} from '../constants/index.js';
import type { Card, EvaluatedCombination } from '../types/index.js';
import { getRankValue, getSuitValue, hasDuplicateCards, highestSuit, sortCards } from './rules.js';

function groupByRank(cards: Card[]): Map<string, Card[]> {
  const map = new Map<string, Card[]>();
  for (const card of cards) {
    const existing = map.get(card.rank);
    if (existing) {
      existing.push(card);
    } else {
      map.set(card.rank, [card]);
    }
  }
  return map;
}

export function pokerSize(active?: EvaluatedCombination | null): number {
  if (!active || !['single', 'double', 'triple'].includes(active.type)) return 0;
  return active.cards.every((c) => c.rank === '2') ? active.length : 0;
}

// Only a response to double or triple Poker may exceed the usual limit.
export function evaluateResponse(
  cards: Card[],
  active?: EvaluatedCombination | null,
  config: GameRulesConfig = DEFAULT_GAME_RULES,
) {
  if (cards.length <= MAX_PLAY_CARDS) return evaluateCombination(cards, config);
  const size = pokerSize(active);
  if (cards.length !== size * 4 || hasDuplicateCards(cards)) return null;
  const groups = [...groupByRank(cards).values()];
  if (groups.length !== size || groups.some((group) => group.length !== 4)) return null;
  const first = evaluateCombination(groups[0], config);
  if (!first || first.type !== 'boom') return null;
  return {
    ...first,
    length: cards.length,
    cards: sortCards(cards, config),
    label: size + ' Boom · Menang langsung',
  };
}

export function evaluateCombination(
  inputCards: Card[],
  config: GameRulesConfig = DEFAULT_GAME_RULES,
): EvaluatedCombination | null {
  if (inputCards.length === 0 || inputCards.length > MAX_PLAY_CARDS) return null;
  if (hasDuplicateCards(inputCards)) return null;

  const cards = sortCards(inputCards, config);
  const n = cards.length;

  // Single
  if (n === 1) {
    const c = cards[0];
    return {
      type: 'single',
      cards,
      length: 1,
      primaryRank: getRankValue(c.rank, config),
      primarySuit: getSuitValue(c.suit, config),
      label: `${COMBINATION_LABELS.single} · ${c.rank}${SUIT_SYMBOLS[c.suit]}`,
    };
  }

  // Double
  if (n === 2) {
    if (cards[0].rank !== cards[1].rank) return null;
    return {
      type: 'double',
      cards,
      length: 2,
      primaryRank: getRankValue(cards[0].rank, config),
      primarySuit: highestSuit(cards, config),
      label: `${COMBINATION_LABELS.double} · ${cards[0].rank}s`,
    };
  }

  // Triple
  if (n === 3) {
    if (cards[0].rank !== cards[1].rank || cards[1].rank !== cards[2].rank) return null;
    return {
      type: 'triple',
      cards,
      length: 3,
      primaryRank: getRankValue(cards[0].rank, config),
      primarySuit: highestSuit(cards, config),
      label: `${COMBINATION_LABELS.triple} · ${cards[0].rank}s`,
    };
  }

  // Boom (Bomb) - 4 cards of the same rank
  if (n === config.boomSize) {
    const groups = groupByRank(cards);
    if (groups.size === 1) {
      return {
        type: 'boom',
        cards,
        length: n,
        primaryRank: getRankValue(cards[0].rank, config),
        primarySuit: highestSuit(cards, config),
        label: `${COMBINATION_LABELS.boom} · Four ${cards[0].rank}s`,
      };
    }
    return null;
  }

  // Five matching suits take precedence over a straight.
  if (n === 5) {
    const high = cards[4];
    if (cards.every((card) => card.suit === high.suit)) {
      return {
        type: 'flush',
        cards,
        length: n,
        primaryRank: getRankValue(high.rank, config),
        primarySuit: getSuitValue(high.suit, config),
        label: COMBINATION_LABELS.flush + ' · ' + high.rank + SUIT_SYMBOLS[high.suit],
      };
    }
    const groups = groupByRank(cards);
    if (groups.size === 2) {
      const entries = [...groups.values()];
      const triple = entries.find((g) => g.length === 3);
      const pair = entries.find((g) => g.length === 2);
      if (triple && pair) {
        return {
          type: 'fullHouse',
          cards,
          length: 5,
          primaryRank: getRankValue(triple[0].rank, config),
          secondaryRank: getRankValue(pair[0].rank, config),
          primarySuit: highestSuit(triple, config),
          secondarySuit: highestSuit(pair, config),
          label: `${COMBINATION_LABELS.fullHouse} · ${triple[0].rank}s over ${pair[0].rank}s`,
        };
      }
    }
  }

  // Straight (Urutan)
  if (n >= config.straightMinLength) {
    if (!config.straightAllowRank2 && cards.some((c) => c.rank === '2')) {
      return null;
    }

    const rankValues = cards.map((c) => getRankValue(c.rank, config));
    // Must be strictly consecutive distinct ranks (no wraparound)
    for (let i = 1; i < rankValues.length; i++) {
      if (rankValues[i] !== rankValues[i - 1] + 1) {
        return null;
      }
    }

    const highCard = cards[cards.length - 1];
    return {
      type: 'straight',
      cards,
      length: n,
      primaryRank: rankValues[rankValues.length - 1],
      primarySuit: getSuitValue(highCard.suit, config),
      label: `${COMBINATION_LABELS.straight} · ${cards[0].rank}–${highCard.rank}`,
    };
  }

  return null;
}
