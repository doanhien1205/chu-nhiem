import type { StudentStatus } from '../../../shared/types';
import { STUDENT_STATUS_LABEL } from '../../../shared/labels';
import { Badge, type BadgeTone } from '../../components/ui/Badge';

export const STUDENT_STATUS_TONE: Record<StudentStatus, BadgeTone> = {
  active: 'success',
  transferred_out: 'warning',
  dropped: 'neutral',
};

/** Trạng thái học sinh: Đang học (xanh) / Chuyển trường (vàng) / Thôi học (xám). */
export function StudentStatusBadge({ status, size = 'md', className }: { status: StudentStatus; size?: 'sm' | 'md'; className?: string }) {
  return (
    <Badge tone={STUDENT_STATUS_TONE[status]} size={size} dot className={className}>
      {STUDENT_STATUS_LABEL[status]}
    </Badge>
  );
}
