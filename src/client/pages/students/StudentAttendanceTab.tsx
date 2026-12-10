import { CalendarCheck, CalendarX } from 'lucide-react';
import type { AttendanceSession, ClassInfo } from '../../../shared/types';
import { MAX_ABSENCES_PER_YEAR } from '../../../shared/constants';
import { semesterOfDate } from '../../../shared/dates';
import { ATTENDANCE_KIND_LABEL } from '../../../shared/labels';
import { useAttendance } from '../../api/hooks';
import { Badge } from '../../components/ui/Badge';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader, StatCard } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonCard, SkeletonTable } from '../../components/ui/Skeleton';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { cn } from '../../lib/cn';
import { formatWeekdayDate } from '../../lib/format';

const SESSION_LABEL: Record<AttendanceSession, string> = { sang: 'Sáng', chieu: 'Chiều' };

export interface StudentAttendanceTabProps {
  classId: number;
  studentId: number;
  classInfo: ClassInfo;
}

/** Tab "Chuyên cần": tổng buổi nghỉ (có phép / không phép), thanh tiến độ tới 45 buổi, danh sách ngày nghỉ. */
export function StudentAttendanceTab({ classId, studentId, classInfo }: StudentAttendanceTabProps) {
  const q = useAttendance(classId, classInfo.hk1Start, classInfo.hk2End);

  if (q.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
        <SkeletonTable rows={5} cols={4} />
      </div>
    );
  }
  if (q.isError) return <ErrorState error={q.error} title="Không tải được dữ liệu chuyên cần" onRetry={() => void q.refetch()} retrying={q.isFetching} />;

  const records = q.data
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => b.date.localeCompare(a.date) || (a.session === 'sang' ? -1 : 1));
  const total = records.length;
  const excused = records.filter((r) => r.kind === 'co_phep').length;
  const unexcused = total - excused;
  const hk1 = records.filter((r) => semesterOfDate(classInfo, r.date) === 1).length;
  const hk2 = total - hk1;
  const limit = MAX_ABSENCES_PER_YEAR;
  const remaining = Math.max(0, limit - total);
  const ratio = Math.min(1, total / limit);
  const tone = total >= limit ? 'danger' : ratio >= 2 / 3 ? 'danger' : ratio >= 4 / 9 ? 'warning' : 'brand';
  const bar = tone === 'danger' ? 'bg-danger-500' : tone === 'warning' ? 'bg-warning-500' : 'bg-brand-500';

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Tổng buổi nghỉ" value={total} hint={`HK I: ${hk1} · HK II: ${hk2}`} tone={tone} icon={<CalendarX />} />
        <StatCard label="Có phép" value={excused} tone="info" />
        <StatCard label="Không phép" value={unexcused} tone={unexcused > 0 ? 'warning' : 'neutral'} />
        <StatCard label={`Còn lại đến ${limit}`} value={remaining} hint="buổi (TT22 Điều 12)" tone={remaining === 0 ? 'danger' : 'success'} icon={<CalendarCheck />} />
      </div>

      <Card>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">Tiến độ nghỉ học trong năm</span>
          <span className="tabular-nums text-fg-muted">
            {total} / {limit} buổi
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(total, limit)}
          aria-label="Số buổi nghỉ so với giới hạn 45 buổi/năm"
          className="h-3 w-full overflow-hidden rounded-full bg-surface-sunken"
        >
          <div className={cn('h-full rounded-full transition-[width]', bar)} style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
        <p className="mt-2 text-xs text-fg-muted">
          {total >= limit
            ? 'Đã vượt giới hạn 45 buổi/năm – học sinh không đủ điều kiện lên lớp theo TT22/2021.'
            : total >= 30
              ? 'Nguy cơ cao: cần thông báo gia đình và theo dõi sát.'
              : total >= 20
                ? 'Cần nhắc nhở gia đình bảo đảm chuyên cần.'
                : 'Nghỉ quá 45 buổi/năm (có phép hoặc không phép) sẽ không được lên lớp.'}
        </p>
      </Card>

      <Card flush>
        <CardHeader divider title="Danh sách buổi nghỉ" description={total > 0 ? `${total} buổi trong năm học ${classInfo.schoolYear}` : undefined} />
        {records.length === 0 ? (
          <EmptyState size="sm" icon={<CalendarCheck />} title="Chưa nghỉ buổi nào" description="Học sinh đi học đầy đủ trong năm học này." />
        ) : (
          <Table bare dense wrapperClassName="max-h-[60vh]">
            <Thead>
              <tr>
                <Th>Ngày</Th>
                <Th align="center">Buổi</Th>
                <Th>Loại</Th>
                <Th>Lý do</Th>
                <Th align="center">Học kì</Th>
              </tr>
            </Thead>
            <Tbody>
              {records.map((r) => (
                <Tr key={r.id}>
                  <Td nowrap>{formatWeekdayDate(r.date)}</Td>
                  <Td align="center">{SESSION_LABEL[r.session]}</Td>
                  <Td>
                    <Badge tone={r.kind === 'co_phep' ? 'info' : 'warning'} size="sm" dot>
                      {ATTENDANCE_KIND_LABEL[r.kind]}
                    </Badge>
                  </Td>
                  <Td muted>{r.reason || '—'}</Td>
                  <Td align="center" muted>
                    {semesterOfDate(classInfo, r.date) === 1 ? 'I' : 'II'}
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
