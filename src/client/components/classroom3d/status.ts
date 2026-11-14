/** Ngữ nghĩa trạng thái chung cho sơ đồ 3D và 2D (không phụ thuộc three.js). */
import type { Occupant } from './types';

export const isAbsent = (o: Occupant | undefined): boolean => o?.status === 'absent_excused' || o?.status === 'absent_unexcused';

/** Nhãn hiển thị trên đầu nhân vật / trong ô: nhân vật mờ (ẩn danh) chỉ hiện nhãn ngắn */
export function occupantShortLabel(o: Occupant): string {
  return o.shortLabel ?? o.label;
}

/** Nội dung tooltip: tên đầy đủ (trừ nhân vật ẩn danh) + ĐTB nếu có */
export function occupantTooltip(o: Occupant, mode: 'teacher' | 'parent'): string {
  const name = o.muted && mode === 'parent' ? occupantShortLabel(o) : o.label;
  const parts = [name];
  if (o.status === 'absent_excused') parts.push('vắng có phép');
  else if (o.status === 'absent_unexcused') parts.push('vắng không phép');
  if (o.averageScore !== null && o.averageScore !== undefined) parts.push(`ĐTB ${o.averageScore.toFixed(1).replace('.', ',')}`);
  return parts.join(' · ');
}
