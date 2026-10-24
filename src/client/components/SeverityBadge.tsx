import type { Severity } from '../../shared/types';
import { SEVERITY_LABEL, SEVERITY_SHORT_LABEL } from '../../shared/labels';
import { Badge, type BadgeTone, type BadgeVariant } from './ui/Badge';

export const SEVERITY_TONE: Record<Severity, BadgeTone> = { nhe: 'info', vua: 'warning', nang: 'danger' };

export interface SeverityBadgeProps {
  severity: Severity | null | undefined;
  /** Nhãn ngắn "Mức 1/2/3" (mặc định) hay nhãn đầy đủ theo TT19/2025 */
  full?: boolean;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  className?: string;
}

/** Mức độ vi phạm (TT19/2025): Mức 1 (xanh) / Mức 2 (vàng) / Mức 3 (đỏ). */
export function SeverityBadge({ severity, full, variant = 'soft', size = 'md', className }: SeverityBadgeProps) {
  if (!severity) {
    return (
      <Badge tone="neutral" variant="outline" size={size} className={className}>
        —
      </Badge>
    );
  }
  return (
    <Badge tone={SEVERITY_TONE[severity]} variant={variant} size={size} className={className} title={SEVERITY_LABEL[severity]} dot>
      {full ? SEVERITY_LABEL[severity] : SEVERITY_SHORT_LABEL[severity]}
    </Badge>
  );
}
