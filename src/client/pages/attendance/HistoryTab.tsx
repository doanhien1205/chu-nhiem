import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { addDays } from '../../../shared/dates';
import { ATTENDANCE_KIND_LABEL } from '../../../shared/labels';
import type { AttendanceRecord } from '../../../shared/types';
import { useAttendance, useStudents } from '../../api/hooks';
import { Badge } from '../../components/ui/Badge';
import { ErrorState } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { DateInput } from '../../components/ui/DateInput';
import { Pagination, paginate } from '../../components/ui/Pagination';
import { Select } from '../../components/ui/Select';
import { DataTable, Td, type Column } from '../../components/ui/Table';
import { formatDate } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { SESSION_LABEL } from './common';

const PAGE_SIZE = 50;

interface Row extends AttendanceRecord {
  studentName: string;
}

/** Tab "Lịch sử": bản ghi nghỉ học theo khoảng ngày và học sinh. */
export function HistoryTab() {
  const { classId, today, classInfo } = useCurrentClass();
  const [from, setFrom] = useState(() => addDays(today, -30));
  const [to, setTo] = useState(today);
  const [studentId, setStudentId] = useState<number | ''>('');
  const [page, setPage] = useState(1);

  const students = useStudents(classId, { status: 'all' });
  const query = useAttendance(classId, from, to);

  const nameById = useMemo(() => new Map((students.data ?? []).map((s) => [s.id, s.fullName])), [students.data]);
  const studentOptions = useMemo(() => (students.data ?? []).map((s) => ({ value: s.id, label: s.fullName })), [students.data]);

  const rows = useMemo<Row[]>(
    () =>
      (query.data ?? [])
        .filter((r) => studentId === '' || r.studentId === studentId)
        .map((r) => ({ ...r, studentName: nameById.get(r.studentId) ?? `HS #${r.studentId}` }))
        .sort((a, b) => (a.date === b.date ? (a.session === b.session ? a.studentName.localeCompare(b.studentName, 'vi') : a.session === 'sang' ? -1 : 1) : b.date < a.date ? -1 : 1)),
    [query.data, studentId, nameById],
  );
  const excused = rows.filter((r) => r.kind === 'co_phep').length;
  const unexcused = rows.length - excused;

  const columns: Column<Row>[] = [
    { key: 'date', header: 'Ngày', nowrap: true, cell: (r) => formatDate(r.date) },
    { key: 'session', header: 'Buổi', nowrap: true, cell: (r) => SESSION_LABEL[r.session] },
    {
      key: 'student',
      header: 'Học sinh',
      cell: (r) => (
        <Link to={`/hoc-sinh/${r.studentId}`} className="font-medium text-fg no-underline hover:text-brand-600 hover:underline">
          {r.studentName}
        </Link>
      ),
    },
    {
      key: 'kind',
      header: 'Loại',
      nowrap: true,
      cell: (r) => (
        <Badge tone={r.kind === 'co_phep' ? 'warning' : 'danger'} size="sm" dot>
          {ATTENDANCE_KIND_LABEL[r.kind]}
        </Badge>
      ),
    },
    { key: 'reason', header: 'Lý do', cell: (r) => r.reason || <span className="text-fg-subtle">—</span> },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card padding="sm">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <DateInput label="Từ ngày" size="sm" value={from} min={classInfo.hk1Start} max={to} onValueChange={(v) => { if (v) { setFrom(v); setPage(1); } }} />
          <DateInput label="Đến ngày" size="sm" value={to} min={from} max={classInfo.hk2End} onValueChange={(v) => { if (v) { setTo(v); setPage(1); } }} />
          <Select<number>
            label="Học sinh"
            size="sm"
            options={studentOptions}
            value={studentId}
            onValueChange={(v) => { setStudentId(v); setPage(1); }}
            placeholder="Tất cả"
            containerClassName="col-span-2 md:col-span-1"
          />
          <div className="flex items-end text-sm text-fg-muted md:pb-2">
            {query.data && (
              <span>
                {rows.length} buổi nghỉ · <span className="text-warning-700">{excused} có phép</span> · <span className="text-danger-600">{unexcused} không phép</span>
              </span>
            )}
          </div>
        </div>
      </Card>
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={paginate(rows, page, PAGE_SIZE)}
            rowKey={(r) => r.id}
            loading={query.isPending}
            emptyTitle="Không có buổi nghỉ trong khoảng đã chọn"
            emptyDescription="Học sinh đi học đầy đủ hoặc chưa điểm danh những ngày này."
            caption="Lịch sử nghỉ học"
            footer={
              rows.length > 0 ? (
                <tr>
                  <Td colSpan={5} className="font-semibold">
                    Tổng: {rows.length} buổi nghỉ ({excused} có phép, {unexcused} không phép)
                  </Td>
                </tr>
              ) : undefined
            }
          />
          {rows.length > PAGE_SIZE && <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />}
        </>
      )}
    </div>
  );
}
