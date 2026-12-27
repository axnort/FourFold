'use client';

import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';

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

export function TableSignals({ myTurn }: { myTurn: boolean }) {
  const [muted, setMuted] = useState(() => localStorage.getItem('fourfold-muted') === '1');
  useEffect(() => {
    if (myTurn && !muted) chime();
  }, [myTurn, muted]);
  return (
    <button
      type="button"
      className="ff-sound"
      aria-label={muted ? 'Nyalakan suara giliran' : 'Matikan suara giliran'}
      title="Suara giliran"
      aria-pressed={!muted}
      onClick={() => {
        enableTableAudio();
        setMuted(!muted);
        localStorage.setItem('fourfold-muted', muted ? '0' : '1');
      }}
    >
      {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
    </button>
  );
}
