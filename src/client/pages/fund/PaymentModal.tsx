import { useState, type FormEvent } from 'react';
import { BadgeCheck, Trash2 } from 'lucide-react';
import { fundPaymentInputSchema } from '../../../shared/schemas';
import type { FundItem, FundPayment, FundStudentItemStatus, PaymentMethod } from '../../../shared/types';
import { PAYMENT_METHOD_LABEL, formatVND } from '../../../shared/labels';
import { useDeleteFundPayment, useRecordPayment } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { formatDate } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { FundStatusBadge, METHOD_OPTIONS, MoneyInput, zodFieldErrors, type FormErrors } from './common';

export interface PaymentTarget {
  item: Pick<FundItem, 'id' | 'name' | 'amount'>;
  studentId: number;
  studentName: string;
  status: FundStudentItemStatus;
}

/** Phần còn thiếu của học sinh với khoản thu (0 nếu đã đủ/miễn). */
export function remainingOf(st: Pick<FundStudentItemStatus, 'status' | 'amountDue' | 'paid'>): number {
  if (st.status === 'mien') return 0;
  return Math.max(0, st.amountDue - st.paid);
}

/** Danh sách lần nộp (ngày, số tiền, hình thức, xoá) – dùng trong bảng và modal. */
export function PaymentList({ payments, onDelete, deletingId }: { payments: FundPayment[]; onDelete: (p: FundPayment) => void; deletingId?: number | null }) {
  if (payments.length === 0) return <span className="text-xs text-fg-subtle">—</span>;
  return (
    <ul className="flex flex-col gap-0.5">
      {payments.map((p) => (
        <li key={p.id} className="flex items-center gap-1.5 text-xs whitespace-nowrap">
          <span className="tabular-nums text-fg-muted">{formatDate(p.paidAt, 'dd/MM')}</span>
          <span className="font-medium tabular-nums">{p.exempt ? 'Miễn' : formatVND(p.amount)}</span>
          {!p.exempt && <span className="text-fg-subtle">{PAYMENT_METHOD_LABEL[p.method]}</span>}
          {p.note && (
            <span className="max-w-32 truncate text-fg-subtle" title={p.note}>
              · {p.note}
            </span>
          )}
          <button
            type="button"
            className="inline-flex size-6 items-center justify-center rounded text-fg-subtle hover:bg-surface-muted hover:text-danger-600 disabled:opacity-50"
            aria-label={`Xoá lần nộp ngày ${formatDate(p.paidAt)}`}
            title="Xoá lần nộp này"
            disabled={deletingId === p.id}
            onClick={() => onDelete(p)}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

interface FormState {
  amount: number | null;
  paidAt: string;
  method: PaymentMethod;
  note: string;
}

/**
 * Ghi nhận nộp tiền cho một học sinh: nộp đủ phần còn thiếu / miễn bằng một chạm, hoặc nhập một phần
 * (số tiền, ngày, hình thức, ghi chú). Hiện các lần nộp đã có (xoá được).
 */
export function PaymentModal({
  target,
  onClose,
  onDeletePayment,
  deletingId,
}: {
  target: PaymentTarget;
  onClose: () => void;
  onDeletePayment: (p: FundPayment) => void;
  deletingId?: number | null;
}) {
  const { classId, today } = useCurrentClass();
  const toast = useToast();
  const record = useRecordPayment(classId);
  const { item, studentId, studentName, status } = target;
  const remaining = remainingOf(status);
  const [form, setForm] = useState<FormState>({ amount: remaining > 0 ? remaining : null, paidAt: today, method: 'tien_mat', note: '' });
  const [errors, setErrors] = useState<FormErrors>({});

  const save = async (body: { amount: number; paidAt: string; method: PaymentMethod; note: string; exempt: boolean }, okMsg: string) => {
    try {
      await record.mutateAsync({ itemId: item.id, body: { studentId, ...body } });
      toast.success(okMsg, { description: `${studentName} – ${item.name}` });
      onClose();
    } catch (e) {
      toast.error('Không ghi nhận được', { description: errorMessage(e) });
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = { studentId, amount: form.amount ?? -1, paidAt: form.paidAt, method: form.method, note: form.note.trim(), exempt: false };
    const parsed = fundPaymentInputSchema.safeParse(body);
    if (!parsed.success || form.amount === null || form.amount <= 0) {
      const errs = parsed.success ? {} : zodFieldErrors(parsed.error);
      if (form.amount === null || form.amount <= 0) errs.amount = 'Nhập số tiền lớn hơn 0.';
      if (!form.paidAt) errs.paidAt = 'Chọn ngày nộp.';
      setErrors(errs);
      return;
    }
    await save({ amount: form.amount, paidAt: form.paidAt, method: form.method, note: body.note, exempt: false }, `Đã ghi nhận ${formatVND(form.amount)}`);
  };

  const pending = record.isPending;

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={`Nộp tiền – ${studentName}`}
      description={`${item.name} · mức ${formatVND(item.amount)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" form="fund-payment-form" loading={pending}>
            Ghi nhận
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-border bg-surface-muted px-3 py-2 text-sm">
          <FundStatusBadge status={status.status} />
          <span>
            Đã nộp <strong className="tabular-nums">{formatVND(status.paid)}</strong>
            {status.status !== 'mien' && (
              <>
                {' '}
                / phải nộp <strong className="tabular-nums">{formatVND(status.amountDue)}</strong>
              </>
            )}
          </span>
          {remaining > 0 && <span className="text-danger-700 dark:text-danger-200">Còn thiếu {formatVND(remaining)}</span>}
        </div>

        {status.payments.length > 0 && (
          <div>
            <p className="mb-1 text-sm font-medium">Các lần nộp</p>
            <PaymentList payments={status.payments} onDelete={onDeletePayment} deletingId={deletingId} />
          </div>
        )}

        {status.status !== 'mien' && (
          <div className="flex flex-wrap gap-2">
            {remaining > 0 && (
              <Button
                size="sm"
                variant="outline"
                leftIcon={<BadgeCheck />}
                disabled={pending}
                onClick={() =>
                  void save({ amount: remaining, paidAt: form.paidAt || today, method: form.method, note: '', exempt: false }, `Đã ghi nhận nộp đủ ${formatVND(remaining)}`)
                }
              >
                Nộp đủ {formatVND(remaining)}
              </Button>
            )}
            {status.paid === 0 && (
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => void save({ amount: 0, paidAt: form.paidAt || today, method: 'khac', note: form.note.trim(), exempt: true }, 'Đã ghi nhận miễn')}
              >
                Miễn khoản này
              </Button>
            )}
          </div>
        )}

        <form id="fund-payment-form" onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4 border-t border-border pt-4">
          <p className="text-sm font-medium">Nộp một phần / nhập số tiền khác</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <MoneyInput
              label="Số tiền"
              required
              value={form.amount}
              onValueChange={(v) => {
                setForm((f) => ({ ...f, amount: v }));
                setErrors((er) => ({ ...er, amount: undefined }));
              }}
              error={errors.amount}
              hint="VD: 150.000 hoặc 150000"
            />
            <DateInput label="Ngày nộp" required value={form.paidAt} max={today} onValueChange={(v) => setForm((f) => ({ ...f, paidAt: v ?? '' }))} error={errors.paidAt} />
          </div>
          <Select label="Hình thức" options={METHOD_OPTIONS} value={form.method} onValueChange={(v) => v !== '' && setForm((f) => ({ ...f, method: v }))} />
          <Textarea label="Ghi chú" rows={2} maxLength={500} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} error={errors.note} />
        </form>
      </div>
    </Modal>
  );
}

/** Xoá lần nộp tiền có xác nhận (giao dịch thu tự sinh bị xoá theo). */
export function usePaymentDeleter() {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const del = useDeleteFundPayment(classId);
  const [pending, setPending] = useState<{ payment: FundPayment; studentName: string } | null>(null);

  const confirm = async () => {
    if (!pending) return;
    try {
      await del.mutateAsync(pending.payment.id);
      toast.success('Đã xoá lần nộp tiền', { description: 'Giao dịch thu tự sinh trong sổ quỹ cũng đã được xoá.' });
      setPending(null);
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      tone="danger"
      title="Xoá lần nộp tiền này?"
      description={
        pending
          ? `${pending.studentName} – ${pending.payment.exempt ? 'Miễn' : formatVND(pending.payment.amount)} ngày ${formatDate(pending.payment.paidAt)}. Giao dịch thu liên kết trong sổ quỹ sẽ bị xoá theo.`
          : undefined
      }
      confirmLabel="Xoá"
      loading={del.isPending}
      onConfirm={confirm}
      onCancel={() => setPending(null)}
    />
  );

  return {
    request: (payment: FundPayment, studentName: string) => setPending({ payment, studentName }),
    deletingId: del.isPending ? (pending?.payment.id ?? null) : null,
    dialog,
  };
}
