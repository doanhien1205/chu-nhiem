import { useMemo, useState, type FormEvent } from 'react';
import { fundTransactionInputSchema } from '../../../shared/schemas';
import type { FundTransaction, FundTransactionType, Student } from '../../../shared/types';
import { FUND_TX_TYPE_LABEL } from '../../../shared/labels';
import { useCreateTransaction, useUpdateTransaction } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { DateInput } from '../../components/ui/DateInput';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select, type SelectOption } from '../../components/ui/Select';
import { Tabs } from '../../components/ui/Tabs';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { compareVietnameseNames } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { categoriesOf, categoryOptions, MoneyInput, zodFieldErrors, type FormErrors } from './common';

interface FormState {
  type: FundTransactionType;
  date: string;
  category: string;
  amount: number | null;
  description: string;
  studentId: number | null;
  receiptNote: string;
}

const defaultCategory = (t: FundTransactionType) => (t === 'thu' ? 'thu_khac' : 'chi_hoat_dong');

/** Ghi thu / ghi chi / sửa giao dịch sổ quỹ (fundTransactionInputSchema). */
export function TransactionFormModal({
  tx,
  initialType,
  students,
  onClose,
}: {
  tx: FundTransaction | null;
  initialType: FundTransactionType;
  students: Student[];
  onClose: () => void;
}) {
  const { classId, today } = useCurrentClass();
  const toast = useToast();
  const create = useCreateTransaction(classId);
  const update = useUpdateTransaction(classId);
  const pending = create.isPending || update.isPending;
  const [form, setForm] = useState<FormState>(() =>
    tx
      ? {
          type: tx.type,
          date: tx.date,
          category: tx.category,
          amount: tx.amount,
          description: tx.description,
          studentId: tx.studentId,
          receiptNote: tx.receiptNote,
        }
      : { type: initialType, date: today, category: defaultCategory(initialType), amount: null, description: '', studentId: null, receiptNote: '' },
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  };

  const catOptions = useMemo(() => {
    const opts = categoryOptions(form.type);
    // giữ danh mục lạ (nhập từ nguồn khác) khi sửa
    return opts.some((o) => o.value === form.category) ? opts : [...opts, { value: form.category, label: form.category }];
  }, [form.type, form.category]);

  const studentOptions = useMemo<ReadonlyArray<SelectOption<number>>>(
    () =>
      [...students]
        .filter((s) => s.status === 'active' || s.id === form.studentId)
        .sort((a, b) => a.sortOrder - b.sortOrder || compareVietnameseNames(a.fullName, b.fullName))
        .map((s) => ({ value: s.id, label: `${s.fullName}${s.code ? ` (${s.code})` : ''}` })),
    [students, form.studentId],
  );

  const changeType = (t: FundTransactionType) =>
    setForm((f) => ({ ...f, type: t, category: categoriesOf(t).includes(f.category) ? f.category : defaultCategory(t) }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = {
      date: form.date,
      type: form.type,
      category: form.category,
      amount: form.amount ?? -1,
      description: form.description.trim(),
      studentId: form.studentId,
      receiptNote: form.receiptNote.trim(),
    };
    const parsed = fundTransactionInputSchema.safeParse(body);
    if (!parsed.success || form.amount === null || form.amount <= 0 || !body.description) {
      const errs = parsed.success ? {} : zodFieldErrors(parsed.error);
      if (form.amount === null || form.amount <= 0) errs.amount = 'Nhập số tiền lớn hơn 0.';
      if (!body.description) errs.description = 'Nhập nội dung giao dịch.';
      if (!form.date) errs.date = 'Chọn ngày.';
      setErrors(errs);
      return;
    }
    try {
      if (tx) await update.mutateAsync({ id: tx.id, body });
      else await create.mutateAsync(body);
      toast.success(tx ? 'Đã cập nhật giao dịch' : `Đã ghi ${FUND_TX_TYPE_LABEL[form.type].toLowerCase()}`, { description: body.description });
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
      title={tx ? 'Sửa giao dịch' : form.type === 'thu' ? 'Ghi thu' : 'Ghi chi'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" form="fund-tx-form" loading={pending}>
            {tx ? 'Lưu thay đổi' : 'Ghi sổ'}
          </Button>
        </>
      }
    >
      <form id="fund-tx-form" onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
        <Tabs<FundTransactionType>
          variant="segmented"
          size="sm"
          aria-label="Loại giao dịch"
          items={[
            { value: 'thu', label: 'Thu' },
            { value: 'chi', label: 'Chi' },
          ]}
          value={form.type}
          onChange={changeType}
          className="self-start"
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DateInput label="Ngày" required value={form.date} max={today} onValueChange={(v) => set('date', v ?? '')} error={errors.date} />
          <MoneyInput label="Số tiền" required value={form.amount} onValueChange={(v) => set('amount', v)} error={errors.amount} hint="VD: 150.000" />
        </div>
        <Select label="Danh mục" required options={catOptions} value={form.category} onValueChange={(v) => v !== '' && set('category', v)} error={errors.category} />
        <Input
          label="Nội dung"
          required
          placeholder={form.type === 'thu' ? 'VD: Phụ huynh ủng hộ quỹ khuyến học' : 'VD: Mua phần thưởng thi đua tháng 10'}
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          error={errors.description}
          maxLength={1000}
        />
        <Select
          label="Học sinh liên quan"
          placeholder="— Không —"
          options={studentOptions}
          value={form.studentId}
          onValueChange={(v) => set('studentId', v === '' ? null : v)}
          error={errors.studentId}
          hint="Tuỳ chọn – vd chi thăm hỏi, khen thưởng cho một học sinh."
        />
        <Textarea
          label="Ghi chú chứng từ"
          rows={2}
          maxLength={500}
          placeholder="Số hoá đơn, người nhận, nơi lưu chứng từ…"
          value={form.receiptNote}
          onChange={(e) => set('receiptNote', e.target.value)}
          error={errors.receiptNote}
        />
      </form>
    </Modal>
  );
}
