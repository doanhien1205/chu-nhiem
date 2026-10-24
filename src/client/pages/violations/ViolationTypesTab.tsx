import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, RotateCcw, Tags, Trash2 } from 'lucide-react';
import { violationTypeInputSchema } from '../../../shared/schemas';
import type { Severity, ViolationType } from '../../../shared/types';
import { useViolationTypes } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { SeverityBadge } from '../../components/SeverityBadge';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox } from '../../components/ui/Checkbox';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { DataTable, type Column } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { useCurrentClass } from '../../providers/ClassContext';
import { useApplyDefaultViolationTypes, useCreateViolationType, useDeleteViolationType, useUpdateViolationType } from './api';
import { SEVERITY_OPTIONS, zodFieldErrors, type FormErrors } from './common';

/** Tab "Danh mục lỗi": bảng loại lỗi, thêm/sửa/xoá, khôi phục mặc định. */
export function ViolationTypesTab() {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const query = useViolationTypes(classId);
  const update = useUpdateViolationType();
  const del = useDeleteViolationType();
  const applyDefaults = useApplyDefaultViolationTypes();
  const [modal, setModal] = useState<{ mode: 'create' } | { mode: 'edit'; item: ViolationType } | null>(null);
  const [deleting, setDeleting] = useState<ViolationType | null>(null);
  const [confirmDefaults, setConfirmDefaults] = useState(false);

  const rows = useMemo(() => [...(query.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi')), [query.data]);
  const activeCount = rows.filter((t) => t.isActive).length;

  const toggleActive = async (t: ViolationType, isActive: boolean) => {
    try {
      await update.mutateAsync({ id: t.id, body: { isActive } });
    } catch (e) {
      toast.error('Không cập nhật được', { description: errorMessage(e) });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await del.mutateAsync(deleting.id);
      toast.success('Đã xoá loại lỗi', { description: deleting.name });
      setDeleting(null);
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  const runApplyDefaults = async () => {
    try {
      const list = await applyDefaults.mutateAsync(classId);
      toast.success('Đã khôi phục danh mục mặc định', { description: `${list.length} loại lỗi` });
      setConfirmDefaults(false);
    } catch (e) {
      toast.error('Không khôi phục được', { description: errorMessage(e) });
    }
  };

  const columns: Column<ViolationType>[] = [
    { key: 'code', header: 'Mã', nowrap: true, cell: (t) => <span className="font-mono text-xs">{t.code}</span> },
    {
      key: 'name',
      header: 'Tên lỗi',
      cell: (t) => (
        <span className={t.isActive ? undefined : 'text-fg-muted line-through'}>
          {t.name}
          {t.classId === null && (
            <Badge tone="neutral" variant="outline" size="sm" className="ml-2 align-middle">
              Dùng chung
            </Badge>
          )}
        </span>
      ),
    },
    { key: 'severity', header: 'Mức độ', nowrap: true, cell: (t) => <SeverityBadge severity={t.severity} size="sm" /> },
    { key: 'points', header: 'Điểm trừ', numeric: true, cell: (t) => `−${t.points}` },
    {
      key: 'active',
      header: 'Hoạt động',
      align: 'center',
      cell: (t) => (
        <Switch size="sm" checked={t.isActive} onCheckedChange={(c) => void toggleActive(t, c)} aria-label={`${t.isActive ? 'Tắt' : 'Bật'} loại lỗi ${t.name}`} disabled={update.isPending} />
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      nowrap: true,
      cell: (t) => (
        <div className="flex items-center justify-end gap-0.5">
          <Button size="icon-sm" variant="ghost" aria-label="Sửa" title="Sửa" onClick={() => setModal({ mode: 'edit', item: t })}>
            <Pencil />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Xoá" title="Xoá" className="hover:text-danger-600" onClick={() => setDeleting(t)}>
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Callout tone="neutral" compact>
        Danh mục lỗi và điểm trừ do nhà trường tự quy định (nội quy, quy chế thi đua) – không phải quy định của Bộ. Mức độ 1/2/3 gắn với mỗi lỗi là gợi ý ban đầu;
        khi ghi nhận, người ghi có thể điều chỉnh theo tính chất, hậu quả thực tế (TT19/2025 Điều 12).
      </Callout>
      <Card flush>
        <CardHeader
          divider
          icon={<Tags />}
          title="Danh mục lỗi"
          description={query.data ? `${rows.length} loại · ${activeCount} đang dùng` : undefined}
          actions={
            <>
              <Button size="sm" variant="secondary" leftIcon={<RotateCcw />} onClick={() => setConfirmDefaults(true)}>
                Khôi phục mặc định
              </Button>
              <Button size="sm" leftIcon={<Plus />} onClick={() => setModal({ mode: 'create' })}>
                Thêm loại lỗi
              </Button>
            </>
          }
        />
        {query.isError ? (
          <div className="p-4">
            <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
          </div>
        ) : (
          <DataTable
            bare
            dense
            columns={columns}
            rows={rows}
            rowKey={(t) => t.id}
            loading={query.isPending}
            emptyTitle="Chưa có danh mục lỗi"
            emptyDescription="Khôi phục danh mục mặc định (19 lỗi thường gặp ở THCS) hoặc tự thêm theo nội quy trường."
            emptyAction={
              <Button size="sm" leftIcon={<RotateCcw />} onClick={() => setConfirmDefaults(true)}>
                Khôi phục danh mục mặc định
              </Button>
            }
            caption="Danh mục loại lỗi"
          />
        )}
      </Card>

      {modal && <ViolationTypeModal item={modal.mode === 'edit' ? modal.item : null} existing={rows} onClose={() => setModal(null)} />}

      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá loại lỗi này?"
        description={deleting ? `"${deleting.name}". Các vi phạm đã ghi vẫn giữ tiêu đề và điểm trừ của chúng. Nếu chỉ muốn ngừng dùng, hãy tắt "Hoạt động".` : undefined}
        confirmLabel="Xoá"
        loading={del.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
      <ConfirmDialog
        open={confirmDefaults}
        title="Khôi phục danh mục mặc định?"
        description="Thêm các loại lỗi mẫu còn thiếu vào danh mục của lớp; loại lỗi đã có (trùng mã) được cập nhật theo mẫu. Vi phạm đã ghi không bị ảnh hưởng."
        confirmLabel="Khôi phục"
        loading={applyDefaults.isPending}
        onConfirm={runApplyDefaults}
        onCancel={() => setConfirmDefaults(false)}
      />
    </div>
  );
}

interface TypeForm {
  code: string;
  name: string;
  severity: Severity;
  points: number;
  isActive: boolean;
}

function ViolationTypeModal({ item, existing, onClose }: { item: ViolationType | null; existing: ViolationType[]; onClose: () => void }) {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const create = useCreateViolationType();
  const update = useUpdateViolationType();
  const pending = create.isPending || update.isPending;
  const [form, setForm] = useState<TypeForm>(() =>
    item ? { code: item.code, name: item.name, severity: item.severity, points: item.points, isActive: item.isActive } : { code: '', name: '', severity: 'nhe', points: 1, isActive: true },
  );
  const [errors, setErrors] = useState<FormErrors>({});

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const code = form.code.trim().toUpperCase().replace(/\s+/g, '_');
    const body = { classId, code, name: form.name.trim(), severity: form.severity, points: form.points, isActive: form.isActive };
    const parsed = violationTypeInputSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    if (existing.some((t) => t.code === code && t.id !== item?.id)) {
      setErrors({ code: 'Mã lỗi đã tồn tại.' });
      return;
    }
    try {
      if (item) {
        await update.mutateAsync({ id: item.id, body: { code, name: body.name, severity: body.severity, points: body.points, isActive: body.isActive } });
        toast.success('Đã cập nhật loại lỗi');
      } else {
        await create.mutateAsync(body);
        toast.success('Đã thêm loại lỗi', { description: body.name });
      }
      onClose();
    } catch (err) {
      toast.error('Không lưu được', { description: errorMessage(err) });
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={item ? 'Sửa loại lỗi' : 'Thêm loại lỗi'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" form="violation-type-form" loading={pending}>
            {item ? 'Lưu thay đổi' : 'Thêm'}
          </Button>
        </>
      }
    >
      <form id="violation-type-form" onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_1fr]">
          <Input
            label="Mã"
            required
            placeholder="DI_MUON"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            error={errors.code}
            maxLength={20}
            className="font-mono uppercase"
            autoFocus={!item}
          />
          <Input
            label="Tên lỗi"
            required
            placeholder="VD: Đi học muộn"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            error={errors.name}
            maxLength={200}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="Mức độ mặc định" options={SEVERITY_OPTIONS} value={form.severity} onValueChange={(v) => v !== '' && setForm((f) => ({ ...f, severity: v }))} error={errors.severity} />
          <NumberInput
            label="Điểm trừ thi đua"
            value={form.points}
            onValueChange={(v) => setForm((f) => ({ ...f, points: v ?? 0 }))}
            min={0}
            max={100}
            decimals={0}
            unit="điểm"
            error={errors.points}
          />
        </div>
        <Checkbox label="Đang sử dụng" description="Loại lỗi tắt sẽ không hiện trong form ghi nhận." checked={form.isActive} onCheckedChange={(c) => setForm((f) => ({ ...f, isActive: c }))} />
      </form>
    </Modal>
  );
}
