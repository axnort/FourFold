'use client';

import { TABLE_EMOTES, type GamePublicState } from '@card-room/shared';
import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getSocket, type GameSocket } from '@/lib/socket';

let audio: AudioContext | undefined;

export function enableTableAudio() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume().catch(() => {});
}

function chime() {
  if (!audio || audio.state !== 'running') return;
  for (const [offset, frequency] of [
    [0, 660],
    [0.13, 880],
  ]) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime + offset;
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.12, start + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.34);
  }
}

export function TableSignals({
  game,
  myTurn,
  spectator,
}: {
  game: GamePublicState;
  myTurn: boolean;
  spectator?: GameSocket;
}) {
  const [muted, setMuted] = useState(() => localStorage.getItem('fourfold-muted') === '1');
  const [reaction, setReaction] = useState<{ playerId: string; text: string } | null>(null);
  const [cooldown, setCooldown] = useState(false);
  const socket = spectator ?? getSocket();
  useEffect(() => {
    if (myTurn && !muted) chime();
  }, [myTurn, muted, game.gameId]);
  useEffect(() => {
    socket.on('game:emote', setReaction);
    return () => {
      socket.off('game:emote', setReaction);
    };
  }, [socket]);
  useEffect(() => {
    if (!reaction) return;
    const timer = setTimeout(() => setReaction(null), 2400);
    return () => clearTimeout(timer);
  }, [reaction]);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(false), 2600);
    return () => clearTimeout(timer);
  }, [cooldown]);
  const sender = game.players.find((p) => p.id === reaction?.playerId);
  return (
    <>
      {!spectator && (
        <div className="flex items-center gap-2 min-w-0 py-1">
          <button
            type="button"
            aria-label={muted ? 'Nyalakan suara giliran' : 'Matikan suara giliran'}
            title="Suara giliran"
            aria-pressed={!muted}
            className="p-2 rounded-lg bg-[#262C30] text-emerald-200 cursor-pointer"
            onClick={() => {
              enableTableAudio();
              setMuted(!muted);
              localStorage.setItem('fourfold-muted', muted ? '0' : '1');
            }}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <div className="flex gap-1 overflow-x-auto">
            {TABLE_EMOTES.map((text, index) => (
              <button
                key={text}
                type="button"
                title={text}
                aria-label={text}
                className="shrink-0 px-2 py-1 rounded-full bg-[#262C30] hover:bg-[#365443] cursor-pointer disabled:opacity-40 text-lg"
                disabled={cooldown}
                onClick={() => {
                  socket.volatile.emit('game:emote', index);
                  setCooldown(true);
                }}
              >
                {text.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      )}
      {reaction && sender && (
        <div
          role="status"
          className="fixed pointer-events-none z-40 top-16 left-1/2 -translate-x-1/2 rounded-full px-5 py-3 bg-[#fff1c1] text-stone-900 font-semibold shadow-xl whitespace-nowrap max-w-[95vw] truncate"
        >
          {sender.nickname} · {reaction.text}
        </div>
      )}
    </>
  );
}
