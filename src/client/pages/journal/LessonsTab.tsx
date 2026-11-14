import { useEffect, useMemo, useState } from 'react';
import { CopyPlus, MoreHorizontal, NotebookText, RotateCcw, Save, UserX } from 'lucide-react';
import type { LessonLog, LessonRating, Student, Subject } from '../../../shared/types';
import { addDays, weekRange } from '../../../shared/dates';
import * as ep from '../../api/endpoints';
import { useLessonLogs, useLessonSummary, useSaveLessonLogs, useStudents, useSubjects } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import type { LessonSummary } from '../../api/types';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select, type SelectOption } from '../../components/ui/Select';
import { SkeletonTable } from '../../components/ui/Skeleton';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDayMonth } from '../../lib/format';
import { useLocalStorage } from '../../lib/useLocalStorage';
import { useCurrentClass } from '../../providers/ClassContext';
import { useUnsavedWarning } from '../scores/useUnsavedWarning';
import { StudentPicker } from '../violations/StudentPicker';
import {
  DAY_SHORT,
  LESSON_RATINGS,
  LESSON_RATING_ACTIVE_CLASS,
  LESSON_RATING_SHORT,
  LESSON_RATING_TEXT_CLASS,
  WeekPicker,
  dayOfWeek,
  lessonRatingLabel,
  schoolDaysOfWeek,
  useWeekStartsOn,
} from './shared';

interface CellDraft {
  subjectId: number | null;
  subjectName: string;
  teacherName: string;
  content: string;
  rating: LessonRating | null;
  absentStudentIds: number[];
  note: string;
}

const EMPTY: CellDraft = { subjectId: null, subjectName: '', teacherName: '', content: '', rating: null, absentStudentIds: [], note: '' };
const PERIOD_OPTIONS: ReadonlyArray<SelectOption<number>> = [5, 6, 7, 8, 9, 10].map((n) => ({ value: n, label: `${n} tiết/ngày` }));
const cellKey = (date: string, period: number) => `${date}#${period}`;

function fromLog(l: LessonLog): CellDraft {
  return {
    subjectId: l.subjectId,
    subjectName: l.subjectName,
    teacherName: l.teacherName,
    content: l.content,
    rating: l.rating,
    absentStudentIds: [...l.absentStudentIds],
    note: l.note,
  };
}

function isEmptyCell(c: CellDraft): boolean {
  return c.subjectId === null && c.subjectName.trim() === '' && c.content.trim() === '' && c.rating === null && c.absentStudentIds.length === 0 && c.note.trim() === '';
}

function sameCell(a: CellDraft, b: CellDraft): boolean {
  return (
    a.subjectId === b.subjectId &&
    a.subjectName === b.subjectName &&
    a.teacherName === b.teacherName &&
    a.content === b.content &&
    a.rating === b.rating &&
    a.note === b.note &&
    a.absentStudentIds.length === b.absentStudentIds.length &&
    a.absentStudentIds.every((id, i) => b.absentStudentIds[i] === id)
  );
}

/** Tab "Sổ đầu bài": lưới ngày × tiết của một tuần, thống kê xếp loại giờ học. */
export function LessonsTab() {
  const { classId, today } = useCurrentClass();
  const weekStartsOn = useWeekStartsOn();
  const [anchor, setAnchor] = useState(today);
  const [dirty, setDirty] = useState(false);
  const { from, to } = weekRange(anchor, weekStartsOn);

  const changeWeek = (d: string) => {
    if (dirty && !window.confirm('Tuần này còn thay đổi chưa lưu. Bỏ các thay đổi và chuyển tuần?')) return;
    setDirty(false);
    setAnchor(d);
  };

  return (
    <div className="flex flex-col gap-4">
      <WeekPicker anchor={anchor} onChange={changeWeek} weekStartsOn={weekStartsOn} today={today} />
      <LessonWeek key={from} classId={classId} from={from} to={to} onDirtyChange={setDirty} />
    </div>
  );
}

function LessonWeek({ classId, from, to, onDirtyChange }: { classId: number; from: string; to: string; onDirtyChange: (d: boolean) => void }) {
  const toast = useToast();
  const logs = useLessonLogs(classId, from, to);
  const summary = useLessonSummary(classId, from, to);
  const subjects = useSubjects(classId);
  const students = useStudents(classId, { status: 'active' });
  const save = useSaveLessonLogs(classId);
  const [periodsSetting, setPeriodsSetting] = useLocalStorage<number>('cn.lessonPeriodsPerDay', 5);
  const [draft, setDraft] = useState<Record<string, CellDraft>>({});
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);

  const days = useMemo(() => schoolDaysOfWeek(from), [from]);
  const base = useMemo(() => {
    const m = new Map<string, CellDraft>();
    for (const l of logs.data ?? []) m.set(cellKey(l.date, l.period), fromLog(l));
    return m;
  }, [logs.data]);
  const maxLogged = Math.max(0, ...(logs.data ?? []).map((l) => l.period));
  const periods = Math.min(12, Math.max(periodsSetting, maxLogged));

  const activeSubjects = useMemo(() => (subjects.data ?? []).filter((s) => s.isActive).sort((a, b) => a.sortOrder - b.sortOrder), [subjects.data]);
  const subjectById = useMemo(() => new Map((subjects.data ?? []).map((s) => [s.id, s] as const)), [subjects.data]);
  const subjectOptions: SelectOption<number>[] = activeSubjects.map((s) => ({ value: s.id, label: s.shortName || s.name }));

  const cell = (k: string): CellDraft => draft[k] ?? base.get(k) ?? EMPTY;
  const changedKeys = Object.keys(draft).filter((k) => !sameCell(draft[k]!, base.get(k) ?? EMPTY));
  const isDirty = changedKeys.length > 0;
  useUnsavedWarning(isDirty);
  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const patch = (k: string, p: Partial<CellDraft>) => setDraft((d) => ({ ...d, [k]: { ...(d[k] ?? base.get(k) ?? EMPTY), ...p } }));

  const setSubject = (k: string, id: number | '') => {
    if (id === '') {
      patch(k, { subjectId: null, subjectName: '', teacherName: '', rating: null });
      return;
    }
    const s: Subject | undefined = subjectById.get(id);
    patch(k, { subjectId: id, subjectName: s?.name ?? '', teacherName: s?.teacherName ?? '' });
  };

  const doSave = async () => {
    const entries: ep.LessonLogEntryBody[] = [];
    for (const k of changedKeys) {
      const [date, p] = k.split('#');
      const period = Number(p);
      if (!date || !Number.isInteger(period)) continue;
      const c = draft[k]!;
      const noSubject = c.subjectId === null && c.subjectName.trim() === '';
      if (noSubject || isEmptyCell(c)) {
        if (base.has(k)) entries.push({ date, period, remove: true });
        continue;
      }
      entries.push({ date, period, ...c, subjectName: c.subjectName.trim(), teacherName: c.teacherName.trim() });
    }
    if (entries.length === 0) {
      setDraft({});
      return;
    }
    try {
      for (let i = 0; i < entries.length; i += 100) await save.mutateAsync(entries.slice(i, i + 100));
      setDraft({});
      toast.success(`Đã lưu sổ đầu bài (${entries.length} tiết)`);
    } catch (e) {
      toast.error('Không lưu được sổ đầu bài', { description: errorMessage(e) });
    }
  };

  const copyPrevWeek = async () => {
    setCopying(true);
    try {
      const prev = await ep.getLessonLogs(classId, addDays(from, -7), addDays(to, -7));
      let n = 0;
      const next: Record<string, CellDraft> = { ...draft };
      for (const l of prev) {
        if (!l.subjectId && !l.subjectName) continue;
        const date = addDays(l.date, 7);
        if (!days.includes(date)) continue;
        const k = cellKey(date, l.period);
        const cur = next[k] ?? base.get(k) ?? EMPTY;
        if (cur.subjectId !== null || cur.subjectName.trim() !== '') continue;
        next[k] = { ...cur, subjectId: l.subjectId, subjectName: l.subjectName, teacherName: l.teacherName };
        n++;
      }
      setDraft(next);
      if (n === 0) toast.info('Không có tiết nào để sao chép', { description: 'Tuần trước chưa ghi sổ đầu bài hoặc các ô tuần này đã có môn.' });
      else {
        if (Math.max(0, ...prev.map((l) => l.period)) > periodsSetting) setPeriodsSetting(Math.min(10, Math.max(...prev.map((l) => l.period))));
        toast.success(`Đã điền ${n} tiết từ tuần trước`, { description: 'Kiểm tra lại rồi bấm "Lưu tuần".' });
      }
    } catch (e) {
      toast.error('Không tải được tuần trước', { description: errorMessage(e) });
    } finally {
      setCopying(false);
    }
  };

  const detail = detailKey ? { key: detailKey, value: cell(detailKey) } : null;

  return (
    <>
      <Card flush>
        <CardHeader
          divider
          icon={<NotebookText />}
          title="Sổ đầu bài"
          description="Chọn môn cho từng tiết (GV tự điền theo môn), xếp loại giờ học, bấm ⋯ để ghi nội dung bài và học sinh vắng."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Select size="sm" aria-label="Số tiết mỗi ngày" options={PERIOD_OPTIONS} value={periodsSetting} onValueChange={(v) => v !== '' && setPeriodsSetting(v)} />
              <Button size="sm" variant="secondary" leftIcon={<CopyPlus />} onClick={() => void copyPrevWeek()} loading={copying}>
                Sao chép TKB tuần trước
              </Button>
              {isDirty && (
                <Button size="sm" variant="ghost" leftIcon={<RotateCcw />} onClick={() => setDraft({})}>
                  Bỏ thay đổi
                </Button>
              )}
              <Button size="sm" leftIcon={<Save />} onClick={() => void doSave()} loading={save.isPending} disabled={!isDirty}>
                Lưu tuần{isDirty ? ` (${changedKeys.length})` : ''}
              </Button>
            </div>
          }
        />
        {logs.isError ? (
          <div className="p-4">
            <ErrorState error={logs.error} compact onRetry={() => void logs.refetch()} />
          </div>
        ) : logs.isPending ? (
          <div className="p-4">
            <SkeletonTable rows={5} cols={6} />
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            {activeSubjects.length === 0 && !subjects.isPending && (
              <Callout tone="warning" compact className="m-4">
                Lớp chưa có môn học. Thêm môn ở Cài đặt › Môn học để chọn môn cho từng tiết.
              </Callout>
            )}
            <table className="w-full min-w-[1000px] border-separate border-spacing-0 text-[13px]">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 w-14 border-b border-r border-border bg-surface-muted px-2 py-2 text-center font-semibold text-fg-muted">Tiết</th>
                  {days.map((d) => (
                    <th key={d} className="border-b border-r border-border bg-surface-muted px-2 py-2 text-center font-semibold text-fg-muted">
                      {DAY_SHORT[dayOfWeek(d)]} <span className="font-normal tabular-nums">{formatDayMonth(d)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: periods }, (_, i) => i + 1).map((p) => (
                  <tr key={p}>
                    <th scope="row" className="sticky left-0 z-10 border-b border-r border-border bg-surface px-2 text-center font-semibold tabular-nums text-fg-muted">
                      {p}
                    </th>
                    {days.map((d) => {
                      const k = cellKey(d, p);
                      const c = cell(k);
                      const changed = k in draft && !sameCell(c, base.get(k) ?? EMPTY);
                      const hasSubject = c.subjectId !== null || c.subjectName !== '';
                      return (
                        <td key={k} className={cn('border-b border-r border-border p-1.5 align-top', changed && 'bg-warning-50 dark:bg-warning-800/20')}>
                          <div className="flex items-center gap-1">
                            {c.subjectId === null && c.subjectName ? (
                              <span className="h-8 min-w-0 flex-1 truncate rounded-md border border-border px-2 leading-8" title={c.subjectName}>
                                {c.subjectName}
                              </span>
                            ) : (
                              <Select
                                size="sm"
                                aria-label={`Môn tiết ${p} ${DAY_SHORT[dayOfWeek(d)]}`}
                                options={subjectOptions}
                                value={c.subjectId}
                                placeholder="—"
                                onValueChange={(v) => setSubject(k, v)}
                                containerClassName="min-w-0 flex-1"
                                className="pr-6"
                              />
                            )}
                            <Button size="icon-sm" variant="ghost" aria-label="Chi tiết tiết học" onClick={() => setDetailKey(k)}>
                              <MoreHorizontal />
                            </Button>
                          </div>
                          {hasSubject && (
                            <>
                              <div className="mt-1 flex gap-0.5" role="group" aria-label="Xếp loại giờ học">
                                {LESSON_RATINGS.map((r) => (
                                  <button
                                    key={r}
                                    type="button"
                                    aria-pressed={c.rating === r}
                                    title={lessonRatingLabel(r)}
                                    onClick={() => patch(k, { rating: c.rating === r ? null : r })}
                                    className={cn(
                                      'h-6 flex-1 rounded border text-[11px] font-medium transition-colors',
                                      c.rating === r ? LESSON_RATING_ACTIVE_CLASS[r] : 'border-border text-fg-muted hover:bg-surface-muted',
                                    )}
                                  >
                                    {LESSON_RATING_SHORT[r]}
                                  </button>
                                ))}
                              </div>
                              {(c.teacherName || c.content || c.absentStudentIds.length > 0) && (
                                <button type="button" onClick={() => setDetailKey(k)} className="mt-1 block w-full text-left text-[11px] leading-snug text-fg-muted hover:text-fg">
                                  {c.teacherName && <span className="block truncate">GV: {c.teacherName}</span>}
                                  {c.content && <span className="block truncate italic">{c.content}</span>}
                                  {c.absentStudentIds.length > 0 && (
                                    <span className="inline-flex items-center gap-0.5 text-danger-600">
                                      <UserX className="size-3" aria-hidden="true" /> Vắng {c.absentStudentIds.length}
                                    </span>
                                  )}
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <LessonStats summary={summary.data} loading={summary.isPending} error={summary.isError ? summary.error : null} dirty={isDirty} />

      {detail && (
        <CellDetailModal
          key={detail.key}
          title={(() => {
            const [d, p] = detail.key.split('#');
            return `Tiết ${p} – ${DAY_SHORT[dayOfWeek(d ?? from)]} ${formatDayMonth(d ?? from)}`;
          })()}
          value={detail.value}
          subjectOptions={subjectOptions}
          subjectById={subjectById}
          students={students.data ?? []}
          studentsLoading={students.isPending}
          onClose={() => setDetailKey(null)}
          onApply={(v) => {
            setDraft((d) => ({ ...d, [detail.key]: v }));
            setDetailKey(null);
          }}
        />
      )}
    </>
  );
}

interface CellDetailModalProps {
  title: string;
  value: CellDraft;
  subjectOptions: SelectOption<number>[];
  subjectById: Map<number, Subject>;
  students: ReadonlyArray<Student>;
  studentsLoading: boolean;
  onClose: () => void;
  onApply: (v: CellDraft) => void;
}

function CellDetailModal({ title, value, subjectOptions, subjectById, students, studentsLoading, onClose, onApply }: CellDetailModalProps) {
  const [v, setV] = useState<CellDraft>(value);
  const set = <K extends keyof CellDraft>(k: K, x: CellDraft[K]) => setV((p) => ({ ...p, [k]: x }));
  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={title}
      description="Thay đổi được áp dụng vào bản nháp; bấm “Lưu tuần” để lưu lên máy chủ."
      footer={
        <>
          <Button variant="ghost" className="mr-auto text-danger-600" onClick={() => onApply(EMPTY)}>
            Xoá tiết
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Huỷ
          </Button>
          <Button onClick={() => onApply(v)}>Áp dụng</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Môn"
            options={subjectOptions}
            value={v.subjectId}
            placeholder={v.subjectId === null && v.subjectName ? v.subjectName : '— Chưa chọn —'}
            onValueChange={(id) => {
              if (id === '') setV((p) => ({ ...p, subjectId: null, subjectName: '', teacherName: '' }));
              else {
                const s = subjectById.get(id);
                setV((p) => ({ ...p, subjectId: id, subjectName: s?.name ?? '', teacherName: s?.teacherName ?? p.teacherName }));
              }
            }}
          />
          <Input label="Giáo viên" value={v.teacherName} onChange={(e) => set('teacherName', e.target.value)} maxLength={100} />
        </div>
        <Textarea label="Nội dung bài học" rows={3} value={v.content} onChange={(e) => set('content', e.target.value)} maxLength={2000} />
        <div>
          <p className="mb-1 text-sm font-medium">Xếp loại giờ học</p>
          <div className="flex gap-1.5">
            {LESSON_RATINGS.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={v.rating === r}
                onClick={() => set('rating', v.rating === r ? null : r)}
                className={cn('h-8 flex-1 rounded-md border text-sm font-medium', v.rating === r ? LESSON_RATING_ACTIVE_CLASS[r] : 'border-border text-fg-muted hover:bg-surface-muted')}
              >
                {lessonRatingLabel(r)}
              </button>
            ))}
          </div>
        </div>
        <StudentPicker label="Học sinh vắng" students={students} loading={studentsLoading} value={v.absentStudentIds} onChange={(ids) => set('absentStudentIds', ids)} />
        <Textarea label="Ghi chú" rows={2} value={v.note} onChange={(e) => set('note', e.target.value)} maxLength={2000} />
      </div>
    </Modal>
  );
}

function LessonStats({ summary, loading, error, dirty }: { summary: LessonSummary | undefined; loading: boolean; error: Error | null; dirty: boolean }) {
  if (error) return <ErrorState error={error} compact title="Không tải được thống kê sổ đầu bài" />;
  if (loading || !summary) return <SkeletonTable rows={3} cols={5} />;
  const total = LESSON_RATINGS.reduce((n, r) => n + summary.byRating[r], 0);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card flush>
        <CardHeader divider title="Thống kê tuần theo ngày" description={dirty ? 'Số liệu đã lưu (chưa gồm thay đổi đang soạn).' : `${total} tiết đã xếp loại`} />
        <div className="grid grid-cols-4 gap-2 px-4 pt-3 text-center text-xs md:px-5">
          {LESSON_RATINGS.map((r) => (
            <div key={r} className="rounded-md bg-surface-muted py-2">
              <p className="text-fg-muted">{lessonRatingLabel(r)}</p>
              <p className={cn('text-lg font-semibold tabular-nums', LESSON_RATING_TEXT_CLASS[r])}>{summary.byRating[r]}</p>
            </div>
          ))}
        </div>
        <Table bare dense wrapperClassName="mt-2">
          <Thead>
            <tr>
              <Th>Ngày</Th>
              {LESSON_RATINGS.map((r) => (
                <Th key={r} numeric>
                  {LESSON_RATING_SHORT[r]}
                </Th>
              ))}
              <Th numeric>Tổng tiết</Th>
            </tr>
          </Thead>
          <Tbody>
            {summary.byDay.length === 0 ? (
              <Tr>
                <Td colSpan={6} muted align="center">
                  Chưa có tiết nào.
                </Td>
              </Tr>
            ) : (
              summary.byDay.map((d) => (
                <Tr key={d.date}>
                  <Td nowrap>
                    {DAY_SHORT[dayOfWeek(d.date)]} {formatDayMonth(d.date)}
                  </Td>
                  {LESSON_RATINGS.map((r) => (
                    <Td key={r} numeric className={d[r] > 0 ? LESSON_RATING_TEXT_CLASS[r] : 'text-fg-subtle'}>
                      {d[r]}
                    </Td>
                  ))}
                  <Td numeric className="font-semibold">
                    {d.total}
                  </Td>
                </Tr>
              ))
            )}
          </Tbody>
        </Table>
      </Card>
      <Card flush>
        <CardHeader divider title="Theo môn" />
        <Table bare dense>
          <Thead>
            <tr>
              <Th>Môn</Th>
              {LESSON_RATINGS.map((r) => (
                <Th key={r} numeric>
                  {LESSON_RATING_SHORT[r]}
                </Th>
              ))}
              <Th numeric>Tổng</Th>
            </tr>
          </Thead>
          <Tbody>
            {summary.bySubject.length === 0 ? (
              <Tr>
                <Td colSpan={6} muted align="center">
                  Chưa có tiết nào.
                </Td>
              </Tr>
            ) : (
              summary.bySubject.map((s) => (
                <Tr key={s.subjectName}>
                  <Td>{s.subjectName}</Td>
                  {LESSON_RATINGS.map((r) => (
                    <Td key={r} numeric className={s[r] > 0 ? LESSON_RATING_TEXT_CLASS[r] : 'text-fg-subtle'}>
                      {s[r]}
                    </Td>
                  ))}
                  <Td numeric className="font-semibold">
                    {s.total}
                  </Td>
                </Tr>
              ))
            )}
          </Tbody>
        </Table>
      </Card>
    </div>
  );
}
