import { DEFAULT_GAME_RULES, type GameRulesConfig } from '../constants/index.js';
import type { Card, EvaluatedCombination } from '../types/index.js';
import { evaluateCombination, pokerSize } from './combinations.js';
import { canBeatCombination } from './comparator.js';
import { getRankValue, sortCards } from './rules.js';

function groupByRank(cards: Card[]): Card[][] {
  const map = new Map<string, Card[]>();
  for (const c of cards) {
    const existing = map.get(c.rank);
    if (existing) existing.push(c);
    else map.set(c.rank, [c]);
  }
  return [...map.values()].map((g) => sortCards(g));
}

function getCombinationsOfSize(cards: Card[], size: number): Card[][] {
  const result: Card[][] = [];
  function backtrack(start: number, curr: Card[]) {
    if (curr.length === size) {
      result.push([...curr]);
      return;
    }
    for (let i = start; i <= cards.length - (size - curr.length); i++) {
      curr.push(cards[i]);
      backtrack(i + 1, curr);
      curr.pop();
    }
  }
  backtrack(0, []);
  return result;
}

function findStraights(hand: Card[], length: number, config: GameRulesConfig): Card[][] {
  const eligible = config.straightAllowRank2 ? hand : hand.filter((c) => c.rank !== '2');
  const byRankVal = new Map<number, Card[]>();
  for (const c of eligible) {
    const rv = getRankValue(c.rank, config);
    const list = byRankVal.get(rv);
    if (list) list.push(c);
    else byRankVal.set(rv, [c]);
  }

  const uniqueVals = [...byRankVal.keys()].sort((a, b) => a - b);
  const results: Card[][] = [];

  for (let i = 0; i <= uniqueVals.length - length; i++) {
    let consecutive = true;
    for (let j = 1; j < length; j++) {
      if (uniqueVals[i + j] !== uniqueVals[i] + j) {
        consecutive = false;
        break;
      }
    }
    if (!consecutive) continue;

    // Pick lowest suit for intermediate ranks and iterate suits for highest rank
    const comboBase: Card[] = [];
    for (let j = 0; j < length - 1; j++) {
      const candidates = sortCards(byRankVal.get(uniqueVals[i + j])!, config);
      comboBase.push(candidates[0]);
    }
    const topCandidates = sortCards(byRankVal.get(uniqueVals[i + length - 1])!, config);
    for (const top of topCandidates) {
      const base = [...comboBase];
      // Keep a mixed-suit straight available when the lowest choices form a flush.
      if (base.every((c) => c.suit === top.suit)) {
        for (let j = 0; j < base.length; j++) {
          const alt = byRankVal.get(uniqueVals[i + j])!.find((c) => c.suit !== top.suit);
          if (alt) {
            base[j] = alt;
            break;
          }
        }
      }
      results.push([...base, top]);
    }
  }

  return results;
}

function findBooms(hand: Card[], config: GameRulesConfig): EvaluatedCombination[] {
  const groups = groupByRank(hand);
  const booms: EvaluatedCombination[] = [];
  for (const g of groups) {
    if (g.length === config.boomSize) {
      const ev = evaluateCombination(g, config);
      if (ev) booms.push(ev);
    }
  }
  return booms.sort((a, b) => a.primaryRank - b.primaryRank);
}

/**
 * Computes the weakest legal hint move using ONLY the local player's hand
 * and the public active combination.
 */
export function findHintMove(
  hand: Card[],
  activeCombination: EvaluatedCombination | null,
  config: GameRulesConfig = DEFAULT_GAME_RULES,
): Card[] | null {
  const sorted = sortCards(hand, config);
  if (sorted.length === 0) return null;

  // When leading, suggest the lowest single card
  if (!activeCombination) {
    return [sorted[0]];
  }

  const size = pokerSize(activeCombination);
  if (size) {
    const booms = findBooms(sorted, config);
    if (booms.length >= size) return booms.slice(0, size).flatMap((b) => b.cards);
  }

  const groups = groupByRank(sorted);

  if (activeCombination.type === 'single') {
    for (const c of sorted) {
      const ev = evaluateCombination([c], config);
      if (ev && canBeatCombination(ev, activeCombination, config).canBeat) {
        return ev.cards;
      }
    }
    return null;
  }

  if (activeCombination.type === 'double') {
    for (const g of groups) {
      if (g.length < 2) continue;
      for (const pair of getCombinationsOfSize(g, 2)) {
        const ev = evaluateCombination(pair, config);
        if (ev && canBeatCombination(ev, activeCombination, config).canBeat) {
          return ev.cards;
        }
      }
    }
    return null;
  }

  if (activeCombination.type === 'triple') {
    for (const g of groups) {
      if (g.length < 3) continue;
      for (const triple of getCombinationsOfSize(g, 3)) {
        const ev = evaluateCombination(triple, config);
        if (ev && canBeatCombination(ev, activeCombination, config).canBeat) {
          return ev.cards;
        }
      }
    }
    return null;
  }

  if (activeCombination.type === 'fullHouse') {
    const triples = groups.filter((g) => g.length >= 3);
    const pairs = groups.filter((g) => g.length >= 2);
    for (const tGroup of triples) {
      for (const t of getCombinationsOfSize(tGroup, 3)) {
        for (const pGroup of pairs) {
          if (pGroup[0].rank === tGroup[0].rank) continue;
          for (const p of getCombinationsOfSize(pGroup, 2)) {
            const ev = evaluateCombination([...t, ...p], config);
            if (ev && canBeatCombination(ev, activeCombination, config).canBeat) {
              return ev.cards;
            }
          }
        }
      }
    }
    return null;
  }

  if (activeCombination.type === 'flush') {
    let best: EvaluatedCombination | null = null;
    for (const suit of config.suitOrder) {
      const suited = sorted.filter((c) => c.suit === suit);
      for (const cards of getCombinationsOfSize(suited, 5)) {
        const ev = evaluateCombination(cards, config);
        if (
          ev &&
          canBeatCombination(ev, activeCombination, config).canBeat &&
          (!best || canBeatCombination(best, ev, config).canBeat)
        )
          best = ev;
      }
    }
    return best?.cards ?? null;
  }

  if (activeCombination.type === 'straight') {
    const straights = findStraights(sorted, activeCombination.length, config);
    for (const s of straights) {
      const ev = evaluateCombination(s, config);
      if (ev && canBeatCombination(ev, activeCombination, config).canBeat) {
        return ev.cards;
      }
    }
    return null;
  }

  if (activeCombination.type === 'boom') {
    const booms = findBooms(sorted, config);
    for (const b of booms) {
      if (canBeatCombination(b, activeCombination, config).canBeat) {
        return b.cards;
      }
    }
    return null;
  }

  return null;
}
