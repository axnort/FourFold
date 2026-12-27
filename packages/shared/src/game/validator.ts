import { DEFAULT_GAME_RULES, type GameRulesConfig } from '../constants/index.js';
import type { Card, EvaluatedCombination } from '../types/index.js';
import { evaluateResponse } from './combinations.js';
import { canBeatCombination } from './comparator.js';
import { hasDuplicateCards } from './rules.js';

export interface ValidateMoveResult {
  valid: boolean;
  code?: string;
  message?: string;
  combination?: EvaluatedCombination;
}

export function validatePlayMove(params: {
  playerHand: Card[];
  selectedCardIds: string[];
  activeCombination: EvaluatedCombination | null;
  isPlayerTurn: boolean;
  gameFinished: boolean;
  config?: GameRulesConfig;
}): ValidateMoveResult {
  const {
    playerHand,
    selectedCardIds,
    activeCombination,
    isPlayerTurn,
    gameFinished,
    config = DEFAULT_GAME_RULES,
  } = params;

  if (gameFinished) {
    return { valid: false, code: 'GAME_FINISHED', message: 'The game has already finished.' };
  }

  if (!isPlayerTurn) {
    return { valid: false, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
  }

  if (selectedCardIds.length === 0) {
    return { valid: false, code: 'EMPTY_SELECTION', message: 'Select at least one card to play.' };
  }

  // Verify unique card IDs
  const uniqueIds = new Set(selectedCardIds);
  if (uniqueIds.size !== selectedCardIds.length) {
    return { valid: false, code: 'DUPLICATE_CARDS', message: 'Duplicate cards are not allowed.' };
  }

  // Verify player owns every submitted card
  const handMap = new Map(playerHand.map((c) => [c.id, c]));
  const selectedCards: Card[] = [];
  for (const id of selectedCardIds) {
    const card = handMap.get(id);
    if (!card) {
      return {
        valid: false,
        code: 'CARD_NOT_OWNED',
        message: 'You can only play cards in your hand.',
      };
    }
    selectedCards.push(card);
  }

  if (hasDuplicateCards(selectedCards)) {
    return { valid: false, code: 'DUPLICATE_CARDS', message: 'Duplicate cards are not allowed.' };
  }

  const combination = evaluateResponse(selectedCards, activeCombination, config);
  if (!combination) {
    return {
      valid: false,
      code: 'INVALID_COMBINATION',
      message: 'Selected cards do not form a valid combination.',
    };
  }

  if (activeCombination) {
    const beat = canBeatCombination(combination, activeCombination, config);
    if (!beat.canBeat) {
      return {
        valid: false,
        code: 'TOO_WEAK',
        message: beat.reason ?? 'Play cannot beat the active combination.',
      };
    }
  }

  return { valid: true, combination };
}

export function validatePassMove(params: {
  isPlayerTurn: boolean;
  isNewTrick: boolean;
  gameFinished: boolean;
}): ValidateMoveResult {
  if (params.gameFinished) {
    return { valid: false, code: 'GAME_FINISHED', message: 'The game has already finished.' };
  }
  if (!params.isPlayerTurn) {
    return { valid: false, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
  }
  if (params.isNewTrick) {
    return {
      valid: false,
      code: 'CANNOT_PASS_LEAD',
      message: 'You are leading this trick and must play a combination.',
    };
  }
  return { valid: true };
}
