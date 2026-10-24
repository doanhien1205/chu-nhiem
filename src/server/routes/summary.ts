import { Hono, type Context } from 'hono';
import type { AppContext } from '../context';
import { periodSchema } from '../../shared/schemas';
import type { Period } from '../../shared/types';
import { badRequest } from '../lib/errors';
import { todayVN } from '../lib/util';
import { idParam, queryFlag } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { toClassInfo } from '../services/mappers';
import { requireStudentRow } from '../services/students';
import { workbookToBuffer, xlsxResponse } from '../services/excel';
import { buildClassSummary, buildDashboard, buildStudentReport, defaultPeriod } from '../services/summary';
import { buildSummaryWorkbook, summaryExportFilename } from '../services/summaryExcel';

/** `?period=hk1|hk2|year`; thiếu → học kì đang diễn ra của lớp; sai → 400 */
function periodQuery(c: Context, fallback: () => Period): Period {
  const raw = c.req.query('period');
  if (!raw) return fallback();
  const parsed = periodSchema.safeParse(raw);
  if (!parsed.success) throw badRequest('Kì không hợp lệ (hk1 | hk2 | year)', { period: raw });
  return parsed.data;
}

export function summaryRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  r.get('/classes/:classId/summary', (c) => {
    const cls = toClassInfo(requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp')));
    const period = periodQuery(c, () => defaultPeriod(cls, todayVN(ctx.now())));
    return c.json(buildClassSummary(ctx, cls.id, period, { includeInactive: queryFlag(c, 'includeInactive') }));
  });

  r.get('/classes/:classId/summary/export.xlsx', async (c) => {
    const cls = toClassInfo(requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp')));
    const period = periodQuery(c, () => defaultPeriod(cls, todayVN(ctx.now())));
    const summary = buildClassSummary(ctx, cls.id, period, { includeInactive: queryFlag(c, 'includeInactive') });
    const buffer = await workbookToBuffer(buildSummaryWorkbook(summary));
    return xlsxResponse(c, buffer, summaryExportFilename(cls, period));
  });

  r.get('/classes/:classId/dashboard', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(buildDashboard(ctx, cls.id));
  });

  r.get('/students/:id/report', (c) => {
    const student = requireStudentRow(ctx.db, idParam(c, 'id', 'Học sinh'));
    const period = periodQuery(c, () => defaultPeriod(toClassInfo(requireClassRow(ctx.db, student.classId)), todayVN(ctx.now())));
    return c.json(buildStudentReport(ctx, student.id, period));
  });

  return r;
}
