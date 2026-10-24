import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';

/** Lỗi nghiệp vụ có mã HTTP, trả về dạng { error: { code, message, details } } */
export class HttpError extends Error {
  constructor(
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const notFound = (what = 'Dữ liệu') => new HttpError(404, 'not_found', `${what} không tồn tại`);
export const badRequest = (message: string, details?: unknown) => new HttpError(400, 'bad_request', message, details);
export const conflict = (message: string, details?: unknown) => new HttpError(409, 'conflict', message, details);
export const unauthorized = (message = 'Cần đăng nhập') => new HttpError(401, 'unauthorized', message);

export function errorHandler(err: unknown, c: Context) {
  if (err instanceof HttpError) {
    return c.json({ error: { code: err.code, message: err.message, details: err.details } }, err.status);
  }
  if (err instanceof ZodError) {
    return c.json(
      {
        error: {
          code: 'validation',
          message: 'Dữ liệu không hợp lệ',
          details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      },
      400,
    );
  }
  const anyErr = err as { code?: string; message?: string };
  if (typeof anyErr?.code === 'string' && anyErr.code.startsWith('SQLITE_CONSTRAINT')) {
    return c.json({ error: { code: 'conflict', message: 'Dữ liệu bị trùng hoặc vi phạm ràng buộc', details: anyErr.message } }, 409);
  }
  console.error(err);
  return c.json({ error: { code: 'internal', message: 'Lỗi hệ thống' } }, 500);
}

/** Dùng cho @hono/zod-validator: trả lỗi validation thống nhất */
type IssueLike = { path: ReadonlyArray<PropertyKey>; message: string };
export function zodHook(result: { success: boolean; error?: { issues: ReadonlyArray<IssueLike> } }, c: Context) {
  if (!result.success && result.error) {
    return c.json(
      {
        error: {
          code: 'validation',
          message: 'Dữ liệu không hợp lệ',
          details: result.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
        },
      },
      400,
    );
  }
  return undefined;
}
