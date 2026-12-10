/** Thời điểm hiện tại ISO 8601 (UTC) */
export const nowIso = () => new Date().toISOString();

/** Ngày hôm nay theo giờ Việt Nam dạng YYYY-MM-DD */
export function todayVN(d = new Date()): string {
  const vn = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

export function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function toInt(v: string | undefined, fallback?: number): number | undefined {
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isInteger(n) ? n : fallback;
}

/** Chuẩn hoá SĐT Việt Nam về dạng 0xxxxxxxxx; trả '' nếu không hợp lệ */
export function normalizePhoneVN(raw: string): string {
  const s = (raw ?? '').replace(/[\s.\-()]/g, '');
  if (/^0\d{9}$/.test(s)) return s;
  if (/^\+?84\d{9}$/.test(s)) return '0' + s.replace(/^\+?84/, '');
  return '';
}

/** SĐT dạng quốc tế cho Zalo (84xxxxxxxxx) */
export function phoneToZaloFormat(raw: string): string {
  const n = normalizePhoneVN(raw);
  return n ? '84' + n.slice(1) : '';
}

/** Bỏ dấu tiếng Việt, chữ thường – dùng để tìm kiếm */
export function removeDiacritics(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}
