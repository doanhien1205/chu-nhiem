import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, RotateCcw, Save, School, Trash2 } from 'lucide-react';
import type { ClassInfo } from '../../../shared/types';
import { classInputSchema, type ClassInput } from '../../../shared/schemas';
import * as ep from '../../api/endpoints';
import { useClasses, useCreateClass, useCurrentClass, useSetCurrentClass, useUpdateClass } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { DataTable, type Column } from '../../components/ui/Table';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { formatDate, formatPhone } from '../../lib/format';
import { defaultSchoolYear, defaultSemesterDates } from '../../lib/semester';
import { issuesToErrors } from './shared';

// ---------------------------------------------------------------------
// Form lớp dùng chung cho sửa lớp hiện tại và tạo lớp mới
// ---------------------------------------------------------------------

interface ClassFormValues {
  name: string;
  grade: number;
  schoolYear: string;
  schoolName: string;
  teacherName: string;
  teacherPhone: string;
  hk1Start: string;
  hk1End: string;
  hk2Start: string;
  hk2End: string;
  note: string;
}
type ClassFormErrors = Partial<Record<keyof ClassFormValues, string>>;

const GRADE_OPTIONS = [6, 7, 8, 9].map((g) => ({ value: g, label: `Khối ${g}` }));

function valuesFromClass(c: ClassInfo): ClassFormValues {
  return {
    name: c.name,
    grade: c.grade,
    schoolYear: c.schoolYear,
    schoolName: c.schoolName,
    teacherName: c.teacherName,
    teacherPhone: c.teacherPhone,
    hk1Start: c.hk1Start,
    hk1End: c.hk1End,
    hk2Start: c.hk2Start,
    hk2End: c.hk2End,
    note: c.note,
  };
}

function emptyValues(): ClassFormValues {
  const schoolYear = defaultSchoolYear();
  return { name: '', grade: 6, schoolYear, schoolName: '', teacherName: '', teacherPhone: '', ...defaultSemesterDates(schoolYear), note: '' };
}

function validateValues(v: ClassFormValues): { data: ClassInput; errors: null } | { data: null; errors: ClassFormErrors } {
  const parsed = classInputSchema.safeParse(v);
  const errors: ClassFormErrors = parsed.success ? {} : issuesToErrors<keyof ClassFormValues>(parsed.error.issues);
  if (!errors.hk1End && v.hk1End < v.hk1Start) errors.hk1End = 'Kết thúc HK I phải sau ngày bắt đầu';
  if (!errors.hk2Start && v.hk2Start <= v.hk1End) errors.hk2Start = 'HK II phải bắt đầu sau khi kết thúc HK I';
  if (!errors.hk2End && v.hk2End < v.hk2Start) errors.hk2End = 'Kết thúc HK II phải sau ngày bắt đầu';
  if (!parsed.success || Object.keys(errors).length > 0) return { data: null, errors };
  return { data: parsed.data, errors: null };
}

interface ClassFormFieldsProps {
  values: ClassFormValues;
  errors: ClassFormErrors;
  onChange: (patch: Partial<ClassFormValues>) => void;
  /** Tự cập nhật mốc học kì khi đổi năm học (nếu mốc chưa bị sửa tay) */
  autoDates?: boolean;
  disabled?: boolean;
}

function ClassFormFields({ values, errors, onChange, autoDates, disabled }: ClassFormFieldsProps) {
  const onSchoolYearChange = (sy: string) => {
    const patch: Partial<ClassFormValues> = { schoolYear: sy };
    if (autoDates && /^\d{4}-\d{4}$/.test(sy)) {
      const old = defaultSemesterDates(values.schoolYear);
      const untouched = values.hk1Start === old.hk1Start && values.hk1End === old.hk1End && values.hk2Start === old.hk2Start && values.hk2End === old.hk2End;
      if (untouched) Object.assign(patch, defaultSemesterDates(sy));
    }
    onChange(patch);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Input label="Tên lớp" required placeholder="VD: 7A" value={values.name} onChange={(e) => onChange({ name: e.target.value })} error={errors.name} maxLength={20} disabled={disabled} />
        <Select label="Khối" required options={GRADE_OPTIONS} value={values.grade} onValueChange={(v) => v !== '' && onChange({ grade: v })} error={errors.grade} disabled={disabled} />
        <Input
          label="Năm học"
          required
          placeholder="2026-2027"
          value={values.schoolYear}
          onChange={(e) => onSchoolYearChange(e.target.value)}
          error={errors.schoolYear}
          inputMode="numeric"
          disabled={disabled}
        />
      </div>
      <Input label="Tên trường" placeholder="VD: Trường THCS Nguyễn Du" value={values.schoolName} onChange={(e) => onChange({ schoolName: e.target.value })} error={errors.schoolName} disabled={disabled} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Giáo viên chủ nhiệm" value={values.teacherName} onChange={(e) => onChange({ teacherName: e.target.value })} error={errors.teacherName} disabled={disabled} />
        <Input
          label="Số điện thoại GVCN"
          type="tel"
          placeholder="0912 345 678"
          value={values.teacherPhone}
          onChange={(e) => onChange({ teacherPhone: e.target.value })}
          error={errors.teacherPhone}
          hint="Dùng cho placeholder {{sdt_gvcn}} trong tin nhắn."
          disabled={disabled}
        />
      </div>
      <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium">Mốc thời gian học kì</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DateInput label="Bắt đầu HK I" required value={values.hk1Start} onValueChange={(v) => onChange({ hk1Start: v ?? '' })} error={errors.hk1Start} disabled={disabled} />
          <DateInput label="Kết thúc HK I" required value={values.hk1End} onValueChange={(v) => onChange({ hk1End: v ?? '' })} error={errors.hk1End} disabled={disabled} />
          <DateInput label="Bắt đầu HK II" required value={values.hk2Start} onValueChange={(v) => onChange({ hk2Start: v ?? '' })} error={errors.hk2Start} disabled={disabled} />
          <DateInput label="Kết thúc HK II" required value={values.hk2End} onValueChange={(v) => onChange({ hk2End: v ?? '' })} error={errors.hk2End} disabled={disabled} />
        </div>
        <p className="mt-3 text-xs text-fg-muted">Học kì hiện tại được xác định theo ngày hôm nay so với mốc kết thúc HK I; vi phạm, điểm danh, điểm số được xếp vào học kì theo các mốc này.</p>
      </fieldset>
      <Textarea label="Ghi chú" value={values.note} onChange={(e) => onChange({ note: e.target.value })} error={errors.note} rows={2} maxLength={2000} disabled={disabled} />
    </div>
  );
}

// ---------------------------------------------------------------------
// Form lớp hiện tại
// ---------------------------------------------------------------------

function CurrentClassForm({ classInfo }: { classInfo: ClassInfo }) {
  const { refresh } = useCurrentClass();
  const toast = useToast();
  const update = useUpdateClass();
  const [values, setValues] = useState<ClassFormValues>(() => valuesFromClass(classInfo));
  const [errors, setErrors] = useState<ClassFormErrors>({});
  const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(valuesFromClass(classInfo)), [values, classInfo]);

  const onChange = (patch: Partial<ClassFormValues>) => {
    setValues((v) => ({ ...v, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch) as Array<keyof ClassFormValues>) delete next[k];
      return next;
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const res = validateValues(values);
    if (res.errors) {
      setErrors(res.errors);
      return;
    }
    try {
      await update.mutateAsync({ id: classInfo.id, body: res.data });
      await refresh();
      toast.success('Đã lưu thông tin lớp');
    } catch (err) {
      toast.error('Không lưu được', { description: errorMessage(err) });
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <ClassFormFields values={values} errors={errors} onChange={onChange} disabled={update.isPending} />
      <div className="mt-4 flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" leftIcon={<RotateCcw />} disabled={!dirty || update.isPending} onClick={() => { setValues(valuesFromClass(classInfo)); setErrors({}); }}>
          Hoàn tác
        </Button>
        <Button type="submit" leftIcon={<Save />} loading={update.isPending} disabled={!dirty}>
          Lưu thay đổi
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------
// Tab Lớp & năm học
// ---------------------------------------------------------------------

export function ClassTab() {
  const { classInfo, refresh } = useCurrentClass();
  const qc = useQueryClient();
  const toast = useToast();
  const classes = useClasses();
  const setCurrent = useSetCurrentClass();
  const create = useCreateClass();

  const [createOpen, setCreateOpen] = useState(false);
  const [deleting, setDeleting] = useState<ClassInfo | null>(null);

  const remove = useMutation({
    mutationFn: (id: number) => ep.deleteClass(id),
    onSuccess: async (_r, id) => {
      qc.removeQueries({ queryKey: keys.classScope(id) });
      await Promise.all([qc.invalidateQueries({ queryKey: keys.classes() }), qc.invalidateQueries({ queryKey: keys.currentClass() })]);
      if (id === classInfo.id) await refresh();
    },
  });

  const chooseCurrent = async (c: ClassInfo) => {
    try {
      await setCurrent.mutateAsync(c.id);
      await refresh();
      toast.success(`Đang làm việc với lớp ${c.name} (${c.schoolYear})`);
    } catch (e) {
      toast.error('Không đổi được lớp hiện tại', { description: errorMessage(e) });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      toast.success(`Đã xoá lớp ${deleting.name}`);
      setDeleting(null);
    } catch (e) {
      toast.error('Không xoá được lớp', { description: errorMessage(e) });
    }
  };

  const sortedClasses = useMemo(
    () => [...(classes.data ?? [])].sort((a, b) => b.schoolYear.localeCompare(a.schoolYear) || a.name.localeCompare(b.name, 'vi')),
    [classes.data],
  );

  const columns: Column<ClassInfo>[] = [
    {
      key: 'name',
      header: 'Lớp',
      cell: (c) => (
        <span className="inline-flex items-center gap-2">
          <span className="font-medium">{c.name}</span>
          <span className="text-xs text-fg-muted">Khối {c.grade}</span>
          {c.isCurrent && (
            <Badge tone="success" size="sm" icon={<Check />}>
              Hiện tại
            </Badge>
          )}
        </span>
      ),
    },
    { key: 'schoolYear', header: 'Năm học', nowrap: true },
    { key: 'schoolName', header: 'Trường', hideBelow: 'md', cell: (c) => c.schoolName || <span className="text-fg-subtle">—</span> },
    {
      key: 'teacher',
      header: 'GVCN',
      hideBelow: 'lg',
      cell: (c) => (
        <span>
          {c.teacherName || <span className="text-fg-subtle">—</span>}
          {c.teacherPhone && <span className="ml-1 text-xs text-fg-muted tabular-nums">({formatPhone(c.teacherPhone)})</span>}
        </span>
      ),
    },
    { key: 'hk', header: 'Học kì', hideBelow: 'lg', nowrap: true, cell: (c) => <span className="text-xs text-fg-muted tabular-nums">{formatDate(c.hk1Start)} → {formatDate(c.hk2End)}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      nowrap: true,
      cell: (c) => (
        <span className="inline-flex items-center gap-1">
          {!c.isCurrent && (
            <Button size="xs" variant="secondary" onClick={() => void chooseCurrent(c)} loading={setCurrent.isPending && setCurrent.variables === c.id} disabled={setCurrent.isPending}>
              Đặt làm lớp hiện tại
            </Button>
          )}
          <Button size="icon-sm" variant="ghost" aria-label={`Xoá lớp ${c.name}`} title="Xoá lớp" onClick={() => setDeleting(c)}>
            <Trash2 />
          </Button>
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader icon={<School />} title={`Lớp hiện tại: ${classInfo.name} – năm học ${classInfo.schoolYear}`} description="Thông tin lớp, GVCN và mốc thời gian hai học kì (dùng cho tính học kì, phiếu liên lạc, tin nhắn)." />
        <CurrentClassForm key={`${classInfo.id}:${classInfo.updatedAt}`} classInfo={classInfo} />
      </Card>

      <Card>
        <CardHeader
          title="Các lớp đã tạo"
          description="Mỗi lớp/năm học là một bộ dữ liệu riêng (học sinh, môn, điểm, vi phạm…). Chọn lớp hiện tại để làm việc."
          actions={
            <Button size="sm" leftIcon={<Plus />} onClick={() => setCreateOpen(true)}>
              Tạo lớp mới
            </Button>
          }
        />
        {classes.isError ? (
          <ErrorState error={classes.error} onRetry={() => void classes.refetch()} retrying={classes.isFetching} compact />
        ) : (
          <DataTable columns={columns} rows={sortedClasses} rowKey={(c) => c.id} loading={classes.isPending} emptyTitle="Chưa có lớp nào" caption="Danh sách lớp" />
        )}
      </Card>

      <CreateClassModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        saving={create.isPending}
        onCreate={async (data) => {
          try {
            const created = await create.mutateAsync(data);
            setCreateOpen(false);
            toast.success(`Đã tạo lớp ${created.name} (${created.schoolYear})`, {
              description: 'Bạn có thể chuyển sang lớp này bằng nút “Đặt làm lớp hiện tại”.',
              action: created.isCurrent ? undefined : { label: 'Đặt làm lớp hiện tại', onClick: () => void chooseCurrent(created) },
              duration: 8000,
            });
          } catch (e) {
            toast.error('Không tạo được lớp', { description: errorMessage(e) });
          }
        }}
      />

      <DeleteClassDialog target={deleting} loading={remove.isPending} isCurrent={deleting?.id === classInfo.id} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
    </div>
  );
}

// ---------------------------------------------------------------------
// Modal tạo lớp
// ---------------------------------------------------------------------

function CreateClassModal({ open, onClose, saving, onCreate }: { open: boolean; onClose: () => void; saving: boolean; onCreate: (data: ClassInput) => Promise<void> }) {
  return open ? <CreateClassInner onClose={onClose} saving={saving} onCreate={onCreate} /> : null;
}

function CreateClassInner({ onClose, saving, onCreate }: { onClose: () => void; saving: boolean; onCreate: (data: ClassInput) => Promise<void> }) {
  const [values, setValues] = useState<ClassFormValues>(emptyValues);
  const [errors, setErrors] = useState<ClassFormErrors>({});

  const onChange = (patch: Partial<ClassFormValues>) => {
    setValues((v) => ({ ...v, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch) as Array<keyof ClassFormValues>) delete next[k];
      return next;
    });
  };

  const submit = () => {
    const res = validateValues(values);
    if (res.errors) {
      setErrors(res.errors);
      return;
    }
    void onCreate(res.data);
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      size="lg"
      title="Tạo lớp mới"
      description="Mốc học kì được gợi ý theo năm học; bạn có thể sửa lại."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={submit} loading={saving}>
            Tạo lớp
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <ClassFormFields values={values} errors={errors} onChange={onChange} autoDates disabled={saving} />
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------
// Xác nhận xoá lớp (nhập tên lớp)
// ---------------------------------------------------------------------

function DeleteClassDialog({ target, loading, isCurrent, onCancel, onConfirm }: { target: ClassInfo | null; loading: boolean; isCurrent: boolean; onCancel: () => void; onConfirm: () => Promise<void> }) {
  const [typed, setTyped] = useState('');
  const matches = target !== null && typed.trim() === target.name;
  return (
    <ConfirmDialog
      open={target !== null}
      tone="danger"
      title={`Xoá lớp ${target?.name ?? ''} (${target?.schoolYear ?? ''})?`}
      description="Toàn bộ học sinh, phụ huynh, môn học, điểm số, vi phạm, chuyên cần, tin nhắn của lớp sẽ bị xoá vĩnh viễn. Không thể hoàn tác."
      confirmLabel="Xoá vĩnh viễn"
      loading={loading}
      onCancel={() => {
        setTyped('');
        onCancel();
      }}
      onConfirm={async () => {
        if (!matches) return;
        await onConfirm();
        setTyped('');
      }}
    >
      <div className="flex flex-col gap-3">
        {isCurrent && (
          <Callout tone="warning" compact>
            Đây là lớp đang làm việc. Sau khi xoá, ứng dụng sẽ chuyển sang lớp khác (hoặc yêu cầu tạo lớp mới).
          </Callout>
        )}
        <Input
          label={
            <>
              Nhập <strong>{target?.name}</strong> để xác nhận
            </>
          }
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          error={typed && !matches ? 'Tên lớp chưa khớp' : undefined}
        />
        <p className="text-xs text-fg-muted">Gợi ý: xuất Excel (học sinh, bảng điểm, tổng hợp) và sao lưu tệp <code className="font-mono">data/chu-nhiem.db</code> trước khi xoá.</p>
      </div>
    </ConfirmDialog>
  );
}
