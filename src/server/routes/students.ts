import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppContext } from '../context';
import { guardians, students } from '../db/schema';
import { guardianInputSchema, studentStatusSchema, studentWithGuardiansInputSchema } from '../../shared/schemas';
import { badRequest, zodHook } from '../lib/errors';
import { nowIso } from '../lib/util';
import { idParam, partialInput } from '../lib/validation';
import { toClassInfo, toGuardian, toStudent } from '../services/mappers';
import { requireClassRow } from '../services/classes';
import {
  assertCodeAvailable,
  ensurePrimaryGuardian,
  guardianValues,
  insertGuardian,
  listStudentRows,
  listStudents,
  nextSortOrder,
  nextStudentCode,
  replaceGuardians,
  requireGuardianRow,
  requireStudentRow,
  requireStudentWithGuardians,
  sortStudentRows,
  touchStudent,
} from '../services/students';
import { readUploadedWorkbook, workbookToBuffer, xlsxResponse } from '../services/excel';
import { buildStudentTemplate, buildStudentsExport, collectExportRows, exportFilename, importStudentsFromWorkbook } from '../services/studentExcel';

const studentUpdateSchema = partialInput(studentWithGuardiansInputSchema);
const guardianUpdateSchema = partialInput(guardianInputSchema);
const reorderSchema = z.object({ ids: z.array(z.number().int().positive()).min(1).max(500) });

export function studentRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  // ---------- Excel (đăng ký trước các route có :id) ----------

  r.get('/students/import-template.xlsx', async (c) => {
    const buffer = await workbookToBuffer(buildStudentTemplate());
    return xlsxResponse(c, buffer, 'Mau_DanhSachHocSinh.xlsx');
  });

  r.get('/classes/:classId/students/export.xlsx', async (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const wb = buildStudentsExport(toClassInfo(cls), collectExportRows(ctx.db, cls.id));
    return xlsxResponse(c, await workbookToBuffer(wb), exportFilename(cls));
  });

  r.post('/classes/:classId/students/import', async (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const wb = await readUploadedWorkbook(c, 'file');
    const result = ctx.db.transaction((tx) => importStudentsFromWorkbook(tx, cls.id, wb));
    return c.json(result);
  });

  // ---------- Học sinh ----------

  r.get('/classes/:classId/students', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    // 'all' (hoặc bỏ trống) = mọi trạng thái
    const statusRaw = c.req.query('status') === 'all' ? undefined : c.req.query('status') || undefined;
    const status = statusRaw ? studentStatusSchema.safeParse(statusRaw) : undefined;
    if (status && !status.success) throw badRequest('Trạng thái không hợp lệ', { status: statusRaw });
    return c.json(listStudents(ctx.db, cls.id, { status: status?.data, q: c.req.query('q') || undefined }));
  });

  r.post('/classes/:classId/students', zValidator('json', studentWithGuardiansInputSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { guardians: guardianInputs, exemptSubjectCodes, sortOrder, code, ...body } = c.req.valid('json');
    const id = ctx.db.transaction((tx) => {
      const finalCode = code || nextStudentCode(tx, cls.id);
      assertCodeAvailable(tx, cls.id, finalCode);
      const now = nowIso();
      const inserted = tx
        .insert(students)
        .values({
          ...body,
          classId: cls.id,
          code: finalCode,
          exemptSubjectCodes: JSON.stringify(exemptSubjectCodes),
          sortOrder: sortOrder ?? nextSortOrder(tx, cls.id),
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get();
      if (guardianInputs?.length) replaceGuardians(tx, inserted.id, guardianInputs);
      return inserted.id;
    });
    return c.json(requireStudentWithGuardians(ctx.db, id), 201);
  });

  r.put('/classes/:classId/students/reorder', zValidator('json', reorderSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { ids } = c.req.valid('json');
    const unique = [...new Set(ids)];
    const rows = listStudentRows(ctx.db, cls.id);
    const inClass = new Set(rows.map((s) => s.id));
    const foreign = unique.filter((id) => !inClass.has(id));
    if (foreign.length) throw badRequest('Có học sinh không thuộc lớp này', { ids: foreign });
    ctx.db.transaction((tx) => {
      const now = nowIso();
      unique.forEach((id, i) => {
        tx.update(students).set({ sortOrder: i + 1, updatedAt: now }).where(eq(students.id, id)).run();
      });
      // học sinh không có trong danh sách: xếp sau, giữ thứ tự cũ
      let next = unique.length;
      for (const s of rows) {
        if (inClass.has(s.id) && !unique.includes(s.id)) {
          next += 1;
          tx.update(students).set({ sortOrder: next, updatedAt: now }).where(eq(students.id, s.id)).run();
        }
      }
    });
    return c.json(sortStudentRows(listStudentRows(ctx.db, cls.id)).map(toStudent));
  });

  r.get('/students/:id', (c) => c.json(requireStudentWithGuardians(ctx.db, idParam(c, 'id', 'Học sinh'))));

  r.put('/students/:id', zValidator('json', studentUpdateSchema, zodHook), (c) => {
    const existing = requireStudentRow(ctx.db, idParam(c, 'id', 'Học sinh'));
    const { guardians: guardianInputs, exemptSubjectCodes, code, ...body } = c.req.valid('json');
    ctx.db.transaction((tx) => {
      let finalCode: string | undefined;
      if (code !== undefined) {
        finalCode = code || nextStudentCode(tx, existing.classId);
        if (finalCode !== existing.code) assertCodeAvailable(tx, existing.classId, finalCode, existing.id);
      }
      tx.update(students)
        .set({
          ...body,
          code: finalCode,
          exemptSubjectCodes: exemptSubjectCodes === undefined ? undefined : JSON.stringify(exemptSubjectCodes),
          updatedAt: nowIso(),
        })
        .where(eq(students.id, existing.id))
        .run();
      if (guardianInputs !== undefined) replaceGuardians(tx, existing.id, guardianInputs);
    });
    return c.json(requireStudentWithGuardians(ctx.db, existing.id));
  });

  r.delete('/students/:id', (c) => {
    const existing = requireStudentRow(ctx.db, idParam(c, 'id', 'Học sinh'));
    ctx.db.delete(students).where(eq(students.id, existing.id)).run(); // cascade: phụ huynh, điểm, vi phạm, ...
    return c.json({ ok: true, id: existing.id });
  });

  // ---------- Phụ huynh ----------

  r.post('/students/:id/guardians', zValidator('json', guardianInputSchema, zodHook), (c) => {
    const student = requireStudentRow(ctx.db, idParam(c, 'id', 'Học sinh'));
    const row = ctx.db.transaction((tx) => insertGuardian(tx, student.id, c.req.valid('json')));
    return c.json(toGuardian(row), 201);
  });

  r.put('/guardians/:id', zValidator('json', guardianUpdateSchema, zodHook), (c) => {
    const existing = requireGuardianRow(ctx.db, idParam(c, 'id', 'Phụ huynh'));
    const body = c.req.valid('json');
    const row = ctx.db.transaction((tx) => {
      const merged = guardianValues({
        name: body.name ?? existing.name,
        relation: body.relation ?? existing.relation,
        phone: body.phone ?? existing.phone,
        zaloPhone: body.zaloPhone ?? existing.zaloPhone,
        zaloUserId: body.zaloUserId === undefined ? existing.zaloUserId : body.zaloUserId,
        isPrimary: body.isPrimary ?? existing.isPrimary,
        notify: body.notify ?? existing.notify,
        note: body.note ?? existing.note,
      });
      tx.update(guardians).set(merged).where(eq(guardians.id, existing.id)).run();
      ensurePrimaryGuardian(tx, existing.studentId, body.isPrimary === true ? existing.id : undefined);
      touchStudent(tx, existing.studentId);
      return requireGuardianRow(tx, existing.id);
    });
    return c.json(toGuardian(row));
  });

  r.delete('/guardians/:id', (c) => {
    const existing = requireGuardianRow(ctx.db, idParam(c, 'id', 'Phụ huynh'));
    ctx.db.transaction((tx) => {
      tx.delete(guardians).where(eq(guardians.id, existing.id)).run();
      ensurePrimaryGuardian(tx, existing.studentId);
      touchStudent(tx, existing.studentId);
    });
    return c.json({ ok: true, id: existing.id });
  });

  return r;
}
