import { useMemo, useState } from 'react';
import { Lightbulb } from 'lucide-react';
import type { Measure, ViolationType } from '../../../shared/types';
import { MEASURE_LABEL } from '../../../shared/labels';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Checkbox } from '../../components/ui/Checkbox';
import { DateInput } from '../../components/ui/DateInput';
import { Input } from '../../components/ui/Input';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { suggestMeasure, type SuggestMeasureResponse } from './api';
import { applyViolationType, MEASURE_OPTIONS, SEVERITY_OPTIONS, type FormErrors, type ViolationFormValues } from './common';

const MEASURE_RANK: Record<Measure, number> = { khac: 0, nhac_nho: 1, phe_binh: 2, tu_kiem_diem: 3 };

export interface ViolationFieldsProps {
  classId: number;
  values: ViolationFormValues;
  onChange: (next: ViolationFormValues) => void;
  errors: FormErrors;
  types: ReadonlyArray<ViolationType>;
  typesLoading?: boolean;
  /** Học sinh để gọi gợi ý biện pháp (nhiều học sinh → gợi ý theo từng em, lấy biện pháp cao nhất) */
  studentIds: number[];
  studentName: (id: number) => string;
  /** Tên GVCN – điền sẵn "người áp dụng" khi chọn biện pháp */
  teacherName: string;
  disabled?: boolean;
  /** Ẩn checkbox "Đã thông báo phụ huynh" (modal sửa dùng DateCheckbox riêng) */
  hideParentNotified?: boolean;
  /** Id vi phạm đang sửa – loại khỏi lịch sử khi gợi ý biện pháp */
  excludeViolationId?: number;
}

interface SuggestionRow {
  studentId: number;
  result: SuggestMeasureResponse;
}

/** Các trường chung của form ghi nhận / sửa vi phạm. */
export function ViolationFields({
  classId,
  values,
  onChange,
  errors,
  types,
  typesLoading,
  studentIds,
  studentName,
  teacherName,
  disabled,
  hideParentNotified,
  excludeViolationId,
}: ViolationFieldsProps) {
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<SuggestionRow[] | null>(null);
  const [suggestError, setSuggestError] = useState<string | null>(null);

  const typeById = useMemo(() => new Map(types.map((t) => [t.id, t])), [types]);
  const typeOptions = useMemo(() => types.map((t) => ({ value: t.id, label: `${t.name} (−${t.points}đ)` })), [types]);

  const set = <K extends keyof ViolationFormValues>(key: K, v: ViolationFormValues[K]) => onChange({ ...values, [key]: v });

  const onTypeChange = (id: number | '') => {
    const prev = values.typeId !== null ? (typeById.get(values.typeId) ?? null) : null;
    const next = id === '' ? null : (typeById.get(id) ?? null);
    onChange(applyViolationType(values, next, prev));
  };

  const onMeasureChange = (m: Measure | '') => {
    onChange({ ...values, measure: m, measureBy: m !== '' && values.measureBy.trim() === '' ? teacherName : values.measureBy });
  };

  const runSuggest = async () => {
    if (studentIds.length === 0) {
      setSuggestError('Chọn học sinh trước khi gợi ý biện pháp.');
      return;
    }
    setSuggesting(true);
    setSuggestError(null);
    try {
      const rows = await Promise.all(
        studentIds.map(async (studentId) => ({
          studentId,
          result: await suggestMeasure(classId, { studentId, severity: values.severity, date: values.date, excludeId: excludeViolationId }),
        })),
      );
      setSuggestion(rows);
      // nhiều học sinh cùng một bản ghi → áp dụng biện pháp cao nhất trong các gợi ý
      const top = rows.reduce<SuggestMeasureResponse | null>(
        (best, r) => (best === null || MEASURE_RANK[r.result.measure] > MEASURE_RANK[best.measure] ? r.result : best),
        null,
      );
      if (top) onChange({ ...values, measure: top.measure, measureBy: values.measureBy.trim() === '' ? teacherName : values.measureBy });
    } catch (e) {
      setSuggestError(errorMessage(e, 'Không gọi được gợi ý biện pháp'));
    } finally {
      setSuggesting(false);
    }
  };

  const distinctSuggested = suggestion ? new Set(suggestion.map((r) => r.result.measure)) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Select<number>
          label="Loại lỗi"
          options={typeOptions}
          value={values.typeId ?? ''}
          onValueChange={onTypeChange}
          placeholder={typesLoading ? 'Đang tải danh mục…' : types.length === 0 ? '— Chưa có danh mục lỗi —' : '— Chọn loại lỗi —'}
          hint={types.length === 0 && !typesLoading ? 'Tạo danh mục lỗi ở tab "Danh mục lỗi" để ghi nhanh hơn.' : 'Chọn loại lỗi để tự điền mức độ, điểm trừ và tiêu đề.'}
          error={errors.typeId}
          disabled={disabled}
        />
        <DateInput label="Ngày vi phạm" required value={values.date} onValueChange={(v) => set('date', v ?? '')} error={errors.date} disabled={disabled} />
      </div>

      <Input
        label="Tiêu đề / hành vi"
        required
        placeholder="VD: Không làm bài tập về nhà"
        value={values.title}
        onChange={(e) => set('title', e.target.value)}
        error={errors.title}
        maxLength={200}
        disabled={disabled}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Select
          label="Mức độ vi phạm (TT19/2025 Điều 12)"
          options={SEVERITY_OPTIONS}
          value={values.severity}
          onValueChange={(v) => v !== '' && set('severity', v)}
          error={errors.severity}
          disabled={disabled}
        />
        <NumberInput
          label="Điểm trừ thi đua"
          value={values.points}
          onValueChange={(v) => set('points', v ?? 0)}
          min={0}
          max={100}
          decimals={0}
          unit="điểm"
          hint="Theo quy ước thi đua của trường, không phải quy định của Bộ."
          error={errors.points}
          disabled={disabled}
        />
      </div>

      <Textarea
        label="Mô tả chi tiết"
        rows={2}
        placeholder="Diễn biến, hậu quả, nhân chứng…"
        value={values.description}
        onChange={(e) => set('description', e.target.value)}
        error={errors.description}
        maxLength={2000}
        disabled={disabled}
      />

      <Input
        label="Người ghi nhận"
        placeholder="GVCN / GV bộ môn / cờ đỏ…"
        value={values.reporter}
        onChange={(e) => set('reporter', e.target.value)}
        error={errors.reporter}
        maxLength={100}
        disabled={disabled}
      />

      <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium">Biện pháp kỷ luật (TT19/2025 Điều 13, 15)</legend>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Select
              label="Biện pháp áp dụng"
              options={MEASURE_OPTIONS}
              value={values.measure}
              onValueChange={(v) => onMeasureChange(v)}
              placeholder="— Chưa áp dụng / chỉ hỗ trợ —"
              error={errors.measure}
              disabled={disabled}
            />
            <div>
              <Button size="xs" variant="outline" leftIcon={<Lightbulb />} onClick={() => void runSuggest()} loading={suggesting} disabled={disabled}>
                Gợi ý theo TT19
              </Button>
            </div>
          </div>
          <Input
            label="Người áp dụng"
            placeholder="GVCN hoặc Hiệu trưởng"
            value={values.measureBy}
            onChange={(e) => set('measureBy', e.target.value)}
            hint="Phê bình và yêu cầu viết bản tự kiểm điểm thuộc thẩm quyền GVCN/Hiệu trưởng (Điều 17)."
            error={errors.measureBy}
            maxLength={100}
            disabled={disabled}
          />
        </div>

        {suggestError && (
          <Callout tone="danger" compact className="mt-3">
            {suggestError}
          </Callout>
        )}
        {suggestion && suggestion.length > 0 && (
          <Callout tone="info" compact className="mt-3" title={suggestion.length === 1 ? 'Gợi ý biện pháp' : `Gợi ý theo từng học sinh (${suggestion.length})`}>
            {suggestion.length === 1 ? (
              <SuggestionText result={suggestion[0]!.result} />
            ) : (
              <ul className="mt-1 flex flex-col gap-1">
                {suggestion.map((r) => (
                  <li key={r.studentId}>
                    <span className="font-medium text-fg">{studentName(r.studentId)}:</span> <SuggestionText result={r.result} />
                  </li>
                ))}
              </ul>
            )}
            {distinctSuggested && distinctSuggested.size > 1 && (
              <p className="mt-1 text-xs">
                Các em có gợi ý khác nhau; form chung đã chọn biện pháp cao nhất. Bạn có thể ghi riêng từng em để áp dụng đúng mức.
              </p>
            )}
          </Callout>
        )}

        <Textarea
          label="Ghi chú biện pháp"
          rows={2}
          containerClassName="mt-4"
          placeholder="Thời hạn theo dõi, cam kết của học sinh…"
          value={values.measureNote}
          onChange={(e) => set('measureNote', e.target.value)}
          error={errors.measureNote}
          maxLength={2000}
          disabled={disabled}
        />
      </fieldset>

      <Textarea
        label="Hoạt động hỗ trợ khắc phục (TT19/2025 Điều 16)"
        rows={2}
        placeholder="Khuyên bảo, động viên; theo dõi, tư vấn; tham gia tư vấn học đường; phối hợp gia đình…"
        value={values.supportActivities}
        onChange={(e) => set('supportActivities', e.target.value)}
        error={errors.supportActivities}
        maxLength={2000}
        disabled={disabled}
      />

      {!hideParentNotified && (
        <Checkbox
          label="Đã thông báo phụ huynh"
          description="Ghi thời điểm thông báo để làm minh chứng phối hợp gia đình – nhà trường."
          checked={values.parentNotifiedAt !== null}
          onCheckedChange={(c) => set('parentNotifiedAt', c ? new Date().toISOString() : null)}
          disabled={disabled}
        />
      )}
    </div>
  );
}

function SuggestionText({ result }: { result: SuggestMeasureResponse }) {
  return (
    <span>
      <span className="font-semibold text-fg">{MEASURE_LABEL[result.measure]}</span> — {result.reason}{' '}
      <span className="text-xs text-fg-subtle">({result.legalBasis})</span>
    </span>
  );
}
