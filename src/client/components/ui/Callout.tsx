import type { ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, RefreshCw, TriangleAlert } from 'lucide-react';
import { cn } from '../../lib/cn';
import { errorMessage } from '../../api/http';
import { Button } from './Button';

export type CalloutTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export interface CalloutProps {
  tone?: CalloutTone;
  title?: ReactNode;
  children?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  className?: string;
  compact?: boolean;
}

const toneClass: Record<CalloutTone, { box: string; icon: ReactNode; iconColor: string }> = {
  info: { box: 'border-info-200 bg-info-50 dark:border-info-800 dark:bg-info-800/20', icon: <Info />, iconColor: 'text-info-600' },
  success: { box: 'border-success-200 bg-success-50 dark:border-success-800 dark:bg-success-800/20', icon: <CircleCheck />, iconColor: 'text-success-600' },
  warning: { box: 'border-warning-200 bg-warning-50 dark:border-warning-800 dark:bg-warning-800/20', icon: <TriangleAlert />, iconColor: 'text-warning-600' },
  danger: { box: 'border-danger-200 bg-danger-50 dark:border-danger-800 dark:bg-danger-800/20', icon: <CircleAlert />, iconColor: 'text-danger-600' },
  neutral: { box: 'border-border bg-surface-muted', icon: <Info />, iconColor: 'text-fg-muted' },
};

/** Hộp thông báo nội tuyến (lưu ý, cảnh báo, lỗi). */
export function Callout({ tone = 'info', title, children, icon, actions, className, compact }: CalloutProps) {
  const t = toneClass[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'note'}
      className={cn('flex gap-3 rounded-lg border text-sm', compact ? 'px-3 py-2' : 'p-4', t.box, className)}
    >
      <span className={cn('mt-0.5 inline-flex shrink-0 [&>svg]:size-[18px]', t.iconColor)} aria-hidden="true">
        {icon ?? t.icon}
      </span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-fg">{title}</p>}
        {children && <div className={cn('text-fg-muted', title && 'mt-0.5')}>{children}</div>}
        {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export interface ErrorStateProps {
  error: unknown;
  title?: ReactNode;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
  compact?: boolean;
}

/** Trạng thái lỗi của một truy vấn, kèm nút thử lại. */
export function ErrorState({ error, title = 'Không tải được dữ liệu', onRetry, retrying, className, compact }: ErrorStateProps) {
  return (
    <Callout
      tone="danger"
      title={title}
      className={className}
      compact={compact}
      actions={
        onRetry && (
          <Button size="sm" variant="secondary" onClick={onRetry} loading={retrying} leftIcon={<RefreshCw />}>
            Thử lại
          </Button>
        )
      }
    >
      {errorMessage(error)}
    </Callout>
  );
}
