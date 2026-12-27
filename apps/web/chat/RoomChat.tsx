'use client';

import { CHAT_MAX_LENGTH, type ChatMessage } from '@card-room/shared';
import { MessageCircle, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getSocket, type GameSocket } from '@/lib/socket';
import { cn, formatTime } from '@/lib/utils';
import { useGameStore } from '@/stores/useGameStore';

export function RoomChat({
  audience,
}: {
  audience?: { socket: GameSocket; messages: ChatMessage[] };
}) {
  const [error, setError] = useState('');
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const playerMessages = useGameStore((s) => s.chatMessages);
  const chatMessages = audience?.messages ?? playerMessages;
  const typingPlayers = useGameStore((s) => s.typingPlayers);
  const showToast = useGameStore((s) => s.showToast);

  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const onlineCount = room?.players.filter((p) => p.isOnline).length ?? 0;
  const typingNames = Object.values(typingPlayers);

  useEffect(() => {
    const list = scrollEndRef.current?.parentElement;
    if (!list) return;
    const showLatest = () => {
      list.scrollTop = list.scrollHeight;
    };
    showLatest();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(showLatest);
    observer.observe(list);
    return () => observer.disconnect();
  }, [chatMessages]);

  const stopTyping = () => {
    if (!isTypingRef.current || !session) return;
    isTypingRef.current = false;
    getSocket().emit('chat:stopTyping', {
      roomCode: session.roomCode,
      sessionToken: session.sessionToken,
    });
  };

  const handleInputChange = (value: string) => {
    setDraft(value.slice(0, CHAT_MAX_LENGTH));
    if (audience || !session) return;
    if (!isTypingRef.current && value.trim().length > 0) {
      isTypingRef.current = true;
      getSocket().emit('chat:typing', {
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
      });
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(stopTyping, 1800);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;
    if (audience) {
      setError('');
      setIsSending(true);
      audience.socket.timeout(6000).emit('chat:spectator', text, (err, res) => {
        setIsSending(false);
        if (err) setError('Pesan belum terkirim. Coba lagi.');
        else if (!res.ok) setError(res.error.message);
        else setDraft((value) => (value.trim() === text ? '' : value));
      });
      return;
    }
    if (!session) return;
    setIsSending(true);
    stopTyping();
    getSocket().emit(
      'chat:send',
      {
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
        text,
      },
      (res) => {
        setIsSending(false);
        if (res?.ok) {
          setDraft('');
        } else {
          showToast(res?.error.message ?? 'Could not send message.', 'error');
        }
      },
    );
  };

  return (
    <aside className="ff-chat flex flex-col bg-[#1E2225] border border-[#303638] rounded-xl overflow-hidden">
      <div className="hidden lg:flex items-center gap-2.5 px-4 py-3 border-b border-[#2C3135]">
        <MessageCircle className="w-4 h-4 text-[#7DA891]" />
        <h2 className="text-sm font-semibold">Chat room</h2>
        <span className="text-xs text-[#9CA3AF]">
          {audience ? 'Penonton' : onlineCount + ' pemain'}
        </span>
      </div>
      {/* Messages */}
      <div
        role="log"
        aria-label="Pesan room"
        className="ff-messages flex-1 overflow-y-auto px-4 py-3 space-y-3"
      >
        {chatMessages.length === 0 && (
          <p className="text-center text-xs text-[#6B7280] pt-6">Belum ada pesan. Sapa temanmu!</p>
        )}
        {chatMessages.map((msg) => {
          if (msg.type === 'system') {
            return (
              <p key={msg.id} className="text-center text-xs text-[#9CA3AF] py-0.5">
                {msg.text}
              </p>
            );
          }

          const isMe = msg.senderId === session?.playerId;
          return (
            <div key={msg.id} className="ff-user flex items-start gap-2.5">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold text-[#F4F4EF] shrink-0 mt-0.5"
                style={{ backgroundColor: msg.senderColor || '#3E6B52' }}
              >
                {msg.senderInitials || '?'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      'text-xs font-semibold truncate',
                      msg.senderId?.startsWith('watch:')
                        ? 'text-amber-200'
                        : isMe
                          ? 'text-[#7DD3A2]'
                          : 'text-[#F4F4EF]',
                    )}
                  >
                    {isMe ? 'Kamu' : msg.senderName}
                  </span>
                  <span className="text-[10px] text-[#6B7280] shrink-0">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
                <p className="text-sm text-[#D6DAE0] break-words leading-snug">{msg.text}</p>
              </div>
            </div>
          );
        })}
        <div ref={scrollEndRef} />
      </div>

      {/* Typing indicator */}
      {typingNames.length > 0 && (
        <div className="px-4 py-1 text-[11px] text-[#9CA3AF] italic">
          {typingNames.join(', ')} sedang mengetik…
        </div>
      )}

      {error && (
        <p role="alert" className="px-3 text-xs text-red-300">
          {error}
        </p>
      )}
      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 p-3 border-t border-[#2C3135] bg-[#1A1D20]"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={audience ? 'Kirim sebagai penonton…' : 'Chat pemain & penonton…'}
          maxLength={CHAT_MAX_LENGTH}
          aria-label="Chat message"
          className="min-w-0 flex-1 h-10 rounded-[10px] bg-[#151719] border border-[#303638] px-3 text-sm text-[#F4F4EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F966B]"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isSending}
          aria-label="Send message"
          className="w-10 h-10 rounded-[10px] bg-[#3E8059] hover:bg-[#4F966B] disabled:opacity-45 text-[#F4F4EF] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </aside>
  );
}
