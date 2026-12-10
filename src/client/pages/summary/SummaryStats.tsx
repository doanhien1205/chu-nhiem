import { Award, BookOpenCheck, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import type { ClassSummary, Level4, PromotionStatus } from '../../../shared/types';
import { LEVEL4_LABEL, LEVEL4_ORDER, PROMOTION_LABEL, REWARD_LABEL } from '../../../shared/labels';
import { LEVEL4_TONE } from '../../components/LevelBadge';
import { StatCard } from '../../components/ui/Card';
import { cn } from '../../lib/cn';

const dotTone: Record<Level4 | 'none', string> = {
  T: 'bg-success-600',
  K: 'bg-brand-500',
  D: 'bg-warning-600',
  CD: 'bg-danger-700',
  none: 'bg-fg-subtle',
};

/** Thẻ phân bố 4 mức + chưa đủ dữ liệu */
function DistributionCard({
  label,
  icon,
  counts,
  total,
}: {
  label: string;
  icon: React.ReactNode;
  counts: Record<Level4 | 'none', number>;
  total: number;
}) {
  const items: Array<{ key: Level4 | 'none'; label: string }> = [
    ...LEVEL4_ORDER.map((l) => ({ key: l, label: LEVEL4_LABEL[l] })),
    { key: 'none', label: 'Chưa đủ dữ liệu' },
  ];
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4 shadow-card">
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950 [&>svg]:size-5" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-fg-muted uppercase tracking-wide">{label}</p>
        <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-sm sm:grid-cols-3">
          {items.map((it) => {
            const n = counts[it.key] ?? 0;
            return (
              <div key={it.key} className={cn('flex items-baseline gap-1.5', it.key === 'none' && n === 0 && 'hidden')}>
                <span className={cn('mt-1.5 size-2 shrink-0 self-start rounded-full', dotTone[it.key])} aria-hidden="true" />
                <dt className="truncate text-fg-muted">{it.label}</dt>
                <dd className="ml-auto font-semibold tabular-nums">
                  {n}
                  {total > 0 && it.key !== 'none' && <span className="ml-1 text-xs font-normal text-fg-subtle">({Math.round((n / total) * 100)}%)</span>}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </div>
  );
}

const PROMOTION_ORDER: PromotionStatus[] = ['len_lop', 'kiem_tra_lai', 'ren_luyen_he', 'kiem_tra_lai_va_ren_luyen_he', 'o_lai_lop', 'chua_du_du_lieu'];
const PROMOTION_SHORT: Record<PromotionStatus, string> = {
  len_lop: 'Lên lớp',
  kiem_tra_lai: 'Kiểm tra lại',
  ren_luyen_he: 'Rèn luyện hè',
  kiem_tra_lai_va_ren_luyen_he: 'KT lại + RL hè',
  o_lai_lop: 'Ở lại lớp',
  chua_du_du_lieu: 'Chưa đủ dữ liệu',
};

export function SummaryStats({ summary }: { summary: ClassSummary }) {
  const total = summary.rows.length;
  const active = summary.rows.filter((r) => r.status === 'active').length;
  const isYear = summary.period === 'year';
  const rewards = summary.distribution.rewards;
  const promo = summary.distribution.promotion;
  const withAcademic = total - (summary.distribution.academic.none ?? 0);
  const withConduct = total - (summary.distribution.conduct.none ?? 0);

  return (
    <div className={cn('grid grid-cols-1 gap-3 md:grid-cols-2', isYear ? 'xl:grid-cols-5' : 'xl:grid-cols-3')}>
      <StatCard
        label="Sĩ số"
        value={total}
        icon={<Users />}
        hint={active < total ? `${active} đang học · ${total - active} đã chuyển/thôi học` : 'Học sinh đang học'}
      />
      <DistributionCard label="Kết quả học tập" icon={<BookOpenCheck />} counts={summary.distribution.academic} total={withAcademic} />
      <DistributionCard label="Kết quả rèn luyện" icon={<ShieldCheck />} counts={summary.distribution.conduct} total={withConduct} />
      {isYear && (
        <>
          <div className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4 shadow-card">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-50 text-success-600 dark:bg-success-800/30 [&>svg]:size-5" aria-hidden="true">
              <Award />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-fg-muted uppercase tracking-wide">Khen thưởng</p>
              <dl className="mt-1.5 flex flex-col gap-0.5 text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="truncate text-fg-muted">{REWARD_LABEL.xuat_sac}</dt>
                  <dd className="font-semibold tabular-nums">{rewards.xuat_sac ?? 0}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="truncate text-fg-muted">{REWARD_LABEL.gioi}</dt>
                  <dd className="font-semibold tabular-nums">{rewards.gioi ?? 0}</dd>
                </div>
              </dl>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4 shadow-card">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-info-50 text-info-600 dark:bg-info-800/30 [&>svg]:size-5" aria-hidden="true">
              <GraduationCap />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-fg-muted uppercase tracking-wide">Xét lên lớp</p>
              <dl className="mt-1.5 flex flex-col gap-0.5 text-sm">
                {PROMOTION_ORDER.filter((s) => (promo[s] ?? 0) > 0 || s === 'len_lop').map((s) => (
                  <div key={s} className="flex items-baseline justify-between gap-2" title={PROMOTION_LABEL[s]}>
                    <dt className="truncate text-fg-muted">{PROMOTION_SHORT[s]}</dt>
                    <dd className={cn('font-semibold tabular-nums', s === 'o_lai_lop' && (promo[s] ?? 0) > 0 && 'text-danger-600')}>{promo[s] ?? 0}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
