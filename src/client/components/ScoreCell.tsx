import type { HTMLAttributes } from 'react';
import type { CommentLevel } from '../../shared/types';
import { COMMENT_LABEL, formatScore } from '../../shared/labels';
import { cn } from '../lib/cn';

export interface ScoreCellProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Điểm số, Đ/CĐ, hoặc null (chưa có) */
  value: number | CommentLevel | null | undefined;
  /** Ngưỡng tô đỏ (mặc định 5,0) */
  lowThreshold?: number;
  /** Ngưỡng tô đậm hơn/nguy cơ (mặc định 3,5) */
  dangerThreshold?: number;
  /** Ngưỡng tô xanh (điểm giỏi ≥ 8,0); đặt null để tắt */
  highThreshold?: number | null;
  /** In đậm (ĐTB) */
  bold?: boolean;
  /** Học sinh được miễn môn này */
  exempt?: boolean;
  /** Chữ khi rỗng (mặc định "–") */
  emptyLabel?: string;
}

/**
 * Hiển thị một ô điểm theo kiểu Việt Nam ("7,5"), tô đỏ khi < 5, đậm hơn khi < 3,5;
 * Đ xanh / CĐ đỏ cho môn nhận xét; "–" mờ khi chưa có điểm; "Miễn" khi được miễn.
 */
export function ScoreCell({
  value,
  lowThreshold = 5,
  dangerThreshold = 3.5,
  highThreshold = 8,
  bold,
  exempt,
  emptyLabel = '–',
  className,
  ...rest
}: ScoreCellProps) {
  if (exempt) {
    return (
      <span className={cn('text-xs text-fg-subtle italic', className)} title="Được miễn học môn này" {...rest}>
        Miễn
      </span>
    );
  }
  if (value === null || value === undefined || (typeof value === 'number' && Number.isNaN(value))) {
    return (
      <span className={cn('text-fg-subtle', className)} aria-label="Chưa có điểm" {...rest}>
        {emptyLabel}
      </span>
    );
  }
  if (typeof value === 'string') {
    return (
      <span
        className={cn('font-medium', value === 'D' ? 'text-success-700 dark:text-success-200' : 'text-danger-600', bold && 'font-semibold', className)}
        title={value === 'D' ? 'Đạt' : 'Chưa đạt'}
        {...rest}
      >
        {COMMENT_LABEL[value]}
      </span>
    );
  }
  const danger = value < dangerThreshold;
  const low = value < lowThreshold;
  const high = highThreshold !== null && value >= highThreshold;
  return (
    <span
      className={cn(
        'tabular-nums',
        low && 'text-danger-600 font-semibold',
        danger && 'underline decoration-danger-400 decoration-2 underline-offset-2',
        !low && high && 'text-success-700 dark:text-success-200',
        bold && 'font-semibold',
        className,
      )}
      data-low={low || undefined}
      {...rest}
    >
      {formatScore(value)}
    </span>
  );
}
