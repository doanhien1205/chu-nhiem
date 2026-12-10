import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { CircleCheck, ExternalLink, Send, Settings, Users } from 'lucide-react';
import type { Channel, SendResult, Student } from '../../../shared/types';
import { CHANNEL_LABEL, GUARDIAN_RELATION_LABEL } from '../../../shared/labels';
import * as ep from '../../api/endpoints';
import { useCurrentClass, useMessageTemplates, useSendMessages, useStudents, useZaloStatus } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox } from '../../components/ui/Checkbox';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { SearchInput } from '../../components/ui/SearchInput';
import { Select } from '../../components/ui/Select';
import { Skeleton, SkeletonText } from '../../components/ui/Skeleton';
import { Switch } from '../../components/ui/Switch';
import { DataTable, type Column } from '../../components/ui/Table';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatPhone, matchesSearch } from '../../lib/format';
import { useDebounce } from '../../lib/useDebounce';
import {
  AUTO_PLACEHOLDERS,
  CHANNEL_NOTE,
  MessageStatusBadge,
  cleanParams,
  extractPlaceholders,
  placeholderLabel,
} from './shared';

export interface ComposeTabProps {
  /** Gọi sau khi gửi xong (để trang chuyển sang tab hàng chờ khi kênh thủ công) */
  onSent: (results: SendResult[], provider: Channel) => void;
}

type Mode = 'template' | 'custom';
const CUSTOM_KEY = '__custom__';

interface ComposeParams {
  studentId: number | null;
  template: string | null;
  params: Record<string, string>;
  violationId: number | null;
}

/** Đọc tham số điền sẵn từ URL: ?studentId=&template=&params=<JSON>&violationId= */
function parseComposeParams(sp: URLSearchParams): ComposeParams {
  const num = (v: string | null): number | null => {
    const n = Number(v);
    return v && Number.isInteger(n) && n > 0 ? n : null;
  };
  let params: Record<string, string> = {};
  const raw = sp.get('params');
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v === 'string' || typeof v === 'number') params[k] = String(v);
        }
      }
    } catch {
      params = {};
    }
  }
  return { studentId: num(sp.get('studentId')), template: sp.get('template'), params, violationId: num(sp.get('violationId')) };
}

export function ComposeTab({ onSent }: ComposeTabProps) {
  const { classId } = useCurrentClass();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const students = useStudents(classId, { status: 'active' });
  const templates = useMessageTemplates();
  const zalo = useZaloStatus();
  const send = useSendMessages(classId);

  // Tham số điền sẵn chỉ đọc một lần khi vào trang
  const [initial] = useState(() => parseComposeParams(searchParams));
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set(initial.studentId ? [initial.studentId] : []));
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<Mode>('template');
  const [templateKey, setTemplateKey] = useState<string>(initial.template ?? '');
  const [customBody, setCustomBody] = useState('');
  const [params, setParams] = useState<Record<string, string>>(initial.params);
  const [allGuardians, setAllGuardians] = useState(false);
  const [results, setResults] = useState<SendResult[] | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const provider: Channel = zalo.data?.provider ?? 'manual';

  // ----- Học sinh -----
  const sortedStudents = useMemo(() => {
    const list = [...(students.data ?? [])];
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.fullName.localeCompare(b.fullName, 'vi'));
    return list;
  }, [students.data]);
  const visibleStudents = useMemo(
    () => sortedStudents.filter((s) => matchesSearch(`${s.fullName} ${s.code}`, search)),
    [sortedStudents, search],
  );
  const selectedIds = useMemo(() => sortedStudents.filter((s) => selected.has(s.id)).map((s) => s.id), [sortedStudents, selected]);
  const studentName = (id: number | null): string => sortedStudents.find((s) => s.id === id)?.fullName ?? (id ? `HS #${id}` : '—');

  const toggle = (id: number, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  const selectVisible = () => setSelected((prev) => new Set([...prev, ...visibleStudents.map((s) => s.id)]));
  const clearSelection = () => setSelected(new Set());
  const allVisibleSelected = visibleStudents.length > 0 && visibleStudents.every((s) => selected.has(s.id));
  const someVisibleSelected = visibleStudents.some((s) => selected.has(s.id));

  // ----- Mẫu / nội dung -----
  const templateList = templates.data ?? [];
  const effectiveKey = templateKey && templateList.some((t) => t.key === templateKey) ? templateKey : (templateList[0]?.key ?? '');
  const currentTemplate = templateList.find((t) => t.key === effectiveKey);
  const bodySource = mode === 'template' ? (currentTemplate?.body ?? '') : customBody;
  const manualKeys = useMemo(() => {
    const fromBody = extractPlaceholders(bodySource).filter((k) => !AUTO_PLACEHOLDERS.has(k));
    const fromParams = Object.keys(params).filter((k) => params[k] && !AUTO_PLACEHOLDERS.has(k) && !fromBody.includes(k));
    return [...fromBody, ...fromParams];
  }, [bodySource, params]);
  const templateOptions = useMemo(
    () => [...templateList.map((t) => ({ value: t.key, label: t.name })), { value: CUSTOM_KEY, label: 'Tự soạn nội dung…' }],
    [templateList],
  );

  const hasContent = mode === 'template' ? effectiveKey !== '' : customBody.trim() !== '';

  // ----- Xem trước (học sinh đầu tiên) -----
  const debouncedBody = useDebounce(customBody, 400);
  const debouncedParams = useDebounce(params, 400);
  const firstId = selectedIds[0] ?? null;
  const previewInput = useMemo<ep.MessagePreviewBody | null>(() => {
    if (!firstId) return null;
    if (mode === 'template') return effectiveKey ? { studentId: firstId, templateKey: effectiveKey, params: cleanParams(debouncedParams) } : null;
    return debouncedBody.trim() ? { studentId: firstId, body: debouncedBody, params: cleanParams(debouncedParams) } : null;
  }, [firstId, mode, effectiveKey, debouncedBody, debouncedParams]);

  const preview = useQuery({
    queryKey: [...keys.messagesScope(classId), 'preview', previewInput],
    queryFn: () => {
      if (!previewInput) throw new Error('Chưa đủ dữ liệu xem trước');
      return ep.previewMessage(previewInput);
    },
    enabled: previewInput !== null,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 30_000,
  });

  const recipients = preview.data?.recipients ?? [];
  const willReceive = (r: (typeof recipients)[number]): boolean => {
    if (!r.notify) return false;
    if (allGuardians) return true;
    const primary = recipients.find((x) => x.notify && x.isPrimary) ?? recipients.find((x) => x.notify);
    return primary?.guardianId === r.guardianId;
  };

  // ----- Gửi -----
  const canSend = selectedIds.length > 0 && hasContent && !send.isPending;
  const doSend = async () => {
    setConfirmOpen(false);
    const body: ep.MessageSendBody = {
      studentIds: selectedIds,
      params: cleanParams(params),
      allGuardians,
      ...(mode === 'template' ? { templateKey: effectiveKey } : { body: customBody }),
      ...(initial.violationId ? { relatedType: 'violation', relatedId: initial.violationId } : {}),
    };
    try {
      const res = await send.mutateAsync(body);
      setResults(res.results);
      const sent = res.results.filter((r) => r.status === 'sent').length;
      const failed = res.results.filter((r) => r.status === 'failed').length;
      const manual = res.results.filter((r) => r.status === 'manual_pending').length;
      const parts = [sent && `${sent} đã gửi`, manual && `${manual} chờ gửi thủ công`, failed && `${failed} lỗi`].filter(Boolean).join(', ');
      if (failed > 0 && sent === 0 && manual === 0) toast.error('Gửi tin không thành công', { description: parts });
      else toast.success(`Đã xử lý ${res.results.length} tin nhắn`, { description: parts });
      onSent(res.results, provider);
    } catch (e) {
      toast.error('Không gửi được tin nhắn', { description: errorMessage(e) });
    }
  };

  const resultColumns: Column<SendResult>[] = [
    {
      key: 'recipient',
      header: 'Người nhận',
      cell: (r) => (
        <div>
          <p className="font-medium">{r.recipientName}</p>
          <p className="text-xs text-fg-muted">{studentName(r.studentId)}</p>
        </div>
      ),
    },
    { key: 'status', header: 'Trạng thái', cell: (r) => <MessageStatusBadge status={r.status} size="sm" /> },
    { key: 'channel', header: 'Kênh', cell: (r) => CHANNEL_LABEL[r.channel], hideBelow: 'md' },
    { key: 'error', header: 'Ghi chú', cell: (r) => (r.error ? <span className="text-danger-600">{r.error}</span> : ''), className: 'max-w-xs' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) =>
        r.deepLink ? (
          <a href={r.deepLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
            Mở Zalo <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Kênh đang dùng */}
      {zalo.isError ? (
        <ErrorState error={zalo.error} title="Không đọc được cấu hình Zalo" onRetry={() => void zalo.refetch()} retrying={zalo.isFetching} compact />
      ) : (
        <Callout
          tone={provider === 'mock' ? 'warning' : 'info'}
          compact
          title={
            zalo.isPending ? (
              <Skeleton className="h-4 w-48" />
            ) : (
              <>
                Kênh gửi: <span className="text-brand-700 dark:text-brand-300">{CHANNEL_LABEL[provider]}</span>
              </>
            )
          }
          actions={
            <Link to="/cai-dat?tab=zalo" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 no-underline hover:underline">
              <Settings className="size-3.5" aria-hidden="true" />
              Đổi kênh trong Cài đặt
            </Link>
          }
        >
          {!zalo.isPending && CHANNEL_NOTE[provider]}
        </Callout>
      )}

      {initial.violationId && (
        <Callout tone="neutral" compact>
          Tin nhắn này sẽ được gắn với vi phạm #{initial.violationId} trong hồ sơ học sinh.
        </Callout>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Cột trái: người nhận + nội dung */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader
              icon={<Users />}
              title="Người nhận"
              description="Chọn học sinh; tin sẽ gửi tới phụ huynh của các em."
              actions={
                <Badge tone={selectedIds.length ? 'brand' : 'neutral'}>
                  Đã chọn {selectedIds.length}/{sortedStudents.length}
                </Badge>
              }
            />
            {students.isError ? (
              <ErrorState error={students.error} onRetry={() => void students.refetch()} retrying={students.isFetching} compact />
            ) : (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <SearchInput value={search} onValueChange={setSearch} placeholder="Tìm theo tên hoặc mã (không dấu)…" size="sm" className="min-w-0 flex-1" />
                  <Button size="sm" variant="secondary" onClick={selectVisible} disabled={visibleStudents.length === 0 || allVisibleSelected}>
                    Chọn tất cả{search ? ' (đang hiện)' : ''}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={clearSelection} disabled={selected.size === 0}>
                    Bỏ chọn
                  </Button>
                </div>
                <div className="max-h-72 overflow-y-auto rounded-md border border-border scrollbar-thin">
                  {students.isPending ? (
                    <SkeletonText lines={5} className="p-3" />
                  ) : visibleStudents.length === 0 ? (
                    <p className="p-4 text-center text-sm text-fg-muted">{sortedStudents.length === 0 ? 'Lớp chưa có học sinh đang học.' : 'Không có học sinh khớp từ khoá.'}</p>
                  ) : (
                    <ul className="divide-y divide-border">
                      <li className="bg-surface-muted px-3 py-1.5">
                        <Checkbox
                          label={<span className="text-xs font-semibold tracking-wide text-fg-muted uppercase">Tất cả đang hiện</span>}
                          checked={allVisibleSelected}
                          indeterminate={!allVisibleSelected && someVisibleSelected}
                          onCheckedChange={(c) => (c ? selectVisible() : setSelected((prev) => new Set([...prev].filter((id) => !visibleStudents.some((s) => s.id === id)))))}
                        />
                      </li>
                      {visibleStudents.map((s: Student) => (
                        <li key={s.id} className={cn('px-3 py-1.5', selected.has(s.id) && 'bg-brand-50/60 dark:bg-brand-950/40')}>
                          <Checkbox
                            checked={selected.has(s.id)}
                            onCheckedChange={(c) => toggle(s.id, c)}
                            label={s.fullName}
                            description={s.code ? `Mã: ${s.code}` : undefined}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </Card>

          <Card>
            <CardHeader title="Nội dung" description="Chọn mẫu tin hoặc tự soạn; placeholder {{…}} sẽ được thay bằng dữ liệu thật." />
            <div className="flex flex-col gap-3">
              {templates.isError ? (
                <ErrorState error={templates.error} title="Không tải được mẫu tin" onRetry={() => void templates.refetch()} retrying={templates.isFetching} compact />
              ) : (
                <Select
                  label="Mẫu tin nhắn"
                  options={templateOptions}
                  value={mode === 'custom' ? CUSTOM_KEY : effectiveKey}
                  disabled={templates.isPending}
                  onValueChange={(v) => {
                    if (v === CUSTOM_KEY) setMode('custom');
                    else {
                      setMode('template');
                      setTemplateKey(v);
                    }
                  }}
                />
              )}
              {mode === 'template' ? (
                <Textarea
                  label="Nội dung mẫu"
                  value={currentTemplate?.body ?? ''}
                  readOnly
                  rows={6}
                  className="bg-surface-muted font-mono text-[13px]"
                  hint="Sửa mẫu trong tab “Mẫu tin nhắn”. Chọn “Tự soạn nội dung…” để viết tin riêng."
                />
              ) : (
                <Textarea
                  label="Nội dung tự soạn"
                  value={customBody}
                  onChange={(e) => setCustomBody(e.target.value)}
                  rows={6}
                  maxLength={4000}
                  showCount
                  placeholder={'Kính gửi {{ten_ph}} – PHHS em {{ten_hs}}, lớp {{lop}}.\n…'}
                  hint="Có thể dùng placeholder: {{ten_hs}}, {{ten_ph}}, {{lop}}, {{gvcn}}, {{sdt_gvcn}}, {{ngay}}…"
                />
              )}

              {manualKeys.length > 0 && (
                <fieldset className="rounded-md border border-border p-3">
                  <legend className="px-1 text-sm font-medium">Tham số bổ sung</legend>
                  <p className="mb-2 text-xs text-fg-muted">Các placeholder dưới đây không tự điền được từ hồ sơ – hãy nhập nội dung (dùng chung cho mọi học sinh được chọn).</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {manualKeys.map((k) => (
                      <Input
                        key={k}
                        label={
                          <>
                            {placeholderLabel(k)} <code className="ml-1 font-mono text-xs text-fg-subtle">{`{{${k}}}`}</code>
                          </>
                        }
                        value={params[k] ?? ''}
                        onChange={(e) => setParams((p) => ({ ...p, [k]: e.target.value }))}
                        size="sm"
                      />
                    ))}
                  </div>
                </fieldset>
              )}

              <Switch
                checked={allGuardians}
                onCheckedChange={setAllGuardians}
                label="Gửi mọi phụ huynh có nhận thông báo"
                description="Mặc định chỉ gửi phụ huynh chính (hoặc phụ huynh đầu tiên bật nhận thông báo)."
              />
            </div>
          </Card>
        </div>

        {/* Cột phải: xem trước + gửi */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader
              title="Xem trước"
              description={firstId ? `Nội dung thực tế cho em ${studentName(firstId)}${selectedIds.length > 1 ? ` (và ${selectedIds.length - 1} học sinh khác)` : ''}.` : 'Chọn ít nhất một học sinh để xem trước.'}
            />
            {!previewInput ? (
              <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-fg-muted">
                {!firstId ? 'Chưa chọn học sinh.' : 'Chưa có nội dung để xem trước.'}
              </p>
            ) : preview.isError ? (
              <ErrorState error={preview.error} title="Không xem trước được" onRetry={() => void preview.refetch()} retrying={preview.isFetching} compact />
            ) : preview.isPending ? (
              <SkeletonText lines={6} />
            ) : (
              <div className="flex flex-col gap-3">
                <div className={cn('rounded-md border border-border bg-surface-muted p-3 text-sm leading-relaxed whitespace-pre-wrap', preview.isFetching && 'opacity-60')}>
                  {preview.data.body}
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-semibold tracking-wide text-fg-muted uppercase">Phụ huynh của em {studentName(firstId)}</p>
                  {recipients.length === 0 ? (
                    <Callout tone="warning" compact>
                      Học sinh chưa có phụ huynh nào – hãy bổ sung trong hồ sơ học sinh.
                    </Callout>
                  ) : (
                    <ul className="divide-y divide-border rounded-md border border-border">
                      {recipients.map((r) => {
                        const receive = willReceive(r);
                        return (
                          <li key={r.guardianId} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm', !receive && 'text-fg-muted')}>
                            <span className="inline-flex shrink-0 [&>svg]:size-4" aria-hidden="true">
                              {receive ? <CircleCheck className="text-success-600" /> : <span className="inline-block size-4" />}
                            </span>
                            <span className="font-medium text-fg">{r.name}</span>
                            <span>{GUARDIAN_RELATION_LABEL[r.relation]}</span>
                            <span className="tabular-nums">{formatPhone(r.phone) || '— chưa có SĐT'}</span>
                            {r.zaloPhone && r.zaloPhone !== r.phone && <span className="tabular-nums text-xs">Zalo: {formatPhone(r.zaloPhone)}</span>}
                            <span className="ml-auto flex flex-wrap gap-1">
                              {r.isPrimary && (
                                <Badge size="sm" tone="brand">
                                  PH chính
                                </Badge>
                              )}
                              {r.zaloUserId && (
                                <Badge size="sm" tone="info">
                                  Đã ghép OA
                                </Badge>
                              )}
                              <Badge size="sm" tone={r.notify ? 'success' : 'neutral'} variant="outline">
                                {r.notify ? 'Nhận thông báo' : 'Tắt thông báo'}
                              </Badge>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-fg-muted">
                {selectedIds.length === 0
                  ? 'Chưa chọn học sinh.'
                  : `Sẽ gửi cho phụ huynh của ${selectedIds.length} học sinh qua kênh ${CHANNEL_LABEL[provider]}.`}
              </p>
              <Button leftIcon={<Send />} disabled={!canSend} loading={send.isPending} loadingText="Đang gửi…" onClick={() => (selectedIds.length > 1 ? setConfirmOpen(true) : void doSend())}>
                Gửi
              </Button>
            </div>
          </Card>

          {results && (
            <Card>
              <CardHeader title="Kết quả gửi" actions={<Button size="xs" variant="ghost" onClick={() => setResults(null)}>Ẩn</Button>} />
              <DataTable columns={resultColumns} rows={results} rowKey={(r) => r.messageId} dense emptyTitle="Không có kết quả" />
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={`Gửi tin cho phụ huynh của ${selectedIds.length} học sinh?`}
        description={`Kênh: ${CHANNEL_LABEL[provider]}. Nội dung đã được xem trước với học sinh đầu tiên; mỗi học sinh sẽ nhận bản riêng với dữ liệu của mình.`}
        confirmLabel="Gửi ngay"
        onConfirm={doSend}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
