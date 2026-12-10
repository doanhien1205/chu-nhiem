import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { conductBulkSchema } from '../../shared/schemas';
import { zodHook } from '../lib/errors';
import { todayVN } from '../lib/util';
import { idParam, queryFlag } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { buildConductRows, saveConduct } from '../services/conduct';

export function conductRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  const rows = (classId: number, includeInactive: boolean) =>
    buildConductRows(ctx.db, classId, { includeInactive, today: todayVN(ctx.now()), basePoints: ctx.settings.thiDua().basePoints });

  r.get('/classes/:classId/conduct', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(rows(cls.id, queryFlag(c, 'includeInactive')));
  });

  r.put('/classes/:classId/conduct', zValidator('json', conductBulkSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { entries } = c.req.valid('json');
    ctx.db.transaction((tx) => saveConduct(tx, cls.id, entries));
    return c.json(rows(cls.id, queryFlag(c, 'includeInactive')));
  });

  return r;
}
