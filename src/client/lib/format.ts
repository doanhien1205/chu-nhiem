import { format, isValid, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';

type DateLike = string | Date | null | undefined;

/** Chuyển chuỗi ISO ('YYYY-MM-DD' hoặc ISO 8601) / Date → Date hợp lệ, hoặc null. */
export function parseDate(input: DateLike): Date | null {
  if (input === null || input === undefined || input === '') return null;
  const d = typeof input === 'string' ? parseISO(input) : input;
  return isValid(d) ? d : null;
}

/** dd/MM/yyyy – trả '' khi không có ngày. */
export function formatDate(input: DateLike, pattern = 'dd/MM/yyyy'): string {
  const d = parseDate(input);
  return d ? format(d, pattern, { locale: vi }) : '';
}

/** dd/MM/yyyy HH:mm */
export function formatDateTime(input: DateLike): string {
  return formatDate(input, 'dd/MM/yyyy HH:mm');
}

/** dd/MM (dùng cho header bảng điểm danh) */
export function formatDayMonth(input: DateLike): string {
  return formatDate(input, 'dd/MM');
}

/** "Thứ Hai, 24/10/2026" */
export function formatWeekdayDate(input: DateLike): string {
  const d = parseDate(input);
  if (!d) return '';
  const weekday = format(d, 'EEEE', { locale: vi });
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${format(d, 'dd/MM/yyyy')}`;
}

/** Date → 'YYYY-MM-DD' theo giờ địa phương (không lệch múi giờ như toISOString). */
export function toISODate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Ngày hôm nay dạng 'YYYY-MM-DD'. */
export function todayISO(): string {
  return toISODate(new Date());
}

/** Cộng/trừ số ngày trên chuỗi ISO. */
export function addDaysISO(iso: string, days: number): string {
  const d = parseDate(iso) ?? new Date();
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Chuẩn hoá SĐT về dạng 0xxxxxxxxx (bỏ khoảng trắng, +84 → 0). */
export function normalizePhone(raw: string | null | undefined): string {
  if (!raw) return '';
  let s = raw.replace(/[\s.\-()]/g, '');
  if (s.startsWith('+84')) s = `0${s.slice(3)}`;
  else if (s.startsWith('84') && s.length === 11) s = `0${s.slice(2)}`;
  return s;
}

/** 0912345678 → "0912 345 678"; chuỗi không hợp lệ giữ nguyên. */
export function formatPhone(raw: string | null | undefined): string {
  const s = normalizePhone(raw);
  if (/^0\d{9}$/.test(s)) return `${s.slice(0, 4)} ${s.slice(4, 7)} ${s.slice(7)}`;
  return raw ?? '';
}

/** Định dạng số kiểu Việt Nam: 1234.5 → "1.234,5" */
export function formatNumber(v: number | null | undefined, maxFractionDigits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: maxFractionDigits }).format(v);
}

/** Phần trăm: 0.456 → "45,6%" */
export function formatPercent(ratio: number | null | undefined, digits = 1): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '';
  return `${formatNumber(ratio * 100, digits)}%`;
}

/** Chuỗi điểm người dùng gõ ("7,5", "7.5", " 8 ") → số hoặc null khi rỗng/không hợp lệ. */
export function parseScoreInput(raw: string): number | null {
  const s = raw.trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Viết hoa chữ cái đầu. */
export function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** Lấy chữ cái đầu của tên để làm avatar (vd "Nguyễn Văn An" → "A"). */
export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const last = parts[parts.length - 1];
  return last ? last.charAt(0).toUpperCase() : '?';
}

/** Chuỗi so sánh không dấu (tìm kiếm tiếng Việt). */
export function stripDiacritics(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** So khớp tìm kiếm không dấu, không phân biệt hoa thường. */
export function matchesSearch(haystack: string, needle: string): boolean {
  const n = stripDiacritics(needle.trim());
  if (!n) return true;
  return stripDiacritics(haystack).includes(n);
}

/** So sánh tên học sinh theo thứ tự Việt Nam (tên trước, rồi họ đệm). */
export function compareVietnameseNames(a: string, b: string): number {
  const pa = a.trim().split(/\s+/);
  const pb = b.trim().split(/\s+/);
  const la = pa[pa.length - 1] ?? '';
  const lb = pb[pb.length - 1] ?? '';
  const byFirst = la.localeCompare(lb, 'vi');
  if (byFirst !== 0) return byFirst;
  return a.localeCompare(b, 'vi');
}
