import type { Context } from 'hono';
import { z } from 'zod';
import { notFound } from './errors';
import { toInt } from './util';

type SomeType = z.core.SomeType;
type StripDefault<T extends SomeType> = T extends z.ZodDefault<infer U extends SomeType> ? U : T;
type OptionalField<T extends SomeType> = T extends z.ZodOptional<SomeType> ? T : z.ZodOptional<StripDefault<T>>;
export type PartialInputShape<S extends z.ZodRawShape> = { [K in keyof S]: S[K] extends SomeType ? OptionalField<S[K]> : never };

/**
 * Schema "cập nhật từng phần" từ một schema nhập liệu.
 * Lưu ý: `.partial()` của zod 4 vẫn áp dụng `.default()` cho khoá bị thiếu (vd `schoolName: ''`),
 * nên dùng cho PUT sẽ xoá dữ liệu cũ. Hàm này bỏ `.default()` để khoá thiếu thực sự là `undefined`
 * (drizzle bỏ qua `undefined` trong `set`).
 */
export function partialInput<S extends z.ZodRawShape>(schema: z.ZodObject<S>): z.ZodObject<PartialInputShape<S>> {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(schema.shape)) {
    const inner = (field instanceof z.ZodDefault ? field.unwrap() : field) as z.ZodType;
    shape[key] = inner instanceof z.ZodOptional ? inner : inner.optional();
  }
  return z.object(shape) as unknown as z.ZodObject<PartialInputShape<S>>;
}

/** Đọc id nguyên dương từ tham số đường dẫn; sai định dạng → 404 (coi như không tồn tại) */
export function idParam(c: Context, name: string, what = 'Dữ liệu'): number {
  const n = toInt(c.req.param(name));
  if (n === undefined || n <= 0) throw notFound(what);
  return n;
}

/** Cờ truy vấn kiểu `?force=1` / `?force=true` */
export function queryFlag(c: Context, name: string): boolean {
  const v = c.req.query(name);
  return v === '1' || v === 'true' || v === 'yes';
}
