'use client';

import {
  MAX_PLAY_CARDS,
  canBeatCombination,
  evaluateResponse,
  pokerSize,
  findHintMove,
  type GamePlayerPublic,
} from '@card-room/shared';
import { ArrowRight, ArrowUpDown, Clock, Eraser, Lightbulb } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { CardBack, PlayingCard } from '@/cards/PlayingCard';
import { Button } from '@/components/ui/button';
import { TableSignals } from './TableSignals';
import { getSocket } from '@/lib/socket';
import { cn, createActionId } from '@/lib/utils';
import { useGameStore } from '@/stores/useGameStore';

function OpponentSeat({
  player,
  position,
}: {
  player: GamePlayerPublic;
  position: 'top' | 'left' | 'right';
}) {
  const posClasses = {
    top: 'top-2 sm:top-3 left-1/2 -translate-x-1/2 flex-col items-center',
    left: 'left-1 sm:left-3 bottom-6 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 flex-col items-center',
    right:
      'right-1 sm:right-3 bottom-6 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 flex-col items-center',
  };

  const statusText = player.finishPlace
    ? 'Selesai'
    : player.isCurrentTurn
      ? '▶ Giliran'
      : !player.isOnline
        ? 'Offline'
        : player.hasPassed
          ? 'Pass'
          : 'Online';

  return (
    <div className={cn('absolute z-10 flex gap-1.5', posClasses[position])}>
      <div
        className={cn(
          'flex items-center gap-2 rounded-[10px] bg-[#1F2427]/95 border px-2.5 py-1.5 transition-colors',
          player.isCurrentTurn
            ? 'border-amber-200 ring-2 ring-amber-300 shadow-[0_0_22px_#fbbf2455]'
            : 'border-[#353B3E]',
        )}
      >
        <div className="relative shrink-0">
          <div
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-[11px] font-semibold text-[#F4F4EF]"
            style={{ backgroundColor: player.avatarColor }}
          >
            {player.initials}
          </div>
          <span
            className={cn(
              'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#1F2427]',
              player.isOnline ? 'bg-[#4ADE80]' : 'bg-[#D6B46C]',
            )}
          />
        </div>
        <div className="leading-tight min-w-0 max-w-[82px] sm:max-w-[110px]">
          <p className="text-xs font-semibold text-[#F4F4EF] truncate">{player.nickname}</p>
          <p
            className={cn(
              'text-[10px]',
              player.isCurrentTurn
                ? 'text-amber-200 font-bold'
                : player.hasPassed
                  ? 'text-red-300'
                  : 'text-[#9CA3AF]',
            )}
          >
            {statusText}
          </p>
        </div>
      </div>

      {/* Face-down card indicator + count */}
      <div className="flex items-center gap-1 bg-[#181C1E]/90 border border-[#2F363A] rounded-full px-2 py-0.5">
        <div className="flex -space-x-2.5">
          {Array.from({ length: Math.min(3, player.cardCount) }).map((_, i) => (
            <CardBack key={i} size="mini" className="w-3.5 h-5 rounded-[3px]" />
          ))}
        </div>
        <span className="text-[11px] font-semibold text-[#F4F4EF] ml-1 tabular-nums">
          {player.finishPlace ? '#' + player.finishPlace : player.cardCount}
        </span>
      </div>
    </div>
  );
}

export function GameTable() {
  const session = useGameStore((s) => s.session);
  const game = useGameStore((s) => s.game);
  const hand = useGameStore((s) => s.hand);
  const selectedCardIds = useGameStore((s) => s.selectedCardIds);
  const connectionState = useGameStore((s) => s.connectionState);
  const isPendingAction = useGameStore((s) => s.isPendingAction);
  const toggleSelectCard = useGameStore((s) => s.toggleSelectCard);
  const setSelectedCardIds = useGameStore((s) => s.setSelectedCardIds);
  const clearSelection = useGameStore((s) => s.clearSelection);
  const toggleSortOrder = useGameStore((s) => s.toggleSortOrder);
  const setPendingAction = useGameStore((s) => s.setPendingAction);
  const showToast = useGameStore((s) => s.showToast);

  const [secondsLeft, setSecondsLeft] = useState(15);

  // Local countdown computed from server deadline (no per-second polling!)
  useEffect(() => {
    if (!game || game.status !== 'playing') return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((game.turnDeadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [game?.turnDeadline, game?.status]);

  const myPlayerId = session?.playerId;
  const isMyTurn = Boolean(
    game &&
    !game.discardingThrees &&
    game.status === 'playing' &&
    game.currentTurnPlayerId === myPlayerId,
  );
  useEffect(() => {
    if (!isMyTurn) clearSelection();
  }, [isMyTurn, clearSelection]);
  const isConnected = connectionState === 'connected';

  // Arrange opponents around oval table relative to local player
  const positionedOpponents = useMemo(() => {
    if (!game || !myPlayerId) return [];
    const ordered = [...game.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const myIdx = ordered.findIndex((p) => p.id === myPlayerId);
    const rotated =
      myIdx >= 0 ? [...ordered.slice(myIdx + 1), ...ordered.slice(0, myIdx)] : ordered;

    if (rotated.length === 1) {
      return [{ player: rotated[0], position: 'top' as const }];
    }
    if (rotated.length === 2) {
      return [
        { player: rotated[0], position: 'left' as const },
        { player: rotated[1], position: 'right' as const },
      ];
    }
    return [
      { player: rotated[0], position: 'left' as const },
      { player: rotated[1], position: 'top' as const },
      { player: rotated[2], position: 'right' as const },
    ];
  }, [game, myPlayerId]);

  const selectedCards = useMemo(
    () => hand.filter((c) => selectedCardIds.includes(c.id)),
    [hand, selectedCardIds],
  );

  const boomCount = pokerSize(game?.activeCombination);
  const selectionLimit = Math.max(MAX_PLAY_CARDS, boomCount * 4);
  const selectionEval = useMemo(() => {
    if (selectedCards.length === 0)
      return { valid: false, label: 'No cards selected', reason: null };
    const combo = evaluateResponse(selectedCards, game?.activeCombination);
    if (!combo) {
      return { valid: false, label: 'Invalid combination', reason: 'Not a valid combination' };
    }
    if (game?.activeCombination) {
      const check = canBeatCombination(combo, game.activeCombination);
      if (!check.canBeat) {
        return { valid: false, label: combo.label, reason: check.reason ?? 'Too weak' };
      }
    }
    return { valid: true, label: combo.label, reason: null };
  }, [selectedCards, game?.activeCombination]);

  if (!game || !session) return null;

  const mePublic = game.players.find((p) => p.id === myPlayerId);
  const currentTurnPlayer = game.players.find((p) => p.id === game.currentTurnPlayerId);

  const discarding = game.discardingThrees;
  const threes = hand.filter((c) => c.rank === '3');
  const opener = game.players.find((p) => p.id === game.openingPlayerId);
  const discard = () => {
    if (!isConnected || isPendingAction || !threes.length) return;
    setPendingAction(true);
    getSocket()
      .timeout(5000)
      .emit('game:discardThrees', game.gameId, (error, res) => {
        setPendingAction(false);
        if (error || !res) showToast('Koneksi terputus. Coba lagi.', 'error');
        else if (!res.ok) showToast(res.error.message, 'error');
      });
  };

  const canPlay =
    isMyTurn && isConnected && !isPendingAction && selectionEval.valid && selectedCards.length > 0;
  const canPass = isMyTurn && isConnected && !isPendingAction && !game.isNewTrick;

  const handlePlay = () => {
    if (!canPlay) return;
    setPendingAction(true);
    getSocket().emit(
      'game:play',
      {
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
        cardIds: selectedCards.map((c) => c.id),
        expectedStateVersion: game.stateVersion,
        actionId: createActionId(),
      },
      (res) => {
        setPendingAction(false);
        if (res?.ok) {
          clearSelection();
        } else {
          showToast(res?.error.message ?? 'Invalid move.', 'error');
        }
      },
    );
  };

  const handlePass = () => {
    if (!canPass) return;
    setPendingAction(true);
    getSocket().emit(
      'game:pass',
      {
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
        expectedStateVersion: game.stateVersion,
        actionId: createActionId(),
      },
      (res) => {
        setPendingAction(false);
        if (res?.ok) {
          clearSelection();
        } else {
          showToast(res?.error.message ?? 'Cannot pass.', 'error');
        }
      },
    );
  };

  const handleHint = () => {
    if (!isMyTurn) {
      showToast('Wait for your turn to get a hint.', 'info');
      return;
    }
    const hint = findHintMove(hand, game.activeCombination);
    if (!hint) {
      showToast('No legal play found — consider passing.', 'info');
      return;
    }
    setSelectedCardIds(hint.map((c) => c.id));
  };

  const statusHeadline = discarding
    ? 'Buang semua 3'
    : isMyTurn
      ? 'GILIRANMU'
      : 'Giliran ' + (currentTurnPlayer?.nickname ?? '…');

  return (
    <div className="flex flex-col flex-1 min-w-0">
      <div className="flex items-center gap-2 flex-wrap justify-between mb-2">
        <div className="text-sm text-amber-200 font-semibold">
          3♠ · {opener?.nickname} {opener?.id === myPlayerId && '(Kamu)'} · Pembuka ronde{' '}
          {game.roundNumber}
        </div>
        <TableSignals game={game} myTurn={isMyTurn} />
      </div>
      <div className="flex flex-col flex-1 rounded-[12px] bg-[#1B1E21] border border-[#2C3135] p-3.5 sm:p-5">
        {/* Card Header: Trick + Title left, Timer pill right */}
        <div
          className={cn(
            'flex items-center justify-between gap-3 mb-2 rounded-xl border px-3 py-2',
            isMyTurn ? 'bg-[#483414] border-amber-300' : 'border-[#34483e] bg-[#1d3229]',
          )}
        >
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#D6B46C]">
              {discarding
                ? game.removedRank3Count + '/4 kartu dibuang'
                : 'Putaran ' + game.trickNumber}
            </p>
            <h1
              role="status"
              className={cn(
                'text-lg sm:text-2xl font-bold leading-tight break-all',
                isMyTurn ? 'text-amber-200' : 'text-white',
              )}
            >
              {statusHeadline}
            </h1>
          </div>
          <div
            className={cn(
              'flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 border text-sm font-semibold tabular-nums',
              secondsLeft <= 5
                ? 'bg-[#3A2224] border-[#66363A] text-[#F08C8C]'
                : 'bg-[#23272A] border-[#353B3E] text-[#F4F4EF]',
            )}
            aria-label={`Turn timer: ${secondsLeft} seconds remaining`}
          >
            <Clock className="w-3.5 h-3.5" />
            {secondsLeft}s
          </div>
        </div>

        <div className="h-1.5 rounded-full bg-black/30 overflow-hidden">
          <div
            className={cn(
              'h-full transition-all duration-300',
              secondsLeft <= 5 ? 'bg-red-400' : isMyTurn ? 'bg-amber-300' : 'bg-emerald-400',
            )}
            style={{ width: Math.min(100, (secondsLeft * 100) / game.turnDurationSeconds) + '%' }}
          />
        </div>
        {/* Oval Forest Green Table */}
        <div className="relative flex-1 min-h-[270px] sm:min-h-[320px] flex items-center justify-center my-2">
          <div className="relative w-full max-w-[780px] h-[340px] sm:h-[355px] rounded-[999px] bg-[#194C38] border-[5px] sm:border-[7px] border-[#34473D] flex items-center justify-center">
            {/* Subtle inner table ring */}
            <div className="absolute inset-2.5 sm:inset-3 rounded-[999px] border border-[#2B664D] pointer-events-none" />

            {/* Opponents positioned around oval */}
            {positionedOpponents.map(({ player, position }) => (
              <OpponentSeat key={player.id} player={player} position={position} />
            ))}

            {/* Center: Active Played Combination (replaces Hold'em community cards) */}
            <div className="flex flex-col items-center justify-center z-10 px-4 text-center sm:translate-y-8">
              <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#B7D6C5] font-medium mb-2">
                {game.activeCombination
                  ? game.activeCombination.label
                  : discarding
                    ? 'Tanpa giliran'
                    : 'Meja kosong'}
              </p>

              <AnimatePresence mode="popLayout">
                {game.activeCombination ? (
                  <motion.div
                    key={game.lastPlay?.timestamp ?? 'active'}
                    initial={{ opacity: 0, scale: 0.9, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ duration: 0.18 }}
                    className="flex items-center justify-center -space-x-2 sm:-space-x-1"
                  >
                    {game.activeCombination.cards.map((card) => (
                      <PlayingCard
                        key={card.id}
                        card={card}
                        size="sm"
                        className="sm:w-14 sm:h-[80px]"
                      />
                    ))}
                  </motion.div>
                ) : (
                  <motion.div
                    key="empty-table"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2"
                  >
                    <div className="h-[68px] sm:h-[78px] px-5 rounded-[9px] border border-dashed border-[#4D7E68] bg-[#164030]/60 flex items-center justify-center text-xs text-[#A3C7B5]">
                      {discarding
                        ? threes.length
                          ? 'Buang 3 sekarang, tanpa perlu dilawan'
                          : 'Menunggu kartu 3 lainnya'
                        : isMyTurn
                          ? 'Bebas pilih kombinasi'
                          : 'Menunggu ' + currentTurnPlayer?.nickname}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {game.lastPlay && (
                <p className="text-[11px] text-[#C5DBD0] mt-2">
                  Played by{' '}
                  <span className="font-semibold text-[#F4F4EF]">
                    {game.lastPlay.playerId === myPlayerId ? 'You' : game.lastPlay.nickname}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>

        {boomCount > 0 && isMyTurn && (
          <p className="text-center text-sm text-amber-200">
            Lawan Poker dengan {boomCount} seri Boom ({boomCount * 4} kartu) untuk langsung menang.
          </p>
        )}
        {/* Local Player Hand Area */}
        <div className="mt-1 pt-2 border-t border-[#262B2F]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1">
            <div className="flex items-center gap-2">
              {mePublic && (
                <div className="flex items-center gap-2">
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold text-[#F4F4EF]"
                    style={{ backgroundColor: mePublic.avatarColor }}
                  >
                    {mePublic.initials}
                  </div>
                  <span className="text-xs font-semibold text-[#F4F4EF]">
                    Your Hand ({hand.length})
                  </span>
                </div>
              )}
            </div>
            <div className="text-xs">
              {discarding ? (
                <span className="text-amber-200">{threes.length} kartu 3 di tanganmu</span>
              ) : selectedCards.length === 0 ? (
                <span className="text-[#9CA3AF]">Tap cards to select</span>
              ) : selectionEval.valid ? (
                <span className="text-[#7DD3A2] font-medium">{selectionEval.label}</span>
              ) : (
                <span className="text-[#F08C8C] font-medium">
                  {selectionEval.reason || selectionEval.label}
                </span>
              )}
            </div>
          </div>

          {/* Scrollable / responsive hand */}
          <div className="overflow-x-auto pb-2 pt-5 px-1 -mx-1">
            <div className="flex items-end justify-start sm:justify-center min-w-max -space-x-3 sm:-space-x-2 hover:space-x-0.5 transition-all">
              {hand.map((card) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  interactive
                  selected={discarding ? card.rank === '3' : selectedCardIds.includes(card.id)}
                  disabled={discarding}
                  onClick={() => {
                    if (
                      selectedCardIds.length >= selectionLimit &&
                      !selectedCardIds.includes(card.id)
                    ) {
                      showToast(
                        'Maksimal ' + selectionLimit + ' kartu. Batalkan satu pilihan dulu.',
                        'info',
                      );
                      return;
                    }
                    toggleSelectCard(card.id);
                  }}
                />
              ))}
              {hand.length === 0 && (
                <p className="text-sm text-[#7DD3A2] py-6">
                  Finished #{mePublic?.finishPlace} · Watching the remaining players
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Action Bar matching Figma */}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2.5 pt-3 mt-1 border-t border-[#262B2F] bg-[#1B1E21]">
          {discarding ? (
            <Button
              className="w-full"
              variant="primary"
              disabled={!threes.length || isPendingAction || !isConnected}
              onClick={discard}
            >
              {threes.length
                ? 'Buang semua 3 (' + threes.length + ')'
                : 'Menunggu semua kartu 3 dibuang…'}
            </Button>
          ) : (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={cn(
                    'text-sm font-medium',
                    isMyTurn ? 'text-[#F4F4EF]' : 'text-[#9CA3AF]',
                  )}
                >
                  {isMyTurn
                    ? game.isNewTrick
                      ? 'Giliranmu · Buka meja'
                      : 'Giliranmu'
                    : `Waiting for ${currentTurnPlayer?.nickname ?? '...'}`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleHint}
                  disabled={!isMyTurn}
                  title="Highlight a legal play from your hand"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Hint</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={toggleSortOrder}
                  title="Reverse sort order"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sort</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearSelection}
                  disabled={selectedCardIds.length === 0}
                  title="Clear selected cards"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </Button>

                <Button variant="danger" onClick={handlePass} disabled={!canPass}>
                  Pass
                </Button>
                <Button variant="primary" onClick={handlePlay} disabled={!canPlay}>
                  {isPendingAction ? 'Playing...' : 'Play Cards'}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
