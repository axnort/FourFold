'use client';

import { AlertTriangle, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { useGameStore } from '@/stores/useGameStore';

export function ResultModal({
  onPlayAgain,
  onLeaveRoom,
}: {
  onPlayAgain: () => void;
  onLeaveRoom: () => void;
}) {
  const finished = useGameStore((s) => s.finishedModal);
  const myPlayerId = useGameStore((s) => s.session?.playerId);

  const isDisconnect = finished?.reason === 'playerDisconnected';
  const iWon = finished?.winnerId === myPlayerId && !isDisconnect;

  return (
    <AnimatePresence>
      {finished && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Game result"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="w-full max-w-md rounded-[14px] bg-[#1E2225] border border-[#353B3E] p-6 text-center"
          >
            {isDisconnect ? (
              <>
                <div className="mx-auto w-14 h-14 rounded-full bg-[#3A301B] border border-[#594726] flex items-center justify-center text-[#E6C16C] mb-3">
                  <AlertTriangle className="w-7 h-7" />
                </div>
                <h2 className="text-xl font-semibold text-[#F4F4EF]">Match Ended</h2>
                <p className="text-sm text-[#9CA3AF] mt-1">
                  {finished.disconnectedNickname} disconnected permanently. Everyone is returning to
                  the lobby without a winner.
                </p>
              </>
            ) : (
              <>
                <div className="relative mx-auto w-16 h-16 mb-3">
                  <div
                    className="w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold text-[#F4F4EF] border-2 border-[#4F966B]"
                    style={{ backgroundColor: finished.winnerAvatarColor || '#3E6B52' }}
                  >
                    {finished.winnerInitials || '?'}
                  </div>
                  <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#3E8059] border-2 border-[#1E2225] flex items-center justify-center text-[#F4F4EF]">
                    <Trophy className="w-3.5 h-3.5" />
                  </div>
                </div>
                <h2 className="text-xl font-semibold text-[#F4F4EF]">
                  {iWon ? 'You Won!' : `${finished.winnerNickname} Won!`}
                </h2>
                <p className="text-sm text-[#9CA3AF] mt-1">
                  {finished.reason === 'boom'
                    ? 'Menang langsung dengan Boom melawan Poker!'
                    : finished.standings.at(-1)?.nickname +
                      ' kalah dengan ' +
                      finished.standings.at(-1)?.cardCount +
                      ' kartu tersisa.'}
                </p>
              </>
            )}

            <div className="mt-5 rounded-[10px] bg-[#151719] border border-[#2C3135] divide-y divide-[#252A2E] text-left">
              {finished.standings.map((entry, idx) => (
                <div
                  key={entry.playerId}
                  className="flex items-center justify-between px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xs font-mono text-[#6B7280] w-4">
                      {finished.reason === 'boom' ? '' : idx + 1 + '.'}
                    </span>
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold text-[#F4F4EF] shrink-0"
                      style={{ backgroundColor: entry.avatarColor }}
                    >
                      {entry.initials}
                    </div>
                    <span className="text-sm text-[#F4F4EF] truncate">
                      {entry.playerId === myPlayerId ? 'You' : entry.nickname}
                    </span>
                    {finished.reason === 'winner' && entry.cardCount > 0 && (
                      <span className="text-xs text-red-300">Lost</span>
                    )}
                    {entry.isWinner && (
                      <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#1D3B2B] text-[#7DD3A2] font-semibold">
                        First
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#9CA3AF] font-medium shrink-0">
                    {entry.cardCount === 0
                      ? 'Empty hand'
                      : `${entry.cardCount} ${entry.cardCount === 1 ? 'card' : 'cards'} left`}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3 mt-6">
              <Button variant="secondary" className="flex-1" onClick={onLeaveRoom}>
                Leave Room
              </Button>
              <Button variant="primary" className="flex-1" onClick={onPlayAgain}>
                Play Again
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
