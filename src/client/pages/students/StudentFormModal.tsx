import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Gender, StudentStatus, StudentWithGuardians, Subject } from '../../../shared/types';
import { GENDER_LABEL, STUDENT_STATUS_LABEL } from '../../../shared/labels';
import { studentWithGuardiansInputSchema } from '../../../shared/schemas';
import type { StudentWithGuardiansBody } from '../../api/endpoints';
import { useStudent, useSubjects } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Checkbox } from '../../components/ui/Checkbox';
import { DateInput } from '../../components/ui/DateInput';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select, type SelectOption } from '../../components/ui/Select';
import { SkeletonText } from '../../components/ui/Skeleton';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { useSaveStudent, zodIssuesToMap } from './api';
import { draftToGuardianBody, emptyGuardian, GuardianFields, guardianToDraft, type GuardianDraft } from './GuardianFields';

const FORM_ID = 'student-form';

const GENDER_OPTIONS: ReadonlyArray<SelectOption<Gender>> = (['nam', 'nu', 'khac'] as const).map((g) => ({ value: g, label: GENDER_LABEL[g] }));
const STATUS_OPTIONS: ReadonlyArray<SelectOption<StudentStatus>> = (['active', 'transferred_out', 'dropped'] as const).map((s) => ({
  value: s,
  label: STUDENT_STATUS_LABEL[s],
}));

interface FormState {
  code: string;
  fullName: string;
  dob: string | null;
  gender: Gender;
  ethnicity: string;
  address: string;
  status: StudentStatus;
  joinedAt: string | null;
  leftAt: string | null;
  exemptSubjectCodes: string[];
  note: string;
  guardians: GuardianDraft[];
}

function emptyForm(): FormState {
  return {
    code: '',
    fullName: '',
    dob: null,
    gender: 'nam',
    ethnicity: 'Kinh',
    address: '',
    status: 'active',
    joinedAt: null,
    leftAt: null,
    exemptSubjectCodes: [],
    note: '',
    guardians: [emptyGuardian({ isPrimary: true })],
  };
}

function fromStudent(s: StudentWithGuardians): FormState {
  return {
    code: s.code,
    fullName: s.fullName,
    dob: s.dob,
    gender: s.gender,
    ethnicity: s.ethnicity,
    address: s.address,
    status: s.status,
    joinedAt: s.joinedAt,
    leftAt: s.leftAt,
    exemptSubjectCodes: [...s.exemptSubjectCodes],
    note: s.note,
    guardians: s.guardians.map(guardianToDraft),
  };
}

/** Form → body API (dạng input của zod; máy chủ validate lại và áp dụng mặc định). */
function toBody(f: FormState): StudentWithGuardiansBody {
  return {
    code: f.code.trim(),
    fullName: f.fullName,
    dob: f.dob,
    gender: f.gender,
    ethnicity: f.ethnicity,
    address: f.address,
    status: f.status,
    joinedAt: f.joinedAt,
    leftAt: f.leftAt,
    exemptSubjectCodes: f.exemptSubjectCodes,
    note: f.note,
    guardians: f.guardians.map(draftToGuardianBody),
  };
}

export interface StudentFormModalProps {
  open: boolean;
  onClose: () => void;
  classId: number;
  /** Có id → chế độ sửa (tự tải chi tiết kèm phụ huynh); null/không truyền → thêm mới */
  studentId?: number | null;
  onSaved?: (student: StudentWithGuardians, mode: 'create' | 'edit') => void;
}

/**
 * Modal Thêm/Sửa học sinh (thông tin cá nhân + miễn môn + danh sách phụ huynh).
 * Dùng chung cho trang danh sách và trang hồ sơ. PUT gửi cả `guardians` (thay toàn bộ phụ huynh).
 */
export function StudentFormModal({ open, onClose, classId, studentId = null, onSaved }: StudentFormModalProps) {
  const isEdit = studentId !== null;
  const detail = useStudent(open && isEdit ? studentId : null);
  const subjects = useSubjects(open ? classId : null);
  const save = useSaveStudent(classId);
  const toast = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const close = () => {
    if (save.isPending) return;
    setSubmitError(null);
    onClose();
  };

  const submit = async (body: StudentWithGuardiansBody) => {
    setSubmitError(null);
    try {
      const saved = await save.mutateAsync({ id: studentId, body });
      if (isEdit) toast.success(`Đã lưu thông tin ${saved.fullName}`);
      else toast.success(`Đã thêm học sinh ${saved.fullName}`, { description: `Mã học sinh: ${saved.code}` });
      onSaved?.(saved, isEdit ? 'edit' : 'create');
      onClose();
    } catch (e) {
      setSubmitError(errorMessage(e));
    }
  };

  const ready = !isEdit || (detail.data !== undefined && detail.data.id === studentId);

  return (
    <Modal
      open={open}
      onClose={close}
      size="xl"
      title={isEdit ? 'Sửa thông tin học sinh' : 'Thêm học sinh'}
      description={isEdit ? 'Thay đổi thông tin cá nhân và danh sách phụ huynh.' : 'Để trống mã học sinh để hệ thống tự sinh (HS001, HS002…).'}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={save.isPending}>
            Huỷ
          </Button>
          <Button type="submit" form={FORM_ID} loading={save.isPending} disabled={!ready} loadingText="Đang lưu…">
            {isEdit ? 'Lưu thay đổi' : 'Thêm học sinh'}
          </Button>
        </>
      }
    >
      {isEdit && detail.isError ? (
        <ErrorState error={detail.error} title="Không tải được thông tin học sinh" onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
      ) : !ready ? (
        <SkeletonText lines={8} />
      ) : (
        <StudentForm
          key={studentId ?? 'new'}
          initial={detail.data && isEdit ? fromStudent(detail.data) : emptyForm()}
          subjects={subjects.data ?? []}
          subjectsLoading={subjects.isPending}
          onSubmit={submit}
          submitError={submitError}
          disabled={save.isPending}
        />
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------
// Form bên trong (state riêng; mount lại mỗi lần mở modal)
// ---------------------------------------------------------------------

interface StudentFormProps {
  initial: FormState;
  subjects: Subject[];
  subjectsLoading: boolean;
  onSubmit: (body: StudentWithGuardiansBody) => void | Promise<void>;
  submitError: string | null;
  disabled: boolean;
}

function StudentForm({ initial, subjects, subjectsLoading, onSubmit, submitError, disabled }: StudentFormProps) {
  const [form, setForm] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const clearError = (key: string) =>
    setErrors((e) => {
      if (!(key in e)) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    clearError(key);
  };

  const setGuardian = (index: number, next: GuardianDraft) => {
    setForm((f) => ({
      ...f,
      // chỉ một phụ huynh chính: bật ở dòng này → tắt ở các dòng khác
      guardians: f.guardians.map((g, i) => (i === index ? next : next.isPrimary && g.isPrimary ? { ...g, isPrimary: false } : g)),
    }));
  };

  const addGuardian = () =>
    setForm((f) => ({ ...f, guardians: [...f.guardians, emptyGuardian({ isPrimary: f.guardians.length === 0 })] }));

  const removeGuardian = (index: number) => {
    setForm((f) => {
      const rest = f.guardians.filter((_, i) => i !== index);
      const first = rest[0];
      if (first && !rest.some((g) => g.isPrimary)) rest[0] = { ...first, isPrimary: true };
      return { ...f, guardians: rest };
    });
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('guardians.'))));
  };

  const toggleExempt = (code: string, on: boolean) =>
    set('exemptSubjectCodes', on ? [...new Set([...form.exemptSubjectCodes, code])] : form.exemptSubjectCodes.filter((c) => c !== code));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const body = toBody(form);
    const parsed = studentWithGuardiansInputSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodIssuesToMap(parsed.error.issues));
      return;
    }
    if (parsed.data.joinedAt && parsed.data.leftAt && parsed.data.leftAt < parsed.data.joinedAt) {
      setErrors({ leftAt: 'Ngày rời lớp phải sau ngày vào lớp' });
      return;
    }
    setErrors({});
    void onSubmit(body);
  };

  const activeSubjects = subjects.filter((s) => s.isActive);
  const unknownExempt = form.exemptSubjectCodes.filter((c) => !activeSubjects.some((s) => s.code === c));
  const guardianError = errors.guardians;

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <fieldset className="rounded-lg border border-border p-4" disabled={disabled}>
        <legend className="px-1 text-sm font-semibold">Thông tin cá nhân</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
          <Input
            label="Họ và tên"
            required
            value={form.fullName}
            onChange={(e) => set('fullName', e.target.value)}
            error={errors.fullName}
            maxLength={100}
            autoComplete="off"
            data-autofocus
            containerClassName="sm:col-span-4"
          />
          <Input
            label="Mã học sinh"
            placeholder="Tự sinh"
            value={form.code}
            onChange={(e) => set('code', e.target.value)}
            error={errors.code}
            maxLength={30}
            autoComplete="off"
            className="font-mono uppercase"
            containerClassName="sm:col-span-2"
          />
          <DateInput label="Ngày sinh" value={form.dob} onValueChange={(v) => set('dob', v)} error={errors.dob} containerClassName="sm:col-span-2" />
          <Select
            label="Giới tính"
            options={GENDER_OPTIONS}
            value={form.gender}
            onValueChange={(v) => v !== '' && set('gender', v)}
            error={errors.gender}
            containerClassName="sm:col-span-2"
          />
          <Input
            label="Dân tộc"
            value={form.ethnicity}
            onChange={(e) => set('ethnicity', e.target.value)}
            error={errors.ethnicity}
            maxLength={50}
            containerClassName="sm:col-span-2"
          />
          <Input
            label="Địa chỉ"
            value={form.address}
            onChange={(e) => set('address', e.target.value)}
            error={errors.address}
            maxLength={300}
            containerClassName="sm:col-span-6"
          />
          <Select
            label="Trạng thái"
            options={STATUS_OPTIONS}
            value={form.status}
            onValueChange={(v) => v !== '' && set('status', v)}
            error={errors.status}
            containerClassName="sm:col-span-2"
          />
          <DateInput label="Ngày vào lớp" value={form.joinedAt} onValueChange={(v) => set('joinedAt', v)} error={errors.joinedAt} containerClassName="sm:col-span-2" />
          <DateInput
            label="Ngày rời lớp"
            value={form.leftAt}
            onValueChange={(v) => set('leftAt', v)}
            error={errors.leftAt}
            hint={form.status === 'active' && !errors.leftAt ? 'Chỉ dùng khi chuyển trường / thôi học' : undefined}
            containerClassName="sm:col-span-2"
          />
          <Textarea
            label="Ghi chú"
            value={form.note}
            onChange={(e) => set('note', e.target.value)}
            error={errors.note}
            maxLength={2000}
            rows={2}
            containerClassName="sm:col-span-6"
          />
        </div>
      </fieldset>

      <fieldset className="rounded-lg border border-border p-4" disabled={disabled}>
        <legend className="px-1 text-sm font-semibold">Miễn học môn</legend>
        <p className="mb-3 text-xs text-fg-muted">Môn được miễn sẽ không tính vào kết quả học tập (vd miễn Giáo dục thể chất theo xác nhận y tế).</p>
        {subjectsLoading ? (
          <SkeletonText lines={2} />
        ) : activeSubjects.length === 0 ? (
          <p className="text-sm text-fg-muted">Lớp chưa cấu hình môn học. Vào Cài đặt → Môn học để tạo bộ môn.</p>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 md:grid-cols-4">
            {activeSubjects.map((s) => (
              <Checkbox
                key={s.id}
                label={s.shortName || s.name}
                description={s.shortName ? s.name : undefined}
                checked={form.exemptSubjectCodes.includes(s.code)}
                onCheckedChange={(c) => toggleExempt(s.code, c)}
              />
            ))}
          </div>
        )}
        {unknownExempt.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
            <span>Mã môn khác đang miễn:</span>
            {unknownExempt.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => toggleExempt(code, false)}
                className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 font-mono ring-1 ring-border hover:bg-danger-50 hover:text-danger-700"
                title="Bỏ miễn môn này"
              >
                {code} ×
              </button>
            ))}
          </div>
        )}
        {errors.exemptSubjectCodes && <p className="mt-2 text-xs text-danger-600">{errors.exemptSubjectCodes}</p>}
      </fieldset>

      <fieldset className="rounded-lg border border-border p-4" disabled={disabled}>
        <legend className="px-1 text-sm font-semibold">Phụ huynh</legend>
        {form.guardians.length === 0 ? (
          <p className="mb-3 text-sm text-fg-muted">Chưa có phụ huynh. Thêm ít nhất một phụ huynh để gửi thông báo Zalo.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {form.guardians.map((g, i) => (
              <div key={g.key} className="rounded-lg border border-border bg-surface-muted/40 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    Phụ huynh {i + 1}
                    {g.isPrimary && <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700 dark:bg-brand-950 dark:text-brand-200">Chính</span>}
                  </p>
                  <Button variant="ghost" size="icon-sm" onClick={() => removeGuardian(i)} aria-label={`Xoá phụ huynh ${i + 1}`} className="text-danger-600 hover:text-danger-700">
                    <Trash2 />
                  </Button>
                </div>
                <GuardianFields
                  value={g}
                  onChange={(next) => setGuardian(i, next)}
                  errors={{
                    name: errors[`guardians.${i}.name`],
                    relation: errors[`guardians.${i}.relation`],
                    phone: errors[`guardians.${i}.phone`],
                    zaloPhone: errors[`guardians.${i}.zaloPhone`],
                  }}
                />
              </div>
            ))}
          </div>
        )}
        {guardianError && <p className="mt-2 text-xs text-danger-600">{guardianError}</p>}
        <Button variant="outline" size="sm" leftIcon={<Plus />} onClick={addGuardian} className="mt-3">
          Thêm phụ huynh
        </Button>
      </fieldset>

      {submitError && (
        <Callout tone="danger" title="Không lưu được" compact>
          {submitError}
        </Callout>
      )}
    </form>
  );
}
