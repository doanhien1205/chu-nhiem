import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { MessageTemplate } from '../../../shared/types';
import type { MessageTemplateInput } from '../../../shared/schemas';
import * as ep from '../../api/endpoints';
import { useMessageTemplates, useZaloStatus } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DataTable, type Column } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { TemplateEditorModal } from './TemplateEditorModal';

function toBody(t: Pick<MessageTemplate, 'key' | 'name' | 'body' | 'znsTemplateId' | 'znsParamMap'>): ep.MessageTemplateBody {
  return { key: t.key, name: t.name, body: t.body, znsTemplateId: t.znsTemplateId, znsParamMap: t.znsParamMap };
}

type EditorState = { open: false } | { open: true; template: MessageTemplate | null };

export function TemplatesTab() {
  const qc = useQueryClient();
  const toast = useToast();
  const templates = useMessageTemplates();
  const zalo = useZaloStatus();
  const showZns = zalo.data?.provider === 'zns' || zalo.data?.zns.enabled === true;

  const [editor, setEditor] = useState<EditorState>({ open: false });
  const [deleting, setDeleting] = useState<MessageTemplate | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const list = useMemo(() => templates.data ?? [], [templates.data]);
  const existingKeys = useMemo(() => new Set(list.map((t) => t.key)), [list]);

  const saveAll = useMutation({
    mutationFn: (next: ep.MessageTemplateBody[]) => ep.saveMessageTemplates(next),
    onSuccess: (data) => {
      if (Array.isArray(data)) qc.setQueryData(keys.templates(), data);
      return qc.invalidateQueries({ queryKey: keys.templates() });
    },
  });

  const reset = useMutation({
    mutationFn: () => ep.resetMessageTemplates(),
    onSuccess: (data) => {
      if (Array.isArray(data)) qc.setQueryData(keys.templates(), data);
      toast.success('Đã khôi phục mẫu mặc định');
      setResetOpen(false);
      return qc.invalidateQueries({ queryKey: keys.templates() });
    },
    onError: (e) => toast.error('Không khôi phục được', { description: errorMessage(e) }),
  });

  const handleSave = async (input: MessageTemplateInput) => {
    const exists = list.some((t) => t.key === input.key);
    const next = exists ? list.map((t) => (t.key === input.key ? toBody({ ...t, ...input }) : toBody(t))) : [...list.map(toBody), toBody(input)];
    try {
      await saveAll.mutateAsync(next);
      toast.success(exists ? `Đã lưu mẫu “${input.name}”` : `Đã thêm mẫu “${input.name}”`);
      setEditor({ open: false });
    } catch (e) {
      toast.error('Không lưu được mẫu', { description: errorMessage(e) });
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await saveAll.mutateAsync(list.filter((t) => t.key !== deleting.key).map(toBody));
      toast.success(`Đã xoá mẫu “${deleting.name}”`);
      setDeleting(null);
    } catch (e) {
      toast.error('Không xoá được mẫu', { description: errorMessage(e) });
    }
  };

  const columns: Column<MessageTemplate>[] = [
    {
      key: 'name',
      header: 'Mẫu tin',
      cell: (t) => (
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 font-medium">
            {t.name}
            {t.isSystem && (
              <Badge size="sm" tone="brand" variant="outline">
                Hệ thống
              </Badge>
            )}
          </p>
          <p className="font-mono text-xs text-fg-muted">{t.key}</p>
        </div>
      ),
    },
    {
      key: 'body',
      header: 'Nội dung',
      hideBelow: 'md',
      className: 'max-w-md',
      cell: (t) => <p className="line-clamp-2 text-xs text-fg-muted whitespace-pre-line">{t.body}</p>,
    },
    ...(showZns
      ? [
          {
            key: 'zns',
            header: 'ZNS',
            hideBelow: 'lg' as const,
            cell: (t: MessageTemplate) =>
              t.znsTemplateId ? (
                <span className="font-mono text-xs" title={`${Object.keys(t.znsParamMap).length} tham số ánh xạ`}>
                  {t.znsTemplateId}
                </span>
              ) : (
                <span className="text-xs text-fg-subtle">Chưa cấu hình</span>
              ),
          },
        ]
      : []),
    {
      key: 'actions',
      header: '',
      align: 'right',
      nowrap: true,
      cell: (t) => (
        <span className="inline-flex items-center gap-1">
          <Button size="icon-sm" variant="ghost" aria-label="Sửa" title="Sửa" onClick={() => setEditor({ open: true, template: t })}>
            <Pencil />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Xoá" title={t.isSystem ? 'Mẫu hệ thống không xoá được' : 'Xoá'} disabled={t.isSystem} onClick={() => setDeleting(t)}>
            <Trash2 />
          </Button>
        </span>
      ),
    },
  ];

  if (templates.isError) {
    return <ErrorState error={templates.error} title="Không tải được mẫu tin" onRetry={() => void templates.refetch()} retrying={templates.isFetching} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg-muted">
          {list.length} mẫu. Mẫu hệ thống có thể sửa nội dung nhưng không xoá được.
          {showZns && ' Kênh ZNS đang bật: mỗi mẫu cần mã mẫu ZNS và ánh xạ tham số.'}
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" leftIcon={<RotateCcw />} onClick={() => setResetOpen(true)}>
            Khôi phục mẫu mặc định
          </Button>
          <Button size="sm" leftIcon={<Plus />} onClick={() => setEditor({ open: true, template: null })}>
            Thêm mẫu
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={list}
        rowKey={(t) => t.key}
        loading={templates.isPending}
        emptyIcon={<FileText />}
        emptyTitle="Chưa có mẫu tin nào"
        emptyDescription="Khôi phục mẫu mặc định hoặc thêm mẫu mới."
        emptyAction={
          <Button size="sm" variant="secondary" onClick={() => setResetOpen(true)}>
            Khôi phục mẫu mặc định
          </Button>
        }
        caption="Danh sách mẫu tin nhắn"
      />

      <Callout tone="neutral" compact>
        Placeholder về học sinh, phụ huynh, lớp, trường, năm học, học kì, GVCN và ngày được điền tự động. Các placeholder còn lại (nội dung, môn, điểm, số buổi nghỉ…) được
        nhập ở màn Soạn tin hoặc điền sẵn khi bấm “Gửi Zalo” từ trang Cảnh báo.
      </Callout>

      <TemplateEditorModal
        open={editor.open}
        template={editor.open ? editor.template : null}
        existingKeys={existingKeys}
        showZns={showZns}
        saving={saveAll.isPending}
        onClose={() => setEditor({ open: false })}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title={`Xoá mẫu “${deleting?.name ?? ''}”?`}
        description="Các tin đã gửi bằng mẫu này vẫn được giữ trong lịch sử."
        confirmLabel="Xoá mẫu"
        loading={saveAll.isPending}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />

      <ConfirmDialog
        open={resetOpen}
        tone="danger"
        title="Khôi phục mẫu mặc định?"
        description="Các mẫu hệ thống sẽ được đặt lại về nội dung gốc; nội dung bạn đã sửa sẽ mất."
        confirmLabel="Khôi phục"
        loading={reset.isPending}
        onConfirm={() => reset.mutate()}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
