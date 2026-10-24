import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, count, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import type { AppContext } from '../context';
import { scoreRecords, subjects } from '../db/schema';
import { subjectInputSchema } from '../../shared/schemas';
import { HttpError, conflict, notFound, zodHook } from '../lib/errors';
import { idParam, partialInput, queryFlag } from '../lib/validation';
import type { DbOrTx } from '../lib/db';
import { toSubject } from '../services/mappers';
import { requireClassRow } from '../services/classes';
import { applyDefaultSubjects, defaultTxCount, listSubjects } from '../services/defaults';

const updateSchema = partialInput(subjectInputSchema);
const applyDefaultsSchema = z.object({ grade: z.number().int().min(6).max(9).optional() });

function requireSubjectRow(db: DbOrTx, id: number) {
  const row = db.select().from(subjects).where(eq(subjects.id, id)).get();
  if (!row) throw notFound('Môn học');
  return row;
}

function assertCodeAvailable(db: DbOrTx, classId: number, code: string, exceptId?: number): void {
  const where =
    exceptId === undefined
      ? and(eq(subjects.classId, classId), eq(subjects.code, code))
      : and(eq(subjects.classId, classId), eq(subjects.code, code), ne(subjects.id, exceptId));
  const dup = db.select({ id: subjects.id }).from(subjects).where(where).get();
  if (dup) throw conflict(`Mã môn "${code}" đã tồn tại trong lớp`, { code, subjectId: dup.id });
}

export function subjectRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  r.get('/classes/:classId/subjects', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(listSubjects(ctx.db, cls.id));
  });

  r.post('/classes/:classId/subjects', zValidator('json', subjectInputSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const body = c.req.valid('json');
    const row = ctx.db.transaction((tx) => {
      assertCodeAvailable(tx, cls.id, body.code);
      const maxOrder = tx.select({ n: count() }).from(subjects).where(eq(subjects.classId, cls.id)).get()?.n ?? 0;
      return tx
        .insert(subjects)
        .values({
          classId: cls.id,
          code: body.code,
          name: body.name,
          shortName: body.shortName,
          kind: body.kind,
          periodsPerYear: body.periodsPerYear,
          txCount: body.txCount ?? defaultTxCount(body.kind, body.periodsPerYear),
          groupCode: body.groupCode,
          teacherName: body.teacherName,
          sortOrder: body.sortOrder ?? maxOrder + 1,
          isActive: body.isActive,
        })
        .returning()
        .get();
    });
    return c.json(toSubject(row), 201);
  });

  r.post('/classes/:classId/subjects/apply-defaults', async (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const raw: unknown = await c.req.json().catch(() => ({}));
    const body = applyDefaultsSchema.parse(raw ?? {});
    const list = ctx.db.transaction((tx) => applyDefaultSubjects(tx, cls.id, body.grade ?? cls.grade));
    return c.json(list);
  });

  r.put('/subjects/:id', zValidator('json', updateSchema, zodHook), (c) => {
    const existing = requireSubjectRow(ctx.db, idParam(c, 'id', 'Môn học'));
    const body = c.req.valid('json');
    const row = ctx.db.transaction((tx) => {
      if (body.code !== undefined && body.code !== existing.code) assertCodeAvailable(tx, existing.classId, body.code, existing.id);
      return tx.update(subjects).set(body).where(eq(subjects.id, existing.id)).returning().get();
    });
    return c.json(toSubject(row ?? existing));
  });

  r.delete('/subjects/:id', (c) => {
    const existing = requireSubjectRow(ctx.db, idParam(c, 'id', 'Môn học'));
    const scores = ctx.db.select({ n: count() }).from(scoreRecords).where(eq(scoreRecords.subjectId, existing.id)).get()?.n ?? 0;
    if (scores > 0 && !queryFlag(c, 'force')) {
      throw new HttpError(409, 'has_scores', `Môn "${existing.name}" đã có ${scores} điểm. Thêm ?force=1 để xoá cả điểm.`, { scores });
    }
    ctx.db.delete(subjects).where(eq(subjects.id, existing.id)).run(); // cascade: điểm, kiểm tra lại
    return c.json({ ok: true, id: existing.id, deletedScores: scores });
  });

  return r;
}
