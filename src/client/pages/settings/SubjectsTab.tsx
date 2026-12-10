import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, BookOpen, Pencil, Plus, Sparkles, Trash2, TriangleAlert } from 'lucide-react';
import type { Subject, SubjectKind } from '../../../shared/types';
import { OPTIONAL_SUBJECTS_THCS, TX_COUNT_COMMENT_SUBJECT, defaultSubjectsForGrade, txCountForScoreSubject, type DefaultSubject } from '../../../shared/constants';
import { SUBJECT_KIND_LABEL } from '../../../shared/labels';
import { subjectInputSchema } from '../../../shared/schemas';
import * as ep from '../../api/endpoints';
import { useCurrentClass, useSubjects } from '../../api/hooks';
import { api, errorMessage, isApiClientError } from '../../api/http';
import { keys } from '../../api/keys';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { DataTable, type Column } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { Tooltip } from '../../components/ui/Tooltip';
import { cn } from '../../lib/cn';
import { issuesToErrors } from './shared';

/** Số ĐĐGtx gợi ý theo TT22 Điều 6 */
function suggestTx(kind: SubjectKind, periodsPerYear: number | null): number {
  return kind === 'comment' ? TX_COUNT_COMMENT_SUBJECT : txCountForScoreSubject(periodsPerYear ?? 35);
}

const KIND_OPTIONS = (Object.keys(SUBJECT_KIND_LABEL) as SubjectKind[]).map((k) => ({ value: k, label: SUBJECT_KIND_LABEL[k] }));

type Editor = { open: false } | { open: true; subject: Subject | null };
interface ForceDelete {
  subject: Subject;
  scores: number | null;
}

function scoresFromDetails(details: unknown): number | null {
  if (details && typeof details === 'object' && 'scores' in details) {
    const n = (details as { scores?: unknown }).scores;
    if (typeof n === 'number') return n;
  }
  return null;
}

export function SubjectsTab() {
  const { classId, classInfo } = useCurrentClass();
  const qc = useQueryClient();
  const toast = useToast();
  const subjects = useSubjects(classId);
  const list = useMemo(() => [...(subjects.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id), [subjects.data]);
  const existingCodes = useMemo(() => new Set(list.map((s) => s.code)), [list]);

  const [editor, setEditor] = useState<Editor>({ open: false });
  const [deleting, setDeleting] = useState<Subject | null>(null);
  const [forceDelete, setForceDelete] = useState<ForceDelete | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [moving, setMoving] = useState(false);

  const invalidate = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.subjects(classId) }),
      qc.invalidateQueries({ queryKey: keys.scoresScope(classId) }),
      qc.invalidateQueries({ queryKey: keys.summaryScope(classId) }),
      qc.invalidateQueries({ queryKey: keys.alertsScope(classId) }),
    ]);

  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.SubjectBody> }) => ep.updateSubject(id, body),
    onSuccess: () => invalidate(),
    onError: (e) => toast.error('Không cập nhật được môn', { description: errorMessage(e) }),
  });
  const create = useMutation({ mutationFn: (body: ep.SubjectBody) => ep.createSubject(classId, body), onSuccess: () => invalidate() });
  const remove = useMutation({
    mutationFn: ({ id, force }: { id: number; force: boolean }) =>
      force ? api<unknown>(`/subjects/${id}`, { method: 'DELETE', query: { force: 1 } }) : ep.deleteSubject(id),
    onSuccess: () => invalidate(),
  });
  const applyDefaults = useMutation({
    mutationFn: () => ep.applyDefaultSubjects(classId),
    onSuccess: (data) => {
      if (Array.isArray(data)) qc.setQueryData(keys.subjects(classId), data);
      toast.success('Đã áp dụng bộ môn mặc định', { description: `Khối ${classInfo.grade} – các môn còn thiếu đã được thêm.` });
      setApplyOpen(false);
      return invalidate();
    },
    onError: (e) => toast.error('Không áp dụng được', { description: errorMessage(e) }),
  });

  const move = async (index: number, dir: -1 | 1) => {
    const a = list[index];
    const b = list[index + dir];
    if (!a || !b || moving) return;
    const next = [...list];
    next[index] = b;
    next[index + dir] = a;
    const changes = next.map((s, i) => ({ id: s.id, order: i + 1, old: s.sortOrder })).filter((c) => c.old !== c.order);
    setMoving(true);
    try {
      await Promise.all(changes.map((c) => ep.updateSubject(c.id, { sortOrder: c.order })));
    } catch (e) {
      toast.error('Không đổi được thứ tự', { description: errorMessage(e) });
    } finally {
      await invalidate();
      setMoving(false);
    }
  };

  const handleSave = async (body: ep.SubjectBody, id: number | null) => {
    try {
      if (id === null) {
        const created = await create.mutateAsync(body);
        toast.success(`Đã thêm môn ${created.name}`);
      } else {
        await update.mutateAsync({ id, body });
        toast.success(`Đã lưu môn ${body.name}`);
      }
      setEditor({ open: false });
    } catch (e) {
      toast.error('Không lưu được môn', { description: errorMessage(e) });
    }
  };

  const handleDelete = async (subject: Subject, force: boolean) => {
    try {
      await remove.mutateAsync({ id: subject.id, force });
      toast.success(`Đã xoá môn ${subject.name}${force ? ' cùng điểm số' : ''}`);
      setDeleting(null);
      setForceDelete(null);
    } catch (e) {
      if (!force && isApiClientError(e) && e.status === 409 && e.code === 'has_scores') {
        setDeleting(null);
        setForceDelete({ subject, scores: scoresFromDetails(e.details) });
        return;
      }
      toast.error('Không xoá được môn', { description: errorMessage(e) });
    }
  };

  const columns: Column<Subject>[] = [
    {
      key: 'order',
      header: '#',
      width: 72,
      nowrap: true,
      cell: (s, i) => (
        <span className="inline-flex items-center gap-0.5">
          <span className="w-5 text-right text-xs text-fg-muted tabular-nums">{i + 1}</span>
          <Button size="icon-sm" variant="ghost" aria-label="Chuyển lên" disabled={i === 0 || moving} onClick={() => void move(i, -1)} className="size-6">
            <ArrowUp />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Chuyển xuống" disabled={i === list.length - 1 || moving} onClick={() => void move(i, 1)} className="size-6">
            <ArrowDown />
          </Button>
        </span>
      ),
    },
    { key: 'code', header: 'Mã', nowrap: true, cell: (s) => <code className="font-mono text-xs">{s.code}</code> },
    {
      key: 'name',
      header: 'Tên môn',
      cell: (s) => (
        <div className={cn(!s.isActive && 'text-fg-muted')}>
          <p className="font-medium">{s.name}</p>
          <p className="text-xs text-fg-muted">
            {s.shortName && <span>Tên ngắn: {s.shortName}</span>}
            {s.groupCode && <span className="ml-2">Nhóm: {s.groupCode}</span>}
          </p>
        </div>
      ),
    },
    {
      key: 'kind',
      header: 'Hình thức',
      hideBelow: 'md',
      cell: (s) => (
        <Badge tone={s.kind === 'score' ? 'brand' : 'info'} size="sm" variant="outline" title={SUBJECT_KIND_LABEL[s.kind]}>
          {SUBJECT_KIND_LABEL[s.kind]}
        </Badge>
      ),
    },
    { key: 'periodsPerYear', header: 'Tiết/năm', numeric: true, cell: (s) => s.periodsPerYear },
    {
      key: 'txCount',
      header: 'ĐĐGtx/HK',
      numeric: true,
      cell: (s) => {
        const suggested = suggestTx(s.kind, s.periodsPerYear);
        return (
          <span className="inline-flex items-center justify-end gap-1">
            {s.txCount}
            {suggested !== s.txCount && (
              <Tooltip content={`TT22 gợi ý ${suggested} ĐĐGtx/học kì`}>
                <span tabIndex={0} className="inline-flex text-warning-600" aria-label={`Khác gợi ý TT22 (${suggested})`}>
                  <TriangleAlert className="size-3.5" />
                </span>
              </Tooltip>
            )}
          </span>
        );
      },
    },
    { key: 'teacherName', header: 'GV bộ môn', hideBelow: 'lg', cell: (s) => s.teacherName || <span className="text-fg-subtle">—</span> },
    {
      key: 'isActive',
      header: 'Đang dùng',
      align: 'center',
      cell: (s) => (
        <Switch
          size="sm"
          checked={s.isActive}
          onCheckedChange={(v) => update.mutate({ id: s.id, body: { isActive: v } })}
          disabled={update.isPending && update.variables?.id === s.id}
          aria-label={`${s.isActive ? 'Tắt' : 'Bật'} môn ${s.name}`}
        />
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      nowrap: true,
      cell: (s) => (
        <span className="inline-flex items-center gap-1">
          <Button size="icon-sm" variant="ghost" aria-label="Sửa" title="Sửa" onClick={() => setEditor({ open: true, subject: s })}>
            <Pencil />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Xoá" title="Xoá" onClick={() => setDeleting(s)}>
            <Trash2 />
          </Button>
        </span>
      ),
    },
  ];

  if (subjects.isError) {
    return <ErrorState error={subjects.error} title="Không tải được danh sách môn" onRetry={() => void subjects.refetch()} retrying={subjects.isFetching} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <Callout tone="info" title="Thông tư 22/2021/TT-BGDĐT – Điều 6 khoản 2 (số lần đánh giá thường xuyên mỗi học kì)">
        <p>a) Môn học đánh giá bằng nhận xét: mỗi học kì chọn <strong>02 (hai)</strong> lần.</p>
        <p>
          b) Môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số: môn có <strong>35 tiết/năm học: 02 ĐĐGtx</strong>; trên 35 đến 70 tiết/năm học:{' '}
          <strong>03 ĐĐGtx</strong>; trên 70 tiết/năm học: <strong>04 ĐĐGtx</strong>. Mỗi học kì có 01 ĐĐGgk và 01 ĐĐGck.
        </p>
        <p className="mt-1 text-xs">Ứng dụng tự gợi ý số ĐĐGtx theo số tiết; GVCN có thể sửa cho phù hợp kế hoạch của trường (biểu tượng cảnh báo cho biết khác gợi ý).</p>
      </Callout>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg-muted">
          {list.length} môn ({list.filter((s) => s.isActive).length} đang dùng) – khối {classInfo.grade}, năm học {classInfo.schoolYear}.
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" leftIcon={<Sparkles />} onClick={() => setApplyOpen(true)}>
            Áp dụng bộ môn mặc định
          </Button>
          <Button size="sm" leftIcon={<Plus />} onClick={() => setEditor({ open: true, subject: null })}>
            Thêm môn
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={list}
        rowKey={(s) => s.id}
        loading={subjects.isPending}
        dense
        emptyIcon={<BookOpen />}
        emptyTitle="Lớp chưa có môn học"
        emptyDescription="Áp dụng bộ môn mặc định THCS theo Chương trình GDPT 2018, hoặc thêm từng môn."
        emptyAction={
          <Button size="sm" onClick={() => setApplyOpen(true)} leftIcon={<Sparkles />}>
            Áp dụng bộ môn mặc định
          </Button>
        }
        rowClassName={(s) => (s.isActive ? undefined : 'opacity-70')}
        caption="Danh sách môn học"
      />

      <SubjectFormModal
        open={editor.open}
        subject={editor.open ? editor.subject : null}
        grade={classInfo.grade}
        existingCodes={existingCodes}
        saving={create.isPending || update.isPending}
        onClose={() => setEditor({ open: false })}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title={`Xoá môn ${deleting?.name ?? ''}?`}
        description="Nếu môn đã có điểm, hệ thống sẽ hỏi lại trước khi xoá kèm điểm. Có thể tắt “Đang dùng” thay vì xoá."
        confirmLabel="Xoá môn"
        loading={remove.isPending}
        onConfirm={() => (deleting ? handleDelete(deleting, false) : undefined)}
        onCancel={() => setDeleting(null)}
      />

      <ConfirmDialog
        open={forceDelete !== null}
        tone="danger"
        title={`Môn ${forceDelete?.subject.name ?? ''} đã có điểm`}
        description={`Môn này đang có ${forceDelete?.scores ?? 'một số'} ô điểm. Xoá môn sẽ xoá toàn bộ điểm (và kiểm tra lại) của môn này – không thể hoàn tác.`}
        confirmLabel="Xoá kèm điểm"
        loading={remove.isPending}
        onConfirm={() => (forceDelete ? handleDelete(forceDelete.subject, true) : undefined)}
        onCancel={() => setForceDelete(null)}
      />

      <ConfirmDialog
        open={applyOpen}
        title={`Áp dụng bộ môn mặc định cho khối ${classInfo.grade}?`}
        description="Các môn theo Chương trình GDPT 2018 (Ngữ văn, Toán, Ngoại ngữ 1, GDCD, Lịch sử và Địa lí, KHTN, Công nghệ, Tin học, GDTC, Nghệ thuật, HĐTN-HN, Giáo dục địa phương) sẽ được thêm nếu còn thiếu; môn đã có giữ nguyên."
        confirmLabel="Áp dụng"
        loading={applyDefaults.isPending}
        onConfirm={() => applyDefaults.mutate()}
        onCancel={() => setApplyOpen(false)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------
// Form thêm/sửa môn
// ---------------------------------------------------------------------

interface SubjectFormModalProps {
  open: boolean;
  subject: Subject | null;
  grade: number;
  existingCodes: ReadonlySet<string>;
  saving: boolean;
  onClose: () => void;
  onSave: (body: ep.SubjectBody, id: number | null) => Promise<void>;
}

interface SubjectFormValues {
  code: string;
  name: string;
  shortName: string;
  kind: SubjectKind;
  periodsPerYear: number | null;
  txCount: number | null;
  groupCode: string;
  teacherName: string;
  isActive: boolean;
}
type SubjectFormErrors = Partial<Record<keyof SubjectFormValues, string>>;

const CUSTOM = '__custom__';

function valuesFromSubject(s: Subject | null): SubjectFormValues {
  return {
    code: s?.code ?? '',
    name: s?.name ?? '',
    shortName: s?.shortName ?? '',
    kind: s?.kind ?? 'score',
    periodsPerYear: s?.periodsPerYear ?? 35,
    txCount: s?.txCount ?? suggestTx(s?.kind ?? 'score', s?.periodsPerYear ?? 35),
    groupCode: s?.groupCode ?? '',
    teacherName: s?.teacherName ?? '',
    isActive: s?.isActive ?? true,
  };
}

function SubjectFormModal(props: SubjectFormModalProps) {
  return props.open ? <SubjectFormInner key={props.subject?.id ?? 'new'} {...props} /> : null;
}

function SubjectFormInner({ subject, grade, existingCodes, saving, onClose, onSave }: SubjectFormModalProps) {
  const isNew = subject === null;
  const presets = useMemo<DefaultSubject[]>(
    () => [...defaultSubjectsForGrade(grade), ...OPTIONAL_SUBJECTS_THCS].filter((d) => !existingCodes.has(d.code)),
    [grade, existingCodes],
  );
  const [preset, setPreset] = useState<string>(() => (isNew && presets.length > 0 ? (presets[0]?.code ?? CUSTOM) : CUSTOM));
  const [values, setValues] = useState<SubjectFormValues>(() => {
    if (!isNew) return valuesFromSubject(subject);
    const first = presets[0];
    return first ? applyPreset(valuesFromSubject(null), first) : valuesFromSubject(null);
  });
  const [txTouched, setTxTouched] = useState(!isNew && subject.txCount !== suggestTx(subject.kind, subject.periodsPerYear));
  const [errors, setErrors] = useState<SubjectFormErrors>({});

  const suggested = suggestTx(values.kind, values.periodsPerYear);

  function applyPreset(base: SubjectFormValues, d: DefaultSubject): SubjectFormValues {
    return {
      ...base,
      code: d.code,
      name: d.name,
      shortName: d.shortName,
      kind: d.kind,
      periodsPerYear: d.periodsPerYear,
      txCount: suggestTx(d.kind, d.periodsPerYear),
      groupCode: d.groupCode ?? '',
    };
  }

  const set = (patch: Partial<SubjectFormValues>) => {
    setValues((v) => {
      const next = { ...v, ...patch };
      if (!txTouched && (patch.kind !== undefined || patch.periodsPerYear !== undefined)) next.txCount = suggestTx(next.kind, next.periodsPerYear);
      return next;
    });
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch) as Array<keyof SubjectFormValues>) delete next[k];
      return next;
    });
  };

  const choosePreset = (code: string) => {
    setPreset(code);
    const d = presets.find((p) => p.code === code);
    if (d) {
      setTxTouched(false);
      setValues((v) => applyPreset(v, d));
      setErrors({});
    }
  };

  const submit = () => {
    const parsed = subjectInputSchema.safeParse({
      code: values.code,
      name: values.name,
      shortName: values.shortName,
      kind: values.kind,
      periodsPerYear: values.periodsPerYear ?? undefined,
      txCount: values.txCount ?? undefined,
      groupCode: values.groupCode.trim() ? values.groupCode : null,
      teacherName: values.teacherName,
      isActive: values.isActive,
    });
    if (!parsed.success) {
      setErrors(issuesToErrors<keyof SubjectFormValues>(parsed.error.issues));
      return;
    }
    if (values.periodsPerYear === null) {
      setErrors({ periodsPerYear: 'Nhập số tiết/năm' });
      return;
    }
    if (existingCodes.has(parsed.data.code) && parsed.data.code !== subject?.code) {
      setErrors({ code: `Mã ${parsed.data.code} đã có trong lớp` });
      return;
    }
    void onSave(parsed.data, subject?.id ?? null);
  };

  const presetOptions = [...presets.map((p) => ({ value: p.code, label: `${p.name} (${p.periodsPerYear} tiết)` })), { value: CUSTOM, label: 'Tự nhập môn khác…' }];

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      size="lg"
      title={isNew ? 'Thêm môn học' : `Sửa môn ${subject.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={submit} loading={saving}>
            {isNew ? 'Thêm môn' : 'Lưu'}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {isNew && (
          <Select
            label="Chọn từ danh sách mặc định"
            options={presetOptions}
            value={preset}
            onValueChange={(v) => v !== '' && choosePreset(v)}
            hint={presets.length === 0 ? 'Lớp đã có đủ các môn mặc định; nhập môn khác bên dưới.' : 'Gồm môn bắt buộc của khối và môn tự chọn (Ngoại ngữ 2, Tiếng dân tộc thiểu số).'}
          />
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]">
          <Input label="Mã môn" required value={values.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} error={errors.code} className="font-mono uppercase" maxLength={20} placeholder="TOAN" />
          <Input label="Tên môn" required value={values.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} maxLength={100} />
          <Input label="Tên ngắn" value={values.shortName} onChange={(e) => set({ shortName: e.target.value })} error={errors.shortName} maxLength={20} placeholder="Toán" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select label="Hình thức đánh giá" required options={KIND_OPTIONS} value={values.kind} onValueChange={(v) => v !== '' && set({ kind: v })} error={errors.kind} />
          <NumberInput
            label="Số tiết/năm"
            required
            value={values.periodsPerYear}
            onValueChange={(v) => set({ periodsPerYear: v })}
            min={0}
            max={500}
            decimals={0}
            unit="tiết"
            error={errors.periodsPerYear}
          />
          <NumberInput
            label="Số ĐĐGtx/học kì"
            required
            value={values.txCount}
            onValueChange={(v) => {
              setTxTouched(true);
              set({ txCount: v });
            }}
            min={1}
            max={6}
            decimals={0}
            error={errors.txCount}
            hint={
              values.txCount === suggested ? (
                `Theo TT22: ${suggested}`
              ) : (
                <span className="inline-flex flex-wrap items-center gap-1">
                  TT22 gợi ý {suggested}.
                  <button
                    type="button"
                    className="font-medium text-brand-600 hover:underline"
                    onClick={() => {
                      setTxTouched(false);
                      set({ txCount: suggested });
                    }}
                  >
                    Dùng gợi ý
                  </button>
                </span>
              )
            }
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Giáo viên bộ môn" value={values.teacherName} onChange={(e) => set({ teacherName: e.target.value })} error={errors.teacherName} maxLength={100} />
          <Input
            label="Nhóm môn (tuỳ chọn)"
            value={values.groupCode}
            onChange={(e) => set({ groupCode: e.target.value.toUpperCase() })}
            error={errors.groupCode}
            maxLength={20}
            className="font-mono uppercase"
            hint="VD: NT khi tách Âm nhạc + Mĩ thuật thành 2 dòng, xét chung là Nghệ thuật."
          />
        </div>
        <Switch checked={values.isActive} onCheckedChange={(v) => set({ isActive: v })} label="Đang dùng" description="Môn tắt sẽ không xuất hiện trong bảng điểm và không xét kết quả học tập." />
      </form>
    </Modal>
  );
}
