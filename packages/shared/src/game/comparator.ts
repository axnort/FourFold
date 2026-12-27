import { DEFAULT_GAME_RULES, type GameRulesConfig } from '../constants/index.js';
import type { EvaluatedCombination } from '../types/index.js';

import { pokerSize } from './combinations.js';
import { getRankValue } from './rules.js';

export interface BeatCheckResult {
  canBeat: boolean;
  reason?: string;
}

/**
 * Checks whether `challenger` can legally beat `active`.
 * Matching rule: only the same combination type can beat the active combination,
 * with strictly greater strength.
 * Once a Boom is active, only a higher Boom can beat it.
 */
export function canBeatCombination(
  challenger: EvaluatedCombination,
  active: EvaluatedCombination,
  config: GameRulesConfig = DEFAULT_GAME_RULES,
): BeatCheckResult {
  const size = pokerSize(active);
  if (size && challenger.type === 'boom') {
    return challenger.length === size * 4
      ? { canBeat: true }
      : { canBeat: false, reason: 'Perlu ' + size + ' seri Boom untuk melawan Poker ini.' };
  }
  // Once a Boom is active, only a higher Boom can beat it
  if (active.type === 'boom') {
    if (challenger.type !== 'boom') {
      return {
        canBeat: false,
        reason: 'Only a higher Boom can beat an active Boom.',
      };
    }
    if (challenger.primaryRank > active.primaryRank) {
      return { canBeat: true };
    }
    return {
      canBeat: false,
      reason: 'Your Boom must be higher than the active Boom.',
    };
  }

  // All other cases require exact same combination type
  if (challenger.type !== active.type) {
    return {
      canBeat: false,
      reason: `Must play a matching ${active.type === 'fullHouse' ? 'Full House' : active.type[0].toUpperCase() + active.type.slice(1)}.`,
    };
  }

  switch (challenger.type) {
    case 'single':
    case 'double':
    case 'triple': {
      if (challenger.primaryRank !== active.primaryRank) {
        return challenger.primaryRank > active.primaryRank
          ? { canBeat: true }
          : { canBeat: false, reason: 'Play must be higher than the active combination.' };
      }
      if (challenger.primarySuit > active.primarySuit) {
        return { canBeat: true };
      }
      return { canBeat: false, reason: 'Suit is lower than the active combination.' };
    }

    case 'fullHouse': {
      if (challenger.primaryRank !== active.primaryRank) {
        return challenger.primaryRank > active.primaryRank
          ? { canBeat: true }
          : { canBeat: false, reason: 'Triple rank must be higher.' };
      }
      const cSec = challenger.secondaryRank ?? -1;
      const aSec = active.secondaryRank ?? -1;
      if (cSec !== aSec) {
        return cSec > aSec
          ? { canBeat: true }
          : { canBeat: false, reason: 'Pair rank must be higher.' };
      }
      if (config.fullHouseCompareSuits) {
        if (challenger.primarySuit !== active.primarySuit) {
          return challenger.primarySuit > active.primarySuit
            ? { canBeat: true }
            : { canBeat: false, reason: 'Triple suit is lower.' };
        }
        const cSecSuit = challenger.secondarySuit ?? -1;
        const aSecSuit = active.secondarySuit ?? -1;
        if (cSecSuit > aSecSuit) {
          return { canBeat: true };
        }
      }
      return { canBeat: false, reason: 'Full House must be stronger than the active one.' };
    }

    case 'flush': {
      // Evaluated cards are sorted by rank, lowest first.
      for (let i = challenger.cards.length - 1; i >= 0; i--) {
        const diff =
          getRankValue(challenger.cards[i].rank, config) -
          getRankValue(active.cards[i].rank, config);
        if (diff > 0) return { canBeat: true };
        if (diff < 0) return { canBeat: false, reason: 'Your Flush must have higher cards.' };
      }
      return challenger.primarySuit > active.primarySuit
        ? { canBeat: true }
        : { canBeat: false, reason: 'Your Flush must have a higher suit.' };
    }

    case 'straight': {
      if (config.straightRequireEqualLength && challenger.length !== active.length) {
        return {
          canBeat: false,
          reason: `Straight must have the same length (${active.length} cards).`,
        };
      }
      if (challenger.primaryRank !== active.primaryRank) {
        return challenger.primaryRank > active.primaryRank
          ? { canBeat: true }
          : { canBeat: false, reason: 'Straight must end on a higher rank.' };
      }
      if (challenger.primarySuit > active.primarySuit) {
        return { canBeat: true };
      }
      return { canBeat: false, reason: 'Highest card suit must be stronger.' };
    }
  }
}
