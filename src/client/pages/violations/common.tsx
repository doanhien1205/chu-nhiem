/**
 * Kiểu dữ liệu form, tuỳ chọn Select và tiện ích dùng chung trong trang Vi phạm & kỷ luật.
 */
import type { ZodError } from 'zod';
import type { Measure, Severity, Violation, ViolationType } from '../../../shared/types';
import { MEASURE_LABEL, SEVERITY_LABEL } from '../../../shared/labels';
import type { ViolationBody } from '../../api/endpoints';
import { Checkbox } from '../../components/ui/Checkbox';
import { DateInput } from '../../components/ui/DateInput';
import type { SelectOption } from '../../components/ui/Select';
import { todayISO } from '../../lib/format';

export const SEVERITY_OPTIONS: ReadonlyArray<SelectOption<Severity>> = (['nhe', 'vua', 'nang'] as const).map((s) => ({
  value: s,
  label: SEVERITY_LABEL[s],
}));

export const MEASURE_OPTIONS: ReadonlyArray<SelectOption<Measure>> = (['nhac_nho', 'phe_binh', 'tu_kiem_diem', 'khac'] as const).map(
  (m) => ({ value: m, label: MEASURE_LABEL[m] }),
);

/** Giá trị form vi phạm (không gồm học sinh). */
export interface ViolationFormValues {
  typeId: number | null;
  date: string;
  title: string;
  description: string;
  points: number;
  severity: Severity;
  measure: Measure | '';
  measureBy: string;
  measureNote: string;
  supportActivities: string;
  reporter: string;
  parentNotifiedAt: string | null;
  familyConfirmedAt: string | null;
  completedAt: string | null;
}

export type FormErrors = Partial<Record<string, string>>;

export function emptyViolationValues(date: string, reporter: string): ViolationFormValues {
  return {
    typeId: null,
    date,
    title: '',
    description: '',
    points: 0,
    severity: 'nhe',
    measure: '',
    measureBy: '',
    measureNote: '',
    supportActivities: '',
    reporter,
    parentNotifiedAt: null,
    familyConfirmedAt: null,
    completedAt: null,
  };
}

export function violationToValues(v: Violation): ViolationFormValues {
  return {
    typeId: v.typeId,
    date: v.date,
    title: v.title,
    description: v.description,
    points: v.points,
    severity: v.severity,
    measure: v.measure ?? '',
    measureBy: v.measureBy,
    measureNote: v.measureNote,
    supportActivities: v.supportActivities,
    reporter: v.reporter,
    parentNotifiedAt: v.parentNotifiedAt,
    familyConfirmedAt: v.familyConfirmedAt,
    completedAt: v.completedAt,
  };
}

/** Chuyển giá trị form → body API (không gồm studentId/studentIds). */
export function valuesToBody(v: ViolationFormValues): Omit<ViolationBody, 'studentId'> {
  return {
    typeId: v.typeId,
    date: v.date,
    title: v.title.trim(),
    description: v.description,
    points: v.points,
    severity: v.severity,
    measure: v.measure === '' ? null : v.measure,
    measureBy: v.measureBy.trim(),
    measureNote: v.measureNote,
    supportActivities: v.supportActivities,
    reporter: v.reporter.trim(),
    parentNotifiedAt: v.parentNotifiedAt,
    familyConfirmedAt: v.familyConfirmedAt,
    completedAt: v.completedAt,
  };
}

/** Lấy lỗi theo trường (phần tử đầu của path) từ ZodError. */
export function zodFieldErrors(err: ZodError): FormErrors {
  const out: FormErrors = {};
  for (const issue of err.issues) {
    const k = issue.path[0];
    if (typeof k === 'string' && !(k in out)) out[k] = issue.message;
  }
  return out;
}

/** Áp dụng loại lỗi vào form: tự điền mức độ/điểm trừ/tiêu đề (tiêu đề chỉ thay khi chưa sửa tay). */
export function applyViolationType(values: ViolationFormValues, type: ViolationType | null, prevType: ViolationType | null): ViolationFormValues {
  if (!type) return { ...values, typeId: null };
  const titleUntouched = values.title.trim() === '' || (prevType !== null && values.title === prevType.name);
  return {
    ...values,
    typeId: type.id,
    severity: type.severity,
    points: type.points,
    title: titleUntouched ? type.name : values.title,
  };
}

/** Liên kết sang trang Tin nhắn với mẫu tin và tham số gợi ý. */
export function zaloLink(params: { studentId: number; template: string; violationId?: number; extra?: Record<string, string> }): string {
  const sp = new URLSearchParams();
  sp.set('studentId', String(params.studentId));
  sp.set('template', params.template);
  if (params.violationId !== undefined) sp.set('violationId', String(params.violationId));
  if (params.extra) for (const [k, v] of Object.entries(params.extra)) sp.set(k, v);
  return `/tin-nhan?${sp.toString()}`;
}

/** 'YYYY-MM-DD' từ chuỗi ngày hoặc ISO 8601 (lấy phần ngày). */
export function datePart(v: string | null | undefined): string | null {
  if (!v) return null;
  return v.slice(0, 10);
}

export interface DateCheckboxProps {
  label: string;
  description?: string;
  value: string | null;
  onChange: (v: string | null) => void;
  disabled?: boolean;
}

/** Checkbox kèm ô ngày: bật → ngày hôm nay (sửa được); tắt → null. */
export function DateCheckbox({ label, description, value, onChange, disabled }: DateCheckboxProps) {
  const checked = value !== null && value !== '';
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-border px-3 py-2">
      <Checkbox
        label={label}
        description={description}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(c) => onChange(c ? todayISO() : null)}
        containerClassName="min-w-0 flex-1"
      />
      {checked && (
        <DateInput
          size="sm"
          aria-label={`Ngày: ${label}`}
          value={datePart(value)}
          onValueChange={(iso) => onChange(iso ?? todayISO())}
          disabled={disabled}
          className="w-40"
        />
      )}
    </div>
  );
}

/** Dấu ✓ / — cho cột boolean trong bảng. */
export function YesNo({ value, title }: { value: boolean; title?: string }) {
  return value ? (
    <span className="font-semibold text-success-600" title={title} aria-label={title ?? 'Có'}>
      ✓
    </span>
  ) : (
    <span className="text-fg-subtle" aria-label="Chưa">
      —
    </span>
  );
}
