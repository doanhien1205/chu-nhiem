import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Eye, ExternalLink, History, RefreshCw, RotateCcw } from 'lucide-react';
import type { Message, MessageStatus } from '../../../shared/types';
import { CHANNEL_LABEL, MESSAGE_STATUS_LABEL } from '../../../shared/labels';
import * as ep from '../../api/endpoints';
import { useCurrentClass, useInvalidate, useMessageTemplates, useMessages, useStudents } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { DateInput } from '../../components/ui/DateInput';
import { Modal } from '../../components/ui/Modal';
import { Pagination, paginate } from '../../components/ui/Pagination';
import { Select } from '../../components/ui/Select';
import { DataTable, type Column } from '../../components/ui/Table';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { formatDateTime, formatPhone } from '../../lib/format';
import { CHANNEL_SHORT_LABEL, MessageStatusBadge, useStudentNameMap, zaloDeepLink } from './shared';

const STATUS_OPTIONS = (Object.keys(MESSAGE_STATUS_LABEL) as MessageStatus[]).map((s) => ({ value: s, label: MESSAGE_STATUS_LABEL[s] }));
const PAGE_SIZE = 20;

export function HistoryTab() {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const inv = useInvalidate();
  const messages = useMessages(classId);
  const templates = useMessageTemplates();
  const students = useStudents(classId, { status: 'all' });
  const names = useStudentNameMap(classId);

  const [status, setStatus] = useState<MessageStatus | ''>('');
  const [studentId, setStudentId] = useState<number | ''>('');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<Message | null>(null);

  const templateName = (key: string | null): string => {
    if (!key) return '';
    return templates.data?.find((t) => t.key === key)?.name ?? key;
  };

  const studentOptions = useMemo(
    () =>
      [...(students.data ?? [])]
        .sort((a, b) => a.sortOrder - b.sortOrder || a.fullName.localeCompare(b.fullName, 'vi'))
        .map((s) => ({ value: s.id, label: s.fullName })),
    [students.data],
  );

  // Lọc phía client (API chỉ hỗ trợ status/studentId; khoảng ngày lọc tại đây)
  const filtered = useMemo(() => {
    const list = (messages.data ?? []).filter((m) => {
      if (status && m.status !== status) return false;
      if (studentId !== '' && m.studentId !== studentId) return false;
      const day = m.createdAt.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    });
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return list;
  }, [messages.data, status, studentId, from, to]);
  const pageRows = paginate(filtered, page, PAGE_SIZE);
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));

  const retry = useMutation({
    mutationFn: (id: number) => ep.retryMessage(id),
    onSuccess: (m) => {
      toast[m.status === 'failed' ? 'error' : 'success'](m.status === 'failed' ? 'Gửi lại vẫn lỗi' : `Đã gửi lại: ${MESSAGE_STATUS_LABEL[m.status]}`, {
        description: m.error ?? undefined,
      });
      return inv.messages(classId);
    },
    onError: (e) => toast.error('Không gửi lại được', { description: errorMessage(e) }),
  });

  const resetFilters = () => {
    setStatus('');
    setStudentId('');
    setFrom(null);
    setTo(null);
    setPage(1);
  };

  const columns: Column<Message>[] = [
    { key: 'createdAt', header: 'Thời gian', nowrap: true, cell: (m) => <span className="tabular-nums">{formatDateTime(m.sentAt ?? m.createdAt)}</span> },
    { key: 'student', header: 'Học sinh', cell: (m) => (m.studentId ? (names.get(m.studentId) ?? `HS #${m.studentId}`) : '—') },
    {
      key: 'recipient',
      header: 'Người nhận',
      cell: (m) => (
        <div>
          <p>{m.recipientName}</p>
          <p className="text-xs text-fg-muted tabular-nums">{formatPhone(m.recipientPhone)}</p>
        </div>
      ),
    },
    { key: 'channel', header: 'Kênh', hideBelow: 'md', cell: (m) => <span title={CHANNEL_LABEL[m.channel]}>{CHANNEL_SHORT_LABEL[m.channel]}</span> },
    { key: 'template', header: 'Mẫu', hideBelow: 'lg', cell: (m) => templateName(m.templateKey) || <span className="text-fg-subtle">Tự soạn</span> },
    { key: 'status', header: 'Trạng thái', cell: (m) => <MessageStatusBadge status={m.status} size="sm" /> },
    {
      key: 'error',
      header: 'Lỗi',
      hideBelow: 'md',
      className: 'max-w-[16rem]',
      cell: (m) => (m.error ? <span className="line-clamp-2 text-xs text-danger-600" title={m.error}>{m.error}</span> : ''),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      nowrap: true,
      cell: (m) => (
        <span className="inline-flex items-center gap-1">
          <Button size="icon-sm" variant="ghost" onClick={() => setViewing(m)} aria-label="Xem nội dung" title="Xem nội dung">
            <Eye />
          </Button>
          {m.status === 'failed' && (
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={() => retry.mutate(m.id)}
              loading={retry.isPending && retry.variables === m.id}
              disabled={retry.isPending}
              aria-label="Thử lại"
              title="Thử lại"
            >
              <RotateCcw />
            </Button>
          )}
        </span>
      ),
    },
  ];

  if (messages.isError) {
    return <ErrorState error={messages.error} title="Không tải được lịch sử tin nhắn" onRetry={() => void messages.refetch()} retrying={messages.isFetching} />;
  }

  const viewingLink = viewing ? (viewing.deepLink ?? zaloDeepLink(viewing.recipientPhone)) : null;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] lg:items-end">
          <Select label="Trạng thái" size="sm" options={STATUS_OPTIONS} value={status} placeholder="Tất cả" onValueChange={(v) => { setStatus(v); setPage(1); }} />
          <Select label="Học sinh" size="sm" options={studentOptions} value={studentId} placeholder="Tất cả" onValueChange={(v) => { setStudentId(v); setPage(1); }} />
          <DateInput label="Từ ngày" size="sm" value={from} onValueChange={(v) => { setFrom(v); setPage(1); }} max={to ?? undefined} />
          <DateInput label="Đến ngày" size="sm" value={to} onValueChange={(v) => { setTo(v); setPage(1); }} min={from ?? undefined} />
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={resetFilters} disabled={!status && studentId === '' && !from && !to}>
              Xoá lọc
            </Button>
            <Button size="sm" variant="secondary" leftIcon={<RefreshCw />} onClick={() => void messages.refetch()} loading={messages.isFetching && !messages.isPending}>
              Tải lại
            </Button>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        rows={pageRows}
        rowKey={(m) => m.id}
        loading={messages.isPending}
        emptyIcon={<History />}
        emptyTitle={messages.data && messages.data.length > 0 ? 'Không có tin nào khớp bộ lọc' : 'Chưa có tin nhắn nào'}
        emptyDescription={messages.data && messages.data.length > 0 ? 'Thử nới rộng bộ lọc.' : 'Tin đã gửi (hoặc chờ gửi) sẽ được ghi lại ở đây.'}
        caption="Lịch sử tin nhắn"
      />
      {filtered.length > PAGE_SIZE && <Pagination page={safePage} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />}

      <Modal
        open={viewing !== null}
        onClose={() => setViewing(null)}
        title="Nội dung tin nhắn"
        description={viewing ? `${viewing.recipientName} · ${formatPhone(viewing.recipientPhone)} · ${formatDateTime(viewing.createdAt)}` : undefined}
        footer={
          <>
            {viewingLink && (
              <a href={viewingLink} target="_blank" rel="noopener noreferrer" className="mr-auto inline-flex items-center gap-1 text-sm font-medium text-brand-600 no-underline hover:underline">
                <ExternalLink className="size-4" aria-hidden="true" /> Mở Zalo
              </a>
            )}
            <Button variant="secondary" onClick={() => setViewing(null)}>
              Đóng
            </Button>
          </>
        }
      >
        {viewing && (
          <div className="flex flex-col gap-3 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-fg-muted">
              <dt>Trạng thái</dt>
              <dd>
                <MessageStatusBadge status={viewing.status} size="sm" />
              </dd>
              <dt>Kênh</dt>
              <dd className="text-fg">{CHANNEL_LABEL[viewing.channel]}</dd>
              <dt>Mẫu</dt>
              <dd className="text-fg">{templateName(viewing.templateKey) || 'Tự soạn'}</dd>
              {viewing.providerMessageId && (
                <>
                  <dt>Mã tin (Zalo)</dt>
                  <dd className="font-mono text-xs text-fg">{viewing.providerMessageId}</dd>
                </>
              )}
              {viewing.error && (
                <>
                  <dt>Lỗi</dt>
                  <dd className="text-danger-600">{viewing.error}</dd>
                </>
              )}
            </dl>
            <Textarea value={viewing.body} readOnly rows={8} className="bg-surface-muted" aria-label="Nội dung" />
          </div>
        )}
      </Modal>
    </div>
  );
}
