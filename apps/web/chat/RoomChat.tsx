'use client';

import { CHAT_MAX_LENGTH } from '@card-room/shared';
import { ChevronDown, ChevronUp, MessageCircle, Send, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getSocket } from '@/lib/socket';
import { cn, formatTime } from '@/lib/utils';
import { useGameStore } from '@/stores/useGameStore';

export function RoomChat({
  mobileDrawer = false,
  onCloseMobile,
}: {
  mobileDrawer?: boolean;
  onCloseMobile?: () => void;
}) {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const chatMessages = useGameStore((s) => s.chatMessages);
  const typingPlayers = useGameStore((s) => s.typingPlayers);
  const isChatOpen = useGameStore((s) => s.isChatOpen);
  const setChatOpen = useGameStore((s) => s.setChatOpen);
  const showToast = useGameStore((s) => s.showToast);

  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const onlineCount = room?.players.filter((p) => p.isOnline).length ?? 0;
  const typingNames = Object.values(typingPlayers);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length, isChatOpen]);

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
    if (!session) return;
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
    if (!text || !session || isSending) return;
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

  if (!mobileDrawer && !isChatOpen) {
    return (
      <button
        type="button"
        onClick={() => setChatOpen(true)}
        className="flex items-center justify-between w-full lg:w-[300px] h-12 px-4 rounded-[12px] bg-[#1E2225] border border-[#303638] text-sm text-[#F4F4EF] hover:border-[#454D51] transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 font-medium">
          <MessageCircle className="w-4 h-4 text-[#7DA891]" />
          Room Chat
          <span className="text-xs text-[#9CA3AF] font-normal">{onlineCount} online</span>
        </span>
        <ChevronDown className="w-4 h-4 text-[#9CA3AF]" />
      </button>
    );
  }

  return (
    <aside
      className={cn(
        'flex flex-col bg-[#1E2225] border border-[#303638] overflow-hidden',
        mobileDrawer
          ? 'h-[62vh] rounded-t-[16px] border-b-0'
          : 'w-full lg:w-[320px] h-[540px] lg:h-full rounded-[12px] shrink-0',
      )}
    >
      {/* Header matching Figma */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#2C3135]">
        <div className="flex items-center gap-2.5 min-w-0">
          <MessageCircle className="w-4 h-4 text-[#7DA891] shrink-0" />
          <div className="leading-tight">
            <h2 className="text-sm font-semibold text-[#F4F4EF]">Room Chat</h2>
            <p className="text-xs text-[#9CA3AF]">{onlineCount} online</p>
          </div>
        </div>
        {mobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close chat"
            className="p-1.5 rounded-[8px] text-[#9CA3AF] hover:text-[#F4F4EF] hover:bg-[#2A2F33] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setChatOpen(false)}
            aria-label="Collapse chat"
            className="p-1.5 rounded-[8px] text-[#9CA3AF] hover:text-[#F4F4EF] hover:bg-[#2A2F33] cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {chatMessages.length === 0 && (
          <p className="text-center text-xs text-[#6B7280] pt-6">No messages yet. Say hello!</p>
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
            <div key={msg.id} className="flex items-start gap-2.5">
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
                      isMe ? 'text-[#7DD3A2]' : 'text-[#F4F4EF]',
                    )}
                  >
                    {isMe ? 'You' : msg.senderName}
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
          {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing...
        </div>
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
          placeholder="Write a message..."
          maxLength={CHAT_MAX_LENGTH}
          aria-label="Chat message"
          className="flex-1 h-10 rounded-[10px] bg-[#151719] border border-[#303638] px-3 text-sm text-[#F4F4EF] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F966B]"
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
