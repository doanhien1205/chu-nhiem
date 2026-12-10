import { useState, type FormEvent } from 'react';
import type { Guardian } from '../../../shared/types';
import { guardianInputSchema } from '../../../shared/schemas';
import type { GuardianBody } from '../../api/endpoints';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { useGuardianMutations, zodIssuesToMap } from './api';
import { draftToGuardianBody, emptyGuardian, GuardianFields, guardianToDraft, type GuardianDraft } from './GuardianFields';

const FORM_ID = 'guardian-form';

export interface GuardianFormModalProps {
  open: boolean;
  onClose: () => void;
  classId: number;
  studentId: number;
  /** Có → sửa; null → thêm mới */
  guardian?: Guardian | null;
}

/** Modal thêm/sửa MỘT phụ huynh (POST /students/:id/guardians, PUT /guardians/:id) – dùng ở trang hồ sơ. */
export function GuardianFormModal({ open, onClose, classId, studentId, guardian = null }: GuardianFormModalProps) {
  const m = useGuardianMutations(classId, studentId);
  const toast = useToast();
  const pending = m.create.isPending || m.update.isPending;
  const [submitError, setSubmitError] = useState<string | null>(null);

  const close = () => {
    if (pending) return;
    setSubmitError(null);
    onClose();
  };

  const submit = async (body: GuardianBody) => {
    setSubmitError(null);
    try {
      if (guardian) {
        const saved = await m.update.mutateAsync({ id: guardian.id, body });
        toast.success(`Đã cập nhật phụ huynh ${saved.name}`);
      } else {
        const saved = await m.create.mutateAsync(body);
        toast.success(`Đã thêm phụ huynh ${saved.name}`);
      }
      onClose();
    } catch (e) {
      setSubmitError(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title={guardian ? 'Sửa phụ huynh' : 'Thêm phụ huynh'}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" form={FORM_ID} loading={pending} loadingText="Đang lưu…">
            {guardian ? 'Lưu thay đổi' : 'Thêm phụ huynh'}
          </Button>
        </>
      }
    >
      <GuardianForm key={guardian?.id ?? 'new'} initial={guardian ? guardianToDraft(guardian) : emptyGuardian()} onSubmit={submit} submitError={submitError} disabled={pending} />
    </Modal>
  );
}

function GuardianForm({
  initial,
  onSubmit,
  submitError,
  disabled,
}: {
  initial: GuardianDraft;
  onSubmit: (body: GuardianBody) => void | Promise<void>;
  submitError: string | null;
  disabled: boolean;
}) {
  const [draft, setDraft] = useState<GuardianDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const body = draftToGuardianBody(draft);
    const parsed = guardianInputSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodIssuesToMap(parsed.error.issues));
      return;
    }
    setErrors({});
    void onSubmit(body);
  };

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <GuardianFields
        value={draft}
        onChange={(next) => {
          setDraft(next);
          if (Object.keys(errors).length) setErrors({});
        }}
        errors={errors}
        disabled={disabled}
      />
      {submitError && (
        <Callout tone="danger" title="Không lưu được" compact>
          {submitError}
        </Callout>
      )}
    </form>
  );
}
