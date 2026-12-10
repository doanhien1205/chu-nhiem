import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';
export type BadgeVariant = 'soft' | 'solid' | 'outline';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  /** Chấm tròn màu phía trước */
  dot?: boolean;
  icon?: ReactNode;
}

const soft: Record<BadgeTone, string> = {
  neutral: 'bg-surface-muted text-fg-muted ring-border',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-950 dark:text-brand-200 dark:ring-brand-800',
  success: 'bg-success-50 text-success-700 ring-success-200 dark:bg-success-800/30 dark:text-success-200 dark:ring-success-800',
  warning: 'bg-warning-50 text-warning-800 ring-warning-200 dark:bg-warning-800/30 dark:text-warning-100 dark:ring-warning-800',
  danger: 'bg-danger-50 text-danger-700 ring-danger-200 dark:bg-danger-800/30 dark:text-danger-200 dark:ring-danger-800',
  info: 'bg-info-50 text-info-800 ring-info-200 dark:bg-info-800/30 dark:text-info-100 dark:ring-info-800',
};

const solid: Record<BadgeTone, string> = {
  neutral: 'bg-fg-muted text-white ring-transparent',
  brand: 'bg-brand-600 text-white ring-transparent',
  success: 'bg-success-600 text-white ring-transparent',
  warning: 'bg-warning-500 text-white ring-transparent',
  danger: 'bg-danger-600 text-white ring-transparent',
  info: 'bg-info-600 text-white ring-transparent',
};

const outline: Record<BadgeTone, string> = {
  neutral: 'text-fg-muted ring-border-strong',
  brand: 'text-brand-700 ring-brand-500 dark:text-brand-300',
  success: 'text-success-700 ring-success-500 dark:text-success-200',
  warning: 'text-warning-700 ring-warning-500 dark:text-warning-100',
  danger: 'text-danger-700 ring-danger-500 dark:text-danger-200',
  info: 'text-info-700 ring-info-500 dark:text-info-100',
};

const dotColor: Record<BadgeTone, string> = {
  neutral: 'bg-fg-subtle',
  brand: 'bg-brand-500',
  success: 'bg-success-500',
  warning: 'bg-warning-500',
  danger: 'bg-danger-500',
  info: 'bg-info-500',
};

export function Badge({ tone = 'neutral', variant = 'soft', size = 'md', dot, icon, className, children, ...rest }: BadgeProps) {
  const palette = variant === 'solid' ? solid : variant === 'outline' ? outline : soft;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-medium whitespace-nowrap ring-1 ring-inset',
        size === 'sm' ? 'px-1.5 py-0 text-[11px] leading-5' : 'px-2 py-0.5 text-xs leading-5',
        palette[tone],
        className,
      )}
      {...rest}
    >
      {dot && <span className={cn('size-1.5 rounded-full', dotColor[tone])} aria-hidden="true" />}
      {icon && (
        <span className="inline-flex [&>svg]:size-3" aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </span>
  );
}

export interface CountBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  count: number;
  /** Vượt quá hiển thị "99+" */
  max?: number;
  tone?: BadgeTone;
}

/** Số đếm nhỏ (trên icon chuông, tab…) */
export function CountBadge({ count, max = 99, tone = 'danger', className, ...rest }: CountBadgeProps) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold leading-none tabular-nums',
        solid[tone],
        className,
      )}
      {...rest}
    >
      {count > max ? `${max}+` : count}
    </span>
  );
}
