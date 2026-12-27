'use client';

import { Check, Copy, HelpCircle, LogOut, MessageCircle, Wifi, WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { enableTableAudio } from '@/game/TableSignals';
import { useEffect, useState } from 'react';
import { RoomChat } from '@/chat/RoomChat';
import { GameTable } from '@/game/GameTable';
import { HowToPlayModal } from '@/game/HowToPlayModal';
import { LobbyView } from '@/game/LobbyView';
import { ResultModal } from '@/game/ResultModal';
import { useSocketConnection } from '@/hooks/useSocketConnection';
import { getSocket } from '@/lib/socket';
import { APP_TITLE, clearSession } from '@/lib/utils';
import { useGameStore } from '@/stores/useGameStore';
import { HomeView } from './HomeView';

export function CardRoomApp({ initialRoomCode }: { initialRoomCode?: string }) {
  useSocketConnection();
  useEffect(() => {
    window.addEventListener('click', enableTableAudio);
    window.addEventListener('keydown', enableTableAudio);
    return () => {
      window.removeEventListener('click', enableTableAudio);
      window.removeEventListener('keydown', enableTableAudio);
    };
  }, []);

  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const connectionState = useGameStore((s) => s.connectionState);
  const latencyMs = useGameStore((s) => s.latencyMs);
  const unreadChatCount = useGameStore((s) => s.unreadChatCount);
  const resetUnreadChat = useGameStore((s) => s.resetUnreadChat);
  const toast = useGameStore((s) => s.toast);
  const reconnectingPlayerBanner = useGameStore((s) => s.reconnectingPlayerBanner);
  const resetRoomState = useGameStore((s) => s.resetRoomState);
  const showToast = useGameStore((s) => s.showToast);
  const setHowToPlayOpen = useGameStore((s) => s.setHowToPlayOpen);

  const [copiedCode, setCopiedCode] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  const playing = Boolean(room?.game && room.status !== 'lobby');
  const handleLeaveRoom = () => {
    if (session) {
      getSocket().emit('room:leave', {
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
      });
    }
    clearSession();
    resetRoomState();
  };

  const handlePlayAgain = () => {
    if (!session) return;
    getSocket().emit(
      'game:rematch',
      {
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
      },
      (res) => {
        if (!res?.ok) {
          showToast(res?.error.message ?? 'Could not return to lobby.', 'error');
        }
      },
    );
  };

  const copyRoomCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      showToast('Room code copied!', 'success');
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`Room code: ${room.code}`, 'info');
    }
  };

  return (
    <>
      {!room ? (
        <HomeView initialRoomCode={initialRoomCode} />
      ) : (
        <div
          className={
            playing
              ? 'ff-shell'
              : 'min-h-screen flex flex-col bg-[#151719] text-[#F4F4EF] overflow-x-hidden'
          }
        >
          {/* Top Bar matching Figma Game Screenshot */}
          <header className="h-14 border-b border-[#24292D] px-4 sm:px-6 flex items-center justify-between shrink-0 bg-[#151719]">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-[7px] bg-[#1D3B2B] border border-[#2F5B43] flex items-center justify-center text-[#7DD3A2] text-xs">
                ♠
              </div>
              <span className="hidden min-[400px]:inline text-[16px] font-bold tracking-tight">
                {APP_TITLE}
                <span className="text-[#4ADE80]">.</span>
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* Connection & Latency indicator */}
              <div
                className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#9CA3AF] px-2.5 py-1 rounded-full bg-[#1E2225] border border-[#2D3337]"
                title={`Connection: ${connectionState}`}
              >
                {connectionState === 'connected' ? (
                  <Wifi className="w-3 h-3 text-[#4ADE80]" />
                ) : (
                  <WifiOff className="w-3 h-3 text-[#E6C16C]" />
                )}
                <span>
                  {connectionState === 'connected'
                    ? latencyMs !== null
                      ? `${latencyMs}ms`
                      : 'Online'
                    : connectionState}
                </span>
              </div>

              {/* Room Code Copy Badge */}
              <button
                type="button"
                onClick={copyRoomCode}
                title="Copy room code"
                className="flex items-center gap-2 h-8 px-3 rounded-[8px] bg-[#1E2225] border border-[#303638] hover:border-[#454D51] text-xs font-mono font-semibold tracking-widest text-[#F4F4EF] cursor-pointer"
              >
                {room.code}
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#9CA3AF]" />
                )}
              </button>

              {/* Mobile chat toggle */}
              <button
                type="button"
                onClick={() => {
                  setMobileChatOpen(true);
                  resetUnreadChat();
                }}
                aria-label="Open chat"
                className="lg:hidden relative p-2 rounded-[8px] bg-[#1E2225] border border-[#303638] text-[#D6DAE0] cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#3E8059] text-[10px] font-bold flex items-center justify-center">
                    {unreadChatCount}
                  </span>
                )}
              </button>

              {playing && (
                <button
                  type="button"
                  aria-label="Cara Bermain"
                  onClick={() => setHowToPlayOpen(true)}
                  className="p-2 cursor-pointer text-stone-300"
                >
                  <HelpCircle size={18} />
                </button>
              )}
              {/* Leave button */}
              <button
                type="button"
                onClick={handleLeaveRoom}
                title="Leave room"
                aria-label="Leave room"
                className="p-2 rounded-[8px] text-[#9CA3AF] hover:text-[#F4F4EF] hover:bg-[#23272A] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Disconnect / Reconnect Banners */}
          {connectionState !== 'connected' && (
            <div className="bg-[#3A301B] border-b border-[#594726] px-4 py-2 text-center text-xs text-[#F3D89A]">
              {connectionState === 'reconnecting'
                ? 'Connection lost. Reconnecting to the game server...'
                : 'Disconnected from server. Attempting to reconnect...'}
            </div>
          )}
          {reconnectingPlayerBanner && connectionState === 'connected' && (
            <div className="bg-[#2B2619] border-b border-[#4A4027] px-4 py-2 text-center text-xs text-[#E6C16C]">
              {reconnectingPlayerBanner}
            </div>
          )}

          {/* Main Workspace */}
          <main className="flex-1 flex flex-col lg:flex-row gap-4 p-3 sm:p-5 max-w-[1520px] w-full mx-auto min-h-0">
            <div className="flex-1 flex flex-col min-w-0">
              {room.status === 'lobby' || !room.game ? (
                <LobbyView onLeave={handleLeaveRoom} />
              ) : (
                <GameTable />
              )}
            </div>

            {/* Desktop right chat panel */}
            <div className="hidden lg:flex lg:h-[calc(100vh-148px)] lg:sticky lg:top-4">
              <RoomChat />
            </div>
          </main>

          {/* Mobile Chat Drawer */}
          <AnimatePresence>
            {mobileChatOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 bg-black/60 flex items-end lg:hidden"
                onClick={() => setMobileChatOpen(false)}
              >
                <motion.div
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                  className="w-full"
                  onClick={(e) => e.stopPropagation()}
                >
                  <RoomChat mobileDrawer onCloseMobile={() => setMobileChatOpen(false)} />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer matching Figma */}
          {!playing && (
            <footer className="h-12 border-t border-[#23272B] px-4 sm:px-6 flex items-center justify-between text-xs text-[#7E8791] shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[#4E8068]">♠</span>
                <span>{APP_TITLE}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="hidden sm:inline">
                  A friendly game of cards. Nothing on the line.
                </span>
                <button
                  type="button"
                  onClick={() => setHowToPlayOpen(true)}
                  aria-label="Cara Bermain"
                  className="w-7 h-7 rounded-full border border-[#353B3E] hover:border-[#4F966B] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F4EF] cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
              </div>
            </footer>
          )}

          <ResultModal onPlayAgain={handlePlayAgain} onLeaveRoom={handleLeaveRoom} />
        </div>
      )}

      {/* Global Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed top-1 left-1/2 w-max max-w-[94vw] -translate-x-1/2 z-50 px-4 py-2 rounded-[10px] text-xs font-medium border shadow-lg pointer-events-none"
            style={{
              backgroundColor:
                toast.tone === 'error'
                  ? '#3A2224'
                  : toast.tone === 'success'
                    ? '#1D3B2B'
                    : '#23272A',
              borderColor:
                toast.tone === 'error'
                  ? '#5E3235'
                  : toast.tone === 'success'
                    ? '#2E5A42'
                    : '#353B3E',
              color:
                toast.tone === 'error'
                  ? '#F8AFAF'
                  : toast.tone === 'success'
                    ? '#8CE0B0'
                    : '#F4F4EF',
            }}
            role="status"
            aria-live="polite"
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>

      <HowToPlayModal />
    </>
  );
}
