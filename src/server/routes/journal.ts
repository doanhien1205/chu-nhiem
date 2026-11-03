import { Hono } from 'hono';
import type { AppContext } from '../context';

// TODO: triển khai (xem docs/DESIGN.md mục 9)
export function journalRoutes(_ctx: AppContext): Hono {
  const r = new Hono();
  return r;
}
