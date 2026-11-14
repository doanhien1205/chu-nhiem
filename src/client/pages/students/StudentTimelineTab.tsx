import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  Activity,
  Armchair,
  Award,
  CalendarX2,
  ClipboardCheck,
  FileCheck2,
  History,
  LogIn,
  MessageCircle,
  PhoneCall,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import type { AlertSeverity, TimelineItem, TimelineKind } from '../../../shared/types';
import { useStudentTimeline } from '../../api/hooks';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { DateInput } from '../../components/ui/DateInput';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonText } from '../../components/ui/Skeleton';
import { cn } from '../../lib/cn';
import { formatDate, formatWeekdayDate, parseDate, toISODate } from '../../lib/format';

export const TIMELINE_KIND_LABEL: Record<TimelineKind, string> = {
  message: 'Tin nhắn',
  contact: 'Liên lạc',
  violation: 'Vi phạm',
  commendation: 'Khen thưởng',
  attendance: 'Nghỉ học',
  payment: 'Nộp tiền',
  leave: 'Xin phép',
  checkin: 'Check-in',
  activity: 'Hoạt động',
  conduct: 'Rèn luyện',
  seat: 'Chỗ ngồi',
};

const KIND_ICON: Record<TimelineKind, ReactNode> = {
  message: <MessageCircle />,
  contact: <PhoneCall />,
  violation: <ShieldAlert />,
  commendation: <Award />,
  attendance: <CalendarX2 />,
  payment: <Wallet />,
  leave: <FileCheck2 />,
  checkin: <LogIn />,
  activity: <Activity />,
  conduct: <ClipboardCheck />,
  seat: <Armchair />,
};

/** Màu chấm theo loại khi không có mức độ */
const KIND_COLOR: Record<TimelineKind, string> = {
  message: 'bg-brand-50 text-brand-600 ring-brand-200 dark:bg-brand-950 dark:ring-brand-800',
  contact: 'bg-brand-50 text-brand-600 ring-brand-200 dark:bg-brand-950 dark:ring-brand-800',
  violation: 'bg-warning-50 text-warning-700 ring-warning-200 dark:bg-warning-800/30 dark:ring-warning-800',
  commendation: 'bg-success-50 text-success-700 ring-success-200 dark:bg-success-800/30 dark:ring-success-800',
  attendance: 'bg-surface-muted text-fg-muted ring-border',
  payment: 'bg-success-50 text-success-700 ring-success-200 dark:bg-success-800/30 dark:ring-success-800',
  leave: 'bg-info-50 text-info-700 ring-info-200 dark:bg-info-800/30 dark:ring-info-800',
  checkin: 'bg-surface-muted text-fg-muted ring-border',
  activity: 'bg-surface-muted text-fg-muted ring-border',
  conduct: 'bg-brand-50 text-brand-600 ring-brand-200 dark:bg-brand-950 dark:ring-brand-800',
  seat: 'bg-surface-muted text-fg-muted ring-border',
};

const SEVERITY_COLOR: Record<AlertSeverity, string> = {
  info: 'bg-info-50 text-info-700 ring-info-200 dark:bg-info-800/30 dark:ring-info-800',
  warning: 'bg-warning-50 text-warning-700 ring-warning-200 dark:bg-warning-800/30 dark:ring-warning-800',
  danger: 'bg-danger-50 text-danger-700 ring-danger-200 dark:bg-danger-800/30 dark:ring-danger-800',
};

const ALL_KINDS: readonly TimelineKind[] = ['message', 'contact', 'violation', 'commendation', 'attendance', 'leave', 'payment', 'checkin', 'conduct', 'seat', 'activity'];

export interface StudentTimelineTabProps {
  studentId: number;
}

/** Tab "Dòng thời gian": gộp mọi sự kiện của học sinh, nhóm theo ngày (mới nhất trước). */
export function StudentTimelineTab({ studentId }: StudentTimelineTabProps) {
  const [kinds, setKinds] = useState<TimelineKind[]>([]);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const q = useStudentTimeline(studentId, { kinds: kinds.length ? kinds : undefined, from: from ?? undefined, to: to ?? undefined });

  const toggle = (k: TimelineKind) => setKinds((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  const groups = useMemo(() => {
    const sorted = [...(q.data ?? [])].sort((a, b) => b.at.localeCompare(a.at));
    const out: Array<{ date: string; items: TimelineItem[] }> = [];
    for (const it of sorted) {
      const d = parseDate(it.at);
      const date = d ? toISODate(d) : it.at.slice(0, 10);
      const last = out[out.length - 1];
      if (last && last.date === date) last.items.push(it);
      else out.push({ date, items: [it] });
    }
    return out;
  }, [q.data]);

  return (
    <Card flush>
      <CardHeader
        divider
        icon={<History />}
        title="Dòng thời gian"
        description="Tin nhắn, liên lạc, vi phạm, khen thưởng, nghỉ học, đơn xin phép, nộp tiền, check-in… của học sinh."
      />
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3 md:px-5">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo loại">
          <button
            type="button"
            aria-pressed={kinds.length === 0}
            onClick={() => setKinds([])}
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-xs',
              kinds.length === 0 ? 'border-brand-600 bg-brand-600 text-white' : 'border-border text-fg-muted hover:bg-surface-muted',
            )}
          >
            Tất cả
          </button>
          {ALL_KINDS.map((k) => {
            const on = kinds.includes(k);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(k)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs [&>svg]:size-3',
                  on ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-200' : 'border-border text-fg-muted hover:bg-surface-muted',
                )}
              >
                {KIND_ICON[k]}
                {TIMELINE_KIND_LABEL[k]}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <DateInput size="sm" label="Từ ngày" value={from} onValueChange={setFrom} max={to ?? undefined} />
          <DateInput size="sm" label="Đến ngày" value={to} onValueChange={setTo} min={from ?? undefined} />
          {(from || to) && (
            <Button size="sm" variant="ghost" onClick={() => {
                setFrom(null);
                setTo(null);
              }}>
              Bỏ lọc ngày
            </Button>
          )}
        </div>
      </div>
      {q.isPending ? (
        <div className="p-4">
          <SkeletonText lines={8} />
        </div>
      ) : q.isError ? (
        <div className="p-4">
          <ErrorState error={q.error} compact onRetry={() => void q.refetch()} retrying={q.isFetching} />
        </div>
      ) : groups.length === 0 ? (
        <EmptyState size="sm" icon={<History />} title="Chưa có sự kiện" description="Không có sự kiện nào phù hợp với bộ lọc." />
      ) : (
        <div className="px-4 py-4 md:px-5">
          {groups.map((g) => (
            <section key={g.date} className="mb-5 last:mb-0">
              <h4 className="mb-2 text-xs font-semibold tracking-wide text-fg-muted uppercase">{formatWeekdayDate(g.date)}</h4>
              <ol className="relative ml-4 border-l border-border">
                {g.items.map((it) => {
                  const time = parseDate(it.at);
                  const hasTime = it.at.length > 10 && time !== null;
                  return (
                    <li key={it.id} className="relative mb-3 pl-6 last:mb-0">
                      <span
                        className={cn(
                          'absolute -left-[13px] top-0.5 inline-flex size-6 items-center justify-center rounded-full ring-1 [&>svg]:size-3.5',
                          it.severity ? SEVERITY_COLOR[it.severity] : KIND_COLOR[it.kind],
                        )}
                        aria-hidden="true"
                      >
                        {KIND_ICON[it.kind]}
                      </span>
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        {it.link ? (
                          <Link to={it.link} className="text-sm font-medium text-fg no-underline hover:text-brand-600 hover:underline">
                            {it.title}
                          </Link>
                        ) : (
                          <span className="text-sm font-medium">{it.title}</span>
                        )}
                        <span className="text-[11px] text-fg-subtle">
                          {TIMELINE_KIND_LABEL[it.kind]}
                          {hasTime && time ? ` · ${formatDate(time, 'HH:mm')}` : ''}
                        </span>
                      </div>
                      {it.detail && <p className="mt-0.5 text-sm whitespace-pre-wrap text-fg-muted">{it.detail}</p>}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </Card>
  );
}
