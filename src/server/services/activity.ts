import type { MiddlewareHandler } from 'hono';
import type { AppContext } from '../context';
import { activityLog } from '../db/schema';
import type { ActivityActor } from '../../shared/types';

export interface LogActivityInput {
  actor?: ActivityActor;
  actorDetail?: string;
  action: string;
  entity: string;
  entityId?: number | null;
  classId?: number | null;
  studentId?: number | null;
  summary: string;
  details?: Record<string, unknown>;
}

/** Ghi một dòng nhật ký hoạt động (dấu vết số) */
export function logActivity(ctx: AppContext, input: LogActivityInput): void {
  ctx.db
    .insert(activityLog)
    .values({
      at: ctx.now().toISOString(),
      actor: input.actor ?? 'gvcn',
      actorDetail: input.actorDetail ?? '',
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      classId: input.classId ?? null,
      studentId: input.studentId ?? null,
      summary: input.summary,
      details: JSON.stringify(input.details ?? {}),
    })
    .run();
}

/**
 * Middleware tự động ghi dấu vết cho mọi thay đổi qua API (POST/PUT/DELETE) – TODO: triển khai đầy đủ
 * (suy entity/action từ đường dẫn, tóm tắt body, bỏ qua các route nhạy cảm như /auth, /portal/login).
 */
export function activityMiddleware(_ctx: AppContext): MiddlewareHandler {
  return async (_c, next) => {
    await next();
  };
}
