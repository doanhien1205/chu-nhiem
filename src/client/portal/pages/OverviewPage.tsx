import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Armchair, Bell, CalendarCheck, ChevronRight, FileText, GraduationCap, Megaphone, Pin, ShieldAlert, Wallet } from 'lucide-react';
import type { PortalOverview } from '../../../shared/types';
import { MAX_ABSENCES_PER_YEAR } from '../../../shared/constants';
import { formatDateVN } from '../../../shared/dates';
import { MEASURE_LABEL, PERIOD_LABEL, STUDENT_ROLE_LABEL, formatVND } from '../../../shared/labels';
import { LevelBadge } from '../../components/LevelBadge';
import { ScoreCell } from '../../components/ScoreCell';
import { Badge } from '../../components/ui/Badge';
import { Callout } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { cn } from '../../lib/cn';
import { usePortalOverview } from '../api';
import { LeaveStatusBadge, leaveRange } from '../components/LeaveRequestItem';
import { PORTAL_PATHS } from '../components/paths';
import { PortalSkeleton, QueryBoundary } from '../components/QueryBoundary';
import { SeatingMini, describeMySeat } from '../components/SeatingMini';
import { TeacherContact } from '../components/TeacherContact';

/** Tổng còn thiếu của các khoản thu (bỏ qua khoản được miễn). */
export function fundShortfall(fund: NonNullable<PortalOverview['fund']>): { count: number; total: number } {
  let count = 0;
  let total = 0;
  for (const it of fund.items) {
    if (it.status === 'chua' || it.status === 'thieu') {
      count += 1;
      total += Math.max(0, it.amountDue - it.paid);
    }
  }
  return { count, total };
}

/** 3 môn tính điểm có ĐTB thấp nhất (đã có điểm). */
export function lowestSubjects(scores: NonNullable<PortalOverview['scores']>, n = 3) {
  return scores.subjects
    .filter((s): s is { name: string; kind: 'score'; value: number } => s.kind === 'score' && typeof s.value === 'number')
    .sort((a, b) => a.value - b.value)
    .slice(0, n);
}

export function OverviewPage() {
  const q = usePortalOverview();
  return (
    <QueryBoundary query={q} skeleton={<PortalSkeleton cards={5} />}>
      {(data) => <OverviewContent data={data} />}
    </QueryBoundary>
  );
}

function OverviewContent({ data }: { data: PortalOverview }) {
  const { session, settings, student, classInfo } = data;
  const pinned = data.announcements.find((a) => a.pinned) ?? data.announcements[0];
  const latestLeave = data.leaveRequests[0];
  return (
    <div className="flex flex-col gap-3">
      {/* Lời chào */}
      <Card className="overflow-hidden border-brand-200 bg-gradient-to-br from-brand-600 to-brand-800 text-white dark:border-brand-800">
        <p className="text-sm text-brand-100">Xin chào phụ huynh</p>
        <p className="text-xl font-semibold leading-snug">{session.guardianName}</p>
        <div className="mt-3 rounded-lg bg-white/10 px-3 py-2.5">
          <p className="text-xs tracking-wide text-brand-100 uppercase">Con</p>
          <p className="text-lg font-semibold leading-snug">{student.fullName}</p>
          <p className="mt-0.5 text-sm text-brand-100">
            Lớp {classInfo.name} · Mã HS <span className="font-mono font-medium text-white">{student.code}</span>
            {student.role && ` · ${STUDENT_ROLE_LABEL[student.role]}`}
            {student.groupNo ? ` · Tổ ${student.groupNo}` : ''}
          </p>
        </div>
        <p className="mt-2 text-xs text-brand-100">
          Năm học {classInfo.schoolYear}
          {classInfo.schoolName && ` · ${classInfo.schoolName}`}
        </p>
      </Card>

      {settings.welcomeMessage.trim() && (
        <Callout tone="info" icon={<Megaphone />} title="Lời nhắn của GVCN">
          <span className="whitespace-pre-line">{settings.welcomeMessage}</span>
        </Callout>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {settings.showSeating && (
          <QuickCard to={PORTAL_PATHS.seating} icon={<Armchair />} title="Chỗ ngồi" tone="brand">
            {data.seating ? (
              <>
                <SeatingMini seating={data.seating} compact />
                <p className="mt-2 text-sm text-fg">{describeMySeat(data.seating) ?? 'Con chưa được xếp chỗ trong sơ đồ hiện tại'}</p>
                <p className="mt-0.5 text-xs font-medium text-brand-600">Xem sơ đồ 3D →</p>
              </>
            ) : (
              <p className="text-sm text-fg-muted">GVCN chưa chia sẻ sơ đồ</p>
            )}
          </QuickCard>
        )}

        {settings.showScores && (
          <QuickCard to={PORTAL_PATHS.scores} icon={<GraduationCap />} title="Học tập" tone="success">
            {data.scores ? (
              <>
                <p className="text-xs text-fg-muted">{PERIOD_LABEL[data.scores.period]}</p>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
                  <span className="flex items-center gap-1.5">
                    Học tập <LevelBadge level={data.scores.academic} emptyLabel="Chưa xếp" />
                  </span>
                  <span className="flex items-center gap-1.5">
                    Rèn luyện <LevelBadge level={data.scores.conduct} emptyLabel="Chưa xếp" />
                  </span>
                </div>
                {lowestSubjects(data.scores).length > 0 && (
                  <div className="mt-2.5">
                    <p className="text-xs text-fg-muted">Môn cần chú ý hơn</p>
                    <ul className="mt-1 flex flex-col gap-0.5">
                      {lowestSubjects(data.scores).map((s) => (
                        <li key={s.name} className="flex justify-between gap-2 text-sm">
                          <span className="truncate">{s.name}</span>
                          <ScoreCell value={s.value} bold />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-fg-muted">Chưa có dữ liệu điểm</p>
            )}
          </QuickCard>
        )}

        {settings.showAttendance && data.attendance && (
          <QuickCard to={PORTAL_PATHS.attendance} icon={<CalendarCheck />} title="Chuyên cần" tone={data.attendance.total >= MAX_ABSENCES_PER_YEAR - 10 ? 'danger' : 'info'}>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Mini label="Đã nghỉ" value={data.attendance.total} />
              <Mini label="Không phép" value={data.attendance.unexcused} danger={data.attendance.unexcused > 0} />
              <Mini label="Còn lại" value={Math.max(0, MAX_ABSENCES_PER_YEAR - data.attendance.total)} />
            </div>
            <p className="mt-2 text-xs text-fg-muted">Tối đa {MAX_ABSENCES_PER_YEAR} buổi nghỉ/năm học (TT22)</p>
          </QuickCard>
        )}

        {settings.showFund && data.fund && (
          <QuickCard to={PORTAL_PATHS.fund} icon={<Wallet />} title="Quỹ lớp" tone="warning">
            {(() => {
              const s = fundShortfall(data.fund);
              return s.count === 0 ? (
                <p className="text-sm font-medium text-success-700 dark:text-success-200">Đã hoàn thành các khoản thu</p>
              ) : (
                <>
                  <p className="text-sm text-fg-muted">{s.count} khoản còn thiếu</p>
                  <p className="text-xl font-semibold text-danger-600 tabular-nums">{formatVND(s.total)}</p>
                </>
              );
            })()}
            <p className="mt-1 text-xs text-fg-muted">Số dư quỹ lớp: {formatVND(data.fund.classBalance)}</p>
          </QuickCard>
        )}
      </div>

      {settings.showAnnouncements && (
        <QuickCard to={PORTAL_PATHS.announcements} icon={<Bell />} title="Thông báo mới" tone="brand" count={data.announcements.length}>
          {pinned ? (
            <>
              <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
                {pinned.pinned && <Pin className="size-3.5 text-brand-600" aria-hidden="true" />}
                {formatDateVN(pinned.publishAt.slice(0, 10))}
              </p>
              <p className="text-[15px] font-semibold text-fg">{pinned.title}</p>
              {pinned.body && <p className="mt-0.5 line-clamp-2 text-sm text-fg-muted">{pinned.body}</p>}
            </>
          ) : (
            <p className="text-sm text-fg-muted">Chưa có thông báo</p>
          )}
        </QuickCard>
      )}

      {(settings.allowLeaveRequests || latestLeave) && (
        <QuickCard to={PORTAL_PATHS.leave} icon={<FileText />} title="Đơn xin phép" tone="info">
          {latestLeave ? (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium tabular-nums">{leaveRange(latestLeave)}</p>
                <p className="truncate text-sm text-fg-muted">{latestLeave.reason}</p>
              </div>
              <LeaveStatusBadge status={latestLeave.status} />
            </div>
          ) : (
            <p className="text-sm text-fg-muted">Chưa có đơn nào. Bấm để gửi đơn xin nghỉ cho con.</p>
          )}
        </QuickCard>
      )}

      {settings.showViolations && data.violations && (
        <Card>
          <div className="mb-2 flex items-center gap-2">
            <ShieldAlert className="size-5 text-warning-600" aria-hidden="true" />
            <h2 className="text-[15px] font-semibold">Nề nếp</h2>
            <Badge tone={data.violations.count ? 'warning' : 'success'} size="sm">
              {data.violations.count ? `${data.violations.count} lần nhắc nhở` : 'Tốt'}
            </Badge>
          </div>
          {data.violations.recent.length ? (
            <ul className="divide-y divide-border">
              {data.violations.recent.map((v) => (
                <li key={v.id} className="flex justify-between gap-3 py-1.5 text-sm">
                  <span className="min-w-0 truncate">{v.title}</span>
                  <span className="shrink-0 text-fg-muted tabular-nums">
                    {formatDateVN(v.date)}
                    {v.measure && ` · ${MEASURE_LABEL[v.measure]}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-muted">Con chưa có vi phạm nào. Tuyệt vời!</p>
          )}
        </Card>
      )}

      <TeacherContact classInfo={classInfo} allowFeedback={settings.allowFeedback} />
    </div>
  );
}

const toneIcon = {
  brand: 'bg-brand-50 text-brand-600 dark:bg-brand-950',
  success: 'bg-success-50 text-success-600 dark:bg-success-800/30',
  info: 'bg-info-50 text-info-600 dark:bg-info-800/30',
  warning: 'bg-warning-50 text-warning-600 dark:bg-warning-800/30',
  danger: 'bg-danger-50 text-danger-600 dark:bg-danger-800/30',
} as const;

function QuickCard({
  to,
  icon,
  title,
  tone,
  count,
  children,
}: {
  to: string;
  icon: ReactNode;
  title: string;
  tone: keyof typeof toneIcon;
  count?: number;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="group block rounded-lg border border-border bg-surface p-4 text-fg no-underline shadow-card transition-colors hover:border-brand-300 hover:no-underline focus-visible:outline-2 focus-visible:outline-brand-600"
    >
      <div className="mb-2.5 flex items-center gap-2.5">
        <span className={cn('inline-flex size-9 shrink-0 items-center justify-center rounded-lg [&>svg]:size-5', toneIcon[tone])} aria-hidden="true">
          {icon}
        </span>
        <h2 className="flex-1 text-[15px] font-semibold">{title}</h2>
        {count !== undefined && count > 0 && (
          <Badge tone="brand" size="sm">
            {count}
          </Badge>
        )}
        <ChevronRight className="size-5 text-fg-subtle transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </div>
      {children}
    </Link>
  );
}

function Mini({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="rounded-md bg-surface-muted px-1 py-2">
      <p className={cn('text-xl font-semibold tabular-nums', danger && 'text-danger-600')}>{value}</p>
      <p className="text-[11px] text-fg-muted">{label}</p>
    </div>
  );
}
