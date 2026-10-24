import { Link } from 'react-router';
import { CheckCheck, MessageCircle, Undo2 } from 'lucide-react';
import type { Alert } from '../../../shared/types';
import { AlertSeverityBadge } from '../../components/AlertSeverityBadge';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import { alertTypeLabel, zaloLinkForAlert } from './alertTypes';

export interface AlertItemProps {
  alert: Alert;
  /** Hiện tên học sinh (khi nhóm theo mức) */
  showStudent?: boolean;
  onDismiss: (alert: Alert) => void;
  onUndismiss: (alert: Alert) => void;
  busy?: boolean;
}

/** Một dòng cảnh báo: mức, tiêu đề, chi tiết, ngày, nút Gửi Zalo / Đã xử lý / Khôi phục. */
export function AlertItem({ alert, showStudent, onDismiss, onUndismiss, busy }: AlertItemProps) {
  const zalo = zaloLinkForAlert(alert);
  return (
    <li className={cn('flex flex-wrap items-start gap-3 px-4 py-3', alert.dismissed && 'opacity-70')}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <AlertSeverityBadge severity={alert.severity} size="sm" />
          <Badge tone="neutral" variant="outline" size="sm">
            {alertTypeLabel(alert.type)}
          </Badge>
          {alert.dismissed && (
            <Badge tone="success" size="sm" icon={<CheckCheck />}>
              Đã xử lý
            </Badge>
          )}
          <span className="text-xs text-fg-subtle tabular-nums">{formatDate(alert.date)}</span>
        </div>
        <p className={cn('mt-1 font-medium', alert.dismissed && 'line-through decoration-fg-subtle')}>
          {showStudent && (
            <Link to={`/hoc-sinh/${alert.studentId}`} className="text-fg no-underline hover:text-brand-600 hover:underline">
              {alert.studentName}
            </Link>
          )}
          {showStudent && ' – '}
          {alert.title}
        </p>
        {alert.detail && <p className="mt-0.5 text-sm text-fg-muted">{alert.detail}</p>}
        {alert.dismissed && alert.dismissedNote && (
          <p className="mt-1 text-xs text-fg-muted">
            <span className="font-medium">Ghi chú xử lý:</span> {alert.dismissedNote}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {zalo && (
          <Link
            to={zalo}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-brand-700 no-underline hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950"
            title="Mở trang Tin nhắn với mẫu tin phù hợp"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            Gửi Zalo
          </Link>
        )}
        {alert.dismissed ? (
          <Button size="sm" variant="ghost" leftIcon={<Undo2 />} onClick={() => onUndismiss(alert)} disabled={busy}>
            Khôi phục
          </Button>
        ) : (
          <Button size="sm" variant="secondary" leftIcon={<CheckCheck />} onClick={() => onDismiss(alert)} disabled={busy}>
            Đã xử lý
          </Button>
        )}
      </div>
    </li>
  );
}
