'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F966B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#151719] disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
  {
    variants: {
      variant: {
        primary: 'bg-[#3E8059] text-[#F4F4EF] hover:bg-[#4F966B]',
        secondary:
          'bg-[#303638] text-[#F4F4EF] border border-[#3E4549] hover:bg-[#3A4144]',
        ghost: 'bg-transparent text-[#9CA3AF] hover:text-[#F4F4EF] hover:bg-[#23272A]',
        danger:
          'bg-[#3A2224] text-[#F08C8C] border border-[#5E3235] hover:bg-[#4A292C] hover:text-[#F8AFAF]',
        outline:
          'bg-transparent border border-[#353B3E] text-[#F4F4EF] hover:bg-[#23272A]',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 px-3 text-xs rounded-[8px]',
        lg: 'h-11 px-5 text-[15px]',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = 'Button';
