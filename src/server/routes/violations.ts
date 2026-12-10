/**
 * Route: danh mục lỗi, vi phạm – kỷ luật (TT19/2025), tổng hợp kỷ luật/thi đua, khen thưởng.
 * Xem docs/DESIGN.md mục 2.9 và 4.
 */
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppContext } from '../context';
import { violationTypes } from '../db/schema';
import {
  commendationInputSchema,
  dateStr,
  measureSchema,
  severitySchema,
  violationBulkInputSchema,
  violationInputSchema,
  violationTypeInputSchema,
} from '../../shared/schemas';
import { weekRange } from '../../shared/dates';
import { badRequest, zodHook } from '../lib/errors';
import { toInt, todayVN } from '../lib/util';
import { idParam, partialInput } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { toCommendation, toViolationType } from '../services/mappers';
import { toViolation } from '../services/results';
import { requireStudentRow } from '../services/students';
import {
  applyDefaultViolationTypesScoped,
  deleteViolation,
  disciplineSummary,
  insertViolationType,
  insertViolations,
  listViolationTypesForClass,
  listViolationsWithStudent,
  requireStudentsInClass,
  requireViolationRow,
  requireViolationTypeRow,
  suggestMeasureForStudent,
  updateViolation,
  updateViolationType,
} from '../services/violations';
import {
  deleteCommendation,
  insertCommendation,
  listCommendations,
  requireCommendationRow,
  resolveCommendationPoints,
  updateCommendation,
} from '../services/commendations';

const violationTypeUpdateSchema = partialInput(violationTypeInputSchema);
const violationUpdateSchema = partialInput(violationInputSchema);
const commendationUpdateSchema = partialInput(commendationInputSchema);
const applyDefaultsSchema = z.object({ classId: z.number().int().positive().nullable().optional() });
const suggestMeasureSchema = z.object({
  studentId: z.number().int().positive(),
  severity: severitySchema,
  date: dateStr,
  /** vi phạm đang sửa – bỏ qua khi xét lịch sử */
  excludeId: z.number().int().positive().optional(),
});
const measureFilterSchema = z.union([measureSchema, z.literal('none')]);

// ---------- Tiện ích đọc tham số ----------

/** Tham số ngày YYYY-MM-DD tuỳ chọn; sai định dạng → 400 */
function dateQuery(c: Context, name: string): string | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = dateStr.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} phải có dạng YYYY-MM-DD`, { [name]: v });
  return r.data;
}

/** Tham số số nguyên dương tuỳ chọn; sai → 400 */
function idQuery(c: Context, name: string): number | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const n = toInt(v);
  if (n === undefined || n <= 0) throw badRequest(`Tham số ${name} không hợp lệ`, { [name]: v });
  return n;
}

/** Tham số liệt kê tuỳ chọn; sai → 400 */
function enumQuery<T extends z.ZodType>(c: Context, name: string, schema: T): z.infer<T> | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = schema.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} không hợp lệ`, { [name]: v });
  return r.data as z.infer<T>;
}

/** Khoảng [from, to] từ query; thiếu → tuần hiện tại (hoặc tuần chứa mốc còn lại); from > to → 400 */
function dateRangeQuery(c: Context, fallback: { from: string; to: string }): { from: string; to: string } {
  const from = dateQuery(c, 'from') ?? fallback.from;
  const to = dateQuery(c, 'to') ?? fallback.to;
  if (from > to) throw badRequest('Tham số from phải không lớn hơn to', { from, to });
  return { from, to };
}

/** Body JSON thô (để quyết định schema trước khi validate); body rỗng → {}; JSON hỏng → 400 */
async function readJsonBody(c: Context): Promise<unknown> {
  const text = await c.req.text();
  if (!text.trim()) return {};
  try {
    return (JSON.parse(text) as unknown) ?? {};
  } catch {
    throw badRequest('Nội dung JSON không hợp lệ');
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function violationRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  // ---------- Danh mục lỗi ----------

  /** ?classId= → bộ dùng chung + của lớp; không có classId → chỉ bộ dùng chung */
  r.get('/violation-types', (c) => {
    const classId = idQuery(c, 'classId') ?? null;
    if (classId !== null) requireClassRow(ctx.db, classId);
    return c.json(listViolationTypesForClass(ctx.db, classId));
  });

  r.post('/violation-types', zValidator('json', violationTypeInputSchema, zodHook), (c) => {
    const row = ctx.db.transaction((tx) => insertViolationType(tx, c.req.valid('json')));
    return c.json(toViolationType(row), 201);
  });

  /** body { classId?: number | null } – null/thiếu = bộ dùng chung; idempotent theo mã */
  r.post('/violation-types/apply-defaults', async (c) => {
    const body = applyDefaultsSchema.parse(await readJsonBody(c));
    const classId = body.classId ?? null;
    if (classId !== null) requireClassRow(ctx.db, classId);
    return c.json(ctx.db.transaction((tx) => applyDefaultViolationTypesScoped(tx, classId)));
  });

  r.put('/violation-types/:id', zValidator('json', violationTypeUpdateSchema, zodHook), (c) => {
    const existing = requireViolationTypeRow(ctx.db, idParam(c, 'id', 'Loại lỗi'));
    const row = ctx.db.transaction((tx) => updateViolationType(tx, existing, c.req.valid('json')));
    return c.json(toViolationType(row));
  });

  /** FK violations.type_id ON DELETE SET NULL → vi phạm đã ghi vẫn giữ nguyên (mất liên kết loại lỗi) */
  r.delete('/violation-types/:id', (c) => {
    const existing = requireViolationTypeRow(ctx.db, idParam(c, 'id', 'Loại lỗi'));
    ctx.db.delete(violationTypes).where(eq(violationTypes.id, existing.id)).run();
    return c.json({ ok: true, id: existing.id });
  });

  // ---------- Vi phạm ----------

  r.get('/classes/:classId/violations', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(
      listViolationsWithStudent(ctx.db, cls.id, {
        from: dateQuery(c, 'from'),
        to: dateQuery(c, 'to'),
        studentId: idQuery(c, 'studentId'),
        severity: enumQuery(c, 'severity', severitySchema),
        measure: enumQuery(c, 'measure', measureFilterSchema),
        q: c.req.query('q') || undefined,
      }),
    );
  });

  /** Body có `studentIds` → ghi hàng loạt (trả Violation[]); ngược lại một học sinh (trả Violation) */
  r.post('/classes/:classId/violations', async (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const raw = await readJsonBody(c);
    if (isRecord(raw) && 'studentIds' in raw) {
      const { studentIds, ...input } = violationBulkInputSchema.parse(raw);
      const rows = ctx.db.transaction((tx) => insertViolations(tx, cls.id, studentIds, input));
      return c.json(rows.map(toViolation), 201);
    }
    const { studentId, ...input } = violationInputSchema.parse(raw);
    const rows = ctx.db.transaction((tx) => insertViolations(tx, cls.id, [studentId], input));
    return c.json(toViolation(rows[0]!), 201);
  });

  /** Gợi ý biện pháp kỷ luật theo TT19/2025 Điều 15 (leo thang từ lịch sử biện pháp của học sinh, 365 ngày) */
  r.post('/classes/:classId/violations/suggest-measure', zValidator('json', suggestMeasureSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const body = c.req.valid('json');
    requireStudentsInClass(ctx.db, cls.id, [body.studentId]);
    return c.json(suggestMeasureForStudent(ctx.db, body));
  });

  r.put('/violations/:id', zValidator('json', violationUpdateSchema, zodHook), (c) => {
    const existing = requireViolationRow(ctx.db, idParam(c, 'id', 'Vi phạm'));
    const student = requireStudentRow(ctx.db, existing.studentId);
    const row = ctx.db.transaction((tx) => updateViolation(tx, existing, student.classId, c.req.valid('json')));
    return c.json(toViolation(row));
  });

  r.delete('/violations/:id', (c) => {
    const existing = requireViolationRow(ctx.db, idParam(c, 'id', 'Vi phạm'));
    deleteViolation(ctx.db, existing.id);
    return c.json({ ok: true, id: existing.id });
  });

  /** Mặc định from/to = tuần hiện tại (giờ VN, weekStartsOn theo cài đặt thi đua) */
  r.get('/classes/:classId/discipline/summary', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const thiDua = ctx.settings.thiDua();
    const anchor = dateQuery(c, 'from') ?? dateQuery(c, 'to') ?? todayVN(ctx.now());
    const range = dateRangeQuery(c, weekRange(anchor, thiDua.weekStartsOn));
    return c.json(disciplineSummary(ctx.db, cls.id, range.from, range.to, thiDua));
  });

  // ---------- Khen thưởng ----------

  r.get('/classes/:classId/commendations', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(
      listCommendations(ctx.db, cls.id, {
        studentId: idQuery(c, 'studentId'),
        from: dateQuery(c, 'from'),
        to: dateQuery(c, 'to'),
      }),
    );
  });

  /** Không gửi `points` → điểm cộng mặc định theo hình thức (DEFAULT_COMMENDATION_POINTS) */
  r.post('/classes/:classId/commendations', async (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const raw = await readJsonBody(c);
    const body = commendationInputSchema.parse(raw);
    const points = resolveCommendationPoints(body.kind, isRecord(raw) && 'points' in raw ? body.points : undefined);
    const row = ctx.db.transaction((tx) => insertCommendation(tx, cls.id, { ...body, points }));
    return c.json(toCommendation(row), 201);
  });

  r.put('/commendations/:id', zValidator('json', commendationUpdateSchema, zodHook), (c) => {
    const existing = requireCommendationRow(ctx.db, idParam(c, 'id', 'Khen thưởng'));
    const student = requireStudentRow(ctx.db, existing.studentId);
    const row = ctx.db.transaction((tx) => updateCommendation(tx, existing, student.classId, c.req.valid('json')));
    return c.json(toCommendation(row));
  });

  r.delete('/commendations/:id', (c) => {
    const existing = requireCommendationRow(ctx.db, idParam(c, 'id', 'Khen thưởng'));
    deleteCommendation(ctx.db, existing.id);
    return c.json({ ok: true, id: existing.id });
  });

  return r;
}
