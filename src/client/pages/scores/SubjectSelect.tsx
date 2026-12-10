/** Ô chọn môn, nhóm theo hình thức đánh giá (điểm số / nhận xét) bằng <optgroup>. */
import { ChevronDown } from 'lucide-react';
import type { Subject } from '../../../shared/types';
import { controlClass, controlSize } from '../../components/ui';
import { cn } from '../../lib/cn';

export interface SubjectSelectProps {
  subjects: ReadonlyArray<Subject>;
  value: number | null;
  onChange: (subjectId: number) => void;
  className?: string;
  disabled?: boolean;
}

export function SubjectSelect({ subjects, value, onChange, className, disabled }: SubjectSelectProps) {
  const score = subjects.filter((s) => s.kind === 'score');
  const comment = subjects.filter((s) => s.kind === 'comment');
  const render = (s: Subject) => (
    <option key={s.id} value={s.id}>
      {s.name}
    </option>
  );
  return (
    <div className={cn('relative flex items-center', className)}>
      <select
        aria-label="Môn học"
        value={value ?? ''}
        disabled={disabled}
        onChange={(e) => {
          const id = Number(e.target.value);
          if (Number.isInteger(id) && id > 0) onChange(id);
        }}
        className={cn(controlClass, controlSize.md, 'min-w-56 appearance-none pr-9')}
      >
        {value === null && <option value="">— Chọn môn —</option>}
        {score.length > 0 && <optgroup label="Môn đánh giá bằng điểm số">{score.map(render)}</optgroup>}
        {comment.length > 0 && <optgroup label="Môn đánh giá bằng nhận xét (Đ/CĐ)">{comment.map(render)}</optgroup>}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 size-4 text-fg-subtle" aria-hidden="true" />
    </div>
  );
}
