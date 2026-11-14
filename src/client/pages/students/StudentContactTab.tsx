import { useMemo, useState } from 'react';
import { PhoneCall, Plus } from 'lucide-react';
import type { ContactLog } from '../../../shared/types';
import { useContactLogs, useDeleteContactLog } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { formatDate } from '../../lib/format';
import { ContactLogModal } from '../journal/ContactLogModal';
import { ContactLogTable } from '../journal/ContactLogTable';

export interface StudentContactTabProps {
  classId: number;
  studentId: number;
  today: string;
}

/** Tab "Liên lạc": nhật ký liên lạc với phụ huynh của học sinh + thêm nhanh. */
export function StudentContactTab({ classId, studentId, today }: StudentContactTabProps) {
  const toast = useToast();
  const q = useContactLogs(classId, { studentId });
  const remove = useDeleteContactLog(classId);
  const [editing, setEditing] = useState<ContactLog | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ContactLog | null>(null);
  const rows = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id), [q.data]);

  const doDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      setDeleting(null);
      toast.success('Đã xoá');
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  const addButton = (
    <Button size="sm" leftIcon={<Plus />} onClick={() => setEditing('new')}>
      Ghi nhận liên lạc
    </Button>
  );

  return (
    <Card flush>
      <CardHeader
        divider
        icon={<PhoneCall />}
        title="Nhật ký liên lạc phụ huynh"
        description={rows.length > 0 ? `${rows.length} lần liên lạc` : 'Ghi nhận cả cuộc gọi và buổi gặp trực tiếp để có dấu vết.'}
        actions={addButton}
      />
      {q.isError ? (
        <div className="p-4">
          <ErrorState error={q.error} compact onRetry={() => void q.refetch()} />
        </div>
      ) : (
        <ContactLogTable rows={rows} loading={q.isPending} today={today} hideStudent onEdit={setEditing} onDelete={setDeleting} emptyAction={addButton} />
      )}
      {editing !== null && <ContactLogModal classId={classId} studentId={studentId} log={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá nhật ký liên lạc?"
        description={deleting ? `Lần liên lạc ngày ${formatDate(deleting.date)} sẽ bị xoá.` : undefined}
        confirmLabel="Xoá"
        loading={remove.isPending}
        onConfirm={doDelete}
        onCancel={() => setDeleting(null)}
      />
    </Card>
  );
}
