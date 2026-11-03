/**
 * Đơn xin phép nghỉ học (phụ huynh gửi qua cổng hoặc GVCN ghi nhận) và liên kết với chuyên cần:
 * duyệt đơn → tạo bản ghi nghỉ `co_phep` cho từng ngày học trong khoảng; xoá/từ chối đơn đã duyệt → gỡ các bản ghi đó.
 */
import { and, desc, eq, gte, like, lte } from 'drizzle-orm';
import type { AppContext } from '../context';
import type { DbOrTx } from '../lib/db';
import { attendance, guardians, leaveRequests, students } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { nowIso } from '../lib/util';
import { addDays, diffDays, formatDateVN } from '../../shared/dates';
import type { AttendanceSession, LeaveRequest, LeaveSessions, LeaveStatus } from '../../shared/types';
import { logActivity } from './activity';
import { requireStudentsInClass } from './violations';

export type LeaveRow = typeof leaveRequests.$inferSelect;

export interface LeaveInput {
  studentId: number;
  guardianId: number | null;
  fromDate: string;
  toDate: string;
  sessions: LeaveSessions;
  reason: string;
  approve: boolean;
  teacherNote: string;
}

/** Khoảng nghỉ tối đa của một đơn (ngày) – tránh tạo chuyên cần vô hạn */
export const MAX_LEAVE_DAYS = 90;

export function toLeaveRequest(r: LeaveRow, studentName?: string, guardianName?: string | null): LeaveRequest {
  return {
    id: r.id,
    studentId: r.studentId,
    studentName,
    guardianId: r.guardianId,
    guardianName: guardianName ?? null,
    fromDate: r.fromDate,
    toDate: r.toDate,
    sessions: r.sessions,
    reason: r.reason,
    status: r.status,
    source: r.source,
    teacherNote: r.teacherNote,
    decidedAt: r.decidedAt,
    createdAt: r.createdAt,
  };
}

export interface LeaveFilters {
  status?: LeaveStatus;
  /** lọc đơn có khoảng nghỉ giao với [from, to] */
  from?: string;
  to?: string;
}

/** Đơn của học sinh trong lớp kèm tên học sinh/phụ huynh; mới nhất trước (createdAt rồi id giảm dần) */
export function listLeaveRequests(db: DbOrTx, classId: number, f: LeaveFilters = {}): LeaveRequest[] {
  const conds = [eq(students.classId, classId)];
  if (f.status) conds.push(eq(leaveRequests.status, f.status));
  if (f.from) conds.push(gte(leaveRequests.toDate, f.from));
  if (f.to) conds.push(lte(leaveRequests.fromDate, f.to));
  return db
    .select({ r: leaveRequests, studentName: students.fullName, guardianName: guardians.name })
    .from(leaveRequests)
    .innerJoin(students, eq(students.id, leaveRequests.studentId))
    .leftJoin(guardians, eq(guardians.id, leaveRequests.guardianId))
    .where(and(...conds))
    .orderBy(desc(leaveRequests.createdAt), desc(leaveRequests.id))
    .all()
    .map((x) => toLeaveRequest(x.r, x.studentName, x.guardianName));
}

export function getLeaveRow(db: DbOrTx, id: number): LeaveRow | undefined {
  return db.select().from(leaveRequests).where(eq(leaveRequests.id, id)).get();
}

export function requireLeaveRow(db: DbOrTx, id: number): LeaveRow {
  const row = getLeaveRow(db, id);
  if (!row) throw notFound('Đơn xin phép');
  return row;
}

/** Đơn kèm tên học sinh/phụ huynh (để trả về sau khi tạo/duyệt) */
export function getLeaveRequest(db: DbOrTx, id: number): LeaveRequest {
  const x = db
    .select({ r: leaveRequests, studentName: students.fullName, guardianName: guardians.name })
    .from(leaveRequests)
    .innerJoin(students, eq(students.id, leaveRequests.studentId))
    .leftJoin(guardians, eq(guardians.id, leaveRequests.guardianId))
    .where(eq(leaveRequests.id, id))
    .get();
  if (!x) throw notFound('Đơn xin phép');
  return toLeaveRequest(x.r, x.studentName, x.guardianName);
}

// ---------- Liên kết chuyên cần ----------

/** Tiền tố lý do của bản ghi chuyên cần sinh từ đơn (dùng để nhận diện khi gỡ) */
export function leaveReasonPrefix(id: number): string {
  return `Đơn xin phép #${id}:`;
}

function sessionsOf(s: LeaveSessions): AttendanceSession[] {
  return s === 'ca_ngay' ? ['sang', 'chieu'] : [s];
}

/** Các ngày học (thứ 2–7) trong [fromDate, toDate] */
export function schoolDaysBetween(fromDate: string, toDate: string): string[] {
  const out: string[] = [];
  for (let d = fromDate; d <= toDate; d = addDays(d, 1)) {
    if (new Date(d + 'T00:00:00Z').getUTCDay() !== 0) out.push(d);
  }
  return out;
}

/**
 * Tạo bản ghi chuyên cần từ đơn ĐÃ DUYỆT: với mỗi ngày thứ 2–7 trong [fromDate, toDate] và mỗi buổi theo `sessions`
 * (ca_ngay = sáng + chiều) upsert `attendance` kind `co_phep`, reason = "Đơn xin phép #<id>: <lý do>".
 * Bản ghi đã có cùng (học sinh, ngày, buổi) – kể cả `khong_phep` – bị GHI ĐÈ thành `co_phep` vì đơn đã được GVCN duyệt
 * (nghỉ đã có lý do hợp lệ); lý do cũ được thay bằng lý do của đơn. Trả về số bản ghi đã ghi.
 */
export function applyLeaveToAttendance(ctx: AppContext, request: Pick<LeaveRow, 'id' | 'studentId' | 'fromDate' | 'toDate' | 'sessions' | 'reason'>): number {
  const reason = `${leaveReasonPrefix(request.id)} ${request.reason}`.trim();
  const now = ctx.now().toISOString();
  let n = 0;
  for (const date of schoolDaysBetween(request.fromDate, request.toDate)) {
    for (const session of sessionsOf(request.sessions)) {
      ctx.db
        .insert(attendance)
        .values({ studentId: request.studentId, date, session, kind: 'co_phep', reason, createdAt: now })
        .onConflictDoUpdate({ target: [attendance.studentId, attendance.date, attendance.session], set: { kind: 'co_phep', reason } })
        .run();
      n += 1;
    }
  }
  return n;
}

/** Gỡ các bản ghi chuyên cần của học sinh có reason bắt đầu bằng "Đơn xin phép #<id>:" (chỉ bản ghi do đơn sinh ra). Trả về số bản ghi đã xoá. */
export function removeLeaveAttendance(db: DbOrTx, request: Pick<LeaveRow, 'id' | 'studentId'>): number {
  const prefix = leaveReasonPrefix(request.id);
  // like: '%' và '_' trong tiền tố không xuất hiện (chỉ chữ, '#', số, ':')
  return db
    .delete(attendance)
    .where(and(eq(attendance.studentId, request.studentId), like(attendance.reason, `${prefix}%`)))
    .run().changes;
}

// ---------- Tạo / duyệt / xoá ----------

function assertRange(fromDate: string, toDate: string): void {
  if (fromDate > toDate) throw badRequest('Ngày bắt đầu phải không lớn hơn ngày kết thúc', { fromDate, toDate });
  if (diffDays(fromDate, toDate) > MAX_LEAVE_DAYS) throw badRequest(`Khoảng nghỉ tối đa ${MAX_LEAVE_DAYS} ngày`, { fromDate, toDate });
}

function rangeLabel(r: Pick<LeaveRow, 'fromDate' | 'toDate'>): string {
  const f = formatDateVN(r.fromDate).slice(0, 5);
  const t = formatDateVN(r.toDate).slice(0, 5);
  return f === t && r.fromDate === r.toDate ? f : `${f}–${t}`;
}

/**
 * GVCN ghi nhận đơn (source 'gvcn'). Học sinh phải thuộc lớp (400); `guardianId` (nếu có) phải là phụ huynh của học sinh (400).
 * `approve` → status da_duyet, decidedAt = bây giờ, tạo chuyên cần `co_phep`; ngược lại cho_duyet.
 */
export function createLeaveRequest(ctx: AppContext, classId: number, input: LeaveInput): LeaveRequest {
  const student = requireStudentsInClass(ctx.db, classId, [input.studentId]).get(input.studentId)!;
  assertRange(input.fromDate, input.toDate);
  if (input.guardianId !== null) {
    const g = ctx.db.select().from(guardians).where(eq(guardians.id, input.guardianId)).get();
    if (!g || g.studentId !== student.id) throw badRequest('Phụ huynh không thuộc học sinh này', { guardianId: input.guardianId });
  }
  const now = ctx.now().toISOString();
  const row = ctx.db
    .insert(leaveRequests)
    .values({
      studentId: input.studentId,
      guardianId: input.guardianId,
      fromDate: input.fromDate,
      toDate: input.toDate,
      sessions: input.sessions,
      reason: input.reason,
      status: input.approve ? 'da_duyet' : 'cho_duyet',
      source: 'gvcn',
      teacherNote: input.teacherNote,
      decidedAt: input.approve ? now : null,
      createdAt: now,
    })
    .returning()
    .get();
  let created = 0;
  if (input.approve) created = applyLeaveToAttendance(ctx, row);
  logActivity(ctx, {
    action: 'create',
    entity: 'leave-requests',
    entityId: row.id,
    classId,
    studentId: row.studentId,
    summary: input.approve
      ? `Duyệt đơn xin phép của ${student.fullName} (${rangeLabel(row)})`
      : `Ghi nhận đơn xin phép của ${student.fullName} (${rangeLabel(row)})`,
    details: { status: row.status, sessions: row.sessions, attendanceCreated: created },
  });
  return getLeaveRequest(ctx.db, row.id);
}

/**
 * Quyết định đơn: da_duyet → tạo chuyên cần như trên (idempotent); tu_choi → không tạo, và nếu đơn trước đó đã duyệt
 * thì gỡ các bản ghi chuyên cần đã sinh. Ghi activity_log "Duyệt/Từ chối đơn xin phép của <tên> (dd/mm–dd/mm)".
 */
export function decideLeaveRequest(ctx: AppContext, row: LeaveRow, decision: { status: 'da_duyet' | 'tu_choi'; teacherNote: string }): LeaveRequest {
  const student = ctx.db.select().from(students).where(eq(students.id, row.studentId)).get();
  if (!student) throw notFound('Học sinh');
  const now = ctx.now().toISOString();
  ctx.db
    .update(leaveRequests)
    .set({ status: decision.status, teacherNote: decision.teacherNote, decidedAt: now })
    .where(eq(leaveRequests.id, row.id))
    .run();
  let attendanceCreated = 0;
  let attendanceRemoved = 0;
  if (decision.status === 'da_duyet') attendanceCreated = applyLeaveToAttendance(ctx, row);
  else if (row.status === 'da_duyet') attendanceRemoved = removeLeaveAttendance(ctx.db, row);
  logActivity(ctx, {
    action: decision.status === 'da_duyet' ? 'approve' : 'reject',
    entity: 'leave-requests',
    entityId: row.id,
    classId: student.classId,
    studentId: row.studentId,
    summary: `${decision.status === 'da_duyet' ? 'Duyệt' : 'Từ chối'} đơn xin phép của ${student.fullName} (${rangeLabel(row)})`,
    details: { status: decision.status, previousStatus: row.status, attendanceCreated, attendanceRemoved },
  });
  return getLeaveRequest(ctx.db, row.id);
}

/** Xoá đơn; đơn đã duyệt → gỡ các bản ghi chuyên cần có reason "Đơn xin phép #<id>:…" */
export function deleteLeaveRequest(ctx: AppContext, row: LeaveRow): { removedAttendance: number } {
  const removedAttendance = row.status === 'da_duyet' ? removeLeaveAttendance(ctx.db, row) : 0;
  ctx.db.delete(leaveRequests).where(eq(leaveRequests.id, row.id)).run();
  const student = ctx.db.select({ classId: students.classId, fullName: students.fullName }).from(students).where(eq(students.id, row.studentId)).get();
  logActivity(ctx, {
    action: 'delete',
    entity: 'leave-requests',
    entityId: row.id,
    classId: student?.classId ?? null,
    studentId: row.studentId,
    summary: `Xoá đơn xin phép của ${student?.fullName ?? `học sinh #${row.studentId}`} (${rangeLabel(row)})`,
    details: { status: row.status, attendanceRemoved: removedAttendance },
  });
  return { removedAttendance };
}
