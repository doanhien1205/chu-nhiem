/** Phân bố mức rèn luyện theo học kì / cả năm, đếm từ dữ liệu hiện tại (đã gộp bản nháp). */
import type { Level4 } from '../../../shared/types';
import { LEVEL4_ORDER } from '../../../shared/labels';
import { LevelBadge } from '../../components/LevelBadge';
import { cn } from '../../lib/cn';
import type { EffectiveRow } from './useConductDraft';

export interface ConductDistributionProps {
  rows: ReadonlyArray<EffectiveRow>;
  className?: string;
}

type Counts = Record<Level4 | 'none', number>;

function count(rows: ReadonlyArray<EffectiveRow>, pick: (r: EffectiveRow) => Level4 | null): Counts {
  const c: Counts = { T: 0, K: 0, D: 0, CD: 0, none: 0 };
  for (const r of rows) {
    const v = pick(r);
    if (v) c[v] += 1;
    else c.none += 1;
  }
  return c;
}

export function ConductDistribution({ rows, className }: ConductDistributionProps) {
  const groups: Array<{ label: string; counts: Counts }> = [
    { label: 'Học kì I', counts: count(rows, (r) => r.hk1) },
    { label: 'Học kì II', counts: count(rows, (r) => r.hk2) },
    { label: 'Cả năm', counts: count(rows, (r) => r.final) },
  ];
  return (
    <div className={cn('grid grid-cols-1 gap-2 sm:grid-cols-3', className)}>
      {groups.map((g) => (
        <div key={g.label} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
          <span className="w-16 shrink-0 text-xs font-medium text-fg-muted uppercase">{g.label}</span>
          {LEVEL4_ORDER.map((lv) => (
            <span key={lv} className="inline-flex items-center gap-1">
              <LevelBadge level={lv} size="sm" />
              <span className="font-semibold tabular-nums">{g.counts[lv]}</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1 text-fg-muted" title="Chưa xếp mức">
            <span className="text-xs">—</span>
            <span className="font-semibold tabular-nums">{g.counts.none}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
