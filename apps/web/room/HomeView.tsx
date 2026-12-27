'use client';

import { WatchRoom } from './WatchRoom';
import {
  ROOM_CODE_LENGTH,
  type StreakBoard,
  type LiveTable,
  type PublicLobby,
} from '@card-room/shared';
import {
  ArrowRight,
  DoorOpen,
  HelpCircle,
  Plus,
  ShieldCheck,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getSocket } from '@/lib/socket';
import { APP_TITLE, cn, saveSession } from '@/lib/utils';
import { useGameStore } from '@/stores/useGameStore';

function HeroCardsIllustration() {
  return (
    <div className="relative flex items-center justify-center w-64 h-36 mx-auto select-none">
      {/* Subtle oval & dashed rings matching Figma */}
      <svg
        viewBox="0 0 280 140"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <ellipse
          cx="140"
          cy="78"
          rx="118"
          ry="40"
          fill="none"
          stroke="#2E4A3C"
          strokeWidth="1"
          strokeDasharray="4 6"
          opacity="0.7"
        />
        <ellipse
          cx="140"
          cy="78"
          rx="86"
          ry="28"
          fill="none"
          stroke="#3E6B52"
          strokeWidth="1"
          opacity="0.55"
        />
        <text x="36" y="42" fill="#4D7A62" fontSize="14">
          +
        </text>
        <text x="234" y="48" fill="#4D7A62" fontSize="14">
          +
        </text>
        <text x="220" y="108" fill="#4D7A62" fontSize="12">
          +
        </text>
        <circle cx="52" cy="96" r="2.2" fill="#4ADE80" opacity="0.6" />
        <circle cx="246" cy="84" r="2" fill="#4ADE80" opacity="0.5" />
      </svg>

      {/* Back green card */}
      <motion.div
        initial={{ rotate: 10, y: 6, opacity: 0 }}
        animate={{ rotate: 12, y: 0, opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="absolute translate-x-7 -translate-y-1 w-[74px] h-[106px] rounded-[10px] bg-[#1E4433] border border-[#3E6A56] flex items-center justify-center"
      >
        <div className="w-[58px] h-[90px] rounded-[7px] border border-[#335C49] flex items-center justify-center">
          <div className="w-7 h-7 border border-[#4E8068] rotate-45" />
        </div>
      </motion.div>

      {/* Front crisp white Ace of Spades card */}
      <motion.div
        initial={{ rotate: -10, y: 10, opacity: 0 }}
        animate={{ rotate: -8, y: 0, opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.08 }}
        className="relative -translate-x-5 -translate-y-2 w-[78px] h-[112px] rounded-[10px] bg-[#FAFAF5] border border-[#DEDED6] text-[#202124] p-2 flex flex-col justify-between"
      >
        <span className="text-sm font-bold leading-none">A</span>
        <span className="text-3xl leading-none text-center">♠</span>
        <span className="text-sm font-bold leading-none self-end rotate-180">A</span>
      </motion.div>
    </div>
  );
}

export function HomeView({ initialRoomCode }: { initialRoomCode?: string }) {
  const connectionState = useGameStore((s) => s.connectionState);
  const setSession = useGameStore((s) => s.setSession);
  const setRoom = useGameStore((s) => s.setRoom);
  const setChatMessages = useGameStore((s) => s.setChatMessages);
  const setHowToPlayOpen = useGameStore((s) => s.setHowToPlayOpen);

  const [board, setBoard] = useState<StreakBoard>();
  const [online, setOnline] = useState<number>();
  const [live, setLive] = useState<LiveTable[]>([]);
  const [gameId, setGameId] = useState<string>();
  const [lobbies, setLobbies] = useState<PublicLobby[]>([]);
  const [selected, setSelected] = useState<PublicLobby>();
  const [watchCode, setWatchCode] = useState<string>();
  const [watching, setWatching] = useState(false);
  const [mode, setMode] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [nickname, setNickname] = useState('');
  const [roomCode, setRoomCode] = useState(initialRoomCode?.toUpperCase() ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialRoomCode) {
      setMode('join');
      setRoomCode(initialRoomCode.toUpperCase().slice(0, ROOM_CODE_LENGTH));
    }
  }, [initialRoomCode]);

  useEffect(() => {
    if (watching || connectionState !== 'connected') return;
    const refresh = () => {
      if (document.hidden) return;
      const socket = getSocket();
      if (!socket.connected) return;
      socket.timeout(4000).emit('streaks:list', (err, result) => {
        if (!err) setBoard(result);
      });
      socket.timeout(4000).emit('presence:count', (err, count) => {
        setOnline(err ? undefined : count);
      });
      socket.timeout(4000).emit('room:listLive', (err, games) => {
        if (!err) setLive(games);
      });
      socket.timeout(4000).emit('room:listLobbies', (err, tables) => {
        if (!err) setLobbies(tables);
      });
    };
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [watching, connectionState]);
  const tables = [
    ...lobbies,
    ...live.map((game) => ({
      gameId: game.gameId,
      host: game.names[0],
      count: game.names.length,
      capacity: 4,
      round: game.round,
    })),
  ];
  const selectedLobby = lobbies.find((l) => l.code === selected?.code);
  const available = selectedLobby && selectedLobby.count < selectedLobby.capacity;
  if (watching)
    return (
      <WatchRoom
        gameId={gameId}
        code={watchCode ?? roomCode}
        onExit={() => {
          setGameId(undefined);
          setWatchCode(undefined);
          setWatching(false);
        }}
      />
    );

  const handleSubmit = (e: FormEvent, lobby?: PublicLobby) => {
    e.preventDefault();
    setError(null);

    const trimmedName = nickname.trim();
    if (!trimmedName) {
      setError('Please enter your display name.');
      return;
    }

    if (connectionState !== 'connected') {
      setError('Still connecting to the game server. Please wait a moment.');
      return;
    }

    const socket = getSocket();
    setSubmitting(true);

    if (!lobby && mode === 'create') {
      socket.emit('room:create', { nickname: trimmedName }, (res) => {
        setSubmitting(false);
        if (res?.ok) {
          saveSession(res.data.session);
          setSession(res.data.session);
          setRoom(res.data.room);
          setChatMessages(res.data.chatHistory);
        } else {
          setError(res?.error.message ?? 'Could not create room.');
        }
      });
    } else {
      const normalizedCode = lobby?.code ?? roomCode.trim().toUpperCase();
      if (normalizedCode.length !== ROOM_CODE_LENGTH) {
        setSubmitting(false);
        setError(`Enter a valid ${ROOM_CODE_LENGTH}-character room code.`);
        return;
      }
      socket.emit('room:join', { roomCode: normalizedCode, nickname: trimmedName }, (res) => {
        setSubmitting(false);
        if (res?.ok) {
          saveSession(res.data.session);
          setSession(res.data.session);
          setRoom(res.data.room);
          setChatMessages(res.data.chatHistory);
        } else {
          setError(
            res?.error.code === 'ROOM_FULL'
              ? 'Kursi sudah penuh. Pilih lobi lain atau tonton.'
              : (res?.error.message ?? 'Gagal masuk lobi.'),
          );
        }
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#151719] text-[#F4F4EF]">
      {/* Top Navbar matching Figma */}
      <header className="h-16 border-b border-[#23272B] px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[8px] bg-[#1D3B2B] border border-[#2F5B43] flex items-center justify-center text-[#7DD3A2] text-sm">
            ♠
          </div>
          <span className="text-[17px] font-bold tracking-tight">
            {APP_TITLE}
            <span className="text-[#4ADE80]">.</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div
            title="Pengunjung online"
            className="flex items-center gap-1.5 text-sm font-semibold tabular-nums text-stone-200"
          >
            <span
              className={cn(
                'w-2 h-2 rounded-full',
                connectionState === 'connected'
                  ? 'bg-[#4ADE80]'
                  : connectionState === 'reconnecting'
                    ? 'bg-[#E6C16C]'
                    : 'bg-[#D65A5A]',
              )}
            />
            <span>{connectionState === 'connected' ? (online ?? '…') : '–'}</span>
            <span className="sr-only">pengunjung online</span>
          </div>
          <button
            type="button"
            onClick={() => setHowToPlayOpen(true)}
            className="flex items-center gap-1.5 text-sm text-[#B8BEC6] hover:text-[#F4F4EF] transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
            <span>Cara Bermain</span>
          </button>
        </div>
      </header>

      {/* Hero Center */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8 sm:py-12">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1B2B23] border border-[#2D4B3B] text-[11px] font-semibold tracking-[0.14em] text-[#7DD3A2] uppercase mb-4">
          <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
          Multiplayer · Tonton langsung
        </div>

        <HeroCardsIllustration />

        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-center mt-2">
          Play Cards <span className="text-[#9AC5A8]">with Friends</span>
        </h1>
        <p className="text-[#9CA3AF] text-sm sm:text-base text-center mt-2.5 max-w-md">
          Pilih lobi untuk main atau menonton tanpa kode. Semua lobi terbuka untuk umum.
        </p>

        {connectionState === 'connected' && (
          <section className="w-full max-w-[440px] mt-5 rounded-xl border border-[#315340] bg-[#192820] p-4">
            <h2 className="font-semibold text-emerald-200 flex items-center gap-2">
              <Users size={17} /> Lobi · {tables.length}
            </h2>
            {!tables.length && (
              <p className="mt-1 text-sm text-stone-300">
                Belum ada lobi. Buat room agar pemain lain bisa bergabung.
              </p>
            )}
            <div className="max-h-72 overflow-y-auto divide-y divide-white/10">
              {tables.map((l) => (
                <div
                  key={'gameId' in l ? l.gameId : l.code}
                  className="flex items-center gap-2 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-sm">{l.host}</p>
                    <p className="text-xs text-stone-300">
                      {l.count}/{l.capacity} {'gameId' in l ? '· Ronde ' + l.round : 'pemain'}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    className="px-3"
                    disabled={submitting}
                    onClick={() => {
                      if ('gameId' in l) setGameId(l.gameId);
                      else setWatchCode(l.code);
                      setWatching(true);
                    }}
                  >
                    Tonton
                  </Button>
                  <Button
                    className="px-3"
                    disabled={submitting || 'gameId' in l || l.count >= l.capacity}
                    onClick={() => {
                      setError(null);
                      if ('code' in l) setSelected(l);
                    }}
                  >
                    {'gameId' in l || l.count >= l.capacity ? 'Penuh' : 'Main'}
                  </Button>
                </div>
              ))}
            </div>
            {selected && (
              <form
                onSubmit={(e) => handleSubmit(e, selected)}
                className="pt-3 border-t border-white/10 space-y-2"
              >
                <label htmlFor="lobby-name" className="block text-sm break-words">
                  {available
                    ? 'Main di lobi ' + selectedLobby.host
                    : 'Lobi sudah penuh atau ditutup. Pilih lobi lain.'}
                </label>
                <Input
                  key={selected.code}
                  id="lobby-name"
                  autoFocus
                  required
                  maxLength={18}
                  placeholder="Nama kamu"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                />
                {error && (
                  <p role="alert" className="text-sm text-red-300">
                    {error}
                  </p>
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={submitting}
                    onClick={() => {
                      setSelected(undefined);
                      setError(null);
                    }}
                  >
                    Batal
                  </Button>
                  <Button
                    className="flex-1"
                    type="submit"
                    disabled={!available || submitting || !nickname.trim()}
                  >
                    Gabung
                  </Button>
                </div>
              </form>
            )}
          </section>
        )}
        {/* Form Card matching Figma */}
        <div className="w-full max-w-[440px] mt-7 rounded-[14px] bg-[#1C2023] border border-[#2F3539] p-5">
          {/* Segmented Toggle */}
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-[#151719] border border-[#272C30] mb-5"
            role="tablist"
            aria-label="Room action"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'create'}
              onClick={() => {
                setMode('create');
                setError(null);
              }}
              className={cn(
                'flex items-center justify-center gap-1.5 h-9 rounded-[8px] text-sm font-medium transition-colors cursor-pointer',
                mode === 'create'
                  ? 'bg-[#2B3135] text-[#F4F4EF] border border-[#3C4449]'
                  : 'text-[#9CA3AF] hover:text-[#F4F4EF]',
              )}
            >
              <Plus className="w-4 h-4" />
              Create Room
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'join'}
              onClick={() => {
                setMode('join');
                setError(null);
              }}
              className={cn(
                'flex items-center justify-center gap-1.5 h-9 rounded-[8px] text-sm font-medium transition-colors cursor-pointer',
                mode === 'join'
                  ? 'bg-[#2B3135] text-[#F4F4EF] border border-[#3C4449]'
                  : 'text-[#9CA3AF] hover:text-[#F4F4EF]',
              )}
            >
              <DoorOpen className="w-4 h-4" />
              Join Room
            </button>
          </div>

          <form
            onSubmit={(e) => {
              setSelected(undefined);
              handleSubmit(e);
            }}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="display-name-input"
                className="block text-sm font-medium text-[#F4F4EF] mb-1.5"
              >
                Display name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="display-name-input"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder={mode === 'join' ? 'Optional for spectators' : 'e.g. Alex'}
                  maxLength={18}
                  className="pl-10"
                  autoComplete="nickname"
                />
              </div>
            </div>

            {mode === 'join' && (
              <div>
                <label
                  htmlFor="room-code-input"
                  className="block text-sm font-medium text-[#F4F4EF] mb-1.5"
                >
                  Room code
                </label>
                <Input
                  id="room-code-input"
                  value={roomCode}
                  onChange={(e) =>
                    setRoomCode(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, ROOM_CODE_LENGTH),
                    )
                  }
                  placeholder="ABC123"
                  className="font-mono tracking-[0.18em] uppercase"
                  autoComplete="off"
                />
              </div>
            )}

            {error && !selected && (
              <p
                role="alert"
                className="text-xs text-[#F08C8C] bg-[#3A2224] border border-[#5E3235] rounded-[8px] px-3 py-2"
              >
                {error}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={submitting || connectionState !== 'connected'}
            >
              {submitting
                ? mode === 'create'
                  ? 'Creating...'
                  : 'Joining...'
                : mode === 'create'
                  ? 'Create Room'
                  : 'Join Room'}
              <ArrowRight className="w-4 h-4" />
            </Button>
            {mode === 'join' && (
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                disabled={submitting || roomCode.length !== ROOM_CODE_LENGTH}
                onClick={() => setWatching(true)}
              >
                Watch as spectator
              </Button>
            )}
          </form>
        </div>

        {/* Metadata row matching Figma */}
        <div className="flex flex-wrap items-center justify-center gap-5 mt-5 text-xs text-[#9CA3AF]">
          <span className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            Wajib 4 pemain
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            No stakes. No sign-up.
          </span>
        </div>
        {connectionState === 'connected' && board && (
          <section className="mt-4 w-full max-w-[440px] rounded-xl border border-[#383831] bg-[#1c2023] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold text-[#f1cf80]">
                <Trophy size={17} />
                Leaderboard Streak
              </h2>
              <span className="text-xs text-stone-300 tabular-nums">
                Kamu · {board.mine?.current ?? 0}×
              </span>
            </div>
            {board.leaders.length ? (
              <ol className="mt-2 max-h-48 divide-y divide-white/10 overflow-y-auto">
                {board.leaders.map((entry, index) => (
                  <li key={index} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-5 text-center text-stone-400">{index + 1}</span>
                    <span className="flex-1 truncate">{entry.name}</span>
                    <strong className="text-amber-200 tabular-nums">{entry.current}×</strong>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-stone-300">
                Belum ada streak. Habiskan kartumu untuk masuk!
              </p>
            )}
            <p className="mt-2 text-xs leading-5 text-stone-400">
              Tiga pemain yang menghabiskan kartu mendapat +1. Streak berakhir saat kalah atau
              offline selama 3 menit.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
