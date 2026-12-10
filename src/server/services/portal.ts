/**
 * Dịch vụ cổng phụ huynh (DESIGN.md mục 9.5).
 *
 * Nguyên tắc: mọi dữ liệu trả về chỉ thuộc về học sinh đã đăng nhập; học sinh khác trong sơ đồ chỗ ngồi
 * được ẩn danh (chỉ còn `occupied` + chữ cái đầu tên). Không import service sơ đồ/quỹ (viết song song) –
 * truy vấn bảng trực tiếp và tự tính trạng thái nộp tiền theo quy tắc 9.2.
 */
import { and, asc, desc, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import type { AppContext } from '../context';
import {
  announcements,
  attendance,
  classes,
  contactLogs,
  fundItems,
  fundPayments,
  fundTransactions,
  guardians,
  leaveRequests,
  seatingLayouts,
  students,
  violations,
} from '../db/schema';
import { badRequest } from '../lib/errors';
import { parseJson, todayVN } from '../lib/util';
import { currentSemester, diffDays, formatDateVN, periodOfSemester } from '../../shared/dates';
import type {
  Announcement,
  AttendanceRecord,
  ClassInfo,
  ContactLog,
  FundItem,
  FundPayment,
  FundPaymentStatus,
  FundStudentItemStatus,
  LeaveRequest,
  PortalOverview,
  PortalSeating,
  PortalSession,
  PortalSettings,
  Seat,
  SeatingRoom,
} from '../../shared/types';
import type { z } from 'zod';
import type { portalFeedbackSchema, portalLeaveRequestSchema } from '../../shared/schemas';
import { toAttendanceRecord, toClassInfo, toStudent, type ClassRow, type GuardianRow, type StudentRow } from './mappers';
import { loadStudentResults, summarizeAbsences, toViolation } from './results';
import { logActivity } from './activity';
import type { PortalIdentity } from '../portalAuth';

export type PortalLeaveRequestInput = z.infer<typeof portalLeaveRequestSchema>;
export type PortalFeedbackInput = z.infer<typeof portalFeedbackSchema>;

// ---------- Mapper cục bộ (bảng mở rộng) ----------

const DEFAULT_ROOM: SeatingRoom = { rows: 0, cols: 0, deskType: 'double', aisles: [], teacherDesk: 'center', door: 'front-left', windowsSide: 'left' };

function parseRoom(text: string): SeatingRoom {
  const raw = parseJson<Partial<SeatingRoom> | null>(text, null);
  if (!raw || typeof raw !== 'object') return DEFAULT_ROOM;
  return {
    rows: Number(raw.rows) || 0,
    cols: Number(raw.cols) || 0,
    deskType: raw.deskType === 'single' ? 'single' : 'double',
    aisles: Array.isArray(raw.aisles) ? raw.aisles.filter((x): x is number => typeof x === 'number') : [],
    teacherDesk: raw.teacherDesk ?? 'center',
    door: raw.door ?? 'front-left',
    windowsSide: raw.windowsSide ?? 'left',
  };
}

function parseSeats(text: string): Seat[] {
  const raw = parseJson<unknown>(text, []);
  if (!Array.isArray(raw)) return [];
  const out: Seat[] = [];
  for (const s of raw as Array<Partial<Seat>>) {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string') continue;
    out.push({
      id: s.id,
      row: Number(s.row) || 0,
      col: Number(s.col) || 0,
      side: s.side === 1 ? 1 : 0,
      studentId: typeof s.studentId === 'number' ? s.studentId : null,
      locked: Boolean(s.locked),
    });
  }
  return out;
}

export function toFundItem(r: typeof fundItems.$inferSelect): FundItem {
  return {
    id: r.id,
    classId: r.classId,
    name: r.name,
    kind: r.kind,
    amount: r.amount,
    dueDate: r.dueDate ?? null,
    semester: r.semester === 1 || r.semester === 2 ? r.semester : null,
    description: r.description,
    isActive: r.isActive,
    createdAt: r.createdAt,
  };
}

export function toFundPayment(r: typeof fundPayments.$inferSelect): FundPayment {
  return {
    id: r.id,
    itemId: r.itemId,
    studentId: r.studentId,
    amount: r.amount,
    paidAt: r.paidAt,
    method: r.method,
    exempt: r.exempt,
    note: r.note,
    createdAt: r.createdAt,
  };
}

export function toAnnouncement(r: typeof announcements.$inferSelect): Announcement {
  return {
    id: r.id,
    classId: r.classId,
    title: r.title,
    body: r.body,
    pinned: r.pinned,
    audience: r.audience,
    publishAt: r.publishAt,
    expiresAt: r.expiresAt ?? null,
    sentCount: r.sentCount,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export function toLeaveRequest(r: typeof leaveRequests.$inferSelect, names?: { studentName?: string; guardianName?: string | null }): LeaveRequest {
  return {
    id: r.id,
    studentId: r.studentId,
    studentName: names?.studentName,
    guardianId: r.guardianId ?? null,
    guardianName: names?.guardianName ?? null,
    fromDate: r.fromDate,
    toDate: r.toDate,
    sessions: r.sessions,
    reason: r.reason,
    status: r.status,
    source: r.source,
    teacherNote: r.teacherNote,
    decidedAt: r.decidedAt ?? null,
    createdAt: r.createdAt,
  };
}

export function toContactLog(r: typeof contactLogs.$inferSelect, names?: { studentName?: string; guardianName?: string | null }): ContactLog {
  return {
    id: r.id,
    studentId: r.studentId,
    guardianId: r.guardianId ?? null,
    date: r.date,
    channel: r.channel,
    direction: r.direction,
    subject: r.subject,
    content: r.content,
    outcome: r.outcome,
    followUpDate: r.followUpDate ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    studentName: names?.studentName,
    guardianName: names?.guardianName ?? null,
  };
}

// ---------- Danh tính ----------

/** Học sinh + phụ huynh + lớp của phiên phụ huynh */
export interface PortalPrincipal {
  student: StudentRow;
  guardian: GuardianRow;
  cls: ClassRow;
}

/**
 * Tìm học sinh theo mã (không phân biệt hoa thường, mọi lớp – ưu tiên lớp hiện tại) có phụ huynh
 * với `phone` hoặc `zaloPhone` bằng `phone` (đã chuẩn hoá 0xxxxxxxxx). Không có → undefined.
 */
export function findPortalLogin(db: DbOrTx, studentCode: string, phone: string): PortalPrincipal | undefined {
  const code = studentCode.trim();
  if (!code || !phone) return undefined;
  const candidates = db
    .select({ s: students, c: classes })
    .from(students)
    .innerJoin(classes, eq(classes.id, students.classId))
    .where(sql`lower(${students.code}) = lower(${code})`)
    .orderBy(desc(classes.isCurrent), desc(classes.schoolYear), sql`case when ${students.status} = 'active' then 0 else 1 end`, asc(students.id))
    .all();
  for (const { s, c } of candidates) {
    const g = db
      .select()
      .from(guardians)
      .where(and(eq(guardians.studentId, s.id), or(eq(guardians.phone, phone), eq(guardians.zaloPhone, phone))))
      .orderBy(desc(guardians.isPrimary), asc(guardians.id))
      .get();
    if (g) return { student: s, guardian: g, cls: c };
  }
  return undefined;
}

/** Nạp lại danh tính từ cookie; học sinh/phụ huynh không còn (hoặc không khớp nhau) → undefined */
export function loadPortalPrincipal(db: DbOrTx, id: PortalIdentity): PortalPrincipal | undefined {
  const row = db
    .select({ s: students, g: guardians, c: classes })
    .from(guardians)
    .innerJoin(students, eq(students.id, guardians.studentId))
    .innerJoin(classes, eq(classes.id, students.classId))
    .where(and(eq(guardians.id, id.guardianId), eq(students.id, id.studentId)))
    .get();
  return row ? { student: row.s, guardian: row.g, cls: row.c } : undefined;
}

export function toPortalSession(p: PortalPrincipal): PortalSession {
  return {
    studentId: p.student.id,
    guardianId: p.guardian.id,
    studentName: p.student.fullName,
    guardianName: p.guardian.name,
    className: p.cls.name,
    schoolYear: p.cls.schoolYear,
  };
}

// ---------- Các phần của tổng quan ----------

/** Chữ cái đầu của TÊN (từ cuối cùng): "Nguyễn Văn An" → "A" */
export function nameInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const given = parts[parts.length - 1] ?? '';
  return given ? given.charAt(0).toLocaleUpperCase('vi') : '';
}

/** Sơ đồ chỗ ngồi đang dùng của lớp, ẩn danh học sinh khác */
export function portalSeating(db: DbOrTx, classId: number, studentId: number): PortalSeating | null {
  const layout = db
    .select()
    .from(seatingLayouts)
    .where(and(eq(seatingLayouts.classId, classId), eq(seatingLayouts.isActive, true)))
    .orderBy(desc(seatingLayouts.updatedAt), desc(seatingLayouts.id))
    .get();
  if (!layout) return null;
  const nameById = new Map<number, string>();
  for (const s of db.select({ id: students.id, fullName: students.fullName }).from(students).where(eq(students.classId, classId)).all()) {
    nameById.set(s.id, s.fullName);
  }
  let mySeatId: string | null = null;
  const seats = parseSeats(layout.seats).map((seat) => {
    const name = seat.studentId !== null ? nameById.get(seat.studentId) : undefined;
    const occupied = name !== undefined;
    const mine = occupied && seat.studentId === studentId;
    if (mine) mySeatId = seat.id;
    return { id: seat.id, row: seat.row, col: seat.col, side: seat.side, occupied, mine, initials: occupied ? nameInitials(name) : '' };
  });
  return { room: parseRoom(layout.room), seats, mySeatId, layoutName: layout.name, updatedAt: layout.updatedAt };
}

export function portalScores(db: DbOrTx, studentId: number, classInfo: ClassInfo, today: string, absenceLimit?: number): PortalOverview['scores'] {
  const results = loadStudentResults(db, studentId, { absenceLimit });
  if (!results) return null;
  const semester = currentSemester(classInfo, today);
  const period = periodOfSemester(semester);
  const key = semester === 1 ? '1' : '2';
  return {
    period,
    subjects: results.academics.semesters[key].map((r) => ({ name: r.name, kind: r.kind, value: r.kind === 'score' ? r.average : r.level })),
    academic: results.academics.academic[period].level,
    conduct: semester === 1 ? results.conduct.hk1 : results.conduct.hk2,
  };
}

export function portalAttendance(db: DbOrTx, studentId: number, classInfo: ClassInfo, recentLimit = 10): PortalOverview['attendance'] {
  const rows: AttendanceRecord[] = db
    .select()
    .from(attendance)
    .where(eq(attendance.studentId, studentId))
    // 'sang' > 'chieu' theo bảng chữ cái → desc để buổi sáng đứng trước trong cùng ngày
    .orderBy(desc(attendance.date), desc(attendance.session), desc(attendance.id))
    .all()
    .map(toAttendanceRecord);
  const sum = summarizeAbsences(rows, classInfo);
  return { total: sum.total, excused: sum.excused, unexcused: sum.unexcused, recent: rows.slice(0, recentLimit) };
}

export function portalViolations(db: DbOrTx, studentId: number, recentLimit = 5): PortalOverview['violations'] {
  const rows = db
    .select()
    .from(violations)
    .where(eq(violations.studentId, studentId))
    .orderBy(desc(violations.date), desc(violations.id))
    .all()
    .map(toViolation);
  return {
    count: rows.length,
    recent: rows.slice(0, recentLimit).map((v) => ({ id: v.id, date: v.date, title: v.title, severity: v.severity, measure: v.measure })),
  };
}

/** Trạng thái nộp tiền (quy tắc 9.2): mien → du (Σ ≥ amount) → thieu (0 < Σ < amount) → chua */
export function fundStatusOf(amountDue: number, payments: ReadonlyArray<FundPayment>): { paid: number; status: FundPaymentStatus } {
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  if (payments.some((p) => p.exempt)) return { paid, status: 'mien' };
  if (paid >= amountDue) return { paid, status: 'du' };
  if (paid > 0) return { paid, status: 'thieu' };
  return { paid, status: 'chua' };
}

export function portalFund(db: DbOrTx, classId: number, studentId: number): PortalOverview['fund'] {
  const items = db
    .select()
    .from(fundItems)
    .where(and(eq(fundItems.classId, classId), eq(fundItems.isActive, true)))
    // hạn nộp gần trước; khoản không có hạn xếp cuối (SQLite xếp NULL trước khi ASC)
    .orderBy(sql`${fundItems.dueDate} is null`, asc(fundItems.dueDate), asc(fundItems.createdAt), asc(fundItems.id))
    .all()
    .map(toFundItem);
  const byItem = new Map<number, FundPayment[]>();
  if (items.length) {
    const rows = db
      .select()
      .from(fundPayments)
      .where(
        and(
          eq(fundPayments.studentId, studentId),
          inArray(
            fundPayments.itemId,
            items.map((i) => i.id),
          ),
        ),
      )
      .orderBy(asc(fundPayments.paidAt), asc(fundPayments.id))
      .all();
    for (const r of rows) {
      const list = byItem.get(r.itemId);
      if (list) list.push(toFundPayment(r));
      else byItem.set(r.itemId, [toFundPayment(r)]);
    }
  }
  const statuses: Array<{ item: FundItem } & FundStudentItemStatus> = items.map((item) => {
    const payments = byItem.get(item.id) ?? [];
    const { paid, status } = fundStatusOf(item.amount, payments);
    return { item, itemId: item.id, amountDue: item.amount, paid, status, payments };
  });
  const totals = db
    .select({ type: fundTransactions.type, total: sql<number>`coalesce(sum(${fundTransactions.amount}), 0)` })
    .from(fundTransactions)
    .where(eq(fundTransactions.classId, classId))
    .groupBy(fundTransactions.type)
    .all();
  const thu = totals.find((t) => t.type === 'thu')?.total ?? 0;
  const chi = totals.find((t) => t.type === 'chi')?.total ?? 0;
  return { items: statuses, classBalance: Number(thu) - Number(chi) };
}

/** Thông báo dành cho phụ huynh (audience phu_huynh/tat_ca), đã đến giờ đăng và chưa hết hạn; ghim trước, mới trước */
export function listPortalAnnouncements(db: DbOrTx, classId: number, nowIso: string): Announcement[] {
  return db
    .select()
    .from(announcements)
    .where(
      and(
        eq(announcements.classId, classId),
        inArray(announcements.audience, ['phu_huynh', 'tat_ca']),
        lte(announcements.publishAt, nowIso),
        or(isNull(announcements.expiresAt), gt(announcements.expiresAt, nowIso)),
      ),
    )
    .orderBy(desc(announcements.pinned), desc(announcements.publishAt), desc(announcements.id))
    .all()
    .map(toAnnouncement);
}

function guardianNamesOf(db: DbOrTx, studentId: number): Map<number, string> {
  const m = new Map<number, string>();
  for (const g of db.select({ id: guardians.id, name: guardians.name }).from(guardians).where(eq(guardians.studentId, studentId)).all()) m.set(g.id, g.name);
  return m;
}

/** Đơn xin phép của học sinh (mới nhất trước) */
export function listPortalLeaveRequests(db: DbOrTx, p: PortalPrincipal, limit = 100): LeaveRequest[] {
  const names = guardianNamesOf(db, p.student.id);
  return db
    .select()
    .from(leaveRequests)
    .where(eq(leaveRequests.studentId, p.student.id))
    .orderBy(desc(leaveRequests.createdAt), desc(leaveRequests.id))
    .limit(limit)
    .all()
    .map((r) => toLeaveRequest(r, { studentName: p.student.fullName, guardianName: r.guardianId !== null ? (names.get(r.guardianId) ?? null) : null }));
}

export const PORTAL_LEAVE_MAX_DAYS = 30;

/** Phụ huynh gửi đơn xin nghỉ: status cho_duyet, source portal; ghi activity_log */
export function createPortalLeaveRequest(ctx: AppContext, p: PortalPrincipal, input: PortalLeaveRequestInput): LeaveRequest {
  if (input.fromDate > input.toDate) throw badRequest('Ngày bắt đầu phải không muộn hơn ngày kết thúc', { fromDate: input.fromDate, toDate: input.toDate });
  const days = diffDays(input.fromDate, input.toDate) + 1;
  if (days > PORTAL_LEAVE_MAX_DAYS) throw badRequest(`Đơn xin nghỉ không quá ${PORTAL_LEAVE_MAX_DAYS} ngày`, { days });
  const row = ctx.db
    .insert(leaveRequests)
    .values({
      studentId: p.student.id,
      guardianId: p.guardian.id,
      fromDate: input.fromDate,
      toDate: input.toDate,
      sessions: input.sessions,
      reason: input.reason,
      status: 'cho_duyet',
      source: 'portal',
      teacherNote: '',
      decidedAt: null,
      createdAt: ctx.now().toISOString(),
    })
    .returning()
    .get();
  const range = input.fromDate === input.toDate ? formatDateVN(input.fromDate) : `${formatDateVN(input.fromDate)} – ${formatDateVN(input.toDate)}`;
  logActivity(ctx, {
    actor: 'phu_huynh',
    actorDetail: p.guardian.name,
    action: 'create',
    entity: 'leave_requests',
    entityId: row.id,
    classId: p.cls.id,
    studentId: p.student.id,
    summary: `Phụ huynh ${p.guardian.name} gửi đơn xin nghỉ cho ${p.student.fullName} (${range})`,
    details: { fromDate: input.fromDate, toDate: input.toDate, sessions: input.sessions },
  });
  return toLeaveRequest(row, { studentName: p.student.fullName, guardianName: p.guardian.name });
}

/** Phụ huynh góp ý → nhật ký liên lạc (channel cong_phu_huynh, direction ph_den_gvcn); ghi activity_log */
export function createPortalFeedback(ctx: AppContext, p: PortalPrincipal, input: PortalFeedbackInput): ContactLog {
  const now = ctx.now();
  const iso = now.toISOString();
  const row = ctx.db
    .insert(contactLogs)
    .values({
      studentId: p.student.id,
      guardianId: p.guardian.id,
      date: todayVN(now),
      channel: 'cong_phu_huynh',
      direction: 'ph_den_gvcn',
      subject: input.subject,
      content: input.content,
      outcome: '',
      followUpDate: null,
      createdAt: iso,
      updatedAt: iso,
    })
    .returning()
    .get();
  logActivity(ctx, {
    actor: 'phu_huynh',
    actorDetail: p.guardian.name,
    action: 'create',
    entity: 'contact_logs',
    entityId: row.id,
    classId: p.cls.id,
    studentId: p.student.id,
    summary: `Phụ huynh ${p.guardian.name} gửi góp ý${input.subject ? `: ${input.subject}` : ''}`,
    details: { subject: input.subject },
  });
  return toContactLog(row, { studentName: p.student.fullName, guardianName: p.guardian.name });
}

// ---------- Tổng quan ----------

export function buildPortalOverview(ctx: AppContext, p: PortalPrincipal, settings: PortalSettings): PortalOverview {
  const db = ctx.db;
  const now = ctx.now();
  const today = todayVN(now);
  const classInfo = toClassInfo(p.cls);
  const student = toStudent(p.student);
  return {
    session: toPortalSession(p),
    settings,
    classInfo: {
      name: classInfo.name,
      schoolYear: classInfo.schoolYear,
      schoolName: classInfo.schoolName,
      teacherName: classInfo.teacherName,
      teacherPhone: classInfo.teacherPhone,
    },
    student: {
      id: student.id,
      code: student.code,
      fullName: student.fullName,
      gender: student.gender,
      role: student.role,
      groupNo: student.groupNo,
      status: student.status,
    },
    seating: settings.showSeating ? portalSeating(db, p.cls.id, p.student.id) : null,
    scores: settings.showScores ? portalScores(db, p.student.id, classInfo, today, ctx.settings.alertThresholds().absenceLimit) : null,
    attendance: settings.showAttendance ? portalAttendance(db, p.student.id, classInfo) : null,
    violations: settings.showViolations ? portalViolations(db, p.student.id) : null,
    fund: settings.showFund ? portalFund(db, p.cls.id, p.student.id) : null,
    announcements: settings.showAnnouncements ? listPortalAnnouncements(db, p.cls.id, now.toISOString()) : [],
    leaveRequests: listPortalLeaveRequests(db, p, 10),
    today,
  };
}
