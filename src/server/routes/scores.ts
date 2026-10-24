import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { retestBulkSchema, scoreBulkSchema } from '../../shared/schemas';
import { currentSemester } from '../../shared/dates';
import type { Period, ScoreSheet, Semester } from '../../shared/types';
import { badRequest, notFound } from '../lib/errors';
import { zodHook } from '../lib/errors';
import { todayVN, toInt } from '../lib/util';
import { idParam, queryFlag } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { listSubjects } from '../services/defaults';
import { toClassInfo } from '../services/mappers';
import { loadClassResults } from '../services/results';
import { readUploadedWorkbook, workbookToBuffer, xlsxResponse } from '../services/excel';
import {
  buildScoreSheet,
  getStudentScoreOverview,
  listClassStudents,
  listRetests,
  requireClassSubject,
  saveRetests,
  saveScores,
  singleSheetKey,
} from '../services/scores';
import { buildScoreExport, buildScoreTemplate, exportFilename, importScoresFromWorkbook, templateFilename } from '../services/scoreExcel';
import type { ClassRow } from '../services/mappers';

/** `semester` = 1 | 2; thiếu → học kì hiện tại theo mốc của lớp và ngày hôm nay (giờ VN) */
function parseSemester(raw: string | undefined | null, cls: ClassRow, ctx: AppContext): Semester {
  if (raw === undefined || raw === null || raw === '') return currentSemester(cls, todayVN(ctx.now()));
  if (raw === '1' || raw === '2') return Number(raw) as Semester;
  throw badRequest('Học kì không hợp lệ (1 hoặc 2)', { semester: raw });
}

/** `semester` = 1 | 2 | year (chấp nhận hk1/hk2/cn); thiếu → học kì hiện tại */
function parsePeriod(raw: string | undefined, cls: ClassRow, ctx: AppContext): Period {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'year' || v === 'cn' || v === 'ca_nam' || v === 'canam') return 'year';
  if (v === 'hk1') return 'hk1';
  if (v === 'hk2') return 'hk2';
  return parseSemester(v, cls, ctx) === 1 ? 'hk1' : 'hk2';
}

function includeInactive(c: Context): boolean {
  return queryFlag(c, 'includeInactive');
}

export function scoreRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  // ---------- Excel (đăng ký trước các route ngắn hơn cho rõ ràng) ----------

  r.get('/classes/:classId/scores/import-template.xlsx', async (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const semester = parseSemester(c.req.query('semester'), cls, ctx);
    const wb = buildScoreTemplate(toClassInfo(cls), listSubjects(ctx.db, cls.id), listClassStudents(ctx.db, cls.id), semester);
    return xlsxResponse(c, await workbookToBuffer(wb), templateFilename(cls, semester));
  });

  r.get('/classes/:classId/scores/export.xlsx', async (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const period = parsePeriod(c.req.query('semester'), cls, ctx);
    const res = loadClassResults(ctx.db, cls.id, { includeInactive: includeInactive(c) });
    return xlsxResponse(c, await workbookToBuffer(buildScoreExport(res, period)), exportFilename(cls, period));
  });

  r.post('/classes/:classId/scores/import', async (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    let semesterRaw: string | null = c.req.query('semester') ?? null;
    if (semesterRaw === null) {
      const form = await c.req.formData().catch(() => null);
      const v = form?.get('semester');
      semesterRaw = typeof v === 'string' ? v : null;
    }
    if (semesterRaw === null || semesterRaw.trim() === '') throw badRequest('Thiếu trường "semester" (1 hoặc 2)');
    const semester = parseSemester(semesterRaw.trim(), cls, ctx);
    const wb = await readUploadedWorkbook(c, 'file');
    const result = ctx.db.transaction((tx) => importScoresFromWorkbook(tx, cls.id, wb, semester));
    return c.json(result);
  });

  // ---------- Bảng điểm ----------

  r.get('/classes/:classId/scores', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const subjectIdRaw = c.req.query('subjectId');
    if (!subjectIdRaw) throw badRequest('Thiếu tham số subjectId');
    const subject = requireClassSubject(ctx.db, cls.id, toInt(subjectIdRaw));
    const semester = parseSemester(c.req.query('semester'), cls, ctx);
    return c.json(buildScoreSheet(ctx.db, cls.id, subject, semester, { includeInactive: includeInactive(c) }));
  });

  r.put('/classes/:classId/scores', zValidator('json', scoreBulkSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { entries } = c.req.valid('json');
    const saved = ctx.db.transaction((tx) => saveScores(tx, cls.id, entries));
    const key = singleSheetKey(entries);
    let sheet: ScoreSheet | undefined;
    if (key) {
      const subject = requireClassSubject(ctx.db, cls.id, key.subjectId);
      sheet = buildScoreSheet(ctx.db, cls.id, subject, key.semester, { includeInactive: includeInactive(c) });
    }
    return c.json({ ...saved, sheet });
  });

  r.get('/students/:id/scores', (c) => {
    const overview = getStudentScoreOverview(ctx.db, idParam(c, 'id', 'Học sinh'));
    if (!overview) throw notFound('Học sinh');
    return c.json(overview);
  });

  // ---------- Kiểm tra lại ----------

  r.get('/classes/:classId/retests', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(listRetests(ctx.db, cls.id, { includeInactive: includeInactive(c) }));
  });

  r.put('/classes/:classId/retests', zValidator('json', retestBulkSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { entries } = c.req.valid('json');
    const saved = ctx.db.transaction((tx) => saveRetests(tx, cls.id, entries));
    return c.json({ ...saved, retests: listRetests(ctx.db, cls.id, { includeInactive: includeInactive(c) }) });
  });

  return r;
}
