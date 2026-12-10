import { Link } from 'react-router';
import { MessageSquareText, Phone, UserRound } from 'lucide-react';
import type { PortalOverview } from '../../../shared/types';
import { Card } from '../../components/ui/Card';
import { formatPhone, normalizePhone } from '../../lib/format';
import { cn } from '../../lib/cn';
import { PORTAL_PATHS } from './paths';

/** Zalo nhận dạng số theo mã quốc gia: 0912… → https://zalo.me/84912… */
export function zaloLink(phone: string): string | null {
  const p = normalizePhone(phone);
  if (!/^0\d{9}$/.test(p)) return null;
  return `https://zalo.me/84${p.slice(1)}`;
}

export interface TeacherContactProps {
  classInfo: PortalOverview['classInfo'];
  /** Hiện nút "Gửi góp ý" (settings.allowFeedback) */
  allowFeedback: boolean;
  className?: string;
}

/** Thẻ liên hệ GVCN: tên, gọi điện (`tel:`), nhắn Zalo – chỉ hiện SĐT khi GVCN có nhập. */
export function TeacherContact({ classInfo, allowFeedback, className }: TeacherContactProps) {
  const phone = normalizePhone(classInfo.teacherPhone);
  const zalo = phone ? zaloLink(phone) : null;
  const btn =
    'inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-md text-[15px] font-medium no-underline transition-colors hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2';
  return (
    <Card className={className}>
      <div className="flex items-center gap-3">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950" aria-hidden="true">
          <UserRound className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">Giáo viên chủ nhiệm</p>
          <p className="truncate text-base font-semibold text-fg">{classInfo.teacherName || 'GVCN'}</p>
          {phone ? (
            <p className="text-sm text-fg-muted tabular-nums">{formatPhone(phone)}</p>
          ) : (
            <p className="text-sm text-fg-muted">Liên hệ qua nhà trường hoặc mục Góp ý</p>
          )}
        </div>
      </div>
      {(phone || allowFeedback) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {phone && (
            <a href={`tel:${phone}`} className={cn(btn, 'bg-brand-600 text-white hover:bg-brand-700')}>
              <Phone className="size-[18px]" aria-hidden="true" />
              Gọi điện
            </a>
          )}
          {zalo && (
            <a href={zalo} target="_blank" rel="noopener noreferrer" className={cn(btn, 'border border-brand-600 text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950')}>
              <MessageSquareText className="size-[18px]" aria-hidden="true" />
              Nhắn Zalo
            </a>
          )}
          {allowFeedback && (
            <Link to={PORTAL_PATHS.feedback} className={cn(btn, 'border border-border bg-surface text-fg hover:bg-surface-muted')}>
              <MessageSquareText className="size-[18px]" aria-hidden="true" />
              Gửi góp ý
            </Link>
          )}
        </div>
      )}
    </Card>
  );
}
