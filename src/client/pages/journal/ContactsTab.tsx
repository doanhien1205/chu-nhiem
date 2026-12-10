import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { ContactChannel, ContactLog } from '../../../shared/types';
import { useContactLogs, useDeleteContactLog, useStudents } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { Select, type SelectOption } from '../../components/ui/Select';
import { useToast } from '../../components/ui/Toast';
import { formatDate } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { CONTACT_CHANNEL_OPTIONS, ContactLogModal } from './ContactLogModal';
import { ContactLogTable } from './ContactLogTable';

/** Tab "Liên lạc PH": nhật ký liên lạc với phụ huynh của cả lớp. */
export function ContactsTab() {
  const { classId, today } = useCurrentClass();
  const toast = useToast();
  const [studentId, setStudentId] = useState<number | ''>('');
  const [channel, setChannel] = useState<ContactChannel | ''>('');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const q = useContactLogs(classId, { studentId: studentId || undefined, channel: channel || undefined, from: from ?? undefined, to: to ?? undefined });
  const students = useStudents(classId, { status: 'all' });
  const remove = useDeleteContactLog(classId);
  const [editing, setEditing] = useState<ContactLog | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ContactLog | null>(null);

  const studentOptions: SelectOption<number>[] = (students.data ?? []).map((s) => ({ value: s.id, label: s.fullName }));
  const rows = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id), [q.data]);
  const overdue = rows.filter((r) => r.followUpDate !== null && r.followUpDate < today).length;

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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Học sinh" options={studentOptions} value={studentId} placeholder="Tất cả học sinh" onValueChange={setStudentId} containerClassName="w-60" />
        <Select label="Kênh" options={CONTACT_CHANNEL_OPTIONS} value={channel} placeholder="Tất cả kênh" onValueChange={setChannel} containerClassName="w-48" />
        <DateInput label="Từ ngày" value={from} onValueChange={setFrom} max={to ?? undefined} />
        <DateInput label="Đến ngày" value={to} onValueChange={setTo} min={from ?? undefined} />
        <div className="ml-auto">
          <Button leftIcon={<Plus />} onClick={() => setEditing('new')}>
            Ghi nhận liên lạc
          </Button>
        </div>
      </div>
      <Callout tone="info" compact>
        Hãy ghi nhận cả cuộc gọi điện và buổi gặp trực tiếp để có dấu vết trao đổi với gia đình. Góp ý phụ huynh gửi qua cổng được tự động ghi vào đây.
        {overdue > 0 && <strong className="ml-1 text-danger-600">{overdue} lịch hẹn theo dõi đã quá hạn.</strong>}
      </Callout>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <Card flush>
          <ContactLogTable rows={rows} loading={q.isPending} today={today} onEdit={setEditing} onDelete={setDeleting} />
        </Card>
      )}
      {editing !== null && <ContactLogModal classId={classId} log={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá nhật ký liên lạc?"
        description={deleting ? `Lần liên lạc ngày ${formatDate(deleting.date)}${deleting.studentName ? ` (${deleting.studentName})` : ''} sẽ bị xoá.` : undefined}
        confirmLabel="Xoá"
        loading={remove.isPending}
        onConfirm={doDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
