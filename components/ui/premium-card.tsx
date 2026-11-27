'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface PremiumCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export function PremiumCard({
  children,
  title,
  subtitle,
  action,
  className,
  ...props
}: PremiumCardProps) {
  return (
    <div
      className={cn(
        'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden transition-all duration-300 hover:shadow-md',
        className
      )}
      {...props}
    >
      {(title || subtitle || action) && (
        <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="space-y-1">
            {title && <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">{title}</h3>}
            {subtitle && <p className="text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="p-6">
        {children}
      </div>
    </div>
  );
}
