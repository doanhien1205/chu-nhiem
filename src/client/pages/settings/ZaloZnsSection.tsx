import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, FileCheck, Send } from 'lucide-react';
import type { ZaloStatus, ZaloTestSendResult, ZnsTemplateInfo } from '../../../shared/types';
import { CHANNEL_LABEL, MESSAGE_STATUS_LABEL } from '../../../shared/labels';
import * as ep from '../../api/endpoints';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Switch } from '../../components/ui/Switch';
import { DataTable, type Column } from '../../components/ui/Table';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { useApplyZaloStatus } from './zaloShared';

const TEMPLATE_COLUMNS: Column<ZnsTemplateInfo>[] = [
  { key: 'templateId', header: 'Mã mẫu', nowrap: true, cell: (t) => <code className="font-mono text-xs">{t.templateId}</code> },
  { key: 'templateName', header: 'Tên mẫu' },
  {
    key: 'status',
    header: 'Trạng thái',
    cell: (t) => (
      <Badge tone={/enable|approved|active/i.test(t.status) ? 'success' : /reject|disable/i.test(t.status) ? 'danger' : 'warning'} size="sm">
        {t.status}
      </Badge>
    ),
  },
  {
    key: 'params',
    header: 'Tham số',
    cell: (t) =>
      t.params.length === 0 ? (
        <span className="text-fg-subtle">—</span>
      ) : (
        <span className="flex flex-wrap gap-1">
          {t.params.map((p) => (
            <code key={p.name} className="rounded bg-surface-muted px-1 font-mono text-[11px]" title={`${p.type ?? ''}${p.require ? ' · bắt buộc' : ''}`}>
              {p.name}
              {p.require && <span className="text-danger-600">*</span>}
            </code>
          ))}
        </span>
      ),
  },
];

export function ZaloZnsSection({ status }: { status: ZaloStatus }) {
  const toast = useToast();
  const applyStatus = useApplyZaloStatus();

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => ep.updateZaloConfig({ zns: { enabled } }),
    onSuccess: (s, enabled) => {
      toast.success(enabled ? 'Đã bật ZNS' : 'Đã tắt ZNS');
      return applyStatus(s);
    },
    onError: (e) => toast.error('Không cập nhật được', { description: errorMessage(e) }),
  });

  const templates = useQuery({ queryKey: keys.znsTemplates(), queryFn: ep.getZnsTemplates, enabled: false, retry: false, staleTime: 5 * 60_000 });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          icon={<FileCheck />}
          title="ZNS – ZBS Template Message"
          description="Tin theo mẫu đã duyệt gửi tới số điện thoại, không cần phụ huynh quan tâm OA. Cần OA xác thực và tài khoản ZBS có số dư."
          actions={<Switch checked={status.zns.enabled} onCheckedChange={(v) => toggle.mutate(v)} disabled={toggle.isPending} label="Bật ZNS" labelLeft />}
        />
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" leftIcon={<Download />} onClick={() => void templates.refetch()} loading={templates.isFetching} disabled={!status.oa.configured || !status.oa.hasAccessToken}>
              Tải danh sách mẫu ZNS
            </Button>
            <span className="text-xs text-fg-muted">Lấy từ OA đã kết nối. Dùng mã mẫu để khai báo trong Tin nhắn › Mẫu tin nhắn (ô “Mã mẫu ZNS” và ánh xạ tham số).</span>
          </div>
          {templates.isError ? (
            <ErrorState error={templates.error} title="Không tải được mẫu ZNS" onRetry={() => void templates.refetch()} retrying={templates.isFetching} compact />
          ) : templates.data ? (
            <DataTable columns={TEMPLATE_COLUMNS} rows={templates.data} rowKey={(t) => t.templateId} dense emptyTitle="OA chưa có mẫu ZNS nào" emptyDescription="Tạo và gửi duyệt mẫu tại oa.zalo.me › ZNS." caption="Mẫu ZNS" />
          ) : null}
        </div>
      </Card>

      <TestSendCard status={status} />
    </div>
  );
}

function TestSendCard({ status }: { status: ZaloStatus }) {
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [userId, setUserId] = useState('');
  const [body, setBody] = useState('Xin chào, đây là tin thử nghiệm từ ứng dụng Sổ chủ nhiệm. Vui lòng bỏ qua tin này.');
  const [result, setResult] = useState<ZaloTestSendResult | null>(null);

  const send = useMutation({
    mutationFn: (input: { phone?: string; userId?: string; body: string }) => ep.zaloTestSend(input),
    onSuccess: (r) => {
      setResult(r);
      if (r.status === 'failed') toast.error('Gửi thử thất bại', { description: r.error ?? undefined });
      else toast.success(`Gửi thử: ${MESSAGE_STATUS_LABEL[r.status]}`, { description: CHANNEL_LABEL[r.channel] });
    },
    onError: (e) => toast.error('Không gửi thử được', { description: errorMessage(e) }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = phone.trim();
    const u = userId.trim();
    if (!p && !u) {
      toast.warning('Nhập số điện thoại hoặc Zalo user ID để gửi thử');
      return;
    }
    if (!body.trim()) {
      toast.warning('Nhập nội dung tin thử');
      return;
    }
    send.mutate({ ...(p ? { phone: p } : {}), ...(u ? { userId: u } : {}), body: body.trim() });
  };

  return (
    <Card>
      <CardHeader icon={<Send />} title="Gửi thử" description={`Gửi một tin thử bằng kênh đang chọn (${CHANNEL_LABEL[status.provider]}) để kiểm tra cấu hình; tin thử không ghi vào lịch sử lớp.`} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Số điện thoại" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0912 345 678" hint="Dùng cho ZNS và gửi thủ công." />
          <Input label="Zalo user ID (người quan tâm OA)" value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="Lấy từ bảng Người quan tâm" className="font-mono" hint="Dùng cho kênh OA." />
        </div>
        <Textarea label="Nội dung" value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={1000} showCount />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="secondary" leftIcon={<Send />} loading={send.isPending}>
            Gửi thử
          </Button>
        </div>
      </form>
      {result && (
        <Callout tone={result.status === 'failed' ? 'danger' : result.status === 'manual_pending' ? 'warning' : 'success'} compact className="mt-3" title={`Kết quả: ${MESSAGE_STATUS_LABEL[result.status]} (${CHANNEL_LABEL[result.channel]})`}>
          {result.error && <p>{result.error}</p>}
          {result.deepLink && (
            <a href={result.deepLink} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-600 hover:underline">
              Mở Zalo để gửi thủ công
            </a>
          )}
        </Callout>
      )}
    </Card>
  );
}
