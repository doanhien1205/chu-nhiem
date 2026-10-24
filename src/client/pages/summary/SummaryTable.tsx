import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Users } from 'lucide-react';
import { Link } from 'react-router';
import type { ClassSummary, PromotionStatus, RewardTitle, SummaryRow } from '../../../shared/types';
import { MAX_ABSENCES_PER_YEAR } from '../../../shared/constants';
import { PROMOTION_LABEL, REWARD_LABEL, STUDENT_STATUS_LABEL } from '../../../shared/labels';
import { LevelBadge } from '../../components/LevelBadge';
import { ScoreCell } from '../../components/ScoreCell';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { SearchInput } from '../../components/ui/SearchInput';
import { Tooltip } from '../../components/ui/Tooltip';
import { cn } from '../../lib/cn';
import { matchesSearch } from '../../lib/format';
import { formatSubjectValue, sortRows, type SortDir, type SortKey } from './summaryUtils';

interface SortState {
  key: SortKey;
  dir: SortDir;
}

const PROMOTION_TONE: Record<PromotionStatus, BadgeTone> = {
  len_lop: 'success',
  kiem_tra_lai: 'warning',
  ren_luyen_he: 'warning',
  kiem_tra_lai_va_ren_luyen_he: 'warning',
  o_lai_lop: 'danger',
  chua_du_du_lieu: 'neutral',
};

const REWARD_SHORT: Record<RewardTitle, string> = { xuat_sac: 'Xuất sắc', gioi: 'Giỏi' };

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  className,
  title,
}: {
  label: ReactNode;
  sortKey: SortKey;
  sort: SortState;
  onSort: (k: SortKey) => void;
  className?: string;
  title?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = active ? (sort.dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={className} title={title}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn('inline-flex max-w-full items-center gap-1 rounded px-0.5 hover:text-fg focus-visible:outline-2 focus-visible:outline-brand-600', active && 'text-fg')}
      >
        <span className="truncate">{label}</span>
        <Icon className={cn('size-3 shrink-0', active ? 'text-brand-600' : 'text-fg-subtle')} aria-hidden="true" />
      </button>
    </th>
  );
}

/** Thứ tự mặc định khi bấm lần đầu: tên tăng dần, các cột số/mức giảm dần */
function defaultDir(k: SortKey): SortDir {
  return k === 'name' || k === 'order' ? 'asc' : 'desc';
}

export function SummaryTable({ summary }: { summary: ClassSummary }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortState>({ key: 'order', dir: 'asc' });
  const isYear = summary.period === 'year';
  const subjects = useMemo(() => summary.subjects.filter((s) => s.isActive), [summary.subjects]);

  const rows = useMemo(() => {
    const filtered = q ? summary.rows.filter((r) => matchesSearch(`${r.studentName} ${r.studentCode}`, q)) : summary.rows;
    return sortRows(filtered, sort.key, sort.dir);
  }, [summary.rows, q, sort]);

  const onSort = (k: SortKey) =>
    setSort((prev) => (prev.key === k ? { key: k, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: defaultDir(k) }));

  if (summary.rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-surface">
        <EmptyState icon={<Users />} title="Chưa có học sinh" description="Thêm học sinh trong mục Học sinh để lập bảng tổng hợp." />
      </div>
    );
  }

  const stickyNameHead = 'sticky left-10 z-20 bg-surface-muted text-left';
  const stickyNameCell = 'sticky left-10 z-[5] bg-surface text-left';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SearchInput value={q} onValueChange={setQ} placeholder="Tìm học sinh…" size="sm" className="w-full sm:w-72" aria-label="Tìm học sinh trong bảng tổng hợp" />
        <p className="text-xs text-fg-muted">
          Hiển thị <span className="font-semibold text-fg tabular-nums">{rows.length}</span>/{summary.rows.length} học sinh · bấm tiêu đề cột để sắp xếp
        </p>
      </div>

      <div className="max-h-[70vh] overflow-auto rounded-lg border border-border bg-surface scrollbar-thin">
        <table className="table-sheet">
          <thead>
            <tr>
              <th scope="col" className="sticky-col w-10">
                STT
              </th>
              <SortHeader label="Họ và tên" sortKey="name" sort={sort} onSort={onSort} className={cn(stickyNameHead, 'min-w-48')} />
              {subjects.map((s) => (
                <SortHeader key={s.id} label={s.shortName || s.name} title={s.name} sortKey={`subject:${s.id}`} sort={sort} onSort={onSort} className="min-w-12" />
              ))}
              <SortHeader label="Học tập" sortKey="academic" sort={sort} onSort={onSort} />
              <SortHeader label="Rèn luyện" sortKey="conduct" sort={sort} onSort={onSort} />
              {isYear && (
                <th scope="col" className="min-w-24">
                  Danh hiệu
                </th>
              )}
              {isYear && (
                <th scope="col" className="min-w-40">
                  Xét lên lớp
                </th>
              )}
              <SortHeader label="Nghỉ" sortKey="absences" sort={sort} onSort={onSort} title="Số buổi nghỉ" />
              <SortHeader label="Vi phạm" sortKey="violations" sort={sort} onSort={onSort} title="Số lần vi phạm" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={subjects.length + 6 + (isYear ? 2 : 0)} className="py-8 text-center text-fg-muted">
                  Không tìm thấy học sinh nào khớp “{q}”.
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <SummaryTableRow key={r.studentId} row={r} index={i} subjectIds={subjects.map((s) => s.id)} isYear={isYear} nameCellClass={stickyNameCell} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-fg-subtle">
        Dấu <span className="font-semibold text-fg">*</span> cạnh mức học tập: đã điều chỉnh lên mức liền kề theo TT22 Điều 9 khoản 3 (di chuột để xem lý do).
      </p>
    </div>
  );
}

function SummaryTableRow({
  row,
  index,
  subjectIds,
  isYear,
  nameCellClass,
}: {
  row: SummaryRow;
  index: number;
  subjectIds: number[];
  isYear: boolean;
  nameCellClass: string;
}) {
  const inactive = row.status !== 'active';
  const a = row.academic;
  const adjustReason = a.adjusted
    ? a.adjustedBySubjectName
      ? `Điều chỉnh từ ${a.rawLevel ? `mức ${a.rawLevel}` : 'mức thấp hơn'} do môn ${a.adjustedBySubjectName}`
      : (a.explanation[a.explanation.length - 1] ?? 'Đã điều chỉnh lên mức liền kề')
    : '';
  const promo = row.promotion;
  return (
    <tr className={cn(inactive && 'text-fg-muted')}>
      <td className="sticky-col text-center text-fg-subtle">{index + 1}</td>
      <td className={nameCellClass}>
        <div className="flex items-center gap-2">
          <Link to={`/hoc-sinh/${row.studentId}`} className="font-medium text-fg no-underline hover:text-brand-600 hover:underline">
            {row.studentName}
          </Link>
          {inactive && (
            <Badge tone="neutral" variant="outline" size="sm">
              {STUDENT_STATUS_LABEL[row.status]}
            </Badge>
          )}
        </div>
      </td>
      {subjectIds.map((id) => (
        <td key={id}>
          <ScoreCell value={row.subjectValues[String(id)] ?? null} />
        </td>
      ))}
      <td>
        <span className="inline-flex items-center gap-0.5">
          <LevelBadge level={a.level} size="sm" />
          {a.adjusted && (
            <Tooltip content={adjustReason}>
              <button type="button" className="rounded px-0.5 font-bold text-brand-600" aria-label={`Đã điều chỉnh: ${adjustReason}`}>
                *
              </button>
            </Tooltip>
          )}
        </span>
      </td>
      <td>
        <LevelBadge level={row.conduct} size="sm" />
      </td>
      {isYear && (
        <td>
          {row.reward ? (
            <Badge tone="success" size="sm" title={REWARD_LABEL[row.reward]}>
              {REWARD_SHORT[row.reward]}
            </Badge>
          ) : (
            <span className="text-fg-subtle">—</span>
          )}
        </td>
      )}
      {isYear && (
        <td className="text-left">
          {promo ? (
            <div className="flex flex-col items-start gap-0.5">
              <Badge tone={PROMOTION_TONE[promo.status]} size="sm" title={promo.reasons.join('; ') || undefined}>
                {PROMOTION_LABEL[promo.status]}
              </Badge>
              {promo.retestSubjects.length > 0 && (
                <span className="text-[11px] text-fg-muted whitespace-normal">
                  {promo.retestSubjects.map((s) => `${s.name} (${formatSubjectValue(s.value)})`).join(', ')}
                </span>
              )}
            </div>
          ) : (
            <span className="text-fg-subtle">—</span>
          )}
        </td>
      )}
      <td className={cn(row.absences > MAX_ABSENCES_PER_YEAR && 'font-semibold text-danger-600')} title={row.absences > MAX_ABSENCES_PER_YEAR ? `Quá ${MAX_ABSENCES_PER_YEAR} buổi/năm` : undefined}>
        {row.absences}
      </td>
      <td className={cn(row.violations > 0 && 'font-medium')}>{row.violations}</td>
    </tr>
  );
}
