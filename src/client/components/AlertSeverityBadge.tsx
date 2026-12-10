import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import type { AlertSeverity } from '../../shared/types';
import { ALERT_SEVERITY_LABEL } from '../../shared/labels';
import { Badge, type BadgeTone, type BadgeVariant } from './ui/Badge';

export const ALERT_SEVERITY_TONE: Record<AlertSeverity, BadgeTone> = { info: 'info', warning: 'warning', danger: 'danger' };
export const ALERT_SEVERITY_ORDER: AlertSeverity[] = ['danger', 'warning', 'info'];

const icons = { info: <Info />, warning: <TriangleAlert />, danger: <CircleAlert /> } as const;

export interface AlertSeverityBadgeProps {
  severity: AlertSeverity;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  /** Chỉ hiện icon (có title) */
  iconOnly?: boolean;
  className?: string;
}

/** Mức cảnh báo: Lưu ý (xanh ngọc) / Cảnh báo (vàng) / Nguy cơ cao (đỏ). */
export function AlertSeverityBadge({ severity, variant = 'soft', size = 'md', iconOnly, className }: AlertSeverityBadgeProps) {
  const label = ALERT_SEVERITY_LABEL[severity];
  return (
    <Badge tone={ALERT_SEVERITY_TONE[severity]} variant={variant} size={size} icon={icons[severity]} className={className} title={label} aria-label={label}>
      {!iconOnly && label}
    </Badge>
  );
}
