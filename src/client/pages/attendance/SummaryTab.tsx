import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowDown, ArrowUp, ArrowUpDown, CalendarX, MessageCircle, TriangleAlert, Users } from 'lucide-react';
import { MAX_ABSENCES_PER_YEAR } from '../../../shared/constants';
import type { AttendanceSummaryRow } from '../../../shared/types';
import { useAttendanceSummary } from '../../api/hooks';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { StatCard } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/Table';
import { cn } from '../../lib/cn';
import { compareVietnameseNames } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { zaloLink } from './common';

type SortKey = 'name' | 'total' | 'excused' | 'unexcused' | 'hk1' | 'hk2' | 'remaining';
type SortDir = 'asc' | 'desc';

const DANGER_REMAINING = 5;
const WARNING_REMAINING = 15;

function valueOf(r: AttendanceSummaryRow, key: SortKey): number | string {
  switch (key) {
    case 'name':
      return r.studentName;
    case 'total':
      return r.total;
    case 'excused':
      return r.excused;
    case 'unexcused':
      return r.unexcused;
    case 'hk1':
      return r.bySemester['1'];
    case 'hk2':
      return r.bySemester['2'];
    case 'remaining':
      return r.remainingTo45;
  }
}

/** Tab "Tổng hợp": tổng buổi nghỉ/học sinh, thanh tiến độ tới 45 buổi. */
export function SummaryTab() {
  const { classId } = useCurrentClass();
  const query = useAttendanceSummary(classId);
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'total', dir: 'desc' });

  const rows = useMemo(() => {
    const list = [...(query.data ?? [])];
    list.sort((a, b) => {
      const va = valueOf(a, sort.key);
      const vb = valueOf(b, sort.key);
      let c = typeof va === 'string' && typeof vb === 'string' ? compareVietnameseNames(va, vb) : Number(va) - Number(vb);
      if (c === 0 && sort.key !== 'name') c = compareVietnameseNames(a.studentName, b.studentName);
      return sort.dir === 'asc' ? c : -c;
    });
    return list;
  }, [query.data, sort]);

  const totals = useMemo(() => {
    const all = query.data ?? [];
    return {
      absences: all.reduce((s, r) => s + r.total, 0),
      unexcused: all.reduce((s, r) => s + r.unexcused, 0),
      withAbsence: all.filter((r) => r.total > 0).length,
      atRisk: all.filter((r) => r.remainingTo45 <= DANGER_REMAINING).length,
    };
  }, [query.data]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }));

  const header = (key: SortKey, label: string) => {
    const active = sort.key === key;
    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <button
        type="button"
        onClick={() => toggleSort(key)}
        className={cn('inline-flex items-center gap-1 uppercase hover:text-fg', active && 'text-brand-700 dark:text-brand-300')}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    );
  };

  const columns: Column<AttendanceSummaryRow>[] = [
    {
      key: 'name',
      header: header('name', 'Họ tên'),
      cell: (r) => (
        <Link to={`/hoc-sinh/${r.studentId}`} className="font-medium text-fg no-underline hover:text-brand-600 hover:underline">
          {r.studentName}
        </Link>
      ),
    },
    { key: 'total', header: header('total', 'Tổng buổi nghỉ'), numeric: true, cell: (r) => <span className="font-semibold">{r.total}</span> },
    { key: 'excused', header: header('excused', 'Có phép'), numeric: true, cell: (r) => r.excused },
    { key: 'unexcused', header: header('unexcused', 'Không phép'), numeric: true, cell: (r) => (r.unexcused > 0 ? <span className="text-danger-600">{r.unexcused}</span> : 0) },
    { key: 'hk1', header: header('hk1', 'HK I'), numeric: true, hideBelow: 'md', cell: (r) => r.bySemester['1'] },
    { key: 'hk2', header: header('hk2', 'HK II'), numeric: true, hideBelow: 'md', cell: (r) => r.bySemester['2'] },
    {
      key: 'remaining',
      header: header('remaining', `Còn lại tới ${MAX_ABSENCES_PER_YEAR}`),
      width: 220,
      cell: (r) => <RemainingBar row={r} />,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      nowrap: true,
      cell: (r) =>
        r.total > 0 ? (
          <Link
            to={zaloLink(r.studentId, 'chuyen_can_canh_bao', { so_buoi_nghi: String(r.total) })}
            className="inline-flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-brand-600"
            aria-label="Gửi Zalo cảnh báo chuyên cần"
            title="Gửi Zalo cảnh báo chuyên cần"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
          </Link>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Tổng buổi nghỉ" value={totals.absences} icon={<CalendarX />} tone="brand" hint="Cả năm học, mọi học sinh" />
        <StatCard label="Không phép" value={totals.unexcused} icon={<CalendarX />} tone={totals.unexcused > 0 ? 'warning' : 'neutral'} />
        <StatCard label="HS có nghỉ" value={totals.withAbsence} icon={<Users />} tone="info" hint={query.data ? `/ ${query.data.length} học sinh` : undefined} />
        <StatCard label={`Còn ≤ ${DANGER_REMAINING} buổi`} value={totals.atRisk} icon={<TriangleAlert />} tone={totals.atRisk > 0 ? 'danger' : 'neutral'} hint="Nguy cơ không được lên lớp" />
      </div>

      <Callout tone="info" title={`TT22/2021 Điều 12: nghỉ quá ${MAX_ABSENCES_PER_YEAR} buổi/năm học thì không được lên lớp`} compact>
        Tính theo kế hoạch 01 buổi/ngày, <strong>bao gồm cả nghỉ có phép và không phép</strong>, liên tục hoặc không liên tục. Không có cơ chế đánh giá lại
        cho điều kiện này, nên cần nhắc phụ huynh sớm khi số buổi còn lại ít.
      </Callout>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.studentId}
          loading={query.isPending}
          emptyTitle="Chưa có dữ liệu chuyên cần"
          emptyDescription="Điểm danh hằng ngày ở tab Điểm danh; bảng này tổng hợp số buổi nghỉ theo học sinh."
          caption="Tổng hợp chuyên cần"
          rowClassName={(r) => cn(r.remainingTo45 <= DANGER_REMAINING && r.total > 0 && 'bg-danger-50/60 dark:bg-danger-800/15')}
          footer={
            rows.length > 0 ? (
              <tr>
                <td className="px-3 py-2 font-semibold">Tổng ({rows.length} HS)</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{totals.absences}</td>
                <td className="px-3 py-2 text-right tabular-nums">{rows.reduce((s, r) => s + r.excused, 0)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{totals.unexcused}</td>
                <td className="hidden px-3 py-2 text-right tabular-nums md:table-cell">{rows.reduce((s, r) => s + r.bySemester['1'], 0)}</td>
                <td className="hidden px-3 py-2 text-right tabular-nums md:table-cell">{rows.reduce((s, r) => s + r.bySemester['2'], 0)}</td>
                <td colSpan={2} />
              </tr>
            ) : undefined
          }
        />
      )}
      {query.data && query.data.length > 0 && (
        <div className="flex justify-end">
          <Button size="sm" variant="ghost" onClick={() => setSort({ key: 'total', dir: 'desc' })} disabled={sort.key === 'total' && sort.dir === 'desc'}>
            Sắp xếp mặc định
          </Button>
        </div>
      )}
    </div>
  );
}

/** Thanh tiến độ số buổi đã nghỉ / 45 – đỏ khi còn ≤ 5, vàng khi còn ≤ 15. */
function RemainingBar({ row }: { row: AttendanceSummaryRow }) {
  const limit = MAX_ABSENCES_PER_YEAR;
  const remaining = Math.max(0, row.remainingTo45);
  const pct = Math.min(100, Math.round((row.total / limit) * 100));
  const tone = remaining <= DANGER_REMAINING ? 'bg-danger-600' : remaining <= WARNING_REMAINING ? 'bg-warning-500' : 'bg-brand-500';
  const text = remaining <= DANGER_REMAINING ? 'text-danger-600 font-semibold' : remaining <= WARNING_REMAINING ? 'text-warning-700' : 'text-fg-muted';
  return (
    <div className="flex items-center gap-2">
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-surface-sunken"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(limit, row.total)}
        aria-label={`Đã nghỉ ${row.total}/${limit} buổi`}
      >
        <div className={cn('h-full rounded-full transition-[width]', tone)} style={{ width: `${pct}%` }} />
      </div>
      <span className={cn('w-16 shrink-0 text-right text-xs tabular-nums', text)}>
        {row.total > limit ? `vượt ${row.total - limit}` : `còn ${remaining}`}
      </span>
    </div>
  );
}
