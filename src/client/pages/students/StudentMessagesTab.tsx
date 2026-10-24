import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ExternalLink, MessageSquarePlus, MessageCircle } from 'lucide-react';
import type { MessageStatus } from '../../../shared/types';
import { CHANNEL_LABEL, MESSAGE_STATUS_LABEL } from '../../../shared/labels';
import { useMessages } from '../../api/hooks';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonText } from '../../components/ui/Skeleton';
import { cn } from '../../lib/cn';
import { formatDateTime, formatPhone } from '../../lib/format';

const STATUS_TONE: Record<MessageStatus, BadgeTone> = { pending: 'info', sent: 'success', failed: 'danger', manual_pending: 'warning' };

export interface StudentMessagesTabProps {
  classId: number;
  studentId: number;
}

/** Tab "Tin nhắn": lịch sử tin đã gửi cho phụ huynh của học sinh; nút Soạn tin → /tin-nhan?studentId=… */
export function StudentMessagesTab({ classId, studentId }: StudentMessagesTabProps) {
  const q = useMessages(classId, { studentId });
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());

  const toggle = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const compose = () => void navigate(`/tin-nhan?studentId=${studentId}`);
  const list = [...(q.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);

  return (
    <Card flush>
      <CardHeader
        divider
        icon={<MessageCircle />}
        title="Lịch sử tin nhắn"
        description={list.length > 0 ? `${list.length} tin đã gửi tới phụ huynh` : 'Thông báo Zalo đã gửi cho phụ huynh của học sinh.'}
        actions={
          <Button size="sm" leftIcon={<MessageSquarePlus />} onClick={compose}>
            Soạn tin
          </Button>
        }
      />
      {q.isPending ? (
        <div className="p-4">
          <SkeletonText lines={6} />
        </div>
      ) : q.isError ? (
        <div className="p-4">
          <ErrorState error={q.error} compact onRetry={() => void q.refetch()} retrying={q.isFetching} />
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          size="sm"
          icon={<MessageCircle />}
          title="Chưa có tin nhắn"
          description="Chưa gửi thông báo nào cho phụ huynh của học sinh này."
          action={
            <Button size="sm" variant="secondary" leftIcon={<MessageSquarePlus />} onClick={compose}>
              Soạn tin
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {list.map((m) => {
            const open = expanded.has(m.id);
            return (
              <li key={m.id} className="px-4 py-3 md:px-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
                  <time dateTime={m.createdAt} className="tabular-nums">
                    {formatDateTime(m.createdAt)}
                  </time>
                  <Badge tone={STATUS_TONE[m.status]} size="sm" dot>
                    {MESSAGE_STATUS_LABEL[m.status]}
                  </Badge>
                  <Badge tone="neutral" size="sm" variant="outline">
                    {CHANNEL_LABEL[m.channel]}
                  </Badge>
                  <span>
                    Tới <span className="font-medium text-fg">{m.recipientName || 'phụ huynh'}</span>
                    {m.recipientPhone && <span className="ml-1 tabular-nums">({formatPhone(m.recipientPhone)})</span>}
                  </span>
                  {m.sentAt && m.status === 'sent' && <span>· gửi lúc {formatDateTime(m.sentAt)}</span>}
                </div>
                <p className={cn('mt-1.5 text-sm whitespace-pre-line text-fg', !open && 'line-clamp-2')}>{m.body}</p>
                {m.error && <p className="mt-1 text-xs text-danger-600">Lỗi: {m.error}</p>}
                <div className="mt-1.5 flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => toggle(m.id)} className="text-xs font-medium text-brand-600 hover:underline" aria-expanded={open}>
                    {open ? 'Thu gọn' : 'Xem đầy đủ'}
                  </button>
                  {m.deepLink && m.status === 'manual_pending' && (
                    <a href={m.deepLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium no-underline hover:underline">
                      Mở Zalo <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
