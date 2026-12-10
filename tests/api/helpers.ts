import type { Hono } from 'hono';
import { createApp } from '../../src/server/app';
import type { AppContext } from '../../src/server/context';
import { defaultSemesterDates } from '../../src/shared/dates';
import type { ClassInfo, StudentWithGuardians } from '../../src/shared/types';

export interface TestApp {
  app: Hono;
  ctx: AppContext;
  request: (path: string, init?: RequestInit) => Promise<Response>;
}

/** App với DB :memory:, không mật khẩu, không phụ thuộc .env */
export function makeTestApp(): TestApp {
  const { app, ctx } = createApp({
    databasePath: ':memory:',
    quiet: true,
    config: { appPassword: '', nodeEnv: 'test', databasePath: ':memory:' },
  });
  return { app, ctx, request: async (path, init) => app.request(path, init) };
}

export async function json<T = unknown>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

export function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export const TEST_SCHOOL_YEAR = '2026-2027';

export function testClassInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: '7A',
    grade: 7,
    schoolYear: TEST_SCHOOL_YEAR,
    schoolName: 'THCS Thử Nghiệm',
    teacherName: 'Cô Giáo',
    ...defaultSemesterDates(TEST_SCHOOL_YEAR),
    ...overrides,
  };
}

/** Tạo lớp 7A năm 2026-2027 (có bộ môn + danh mục lỗi mặc định) */
export async function createTestClass(app: Hono, overrides: Record<string, unknown> = {}): Promise<ClassInfo> {
  const res = await app.request('/api/classes', jsonInit('POST', testClassInput(overrides)));
  if (res.status !== 201) throw new Error(`createTestClass thất bại: ${res.status} ${await res.text()}`);
  return json<ClassInfo>(res);
}

export async function createTestStudent(
  app: Hono,
  classId: number,
  overrides: Record<string, unknown> = {},
): Promise<StudentWithGuardians> {
  const res = await app.request(`/api/classes/${classId}/students`, jsonInit('POST', { fullName: 'Nguyễn Văn An', ...overrides }));
  if (res.status !== 201) throw new Error(`createTestStudent thất bại: ${res.status} ${await res.text()}`);
  return json<StudentWithGuardians>(res);
}

/** Gửi multipart với một tệp .xlsx ở trường `file` */
export function multipartXlsx(buffer: Buffer | Uint8Array, filename = 'upload.xlsx', field = 'file'): RequestInit {
  const fd = new FormData();
  fd.append(field, new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
  return { method: 'POST', body: fd };
}
