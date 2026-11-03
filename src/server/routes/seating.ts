/**
 * Route: sơ đồ chỗ ngồi & lớp phủ trạng thái cho lớp học 3D. Xem docs/DESIGN.md mục 9.1.
 * Mọi thay đổi chỗ ngồi (gán, đổi, tự xếp, PUT seats) ghi activity_log tường minh (entity `seating`) và đặt
 * `activityLogged` để middleware chung không ghi trùng; các thao tác khác (tạo/xoá/kích hoạt/nhân bản) do middleware ghi.
 */
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, desc, eq, ne } from 'drizzle-orm';
import type { AppContext } from '../context';
import { seatingLayouts, students } from '../db/schema';
import { autoArrangeSchema, dateStr, seatAssignSchema, seatSwapSchema, seatingLayoutInputSchema, seatingLayoutUpdateSchema } from '../../shared/schemas';
import type { Seat, SeatingLayout } from '../../shared/types';
import { badRequest, zodHook } from '../lib/errors';
import { todayVN } from '../lib/util';
import { idParam } from '../lib/validation';
import { logActivity } from '../services/activity';
import { requireClassRow } from '../services/classes';
import {
  AUTO_ARRANGE_STRATEGY_LABEL,
  activateLayout,
  activeStudentsForSeating,
  assignSeat,
  autoArrange,
  buildOverlay,
  diffSeatAssignments,
  generateSeats,
  listLayouts,
  normalizeRoom,
  normalizeSeats,
  requireLayout,
  swapSeats,
} from '../services/seating';
import { requireStudentsInClass } from '../services/violations';

/** Tham số ngày YYYY-MM-DD tuỳ chọn; sai định dạng → 400 */
function dateQuery(c: Context, name: string): string | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = dateStr.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} phải có dạng YYYY-MM-DD`, { [name]: v });
  return r.data;
}

const seatedIds = (seats: ReadonlyArray<Seat>): number[] => seats.map((s) => s.studentId).filter((id): id is number => id !== null);

export function seatingRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  /** Họ tên học sinh trong lớp (cho tóm tắt nhật ký) */
  const nameLookup = (classId: number): ((id: number) => string) => {
    const map = new Map(
      ctx.db
        .select({ id: students.id, fullName: students.fullName })
        .from(students)
        .where(eq(students.classId, classId))
        .all()
        .map((s) => [s.id, s.fullName] as const),
    );
    return (id) => map.get(id) ?? `học sinh #${id}`;
  };

  const saveSeats = (layout: SeatingLayout, seats: Seat[]): SeatingLayout => {
    ctx.db
      .update(seatingLayouts)
      .set({ seats: JSON.stringify(seats), updatedAt: ctx.now().toISOString() })
      .where(eq(seatingLayouts.id, layout.id))
      .run();
    return requireLayout(ctx.db, layout.id);
  };

  const logSeating = (layout: SeatingLayout, summary: string, studentId: number | null, details: Record<string, unknown> = {}): void => {
    logActivity(ctx, { action: 'update', entity: 'seating', entityId: layout.id, classId: layout.classId, studentId, summary, details });
  };

  // ---------- Sơ đồ của lớp ----------

  r.get('/classes/:classId/seating', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(listLayouts(ctx.db, cls.id));
  });

  /** ?date= mặc định hôm nay (giờ VN); mọi học sinh đang học, kể cả chưa có chỗ */
  r.get('/classes/:classId/seating/overlay', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(buildOverlay(ctx, cls.id, dateQuery(c, 'date') ?? todayVN(ctx.now())));
  });

  /** `seats` thiếu → sinh lưới trống theo room; `activate` (mặc định true) → bỏ cờ đang dùng của sơ đồ khác */
  r.post('/classes/:classId/seating', zValidator('json', seatingLayoutInputSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const body = c.req.valid('json');
    const room = normalizeRoom(body.room);
    const seats = body.seats ? normalizeSeats(room, body.seats) : generateSeats(room);
    requireStudentsInClass(ctx.db, cls.id, seatedIds(seats));
    const now = ctx.now().toISOString();
    const id = ctx.db.transaction((tx) => {
      const inserted = tx
        .insert(seatingLayouts)
        .values({ classId: cls.id, name: body.name, isActive: false, room: JSON.stringify(room), seats: JSON.stringify(seats), note: body.note, createdAt: now, updatedAt: now })
        .returning({ id: seatingLayouts.id })
        .get();
      if (body.activate) activateLayout(tx, cls.id, inserted.id);
      return inserted.id;
    });
    return c.json(requireLayout(ctx.db, id), 201);
  });

  // ---------- Một sơ đồ ----------

  r.get('/seating/:id', (c) => c.json(requireLayout(ctx.db, idParam(c, 'id', 'Sơ đồ chỗ ngồi'))));

  /** Đổi `room` → sinh lại lưới, giữ học sinh ở chỗ còn hợp lệ; `seats` → chuẩn hoá theo phòng (loại học sinh trùng) */
  r.put('/seating/:id', zValidator('json', seatingLayoutUpdateSchema, zodHook), (c) => {
    const existing = requireLayout(ctx.db, idParam(c, 'id', 'Sơ đồ chỗ ngồi'));
    const body = c.req.valid('json');
    const room = body.room ? normalizeRoom(body.room) : existing.room;
    const seats = body.room || body.seats ? normalizeSeats(room, body.seats ?? existing.seats) : existing.seats;
    requireStudentsInClass(ctx.db, existing.classId, seatedIds(seats));
    ctx.db
      .update(seatingLayouts)
      .set({ name: body.name, note: body.note, room: JSON.stringify(room), seats: JSON.stringify(seats), updatedAt: ctx.now().toISOString() })
      .where(eq(seatingLayouts.id, existing.id))
      .run();
    const changes = diffSeatAssignments(existing.seats, seats);
    if (changes.length === 1) {
      const ch = changes[0]!;
      const name = nameLookup(existing.classId)(ch.studentId);
      const summary =
        ch.from && ch.to ? `Chuyển ${name} từ ${ch.from} sang ${ch.to}` : ch.to ? `Xếp ${name} vào chỗ ${ch.to}` : `Bỏ chỗ ${ch.from} của ${name}`;
      logSeating(existing, summary, ch.studentId, { from: ch.from, to: ch.to });
    } else if (changes.length > 1) {
      logSeating(existing, `Cập nhật chỗ ngồi sơ đồ "${body.name ?? existing.name}" (${changes.length} học sinh đổi chỗ)`, null, {
        changed: changes.length,
        roomChanged: Boolean(body.room),
      });
    }
    if (changes.length) c.set('activityLogged', true);
    return c.json(requireLayout(ctx.db, existing.id));
  });

  /** Xoá sơ đồ đang dùng → sơ đồ mới cập nhật nhất còn lại (nếu có) trở thành đang dùng */
  r.delete('/seating/:id', (c) => {
    const existing = requireLayout(ctx.db, idParam(c, 'id', 'Sơ đồ chỗ ngồi'));
    ctx.db.transaction((tx) => {
      tx.delete(seatingLayouts).where(eq(seatingLayouts.id, existing.id)).run();
      if (existing.isActive) {
        const next = tx
          .select({ id: seatingLayouts.id })
          .from(seatingLayouts)
          .where(and(eq(seatingLayouts.classId, existing.classId), ne(seatingLayouts.id, existing.id)))
          .orderBy(desc(seatingLayouts.updatedAt), desc(seatingLayouts.id))
          .get();
        if (next) activateLayout(tx, existing.classId, next.id);
      }
    });
    return c.json({ ok: true, id: existing.id });
  });

  r.post('/seating/:id/activate', (c) => {
    const existing = requireLayout(ctx.db, idParam(c, 'id', 'Sơ đồ chỗ ngồi'));
    ctx.db.transaction((tx) => activateLayout(tx, existing.classId, existing.id));
    return c.json(requireLayout(ctx.db, existing.id));
  });

  /** Gán/bỏ một chỗ; học sinh đang ở chỗ khác thì chuyển (người bị thế chỗ sang chỗ cũ) */
  r.post('/seating/:id/assign', zValidator('json', seatAssignSchema, zodHook), (c) => {
    const layout = requireLayout(ctx.db, idParam(c, 'id', 'Sơ đồ chỗ ngồi'));
    const { seatId, studentId } = c.req.valid('json');
    if (studentId !== null) requireStudentsInClass(ctx.db, layout.classId, [studentId]);
    const result = assignSeat(layout, seatId, studentId, nameLookup(layout.classId));
    c.set('activityLogged', true); // ghi tường minh bên dưới; không đổi gì thì không ghi
    if (!result.summary) return c.json(layout);
    const saved = saveSeats(layout, result.seats);
    logSeating(layout, result.summary, result.studentId, { seatId, studentId });
    return c.json(saved);
  });

  r.post('/seating/:id/swap', zValidator('json', seatSwapSchema, zodHook), (c) => {
    const layout = requireLayout(ctx.db, idParam(c, 'id', 'Sơ đồ chỗ ngồi'));
    const { seatA, seatB } = c.req.valid('json');
    const result = swapSeats(layout, seatA, seatB, nameLookup(layout.classId));
    c.set('activityLogged', true);
    if (!result.summary) return c.json(layout);
    const saved = saveSeats(layout, result.seats);
    logSeating(layout, result.summary, result.studentId, { seatA, seatB });
    return c.json(saved);
  });

  /** Chỉ học sinh đang học; thiếu chỗ → 400 not_enough_seats; chỗ `locked` giữ nguyên (trừ `random`) */
  r.post('/seating/:id/auto-arrange', zValidator('json', autoArrangeSchema, zodHook), (c) => {
    const layout = requireLayout(ctx.db, idParam(c, 'id', 'Sơ đồ chỗ ngồi'));
    const { strategy, seed } = c.req.valid('json');
    const list = activeStudentsForSeating(ctx.db, layout.classId);
    const seats = autoArrange(layout, list, strategy, seed);
    const saved = saveSeats(layout, seats);
    logSeating(layout, `Tự xếp chỗ theo ${AUTO_ARRANGE_STRATEGY_LABEL[strategy]}`, null, {
      strategy,
      seed: seed ?? null,
      placed: seatedIds(seats).length,
      changed: diffSeatAssignments(layout.seats, seats).length,
    });
    c.set('activityLogged', true);
    return c.json(saved);
  });

  r.post('/seating/:id/duplicate', (c) => {
    const existing = requireLayout(ctx.db, idParam(c, 'id', 'Sơ đồ chỗ ngồi'));
    const now = ctx.now().toISOString();
    const inserted = ctx.db
      .insert(seatingLayouts)
      .values({
        classId: existing.classId,
        name: `${existing.name} (bản sao)`,
        isActive: false,
        room: JSON.stringify(existing.room),
        seats: JSON.stringify(existing.seats),
        note: existing.note,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: seatingLayouts.id })
      .get();
    return c.json(requireLayout(ctx.db, inserted.id), 201);
  });

  return r;
}
