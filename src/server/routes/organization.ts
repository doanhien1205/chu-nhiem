/**
 * Route: tổ chức lớp (ban cán sự, các tổ) – docs/DESIGN.md mục 9.3.
 */
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import type { AppContext } from '../context';
import { groupAssignSchema } from '../../shared/schemas';
import { zodHook } from '../lib/errors';
import { idParam } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { assignGroups, autoGroups, getOrganization } from '../services/organization';

const autoGroupsSchema = z.object({ count: z.number().int().min(1, 'Ít nhất 1 tổ').max(10, 'Tối đa 10 tổ') });

export function organizationRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  r.get('/classes/:classId/organization', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(getOrganization(ctx.db, cls.id));
  });

  r.put('/classes/:classId/organization', zValidator('json', groupAssignSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { assignments } = c.req.valid('json');
    return c.json(ctx.db.transaction((tx) => assignGroups(tx, cls.id, assignments)));
  });

  r.post('/classes/:classId/organization/auto-groups', zValidator('json', autoGroupsSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { count } = c.req.valid('json');
    return c.json(ctx.db.transaction((tx) => autoGroups(tx, cls.id, count)));
  });

  return r;
}
