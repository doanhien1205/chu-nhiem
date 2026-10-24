/**
 * Tiện ích nhỏ dùng chung trong engine (không phụ thuộc DB/React).
 */
import { formatScore } from '../shared/labels';
import type { CommentLevel } from '../shared/types';

/**
 * So sánh họ tên kiểu Việt Nam: theo tên (từ cuối) trước, rồi đến họ tên đầy đủ.
 * Dùng Intl collation 'vi' để sắp xếp đúng dấu tiếng Việt.
 */
export function compareVietnameseNames(a: string, b: string): number {
  const ga = givenName(a);
  const gb = givenName(b);
  const c = ga.localeCompare(gb, 'vi', { sensitivity: 'base' });
  if (c !== 0) return c;
  return a.trim().localeCompare(b.trim(), 'vi', { sensitivity: 'base' });
}

/** Tên riêng (từ cuối cùng) của họ tên. */
export function givenName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1] ?? '';
}

/** Hiển thị điểm hoặc Đ/CĐ: 4.5 → "4,5"; 'CD' → "CĐ"; null → "—". */
export function formatValue(v: number | CommentLevel | null | undefined): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'number') return formatScore(v);
  return v === 'D' ? 'Đ' : 'CĐ';
}

/** Nối danh sách tên bằng dấu phẩy. */
export function joinNames(names: ReadonlyArray<string>): string {
  return names.join(', ');
}
