import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { count, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppContext } from '../context';
import { classes } from '../db/schema';
import { classInputSchema } from '../../shared/schemas';
import { HttpError, badRequest, zodHook } from '../lib/errors';
import { nowIso } from '../lib/util';
import { idParam, partialInput } from '../lib/validation';
import { toClassInfo } from '../services/mappers';
import { getCurrentClassRow, listClasses, requireClassRow, semesterDatesValid } from '../services/classes';
import { applyDefaultSubjects, applyDefaultViolationTypes } from '../services/defaults';

const createSchema = classInputSchema.extend({
  /** tự tạo bộ môn mặc định theo khối + danh mục lỗi mặc định (mặc định true) */
  withDefaults: z.boolean().default(true),
});
const updateSchema = partialInput(classInputSchema);

function assertSemesterDates(d: { hk1Start: string; hk1End: string; hk2Start: string; hk2End: string }): void {
  if (!semesterDatesValid(d)) {
    throw badRequest('Mốc học kì không hợp lệ: cần hk1Start < hk1End < hk2Start < hk2End', {
      hk1Start: d.hk1Start,
      hk1End: d.hk1End,
      hk2Start: d.hk2Start,
      hk2End: d.hk2End,
    });
  }
}

export function classRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  r.get('/classes', (c) => c.json(listClasses(ctx.db)));

  r.post('/classes', zValidator('json', createSchema, zodHook), (c) => {
    const { withDefaults, ...body } = c.req.valid('json');
    assertSemesterDates(body);
    const row = ctx.db.transaction((tx) => {
      const total = tx.select({ n: count() }).from(classes).get()?.n ?? 0;
      const now = nowIso();
      const inserted = tx
        .insert(classes)
        .values({ ...body, isCurrent: total === 0, createdAt: now, updatedAt: now })
        .returning()
        .get();
      if (withDefaults) {
        applyDefaultSubjects(tx, inserted.id, inserted.grade);
        applyDefaultViolationTypes(tx, inserted.id);
      }
      return inserted;
    });
    return c.json(toClassInfo(row), 201);
  });

  // Phải đăng ký trước '/classes/:id'
  r.get('/classes/current', (c) => {
    const row = getCurrentClassRow(ctx.db);
    if (!row) throw new HttpError(404, 'no_class', 'Chưa có lớp nào. Hãy tạo lớp chủ nhiệm trước.');
    return c.json(toClassInfo(row));
  });

  r.get('/classes/:id', (c) => c.json(toClassInfo(requireClassRow(ctx.db, idParam(c, 'id', 'Lớp')))));

  r.put('/classes/:id', zValidator('json', updateSchema, zodHook), (c) => {
    const existing = requireClassRow(ctx.db, idParam(c, 'id', 'Lớp'));
    const body = c.req.valid('json');
    assertSemesterDates({
      hk1Start: body.hk1Start ?? existing.hk1Start,
      hk1End: body.hk1End ?? existing.hk1End,
      hk2Start: body.hk2Start ?? existing.hk2Start,
      hk2End: body.hk2End ?? existing.hk2End,
    });
    const row = ctx.db
      .update(classes)
      .set({ ...body, updatedAt: nowIso() })
      .where(eq(classes.id, existing.id))
      .returning()
      .get();
    return c.json(toClassInfo(row ?? existing));
  });

  r.delete('/classes/:id', (c) => {
    const existing = requireClassRow(ctx.db, idParam(c, 'id', 'Lớp'));
    ctx.db.transaction((tx) => {
      tx.delete(classes).where(eq(classes.id, existing.id)).run(); // cascade: học sinh, môn, điểm, ...
      if (existing.isCurrent) {
        // chuyển cờ "lớp hiện tại" sang lớp còn lại gần đây nhất (nếu có)
        const next = tx.select().from(classes).orderBy(desc(classes.updatedAt), desc(classes.id)).get();
        if (next) tx.update(classes).set({ isCurrent: true }).where(eq(classes.id, next.id)).run();
      }
    });
    return c.json({ ok: true, id: existing.id });
  });

  r.post('/classes/:id/current', (c) => {
    const existing = requireClassRow(ctx.db, idParam(c, 'id', 'Lớp'));
    const row = ctx.db.transaction((tx) => {
      tx.update(classes).set({ isCurrent: false }).where(eq(classes.isCurrent, true)).run();
      return tx.update(classes).set({ isCurrent: true, updatedAt: nowIso() }).where(eq(classes.id, existing.id)).returning().get();
    });
    return c.json(toClassInfo(row ?? existing));
  });

  return r;
}
