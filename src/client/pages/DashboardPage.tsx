import { useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAlerts, useDashboard } from '../api/hooks';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/Callout';
import { PageHeader } from '../components/ui/PageHeader';
import { SkeletonCard } from '../components/ui/Skeleton';
import { cn } from '../lib/cn';
import { formatWeekdayDate } from '../lib/format';
import { semesterLabel } from '../lib/semester';
import { useCurrentClass } from '../providers/ClassContext';
import { AlertsCard, RecentViolationsCard, ThiDuaCard } from './dashboard/DashboardCards';
import { DashboardStats } from './dashboard/DashboardStats';
import { QuickActions } from './dashboard/QuickActions';
import { TodoCard, buildTodos } from './dashboard/TodoCard';

export function DashboardPage() {
  const { classId, classInfo: ctxClass, today, semester } = useCurrentClass();
  const dash = useDashboard(classId);
  const alerts = useAlerts(classId);

  // số học sinh có ĐTB môn dưới 5 (cảnh báo low_avg_hk / low_avg_cn chưa xử lý)
  const lowAvgStudents = useMemo(() => {
    if (!alerts.data) return null;
    const ids = new Set<number>();
    for (const a of alerts.data) {
      if (!a.dismissed && (a.type === 'low_avg_hk' || a.type === 'low_avg_cn')) ids.add(a.studentId);
    }
    return ids.size;
  }, [alerts.data]);

  const data = dash.data;
  const classInfo = data?.classInfo ?? ctxClass;
  const todos = useMemo(
    () => (data ? buildTodos({ dashboard: data, classInfo, today, semester, lowAvgStudents }) : []),
    [data, classInfo, today, semester, lowAvgStudents],
  );
  const alertTotal = data ? data.alerts.danger + data.alerts.warning + data.alerts.info : 0;

  return (
    <>
      <PageHeader
        title="Tổng quan"
        description={`Lớp ${ctxClass.name} · ${semesterLabel(semester)} · ${formatWeekdayDate(today)}`}
        actions={
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw />} onClick={() => void dash.refetch()} loading={dash.isFetching && !dash.isPending}>
            Làm mới
          </Button>
        }
      />

      {dash.isPending && (
        <div className="flex flex-col gap-5" aria-busy="true">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 5 }, (_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <SkeletonCard className="h-56" />
            <SkeletonCard className="h-56" />
            <SkeletonCard className="h-56" />
          </div>
        </div>
      )}

      {dash.isError && !data && <ErrorState title="Không tải được số liệu tổng quan" error={dash.error} onRetry={() => void dash.refetch()} retrying={dash.isFetching} />}

      {data && (
        <div className={cn('flex flex-col gap-5 transition-opacity', dash.isFetching && 'opacity-80')}>
          <DashboardStats data={data} />
          <QuickActions />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <AlertsCard alerts={data.topAlerts} total={alertTotal} />
            <RecentViolationsCard violations={data.recentViolations} />
            <ThiDuaCard rows={data.weekThiDua} />
          </div>
          <TodoCard items={todos} />
        </div>
      )}
    </>
  );
}
