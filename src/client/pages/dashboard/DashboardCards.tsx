import type { ReactNode } from 'react';
import { ArrowRight, Bell, ShieldAlert, Trophy } from 'lucide-react';
import { Link } from 'react-router';
import type { Alert, DisciplineSummary, ViolationWithStudent } from '../../../shared/types';
import { AlertSeverityBadge } from '../../components/AlertSeverityBadge';
import { SeverityBadge } from '../../components/SeverityBadge';
import { Card, CardHeader } from '../../components/ui/Card';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';

function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 no-underline hover:underline">
      {children}
      <ArrowRight className="size-3.5" aria-hidden="true" />
    </Link>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-fg-muted">{children}</p>;
}

function StudentLink({ id, name, className }: { id: number; name: string; className?: string }) {
  return (
    <Link to={`/hoc-sinh/${id}`} className={cn('font-medium text-fg no-underline hover:text-brand-600 hover:underline', className)}>
      {name}
    </Link>
  );
}

/** Cảnh báo cần xử lý (topAlerts từ dashboard) */
export function AlertsCard({ alerts, total }: { alerts: ReadonlyArray<Alert>; total: number }) {
  const pending = alerts.filter((a) => !a.dismissed);
  return (
    <Card className="flex flex-col">
      <CardHeader title="Cảnh báo cần xử lý" icon={<Bell />} description={total > 0 ? `${total} cảnh báo chưa xử lý` : undefined} actions={<MoreLink to="/canh-bao">Xem tất cả</MoreLink>} />
      {pending.length === 0 ? (
        <Empty>Không có cảnh báo nào chưa xử lý.</Empty>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {pending.slice(0, 6).map((a) => (
            <li key={a.key} className="flex items-start gap-2.5 py-2">
              <AlertSeverityBadge severity={a.severity} iconOnly size="sm" className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-fg" title={a.title}>
                  {a.title}
                </p>
                <p className="truncate text-xs text-fg-muted">
                  <StudentLink id={a.studentId} name={a.studentName} className="font-normal text-fg-muted" />
                  {a.date ? ` · ${formatDate(a.date)}` : ''}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {total > pending.length && pending.length > 0 && <p className="mt-2 text-xs text-fg-subtle">… và {total - pending.length} cảnh báo khác.</p>}
    </Card>
  );
}

/** Vi phạm gần đây */
export function RecentViolationsCard({ violations }: { violations: ReadonlyArray<ViolationWithStudent> }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title="Vi phạm gần đây" icon={<ShieldAlert />} actions={<MoreLink to="/vi-pham">Ghi / xem</MoreLink>} />
      {violations.length === 0 ? (
        <Empty>Chưa ghi nhận vi phạm nào gần đây.</Empty>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {violations.slice(0, 6).map((v) => (
            <li key={v.id} className="flex items-start gap-2.5 py-2">
              <span className="w-12 shrink-0 pt-0.5 text-xs text-fg-muted tabular-nums">{formatDate(v.date, 'dd/MM')}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate">
                  <StudentLink id={v.studentId} name={v.studentName} />
                  <span className="text-fg-muted"> · {v.title || v.typeName || 'Vi phạm'}</span>
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
                  <SeverityBadge severity={v.severity} size="sm" />
                  {v.points > 0 && <span className="tabular-nums">−{v.points} điểm</span>}
                  {!v.parentNotifiedAt && <span className="text-warning-700 dark:text-warning-100">Chưa báo PH</span>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

type ThiDuaRow = DisciplineSummary['byStudent'][number];

function ThiDuaList({ rows, tone }: { rows: ThiDuaRow[]; tone: 'top' | 'bottom' }) {
  return (
    <ol className="divide-y divide-border text-sm">
      {rows.map((r) => (
        <li key={r.studentId} className="flex items-center gap-2.5 py-1.5">
          <span
            className={cn(
              'inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
              tone === 'top' ? 'bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-200' : 'bg-warning-50 text-warning-800 dark:bg-warning-800/30 dark:text-warning-100',
            )}
            aria-label={`Hạng ${r.rank}`}
          >
            {r.rank}
          </span>
          <StudentLink id={r.studentId} name={r.studentName} className="min-w-0 flex-1 truncate" />
          {r.violations > 0 && <span className="text-xs text-fg-muted tabular-nums">{r.violations} lỗi</span>}
          <span className="w-12 text-right font-semibold tabular-nums">{r.thiDuaPoints}</span>
        </li>
      ))}
    </ol>
  );
}

/** Thi đua tuần này: 5 dẫn đầu + 3 thấp nhất */
export function ThiDuaCard({ rows }: { rows: ReadonlyArray<ThiDuaRow> }) {
  const sorted = [...rows].sort((a, b) => a.rank - b.rank || b.thiDuaPoints - a.thiDuaPoints);
  const top = sorted.slice(0, 5);
  const bottom = sorted.length > 5 ? sorted.slice(-3).filter((r) => !top.includes(r)) : [];
  return (
    <Card className="flex flex-col">
      <CardHeader title="Thi đua tuần này" icon={<Trophy />} description="Điểm thi đua cá nhân (điểm gốc − điểm trừ + điểm cộng)." actions={<MoreLink to="/vi-pham">Bảng thi đua</MoreLink>} />
      {sorted.length === 0 ? (
        <Empty>Chưa có dữ liệu thi đua tuần này.</Empty>
      ) : (
        <div className="flex flex-col gap-3">
          <div>
            <p className="mb-1 text-xs font-semibold text-fg-muted uppercase tracking-wide">Dẫn đầu</p>
            <ThiDuaList rows={top} tone="top" />
          </div>
          {bottom.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold text-fg-muted uppercase tracking-wide">Cần cố gắng</p>
              <ThiDuaList rows={bottom} tone="bottom" />
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
