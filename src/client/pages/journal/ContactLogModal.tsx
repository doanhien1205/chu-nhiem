import { useState } from 'react';
import type { ContactChannel, ContactDirection, ContactLog } from '../../../shared/types';
import { contactLogInputSchema } from '../../../shared/schemas';
import { CONTACT_CHANNEL_LABEL, CONTACT_DIRECTION_LABEL, GUARDIAN_RELATION_LABEL } from '../../../shared/labels';
import { useCreateContactLog, useStudent, useStudents, useUpdateContactLog } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { DateInput } from '../../components/ui/DateInput';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select, type SelectOption } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { formatPhone, todayISO } from '../../lib/format';
import { StudentPicker } from '../violations/StudentPicker';
import { issuesToErrors } from './shared';

export const CONTACT_CHANNELS: readonly ContactChannel[] = ['goi_dien', 'gap_truc_tiep', 'zalo', 'hop_phu_huynh', 'thu_giay', 'cong_phu_huynh', 'khac'];
export const CONTACT_CHANNEL_OPTIONS: ReadonlyArray<SelectOption<ContactChannel>> = CONTACT_CHANNELS.map((c) => ({ value: c, label: CONTACT_CHANNEL_LABEL[c] }));
export const CONTACT_DIRECTION_OPTIONS: ReadonlyArray<SelectOption<ContactDirection>> = (['gvcn_den_ph', 'ph_den_gvcn'] as const).map((d) => ({
  value: d,
  label: CONTACT_DIRECTION_LABEL[d],
}));

export interface ContactLogModalProps {
  classId: number;
  /** null = thêm mới */
  log: ContactLog | null;
  /** Cố định học sinh (trang hồ sơ) */
  studentId?: number;
  onClose: () => void;
}

interface FormState {
  studentIds: number[];
  guardianId: number | null;
  date: string;
  channel: ContactChannel;
  direction: ContactDirection;
  subject: string;
  content: string;
  outcome: string;
  followUpDate: string | null;
}

/** Thêm / sửa một lần liên lạc với phụ huynh (dùng ở Sổ chủ nhiệm và hồ sơ học sinh). */
export function ContactLogModal({ classId, log, studentId: fixedStudentId, onClose }: ContactLogModalProps) {
  const toast = useToast();
  const create = useCreateContactLog(classId);
  const update = useUpdateContactLog(classId);
  const students = useStudents(fixedStudentId || log ? null : classId, { status: 'active' });
  const [form, setForm] = useState<FormState>(() => ({
    studentIds: log ? [log.studentId] : fixedStudentId ? [fixedStudentId] : [],
    guardianId: log?.guardianId ?? null,
    date: log?.date ?? todayISO(),
    channel: log?.channel ?? 'goi_dien',
    direction: log?.direction ?? 'gvcn_den_ph',
    subject: log?.subject ?? '',
    content: log?.content ?? '',
    outcome: log?.outcome ?? '',
    followUpDate: log?.followUpDate ?? null,
  }));
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const studentId = form.studentIds[0] ?? null;
  const detail = useStudent(studentId);
  const guardians = detail.data?.guardians ?? [];
  const guardianOptions: SelectOption<number>[] = guardians.map((g) => ({
    value: g.id,
    label: `${g.name} (${GUARDIAN_RELATION_LABEL[g.relation]})${g.phone ? ` – ${formatPhone(g.phone)}` : ''}`,
  }));
  const saving = create.isPending || update.isPending;
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async () => {
    const parsed = contactLogInputSchema.safeParse({
      guardianId: form.guardianId,
      date: form.date,
      channel: form.channel,
      direction: form.direction,
      subject: form.subject,
      content: form.content,
      outcome: form.outcome,
      followUpDate: form.followUpDate,
    });
    const errs = parsed.success ? {} : issuesToErrors<string>(parsed.error.issues);
    if (!studentId) errs.studentIds = 'Chọn học sinh';
    if (!parsed.success || !studentId) {
      setErrors(errs);
      return;
    }
    try {
      if (log) await update.mutateAsync({ id: log.id, body: parsed.data });
      else await create.mutateAsync({ studentId, body: parsed.data });
      toast.success(log ? 'Đã cập nhật nhật ký liên lạc' : 'Đã ghi nhận liên lạc');
      onClose();
    } catch (e) {
      toast.error('Không lưu được', { description: errorMessage(e) });
    }
  };

  return (
    <Modal
      open
      size="lg"
      onClose={() => !saving && onClose()}
      title={log ? 'Sửa nhật ký liên lạc' : 'Ghi nhận liên lạc với phụ huynh'}
      description={log?.studentName ? `Học sinh: ${log.studentName}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={() => void submit()} loading={saving}>
            Lưu
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {!log && !fixedStudentId && (
          <StudentPicker
            single
            students={students.data ?? []}
            loading={students.isPending}
            value={form.studentIds}
            onChange={(ids) => {
              set('studentIds', ids);
              set('guardianId', null);
            }}
            error={errors.studentIds}
          />
        )}
        {studentId && (
          <Select
            label="Phụ huynh"
            options={guardianOptions}
            value={form.guardianId}
            placeholder={detail.isPending ? 'Đang tải…' : guardians.length === 0 ? 'Học sinh chưa khai báo phụ huynh' : '— Không ghi —'}
            onValueChange={(v) => set('guardianId', v === '' ? null : v)}
          />
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <DateInput label="Ngày" required value={form.date} onValueChange={(v) => set('date', v ?? todayISO())} error={errors.date} />
          <Select label="Kênh" options={CONTACT_CHANNEL_OPTIONS} value={form.channel} onValueChange={(v) => v && set('channel', v)} />
          <Select label="Chiều" options={CONTACT_DIRECTION_OPTIONS} value={form.direction} onValueChange={(v) => v && set('direction', v)} />
        </div>
        <Input label="Chủ đề" value={form.subject} onChange={(e) => set('subject', e.target.value)} maxLength={200} error={errors.subject} placeholder="VD: Trao đổi về việc đi học muộn" />
        <Textarea label="Nội dung trao đổi" required rows={5} value={form.content} onChange={(e) => set('content', e.target.value)} maxLength={4000} error={errors.content} />
        <Textarea label="Kết quả / thống nhất" rows={3} value={form.outcome} onChange={(e) => set('outcome', e.target.value)} maxLength={2000} />
        <DateInput label="Hẹn theo dõi lại (tuỳ chọn)" value={form.followUpDate} onValueChange={(v) => set('followUpDate', v)} min={form.date} containerClassName="sm:w-64" />
        <Callout tone="neutral" compact>
          Nên ghi nhận cả cuộc gọi và buổi gặp trực tiếp để có dấu vết trao đổi với gia đình (tin Zalo gửi từ ứng dụng đã được lưu tự động).
        </Callout>
      </div>
    </Modal>
  );
}
