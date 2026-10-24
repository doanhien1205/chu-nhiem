import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CalendarCheck, ChevronLeft, ChevronRight, MessageCircle, Save, UserCheck } from 'lucide-react';
import { addDays } from '../../../shared/dates';
import { ATTENDANCE_KIND_LABEL } from '../../../shared/labels';
import type { AttendanceKind, AttendanceSession, Student } from '../../../shared/types';
import { useAttendance, useSaveAttendance, useStudents } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { EmptyState } from '../../components/ui/EmptyState';
import { controlClass, controlSize } from '../../components/ui/Field';
import { SkeletonTable } from '../../components/ui/Skeleton';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDate, formatWeekdayDate } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { cellKey, clampDate, dayOfWeek, EMPTY_CELL, parseCellKey, SESSION_LABEL, SESSIONS, zaloLink, type Cell } from './common';

/** Tab "Điểm danh": chọn ngày, bảng Sáng/Chiều 3 trạng thái, lưu các dòng đã đổi. */
export function DayTab() {
  const { classId, classInfo, today } = useCurrentClass();
  const toast = useToast();
  const min = classInfo.hk1Start;
  const max = classInfo.hk2End;
  const [date, setDate] = useState(() => clampDate(today, min, max));
  const [edits, setEdits] = useState<Record<string, Cell>>({});
  const [pendingDate, setPendingDate] = useState<string | null>(null);

  const students = useStudents(classId, { status: 'active' });
  const attendance = useAttendance(classId, date, date);
  const save = useSaveAttendance(classId);

  const list: Student[] = students.data ?? [];
  const serverMap = useMemo(() => {
    const m = new Map<string, Cell>();
    for (const r of attendance.data ?? []) if (r.date === date) m.set(cellKey(r.studentId, r.session), { kind: r.kind, reason: r.reason });
    return m;
  }, [attendance.data, date]);

  const effective = (studentId: number, session: AttendanceSession): Cell => {
    const key = cellKey(studentId, session);
    return edits[key] ?? serverMap.get(key) ?? EMPTY_CELL;
  };

  const changes = useMemo(
    () =>
      Object.entries(edits).filter(([key, cell]) => {
        const s = serverMap.get(key) ?? EMPTY_CELL;
        return s.kind !== cell.kind || (cell.kind !== null && s.reason !== cell.reason);
      }),
    [edits, serverMap],
  );
  const dirty = changes.length > 0;

  const requestDate = (next: string | null) => {
    if (!next) return;
    const c = clampDate(next, min, max);
    if (c === date) return;
    if (dirty) setPendingDate(c);
    else {
      setDate(c);
      setEdits({});
    }
  };

  const setCell = (studentId: number, session: AttendanceSession, patch: Partial<Cell>) =>
    setEdits((prev) => {
      const key = cellKey(studentId, session);
      const cur = prev[key] ?? serverMap.get(key) ?? EMPTY_CELL;
      return { ...prev, [key]: { ...cur, ...patch } };
    });

  const allPresent = () => {
    const next = { ...edits };
    let n = 0;
    for (const s of list) {
      for (const session of SESSIONS) {
        if (effective(s.id, session).kind !== null) {
          next[cellKey(s.id, session)] = { kind: null, reason: '' };
          n++;
        }
      }
    }
    if (n === 0) toast.info('Tất cả học sinh đã có mặt');
    else setEdits(next);
  };

  const submit = async () => {
    const entries = changes.flatMap(([key, cell]) => {
      const parsed = parseCellKey(key);
      if (!parsed) return [];
      return [{ studentId: parsed.studentId, session: parsed.session, kind: cell.kind, reason: cell.kind ? cell.reason.trim() : undefined }];
    });
    try {
      await save.mutateAsync({ date, entries });
      toast.success(`Đã lưu điểm danh ${formatDate(date)}`, { description: `${entries.length} thay đổi` });
      setEdits({});
    } catch (e) {
      toast.error('Không lưu được điểm danh', { description: errorMessage(e) });
    }
  };

  // thống kê theo buổi (trạng thái đang hiển thị)
  const stats = SESSIONS.map((session) => {
    let excused = 0;
    let unexcused = 0;
    for (const s of list) {
      const k = effective(s.id, session).kind;
      if (k === 'co_phep') excused++;
      else if (k === 'khong_phep') unexcused++;
    }
    return { session, excused, unexcused, present: list.length - excused - unexcused };
  });

  // học sinh nghỉ không phép (theo dữ liệu đã lưu) → gửi Zalo
  const unexcusedSaved = useMemo(() => {
    const ids = new Set<number>();
    for (const r of attendance.data ?? []) if (r.date === date && r.kind === 'khong_phep') ids.add(r.studentId);
    return list.filter((s) => ids.has(s.id));
  }, [attendance.data, date, list]);

  const dow = dayOfWeek(date);
  const isWeekend = dow === 0 || dow === 6;
  const busy = save.isPending;

  return (
    <div className="flex flex-col gap-4">
      <Card padding="sm">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="icon-sm" variant="secondary" aria-label="Ngày trước" onClick={() => requestDate(addDays(date, -1))} disabled={date <= min || busy}>
            <ChevronLeft />
          </Button>
          <DateInput size="sm" aria-label="Ngày điểm danh" value={date} min={min} max={max} onValueChange={requestDate} disabled={busy} />
          <Button size="icon-sm" variant="secondary" aria-label="Ngày tiếp" onClick={() => requestDate(addDays(date, 1))} disabled={date >= max || busy}>
            <ChevronRight />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => requestDate(today)} disabled={date === clampDate(today, min, max) || busy}>
            Hôm nay
          </Button>
          <p className="min-w-0 px-1 text-sm font-semibold">{formatWeekdayDate(date)}</p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" leftIcon={<UserCheck />} onClick={allPresent} disabled={busy || list.length === 0}>
              Tất cả có mặt
            </Button>
            <Button size="sm" leftIcon={<Save />} onClick={() => void submit()} loading={busy} disabled={!dirty}>
              Lưu{dirty ? ` (${changes.length})` : ''}
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-fg-muted">
          Năm học {formatDate(min)} – {formatDate(max)}. {isWeekend && <span className="text-warning-700">Ngày đã chọn là cuối tuần.</span>}
        </p>
      </Card>

      {students.isError ? (
        <ErrorState error={students.error} onRetry={() => void students.refetch()} retrying={students.isFetching} />
      ) : attendance.isError ? (
        <ErrorState error={attendance.error} onRetry={() => void attendance.refetch()} retrying={attendance.isFetching} />
      ) : students.isPending || (attendance.isPending && !attendance.data) ? (
        <SkeletonTable rows={8} cols={3} />
      ) : list.length === 0 ? (
        <Card flush>
          <EmptyState
            icon={<CalendarCheck />}
            title="Lớp chưa có học sinh đang học"
            description="Thêm học sinh ở mục Học sinh trước khi điểm danh."
            action={
              <Link to="/hoc-sinh" className="text-sm font-medium">
                Đến trang Học sinh
              </Link>
            }
          />
        </Card>
      ) : (
        <Card flush>
          <Table bare dense wrapperClassName="max-h-[70vh]" className={cn(attendance.isFetching && 'opacity-80')} aria-busy={attendance.isFetching || undefined}>
            <Thead>
              <tr>
                <Th className="w-10 text-center">#</Th>
                <Th>Họ tên</Th>
                {stats.map((s) => (
                  <Th key={s.session} className="min-w-[260px]">
                    <span className="flex items-center gap-2">
                      {SESSION_LABEL[s.session]}
                      <span className="font-normal normal-case tracking-normal text-fg-subtle">
                        {s.present} có mặt
                        {s.excused > 0 && <> · <span className="text-warning-700">{s.excused} phép</span></>}
                        {s.unexcused > 0 && <> · <span className="text-danger-600">{s.unexcused} không phép</span></>}
                      </span>
                    </span>
                  </Th>
                ))}
              </tr>
            </Thead>
            <Tbody>
              {list.map((s, i) => {
                const rowChanged = SESSIONS.some((session) => changes.some(([k]) => k === cellKey(s.id, session)));
                return (
                  <Tr key={s.id} className={cn(rowChanged && 'bg-brand-50/50 dark:bg-brand-950/30')}>
                    <Td className="text-center text-fg-subtle tabular-nums">{i + 1}</Td>
                    <Td>
                      <Link to={`/hoc-sinh/${s.id}`} className="font-medium text-fg no-underline hover:text-brand-600 hover:underline">
                        {s.fullName}
                      </Link>
                    </Td>
                    {SESSIONS.map((session) => (
                      <Td key={session}>
                        <SessionCell
                          cell={effective(s.id, session)}
                          label={`${s.fullName} – ${SESSION_LABEL[session]}`}
                          onChange={(patch) => setCell(s.id, session, patch)}
                          disabled={busy}
                        />
                      </Td>
                    ))}
                  </Tr>
                );
              })}
            </Tbody>
          </Table>
        </Card>
      )}

      {unexcusedSaved.length > 0 && (
        <Callout tone="warning" title={`${unexcusedSaved.length} học sinh nghỉ không phép ${date === today ? 'hôm nay' : `ngày ${formatDate(date)}`}`}>
          <p className="mb-2">Gửi tin nhắn Zalo (mẫu "Thông báo nghỉ học") để phụ huynh phản hồi lý do.</p>
          <ul className="flex flex-wrap gap-2">
            {unexcusedSaved.map((s) => (
              <li key={s.id}>
                <Link
                  to={zaloLink(s.id, 'nghi_hoc', { date })}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 text-sm font-medium text-brand-700 no-underline hover:bg-brand-50"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  {s.fullName}
                </Link>
              </li>
            ))}
          </ul>
          {dirty && <p className="mt-2 text-xs">Danh sách này theo dữ liệu đã lưu – hãy Lưu điểm danh để cập nhật.</p>}
        </Callout>
      )}

      <ConfirmDialog
        open={pendingDate !== null}
        title="Bỏ thay đổi chưa lưu?"
        description={`Bạn có ${changes.length} thay đổi điểm danh ngày ${formatDate(date)} chưa lưu. Chuyển ngày sẽ bỏ các thay đổi này.`}
        confirmLabel="Bỏ và chuyển ngày"
        tone="danger"
        onConfirm={() => {
          if (pendingDate) {
            setDate(pendingDate);
            setEdits({});
          }
          setPendingDate(null);
        }}
        onCancel={() => setPendingDate(null)}
      />
    </div>
  );
}

const KIND_BUTTONS: ReadonlyArray<{ kind: AttendanceKind | null; label: string; active: string }> = [
  { kind: null, label: 'Có mặt', active: 'bg-success-600 text-white' },
  { kind: 'co_phep', label: ATTENDANCE_KIND_LABEL.co_phep, active: 'bg-warning-500 text-white' },
  { kind: 'khong_phep', label: ATTENDANCE_KIND_LABEL.khong_phep, active: 'bg-danger-600 text-white' },
];

/** Ô một buổi: nhóm 3 nút trạng thái + ô lý do khi nghỉ. */
function SessionCell({ cell, label, onChange, disabled }: { cell: Cell; label: string; onChange: (patch: Partial<Cell>) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="radiogroup" aria-label={label} className="inline-flex overflow-hidden rounded-md border border-border">
        {KIND_BUTTONS.map((b) => {
          const active = cell.kind === b.kind;
          return (
            <button
              key={String(b.kind)}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => !active && onChange({ kind: b.kind, reason: b.kind === null ? '' : cell.reason })}
              className={cn(
                'h-7 px-2 text-xs font-medium transition-colors first:rounded-l-md last:rounded-r-md disabled:cursor-not-allowed',
                'border-r border-border last:border-r-0',
                active ? b.active : 'bg-surface text-fg-muted hover:bg-surface-muted',
              )}
            >
              {b.label}
            </button>
          );
        })}
      </div>
      {cell.kind !== null && (
        <input
          type="text"
          aria-label={`Lý do – ${label}`}
          placeholder="Lý do…"
          value={cell.reason}
          maxLength={300}
          disabled={disabled}
          onChange={(e) => onChange({ reason: e.target.value })}
          className={cn(controlClass, controlSize.sm, 'w-36 min-w-0 flex-1 sm:max-w-56')}
        />
      )}
    </div>
  );
}
