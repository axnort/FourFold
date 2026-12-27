'use client';

import { RoomChat } from '@/chat/RoomChat';
import { CHAT_MAX_HISTORY, type ChatMessage, type RoomPublicState } from '@card-room/shared';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Eye } from 'lucide-react';
import { PlayingCard } from '@/cards/PlayingCard';
import { Button } from '@/components/ui/button';
import { visitorAuth, type GameSocket } from '@/lib/socket';
import { SOCKET_URL, cn } from '@/lib/utils';

export function WatchRoom({
  code,
  gameId,
  onExit,
}: {
  code: string;
  gameId?: string;
  onExit: () => void;
}) {
  const [chatSocket, setChatSocket] = useState<GameSocket>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [notice, setNotice] = useState('Connecting…');
  useEffect(() => {
    const socket: GameSocket = io(SOCKET_URL, {
      forceNew: true,
      auth: visitorAuth(),
      transports: ['websocket', 'polling'],
    });
    setChatSocket(socket);
    socket.on('chat:history', setMessages);
    socket.on('chat:message', (msg) =>
      setMessages((prev) => [...prev, msg].slice(-CHAT_MAX_HISTORY)),
    );
    socket.on('connect', () => {
      socket.timeout(8000).emit('room:watch', gameId ? { gameId } : code, (error, res) => {
        if (error) return setNotice('No response. Leave and try again.');
        if (!res.ok) return setNotice(res.error.message);
        setRoom(res.data);
        setNotice('');
      });
    });
    socket.on('room:updated', setRoom);
    socket.on('disconnect', () => setNotice('Reconnecting…'));
    socket.on('connect_error', () => setNotice('Reconnecting…'));
    socket.on('room:closed', ({ reason }) => {
      setRoom(null);
      setNotice(reason);
    });
    return () => {
      socket.disconnect();
    };
  }, [code, gameId]);
  const game = room?.game;
  const turn = game?.players.find((p) => p.isCurrentTurn);
  const result = game?.finished;
  return (
    <main className="min-h-screen bg-[#151719] text-stone-100 p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-5">
        <header className="flex items-center justify-between">
          <div>
            <p className="flex items-center gap-2 text-emerald-300 text-xs uppercase tracking-widest">
              <Eye size={16} /> Spectator
            </p>
            <h1 className="text-xl font-bold mt-1">
              {gameId ? 'Pertandingan langsung' : 'Room ' + code}
            </h1>
          </div>
          <Button variant="secondary" onClick={onExit}>
            Kembali
          </Button>
        </header>
        {notice ? (
          <p role="status">{notice}</p>
        ) : (
          room && (
            <>
              <section className="rounded-3xl bg-[#194C38] border-4 border-[#34473D] text-center px-3 py-9 space-y-5">
                {game && (
                  <p className="text-amber-200">
                    Pemegang 3♠ ·{' '}
                    {game.players.find((p) => p.id === game.openingPlayerId)?.nickname}
                  </p>
                )}
                <h2 className="text-xl font-semibold" aria-live="polite">
                  {result
                    ? 'Round over'
                    : game?.discardingThrees
                      ? 'Buang 3 bersama · ' + game.removedRank3Count + '/4'
                      : turn
                        ? turn.nickname + ' to play'
                        : 'Menunggu host memulai · ' + room.players.length + '/4 pemain'}
                </h2>
                {game && !result && (
                  <>
                    <div className="flex justify-center flex-wrap gap-1">
                      {game.activeCombination?.cards.map((card) => (
                        <PlayingCard key={card.id} card={card} size="sm" />
                      )) ??
                        (game.discardingThrees ? 'Menunggu semua kartu 3 dibuang' : 'Meja kosong')}
                    </div>
                    <p className="text-sm text-emerald-100">
                      Trick {game.trickNumber} · {game.lastActionNote}
                    </p>
                  </>
                )}
                {result && (
                  <ol className="space-y-2">
                    {result.standings.map((p, i) => (
                      <li key={p.playerId}>
                        {result.reason === 'boom'
                          ? p.isWinner
                            ? '🏆 Menang dengan Boom · '
                            : ''
                          : '#' + (i + 1) + ' '}
                        {p.nickname} {result.reason === 'winner' && p.cardCount > 0 && '· Lost'}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
              <div className="grid grid-cols-2 gap-3">
                {(game?.players ?? room.players).map((p) => (
                  <div
                    key={p.id}
                    className={cn(
                      'rounded-xl p-4 border bg-[#1B1E21]',
                      turn?.id === p.id ? 'border-emerald-400' : 'border-[#34393E]',
                    )}
                  >
                    <p className="font-semibold truncate">{p.nickname}</p>
                    <p className="text-sm text-stone-300">
                      {'cardCount' in p
                        ? p.finishPlace
                          ? 'Finished #' + p.finishPlace
                          : p.cardCount + ' cards' + (p.hasPassed ? ' · Passed' : '')
                        : p.isReady
                          ? 'Ready'
                          : 'Waiting'}
                    </p>
                  </div>
                ))}
              </div>
              {chatSocket && (
                <div className="h-64">
                  <RoomChat audience={{ socket: chatSocket, messages }} />
                </div>
              )}
              <p className="text-sm text-center text-stone-400">
                Chat bersama pemain dan penonton. Kartu di tangan tetap privat.
              </p>
            </>
          )
        )}
      </div>
    </main>
  );
}
