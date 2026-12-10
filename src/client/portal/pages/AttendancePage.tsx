import { CalendarCheck, CalendarX } from 'lucide-react';
import { MAX_ABSENCES_PER_YEAR } from '../../../shared/constants';
import { ATTENDANCE_KIND_LABEL } from '../../../shared/labels';
import { Badge } from '../../components/ui/Badge';
import { Callout } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { cn } from '../../lib/cn';
import { formatWeekdayDate } from '../../lib/format';
import { usePortalOverview } from '../api';
import { PortalPage, SectionTitle } from '../components/PortalPage';
import { FeatureHidden, QueryBoundary } from '../components/QueryBoundary';

const SESSION_LABEL = { sang: 'Buổi sáng', chieu: 'Buổi chiều' } as const;

export function AttendancePage() {
  const q = usePortalOverview();
  return (
    <PortalPage title="Chuyên cần" icon={<CalendarCheck />} description="Số buổi nghỉ học trong năm học">
      <QueryBoundary query={q}>
        {(data) => {
          if (!data.settings.showAttendance || !data.attendance) return <FeatureHidden what="chuyên cần" />;
          const a = data.attendance;
          const remaining = Math.max(0, MAX_ABSENCES_PER_YEAR - a.total);
          const ratio = Math.min(1, a.total / MAX_ABSENCES_PER_YEAR);
          const level = a.total >= MAX_ABSENCES_PER_YEAR ? 'over' : a.total >= MAX_ABSENCES_PER_YEAR - 10 ? 'near' : 'ok';
          return (
            <>
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Tổng buổi nghỉ" value={a.total} />
                <Stat label="Có phép" value={a.excused} />
                <Stat label="Không phép" value={a.unexcused} danger={a.unexcused > 0} />
              </div>

              <Card>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">Giới hạn {MAX_ABSENCES_PER_YEAR} buổi/năm</span>
                  <span className="text-fg-muted tabular-nums">
                    còn <strong className="text-fg">{remaining}</strong> buổi
                  </span>
                </div>
                <div
                  className="mt-2 h-3 overflow-hidden rounded-full bg-surface-sunken"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={MAX_ABSENCES_PER_YEAR}
                  aria-valuenow={a.total}
                  aria-label="Số buổi đã nghỉ"
                >
                  <div
                    className={cn('h-full rounded-full', level === 'ok' ? 'bg-success-500' : level === 'near' ? 'bg-warning-500' : 'bg-danger-500')}
                    style={{ width: `${Math.max(2, ratio * 100)}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-fg-muted">
                  Theo Thông tư 22/2021, học sinh nghỉ quá {MAX_ABSENCES_PER_YEAR} buổi trong năm học (có phép hoặc không phép) sẽ không được lên lớp.
                </p>
              </Card>

              {level !== 'ok' && (
                <Callout tone={level === 'over' ? 'danger' : 'warning'} title={level === 'over' ? 'Con đã nghỉ quá số buổi cho phép' : 'Con sắp chạm giới hạn 45 buổi nghỉ'}>
                  Gia đình vui lòng liên hệ GVCN để cùng trao đổi, hạn chế cho con nghỉ học.
                </Callout>
              )}

              <Card flush>
                <div className="border-b border-border px-4 py-3">
                  <SectionTitle>10 lần nghỉ gần nhất</SectionTitle>
                </div>
                {a.recent.length === 0 ? (
                  <EmptyState size="sm" icon={<CalendarCheck />} title="Con chưa nghỉ buổi nào" description="Cảm ơn gia đình đã cho con đi học đều đặn." />
                ) : (
                  <ul className="divide-y divide-border">
                    {a.recent.map((r) => (
                      <li key={r.id} className="flex items-start gap-3 px-4 py-3">
                        <CalendarX className={cn('mt-0.5 size-5 shrink-0', r.kind === 'khong_phep' ? 'text-danger-600' : 'text-fg-subtle')} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-medium">{formatWeekdayDate(r.date)}</p>
                          <p className="text-sm text-fg-muted">
                            {SESSION_LABEL[r.session]}
                            {r.reason && ` · ${r.reason}`}
                          </p>
                        </div>
                        <Badge tone={r.kind === 'khong_phep' ? 'danger' : 'neutral'}>{ATTENDANCE_KIND_LABEL[r.kind]}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          );
        }}
      </QueryBoundary>
    </PortalPage>
  );
}

function Stat({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <Card padding="sm" className="text-center">
      <p className={cn('text-2xl font-semibold tabular-nums', danger && 'text-danger-600')}>{value}</p>
      <p className="text-xs text-fg-muted">{label}</p>
    </Card>
  );
}
