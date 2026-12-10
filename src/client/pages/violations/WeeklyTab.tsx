import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import { addDays, weekRange } from '../../../shared/dates';
import type { DisciplineSummary } from '../../../shared/types';
import { useDisciplineSummary, useSettings } from '../../api/hooks';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { DateInput } from '../../components/ui/DateInput';
import { DataTable, type Column } from '../../components/ui/Table';
import { cn } from '../../lib/cn';
import { formatDate, formatDayMonth } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';

type StudentRow = DisciplineSummary['byStudent'][number];
type TypeRow = DisciplineSummary['byType'][number];
type WeekRow = DisciplineSummary['byWeek'][number];

const TREND_WEEKS = 8;

/** Tab "Thi đua tuần": xếp hạng theo học sinh, theo lỗi, xu hướng theo tuần. */
export function WeeklyTab() {
  const { classId, today, classInfo } = useCurrentClass();
  const settings = useSettings();
  const weekStartsOn = settings.data?.thiDua.weekStartsOn ?? 1;
  const basePoints = settings.data?.thiDua.basePoints ?? 100;

  const [anchor, setAnchor] = useState(today);
  const { from, to } = weekRange(anchor, weekStartsOn);
  const summary = useDisciplineSummary(classId, from, to);
  const trend = useDisciplineSummary(classId, addDays(from, -7 * (TREND_WEEKS - 1)), to);

  const byStudent = summary.data?.byStudent ?? [];
  const lowCut = useMemo(() => {
    // "nhóm thấp": 3 mức điểm thấp nhất trong số học sinh có vi phạm
    const pts = [...new Set(byStudent.filter((r) => r.violations > 0).map((r) => r.thiDuaPoints))].sort((a, b) => a - b);
    return pts.length ? pts[Math.min(2, pts.length - 1)]! : null;
  }, [byStudent]);
  const isLow = (r: StudentRow) => lowCut !== null && r.violations > 0 && r.thiDuaPoints <= lowCut;
  // top 3 hạng – không tô khi quá nhiều em đồng hạng (vd cả lớp cùng 100 điểm)
  const topCount = byStudent.filter((r) => r.rank <= 3).length;
  const isTop = (r: StudentRow) => r.rank <= 3 && topCount <= Math.max(3, Math.ceil(byStudent.length / 3));

  const studentColumns: Column<StudentRow>[] = [
    {
      key: 'rank',
      header: 'Hạng',
      align: 'center',
      width: 64,
      cell: (r) => (
        <span className={cn('inline-flex min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums', r.rank <= 3 ? 'bg-success-100 text-success-800 dark:bg-success-800/40 dark:text-success-200' : 'bg-surface-muted text-fg-muted')}>
          {r.rank}
        </span>
      ),
    },
    {
      key: 'student',
      header: 'Học sinh',
      cell: (r) => (
        <Link to={`/hoc-sinh/${r.studentId}`} className="font-medium text-fg no-underline hover:text-brand-600 hover:underline">
          {r.studentName}
        </Link>
      ),
    },
    { key: 'violations', header: 'Vi phạm', numeric: true, cell: (r) => r.violations },
    { key: 'points', header: 'Điểm trừ', numeric: true, cell: (r) => (r.points > 0 ? <span className="text-danger-600">−{r.points}</span> : '0') },
    { key: 'commendationPoints', header: 'Điểm cộng', numeric: true, cell: (r) => (r.commendationPoints > 0 ? <span className="text-success-600">+{r.commendationPoints}</span> : '0') },
    { key: 'thiDuaPoints', header: 'Điểm thi đua', numeric: true, cell: (r) => <span className="font-semibold">{r.thiDuaPoints}</span> },
  ];

  const typeColumns: Column<TypeRow>[] = [
    { key: 'name', header: 'Lỗi', cell: (r) => r.name },
    { key: 'count', header: 'Số lần', numeric: true, cell: (r) => r.count },
    { key: 'points', header: 'Điểm trừ', numeric: true, cell: (r) => `−${r.points}` },
  ];

  const inSchoolYear = from <= classInfo.hk2End && to >= classInfo.hk1Start;

  return (
    <div className="flex flex-col gap-4">
      <Card padding="sm">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="icon-sm" variant="secondary" aria-label="Tuần trước" onClick={() => setAnchor(addDays(from, -7))}>
            <ChevronLeft />
          </Button>
          <div className="min-w-0 px-1">
            <p className="text-sm font-semibold">
              Tuần {formatDate(from)} – {formatDate(to)}
            </p>
            <p className="text-xs text-fg-muted">
              Điểm gốc {basePoints} − điểm trừ + điểm cộng (tuần bắt đầu {weekStartsOn === 1 ? 'thứ Hai' : 'Chủ nhật'})
            </p>
          </div>
          <Button size="icon-sm" variant="secondary" aria-label="Tuần sau" onClick={() => setAnchor(addDays(from, 7))}>
            <ChevronRight />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAnchor(today)} disabled={anchor === today}>
            Tuần này
          </Button>
          <div className="ml-auto">
            <DateInput size="sm" aria-label="Chọn ngày trong tuần" value={anchor} onValueChange={(v) => v && setAnchor(v)} />
          </div>
        </div>
        {!inSchoolYear && (
          <p className="mt-2 text-xs text-warning-700">Tuần này nằm ngoài năm học ({formatDate(classInfo.hk1Start)} – {formatDate(classInfo.hk2End)}).</p>
        )}
      </Card>

      <Callout tone="warning" compact>
        Điểm thi đua và xếp hạng là <strong>quy ước của nhà trường</strong>, không phải quy định của Bộ GD&ĐT. Theo Điều lệ trường THCS mới (TT15/2026),
        không công khai xếp hạng cá nhân trước lớp; dùng bảng này để GVCN theo dõi và trao đổi riêng với học sinh, gia đình.
      </Callout>

      {summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} retrying={summary.isFetching} />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card flush>
            <CardHeader
              divider
              icon={<Trophy />}
              title="Xếp hạng thi đua"
              description={summary.data ? `${byStudent.length} học sinh · ${byStudent.filter((r) => r.violations > 0).length} em có vi phạm` : undefined}
              actions={
                <span className="flex items-center gap-1.5 text-xs text-fg-muted">
                  <Badge tone="success" size="sm">Top 3</Badge>
                  <Badge tone="danger" size="sm">Nhóm thấp</Badge>
                </span>
              }
            />
            <DataTable
              bare
              dense
              columns={studentColumns}
              rows={byStudent}
              rowKey={(r) => r.studentId}
              loading={summary.isPending}
              emptyTitle="Chưa có dữ liệu thi đua"
              emptyDescription="Lớp chưa có học sinh hoặc máy chủ chưa trả về tổng hợp cho tuần này."
              caption="Bảng xếp hạng thi đua tuần"
              rowClassName={(r) =>
                cn(isLow(r) && 'bg-danger-50/70 dark:bg-danger-800/15', !isLow(r) && isTop(r) && 'bg-success-50/70 dark:bg-success-800/15')
              }
            />
          </Card>

          <div className="flex flex-col gap-4">
            <Card flush>
              <CardHeader divider title="Theo loại lỗi" description="Trong tuần đã chọn" />
              <DataTable
                bare
                dense
                columns={typeColumns}
                rows={summary.data?.byType ?? []}
                rowKey={(r, i) => r.typeId ?? `other-${i}`}
                loading={summary.isPending}
                emptyTitle="Không có vi phạm trong tuần"
              />
            </Card>
            <Card>
              <CardHeader title={`Xu hướng ${TREND_WEEKS} tuần gần nhất`} description="Số vi phạm mỗi tuần; di chuột để xem điểm trừ." />
              {trend.isError ? (
                <ErrorState compact error={trend.error} onRetry={() => void trend.refetch()} />
              ) : (
                <WeekBars rows={trend.data?.byWeek ?? []} loading={trend.isPending} highlightFrom={from} />
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

/** Biểu đồ thanh đơn giản bằng div (một chuỗi: số vi phạm/tuần). */
function WeekBars({ rows, loading, highlightFrom }: { rows: ReadonlyArray<WeekRow>; loading: boolean; highlightFrom: string }) {
  if (loading) return <div className="h-36 animate-pulse rounded-md bg-surface-sunken" aria-hidden="true" />;
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-fg-muted">Chưa có dữ liệu theo tuần.</p>;
  const max = Math.max(1, ...rows.map((r) => r.violations));
  return (
    <div>
      <div className="flex h-36 items-end gap-1.5 border-b border-border" role="img" aria-label={`Số vi phạm theo tuần: ${rows.map((r) => `${formatDayMonth(r.weekStart)}: ${r.violations}`).join(', ')}`}>
        {rows.map((r) => {
          const h = Math.max(r.violations > 0 ? 6 : 2, Math.round((r.violations / max) * 100));
          const current = r.weekStart === highlightFrom;
          return (
            <div key={r.weekStart} className="group relative flex h-full flex-1 flex-col items-center justify-end" title={`Tuần ${formatDate(r.weekStart)} – ${formatDate(r.weekEnd)}: ${r.violations} vi phạm, −${r.points} điểm`}>
              <span className="mb-1 text-[11px] font-medium text-fg-muted tabular-nums">{r.violations > 0 ? r.violations : ''}</span>
              <div
                className={cn('w-full max-w-8 rounded-t-[4px] transition-colors', current ? 'bg-brand-600' : 'bg-brand-300 group-hover:bg-brand-400 dark:bg-brand-700')}
                style={{ height: `${h}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5">
        {rows.map((r) => (
          <div key={r.weekStart} className="flex-1 truncate text-center text-[10px] text-fg-subtle tabular-nums">
            {formatDayMonth(r.weekStart)}
          </div>
        ))}
      </div>
    </div>
  );
}
