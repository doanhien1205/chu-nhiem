/**
 * Tiện ích dùng chung cho trang Quỹ lớp: nhãn/tone trạng thái, ô nhập tiền, lỗi zod, liên kết Zalo.
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { ZodError } from 'zod';
import type { FundItemKind, FundPaymentStatus, FundTransactionType, PaymentMethod } from '../../../shared/types';
import { FUND_CATEGORY_LABEL, FUND_ITEM_KIND_LABEL, FUND_PAYMENT_STATUS_LABEL, PAYMENT_METHOD_LABEL } from '../../../shared/labels';
import { isApiClientError } from '../../api/http';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import type { SelectOption } from '../../components/ui/Select';
import { cn } from '../../lib/cn';

export type FormErrors = Partial<Record<string, string>>;

/** Lấy lỗi theo trường (phần tử đầu của path) từ ZodError. */
export function zodFieldErrors(err: ZodError): FormErrors {
  const out: FormErrors = {};
  for (const issue of err.issues) {
    const k = issue.path[0];
    if (typeof k === 'string' && !(k in out)) out[k] = issue.message;
  }
  return out;
}

// ---------- Trạng thái nộp tiền ----------

export const STATUS_TONE: Record<FundPaymentStatus, BadgeTone> = {
  du: 'success',
  thieu: 'warning',
  chua: 'danger',
  mien: 'neutral',
};

export const STATUS_ORDER: FundPaymentStatus[] = ['chua', 'thieu', 'du', 'mien'];

export const STATUS_SHORT: Record<FundPaymentStatus, string> = { du: 'Đủ', thieu: 'Thiếu', chua: 'Chưa', mien: 'Miễn' };

export function FundStatusBadge({ status, short, size }: { status: FundPaymentStatus; short?: boolean; size?: 'sm' | 'md' }) {
  return (
    <Badge tone={STATUS_TONE[status]} dot size={size} title={FUND_PAYMENT_STATUS_LABEL[status]}>
      {short ? STATUS_SHORT[status] : FUND_PAYMENT_STATUS_LABEL[status]}
    </Badge>
  );
}

// ---------- Tuỳ chọn Select ----------

export const KIND_OPTIONS: ReadonlyArray<SelectOption<FundItemKind>> = (Object.keys(FUND_ITEM_KIND_LABEL) as FundItemKind[]).map((k) => ({
  value: k,
  label: FUND_ITEM_KIND_LABEL[k],
}));

export const METHOD_OPTIONS: ReadonlyArray<SelectOption<PaymentMethod>> = (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => ({
  value: m,
  label: PAYMENT_METHOD_LABEL[m],
}));

/** Danh mục theo loại giao dịch: thu_* cho thu, chi_* cho chi; "khac" dùng chung. */
export function categoriesOf(type: FundTransactionType | ''): string[] {
  const keys = Object.keys(FUND_CATEGORY_LABEL);
  if (type === '') return keys;
  return keys.filter((k) => k.startsWith(`${type}_`) || k === 'khac');
}

export function categoryOptions(type: FundTransactionType | ''): ReadonlyArray<SelectOption<string>> {
  return categoriesOf(type).map((k) => ({ value: k, label: FUND_CATEGORY_LABEL[k] ?? k }));
}

export function categoryLabel(key: string): string {
  return FUND_CATEGORY_LABEL[key] ?? key;
}

// ---------- Tiền ----------

/** "150.000", "150 000", "150000", "150.000 ₫" → 150000; rỗng/không có chữ số → null. */
export function parseMoney(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

/** 1000000 → "1.000.000" (không kèm ₫, dùng trong ô nhập) */
export function formatMoneyPlain(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(v);
}

/** Rút gọn cho trục biểu đồ: 1.500.000 → "1,5 tr"; 250.000 → "250 N" */
export function formatMoneyCompact(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000_000) return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(v / 1_000_000_000)} tỷ`;
  if (abs >= 1_000_000) return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(v / 1_000_000)} tr`;
  if (abs >= 1_000) return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(v / 1_000)} N`;
  return String(v);
}

export interface MoneyInputProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  value: number | null;
  onValueChange: (v: number | null) => void;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  containerClassName?: string;
  autoFocus?: boolean;
  'aria-label'?: string;
  max?: number;
}

/**
 * Ô nhập số tiền (VND): chấp nhận "150.000" / "150000" / "150 000"; tự nhóm nghìn kiểu Việt Nam khi rời ô.
 * (NumberInput của bộ UI dành cho điểm thập phân – coi "150.000" là 150 – nên không dùng cho tiền.)
 */
export function MoneyInput({ value, onValueChange, max = 1_000_000_000, className, ...rest }: MoneyInputProps) {
  const [text, setText] = useState(() => formatMoneyPlain(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(formatMoneyPlain(value));
  }, [value, focused]);

  return (
    <Input
      {...rest}
      inputMode="numeric"
      autoComplete="off"
      value={text}
      className={cn('tabular-nums', className)}
      rightIcon={<span className="text-xs">₫</span>}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(formatMoneyPlain(value));
      }}
      onChange={(e) => {
        const raw = e.target.value;
        if (!/^[\d.,\s₫]*$/.test(raw)) return;
        setText(raw);
        const n = parseMoney(raw);
        onValueChange(n === null ? null : Math.min(n, max));
      }}
    />
  );
}

// ---------- Lỗi API ----------

/** Số lần nộp trong lỗi 409 has_payments (details.payments) */
export function hasPaymentsCount(e: unknown): number | null {
  if (!isApiClientError(e) || e.status !== 409 || e.code !== 'has_payments') return null;
  const d = e.details;
  if (d && typeof d === 'object' && 'payments' in d) {
    const n = (d as { payments: unknown }).payments;
    if (typeof n === 'number') return n;
  }
  return 0;
}

// ---------- Liên kết Zalo (trang Tin nhắn) ----------

/** /tin-nhan?template=thong_bao_chung&params={"noi_dung":...}[&studentId=..][&all=1] */
export function messageLink(noiDung: string, opts: { studentId?: number; all?: boolean } = {}): string {
  const sp = new URLSearchParams();
  if (opts.studentId !== undefined) sp.set('studentId', String(opts.studentId));
  sp.set('template', 'thong_bao_chung');
  sp.set('params', JSON.stringify({ noi_dung: noiDung }));
  if (opts.all) sp.set('all', '1');
  return `/tin-nhan?${sp.toString()}`;
}

/** Sao chép văn bản vào clipboard; trả false nếu trình duyệt chặn. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Thanh tiến độ thu (đã thu / dự kiến) – một màu, rãnh nhạt cùng tông. */
export function ProgressBar({ value, total, className }: { value: number; total: number; className?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : value > 0 ? 100 : 0;
  return (
    <div className={cn('flex min-w-28 items-center gap-2', className)}>
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-brand-100 dark:bg-brand-950"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={`Đã thu ${pct}%`}
      >
        <div className={cn('h-full rounded-full', pct >= 100 ? 'bg-success-600' : 'bg-brand-500')} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-10 text-right text-xs font-medium tabular-nums text-fg-muted">{pct}%</span>
    </div>
  );
}

/** Điều lệ Ban đại diện CMHS – nhắc minh bạch quỹ. */
export function TransparencyNote({ className }: { className?: string }) {
  return (
    <div className={className}>
      <p>
        Theo Điều lệ Ban đại diện cha mẹ học sinh (TT81/2026), quỹ lớp do Ban đại diện CMHS lớp quản lý cùng GVCN; các khoản thu – chi phải được
        thoả thuận với phụ huynh, ghi chép đầy đủ, có chứng từ và <strong>công khai định kì</strong> (ít nhất mỗi học kì) tới toàn thể phụ huynh.
        Không thu các khoản trái quy định.
      </p>
    </div>
  );
}
