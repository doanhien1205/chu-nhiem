/**
 * Bảng xếp mức rèn luyện: STT | Họ tên | Thống kê HK I | Gợi ý HK I | HK I | Thống kê HK II | Gợi ý HK II | HK II |
 * Cả năm (tự tính) | Hè (chỉ khi cả năm Chưa đạt) | Kết quả cuối | Nhận xét (chọn học kì ở tiêu đề cột).
 */
import { useState, type ReactNode } from 'react';
import { Wand2 } from 'lucide-react';
import type { ConductRow, Level4 } from '../../../shared/types';
import { LEVEL4_LABEL, LEVEL4_ORDER } from '../../../shared/labels';
import { LevelBadge } from '../../components/LevelBadge';
import { Button, Select } from '../../components/ui';
import { cn } from '../../lib/cn';
import type { EffectiveRow, LevelField, SemesterKey } from './useConductDraft';

const LEVEL_OPTIONS: Array<{ value: Level4; label: string }> = LEVEL4_ORDER.map((lv) => ({ value: lv, label: LEVEL4_LABEL[lv] }));
const SUMMER_OPTIONS: Array<{ value: Level4; label: string }> = [
  { value: 'D', label: LEVEL4_LABEL.D },
  { value: 'CD', label: LEVEL4_LABEL.CD },
];

export interface ConductTableProps {
  rows: ReadonlyArray<EffectiveRow>;
  commentSemester: 1 | 2;
  onCommentSemesterChange: (s: 1 | 2) => void;
  disabled?: boolean;
  onLevelChange: (studentId: number, field: LevelField, level: Level4 | null) => void;
  onCommentChange: (studentId: number, semester: 1 | 2, text: string) => void;
  onApplySuggestions: (sem: SemesterKey) => void;
}

export function ConductTable({ rows, commentSemester, onCommentSemesterChange, disabled, onLevelChange, onCommentChange, onApplySuggestions }: ConductTableProps) {
  const suggestionCount = (sem: SemesterKey) => rows.filter((r) => r.row.suggestion[sem] !== null).length;

  const suggestHeader = (sem: SemesterKey, label: string) => (
    <th className="min-w-28">
      <span className="flex flex-col items-center gap-0.5">
        <span>{label}</span>
        <Button
          size="xs"
          variant="ghost"
          leftIcon={<Wand2 />}
          className="h-6 normal-case"
          onClick={() => onApplySuggestions(sem)}
          disabled={disabled || suggestionCount(sem) === 0}
          title="Ghi gợi ý vào cột (bản nháp, chưa lưu) cho mọi học sinh có gợi ý"
        >
          Áp dụng gợi ý
        </Button>
      </span>
    </th>
  );

  return (
    <div className="max-h-[calc(100dvh-20rem)] min-h-48 overflow-auto scrollbar-thin" role="region" aria-label="Bảng xếp mức rèn luyện">
      <table className="table-sheet">
        <thead>
          <tr>
            <th className="w-10">STT</th>
            <th className="sticky-col min-w-44">Họ và tên</th>
            <th className="min-w-36" title="Vi phạm · điểm trừ thi đua · khen thưởng · buổi nghỉ trong học kì I">
              Thống kê HK I
            </th>
            {suggestHeader('hk1', 'Gợi ý HK I')}
            <th className="min-w-28">HK I</th>
            <th className="min-w-36" title="Vi phạm · điểm trừ thi đua · khen thưởng · buổi nghỉ trong học kì II">
              Thống kê HK II
            </th>
            {suggestHeader('hk2', 'Gợi ý HK II')}
            <th className="min-w-28">HK II</th>
            <th className="min-w-24" title="Suy từ hai học kì theo TT22 Điều 8 khoản 2">
              Cả năm
            </th>
            <th className="min-w-28" title="Rèn luyện trong hè – chỉ khi cả năm Chưa đạt (TT22 Điều 13)">
              Hè
            </th>
            <th className="min-w-24" title="Kết quả cả năm sau rèn luyện hè (nếu có)">
              Kết quả cuối
            </th>
            <th className="min-w-56 text-left">
              <span className="flex items-center gap-2">
                <span>Nhận xét</span>
                <select
                  aria-label="Học kì của nhận xét"
                  value={commentSemester}
                  onChange={(e) => onCommentSemesterChange(e.target.value === '2' ? 2 : 1)}
                  className="h-6 rounded border border-border bg-surface px-1 text-[11px] font-normal normal-case text-fg"
                >
                  <option value="1">Học kì I</option>
                  <option value="2">Học kì II</option>
                </select>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.row.studentId}>
              <td className="text-fg-muted">{r.index + 1}</td>
              <td className="sticky-col font-medium">
                <span className="flex items-center gap-1.5">
                  <span className="truncate">{r.row.studentName}</span>
                  {r.isDirty && <span className="size-1.5 shrink-0 rounded-full bg-warning-500" title="Có thay đổi chưa lưu" aria-label="Chưa lưu" />}
                </span>
              </td>
              <td>
                <StatsCell stats={r.row.stats} sem="1" />
              </td>
              <td>
                <SuggestionCell
                  level={r.row.suggestion.hk1}
                  current={r.hk1}
                  reason={r.row.suggestion.reason}
                  disabled={disabled}
                  onApply={() => onLevelChange(r.row.studentId, 'hk1', r.row.suggestion.hk1)}
                />
              </td>
              <td className={cn(r.dirty.hk1 && 'bg-warning-100 dark:bg-warning-800/40')}>
                <LevelSelect
                  label={`${r.row.studentName} – rèn luyện học kì I`}
                  value={r.hk1}
                  dirty={r.dirty.hk1}
                  disabled={disabled}
                  onChange={(v) => onLevelChange(r.row.studentId, 'hk1', v)}
                />
              </td>
              <td>
                <StatsCell stats={r.row.stats} sem="2" />
              </td>
              <td>
                <SuggestionCell
                  level={r.row.suggestion.hk2}
                  current={r.hk2}
                  reason={r.row.suggestion.reason}
                  disabled={disabled}
                  onApply={() => onLevelChange(r.row.studentId, 'hk2', r.row.suggestion.hk2)}
                />
              </td>
              <td className={cn(r.dirty.hk2 && 'bg-warning-100 dark:bg-warning-800/40')}>
                <LevelSelect
                  label={`${r.row.studentName} – rèn luyện học kì II`}
                  value={r.hk2}
                  dirty={r.dirty.hk2}
                  disabled={disabled}
                  onChange={(v) => onLevelChange(r.row.studentId, 'hk2', v)}
                />
              </td>
              <td>
                <LevelBadge level={r.year} size="sm" emptyLabel="—" />
              </td>
              <td className={cn(r.dirty.summer && 'bg-warning-100 dark:bg-warning-800/40')}>
                <span title={r.summerApplicable ? 'Kết quả đánh giá lại sau rèn luyện trong hè' : 'Chỉ nhập khi kết quả rèn luyện cả năm Chưa đạt'}>
                  <LevelSelect
                    label={`${r.row.studentName} – rèn luyện trong hè`}
                    value={r.summerApplicable ? r.summer : null}
                    options={SUMMER_OPTIONS}
                    dirty={r.dirty.summer}
                    disabled={disabled || !r.summerApplicable}
                    onChange={(v) => onLevelChange(r.row.studentId, 'summer', v)}
                  />
                </span>
              </td>
              <td>
                <LevelBadge level={r.final} size="sm" emptyLabel="—" />
              </td>
              <td className={cn('text-left', (commentSemester === 1 ? r.dirty.comment1 : r.dirty.comment2) && 'bg-warning-100 dark:bg-warning-800/40')}>
                <CommentCell
                  key={commentSemester}
                  label={`${r.row.studentName} – nhận xét học kì ${commentSemester === 1 ? 'I' : 'II'}`}
                  value={commentSemester === 1 ? r.comment1 : r.comment2}
                  disabled={disabled}
                  onChange={(t) => onCommentChange(r.row.studentId, commentSemester, t)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatsCell({ stats, sem }: { stats: ConductRow['stats']; sem: '1' | '2' }) {
  const v = stats.violations[sem];
  const p = stats.violationPoints[sem];
  const c = stats.commendations[sem];
  const a = stats.absences[sem];
  const item = (label: string, value: ReactNode, title: string, tone?: string) => (
    <span title={title} className={cn('inline-flex items-baseline gap-0.5 tabular-nums', tone)}>
      <span className="font-semibold">{value}</span>
      <span className="text-[10px]">{label}</span>
    </span>
  );
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs text-fg-muted">
      {item('VP', v, 'Số vi phạm', v > 0 ? 'text-danger-600' : undefined)}
      {item('đ trừ', p, 'Tổng điểm trừ thi đua', p > 0 ? 'text-warning-700 dark:text-warning-100' : undefined)}
      {item('khen', c, 'Số lần khen thưởng', c > 0 ? 'text-success-700 dark:text-success-200' : undefined)}
      {item('nghỉ', a, 'Số buổi nghỉ', a > 0 ? 'text-warning-700 dark:text-warning-100' : undefined)}
    </span>
  );
}

function SuggestionCell({
  level,
  current,
  reason,
  disabled,
  onApply,
}: {
  level: Level4 | null;
  current: Level4 | null;
  reason: string;
  disabled?: boolean;
  onApply: () => void;
}) {
  if (level === null) return <span className="text-fg-subtle">—</span>;
  const same = level === current;
  return (
    <button
      type="button"
      onClick={onApply}
      disabled={disabled || same}
      title={`${reason}${same ? '' : '\nBấm để dùng gợi ý này.'}`}
      className={cn('rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600', !same && !disabled && 'hover:opacity-80', same && 'cursor-default')}
      aria-label={`Gợi ý ${LEVEL4_LABEL[level]}${same ? ' (đang dùng)' : ', bấm để áp dụng'}`}
    >
      <LevelBadge level={level} size="sm" variant={same ? 'soft' : 'outline'} />
    </button>
  );
}

function LevelSelect({
  label,
  value,
  options = LEVEL_OPTIONS,
  disabled,
  dirty,
  onChange,
}: {
  label: string;
  value: Level4 | null;
  options?: ReadonlyArray<{ value: Level4; label: string }>;
  disabled?: boolean;
  dirty?: boolean;
  onChange: (v: Level4 | null) => void;
}) {
  return (
    <Select<Level4>
      aria-label={label}
      size="sm"
      options={options}
      placeholder="—"
      value={value}
      disabled={disabled}
      onValueChange={(v) => onChange(v === '' ? null : v)}
      title={dirty ? 'Chưa lưu' : undefined}
      className={cn(
        'min-w-24',
        dirty && 'bg-warning-100! dark:bg-warning-800/40!',
        value === 'CD' && 'font-medium text-danger-600',
        value === 'T' && 'font-medium text-success-700 dark:text-success-200',
      )}
    />
  );
}

function CommentCell({ label, value, disabled, onChange }: { label: string; value: string; disabled?: boolean; onChange: (t: string) => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <textarea
      aria-label={label}
      value={value}
      disabled={disabled}
      rows={focused ? 4 : 1}
      maxLength={2000}
      placeholder="Nhận xét của GVCN…"
      onChange={(e) => onChange(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className={cn(
        'block rounded-md border border-border bg-surface px-2 py-1 text-[13px] leading-snug text-fg transition-[width] placeholder:text-fg-subtle',
        'focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:bg-surface-muted',
        focused ? 'w-80 resize-y' : 'w-56 resize-none overflow-hidden whitespace-nowrap',
      )}
    />
  );
}
