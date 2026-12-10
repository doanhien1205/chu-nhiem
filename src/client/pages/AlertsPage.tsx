import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Bell, BellOff, ChevronDown, ChevronsDownUp, ChevronsUpDown, CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { ALERT_SEVERITY_LABEL } from '../../shared/labels';
import type { Alert, AlertSeverity } from '../../shared/types';
import { useAlerts, useDismissAlert, useSettings, useUndismissAlert } from '../api/hooks';
import { errorMessage } from '../api/http';
import { ALERT_SEVERITY_ORDER, AlertSeverityBadge } from '../components/AlertSeverityBadge';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/Callout';
import { Card, StatCard } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Select } from '../components/ui/Select';
import { SkeletonCard, SkeletonTable } from '../components/ui/Skeleton';
import { Switch } from '../components/ui/Switch';
import { Tabs } from '../components/ui/Tabs';
import { useToast } from '../components/ui/Toast';
import { cn } from '../lib/cn';
import { compareVietnameseNames } from '../lib/format';
import { useCurrentClass } from '../providers/ClassContext';
import { AlertItem } from './alerts/AlertItem';
import { alertTypeLabel } from './alerts/alertTypes';
import { DismissModal } from './alerts/DismissModal';
import { ThresholdsCallout } from './alerts/ThresholdsCallout';

type GroupMode = 'student' | 'severity';
const SEVERITY_RANK: Record<AlertSeverity, number> = { danger: 3, warning: 2, info: 1 };
const SEVERITY_OPTIONS = ALERT_SEVERITY_ORDER.map((s) => ({ value: s, label: ALERT_SEVERITY_LABEL[s] }));
const GROUP_TABS = [
  { value: 'student' as const, label: 'Theo học sinh' },
  { value: 'severity' as const, label: 'Theo mức' },
];

interface Group {
  key: string;
  title: string;
  severity: AlertSeverity;
  studentId?: number;
  alerts: Alert[];
}

/** Trang Cảnh báo: nhóm theo học sinh/mức, lọc, đã xử lý/khôi phục, gửi Zalo. */
export function AlertsPage() {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const [showDismissed, setShowDismissed] = useState(false);
  const [group, setGroup] = useState<GroupMode>('student');
  const [severity, setSeverity] = useState<AlertSeverity | ''>('');
  const [type, setType] = useState('');
  const [studentId, setStudentId] = useState<number | ''>('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [dismissing, setDismissing] = useState<Alert | null>(null);

  const query = useAlerts(classId, showDismissed);
  const settings = useSettings();
  const dismiss = useDismissAlert(classId);
  const undismiss = useUndismissAlert(classId);
  const all = query.data ?? [];

  const counts = useMemo(() => {
    const c: Record<AlertSeverity, number> = { danger: 0, warning: 0, info: 0 };
    let dismissed = 0;
    for (const a of all) {
      if (a.dismissed) dismissed++;
      else c[a.severity]++;
    }
    return { ...c, dismissed, active: c.danger + c.warning + c.info };
  }, [all]);

  const typeOptions = useMemo(() => [...new Set(all.map((a) => a.type))].sort().map((t) => ({ value: t, label: alertTypeLabel(t) })), [all]);
  const studentOptions = useMemo(() => {
    const m = new Map<number, string>();
    for (const a of all) m.set(a.studentId, a.studentName);
    return [...m.entries()].sort((a, b) => compareVietnameseNames(a[1], b[1])).map(([value, label]) => ({ value, label }));
  }, [all]);

  const filtered = useMemo(
    () =>
      all.filter((a) => (severity === '' || a.severity === severity) && (type === '' || a.type === type) && (studentId === '' || a.studentId === studentId)),
    [all, severity, type, studentId],
  );

  const groups = useMemo<Group[]>(() => {
    const sortAlerts = (list: Alert[]) =>
      [...list].sort((a, b) => Number(a.dismissed) - Number(b.dismissed) || SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || (b.date < a.date ? -1 : b.date > a.date ? 1 : 0));
    if (group === 'severity') {
      return ALERT_SEVERITY_ORDER.map((s) => ({
        key: `sev:${s}`,
        title: ALERT_SEVERITY_LABEL[s],
        severity: s,
        alerts: sortAlerts(filtered.filter((a) => a.severity === s)),
      })).filter((g) => g.alerts.length > 0);
    }
    const m = new Map<number, Group>();
    for (const a of filtered) {
      let g = m.get(a.studentId);
      if (!g) {
        g = { key: `st:${a.studentId}`, title: a.studentName, severity: 'info', studentId: a.studentId, alerts: [] };
        m.set(a.studentId, g);
      }
      g.alerts.push(a);
      if (!a.dismissed && SEVERITY_RANK[a.severity] > SEVERITY_RANK[g.severity]) g.severity = a.severity;
    }
    return [...m.values()]
      .map((g) => ({ ...g, alerts: sortAlerts(g.alerts) }))
      .sort((a, b) => {
        const aActive = a.alerts.filter((x) => !x.dismissed).length;
        const bActive = b.alerts.filter((x) => !x.dismissed).length;
        return SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || bActive - aActive || compareVietnameseNames(a.title, b.title);
      });
  }, [filtered, group]);

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const onDismissConfirm = async (alert: Alert, note: string) => {
    try {
      await dismiss.mutateAsync({ key: alert.key, note: note || undefined });
      toast.success('Đã đánh dấu xử lý', { description: `${alert.studentName} – ${alert.title}` });
      setDismissing(null);
    } catch (e) {
      toast.error('Không cập nhật được', { description: errorMessage(e) });
    }
  };

  const onUndismiss = async (alert: Alert) => {
    try {
      await undismiss.mutateAsync(alert.key);
      toast.success('Đã khôi phục cảnh báo');
    } catch (e) {
      toast.error('Không khôi phục được', { description: errorMessage(e) });
    }
  };

  const busy = dismiss.isPending || undismiss.isPending;
  const hasFilter = severity !== '' || type !== '' || studentId !== '';

  return (
    <>
      <PageHeader
        title="Cảnh báo"
        description="Học sinh có điểm thấp, nguy cơ Chưa đạt, nghỉ nhiều hoặc vi phạm lặp lại. Đánh dấu đã xử lý sau khi đã trao đổi với học sinh/phụ huynh."
        actions={<Switch checked={showDismissed} onCheckedChange={setShowDismissed} label="Hiện đã xử lý" labelLeft size="sm" />}
      />

      {query.isPending ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Đang mở" value={counts.active} icon={<Bell />} tone="brand" hint={showDismissed ? `${counts.dismissed} đã xử lý` : undefined} onClick={() => setSeverity('')} />
          <StatCard label={ALERT_SEVERITY_LABEL.danger} value={counts.danger} icon={<CircleAlert />} tone={counts.danger > 0 ? 'danger' : 'neutral'} onClick={() => setSeverity('danger')} />
          <StatCard label={ALERT_SEVERITY_LABEL.warning} value={counts.warning} icon={<TriangleAlert />} tone={counts.warning > 0 ? 'warning' : 'neutral'} onClick={() => setSeverity('warning')} />
          <StatCard label={ALERT_SEVERITY_LABEL.info} value={counts.info} icon={<Info />} tone={counts.info > 0 ? 'info' : 'neutral'} onClick={() => setSeverity('info')} />
        </div>
      )}

      <Card padding="sm" className="mt-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">Nhóm</span>
            <Tabs items={GROUP_TABS} value={group} onChange={setGroup} variant="segmented" size="sm" aria-label="Cách nhóm cảnh báo" />
          </div>
          <Select label="Mức" size="sm" options={SEVERITY_OPTIONS} value={severity} onValueChange={setSeverity} placeholder="Tất cả" containerClassName="w-40" />
          <Select label="Loại" size="sm" options={typeOptions} value={type} onValueChange={setType} placeholder="Tất cả" containerClassName="w-56" />
          <Select<number> label="Học sinh" size="sm" options={studentOptions} value={studentId} onValueChange={setStudentId} placeholder="Tất cả" containerClassName="w-56" />
          {hasFilter && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSeverity('');
                setType('');
                setStudentId('');
              }}
            >
              Xoá bộ lọc
            </Button>
          )}
          <div className="ml-auto flex items-center gap-1">
            <Button size="sm" variant="ghost" leftIcon={<ChevronsUpDown />} onClick={() => setCollapsed(new Set())} disabled={collapsed.size === 0}>
              Mở tất cả
            </Button>
            <Button size="sm" variant="ghost" leftIcon={<ChevronsDownUp />} onClick={() => setCollapsed(new Set(groups.map((g) => g.key)))} disabled={groups.length === 0}>
              Thu gọn tất cả
            </Button>
          </div>
        </div>
      </Card>

      <div className="mt-4 flex flex-col gap-4">
        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
        ) : query.isPending ? (
          <SkeletonTable rows={5} cols={3} />
        ) : groups.length === 0 ? (
          <Card flush>
            <EmptyState
              icon={<BellOff />}
              title={all.length === 0 ? 'Không có cảnh báo nào' : 'Không có cảnh báo khớp bộ lọc'}
              description={
                all.length === 0
                  ? 'Cảnh báo được tính tự động từ điểm số, chuyên cần, vi phạm và thi đua theo ngưỡng trong Cài đặt.'
                  : 'Thử bỏ bớt điều kiện lọc hoặc bật "Hiện đã xử lý".'
              }
              action={hasFilter ? <Button size="sm" variant="secondary" onClick={() => { setSeverity(''); setType(''); setStudentId(''); }}>Xoá bộ lọc</Button> : undefined}
            />
          </Card>
        ) : (
          groups.map((g) => {
            const open = !collapsed.has(g.key);
            const active = g.alerts.filter((a) => !a.dismissed).length;
            return (
              <Card key={g.key} flush className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggle(g.key)}
                  aria-expanded={open}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-muted"
                >
                  <ChevronDown className={cn('size-4 shrink-0 text-fg-subtle transition-transform', !open && '-rotate-90')} aria-hidden="true" />
                  {g.studentId !== undefined ? (
                    <span className="min-w-0 flex-1 truncate font-semibold">{g.title}</span>
                  ) : (
                    <span className="min-w-0 flex-1">
                      <AlertSeverityBadge severity={g.severity} />
                    </span>
                  )}
                  {g.studentId !== undefined && active > 0 && <AlertSeverityBadge severity={g.severity} size="sm" iconOnly />}
                  <span className="shrink-0 text-xs text-fg-muted tabular-nums">
                    {active} đang mở{g.alerts.length !== active && ` · ${g.alerts.length - active} đã xử lý`}
                  </span>
                  {g.studentId !== undefined && (
                    <Link
                      to={`/hoc-sinh/${g.studentId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 text-xs font-medium"
                    >
                      Hồ sơ
                    </Link>
                  )}
                </button>
                {open && (
                  <ul className="divide-y divide-border border-t border-border">
                    {g.alerts.map((a) => (
                      <AlertItem key={a.key} alert={a} showStudent={g.studentId === undefined} onDismiss={setDismissing} onUndismiss={(al) => void onUndismiss(al)} busy={busy} />
                    ))}
                  </ul>
                )}
              </Card>
            );
          })
        )}

        <ThresholdsCallout thresholds={settings.data?.alertThresholds} />
      </div>

      <DismissModal key={dismissing?.key ?? 'none'} alert={dismissing} loading={dismiss.isPending} onConfirm={onDismissConfirm} onClose={() => setDismissing(null)} />
    </>
  );
}
