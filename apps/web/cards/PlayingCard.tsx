'use client';

import { SUIT_SYMBOLS, type Card } from '@card-room/shared';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

export function SuitIcon({
  suit,
  className,
}: {
  suit: Card['suit'];
  className?: string;
}) {
  return <span className={cn('leading-none select-none', className)}>{SUIT_SYMBOLS[suit]}</span>;
}

export function PlayingCard({
  card,
  selected = false,
  disabled = false,
  size = 'md',
  onClick,
  interactive = false,
  className,
}: {
  card: Card;
  selected?: boolean;
  disabled?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  onClick?: () => void;
  interactive?: boolean;
  className?: string;
}) {
  const isRed = card.suit === 'H' || card.suit === 'D';
  const sizeClasses = {
    xs: 'w-9 h-[52px] rounded-[6px] p-1 text-[11px]',
    sm: 'w-12 h-[68px] rounded-[8px] p-1.5 text-xs',
    md: 'w-[58px] h-[84px] sm:w-[66px] sm:h-[96px] rounded-[9px] p-1.5 sm:p-2 text-sm',
    lg: 'w-[72px] h-[104px] rounded-[10px] p-2 text-base',
  };

  const centerSuitSize = {
    xs: 'text-base',
    sm: 'text-xl',
    md: 'text-2xl sm:text-[30px]',
    lg: 'text-3xl',
  };

  const Component = interactive ? motion.button : motion.div;

  return (
    <Component
      type={interactive ? 'button' : undefined}
      onClick={interactive && !disabled ? onClick : undefined}
      aria-pressed={interactive ? selected : undefined}
      aria-label={`${card.rank} of ${
        card.suit === 'D'
          ? 'Diamonds'
          : card.suit === 'C'
            ? 'Clubs'
            : card.suit === 'H'
              ? 'Hearts'
              : 'Spades'
      }`}
      disabled={interactive ? disabled : undefined}
      whileHover={interactive && !disabled ? { y: selected ? -16 : -8 } : undefined}
      animate={{ y: selected ? -14 : 0 }}
      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
      className={cn(
        'relative flex flex-col justify-between bg-[#FAFAF5] border select-none shrink-0',
        sizeClasses[size],
        isRed ? 'text-[#C94444]' : 'text-[#202124]',
        selected
          ? 'border-[#4F966B] ring-2 ring-[#4F966B]/60 z-20'
          : 'border-[#D8D8D0]',
        interactive && !disabled && 'cursor-pointer',
        disabled && 'opacity-60 cursor-not-allowed',
        className,
      )}
    >
      <div className="flex flex-col items-start leading-none">
        <span className="font-bold tracking-tight">{card.rank}</span>
        {size !== 'xs' && <SuitIcon suit={card.suit} className="text-[0.82em] mt-0.5" />}
      </div>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <SuitIcon suit={card.suit} className={centerSuitSize[size]} />
      </div>
      <div className="flex flex-col items-end leading-none rotate-180">
        <span className="font-bold tracking-tight">{card.rank}</span>
      </div>
    </Component>
  );
}

export function CardBack({
  size = 'mini',
  className,
}: {
  size?: 'mini' | 'sm' | 'md';
  className?: string;
}) {
  const sizes = {
    mini: 'w-5 h-7 rounded-[4px]',
    sm: 'w-7 h-10 rounded-[5px]',
    md: 'w-12 h-[68px] rounded-[8px]',
  };
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex items-center justify-center bg-[#1F4A38] border border-[#3E6A56] text-[#7DA891] shrink-0',
        sizes[size],
        className,
      )}
    >
      <span className={cn(size === 'mini' ? 'text-[10px]' : size === 'sm' ? 'text-xs' : 'text-lg')}>
        ♠
      </span>
    </div>
  );
}
