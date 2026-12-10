import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Nút hành động (vd Thêm học sinh) */
  action?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function EmptyState({ icon, title, description, action, size = 'md', className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        size === 'sm' ? 'gap-2 px-4 py-8' : size === 'lg' ? 'gap-4 px-6 py-20' : 'gap-3 px-6 py-14',
        className,
      )}
    >
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full bg-surface-muted text-fg-subtle',
          size === 'sm' ? 'size-10 [&>svg]:size-5' : 'size-14 [&>svg]:size-7',
        )}
        aria-hidden="true"
      >
        {icon ?? <Inbox />}
      </span>
      <div className="max-w-md">
        <p className={cn('font-semibold text-fg', size === 'sm' ? 'text-sm' : 'text-base')}>{title}</p>
        {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
      </div>
      {action && <div className="mt-1 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
