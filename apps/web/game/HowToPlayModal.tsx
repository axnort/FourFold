'use client';

import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { PlayingCard } from '@/cards/PlayingCard';
import { Button } from '@/components/ui/button';
import { useGameStore } from '@/stores/useGameStore';

export function HowToPlayModal() {
  const isOpen = useGameStore((s) => s.isHowToPlayOpen);
  const setOpen = useGameStore((s) => s.setHowToPlayOpen);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="How to Play"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-[14px] bg-[#1E2225] border border-[#353B3E] p-5 sm:p-6 text-[#F4F4EF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#2C3135]">
              <div>
                <h2 className="text-lg font-semibold">How to Play</h2>
                <p className="text-xs text-[#9CA3AF]">
                  Big Two / Capsa Banting–inspired card shedding for 2–4 friends
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close How to Play"
                className="p-1.5 rounded-[8px] text-[#9CA3AF] hover:text-[#F4F4EF] hover:bg-[#2A2F33] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5 pt-4 text-sm text-[#D6DAE0]">
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7DD3A2] mb-1.5">
                  Objective & Opening
                </h3>
                <p>
                  Be the first player to empty your hand. A standard 52-card deck is dealt evenly
                  (13 each for 4 players, 17 for 3 with 1 unused card guaranteed not to be 3♠, 26 for
                  2). The player who originally received <strong className="text-[#F4F4EF]">3♠</strong>{' '}
                  opens the first trick. Before play begins, all rank-3 cards are removed
                  permanently from every hand.
                </p>
              </section>

              <section className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-[10px] bg-[#151719] border border-[#2C3135] p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7DD3A2] mb-1.5">
                    Rank Order (Weak → Strong)
                  </h3>
                  <p className="font-mono text-xs text-[#F4F4EF] tracking-wide">
                    3 &lt; 4 &lt; 5 &lt; 6 &lt; 7 &lt; 8 &lt; 9 &lt; 10 &lt; J &lt; Q &lt; K &lt; A
                    &lt; 2
                  </p>
                  <p className="text-xs text-[#9CA3AF] mt-1.5">
                    Rank always takes priority over suit. <strong className="text-[#F4F4EF]">2♠</strong>{' '}
                    is the strongest single card.
                  </p>
                </div>

                <div className="rounded-[10px] bg-[#151719] border border-[#2C3135] p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7DD3A2] mb-1.5">
                    Suit Order (Weak → Strong)
                  </h3>
                  <p className="text-xs text-[#F4F4EF] space-x-2">
                    <span className="text-[#C94444]">♦ Bata</span>
                    <span className="text-[#9CA3AF]">&lt;</span>
                    <span>♣ Keriting</span>
                    <span className="text-[#9CA3AF]">&lt;</span>
                    <span className="text-[#C94444]">♥ Love Merah</span>
                    <span className="text-[#9CA3AF]">&lt;</span>
                    <span>♠ Love Hitam</span>
                  </p>
                </div>
              </section>

              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7DD3A2] mb-2">
                  Valid Combinations
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-[10px] bg-[#151719] border border-[#2C3135] p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-[#F4F4EF]">Single</span>
                      <span className="text-[11px] text-[#9CA3AF]">Rank, then suit</span>
                    </div>
                    <div className="flex gap-1.5">
                      <PlayingCard card={{ id: '4D', rank: '4', suit: 'D' }} size="xs" />
                      <PlayingCard card={{ id: '2S', rank: '2', suit: 'S' }} size="xs" />
                    </div>
                  </div>

                  <div className="rounded-[10px] bg-[#151719] border border-[#2C3135] p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-[#F4F4EF]">Double</span>
                      <span className="text-[11px] text-[#9CA3AF]">2 same rank</span>
                    </div>
                    <div className="flex gap-1.5">
                      <PlayingCard card={{ id: '5H', rank: '5', suit: 'H' }} size="xs" />
                      <PlayingCard card={{ id: '5S', rank: '5', suit: 'S' }} size="xs" />
                    </div>
                  </div>

                  <div className="rounded-[10px] bg-[#151719] border border-[#2C3135] p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-[#F4F4EF]">Triple</span>
                      <span className="text-[11px] text-[#9CA3AF]">3 same rank</span>
                    </div>
                    <div className="flex gap-1.5">
                      <PlayingCard card={{ id: '8D', rank: '8', suit: 'D' }} size="xs" />
                      <PlayingCard card={{ id: '8C', rank: '8', suit: 'C' }} size="xs" />
                      <PlayingCard card={{ id: '8S', rank: '8', suit: 'S' }} size="xs" />
                    </div>
                  </div>

                  <div className="rounded-[10px] bg-[#151719] border border-[#2C3135] p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-[#F4F4EF]">Full House</span>
                      <span className="text-[11px] text-[#9CA3AF]">Triple + pair</span>
                    </div>
                    <div className="flex gap-1">
                      <PlayingCard card={{ id: '6D', rank: '6', suit: 'D' }} size="xs" />
                      <PlayingCard card={{ id: '6C', rank: '6', suit: 'C' }} size="xs" />
                      <PlayingCard card={{ id: '6H', rank: '6', suit: 'H' }} size="xs" />
                      <PlayingCard card={{ id: '4S', rank: '4', suit: 'S' }} size="xs" />
                      <PlayingCard card={{ id: '4D', rank: '4', suit: 'D' }} size="xs" />
                    </div>
                  </div>

                  <div className="rounded-[10px] bg-[#151719] border border-[#2C3135] p-3 sm:col-span-2">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-[#F4F4EF]">Straight (Urutan)</span>
                      <span className="text-[11px] text-[#9CA3AF]">
                        5+ consecutive ranks (no 2, no wraparound, equal length only)
                      </span>
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      <PlayingCard card={{ id: '4D', rank: '4', suit: 'D' }} size="xs" />
                      <PlayingCard card={{ id: '5S', rank: '5', suit: 'S' }} size="xs" />
                      <PlayingCard card={{ id: '6H', rank: '6', suit: 'H' }} size="xs" />
                      <PlayingCard card={{ id: '7C', rank: '7', suit: 'C' }} size="xs" />
                      <PlayingCard card={{ id: '8S', rank: '8', suit: 'S' }} size="xs" />
                    </div>
                  </div>

                  <div className="rounded-[10px] bg-[#1D2D25] border border-[#325742] p-3 sm:col-span-2">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-[#7DD3A2]">Boom (Bomb)</span>
                      <span className="text-[11px] text-[#B7E4C7]">4 of a kind</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex gap-1">
                        <PlayingCard card={{ id: 'QD', rank: 'Q', suit: 'D' }} size="xs" />
                        <PlayingCard card={{ id: 'QC', rank: 'Q', suit: 'C' }} size="xs" />
                        <PlayingCard card={{ id: 'QH', rank: 'Q', suit: 'H' }} size="xs" />
                        <PlayingCard card={{ id: 'QS', rank: 'Q', suit: 'S' }} size="xs" />
                      </div>
                      <p className="text-xs text-[#D6DAE0] flex-1 min-w-[200px]">
                        May open a trick, beat <strong className="text-[#F4F4EF]">any single 2</strong>{' '}
                        (including 2♠), or beat a lower Boom. Cannot beat a single below 2, Double,
                        Triple, Full House, or Straight. Only a higher Boom can beat an active Boom.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7DD3A2] mb-1.5">
                  Turns, Passing & Timers
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-xs text-[#D6DAE0]">
                  <li>Play moves clockwise. Match the active combination type with a stronger play, or Pass.</li>
                  <li>Passing does not eliminate you from the trick. If everyone else passes, the table clears and the last successful player leads a new trick.</li>
                  <li>You cannot pass when leading a new trick.</li>
                  <li>Each turn has a 30-second server timer: timeout auto-passes when responding, or auto-plays your lowest single when leading.</li>
                </ul>
              </section>
            </div>

            <div className="pt-5 flex justify-end">
              <Button onClick={() => setOpen(false)}>Got it</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
