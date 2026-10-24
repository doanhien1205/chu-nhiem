import { Hono } from 'hono';
import type { AppContext } from '../context';

// TODO: triển khai (xem docs/DESIGN.md mục 4)
export function attendanceRoutes(_ctx: AppContext): Hono {
  const r = new Hono();
  return r;
}
