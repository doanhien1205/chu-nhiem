import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Award, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { DEFAULT_COMMENDATION_POINTS } from '../../../shared/constants';
import { COMMENDATION_KIND_LABEL } from '../../../shared/labels';
import { commendationInputSchema } from '../../../shared/schemas';
import type { Commendation, CommendationKind, Student } from '../../../shared/types';
import { useCommendations, useStudents } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select, type SelectOption } from '../../components/ui/Select';
import { DataTable, type Column } from '../../components/ui/Table';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { formatDate } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { useCreateCommendation, useDeleteCommendation, useUpdateCommendation } from './api';
import { zaloLink, zodFieldErrors, type FormErrors } from './common';
import { StudentPicker } from './StudentPicker';

const KIND_OPTIONS: ReadonlyArray<SelectOption<CommendationKind>> = (Object.keys(COMMENDATION_KIND_LABEL) as CommendationKind[]).map((k) => ({
  value: k,
  label: `${COMMENDATION_KIND_LABEL[k]} (+${DEFAULT_COMMENDATION_POINTS[k]}đ)`,
}));

interface CommendationRow extends Commendation {
  studentName: string;
}

/** Tab "Khen thưởng": danh sách + thêm/sửa/xoá. */
export function CommendationsTab() {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const students = useStudents(classId, { status: 'all' });
  const query = useCommendations(classId);
  const del = useDeleteCommendation(classId);
  const [modal, setModal] = useState<{ mode: 'create' } | { mode: 'edit'; item: Commendation } | null>(null);
  const [deleting, setDeleting] = useState<CommendationRow | null>(null);

  const nameById = useMemo(() => new Map((students.data ?? []).map((s) => [s.id, s.fullName])), [students.data]);
  const rows = useMemo<CommendationRow[]>(
    () =>
      [...(query.data ?? [])]
        .sort((a, b) => (a.date === b.date ? b.id - a.id : b.date < a.date ? -1 : 1))
        .map((c) => ({ ...c, studentName: nameById.get(c.studentId) ?? `HS #${c.studentId}` })),
    [query.data, nameById],
  );
  const totalPoints = rows.reduce((s, r) => s + r.points, 0);

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await del.mutateAsync(deleting.id);
      toast.success('Đã xoá khen thưởng');
      setDeleting(null);
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  const columns: Column<CommendationRow>[] = [
    { key: 'date', header: 'Ngày', nowrap: true, cell: (r) => formatDate(r.date) },
    {
      key: 'student',
      header: 'Học sinh',
      cell: (r) => (
        <Link to={`/hoc-sinh/${r.studentId}`} className="font-medium text-fg no-underline hover:text-brand-600 hover:underline">
          {r.studentName}
        </Link>
      ),
    },
    { key: 'kind', header: 'Hình thức', hideBelow: 'md', cell: (r) => COMMENDATION_KIND_LABEL[r.kind] },
    {
      key: 'title',
      header: 'Nội dung',
      cell: (r) => (
        <div className="min-w-0">
          <p className="font-medium">{r.title}</p>
          {r.note && <p className="line-clamp-2 text-xs text-fg-muted">{r.note}</p>}
        </div>
      ),
    },
    { key: 'points', header: 'Điểm cộng', numeric: true, cell: (r) => <span className="text-success-600">+{r.points}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      nowrap: true,
      cell: (r) => (
        <div className="flex items-center justify-end gap-0.5">
          <Link
            to={zaloLink({ studentId: r.studentId, template: 'khen_thuong', extra: { commendationId: String(r.id) } })}
            className="inline-flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-brand-600"
            aria-label="Gửi Zalo khen thưởng"
            title="Gửi Zalo cho phụ huynh"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
          </Link>
          <Button size="icon-sm" variant="ghost" aria-label="Sửa" title="Sửa" onClick={() => setModal({ mode: 'edit', item: r })}>
            <Pencil />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Xoá" title="Xoá" className="hover:text-danger-600" onClick={() => setDeleting(r)}>
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Callout tone="neutral" compact>
        Hình thức khen thưởng theo TT19/2025 Điều 5: tuyên dương trước lớp/trước toàn trường, giấy khen của Hiệu trưởng, thư khen và hình thức khác.
        Điểm cộng thi đua là quy ước của trường.
      </Callout>
      <Card flush>
        <CardHeader
          divider
          icon={<Award />}
          title="Khen thưởng"
          description={query.data ? `${rows.length} lượt · tổng +${totalPoints} điểm` : undefined}
          actions={
            <Button size="sm" leftIcon={<Plus />} onClick={() => setModal({ mode: 'create' })}>
              Thêm khen thưởng
            </Button>
          }
        />
        {query.isError ? (
          <div className="p-4">
            <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
          </div>
        ) : (
          <DataTable
            bare
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            loading={query.isPending}
            emptyTitle="Chưa có khen thưởng"
            emptyDescription="Ghi nhận tuyên dương, giấy khen, thư khen… để cộng điểm thi đua và gửi tin vui cho phụ huynh."
            emptyAction={
              <Button size="sm" leftIcon={<Plus />} onClick={() => setModal({ mode: 'create' })}>
                Thêm khen thưởng
              </Button>
            }
            caption="Danh sách khen thưởng"
          />
        )}
      </Card>

      {modal && (
        <CommendationModal
          students={students.data ?? []}
          studentsLoading={students.isPending}
          item={modal.mode === 'edit' ? modal.item : null}
          onClose={() => setModal(null)}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá khen thưởng này?"
        description={deleting ? `${deleting.studentName} – ${deleting.title} (${formatDate(deleting.date)})` : undefined}
        confirmLabel="Xoá"
        loading={del.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

interface FormState {
  studentId: number[];
  date: string;
  kind: CommendationKind;
  title: string;
  points: number;
  note: string;
}

function CommendationModal({
  students,
  studentsLoading,
  item,
  onClose,
}: {
  students: Student[];
  studentsLoading: boolean;
  item: Commendation | null;
  onClose: () => void;
}) {
  const { classId, today } = useCurrentClass();
  const toast = useToast();
  const create = useCreateCommendation(classId);
  const update = useUpdateCommendation(classId);
  const pending = create.isPending || update.isPending;
  const [form, setForm] = useState<FormState>(() =>
    item
      ? { studentId: [item.studentId], date: item.date, kind: item.kind, title: item.title, points: item.points, note: item.note }
      : { studentId: [], date: today, kind: 'tuyen_duong_lop', title: '', points: DEFAULT_COMMENDATION_POINTS.tuyen_duong_lop, note: '' },
  );
  const [pointsTouched, setPointsTouched] = useState(item !== null);
  const [errors, setErrors] = useState<FormErrors>({});

  const activeStudents = useMemo(() => students.filter((s) => s.status === 'active' || s.id === item?.studentId), [students, item]);

  const onKindChange = (k: CommendationKind) => {
    setForm((f) => ({ ...f, kind: k, points: pointsTouched ? f.points : DEFAULT_COMMENDATION_POINTS[k] }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const studentId = form.studentId[0];
    const body = { studentId: studentId ?? 0, date: form.date, kind: form.kind, title: form.title.trim(), points: form.points, note: form.note };
    const parsed = commendationInputSchema.safeParse(body);
    if (!parsed.success || studentId === undefined) {
      const errs = parsed.success ? {} : zodFieldErrors(parsed.error);
      if (studentId === undefined) errs.studentId = 'Chọn học sinh.';
      setErrors(errs);
      return;
    }
    try {
      if (item) {
        await update.mutateAsync({ id: item.id, body });
        toast.success('Đã cập nhật khen thưởng');
      } else {
        await create.mutateAsync(body);
        toast.success('Đã thêm khen thưởng', { description: `+${form.points} điểm thi đua` });
      }
      onClose();
    } catch (err) {
      toast.error('Không lưu được', { description: errorMessage(err) });
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={item ? 'Sửa khen thưởng' : 'Thêm khen thưởng'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" form="commendation-form" loading={pending}>
            {item ? 'Lưu thay đổi' : 'Thêm'}
          </Button>
        </>
      }
    >
      <form id="commendation-form" onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
        <StudentPicker
          single
          students={activeStudents}
          value={form.studentId}
          onChange={(ids) => {
            setForm((f) => ({ ...f, studentId: ids }));
            setErrors((er) => ({ ...er, studentId: undefined }));
          }}
          error={errors.studentId}
          loading={studentsLoading}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DateInput label="Ngày" required value={form.date} onValueChange={(v) => setForm((f) => ({ ...f, date: v ?? '' }))} error={errors.date} />
          <Select label="Hình thức" options={KIND_OPTIONS} value={form.kind} onValueChange={(v) => v !== '' && onKindChange(v)} error={errors.kind} />
        </div>
        <Input
          label="Tiêu đề / lý do"
          required
          placeholder="VD: Tích cực phát biểu xây dựng bài tuần 8"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          error={errors.title}
          maxLength={200}
        />
        <NumberInput
          label="Điểm cộng thi đua"
          value={form.points}
          onValueChange={(v) => {
            setPointsTouched(true);
            setForm((f) => ({ ...f, points: v ?? 0 }));
          }}
          min={0}
          max={100}
          decimals={0}
          unit="điểm"
          hint="Mặc định theo hình thức; có thể sửa theo quy ước của trường."
          error={errors.points}
        />
        <Textarea label="Ghi chú" rows={2} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} error={errors.note} maxLength={2000} />
      </form>
    </Modal>
  );
}
