'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex h-11 w-full rounded-[10px] border border-[#353B3E] bg-[#151719] px-3.5 py-2 text-sm text-[#F4F4EF] placeholder:text-[#6B7280] focus-visible:outline-none focus-visible:border-[#4F966B] focus-visible:ring-1 focus-visible:ring-[#4F966B] disabled:opacity-50 transition-colors',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';
