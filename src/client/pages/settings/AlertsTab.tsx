import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Bell, RotateCcw, Save, Trophy } from 'lucide-react';
import type { AlertThresholds, AppSettings, ThiDuaConfig } from '../../../shared/types';
import { alertThresholdsSchema, thiDuaConfigSchema } from '../../../shared/schemas';
import { useSettings, useUpdateSettings } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';
import { LoadingBlock } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/Toast';
import { issuesToErrors } from './shared';

const DEFAULT_THRESHOLDS: AlertThresholds = alertThresholdsSchema.parse({});
const DEFAULT_THIDUA: ThiDuaConfig = thiDuaConfigSchema.parse({});

type ThresholdKey = keyof AlertThresholds;
interface FieldDef {
  key: ThresholdKey;
  label: string;
  hint?: ReactNode;
  unit?: string;
  decimals?: number;
  step?: number;
  max?: number;
}

const SCORE_FIELDS: FieldDef[] = [
  { key: 'lowScore', label: 'Điểm thấp (cảnh báo)', hint: 'ĐĐG, ĐTBmhk hoặc ĐTBmcn dưới ngưỡng này → cảnh báo', unit: 'điểm', decimals: 1, step: 0.5, max: 10 },
  { key: 'dangerScore', label: 'Điểm nguy cơ cao', hint: 'Dưới ngưỡng này → mức “Nguy cơ cao”', unit: 'điểm', decimals: 1, step: 0.5, max: 10 },
];
const ABSENCE_FIELDS: FieldDef[] = [
  { key: 'absenceInfo', label: 'Nghỉ học – mức lưu ý', unit: 'buổi', decimals: 0 },
  { key: 'absenceWarning', label: 'Nghỉ học – mức cảnh báo', unit: 'buổi', decimals: 0 },
  { key: 'absenceDanger', label: 'Nghỉ học – mức nguy cơ cao', unit: 'buổi', decimals: 0 },
  { key: 'absenceLimit', label: 'Giới hạn nghỉ cả năm', hint: 'TT22 Điều 12: nghỉ quá 45 buổi/năm không được lên lớp', unit: 'buổi', decimals: 0 },
  { key: 'unexcusedIn30Days', label: 'Nghỉ không phép trong 30 ngày', hint: 'Từ số buổi này trở lên → cảnh báo', unit: 'buổi', decimals: 0 },
];
const VIOLATION_FIELDS: FieldDef[] = [
  { key: 'violationsIn30Days', label: 'Vi phạm lặp trong 30 ngày', hint: 'Số vi phạm (bất kỳ lỗi) trong 30 ngày → cảnh báo', unit: 'lần', decimals: 0 },
  { key: 'sameViolationIn30Days', label: 'Cùng một lỗi trong 30 ngày', hint: 'Số lần mắc cùng một lỗi trong 30 ngày → cảnh báo', unit: 'lần', decimals: 0 },
  { key: 'conductPointsDrop', label: 'Điểm thi đua giảm', hint: 'Điểm thi đua cá nhân trong học kì giảm từ mức này → cảnh báo rèn luyện', unit: 'điểm', decimals: 0 },
];

type ThresholdForm = Record<ThresholdKey, number | null>;
interface FormState {
  thresholds: ThresholdForm;
  basePoints: number | null;
  weekStartsOn: 0 | 1;
}
type FormErrors = Partial<Record<ThresholdKey | 'basePoints' | 'weekStartsOn', string>>;

const WEEK_OPTIONS = [
  { value: 1, label: 'Thứ Hai' },
  { value: 0, label: 'Chủ nhật' },
];

function fromSettings(s: AppSettings): FormState {
  return { thresholds: { ...s.alertThresholds }, basePoints: s.thiDua.basePoints, weekStartsOn: s.thiDua.weekStartsOn };
}

export function AlertsTab() {
  const settings = useSettings();
  if (settings.isPending) return <LoadingBlock label="Đang tải cài đặt…" />;
  if (settings.isError) return <ErrorState error={settings.error} title="Không tải được cài đặt" onRetry={() => void settings.refetch()} retrying={settings.isFetching} />;
  return <AlertsForm key={settings.dataUpdatedAt} settings={settings.data} />;
}

function AlertsForm({ settings }: { settings: AppSettings }) {
  const toast = useToast();
  const update = useUpdateSettings();
  const [form, setForm] = useState<FormState>(() => fromSettings(settings));
  const [errors, setErrors] = useState<FormErrors>({});
  const [resetOpen, setResetOpen] = useState(false);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(fromSettings(settings)), [form, settings]);

  const setThreshold = (k: ThresholdKey, v: number | null) => {
    setForm((f) => ({ ...f, thresholds: { ...f.thresholds, [k]: v } }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  };

  const validate = (): { alertThresholds: AlertThresholds; thiDua: ThiDuaConfig } | null => {
    const errs: FormErrors = {};
    for (const k of Object.keys(form.thresholds) as ThresholdKey[]) if (form.thresholds[k] === null) errs[k] = 'Bắt buộc';
    if (form.basePoints === null) errs.basePoints = 'Bắt buộc';
    const t = alertThresholdsSchema.safeParse(form.thresholds);
    const d = thiDuaConfigSchema.safeParse({ basePoints: form.basePoints, weekStartsOn: form.weekStartsOn });
    if (!t.success) Object.assign(errs, issuesToErrors<ThresholdKey>(t.error.issues));
    if (!d.success) Object.assign(errs, issuesToErrors<'basePoints' | 'weekStartsOn'>(d.error.issues));
    if (t.success) {
      const v = t.data;
      if (v.dangerScore > v.lowScore) errs.dangerScore = errs.dangerScore ?? 'Phải ≤ ngưỡng điểm thấp';
      if (v.absenceInfo > v.absenceWarning) errs.absenceWarning = errs.absenceWarning ?? 'Phải ≥ mức lưu ý';
      if (v.absenceWarning > v.absenceDanger) errs.absenceDanger = errs.absenceDanger ?? 'Phải ≥ mức cảnh báo';
      if (v.absenceDanger > v.absenceLimit) errs.absenceLimit = errs.absenceLimit ?? 'Phải ≥ mức nguy cơ cao';
    }
    if (Object.keys(errs).length > 0 || !t.success || !d.success) {
      setErrors(errs);
      return null;
    }
    return { alertThresholds: t.data, thiDua: d.data };
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const data = validate();
    if (!data) return;
    try {
      await update.mutateAsync(data);
      toast.success('Đã lưu ngưỡng cảnh báo và thi đua', { description: 'Cảnh báo sẽ được tính lại theo ngưỡng mới.' });
    } catch (err) {
      toast.error('Không lưu được', { description: errorMessage(err) });
    }
  };

  const resetDefaults = async () => {
    try {
      await update.mutateAsync({ alertThresholds: DEFAULT_THRESHOLDS, thiDua: DEFAULT_THIDUA });
      setResetOpen(false);
      toast.success('Đã khôi phục ngưỡng mặc định');
    } catch (err) {
      toast.error('Không khôi phục được', { description: errorMessage(err) });
    }
  };

  const renderFields = (defs: FieldDef[]) => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {defs.map((f) => (
        <NumberInput
          key={f.key}
          label={f.label}
          hint={f.hint}
          unit={f.unit}
          value={form.thresholds[f.key]}
          onValueChange={(v) => setThreshold(f.key, v)}
          min={0}
          max={f.max}
          decimals={f.decimals ?? 0}
          step={f.step ?? 1}
          error={errors[f.key]}
          required
        />
      ))}
    </div>
  );

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
      <Card>
        <CardHeader icon={<Bell />} title="Ngưỡng cảnh báo" description="Ứng dụng tự quét điểm số, chuyên cần, vi phạm và thi đua để tạo cảnh báo theo các ngưỡng dưới đây." />
        <div className="flex flex-col gap-5">
          <section>
            <h4 className="mb-2 text-sm font-semibold">Điểm số (TT22: điểm dưới 5,0 là chưa đạt yêu cầu; dưới 3,5 kéo mức học tập xuống Chưa đạt)</h4>
            {renderFields(SCORE_FIELDS)}
          </section>
          <section>
            <h4 className="mb-2 text-sm font-semibold">Chuyên cần</h4>
            {renderFields(ABSENCE_FIELDS)}
          </section>
          <section>
            <h4 className="mb-2 text-sm font-semibold">Vi phạm & thi đua</h4>
            {renderFields(VIOLATION_FIELDS)}
          </section>
        </div>
      </Card>

      <Card>
        <CardHeader icon={<Trophy />} title="Thi đua tuần" description="Điểm thi đua tuần = điểm gốc − Σ điểm trừ vi phạm + Σ điểm cộng khen thưởng (quy ước của trường, không phải quy định của Bộ)." />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NumberInput
            label="Điểm gốc mỗi tuần"
            required
            value={form.basePoints}
            onValueChange={(v) => {
              setForm((f) => ({ ...f, basePoints: v }));
              setErrors((e) => (e.basePoints ? { ...e, basePoints: undefined } : e));
            }}
            min={0}
            max={1000}
            decimals={0}
            unit="điểm"
            error={errors.basePoints}
          />
          <Select
            label="Tuần bắt đầu từ"
            options={WEEK_OPTIONS}
            value={form.weekStartsOn}
            onValueChange={(v) => v !== '' && setForm((f) => ({ ...f, weekStartsOn: v === 0 ? 0 : 1 }))}
            error={errors.weekStartsOn}
            hint="Dùng để gom vi phạm theo tuần và xếp hạng thi đua."
          />
        </div>
      </Card>

      <Callout tone="neutral" compact>
        Mặc định: điểm thấp 5,0 · nguy cơ 3,5 · nghỉ 10/20/30 buổi, giới hạn 45 · không phép 3 buổi/30 ngày · vi phạm 3 lần/30 ngày, cùng lỗi 2 lần · thi đua giảm 30 điểm · điểm gốc 100, tuần
        từ Thứ Hai.
      </Callout>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="ghost" leftIcon={<RotateCcw />} onClick={() => setResetOpen(true)} disabled={update.isPending}>
          Khôi phục mặc định
        </Button>
        <Button type="submit" leftIcon={<Save />} loading={update.isPending} disabled={!dirty}>
          Lưu thay đổi
        </Button>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title="Khôi phục ngưỡng mặc định?"
        description="Mọi ngưỡng cảnh báo và cấu hình thi đua sẽ trở về giá trị mặc định của ứng dụng và được lưu ngay."
        confirmLabel="Khôi phục"
        loading={update.isPending}
        onConfirm={resetDefaults}
        onCancel={() => setResetOpen(false)}
      />
    </form>
  );
}
