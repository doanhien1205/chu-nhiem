import type { CommentLevel, Level4 } from '../../shared/types';
import { COMMENT_LABEL, COMMENT_LABEL_FULL, LEVEL4_LABEL } from '../../shared/labels';
import { Badge, type BadgeTone, type BadgeVariant } from './ui/Badge';

export const LEVEL4_TONE: Record<Level4, BadgeTone> = { T: 'success', K: 'brand', D: 'warning', CD: 'danger' };

export interface LevelBadgeProps {
  level: Level4 | null | undefined;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  /** Chữ hiển thị khi null (mặc định "—") */
  emptyLabel?: string;
  className?: string;
}

/** Mức Tốt / Khá / Đạt / Chưa đạt (TT22) với màu tương ứng. */
export function LevelBadge({ level, variant = 'soft', size = 'md', emptyLabel = '—', className }: LevelBadgeProps) {
  if (!level) {
    return (
      <Badge tone="neutral" variant="outline" size={size} className={className} aria-label="Chưa xếp mức">
        {emptyLabel}
      </Badge>
    );
  }
  return (
    <Badge tone={LEVEL4_TONE[level]} variant={variant} size={size} className={className}>
      {LEVEL4_LABEL[level]}
    </Badge>
  );
}

export interface CommentLevelBadgeProps {
  level: CommentLevel | null | undefined;
  /** "Đ"/"CĐ" (mặc định) hay "Đạt"/"Chưa đạt" */
  full?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/** Đ / CĐ của môn nhận xét. */
export function CommentLevelBadge({ level, full, size = 'md', className }: CommentLevelBadgeProps) {
  if (!level) {
    return (
      <Badge tone="neutral" variant="outline" size={size} className={className} aria-label="Chưa đánh giá">
        —
      </Badge>
    );
  }
  return (
    <Badge tone={level === 'D' ? 'success' : 'danger'} size={size} className={className}>
      {full ? COMMENT_LABEL_FULL[level] : COMMENT_LABEL[level]}
    </Badge>
  );
}
