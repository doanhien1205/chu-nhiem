/**
 * Dấu vết số (activity_log) – xem docs/DESIGN.md mục 9.3.
 *
 * - `logActivity(ctx, input)`: các service quan trọng ghi tường minh (gửi tin, duyệt đơn, đổi chỗ, nộp tiền...).
 *   Route đã tự ghi thì đặt `c.set('activityLogged', true)` để middleware không ghi trùng.
 * - `activityMiddleware(ctx)`: tự động ghi cho mọi POST/PUT/PATCH/DELETE thành công (2xx) của `/api/*`
 *   trừ các đường dẫn nhạy cảm/đã ghi riêng; suy `action`/`entity`/`entityId`/`classId`/`studentId` từ đường dẫn + body.
 * - `listActivity(db, classId, filters)`: truy vấn nhật ký kèm tên học sinh.
 */
import type { Context, MiddlewareHandler } from 'hono';
import { and, desc, eq, gte, lt } from 'drizzle-orm';
import type { AppContext } from '../context';
import type { DbOrTx } from '../lib/db';
import { activityLog, students } from '../db/schema';
import { parseJson } from '../lib/util';
import { addDays } from '../../shared/dates';
import type { ActivityActor, ActivityEntry } from '../../shared/types';
import { getCurrentClassRow } from './classes';

declare module 'hono' {
  interface ContextVariableMap {
    /** Route đã tự ghi activity_log tường minh → middleware bỏ qua request này */
    activityLogged?: boolean;
  }
}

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

// ====================================================================================
// Suy diễn từ đường dẫn
// ====================================================================================

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Đường dẫn không ghi tự động (xác thực, token, đã ghi riêng, chỉ xem trước) */
const SKIP_PREFIXES = [
  '/api/auth',
  '/api/portal/login',
  '/api/portal/logout',
  '/api/iot',
  '/api/messages/preview',
  '/api/zalo/oauth',
  '/api/zalo/refresh',
  '/api/zalo/webhook',
  '/api/settings/password',
];
/** POST chỉ tính toán/xem trước, không thay đổi dữ liệu */
const SKIP_SUFFIXES = ['/violations/suggest-measure'];

/** Phân đoạn cuối là "động từ" → action = động từ (thay cho create/update/delete theo method) */
const VERBS = new Set([
  'send',
  'activate',
  'decide',
  'swap',
  'assign',
  'auto-arrange',
  'dismiss',
  'retry',
  'mark-sent',
  'import',
  'sync',
  'reorder',
  'current',
  'duplicate',
  'regenerate-token',
  'apply-defaults',
  'reset-defaults',
  'match',
  'test-send',
  'suggest-measure',
  'auto-groups',
  'approve',
  'reject',
]);

/** entity → tên tiếng Việt (dùng trong summary) */
export const ACTIVITY_ENTITY_LABEL: Record<string, string> = {
  classes: 'lớp',
  students: 'học sinh',
  guardians: 'phụ huynh',
  subjects: 'môn học',
  scores: 'điểm',
  retests: 'kiểm tra lại',
  conduct: 'rèn luyện',
  violations: 'vi phạm',
  'violation-types': 'loại lỗi',
  commendations: 'khen thưởng',
  attendance: 'chuyên cần',
  alerts: 'cảnh báo',
  messages: 'tin nhắn',
  'message-templates': 'mẫu tin nhắn',
  settings: 'cài đặt',
  'portal-settings': 'cổng phụ huynh',
  zalo: 'Zalo',
  zalo_config: 'cấu hình Zalo',
  zalo_followers: 'người theo dõi Zalo',
  seating: 'sơ đồ lớp',
  devices: 'thiết bị',
  checkins: 'điểm danh tự động',
  fund: 'quỹ lớp',
  fund_items: 'khoản thu',
  fund_payments: 'nộp tiền',
  fund_transactions: 'sổ quỹ',
  journal: 'sổ chủ nhiệm',
  announcements: 'thông báo',
  'leave-requests': 'đơn xin phép',
  'lesson-logs': 'sổ đầu bài',
  'contact-logs': 'nhật ký liên lạc',
  organization: 'tổ chức lớp',
  feedback: 'góp ý',
  activity: 'nhật ký hoạt động',
};

/** action → động từ tiếng Việt (viết hoa chữ đầu) */
export const ACTIVITY_ACTION_LABEL: Record<string, string> = {
  create: 'Tạo',
  update: 'Cập nhật',
  delete: 'Xoá',
  send: 'Gửi',
  activate: 'Kích hoạt',
  decide: 'Duyệt',
  swap: 'Đổi chỗ',
  assign: 'Gán chỗ',
  'auto-arrange': 'Tự xếp',
  dismiss: 'Bỏ qua',
  retry: 'Gửi lại',
  'mark-sent': 'Đánh dấu đã gửi',
  import: 'Nhập',
  sync: 'Đồng bộ',
  reorder: 'Sắp xếp lại',
  current: 'Đặt làm hiện tại',
  duplicate: 'Nhân bản',
  'regenerate-token': 'Cấp lại mã',
  'apply-defaults': 'Áp dụng mặc định',
  'reset-defaults': 'Khôi phục mặc định',
  match: 'Ghép',
  'test-send': 'Gửi thử',
  'suggest-measure': 'Gợi ý biện pháp',
  'auto-groups': 'Tự chia tổ',
  approve: 'Duyệt',
  reject: 'Từ chối',
  login: 'Đăng nhập',
};

export interface ParsedActivityPath {
  actor: ActivityActor;
  entity: string;
  entityId: number | null;
  classId: number | null;
  studentId: number | null;
  /** động từ cuối đường dẫn (null nếu không có) */
  verb: string | null;
}

const NAME_RE = /^[a-z][a-z0-9_-]*$/;
const NUM_RE = /^\d+$/;

interface PathPair {
  name: string;
  hasId: boolean;
  /** id số an toàn; null khi id không phải số (vd mã Zalo, khoá cảnh báo) */
  id: number | null;
}

/**
 * Tách đường dẫn thành cặp (tên, id?) rồi suy entity/entityId/classId/studentId/verb:
 * - `/api/classes/1/students` → entity `students`, classId 1; `/api/students/5/guardians` → `guardians`, studentId 5
 * - `/api/violations/3` → `violations` #3; `/api/seating/4/swap` → `seating` #4, verb `swap`
 * - `/api/fund/items/3/payments` → `fund_payments`; `/api/classes/1/fund/items` → `fund_items`
 * - `/api/portal/...` → actor `phu_huynh`; `/api/iot/...` → actor `thiet_bi`
 */
export function parseActivityPath(path: string): ParsedActivityPath {
  const segs = path.split('/').filter(Boolean);
  if (segs[0] === 'api') segs.shift();
  let actor: ActivityActor = 'gvcn';
  if (segs[0] === 'portal') {
    actor = 'phu_huynh';
    segs.shift();
  } else if (segs[0] === 'iot') {
    actor = 'thiet_bi';
    segs.shift();
  }

  const pairs: PathPair[] = [];
  for (const s of segs) {
    const last = pairs[pairs.length - 1];
    if (NAME_RE.test(s) && !(last && !last.hasId && NUM_RE.test(s))) {
      pairs.push({ name: s, hasId: false, id: null });
    } else if (last && !last.hasId) {
      last.hasId = true;
      last.id = NUM_RE.test(s) && Number.isSafeInteger(Number(s)) ? Number(s) : null;
    }
    // id thừa (vd /x/1/2) → bỏ qua
  }

  let classId: number | null = null;
  let studentId: number | null = null;
  let contextName: string | null = null;
  let contextId: number | null = null;
  while (pairs.length > 1 && pairs[0]!.hasId && (pairs[0]!.name === 'classes' || pairs[0]!.name === 'students')) {
    const p = pairs.shift()!;
    if (p.name === 'classes') classId = p.id;
    else studentId = p.id;
    contextName = p.name;
    contextId = p.id;
  }

  let verb: string | null = null;
  const verbIdx = pairs.findIndex((p) => VERBS.has(p.name));
  if (verbIdx >= 0) {
    verb = pairs[verbIdx]!.name;
    pairs.splice(verbIdx);
  }

  let entity: string;
  let entityId: number | null = null;
  if (pairs.length === 0) {
    entity = contextName ?? '';
    entityId = contextId;
  } else {
    const last = pairs[pairs.length - 1]!;
    const namespace: string[] = [];
    for (const p of pairs.slice(0, -1)) {
      if (p.hasId) break;
      namespace.push(p.name);
    }
    entity = [...namespace, last.name].join('_');
    entityId = last.id;
  }
  if (entity === 'students' && entityId !== null && studentId === null) studentId = entityId;
  if (entity === 'classes' && entityId !== null && classId === null) classId = entityId;

  return { actor, entity, entityId, classId, studentId, verb };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** Tóm tắt tiếng Việt ngắn: "Tạo vi phạm #12", "Cập nhật học sinh #3", "Lưu điểm (24 mục)", "Gửi tin nhắn (5 học sinh)" */
export function buildActivitySummary(action: string, entity: string, entityId: number | null, body: unknown): string {
  const label = ACTIVITY_ENTITY_LABEL[entity] ?? entity.replace(/[_-]+/g, ' ');
  const idPart = entityId !== null ? ` #${entityId}` : '';
  const entries = isRecord(body) && Array.isArray(body.entries) ? body.entries.length : null;
  const assignments = isRecord(body) && Array.isArray(body.assignments) ? body.assignments.length : null;
  const studentIds = isRecord(body) && Array.isArray(body.studentIds) ? body.studentIds.length : null;
  const items = entries ?? assignments;
  if (items !== null && (action === 'create' || action === 'update')) return `Lưu ${label}${idPart} (${items} mục)`;
  let s = `${ACTIVITY_ACTION_LABEL[action] ?? capitalize(action.replace(/[_-]+/g, ' '))} ${label}${idPart}`.trim();
  if (studentIds !== null) s += ` (${studentIds} học sinh)`;
  return s;
}

const SENSITIVE_KEY = /password|token|secret/i;

/** Tên khoá body (tối đa 20, KHÔNG giá trị, bỏ khoá nhạy cảm) */
export function safeBodyKeys(body: unknown): string[] {
  if (!isRecord(body)) return [];
  return Object.keys(body)
    .filter((k) => !SENSITIVE_KEY.test(k))
    .slice(0, 20);
}

function isSkipped(path: string): boolean {
  return SKIP_PREFIXES.some((p) => path === p || path.startsWith(p + '/')) || SKIP_SUFFIXES.some((s) => path.endsWith(s));
}

/** Đọc body JSON từ bản sao request (không làm cạn stream của route); không parse multipart */
async function readJsonBody(req: Request): Promise<unknown> {
  const ct = (req.headers.get('content-type') ?? '').toLowerCase();
  if (!ct.includes('application/json')) return undefined;
  try {
    return (await req.clone().json()) as unknown;
  } catch {
    return undefined;
  }
}

/** Đọc body JSON của response (bản sao) – lấy id vừa tạo cho POST */
async function readJsonResponse(res: Response): Promise<unknown> {
  const ct = (res.headers.get('content-type') ?? '').toLowerCase();
  if (!ct.includes('application/json')) return undefined;
  try {
    return (await res.clone().json()) as unknown;
  } catch {
    return undefined;
  }
}

function positiveInt(v: unknown): number | null {
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null;
}

/**
 * Middleware tự động ghi dấu vết cho mọi thay đổi qua API (POST/PUT/PATCH/DELETE thành công).
 * Không bao giờ ném lỗi (chỉ console.warn) để không ảnh hưởng response của route.
 */
export function activityMiddleware(ctx: AppContext): MiddlewareHandler {
  return async (c, next) => {
    const method = c.req.method.toUpperCase();
    const path = c.req.path;
    const track = MUTATING_METHODS.has(method) && !isSkipped(path);
    // Đọc body TRƯỚC khi route tiêu thụ stream (clone), không chặn route nếu lỗi
    const bodyPromise = track ? readJsonBody(c.req.raw).catch(() => undefined) : null;

    await next();

    if (!track) return;
    try {
      const status = c.res.status;
      if (status < 200 || status >= 300) return;
      if (c.get('activityLogged')) return;
      const body = await bodyPromise;
      await recordRequest(ctx, c, method, path, status, body);
    } catch (err) {
      console.warn('[activity] không ghi được nhật ký hoạt động:', err instanceof Error ? err.message : err);
    }
  };
}

async function recordRequest(ctx: AppContext, c: Context, method: string, path: string, status: number, body: unknown): Promise<void> {
  const parsed = parseActivityPath(path);
  const action = parsed.verb ?? (method === 'POST' ? 'create' : method === 'DELETE' ? 'delete' : 'update');
  let { entityId, studentId, classId } = parsed;

  if (studentId === null && isRecord(body)) studentId = positiveInt(body.studentId);

  // POST tạo mới: lấy id (và studentId) từ response
  if (action === 'create' && entityId === null) {
    const resBody = await readJsonResponse(c.res);
    if (isRecord(resBody)) {
      entityId = positiveInt(resBody.id);
      if (studentId === null && parsed.entity !== 'students') studentId = positiveInt(resBody.studentId);
      if (parsed.entity === 'students' && studentId === null) studentId = entityId;
    }
  }

  if (classId === null && studentId !== null) {
    classId = ctx.db.select({ classId: students.classId }).from(students).where(eq(students.id, studentId)).get()?.classId ?? null;
  }
  if (classId === null) classId = getCurrentClassRow(ctx.db)?.id ?? null;

  logActivity(ctx, {
    actor: parsed.actor,
    action,
    entity: parsed.entity,
    entityId,
    classId,
    studentId,
    summary: buildActivitySummary(action, parsed.entity, entityId, body),
    details: { method, path, status, bodyKeys: safeBodyKeys(body) },
  });
}

// ====================================================================================
// Truy vấn
// ====================================================================================

export type ActivityRow = typeof activityLog.$inferSelect;

export function toActivityEntry(r: ActivityRow, studentName?: string | null): ActivityEntry {
  const details = parseJson<unknown>(r.details, {});
  return {
    id: r.id,
    at: r.at,
    actor: r.actor,
    actorDetail: r.actorDetail,
    action: r.action,
    entity: r.entity,
    entityId: r.entityId ?? null,
    classId: r.classId ?? null,
    studentId: r.studentId ?? null,
    studentName: studentName ?? null,
    summary: r.summary,
    details: isRecord(details) ? details : {},
  };
}

export interface ActivityFilters {
  from?: string;
  to?: string;
  studentId?: number;
  entity?: string;
  actor?: ActivityActor;
  limit?: number;
}

export const ACTIVITY_DEFAULT_LIMIT = 200;
export const ACTIVITY_MAX_LIMIT = 1000;

/** Nhật ký hoạt động của lớp (mới nhất trước) kèm tên học sinh; limit mặc định 200, tối đa 1000 */
export function listActivity(db: DbOrTx, classId: number, f: ActivityFilters = {}): ActivityEntry[] {
  const conds = [eq(activityLog.classId, classId)];
  if (f.from) conds.push(gte(activityLog.at, f.from));
  if (f.to) conds.push(lt(activityLog.at, addDays(f.to, 1)));
  if (f.studentId !== undefined) conds.push(eq(activityLog.studentId, f.studentId));
  if (f.entity) conds.push(eq(activityLog.entity, f.entity));
  if (f.actor) conds.push(eq(activityLog.actor, f.actor));
  const limit = Math.min(Math.max(f.limit ?? ACTIVITY_DEFAULT_LIMIT, 1), ACTIVITY_MAX_LIMIT);
  return db
    .select({ a: activityLog, studentName: students.fullName })
    .from(activityLog)
    .leftJoin(students, eq(students.id, activityLog.studentId))
    .where(and(...conds))
    .orderBy(desc(activityLog.at), desc(activityLog.id))
    .limit(limit)
    .all()
    .map((r) => toActivityEntry(r.a, r.studentName));
}
