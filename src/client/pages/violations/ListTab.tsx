import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { MessageCircle, Pencil, Trash2 } from 'lucide-react';
import { addDays } from '../../../shared/dates';
import { MEASURE_LABEL } from '../../../shared/labels';
import { violationInputSchema } from '../../../shared/schemas';
import type { Measure, Severity, ViolationFilters, ViolationWithStudent } from '../../../shared/types';
import { useStudents, useViolationTypes, useViolations } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { SeverityBadge } from '../../components/SeverityBadge';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { Modal } from '../../components/ui/Modal';
import { Pagination, paginate } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { Select } from '../../components/ui/Select';
import { DataTable, Td, type Column } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { formatDate, matchesSearch } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { useDeleteViolation, useUpdateViolation } from './api';
import {
  DateCheckbox,
  MEASURE_OPTIONS,
  SEVERITY_OPTIONS,
  valuesToBody,
  violationToValues,
  YesNo,
  zaloLink,
  zodFieldErrors,
  type FormErrors,
  type ViolationFormValues,
} from './common';
import { ViolationFields } from './ViolationFields';

const PAGE_SIZE = 50;
type MeasureFilter = Measure | 'none' | '';

/** Tab "Danh sách": lọc, bảng vi phạm, sửa/xoá. */
export function ListTab() {
  const { classId, today } = useCurrentClass();
  const toast = useToast();
  const [from, setFrom] = useState(() => addDays(today, -30));
  const [to, setTo] = useState(today);
  const [studentId, setStudentId] = useState<number | ''>('');
  const [severity, setSeverity] = useState<Severity | ''>('');
  const [measure, setMeasure] = useState<MeasureFilter>('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<ViolationWithStudent | null>(null);
  const [deleting, setDeleting] = useState<ViolationWithStudent | null>(null);

  const students = useStudents(classId, { status: 'all' });
  const filters: ViolationFilters = { from, to, studentId: studentId === '' ? undefined : studentId, severity: severity === '' ? undefined : severity };
  const query = useViolations(classId, filters);
  const del = useDeleteViolation(classId);

  const studentOptions = useMemo(() => (students.data ?? []).map((s) => ({ value: s.id, label: s.fullName })), [students.data]);

  const rows = useMemo(() => {
    const list = (query.data ?? []).filter((v) => {
      if (measure === 'none' && v.measure !== null) return false;
      if (measure !== '' && measure !== 'none' && v.measure !== measure) return false;
      if (q && !matchesSearch(`${v.studentName} ${v.title} ${v.description} ${v.typeName ?? ''} ${v.reporter}`, q)) return false;
      return true;
    });
    return [...list].sort((a, b) => (a.date === b.date ? b.id - a.id : b.date < a.date ? -1 : 1));
  }, [query.data, measure, q]);

  const totalPoints = rows.reduce((s, v) => s + v.points, 0);
  const pageRows = paginate(rows, page, PAGE_SIZE);

  const resetPage = () => setPage(1);

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await del.mutateAsync(deleting.id);
      toast.success('Đã xoá vi phạm', { description: `${deleting.studentName} – ${deleting.title}` });
      setDeleting(null);
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  const columns: Column<ViolationWithStudent>[] = [
    { key: 'date', header: 'Ngày', nowrap: true, cell: (v) => formatDate(v.date) },
    {
      key: 'student',
      header: 'Học sinh',
      cell: (v) => (
        <Link to={`/hoc-sinh/${v.studentId}`} className="font-medium text-fg no-underline hover:text-brand-600 hover:underline">
          {v.studentName}
        </Link>
      ),
    },
    {
      key: 'title',
      header: 'Lỗi',
      cell: (v) => (
        <div className="min-w-0">
          <p className="font-medium">{v.title || v.typeName || '—'}</p>
          {v.typeName && v.title && v.title !== v.typeName && <p className="text-xs text-fg-muted">{v.typeName}</p>}
          {v.description && <p className="line-clamp-2 text-xs text-fg-muted">{v.description}</p>}
        </div>
      ),
    },
    { key: 'severity', header: 'Mức độ', nowrap: true, cell: (v) => <SeverityBadge severity={v.severity} size="sm" /> },
    { key: 'points', header: 'Điểm trừ', numeric: true, cell: (v) => (v.points > 0 ? `−${v.points}` : '0') },
    {
      key: 'measure',
      header: 'Biện pháp',
      hideBelow: 'md',
      cell: (v) => (
        <div className="min-w-0">
          <p>{v.measure ? MEASURE_LABEL[v.measure] : <span className="text-fg-subtle">—</span>}</p>
          {v.measureBy && <p className="text-xs text-fg-muted">{v.measureBy}</p>}
        </div>
      ),
    },
    {
      key: 'parent',
      header: 'PH đã biết',
      align: 'center',
      hideBelow: 'sm',
      cell: (v) => <YesNo value={v.parentNotifiedAt !== null} title={v.parentNotifiedAt ? `Thông báo ${formatDate(v.parentNotifiedAt)}` : undefined} />,
    },
    {
      key: 'done',
      header: 'Hoàn thành',
      align: 'center',
      hideBelow: 'lg',
      cell: (v) => <YesNo value={v.completedAt !== null} title={v.completedAt ? `Hoàn thành ${formatDate(v.completedAt)}` : undefined} />,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      nowrap: true,
      cell: (v) => (
        <div className="flex items-center justify-end gap-0.5">
          <Button size="icon-sm" variant="ghost" aria-label="Gửi Zalo" title="Gửi Zalo cho phụ huynh" onClick={() => undefined} className="hidden" />
          <Link
            to={zaloLink({ studentId: v.studentId, template: 'vi_pham', violationId: v.id })}
            className="inline-flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-brand-600"
            aria-label="Gửi Zalo cho phụ huynh"
            title="Gửi Zalo cho phụ huynh"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
          </Link>
          <Button size="icon-sm" variant="ghost" aria-label="Sửa" title="Sửa" onClick={() => setEditing(v)}>
            <Pencil />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Xoá" title="Xoá" className="hover:text-danger-600" onClick={() => setDeleting(v)}>
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card padding="sm">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <DateInput label="Từ ngày" size="sm" value={from} max={to} onValueChange={(v) => { if (v) { setFrom(v); resetPage(); } }} />
          <DateInput label="Đến ngày" size="sm" value={to} min={from} onValueChange={(v) => { if (v) { setTo(v); resetPage(); } }} />
          <Select<number>
            label="Học sinh"
            size="sm"
            options={studentOptions}
            value={studentId}
            onValueChange={(v) => { setStudentId(v); resetPage(); }}
            placeholder="Tất cả"
          />
          <Select label="Mức độ" size="sm" options={SEVERITY_OPTIONS} value={severity} onValueChange={(v) => { setSeverity(v); resetPage(); }} placeholder="Tất cả" />
          <Select<Exclude<MeasureFilter, ''>>
            label="Biện pháp"
            size="sm"
            options={[...MEASURE_OPTIONS, { value: 'none', label: 'Chưa áp dụng' }]}
            value={measure}
            onValueChange={(v) => { setMeasure(v); resetPage(); }}
            placeholder="Tất cả"
          />
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">Tìm kiếm</span>
            <SearchInput size="sm" value={q} onValueChange={(v) => { setQ(v); resetPage(); }} placeholder="Tên, lỗi, mô tả…" />
          </div>
        </div>
      </Card>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={pageRows}
            rowKey={(v) => v.id}
            loading={query.isPending}
            emptyTitle="Không có vi phạm trong khoảng đã chọn"
            emptyDescription="Thay đổi bộ lọc hoặc ghi nhận vi phạm mới ở tab Ghi nhận."
            caption="Danh sách vi phạm"
            footer={
              <tr>
                <Td colSpan={4} className="font-semibold">
                  Tổng: {rows.length.toLocaleString('vi-VN')} vi phạm
                </Td>
                <Td numeric className="font-semibold">
                  −{totalPoints.toLocaleString('vi-VN')}
                </Td>
                <Td colSpan={columns.length - 5} />
              </tr>
            }
          />
          {rows.length > PAGE_SIZE && <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />}
        </>
      )}

      {editing && <ViolationEditModal violation={editing} onClose={() => setEditing(null)} />}

      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá vi phạm này?"
        description={deleting ? `${deleting.studentName} – ${deleting.title} (${formatDate(deleting.date)}). Điểm thi đua và cảnh báo liên quan sẽ được tính lại.` : undefined}
        confirmLabel="Xoá"
        loading={del.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------
// Modal sửa vi phạm (đầy đủ trường)
// ---------------------------------------------------------------------

function ViolationEditModal({ violation, onClose }: { violation: ViolationWithStudent; onClose: () => void }) {
  const { classId, classInfo } = useCurrentClass();
  const toast = useToast();
  const types = useViolationTypes(classId);
  const update = useUpdateViolation(classId);
  const [values, setValues] = useState<ViolationFormValues>(() => violationToValues(violation));
  const [errors, setErrors] = useState<FormErrors>({});

  // danh mục: loại đang dùng vẫn hiện dù đã tắt
  const typeList = useMemo(() => (types.data ?? []).filter((t) => t.isActive || t.id === violation.typeId), [types.data, violation.typeId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = valuesToBody(values);
    const parsed = violationInputSchema.safeParse({ ...body, studentId: violation.studentId });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    try {
      await update.mutateAsync({ id: violation.id, body });
      toast.success('Đã cập nhật vi phạm');
      onClose();
    } catch (err) {
      toast.error('Không lưu được', { description: errorMessage(err) });
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Sửa vi phạm – ${violation.studentName}`}
      description={`Ghi nhận ngày ${formatDate(violation.date)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            Huỷ
          </Button>
          <Button type="submit" form="violation-edit-form" loading={update.isPending}>
            Lưu thay đổi
          </Button>
        </>
      }
    >
      <form id="violation-edit-form" onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
        <ViolationFields
          classId={classId}
          values={values}
          onChange={(v) => {
            setValues(v);
            if (Object.keys(errors).length) setErrors({});
          }}
          errors={errors}
          types={typeList}
          typesLoading={types.isPending}
          studentIds={[violation.studentId]}
          studentName={() => violation.studentName}
          teacherName={classInfo.teacherName}
          disabled={update.isPending}
          hideParentNotified
        />
        <fieldset className="flex flex-col gap-2 rounded-lg border border-border p-4">
          <legend className="px-1 text-sm font-medium">Theo dõi chấp hành</legend>
          <DateCheckbox
            label="Đã thông báo phụ huynh"
            value={values.parentNotifiedAt}
            onChange={(v) => setValues((s) => ({ ...s, parentNotifiedAt: v }))}
            disabled={update.isPending}
          />
          <DateCheckbox
            label="Gia đình đã xác nhận bản tự kiểm điểm"
            description="TT19/2025 Điều 15 khoản 3: bản tự kiểm điểm có xác nhận, cam kết của gia đình."
            value={values.familyConfirmedAt}
            onChange={(v) => setValues((s) => ({ ...s, familyConfirmedAt: v }))}
            disabled={update.isPending}
          />
          <DateCheckbox
            label="Đã hoàn thành chấp hành biện pháp kỷ luật"
            description="Ngày nhà trường công nhận hoàn thành (dùng khi xét lại kết quả rèn luyện)."
            value={values.completedAt}
            onChange={(v) => setValues((s) => ({ ...s, completedAt: v }))}
            disabled={update.isPending}
          />
        </fieldset>
      </form>
    </Modal>
  );
}
