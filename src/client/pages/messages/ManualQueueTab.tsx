import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, Copy, ExternalLink, Inbox } from 'lucide-react';
import type { Message } from '../../../shared/types';
import * as ep from '../../api/endpoints';
import { useCurrentClass, useInvalidate, useMessages } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { formatDateTime, formatPhone } from '../../lib/format';
import { copyText, useStudentNameMap, zaloDeepLink } from './shared';

export function ManualQueueTab() {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const inv = useInvalidate();
  const pending = useMessages(classId, { status: 'manual_pending' });
  const names = useStudentNameMap(classId);
  /** Tin đã bấm "Đã gửi" trong phiên này (để hiển thị tiến trình x/y) */
  const [doneIds, setDoneIds] = useState<readonly number[]>([]);

  const items = useMemo(() => [...(pending.data ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [pending.data]);
  const total = items.length + doneIds.length;

  const markSent = useMutation({
    mutationFn: (id: number) => ep.markMessageSent(id),
    onSuccess: (_m, id) => {
      setDoneIds((d) => (d.includes(id) ? d : [...d, id]));
      return inv.messages(classId);
    },
    onError: (e) => toast.error('Không đánh dấu được', { description: errorMessage(e) }),
  });

  const copyOne = async (m: Message) => {
    const ok = await copyText(m.body);
    if (ok) toast.success('Đã sao chép nội dung', { description: `${m.recipientName} – ${formatPhone(m.recipientPhone)}` });
    else toast.error('Không sao chép được – hãy chọn và sao chép thủ công.');
  };

  const copyAll = async () => {
    const text = items.map((m) => `${formatPhone(m.recipientPhone) || '(chưa có SĐT)'} – ${m.recipientName}\n${m.body}`).join('\n\n----------\n\n');
    const ok = await copyText(text);
    if (ok) toast.success(`Đã sao chép ${items.length} tin nhắn`);
    else toast.error('Không sao chép được.');
  };

  if (pending.isError) {
    return <ErrorState error={pending.error} title="Không tải được hàng chờ" onRetry={() => void pending.refetch()} retrying={pending.isFetching} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <Callout tone="info" compact title="Cách gửi thủ công">
        Với mỗi tin: bấm <strong>Mở Zalo</strong> (mở cửa sổ trò chuyện theo số điện thoại), <strong>Sao chép nội dung</strong> rồi dán vào Zalo và gửi; sau đó bấm{' '}
        <strong>Đã gửi</strong> để lưu vào lịch sử. Có thể “Sao chép tất cả” để dán vào ghi chú rồi gửi lần lượt.
      </Callout>

      <Card>
        <CardHeader
          title="Chờ gửi thủ công"
          description={
            total === 0 ? 'Không có tin nào đang chờ.' : (
              <>
                Đã gửi <strong className="tabular-nums text-fg">{doneIds.length}/{total}</strong> trong phiên này; còn {items.length} tin chờ.
              </>
            )
          }
          actions={
            <Button size="sm" variant="secondary" leftIcon={<Copy />} onClick={() => void copyAll()} disabled={items.length === 0}>
              Sao chép tất cả
            </Button>
          }
        />
        {total > 0 && (
          <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-surface-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneIds.length} aria-label="Tiến trình gửi">
            <div className="h-full rounded-full bg-success-500 transition-[width]" style={{ width: `${Math.round((doneIds.length / total) * 100)}%` }} />
          </div>
        )}

        {pending.isPending ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Inbox />}
            size="sm"
            title={doneIds.length > 0 ? 'Đã gửi xong tất cả' : 'Hàng chờ trống'}
            description={doneIds.length > 0 ? 'Mọi tin trong hàng chờ đã được đánh dấu đã gửi.' : 'Khi gửi tin với kênh “Gửi thủ công”, tin sẽ xuất hiện ở đây.'}
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {items.map((m) => {
              const link = m.deepLink ?? zaloDeepLink(m.recipientPhone);
              const studentName = m.studentId ? names.get(m.studentId) : undefined;
              const busy = markSent.isPending && markSent.variables === m.id;
              return (
                <li key={m.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {m.recipientName}
                        {studentName && <span className="text-fg-muted"> – PH em {studentName}</span>}
                      </p>
                      <p className="text-xs text-fg-muted">
                        <span className="tabular-nums">{formatPhone(m.recipientPhone) || 'Chưa có số điện thoại'}</span>
                        {' · '}
                        {formatDateTime(m.createdAt)}
                        {m.templateKey && <> · mẫu <code className="font-mono">{m.templateKey}</code></>}
                      </p>
                    </div>
                    <Badge tone="warning" size="sm" dot>
                      Chờ gửi
                    </Badge>
                  </div>
                  <Textarea value={m.body} readOnly rows={5} className="bg-surface-muted text-[13px]" aria-label={`Nội dung gửi ${m.recipientName}`} />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" leftIcon={<Copy />} onClick={() => void copyOne(m)}>
                      Sao chép nội dung
                    </Button>
                    {link ? (
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-brand-600 px-2.5 text-[13px] font-medium text-brand-700 no-underline hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950"
                      >
                        <ExternalLink className="size-4" aria-hidden="true" />
                        Mở Zalo
                      </a>
                    ) : (
                      <span className="text-xs text-danger-600">Không có SĐT hợp lệ để mở Zalo</span>
                    )}
                    <Button size="sm" className="ml-auto" leftIcon={<Check />} loading={busy} onClick={() => markSent.mutate(m.id)} disabled={markSent.isPending && !busy}>
                      Đã gửi
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
