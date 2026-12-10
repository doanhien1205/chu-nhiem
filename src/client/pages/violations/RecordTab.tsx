import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { MessageCircle, Plus, Save } from 'lucide-react';
import { violationBulkInputSchema, violationInputSchema } from '../../../shared/schemas';
import type { Violation } from '../../../shared/types';
import { useCreateViolation, useStudents, useViolationTypes } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { useToast } from '../../components/ui/Toast';
import { useCurrentClass } from '../../providers/ClassContext';
import { useCreateViolationsBulk } from './api';
import { emptyViolationValues, valuesToBody, zaloLink, zodFieldErrors, type FormErrors, type ViolationFormValues } from './common';
import { StudentPicker } from './StudentPicker';
import { ViolationFields } from './ViolationFields';

/** Tab "Ghi nhận": form ghi nhanh một/nhiều học sinh cùng một lỗi. */
export function RecordTab() {
  const { classId, classInfo, today } = useCurrentClass();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const students = useStudents(classId, { status: 'active' });
  const types = useViolationTypes(classId);
  const activeTypes = useMemo(() => (types.data ?? []).filter((t) => t.isActive), [types.data]);
  const studentList = students.data ?? [];
  const nameOf = (id: number) => studentList.find((s) => s.id === id)?.fullName ?? `HS #${id}`;

  const [studentIds, setStudentIds] = useState<number[]>(() => {
    const raw = Number(searchParams.get('studentId'));
    return Number.isInteger(raw) && raw > 0 ? [raw] : [];
  });
  const [values, setValues] = useState<ViolationFormValues>(() => emptyViolationValues(today, classInfo.teacherName));
  const [errors, setErrors] = useState<FormErrors>({});
  const [saved, setSaved] = useState<Violation[] | null>(null);

  const createOne = useCreateViolation(classId);
  const createBulk = useCreateViolationsBulk(classId);
  const submitting = createOne.isPending || createBulk.isPending;

  const reset = () => {
    setStudentIds([]);
    setValues((v) => ({ ...emptyViolationValues(v.date, v.reporter || classInfo.teacherName) }));
    setErrors({});
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(null);
    if (studentIds.length === 0) {
      setErrors({ studentIds: 'Chọn ít nhất một học sinh.' });
      return;
    }
    const body = valuesToBody(values);
    try {
      let created: Violation[];
      if (studentIds.length === 1) {
        const parsed = violationInputSchema.safeParse({ ...body, studentId: studentIds[0] });
        if (!parsed.success) {
          setErrors(zodFieldErrors(parsed.error));
          return;
        }
        created = [await createOne.mutateAsync({ ...body, studentId: studentIds[0]! })];
      } else {
        const parsed = violationBulkInputSchema.safeParse({ ...body, studentIds });
        if (!parsed.success) {
          setErrors(zodFieldErrors(parsed.error));
          return;
        }
        created = await createBulk.mutateAsync({ ...body, studentIds });
      }
      setErrors({});
      toast.success(created.length === 1 ? `Đã ghi vi phạm cho ${nameOf(created[0]!.studentId)}` : `Đã ghi vi phạm cho ${created.length} học sinh`, {
        description: values.title || undefined,
      });
      setSaved(created);
      reset();
    } catch (err) {
      toast.error('Không lưu được vi phạm', { description: errorMessage(err) });
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <CardHeader title="Ghi nhận vi phạm" description="Chọn một hoặc nhiều học sinh cùng mắc một lỗi; mỗi em sẽ có một bản ghi riêng." />
        <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
          <StudentPicker
            students={studentList}
            value={studentIds}
            onChange={(ids) => {
              setStudentIds(ids);
              if (errors.studentIds) setErrors((er) => ({ ...er, studentIds: undefined }));
            }}
            error={errors.studentIds ?? errors.studentId}
            loading={students.isPending}
          />
          {students.isError && (
            <Callout tone="danger" compact>
              Không tải được danh sách học sinh: {errorMessage(students.error)}
            </Callout>
          )}
          <ViolationFields
            classId={classId}
            values={values}
            onChange={(v) => {
              setValues(v);
              if (Object.keys(errors).length) setErrors({});
            }}
            errors={errors}
            types={activeTypes}
            typesLoading={types.isPending}
            studentIds={studentIds}
            studentName={nameOf}
            teacherName={classInfo.teacherName}
            disabled={submitting}
          />
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="secondary" onClick={reset} disabled={submitting}>
              Làm mới
            </Button>
            <Button type="submit" loading={submitting} leftIcon={<Save />}>
              {studentIds.length > 1 ? `Lưu cho ${studentIds.length} học sinh` : 'Lưu vi phạm'}
            </Button>
          </div>
        </form>
      </Card>

      <div className="flex flex-col gap-4">
        {saved && saved.length > 0 && (
          <Callout
            tone="success"
            title={saved.length === 1 ? 'Đã lưu vi phạm' : `Đã lưu ${saved.length} vi phạm`}
            actions={
              <Button size="xs" variant="ghost" leftIcon={<Plus />} onClick={() => setSaved(null)}>
                Ghi tiếp
              </Button>
            }
          >
            <p className="mb-2">Gửi thông báo Zalo cho phụ huynh (mẫu "Thông báo vi phạm nội quy"):</p>
            <ul className="flex flex-col gap-1.5">
              {saved.map((v) => (
                <li key={v.id}>
                  <Link
                    to={zaloLink({ studentId: v.studentId, template: 'vi_pham', violationId: v.id })}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 no-underline hover:underline"
                  >
                    <MessageCircle className="size-4" aria-hidden="true" />
                    Gửi Zalo cho PH {nameOf(v.studentId)}
                  </Link>
                </li>
              ))}
            </ul>
          </Callout>
        )}
        <Callout tone="neutral" title="Theo TT19/2025 (hiệu lực 31/10/2025)">
          <ul className="list-disc space-y-1 pl-4 text-xs">
            <li>Mức độ 1: tác hại đến bản thân → Nhắc nhở. Tái phạm mức 1 sau khi đã nhắc nhở → Phê bình.</li>
            <li>Mức độ 2: ảnh hưởng nhóm, lớp → Phê bình. Tái phạm mức 2 sau khi đã phê bình → Yêu cầu viết bản tự kiểm điểm.</li>
            <li>Mức độ 3: ảnh hưởng nhà trường → Yêu cầu viết bản tự kiểm điểm (có xác nhận, cam kết của gia đình; lưu hồ sơ trường).</li>
            <li>Không còn đình chỉ học, cảnh cáo, khiển trách. Hoạt động hỗ trợ (Điều 16) áp dụng kể cả khi chưa kỷ luật.</li>
          </ul>
        </Callout>
      </div>
    </div>
  );
}
