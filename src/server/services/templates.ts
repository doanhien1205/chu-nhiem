import type { ClassInfo, Guardian, Student } from '../../shared/types';
import { formatDateVN } from '../../shared/dates';

/**
 * Kết xuất mẫu tin nhắn: thay {{ten}} bằng giá trị trong context.
 * Placeholder không có giá trị → thay bằng chuỗi rỗng; khoảng trắng thừa được gọn lại.
 */
export function renderTemplate(body: string, context: Record<string, string | number | null | undefined>): string {
  const out = body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) => {
    const v = context[key];
    return v === null || v === undefined ? '' : String(v);
  });
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
    .join('\n')
    .trim();
}

/** Liệt kê các placeholder xuất hiện trong mẫu */
export function templatePlaceholders(body: string): string[] {
  const keys = new Set<string>();
  for (const m of body.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)) keys.add(m[1]!);
  return [...keys];
}

export interface TemplateContextArgs {
  classInfo: ClassInfo;
  student: Pick<Student, 'fullName' | 'code'>;
  guardian?: Pick<Guardian, 'name' | 'relation'> | null;
  /** ngày liên quan (YYYY-MM-DD); mặc định hôm nay */
  date?: string;
  semester?: 1 | 2;
  extra?: Record<string, string | number | null | undefined>;
}

/** Xưng hô phụ huynh theo quan hệ */
function guardianSalutation(g: TemplateContextArgs['guardian']): string {
  if (!g) return 'Quý phụ huynh';
  const rel: Record<string, string> = { bo: 'anh', me: 'chị', ong: 'ông', ba: 'bà', nguoi_giam_ho: 'anh/chị', khac: 'anh/chị' };
  const prefix = rel[g.relation] ?? 'anh/chị';
  return g.name ? `${prefix} ${g.name}` : 'Quý phụ huynh';
}

/** Dựng context chuẩn cho mọi mẫu tin (các khoá xem TEMPLATE_PLACEHOLDERS trong shared/constants) */
export function buildTemplateContext(args: TemplateContextArgs): Record<string, string> {
  const { classInfo, student, guardian, extra } = args;
  const date = args.date ?? new Date().toISOString().slice(0, 10);
  const base: Record<string, string> = {
    ten_hs: student.fullName,
    ma_hs: student.code,
    ten_ph: guardianSalutation(guardian),
    lop: classInfo.name,
    truong: classInfo.schoolName,
    nam_hoc: classInfo.schoolYear,
    hoc_ki: args.semester === 2 ? 'học kì II' : args.semester === 1 ? 'học kì I' : '',
    gvcn: classInfo.teacherName,
    sdt_gvcn: classInfo.teacherPhone,
    ngay: formatDateVN(date),
  };
  for (const [k, v] of Object.entries(extra ?? {})) {
    if (v !== null && v !== undefined) base[k] = String(v);
  }
  return base;
}

/** Deep link mở hội thoại Zalo với một số điện thoại (Zalo cá nhân) */
export function zaloDeepLink(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  return `https://zalo.me/${digits.startsWith('84') ? digits : digits.replace(/^0/, '84')}`;
}
