import { useState, type FormEvent } from 'react';
import { fundItemInputSchema } from '../../../shared/schemas';
import type { FundItem, FundItemKind, Semester } from '../../../shared/types';
import { useCreateFundItem, useUpdateFundItem } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { DateInput } from '../../components/ui/DateInput';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select, type SelectOption } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { useCurrentClass } from '../../providers/ClassContext';
import { KIND_OPTIONS, MoneyInput, zodFieldErrors, type FormErrors } from './common';

const SEMESTER_OPTIONS: ReadonlyArray<SelectOption<string>> = [
  { value: 'all', label: 'Cả năm / không theo học kì' },
  { value: '1', label: 'Học kì I' },
  { value: '2', label: 'Học kì II' },
];

interface FormState {
  name: string;
  kind: FundItemKind;
  amount: number | null;
  dueDate: string | null;
  semester: Semester | null;
  description: string;
  isActive: boolean;
}

/** Thêm/sửa khoản thu (fundItemInputSchema). */
export function ItemFormModal({ item, onClose, onSaved }: { item: FundItem | null; onClose: () => void; onSaved?: (item: FundItem) => void }) {
  const { classId, semester } = useCurrentClass();
  const toast = useToast();
  const create = useCreateFundItem(classId);
  const update = useUpdateFundItem(classId);
  const pending = create.isPending || update.isPending;
  const [form, setForm] = useState<FormState>(() =>
    item
      ? {
          name: item.name,
          kind: item.kind,
          amount: item.amount,
          dueDate: item.dueDate,
          semester: item.semester,
          description: item.description,
          isActive: item.isActive,
        }
      : { name: '', kind: 'quy_lop', amount: null, dueDate: null, semester, description: '', isActive: true },
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = {
      name: form.name.trim(),
      kind: form.kind,
      amount: form.amount ?? -1,
      dueDate: form.dueDate,
      semester: form.semester,
      description: form.description,
      isActive: form.isActive,
    };
    const parsed = fundItemInputSchema.safeParse(body);
    if (!parsed.success || form.amount === null) {
      const errs = parsed.success ? {} : zodFieldErrors(parsed.error);
      if (!body.name) errs.name = 'Nhập tên khoản thu.';
      if (form.amount === null) errs.amount = 'Nhập số tiền mỗi học sinh.';
      setErrors(errs);
      return;
    }
    try {
      const saved = item ? await update.mutateAsync({ id: item.id, body }) : await create.mutateAsync(body);
      toast.success(item ? 'Đã cập nhật khoản thu' : 'Đã tạo khoản thu', { description: saved.name });
      onSaved?.(saved);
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
      title={item ? 'Sửa khoản thu' : 'Thêm khoản thu'}
      description="Số tiền tính cho mỗi học sinh; học sinh được miễn ghi nhận riêng ở bảng trạng thái."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" form="fund-item-form" loading={pending}>
            {item ? 'Lưu thay đổi' : 'Thêm'}
          </Button>
        </>
      }
    >
      <form id="fund-item-form" onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
        <Input
          label="Tên khoản thu"
          required
          placeholder="VD: Quỹ lớp học kì I"
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          error={errors.name}
          maxLength={200}
          autoFocus
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="Loại" options={KIND_OPTIONS} value={form.kind} onValueChange={(v) => v !== '' && set('kind', v)} error={errors.kind} />
          <MoneyInput label="Số tiền / học sinh" required value={form.amount} onValueChange={(v) => set('amount', v)} error={errors.amount} hint="VD: 150.000" />
          <DateInput label="Hạn nộp" value={form.dueDate} onValueChange={(v) => set('dueDate', v)} error={errors.dueDate} />
          <Select
            label="Học kì"
            options={SEMESTER_OPTIONS}
            value={form.semester === null ? 'all' : String(form.semester)}
            onValueChange={(v) => set('semester', v === '1' ? 1 : v === '2' ? 2 : null)}
          />
        </div>
        <Textarea
          label="Mô tả"
          rows={3}
          maxLength={2000}
          placeholder="Mục đích thu, căn cứ thoả thuận với Ban đại diện CMHS…"
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          error={errors.description}
        />
        <Switch
          checked={form.isActive}
          onCheckedChange={(v) => set('isActive', v)}
          label="Đang hoạt động"
          description="Khoản ngừng hoạt động không hiện ở tổng quan và ma trận theo học sinh."
        />
      </form>
    </Modal>
  );
}
