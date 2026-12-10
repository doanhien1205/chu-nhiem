import { CalendarDays } from 'lucide-react';
import type { LeaveRequest, LeaveStatus } from '../../../shared/types';
import { formatDateVN } from '../../../shared/dates';
import { LEAVE_SESSIONS_LABEL, LEAVE_STATUS_LABEL } from '../../../shared/labels';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { formatDateTime } from '../../lib/format';
import { cn } from '../../lib/cn';

export const LEAVE_STATUS_TONE: Record<LeaveStatus, BadgeTone> = { cho_duyet: 'warning', da_duyet: 'success', tu_choi: 'danger' };

/** "24/10/2026" hoặc "24/10/2026 – 26/10/2026" */
export function leaveRange(r: Pick<LeaveRequest, 'fromDate' | 'toDate'>): string {
  return r.fromDate === r.toDate ? formatDateVN(r.fromDate) : `${formatDateVN(r.fromDate)} – ${formatDateVN(r.toDate)}`;
}

export function LeaveStatusBadge({ status, size }: { status: LeaveStatus; size?: 'sm' | 'md' }) {
  return (
    <Badge tone={LEAVE_STATUS_TONE[status]} size={size} dot>
      {LEAVE_STATUS_LABEL[status]}
    </Badge>
  );
}

/** Một đơn xin phép của con: ngày, buổi, lý do, trạng thái và ghi chú của GVCN (nếu có). */
export function LeaveRequestItem({ request, className }: { request: LeaveRequest; className?: string }) {
  return (
    <article className={cn('flex flex-col gap-1.5 py-3', className)} aria-label={`Đơn xin nghỉ ${leaveRange(request)}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold text-fg">
          <CalendarDays className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
          <span className="tabular-nums">{leaveRange(request)}</span>
        </p>
        <LeaveStatusBadge status={request.status} />
      </div>
      <p className="text-sm text-fg-muted">
        {LEAVE_SESSIONS_LABEL[request.sessions]} · Lý do: <span className="text-fg">{request.reason}</span>
      </p>
      {request.teacherNote && (
        <p className="rounded-md bg-surface-muted px-3 py-2 text-sm text-fg">
          <span className="font-medium text-fg-muted">GVCN ghi chú: </span>
          {request.teacherNote}
        </p>
      )}
      <p className="text-xs text-fg-subtle">
        {request.source === 'portal' ? 'Gửi qua cổng' : 'GVCN ghi nhận'} · {formatDateTime(request.createdAt)}
        {request.decidedAt && ` · Duyệt lúc ${formatDateTime(request.decidedAt)}`}
      </p>
    </article>
  );
}
