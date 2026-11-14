import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Pencil, PhoneCall, Trash2 } from 'lucide-react';
import type { ContactLog } from '../../../shared/types';
import { CONTACT_CHANNEL_LABEL } from '../../../shared/labels';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, type Column } from '../../components/ui/Table';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';

export interface ContactLogTableProps {
  rows: ReadonlyArray<ContactLog>;
  loading?: boolean;
  today: string;
  /** Ẩn cột học sinh (trang hồ sơ) */
  hideStudent?: boolean;
  onEdit: (log: ContactLog) => void;
  onDelete: (log: ContactLog) => void;
  emptyAction?: ReactNode;
}

/** Bảng nhật ký liên lạc phụ huynh. */
export function ContactLogTable({ rows, loading, today, hideStudent, onEdit, onDelete, emptyAction }: ContactLogTableProps) {
  const columns: Column<ContactLog>[] = [
    { key: 'date', header: 'Ngày', nowrap: true, cell: (r) => <span className="tabular-nums">{formatDate(r.date)}</span> },
    ...(hideStudent
      ? []
      : [
          {
            key: 'student',
            header: 'Học sinh',
            cell: (r: ContactLog) => (
              <Link to={`/hoc-sinh/${r.studentId}?tab=contacts`} className="font-medium text-fg no-underline hover:text-brand-600">
                {r.studentName ?? `#${r.studentId}`}
              </Link>
            ),
          },
        ]),
    { key: 'guardian', header: 'Phụ huynh', cell: (r) => r.guardianName || <span className="text-fg-subtle">—</span> },
    {
      key: 'channel',
      header: 'Kênh',
      nowrap: true,
      cell: (r) => (
        <div className="flex flex-col items-start gap-0.5">
          <Badge size="sm">{CONTACT_CHANNEL_LABEL[r.channel]}</Badge>
          <span className="text-[11px] text-fg-muted">{r.direction === 'gvcn_den_ph' ? 'GVCN → PH' : 'PH → GVCN'}</span>
        </div>
      ),
    },
    {
      key: 'subject',
      header: 'Chủ đề / nội dung',
      cell: (r) => (
        <div className="max-w-md">
          {r.subject && <p className="font-medium">{r.subject}</p>}
          <p className="line-clamp-3 text-sm whitespace-pre-wrap text-fg-muted">{r.content}</p>
        </div>
      ),
    },
    { key: 'outcome', header: 'Kết quả', hideBelow: 'lg', cell: (r) => <p className="line-clamp-3 max-w-xs text-sm">{r.outcome || <span className="text-fg-subtle">—</span>}</p> },
    {
      key: 'follow',
      header: 'Hẹn theo dõi',
      nowrap: true,
      cell: (r) =>
        r.followUpDate ? (
          <span className={cn('tabular-nums', r.followUpDate < today ? 'font-semibold text-danger-600' : r.followUpDate === today ? 'font-semibold text-warning-700' : '')}>
            {formatDate(r.followUpDate)}
            {r.followUpDate < today && <span className="block text-[11px] font-normal">Quá hạn</span>}
          </span>
        ) : (
          <span className="text-fg-subtle">—</span>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      nowrap: true,
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <Button size="icon-sm" variant="ghost" aria-label="Sửa" onClick={() => onEdit(r)}>
            <Pencil />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Xoá" onClick={() => onDelete(r)}>
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ];
  return (
    <DataTable
      bare
      columns={columns}
      rows={rows}
      rowKey={(r) => r.id}
      loading={loading}
      emptyIcon={<PhoneCall />}
      emptyTitle="Chưa có nhật ký liên lạc"
      emptyDescription="Ghi nhận các cuộc gọi, buổi gặp, trao đổi Zalo với phụ huynh để lưu dấu vết."
      emptyAction={emptyAction}
    />
  );
}
