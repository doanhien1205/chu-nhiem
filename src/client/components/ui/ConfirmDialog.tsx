import { useRef, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Button } from './Button';
import { Modal } from './Modal';
import { cn } from '../../lib/cn';

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  /** Nội dung giải thích hậu quả */
  description?: ReactNode;
  confirmLabel?: ReactNode;
  cancelLabel?: ReactNode;
  /** 'danger' cho thao tác xoá (mặc định 'primary') */
  tone?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Huỷ',
  tone = 'primary',
  loading,
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading) onCancel();
      }}
      size="sm"
      hideClose
      initialFocusRef={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={() => void onConfirm()} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        <span
          className={cn(
            'inline-flex size-10 shrink-0 items-center justify-center rounded-full',
            tone === 'danger' ? 'bg-danger-50 text-danger-600 dark:bg-danger-800/30' : 'bg-brand-50 text-brand-600 dark:bg-brand-950',
          )}
          aria-hidden="true"
        >
          <TriangleAlert className="size-5" />
        </span>
        <div className="min-w-0 pt-1">
          <h2 className="text-base font-semibold leading-6">{title}</h2>
          {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
          {children && <div className="mt-3 text-sm">{children}</div>}
        </div>
      </div>
    </Modal>
  );
}
