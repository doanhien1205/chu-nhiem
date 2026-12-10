/**
 * Panel thu gọn "Kiểm tra lại (hè)" – TT22 Điều 12/14: học sinh học tập cả năm Chưa đạt được kiểm tra lại
 * các môn ĐTBmcn < 5,0 hoặc CĐ; kết quả thay cho ĐTBmcn môn đó rồi xét lại mức.
 * Dùng GET/PUT /classes/:id/retests trực tiếp (useQuery/useMutation với keys.*).
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { CommentLevel, Retest, Subject } from '../../../shared/types';
import { COMMENT_LABEL_FULL } from '../../../shared/labels';
import * as ep from '../../api/endpoints';
import type { RetestEntryBody } from '../../api/endpoints';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { ScoreCell } from '../../components/ScoreCell';
import { Button, Card, ConfirmDialog, DateInput, ErrorState, Input, Select, SkeletonText, Table, Tbody, Td, Th, Thead, Tr, useToast } from '../../components/ui';
import { formatDate } from '../../lib/format';
import { parseCellText } from './gridModel';

export interface RetestPanelProps {
  classId: number;
  /** Môn đang hoạt động của lớp */
  subjects: Subject[];
}

interface FormState {
  studentId: number | '';
  subjectId: number | '';
  score: string;
  level: CommentLevel | '';
  date: string | null;
  note: string;
}

const EMPTY: FormState = { studentId: '', subjectId: '', score: '', level: '', date: null, note: '' };
const LEVEL_OPTIONS: Array<{ value: CommentLevel; label: string }> = [
  { value: 'D', label: COMMENT_LABEL_FULL.D },
  { value: 'CD', label: COMMENT_LABEL_FULL.CD },
];

export function RetestPanel({ classId, subjects }: RetestPanelProps) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [editing, setEditing] = useState<Retest | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [deleting, setDeleting] = useState<Retest | null>(null);
  const qc = useQueryClient();
  const toast = useToast();

  const retestsQ = useQuery({ queryKey: keys.retests(classId), queryFn: () => ep.getRetests(classId), enabled: open });
  const studentsQ = useQuery({ queryKey: keys.students(classId), queryFn: () => ep.getStudents(classId), enabled: open });

  const save = useMutation({
    mutationFn: (entries: RetestEntryBody[]) => ep.saveRetests(classId, entries),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.retests(classId) }),
        qc.invalidateQueries({ queryKey: keys.scoresScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.summaryScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.alertsScope(classId) }),
        qc.invalidateQueries({ queryKey: ['students'] }),
      ]),
  });

  const students = useMemo(() => [...(studentsQ.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id), [studentsQ.data]);
  const studentById = useMemo(() => new Map(students.map((s) => [s.id, s] as const)), [students]);
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s] as const)), [subjects]);
  const studentOptions = useMemo(
    () => students.map((s) => ({ value: s.id, label: s.code ? `${s.fullName} (${s.code})` : s.fullName })),
    [students],
  );
  const subjectOptions = useMemo(() => subjects.map((s) => ({ value: s.id, label: `${s.name}${s.kind === 'comment' ? ' (Đ/CĐ)' : ''}` })), [subjects]);
  const selectedSubject = form.subjectId === '' ? null : (subjectById.get(form.subjectId) ?? null);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  };

  const startEdit = (r: Retest) => {
    setEditing(r);
    setForm({
      studentId: r.studentId,
      subjectId: r.subjectId,
      score: typeof r.value === 'number' ? String(r.value).replace('.', ',') : '',
      level: r.level ?? '',
      date: r.date,
      note: r.note,
    });
    setErrors({});
  };

  const cancelEdit = () => {
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
  };

  const submit = async () => {
    const errs: Partial<Record<keyof FormState, string>> = {};
    if (form.studentId === '') errs.studentId = 'Chọn học sinh';
    if (form.subjectId === '') errs.subjectId = 'Chọn môn';
    let value: number | null = null;
    let level: CommentLevel | null = null;
    if (selectedSubject?.kind === 'score') {
      const res = parseCellText('score', form.score);
      if (!res.ok) errs.score = res.message;
      else if (typeof res.value !== 'number') errs.score = 'Nhập điểm kiểm tra lại';
      else value = res.value;
    } else if (selectedSubject) {
      if (form.level === '') errs.level = 'Chọn Đạt hoặc Chưa đạt';
      else level = form.level;
    }
    if (Object.keys(errs).length > 0 || form.studentId === '' || form.subjectId === '') {
      setErrors(errs);
      return;
    }
    try {
      await save.mutateAsync([{ studentId: form.studentId, subjectId: form.subjectId, value, level, date: form.date, note: form.note.trim() }]);
      toast.success(editing ? 'Đã cập nhật kết quả kiểm tra lại' : 'Đã ghi kết quả kiểm tra lại', {
        description: 'ĐTBmcn môn này được thay bằng điểm kiểm tra lại khi xét kết quả cả năm.',
      });
      cancelEdit();
    } catch (e) {
      toast.error('Không lưu được kết quả kiểm tra lại', { description: errorMessage(e) });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      // Giả định API: value và level cùng null → xoá bản ghi kiểm tra lại
      await save.mutateAsync([{ studentId: deleting.studentId, subjectId: deleting.subjectId, value: null, level: null }]);
      toast.success('Đã xoá kết quả kiểm tra lại');
      if (editing?.id === deleting.id) cancelEdit();
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    } finally {
      setDeleting(null);
    }
  };

  const list = useMemo(() => {
    const data = retestsQ.data ?? [];
    return [...data].sort((a, b) => {
      const sa = studentById.get(a.studentId)?.sortOrder ?? 0;
      const sb = studentById.get(b.studentId)?.sortOrder ?? 0;
      return sa - sb || a.studentId - b.studentId || a.subjectId - b.subjectId;
    });
  }, [retestsQ.data, studentById]);

  return (
    <Card flush className="print:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-surface-muted"
      >
        <span className="inline-flex text-fg-muted [&>svg]:size-4" aria-hidden="true">
          {open ? <ChevronDown /> : <ChevronRight />}
        </span>
        <span className="inline-flex text-brand-600 [&>svg]:size-5" aria-hidden="true">
          <RotateCcw />
        </span>
        <span className="font-semibold">Kiểm tra lại (hè)</span>
        <span className="hidden text-sm text-fg-muted sm:inline">
          – học sinh học tập cả năm Chưa đạt kiểm tra lại các môn ĐTBmcn dưới 5,0 hoặc CĐ (TT22 Điều 12, 14)
        </span>
        {retestsQ.data && retestsQ.data.length > 0 && (
          <span className="ml-auto rounded-full bg-surface-muted px-2 text-xs font-semibold tabular-nums">{retestsQ.data.length}</span>
        )}
      </button>

      {open && (
        <div className="grid grid-cols-1 gap-4 border-t border-border px-4 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="min-w-0">
            {retestsQ.isPending ? (
              <SkeletonText lines={4} />
            ) : retestsQ.isError ? (
              <ErrorState error={retestsQ.error} compact onRetry={() => void retestsQ.refetch()} retrying={retestsQ.isFetching} />
            ) : list.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-fg-muted">
                Chưa có kết quả kiểm tra lại nào. Dùng biểu mẫu bên cạnh để thêm.
              </p>
            ) : (
              <Table dense wrapperClassName="max-h-80">
                <Thead>
                  <tr>
                    <Th>Học sinh</Th>
                    <Th>Môn</Th>
                    <Th align="center">Kết quả</Th>
                    <Th>Ngày</Th>
                    <Th>Ghi chú</Th>
                    <Th align="right">
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </Thead>
                <Tbody>
                  {list.map((r) => {
                    const st = studentById.get(r.studentId);
                    const sj = subjectById.get(r.subjectId);
                    return (
                      <Tr key={r.id} selected={editing?.id === r.id}>
                        <Td nowrap className="font-medium">
                          {st?.fullName ?? `HS #${r.studentId}`}
                        </Td>
                        <Td nowrap>{sj?.name ?? `Môn #${r.subjectId}`}</Td>
                        <Td align="center">
                          <ScoreCell value={r.value ?? r.level} bold />
                        </Td>
                        <Td nowrap muted>
                          {formatDate(r.date) || '—'}
                        </Td>
                        <Td muted className="max-w-48 truncate" title={r.note}>
                          {r.note || ''}
                        </Td>
                        <Td align="right" nowrap>
                          <Button size="icon-sm" variant="ghost" onClick={() => startEdit(r)} aria-label="Sửa">
                            <Pencil />
                          </Button>
                          <Button size="icon-sm" variant="ghost" onClick={() => setDeleting(r)} aria-label="Xoá" className="text-danger-600">
                            <Trash2 />
                          </Button>
                        </Td>
                      </Tr>
                    );
                  })}
                </Tbody>
              </Table>
            )}
          </div>

          <form
            className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted/50 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
            noValidate
          >
            <p className="text-sm font-semibold">{editing ? 'Sửa kết quả kiểm tra lại' : 'Thêm kết quả kiểm tra lại'}</p>
            <Select<number>
              label="Học sinh"
              required
              size="sm"
              placeholder={studentsQ.isPending ? 'Đang tải…' : '— Chọn học sinh —'}
              options={studentOptions}
              value={form.studentId}
              onValueChange={(v) => set('studentId', v)}
              error={errors.studentId}
              disabled={!!editing}
            />
            <Select<number>
              label="Môn"
              required
              size="sm"
              placeholder="— Chọn môn —"
              options={subjectOptions}
              value={form.subjectId}
              onValueChange={(v) => {
                set('subjectId', v);
                set('score', '');
                set('level', '');
              }}
              error={errors.subjectId}
              disabled={!!editing}
            />
            {selectedSubject?.kind === 'comment' ? (
              <Select<CommentLevel>
                label="Kết quả"
                required
                size="sm"
                placeholder="— Đ / CĐ —"
                options={LEVEL_OPTIONS}
                value={form.level}
                onValueChange={(v) => set('level', v)}
                error={errors.level}
              />
            ) : (
              <Input
                label="Điểm kiểm tra lại"
                required
                size="sm"
                inputMode="decimal"
                placeholder="VD: 5,5"
                value={form.score}
                onChange={(e) => set('score', e.target.value)}
                error={errors.score}
                hint={selectedSubject ? undefined : 'Chọn môn trước'}
                disabled={!selectedSubject}
              />
            )}
            <DateInput label="Ngày kiểm tra" size="sm" value={form.date} onValueChange={(v) => set('date', v)} />
            <Input label="Ghi chú" size="sm" value={form.note} onChange={(e) => set('note', e.target.value)} maxLength={500} />
            <div className="flex items-center justify-end gap-2 pt-1">
              {editing && (
                <Button size="sm" variant="secondary" onClick={cancelEdit} disabled={save.isPending}>
                  Huỷ
                </Button>
              )}
              <Button type="submit" size="sm" leftIcon={editing ? <Pencil /> : <Plus />} loading={save.isPending}>
                {editing ? 'Cập nhật' : 'Thêm'}
              </Button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá kết quả kiểm tra lại?"
        description={
          deleting
            ? `${studentById.get(deleting.studentId)?.fullName ?? 'Học sinh'} – ${subjectById.get(deleting.subjectId)?.name ?? 'môn'}. Kết quả cả năm của môn sẽ trở lại ĐTBmcn ban đầu.`
            : undefined
        }
        confirmLabel="Xoá"
        loading={save.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </Card>
  );
}
