import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Bỏ padding mặc định (vd chứa bảng) */
  flush?: boolean;
  /** Mức padding */
  padding?: 'sm' | 'md' | 'lg';
}

const pad = { sm: 'p-3', md: 'p-4 md:p-5', lg: 'p-6' } as const;

export function Card({ flush, padding = 'md', className, children, ...rest }: CardProps) {
  return (
    <div
      className={cn('rounded-lg border border-border bg-surface shadow-card print-avoid-break', !flush && pad[padding], className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  className?: string;
  /** Kẻ đường dưới (dùng khi Card flush) */
  divider?: boolean;
}

export function CardHeader({ title, description, actions, icon, className, divider }: CardHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-start justify-between gap-3',
        divider && 'border-b border-border px-4 py-3 md:px-5',
        !divider && 'mb-3',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && (
          <span className="mt-0.5 inline-flex shrink-0 text-brand-600 [&>svg]:size-5" aria-hidden="true">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-base font-semibold leading-6">{title}</h3>
          {description && <p className="mt-0.5 text-sm text-fg-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('px-4 py-3 md:px-5', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex items-center justify-end gap-2 border-t border-border px-4 py-3 md:px-5', className)} {...rest}>
      {children}
    </div>
  );
}

export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';
  className?: string;
  onClick?: () => void;
}

const statTone = {
  neutral: 'text-fg-muted bg-surface-muted',
  brand: 'text-brand-600 bg-brand-50 dark:bg-brand-950',
  success: 'text-success-600 bg-success-50 dark:bg-success-800/30',
  warning: 'text-warning-600 bg-warning-50 dark:bg-warning-800/30',
  danger: 'text-danger-600 bg-danger-50 dark:bg-danger-800/30',
  info: 'text-info-600 bg-info-50 dark:bg-info-800/30',
} as const;

/** Thẻ số liệu nhanh cho trang Tổng quan. */
export function StatCard({ label, value, hint, icon, tone = 'brand', className, onClick }: StatCardProps) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-left shadow-card',
        onClick && 'transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-visible:outline-2 focus-visible:outline-brand-600',
        className,
      )}
    >
      {icon && (
        <span className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-lg [&>svg]:size-5', statTone[tone])} aria-hidden="true">
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-fg-muted uppercase tracking-wide">{label}</p>
        <p className="text-2xl font-semibold leading-tight tabular-nums">{value}</p>
        {hint && <p className="mt-0.5 truncate text-xs text-fg-subtle">{hint}</p>}
      </div>
    </Comp>
  );
}
