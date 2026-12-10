import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Award, BookOpenCheck, CalendarX2, ClipboardPen, ListPlus, Save, ShieldAlert, Trash2 } from 'lucide-react';
import type { JournalEntry, LessonRating } from '../../../shared/types';
import { weekRange } from '../../../shared/dates';
import { useCreateJournalEntry, useDeleteJournalEntry, useJournal, useUpdateJournalEntry, useWeekSummary } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import type { WeekSummary } from '../../api/types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader, StatCard } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { SkeletonText } from '../../components/ui/Skeleton';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDate, formatDateTime, formatDayMonth } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { LESSON_RATINGS, LESSON_RATING_TEXT_CLASS, WeekPicker, lessonRatingLabel, useWeekStartsOn, weekLabel } from './shared';

/** Sinh đoạn văn gợi ý cho nhật ký tuần từ số liệu tổng hợp. */
export function buildWeekSuggestion(s: WeekSummary): string {
  const lines: string[] = [];
  lines.push(`Tổng kết ${weekLabel(s.weekStart, s.weekEnd).toLowerCase()}:`);
  lines.push(`- Nề nếp: ${s.violations > 0 ? `${s.violations} lượt vi phạm` : 'không có vi phạm'}; chuyên cần: ${s.absences > 0 ? `${s.absences} buổi nghỉ` : 'đi học đầy đủ'}; khen thưởng: ${s.commendations} lượt.`);
  const rated = LESSON_RATINGS.reduce((n, r) => n + s.lessonRatings[r], 0);
  if (rated > 0) {
    lines.push(`- Sổ đầu bài: ${LESSON_RATINGS.filter((r) => s.lessonRatings[r] > 0).map((r) => `${s.lessonRatings[r]} tiết ${lessonRatingLabel(r)}`).join(', ')}.`);
  }
  if (s.topViolations.length > 0) {
    lines.push(`- Học sinh cần nhắc nhở: ${s.topViolations.map((v) => `${v.studentName} (${v.count} lượt, −${v.points} điểm)`).join('; ')}.`);
  }
  if (s.absentStudents.length > 0) {
    lines.push(
      `- Học sinh nghỉ học: ${s.absentStudents.map((a) => `${a.studentName} (${a.count} buổi${a.unexcused > 0 ? `, ${a.unexcused} không phép` : ''})`).join('; ')}.`,
    );
  }
  if (s.commendations > 0) lines.push('- Tuyên dương các bạn được khen thưởng trong tuần.');
  return lines.join('\n');
}

/** Tab "Nhật ký tuần": tổng hợp số liệu tuần + soạn nhật ký tuần. */
export function WeekTab() {
  const { classId, today } = useCurrentClass();
  const weekStartsOn = useWeekStartsOn();
  const [anchor, setAnchor] = useState(today);
  const { from, to } = weekRange(anchor, weekStartsOn);
  const summary = useWeekSummary(classId, from);
  const weeks = useJournal(classId, { kind: 'tuan' });

  const allWeeks = useMemo(
    () => [...(weeks.data ?? [])].sort((a, b) => (b.weekStart ?? b.date).localeCompare(a.weekStart ?? a.date)),
    [weeks.data],
  );
  const entry = allWeeks.find((e) => (e.weekStart ?? weekRange(e.date, weekStartsOn).from) === from) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <WeekPicker anchor={anchor} onChange={setAnchor} weekStartsOn={weekStartsOn} today={today} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <SummaryPanel summary={summary.data} loading={summary.isPending} error={summary.isError ? summary.error : null} onRetry={() => void summary.refetch()} />
        {weeks.isPending ? (
          <Card>
            <SkeletonText lines={10} />
          </Card>
        ) : (
          <WeekEditor key={`${from}:${entry?.id ?? 'new'}:${entry?.updatedAt ?? ''}`} classId={classId} from={from} to={to} entry={entry} summary={summary.data} />
        )}
      </div>

      <Card flush>
        <CardHeader divider icon={<ClipboardPen />} title="Các tuần đã ghi" description={allWeeks.length > 0 ? `${allWeeks.length} tuần` : 'Chưa có nhật ký tuần nào.'} />
        {weeks.isError ? (
          <div className="p-4">
            <ErrorState error={weeks.error} compact onRetry={() => void weeks.refetch()} />
          </div>
        ) : allWeeks.length === 0 ? (
          <EmptyState size="sm" icon={<ClipboardPen />} title="Chưa có nhật ký tuần" description="Chọn một tuần và bấm Lưu để bắt đầu ghi nhật ký." />
        ) : (
          <ul className="divide-y divide-border">
            {allWeeks.map((e) => {
              const ws = e.weekStart ?? weekRange(e.date, weekStartsOn).from;
              const active = ws === from;
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setAnchor(ws)}
                    className={cn('flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left hover:bg-surface-muted md:px-5', active && 'bg-brand-50 dark:bg-brand-950')}
                  >
                    <span className="text-sm font-medium tabular-nums">{weekLabel(ws, weekRange(ws, weekStartsOn).to)}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-fg-muted">{e.title || e.content.slice(0, 80) || '(chưa có nội dung)'}</span>
                    <span className="text-xs text-fg-subtle">Sửa {formatDateTime(e.updatedAt)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function SummaryPanel({ summary, loading, error, onRetry }: { summary: WeekSummary | undefined; loading: boolean; error: Error | null; onRetry: () => void }) {
  if (error) return <ErrorState error={error} title="Không tải được tổng hợp tuần" onRetry={onRetry} />;
  if (loading || !summary) {
    return (
      <Card>
        <SkeletonText lines={10} />
      </Card>
    );
  }
  const s = summary;
  const rated = LESSON_RATINGS.reduce((n, r) => n + s.lessonRatings[r], 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
        <StatCard label="Vi phạm" value={s.violations} icon={<ShieldAlert />} tone={s.violations > 0 ? 'danger' : 'success'} />
        <StatCard label="Buổi nghỉ" value={s.absences} icon={<CalendarX2 />} tone={s.absences > 0 ? 'warning' : 'success'} />
        <StatCard label="Khen thưởng" value={s.commendations} icon={<Award />} tone="success" />
      </div>
      <Card padding="sm">
        <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <BookOpenCheck className="size-4 text-fg-muted" aria-hidden="true" /> Giờ học (sổ đầu bài)
        </p>
        {rated === 0 ? (
          <p className="text-sm text-fg-muted">Chưa có tiết nào được xếp loại trong tuần.</p>
        ) : (
          <>
            <div className="flex h-3 overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
              {LESSON_RATINGS.map((r) =>
                s.lessonRatings[r] > 0 ? (
                  <span
                    key={r}
                    style={{ width: `${(s.lessonRatings[r] / rated) * 100}%` }}
                    className={cn(r === 'tot' ? 'bg-success-500' : r === 'kha' ? 'bg-brand-500' : r === 'trung_binh' ? 'bg-warning-500' : 'bg-danger-500')}
                  />
                ) : null,
              )}
            </div>
            <dl className="mt-2 grid grid-cols-4 gap-2 text-center text-xs">
              {LESSON_RATINGS.map((r: LessonRating) => (
                <div key={r}>
                  <dt className="text-fg-muted">{lessonRatingLabel(r)}</dt>
                  <dd className={cn('text-base font-semibold tabular-nums', LESSON_RATING_TEXT_CLASS[r])}>{s.lessonRatings[r]}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </Card>
      <Card padding="sm">
        <p className="mb-2 text-sm font-semibold">Vi phạm nhiều nhất</p>
        {s.topViolations.length === 0 ? (
          <p className="text-sm text-fg-muted">Không có vi phạm trong tuần.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {s.topViolations.map((v) => (
              <li key={v.studentId} className="flex items-center justify-between gap-2">
                <Link to={`/hoc-sinh/${v.studentId}`} className="truncate text-fg no-underline hover:text-brand-600">
                  {v.studentName}
                </Link>
                <span className="shrink-0 tabular-nums text-fg-muted">
                  {v.count} lượt · <span className="text-danger-600">−{v.points}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card padding="sm">
        <p className="mb-2 text-sm font-semibold">Học sinh nghỉ học</p>
        {s.absentStudents.length === 0 ? (
          <p className="text-sm text-fg-muted">Cả lớp đi học đầy đủ.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {s.absentStudents.map((a) => (
              <li key={a.studentId} className="flex items-center justify-between gap-2">
                <Link to={`/hoc-sinh/${a.studentId}`} className="truncate text-fg no-underline hover:text-brand-600">
                  {a.studentName}
                </Link>
                <span className="shrink-0 tabular-nums text-fg-muted">
                  {a.count} buổi
                  {a.unexcused > 0 && (
                    <Badge tone="danger" size="sm" className="ml-1.5">
                      {a.unexcused} KP
                    </Badge>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

interface EditorProps {
  classId: number;
  from: string;
  to: string;
  entry: JournalEntry | null;
  summary: WeekSummary | undefined;
}

function WeekEditor({ classId, from, to, entry, summary }: EditorProps) {
  const toast = useToast();
  const create = useCreateJournalEntry(classId);
  const update = useUpdateJournalEntry(classId);
  const remove = useDeleteJournalEntry(classId);
  const defaultTitle = `Nhật ký tuần ${formatDayMonth(from)} – ${formatDate(to)}`;
  const [title, setTitle] = useState(entry?.title ?? defaultTitle);
  const [content, setContent] = useState(entry?.content ?? '');
  const [planNext, setPlanNext] = useState(entry?.planNext ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = entry ? title !== entry.title || content !== entry.content || planNext !== entry.planNext : content.trim() !== '' || planNext.trim() !== '';
  const saving = create.isPending || update.isPending;

  const insertSuggestion = () => {
    if (!summary) return;
    const text = buildWeekSuggestion(summary);
    setContent((c) => (c.trim() ? `${c.trimEnd()}\n\n${text}` : text));
  };

  const save = async () => {
    const body = { kind: 'tuan' as const, date: from, weekStart: from, title: title.trim(), content, planNext };
    try {
      if (entry) await update.mutateAsync({ id: entry.id, body });
      else await create.mutateAsync(body);
      toast.success('Đã lưu nhật ký tuần');
    } catch (e) {
      toast.error('Không lưu được nhật ký', { description: errorMessage(e) });
    }
  };

  const doDelete = async () => {
    if (!entry) return;
    try {
      await remove.mutateAsync(entry.id);
      setConfirmDelete(false);
      toast.success('Đã xoá nhật ký tuần');
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  return (
    <Card>
      <CardHeader
        title={entry ? 'Nhật ký tuần' : 'Ghi nhật ký tuần mới'}
        description={entry ? `Cập nhật lần cuối ${formatDateTime(entry.updatedAt)}` : 'Tuần này chưa có nhật ký.'}
        actions={
          <Button size="sm" variant="secondary" leftIcon={<ListPlus />} onClick={insertSuggestion} disabled={!summary}>
            Chèn vào nhật ký
          </Button>
        }
      />
      <div className="mt-4 flex flex-col gap-3">
        <Input label="Tiêu đề" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        <Textarea
          label="Nội dung"
          rows={14}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={20000}
          placeholder="Tình hình nề nếp, học tập, chuyên cần trong tuần; nhận xét, tuyên dương, nhắc nhở…"
          hint='Bấm "Chèn vào nhật ký" để thêm đoạn gợi ý từ số liệu tuần.'
        />
        <Textarea label="Kế hoạch tuần tới" rows={5} value={planNext} onChange={(e) => setPlanNext(e.target.value)} maxLength={5000} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {entry ? (
            <Button variant="ghost" leftIcon={<Trash2 />} onClick={() => setConfirmDelete(true)} className="text-danger-600">
              Xoá
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            {dirty && <span className="text-xs text-warning-700">Có thay đổi chưa lưu</span>}
            <Button leftIcon={<Save />} onClick={() => void save()} loading={saving} disabled={!dirty && !!entry}>
              Lưu
            </Button>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        tone="danger"
        title="Xoá nhật ký tuần?"
        description="Nội dung nhật ký của tuần này sẽ bị xoá vĩnh viễn."
        confirmLabel="Xoá"
        loading={remove.isPending}
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </Card>
  );
}
