'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface PremiumInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export function PremiumInput({
  label,
  error,
  helperText,
  className,
  ...props
}: PremiumInputProps) {
  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
          {label}
        </label>
      )}
      <input
        className={cn(
          'w-full px-3 py-2 rounded-lg border bg-transparent text-sm transition-all duration-200 outline-none',
          'border-zinc-200 text-zinc-900 placeholder:text-zinc-400',
          'dark:border-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500',
          'focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500',
          error ? 'border-red-500 focus:ring-red-500/20 focus:border-red-500' : '',
          className
        )}
        {...props}
      />
      {error ? (
        <p className="text-xs text-red-500 font-medium">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-zinc-500">{helperText}</p>
      ) : null}
    </div>
  );
}
