'use client';

import { ArrowRight, Check, Copy, Crown, Link2, LogOut, Users } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getSocket } from '@/lib/socket';
import { cn } from '@/lib/utils';
import { useGameStore } from '@/stores/useGameStore';

export function LobbyView({ onLeave }: { onLeave: () => void }) {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const showToast = useGameStore((s) => s.showToast);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [starting, setStarting] = useState(false);
  const [togglingReady, setTogglingReady] = useState(false);

  if (!room || !session) return null;

  const me = room.players.find((p) => p.id === session.playerId);
  const isHost = room.hostId === session.playerId;
  const needed = room.maxPlayers - room.players.length;
  const allReady = needed === 0 && room.players.every((p) => p.isOnline && p.isReady);

  const slots = Array.from({ length: room.maxPlayers }, (_, idx) => {
    return room.players.find((p) => p.seatIndex === idx) ?? null;
  });

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      showToast('Room code copied!', 'success');
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast('Copy failed. Code: ' + room.code, 'info');
    }
  };

  const copyInviteLink = async () => {
    const url = `${window.location.origin}/?code=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      showToast('Invite link copied!', 'success');
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      showToast('Copy failed. Share link: ' + url, 'info');
    }
  };

  const toggleReady = () => {
    if (!me || togglingReady) return;
    setTogglingReady(true);
    getSocket().emit(
      'room:ready',
      {
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
        ready: !me.isReady,
      },
      (res) => {
        setTogglingReady(false);
        if (!res?.ok) showToast(res?.error.message ?? 'Could not update status.', 'error');
      },
    );
  };

  const startGame = () => {
    if (!isHost || !allReady || starting) return;
    setStarting(true);
    getSocket().emit(
      'room:start',
      {
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
      },
      (res) => {
        setStarting(false);
        if (!res?.ok) showToast(res?.error.message ?? 'Could not start game.', 'error');
      },
    );
  };

  return (
    <div className="flex flex-col flex-1 rounded-[12px] bg-[#1B1E21] border border-[#2C3135] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#272C30]">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#D6B46C]">
            Lobi · Pertandingan bisa ditonton publik
          </p>
          <h1 className="text-2xl font-semibold text-[#F4F4EF] mt-0.5">
            {needed
              ? 'Menunggu ' + needed + ' pemain lagi'
              : allReady
                ? 'Semua pemain siap'
                : 'Menunggu pemain siap'}
          </h1>
        </div>
        <Badge variant="muted" className="py-1 px-3 text-xs">
          <Users className="w-3.5 h-3.5 text-[#7DD3A2]" />
          {room.players.length}/{room.maxPlayers} pemain
        </Badge>
      </div>

      {/* Share bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 my-5 rounded-[10px] bg-[#151719] border border-[#2C3135] p-3.5">
        <div className="flex items-center gap-3">
          <span className="text-xs text-[#9CA3AF]">Room code</span>
          <span className="font-mono text-lg font-bold tracking-[0.16em] text-[#F4F4EF]">
            {room.code}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={copyCode}>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            Copy Code
          </Button>
          <Button variant="secondary" size="sm" onClick={copyInviteLink}>
            {copiedLink ? (
              <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
            ) : (
              <Link2 className="w-3.5 h-3.5" />
            )}
            Copy Invite Link
          </Button>
        </div>
      </div>

      {/* 4 Player Slots */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 flex-1 content-start">
        {slots.map((player, idx) => (
          <div
            key={player ? player.id : `empty-${idx}`}
            className={cn(
              'flex items-center justify-between gap-3 rounded-[12px] border p-4 transition-colors',
              player
                ? 'bg-[#21262A] border-[#343B3F]'
                : 'bg-[#171A1D] border-dashed border-[#2F3539]',
            )}
          >
            {player ? (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-semibold text-[#F4F4EF]"
                      style={{ backgroundColor: player.avatarColor }}
                    >
                      {player.initials}
                    </div>
                    <span
                      className={cn(
                        'absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#21262A]',
                        player.isOnline ? 'bg-[#4ADE80]' : 'bg-[#D6B46C]',
                      )}
                      title={player.isOnline ? 'Online' : 'Reconnecting'}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-[#F4F4EF] truncate">
                        {player.id === session.playerId
                          ? `${player.nickname} (You)`
                          : player.nickname}
                      </span>
                      {player.isHost && (
                        <Crown className="w-3.5 h-3.5 text-[#E6C16C] shrink-0" aria-label="Host" />
                      )}
                    </div>
                    <p className="text-xs text-[#9CA3AF]">
                      {player.isOnline ? `Seat ${idx + 1} · Online` : `Seat ${idx + 1} · Offline`}
                    </p>
                  </div>
                </div>
                <Badge variant={player.isReady ? 'success' : 'muted'}>
                  {player.isReady ? 'Ready' : 'Not Ready'}
                </Badge>
              </>
            ) : (
              <div className="flex items-center gap-3 text-[#6B7280]">
                <div className="w-11 h-11 rounded-full border border-dashed border-[#3A4145] flex items-center justify-center text-xs">
                  {idx + 1}
                </div>
                <span className="text-sm">Open seat</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Rules summary note */}
      <p className="text-xs text-[#9CA3AF] mt-5">
        Buang semua 3 bersama · Pemegang 3♠ mulai · Wajib 4 pemain · 20 detik per giliran
      </p>

      {/* Bottom controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-4 border-t border-[#272C30]">
        <Button variant="ghost" size="sm" onClick={onLeave}>
          <LogOut className="w-4 h-4" />
          Leave Room
        </Button>

        <div className="flex items-center gap-2.5">
          {!isHost ? (
            <Button
              variant={me?.isReady ? 'secondary' : 'primary'}
              onClick={toggleReady}
              disabled={togglingReady}
            >
              {me?.isReady ? 'Cancel Ready' : "I'm Ready"}
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={toggleReady} disabled={togglingReady}>
                {me?.isReady ? 'Ready ✓' : 'Set Ready'}
              </Button>
              <Button onClick={startGame} disabled={!allReady || starting}>
                {starting ? 'Starting...' : 'Start Game'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      {isHost && !allReady && (
        <p className="text-right text-xs text-[#9CA3AF] mt-2">
          {needed
            ? 'Lobi terbuka di beranda. Kamu juga bisa membagikan kode room.'
            : 'Keempat pemain harus terhubung dan siap.'}
        </p>
      )}
    </div>
  );
}
