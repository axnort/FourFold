'use client';

import {
  MAX_PLAY_CARDS,
  canBeatCombination,
  evaluateResponse,
  pokerSize,
  findHintMove,
  SUIT_SYMBOLS,
} from '@card-room/shared';
import { ArrowRight, ArrowUpDown, Check, Layers3, Lightbulb, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PlayingCard } from '@/cards/PlayingCard';
import './table.css';
import { TableSignals } from './TableSignals';
import { getSocket } from '@/lib/socket';
import { createActionId } from '@/lib/utils';
import { useGameStore } from '@/stores/useGameStore';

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
  const descending = useGameStore((s) => s.sortDescending);
  const gameId = game?.gameId;
  useEffect(() => {
    if (gameId && connectionState === 'connected')
      getSocket().emit('game:handOrder', gameId, descending);
  }, [gameId, descending, connectionState, session?.sessionToken]);
  const toggleSortOrder = useGameStore((s) => s.toggleSortOrder);
  const setPendingAction = useGameStore((s) => s.setPendingAction);
  const showToast = useGameStore((s) => s.showToast);

  const [secondsLeft, setSecondsLeft] = useState(game?.turnDurationSeconds ?? 20);

  // Local countdown computed from server deadline (no per-second polling!)
  useEffect(() => {
    if (!game || game.status !== 'playing') return;
    // Anchor the countdown to the server, even on phones with an incorrect clock.
    const deadline =
      performance.now() +
      game.turnDeadline -
      (game.serverNow ?? Date.now()) -
      (useGameStore.getState().latencyMs ?? 0) / 2;
    const tick = () => {
      const remaining = Math.min(
        game.turnDurationSeconds,
        Math.max(0, Math.ceil((deadline - performance.now()) / 1000)),
      );
      setSecondsLeft(remaining);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [game?.turnDeadline, game?.serverNow, game?.status, game?.turnDurationSeconds]);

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

  const opponents = useMemo(() => {
    if (!game) return [];
    const seats = [...game.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const me = seats.findIndex((p) => p.id === myPlayerId);
    return [...seats.slice(me + 1), ...seats.slice(0, me)];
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
      showToast('Tidak ada kombinasi yang bisa melawan. Pilih Lewati.', 'info');
      return;
    }
    setSelectedCardIds(hint.map((c) => c.id));
  };

  const autoLead = isMyTurn && game.isNewTrick && game.lastSuccessfulPlayerId === myPlayerId;
  const active = game.activeCombination;
  const canAct = isMyTurn && secondsLeft > 0;
  const selected = selectedCardIds.length;
  const title = discarding
    ? threes.length
      ? 'Buang semua 3'
      : 'Menunggu pemain'
    : isMyTurn
      ? 'Giliranmu'
      : 'Giliran ' + currentTurnPlayer?.nickname;
  const subtitle = discarding
    ? game.removedRank3Count + ' dari 4 dibuang · Bersamaan'
    : 'Ronde ' + game.roundNumber + '   ·   Putaran ' + game.trickNumber;
  const guide = discarding
    ? threes.length
      ? 'Tanpa menunggu giliran'
      : 'Tidak ada 3 tersisa'
    : !selected
      ? isMyTurn
        ? 'Ketuk kartu untuk memilih'
        : ''
      : selectionEval.valid
        ? selectionEval.label
        : selected +
          ' dipilih · ' +
          (selectionEval.label === 'Invalid combination'
            ? 'Kombinasi belum valid'
            : 'Belum bisa melawan');
  return (
    <div className="ff-game" data-discard={discarding}>
      <section className="ff-turn" data-mine={isMyTurn}>
        <div
          className="ff-clock"
          key={game.turnDeadline}
          role="timer"
          aria-label={secondsLeft + ' detik tersisa'}
          data-urgent={secondsLeft <= 5}
        >
          <svg viewBox="0 0 52 52" aria-hidden="true">
            <circle cx="26" cy="26" r="23" stroke="#333e40" />
            <circle
              cx="26"
              cy="26"
              r="23"
              stroke="currentColor"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="100"
              strokeDashoffset={100 - 100 * Math.min(1, secondsLeft / game.turnDurationSeconds)}
            />
          </svg>
          <strong>{secondsLeft}</strong>
          <small>detik</small>
        </div>
        <div className="min-w-0 flex-1">
          <div className="ff-sub">{subtitle}</div>
          <h1 role="status" title={title}>
            {title}
          </h1>
        </div>
        <TableSignals myTurn={isMyTurn} />
      </section>

      <section className="ff-felt" aria-label="Meja permainan">
        <div className="ff-seats">
          {opponents.map((player) => (
            <div
              key={player.id}
              className="ff-seat"
              data-active={player.isCurrentTurn}
              title={player.nickname}
            >
              <span className="ff-avatar" style={{ backgroundColor: player.avatarColor }}>
                {player.initials}
              </span>
              <div className="min-w-0">
                <strong>{player.nickname}</strong>
                <span className="ff-count">
                  <Layers3 size={13} />
                  {player.finishPlace ? '#' + player.finishPlace : player.cardCount}
                  {!player.isOnline
                    ? ' · Luring'
                    : player.isCurrentTurn
                      ? ' · Giliran'
                      : player.finishPlace
                        ? ' · Selesai'
                        : player.hasPassed
                          ? ' · Lewat'
                          : ''}
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="ff-center">
          {discarding ? (
            <>
              <div className="ff-threes">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} data-out={i < game.removedRank3Count}>
                    {i < game.removedRank3Count ? '✓' : '3'}
                  </span>
                ))}
              </div>
              <p className="ff-lead">
                {opener?.id === myPlayerId ? 'Kamu' : opener?.nickname} memegang 3♠
              </p>
              <small>Pemegang 3♠ membuka permainan</small>
            </>
          ) : active ? (
            <>
              <div className="ff-played">
                {active.cards.map((card) => (
                  <PlayingCard key={card.id} card={card} size="sm" />
                ))}
              </div>
              <p className="ff-lead">{active.label}</p>
              <small>
                oleh {game.lastPlay?.playerId === myPlayerId ? 'kamu' : game.lastPlay?.nickname}
              </small>
            </>
          ) : (
            <>
              <div className="ff-suits" aria-hidden="true">
                ♠ ♥ ♣ ♦
              </div>
              <p className="ff-lead">{isMyTurn ? 'Buka meja' : 'Meja kosong'}</p>
              <small>
                {autoLead && hand.length
                  ? 'Waktu habis → otomatis ' + hand[0].rank + SUIT_SYMBOLS[hand[0].suit]
                  : isMyTurn
                    ? 'Mainkan kombinasi pilihanmu'
                    : 'Menunggu kartu pertama'}
              </small>
            </>
          )}
        </div>
        <div className="ff-rail">
          {discarding
            ? 'Kartu 3 tidak perlu dilawan'
            : boomCount && isMyTurn
              ? boomCount + ' seri Boom untuk menang langsung'
              : game.trickNumber === 1
                ? '3♠ · ' + opener?.nickname
                : 'Putaran ' + game.trickNumber}
        </div>
      </section>

      <section className="ff-hand" aria-label="Kartu di tangan">
        <div className="ff-tools">
          <h2>
            Kartumu <span>{hand.length}</span>
          </h2>
          <button onClick={toggleSortOrder} disabled={!hand.length}>
            <ArrowUpDown size={15} />
            Urutkan
          </button>
          <button onClick={clearSelection} disabled={!selected || discarding}>
            <RotateCcw size={15} />
            Batal
          </button>
        </div>
        {hand.length ? (
          <div className="ff-cards" data-compact={hand.length > 12}>
            {hand.map((card) => {
              const chosen = discarding ? card.rank === '3' : selectedCardIds.includes(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  aria-label={card.rank + SUIT_SYMBOLS[card.suit]}
                  aria-pressed={chosen}
                  className="ff-card"
                  data-red={card.suit === 'D' || card.suit === 'H'}
                  disabled={discarding}
                  onClick={() => {
                    if (!chosen && selected >= selectionLimit) {
                      showToast(
                        'Maksimal ' + selectionLimit + ' kartu. Batalkan satu pilihan dulu.',
                        'info',
                      );
                      return;
                    }
                    toggleSelectCard(card.id);
                  }}
                >
                  <b>{card.rank}</b>
                  <span>{SUIT_SYMBOLS[card.suit]}</span>
                  {chosen && <Check className="ff-check" strokeWidth={3} size={15} />}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-center text-emerald-200 py-3">
            Peringkat {mePublic?.finishPlace} · Menonton sisa permainan
          </p>
        )}
        <div
          className="ff-guide"
          aria-live="polite"
          data-invalid={!!selected && !selectionEval.valid}
        >
          {guide}
        </div>
      </section>

      {hand.length > 0 && (
        <div className="ff-actions">
          {discarding ? (
            <button
              className="ff-primary grow"
              disabled={!threes.length || isPendingAction || !isConnected}
              onClick={discard}
            >
              {threes.length
                ? 'Buang semua 3 (' + threes.length + ')'
                : 'Menunggu semua kartu 3 dibuang'}
            </button>
          ) : (
            <>
              <button disabled={!canAct} onClick={handleHint}>
                <Lightbulb size={17} />
                Saran
              </button>
              <button disabled={!canPass || !canAct} onClick={handlePass}>
                Lewati
              </button>
              <button className="ff-primary" disabled={!canPlay || !canAct} onClick={handlePlay}>
                {isPendingAction
                  ? 'Mengirim…'
                  : 'Mainkan' + (selected ? ' (' + selected + ')' : '')}
                <ArrowRight size={17} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
