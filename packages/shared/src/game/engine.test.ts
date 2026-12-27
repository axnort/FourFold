import { describe, expect, it } from 'vitest';
import {
  CardGameEngine,
  canBeatCombination,
  compareCards,
  createCard,
  createStandardDeck,
  dealHands,
  evaluateCombination,
  findHintMove,
  gamePlaySchema,
  shuffleDeck,
  type Card,
  type Rank,
  type Suit,
} from '../index.js';

const c = (rank: Rank, suit: Suit): Card => createCard(rank, suit);

describe('Deck & Dealing', () => {
  it('creates a unique 52-card standard deck without jokers', () => {
    const deck = createStandardDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((x) => x.id)).size).toBe(52);
  });

  it('shuffles deck deterministically with injected randomInt while preserving all 52 cards', () => {
    const deck = createStandardDeck();
    let seed = 1;
    const rng = (min: number, max: number) => {
      seed = (seed * 16807) % 2147483647;
      return min + (seed % (max - min));
    };
    const shuffled = shuffleDeck(deck, rng);
    expect(shuffled).toHaveLength(52);
    expect(new Set(shuffled.map((x) => x.id)).size).toBe(52);
    expect(shuffled.map((x) => x.id)).not.toEqual(deck.map((x) => x.id));
  });

  it('deals 13 each for 4 players, identifies 3S holder, and keeps all threes', () => {
    const deck = createStandardDeck();
    // Put 3S at index 2 -> player 2 receives 3S
    const idx3S = deck.findIndex((card) => card.id === '3S');
    [deck[2], deck[idx3S]] = [deck[idx3S], deck[2]];

    const deal = dealHands(deck, 4);
    expect(deal.originalStarterIndex).toBe(2);
    expect(deal.unusedCards).toHaveLength(0);
    expect(deal.removedRank3Count).toBe(0);
    expect(deal.hands.flat().filter((c) => c.rank === '3')).toHaveLength(4);
    const totalRemaining = deal.hands.reduce((sum, h) => sum + h.length, 0);
    expect(totalRemaining).toBe(52);
  });

  it.each([1, 2, 3, 5])('rejects %i players under standard FourFold rules', (count) => {
    expect(() => dealHands(createStandardDeck(), count)).toThrow();
  });
});

describe('Rank & Suit Hierarchy', () => {
  it('follows 4D < 4S < 5D and AS < 2D < 2S', () => {
    expect(compareCards(c('4', 'D'), c('4', 'S'))).toBeLessThan(0);
    expect(compareCards(c('4', 'S'), c('5', 'D'))).toBeLessThan(0);
    expect(compareCards(c('A', 'S'), c('2', 'D'))).toBeLessThan(0);
    expect(compareCards(c('2', 'H'), c('2', 'S'))).toBeLessThan(0);
  });
});

describe('Combinations & Comparisons', () => {
  it('validates and compares Single', () => {
    const fourD = evaluateCombination([c('4', 'D')])!;
    const fourS = evaluateCombination([c('4', 'S')])!;
    const fiveD = evaluateCombination([c('5', 'D')])!;
    const sevenH = evaluateCombination([c('7', 'H')])!;
    const sevenC = evaluateCombination([c('7', 'C')])!;

    expect(canBeatCombination(fourS, fourD).canBeat).toBe(true);
    expect(canBeatCombination(fiveD, fourS).canBeat).toBe(true);
    expect(canBeatCombination(sevenC, sevenH).canBeat).toBe(false);
  });

  it('validates and compares Double', () => {
    const low = evaluateCombination([c('5', 'D'), c('5', 'C')])!;
    const high = evaluateCombination([c('5', 'H'), c('5', 'S')])!;
    const lowerRank = evaluateCombination([c('4', 'H'), c('4', 'S')])!;

    expect(low.type).toBe('double');
    expect(canBeatCombination(high, low).canBeat).toBe(true);
    expect(canBeatCombination(lowerRank, low).canBeat).toBe(false);
    expect(evaluateCombination([c('5', 'D'), c('6', 'D')])).toBeNull();
  });

  it('validates and compares Triple', () => {
    const t6 = evaluateCombination([c('6', 'D'), c('6', 'C'), c('6', 'H')])!;
    const t9 = evaluateCombination([c('9', 'D'), c('9', 'C'), c('9', 'S')])!;
    expect(t6.type).toBe('triple');
    expect(canBeatCombination(t9, t6).canBeat).toBe(true);
    expect(canBeatCombination(t6, t9).canBeat).toBe(false);
  });

  it('validates and compares Full House (triple rank, then pair rank, then suits)', () => {
    const fh5_8 = evaluateCombination([
      c('5', 'D'),
      c('5', 'C'),
      c('5', 'H'),
      c('8', 'D'),
      c('8', 'S'),
    ])!;
    const fh6_4 = evaluateCombination([
      c('6', 'D'),
      c('6', 'C'),
      c('6', 'H'),
      c('4', 'D'),
      c('4', 'S'),
    ])!;
    const fhK_4 = evaluateCombination([
      c('K', 'D'),
      c('K', 'C'),
      c('K', 'H'),
      c('4', 'D'),
      c('4', 'S'),
    ])!;
    const fhQ_A = evaluateCombination([
      c('Q', 'D'),
      c('Q', 'C'),
      c('Q', 'H'),
      c('A', 'D'),
      c('A', 'S'),
    ])!;

    expect(fh5_8.type).toBe('fullHouse');
    expect(canBeatCombination(fh6_4, fh5_8).canBeat).toBe(true);
    expect(canBeatCombination(fhQ_A, fhK_4).canBeat).toBe(false);
  });

  it('classifies five matching suits and compares ranks before suits', () => {
    const flush = (suit: Suit, middle: Rank = '8') =>
      evaluateCombination([
        c('3', suit),
        c('6', suit),
        c(middle, suit),
        c('K', suit),
        c('2', suit),
      ])!;
    const hearts = flush('H');
    expect(hearts.type).toBe('flush');
    expect(canBeatCombination(flush('S'), hearts).canBeat).toBe(true);
    expect(canBeatCombination(flush('D', '9'), hearts).canBeat).toBe(true);
    expect(canBeatCombination(flush('S', '7'), hearts).canBeat).toBe(false);
    expect(evaluateCombination(hearts.cards.slice(1))).toBeNull();
    expect(evaluateCombination([...hearts.cards, c('J', 'H')])).toBeNull();
    expect(findHintMove([...flush('S').cards, c('4', 'S')], hearts)).toEqual(flush('S').cards);
    expect(findHintMove(flush('C').cards, hearts)).toBeNull();
  });

  it('distinguishes suited runs from straights and hints a mixed alternative', () => {
    const suited = [c('4', 'D'), c('5', 'D'), c('6', 'D'), c('7', 'D'), c('8', 'D')];
    const flush = evaluateCombination(suited)!;
    const straight = evaluateCombination([c('3', 'C'), ...suited.slice(0, 4)])!;
    expect(flush.type).toBe('flush');
    expect(canBeatCombination(flush, straight).canBeat).toBe(false);
    expect(canBeatCombination(straight, flush).canBeat).toBe(false);
    expect(evaluateCombination(findHintMove([...suited, c('5', 'H')], straight)!)?.type).toBe(
      'straight',
    );
  });

  it('rejects a sixth card in network requests', () => {
    const move = {
      roomCode: 'ABC123',
      sessionToken: 'abcdefgh12345678',
      expectedStateVersion: 1,
      actionId: 'test-123',
      cardIds: ['3D', '4D', '5D', '6D', '7D'],
    };
    expect(gamePlaySchema.safeParse(move).success).toBe(true);
    expect(gamePlaySchema.safeParse({ ...move, cardIds: [...move.cardIds, '8D'] }).success).toBe(
      false,
    );
  });

  it('validates and compares Straight (Urutan): no 2, no wrap, equal length only', () => {
    const s4_8 = evaluateCombination([
      c('4', 'D'),
      c('5', 'C'),
      c('6', 'H'),
      c('7', 'S'),
      c('8', 'D'),
    ])!;
    const s5_9 = evaluateCombination([
      c('5', 'D'),
      c('6', 'C'),
      c('7', 'H'),
      c('8', 'S'),
      c('9', 'D'),
    ])!;
    const s4_9 = evaluateCombination([
      c('4', 'D'),
      c('5', 'C'),
      c('6', 'H'),
      c('7', 'S'),
      c('8', 'D'),
      c('9', 'S'),
    ])!;

    expect(s4_8.type).toBe('straight');
    expect(canBeatCombination(s5_9, s4_8).canBeat).toBe(true);
    expect(s4_9).toBeNull();
    // Reject straight containing rank 2
    expect(
      evaluateCombination([c('10', 'D'), c('J', 'C'), c('Q', 'H'), c('K', 'S'), c('2', 'D')]),
    ).toBeNull();
    // Reject 4-card straight
    expect(evaluateCombination([c('4', 'D'), c('5', 'C'), c('6', 'H'), c('7', 'S')])).toBeNull();
  });

  it('enforces Boom rules: beats lower Boom or single Poker', () => {
    const boom7 = evaluateCombination([c('7', 'D'), c('7', 'C'), c('7', 'H'), c('7', 'S')])!;
    const boom9 = evaluateCombination([c('9', 'D'), c('9', 'C'), c('9', 'H'), c('9', 'S')])!;
    const single2S = evaluateCombination([c('2', 'S')])!;
    const singleAS = evaluateCombination([c('A', 'S')])!;
    const pair5 = evaluateCombination([c('5', 'D'), c('5', 'C')])!;
    const triple8 = evaluateCombination([c('8', 'D'), c('8', 'C'), c('8', 'H')])!;

    expect(boom7.type).toBe('boom');
    expect(canBeatCombination(boom7, single2S).canBeat).toBe(true);
    expect(canBeatCombination(boom7, singleAS).canBeat).toBe(false);
    expect(canBeatCombination(boom7, pair5).canBeat).toBe(false);
    expect(canBeatCombination(boom7, triple8).canBeat).toBe(false);
    expect(canBeatCombination(boom9, boom7).canBeat).toBe(true);
    expect(canBeatCombination(boom7, boom9).canBeat).toBe(false);
    expect(canBeatCombination(single2S, boom7).canBeat).toBe(false);
  });
});

describe('CardGameEngine Flow', () => {
  it.each([4])('keeps playing until only one of %i players remains', (count) => {
    const engine = new CardGameEngine({
      gameId: 'last',
      players: Array.from({ length: count }, (_, i) => ({
        ...players[0],
        id: String(i),
        seatIndex: i,
      })),
    });
    const order: string[] = [];
    for (let i = 0; i < 250 && engine.getStatus() === 'playing'; i++) {
      const id = engine.getCurrentTurnPlayerId();
      expect(order).not.toContain(id);
      const state = engine.getPublicState();
      const action =
        state.isNewTrick && !state.discardingThrees
          ? engine.playCards({ playerId: id, cardIds: [engine.getPrivateHand(id)!.cards[0].id] })
          : engine.handleTimeout();
      expect(action.ok).toBe(true);
      if (!engine.getPrivateHand(id)!.cards.length) order.push(id);
    }
    const result = engine.getPublicState().finished!;
    expect(order).toHaveLength(count - 1);
    expect(result.standings.slice(0, -1).map((p) => p.playerId)).toEqual(order);
    expect(result.standings.at(-1)!.cardCount).toBeGreaterThan(0);
  });
  const players = [
    { id: 'p0', nickname: 'Alice', initials: 'AL', avatarColor: '#111', seatIndex: 0 },
    { id: 'p1', nickname: 'Bob', initials: 'BO', avatarColor: '#222', seatIndex: 1 },
  ];

  it('handles play, pass, trick reset, ownership, duplicate actionId, and win', () => {
    const deck = createStandardDeck();
    const idx3S = deck.findIndex((card) => card.id === '3S');
    [deck[0], deck[idx3S]] = [deck[idx3S], deck[0]];

    const engine = new CardGameEngine({
      gameId: 'g1',
      config: { minPlayers: 2 },
      players,
      injectedDeck: deck,
      nowFn: () => 1000,
    });

    expect(engine.getCurrentTurnPlayerId()).toBe('p0');
    expect(engine.getPublicState().discardingThrees).toBe(true);
    expect(engine.getPublicState().players.every((p) => !p.isCurrentTurn)).toBe(true);
    expect(engine.passTurn({ playerId: 'p0' }).ok).toBe(false);
    expect(engine.playCards({ playerId: 'p0', cardIds: ['3S'] }).ok).toBe(false);
    expect(engine.discardThrees('p1').ok).toBe(true);
    expect(engine.discardThrees('p1').ok).toBe(false);
    expect(engine.getPublicState().removedRank3Count).toBe(2);
    expect(engine.discardThrees('p0').ok).toBe(true);
    expect(engine.getPublicState().discardingThrees).toBe(false);
    expect(engine.getPublicState().activeCombination).toBeNull();
    expect(engine.getPublicState().removedRank3Count).toBe(4);
    expect(engine.getCurrentTurnPlayerId()).toBe('p0');
    // Cannot pass when leading
    expect(engine.passTurn({ playerId: 'p0' }).ok).toBe(false);

    const p0Hand = engine.getPrivateHand('p0')!.cards;
    const p1Hand = engine.getPrivateHand('p1')!.cards;

    // Duplicate card ID rejected
    expect(engine.playCards({ playerId: 'p0', cardIds: [p0Hand[0].id, p0Hand[0].id] }).ok).toBe(
      false,
    );

    // Card ownership enforced
    expect(engine.playCards({ playerId: 'p0', cardIds: [p1Hand[0].id] }).ok).toBe(false);

    // Valid opening play
    const res1 = engine.playCards({
      playerId: 'p0',
      cardIds: [p0Hand[0].id],
      actionId: 'action-1',
    });
    expect(res1.ok).toBe(true);

    // Duplicate action ID rejected
    const dup = engine.playCards({
      playerId: 'p0',
      cardIds: [p0Hand[1].id],
      actionId: 'action-1',
    });
    expect(dup.ok).toBe(false);
    expect(dup.code).toBe('DUPLICATE_ACTION');

    // Bob passes -> table clears -> Alice leads trick 2
    const passRes = engine.passTurn({ playerId: 'p1', actionId: 'pass-1' });
    expect(passRes.ok).toBe(true);
    expect(passRes.actionType).toBe('trickReset');
    expect(engine.getPublicState().activeCombination).toBeNull();
    expect(engine.getPublicState().trickNumber).toBe(2);
    expect(engine.getCurrentTurnPlayerId()).toBe('p0');
  });

  it.each([false, true])(
    'plays the leftmost card only on a won lead (descending=%s)',
    (descending) => {
      const game = new CardGameEngine({
        gameId: 'auto',
        players: Array.from({ length: 4 }, (_, i) => ({
          ...players[0],
          id: String(i),
          seatIndex: i,
        })),
      });
      game.discardThrees();
      const id = game.getCurrentTurnPlayerId();
      const hand = () => game.getPrivateHand(id)!.cards;
      game.setHandOrder(id, descending);
      expect(game.playCards({ playerId: id, cardIds: [hand()[1].id] }).ok).toBe(true);
      expect(game.handleTimeout().actionType).toBe('pass');
      game.handleTimeout();
      expect(game.handleTimeout().actionType).toBe('trickReset');
      expect(game.getCurrentTurnPlayerId()).toBe(id);
      const left = hand().at(descending ? -1 : 0)!;
      expect(game.handleTimeout().combination?.cards).toEqual([left]);
      expect(hand()).not.toContainEqual(left);
      expect(game.getCurrentTurnPlayerId()).not.toBe(id);
    },
  );

  it('clears remaining threes then skips a timed-out lead without taking cards', () => {
    const deck = createStandardDeck();
    const idx3S = deck.findIndex((card) => card.id === '3S');
    [deck[0], deck[idx3S]] = [deck[idx3S], deck[0]];

    const engine = new CardGameEngine({
      gameId: 'g2',
      config: { minPlayers: 2 },
      players,
      injectedDeck: deck,
    });
    expect(engine.getPublicState().turnDurationSeconds).toBe(20);
    expect(engine.handleTimeout().actionType).toBe('discard');
    const before = engine.getPrivateHand('p0')!.cards;
    const openingTimeout = engine.handleTimeout();
    expect(openingTimeout.ok).toBe(true);
    expect(openingTimeout.actionType).toBe('pass');
    expect(engine.getPrivateHand('p0')!.cards).toEqual(before);
    expect(engine.getCurrentTurnPlayerId()).toBe('p1');
    expect(
      engine.playCards({ playerId: 'p1', cardIds: [engine.getPrivateHand('p1')!.cards[0].id] }).ok,
    ).toBe(true);

    const respondTimeout = engine.handleTimeout();
    expect(respondTimeout.ok).toBe(true);
    expect(respondTimeout.actionType).toBe('trickReset');
  });

  it.each([1, 2, 3])('ends immediately for exactly %i Booms vs matching Poker', (count) => {
    const deck = createStandardDeck();
    const bombs = deck.filter((c) => ['7', '8', '9'].includes(c.rank));
    const twos = deck.filter((c) => c.rank === '2').slice(0, count);
    const rest = deck.filter((c) => !bombs.includes(c) && !twos.includes(c) && c.id !== '3S');
    const a = [c('3', 'S'), ...twos, ...rest.splice(0, 25 - count)];
    const b = [...bombs, ...rest];
    const game = new CardGameEngine({
      gameId: 'boom',
      config: { minPlayers: 2 },
      players,
      injectedDeck: a.flatMap((card, i) => [card, b[i]]),
    });
    game.discardThrees();
    const ids = bombs.slice(0, 4 * count).map((c) => c.id);
    if (count > 1)
      expect(
        game.playCards({ playerId: 'p0', cardIds: a.slice(6, 6 + count * 4).map((c) => c.id) }).ok,
      ).toBe(false);
    expect(game.playCards({ playerId: 'p0', cardIds: twos.map((c) => c.id) }).ok).toBe(true);
    expect(
      findHintMove(game.getPrivateHand('p1')!.cards, game.getPublicState().activeCombination),
    ).toHaveLength(count * 4);
    const play = (cardIds: string[]) => game.playCards({ playerId: 'p1', cardIds });
    expect(play(bombs.slice(0, count === 1 ? 8 : 4).map((c) => c.id)).ok).toBe(false);
    expect(play([...ids.slice(1), rest.at(-1)!.id]).ok).toBe(false);
    const result = play(ids);
    expect(result.finished?.reason).toBe('boom');
    expect(result.finished?.winnerId).toBe('p1');
    expect(result.finished?.standings[0].cardCount).toBeGreaterThan(0);
    expect(game.getStatus()).toBe('finished');
  });

  it('suggests a winning Boom against a single 2', () => {
    const hand = [c('4', 'D'), c('7', 'D'), c('7', 'C'), c('7', 'H'), c('7', 'S')];
    const single2S = evaluateCombination([c('2', 'S')])!;
    const hint = findHintMove(hand, single2S);
    expect(hint).toHaveLength(4);
    expect(findHintMove([c('2', 'S')], evaluateCombination([c('2', 'H')])!)).toHaveLength(1);
  });
});
