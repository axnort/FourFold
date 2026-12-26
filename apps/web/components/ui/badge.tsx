'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export function Badge({
  className,
  variant = 'default',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'muted';
}) {
  const styles = {
    default: 'bg-[#262B2E] text-[#F4F4EF] border-[#353B3E]',
    success: 'bg-[#1D3B2B] text-[#7DD3A2] border-[#2E5A42]',
    warning: 'bg-[#3A301B] text-[#E6C16C] border-[#594726]',
    danger: 'bg-[#3A2224] text-[#F08C8C] border-[#5E3235]',
    muted: 'bg-[#1E2225] text-[#9CA3AF] border-[#303638]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}
