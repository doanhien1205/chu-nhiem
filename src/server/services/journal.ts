/**
 * Sổ chủ nhiệm điện tử: nhật ký tuần, sinh hoạt lớp, biên bản họp phụ huynh, sự kiện, ghi chú
 * + tổng hợp tuần (gợi ý nội dung sinh hoạt lớp) từ vi phạm, chuyên cần, khen thưởng, sổ đầu bài.
 * Mọi hàm nhận `DbOrTx` để dùng được cả trong lẫn ngoài `db.transaction`.
 */
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { attendance, commendations, journalEntries, lessonLogs, students, violations } from '../db/schema';
import { notFound } from '../lib/errors';
import { nowIso, parseJson } from '../lib/util';
import { addDays, weekRange } from '../../shared/dates';
import type { JournalEntry, JournalKind, LessonRating } from '../../shared/types';
import { compareVietnameseName } from './students';

export type JournalRow = typeof journalEntries.$inferSelect;

export interface JournalInput {
  kind: JournalKind;
  date: string;
  weekStart: string | null;
  title: string;
  content: string;
  planNext: string;
  attendees: string[];
}

/** Tổng hợp một tuần của lớp – gợi ý nội dung sinh hoạt lớp (hợp đồng DESIGN.md 9.4) */
export interface JournalWeekSummary {
  weekStart: string;
  weekEnd: string;
  /** số lượt vi phạm */
  violations: number;
  /** số buổi nghỉ (bản ghi chuyên cần) */
  absences: number;
  /** số lượt khen thưởng */
  commendations: number;
  /** số tiết theo xếp loại trong sổ đầu bài */
  lessonRatings: Record<LessonRating, number>;
  /** 5 học sinh vi phạm nhiều nhất (theo điểm trừ rồi số lượt) */
  topViolations: Array<{ studentId: number; studentName: string; count: number; points: number }>;
  /** học sinh có buổi nghỉ trong tuần (nhiều buổi trước) */
  absentStudents: Array<{ studentId: number; studentName: string; count: number; unexcused: number }>;
}

/** Parse cột JSON `attendees` an toàn (chỉ giữ chuỗi) */
function parseAttendees(text: string | null | undefined): string[] {
  const arr = parseJson<unknown>(text, []);
  return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
}

export function toJournalEntry(r: JournalRow): JournalEntry {
  return {
    id: r.id,
    classId: r.classId,
    kind: r.kind,
    date: r.date,
    weekStart: r.weekStart,
    title: r.title,
    content: r.content,
    planNext: r.planNext,
    attendees: parseAttendees(r.attendees),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export interface JournalFilters {
  kind?: JournalKind;
  from?: string;
  to?: string;
}

/** Nhật ký của lớp, mới nhất trước (ngày giảm dần rồi id giảm dần) */
export function listJournal(db: DbOrTx, classId: number, f: JournalFilters = {}): JournalEntry[] {
  const conds = [eq(journalEntries.classId, classId)];
  if (f.kind) conds.push(eq(journalEntries.kind, f.kind));
  if (f.from) conds.push(gte(journalEntries.date, f.from));
  if (f.to) conds.push(lte(journalEntries.date, f.to));
  return db
    .select()
    .from(journalEntries)
    .where(and(...conds))
    .orderBy(desc(journalEntries.date), desc(journalEntries.id))
    .all()
    .map(toJournalEntry);
}

export function getJournalRow(db: DbOrTx, id: number): JournalRow | undefined {
  return db.select().from(journalEntries).where(eq(journalEntries.id, id)).get();
}

export function requireJournalRow(db: DbOrTx, id: number): JournalRow {
  const row = getJournalRow(db, id);
  if (!row) throw notFound('Nhật ký');
  return row;
}

/** `weekStart` của nhật ký tuần: gửi lên thì chuẩn hoá về đầu tuần, không gửi thì tính từ `date`; loại khác giữ nguyên */
function resolveWeekStart(kind: JournalKind, date: string, weekStart: string | null, weekStartsOn: 0 | 1): string | null {
  if (kind !== 'tuan') return weekStart;
  return weekRange(weekStart ?? date, weekStartsOn).from;
}

export function insertJournal(db: DbOrTx, classId: number, input: JournalInput, weekStartsOn: 0 | 1): JournalRow {
  const now = nowIso();
  return db
    .insert(journalEntries)
    .values({
      classId,
      kind: input.kind,
      date: input.date,
      weekStart: resolveWeekStart(input.kind, input.date, input.weekStart, weekStartsOn),
      title: input.title,
      content: input.content,
      planNext: input.planNext,
      attendees: JSON.stringify(input.attendees),
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

/**
 * Cập nhật từng phần. Với nhật ký tuần: gửi `weekStart` → dùng (chuẩn hoá về đầu tuần); gửi `weekStart: null`
 * hoặc đổi `date` mà không gửi `weekStart` → tính lại từ `date`; còn lại giữ nguyên.
 */
export function updateJournal(db: DbOrTx, existing: JournalRow, patch: Partial<JournalInput>, weekStartsOn: 0 | 1): JournalRow {
  const kind = patch.kind ?? existing.kind;
  const date = patch.date ?? existing.date;
  let weekStart: string | null;
  if (patch.weekStart !== undefined) weekStart = patch.weekStart;
  else if (patch.date !== undefined) weekStart = kind === 'tuan' ? null : existing.weekStart;
  else weekStart = existing.weekStart;
  return (
    db
      .update(journalEntries)
      .set({
        kind,
        date,
        weekStart: resolveWeekStart(kind, date, weekStart, weekStartsOn),
        title: patch.title,
        content: patch.content,
        planNext: patch.planNext,
        attendees: patch.attendees === undefined ? undefined : JSON.stringify(patch.attendees),
        updatedAt: nowIso(),
      })
      .where(eq(journalEntries.id, existing.id))
      .returning()
      .get() ?? existing
  );
}

export function deleteJournal(db: DbOrTx, id: number): void {
  db.delete(journalEntries).where(eq(journalEntries.id, id)).run();
}

// ---------- Tổng hợp tuần ----------

const TOP_VIOLATIONS = 5;

/**
 * Tổng hợp tuần [weekStart, weekStart+6] của lớp (mọi học sinh của lớp, kể cả đã chuyển đi trong tuần):
 * số lượt vi phạm + top 5 học sinh (điểm trừ rồi số lượt rồi tên), số buổi nghỉ + danh sách học sinh nghỉ
 * (số buổi giảm dần rồi tên), số lượt khen thưởng, số tiết theo xếp loại trong sổ đầu bài.
 * `weekStart` được chuẩn hoá về đầu tuần theo `weekStartsOn`.
 */
export function journalWeekSummary(db: DbOrTx, classId: number, weekStart: string, weekStartsOn: 0 | 1): JournalWeekSummary {
  const from = weekRange(weekStart, weekStartsOn).from;
  const to = addDays(from, 6);
  const studentRows = db.select({ id: students.id, fullName: students.fullName }).from(students).where(eq(students.classId, classId)).all();
  const names = new Map(studentRows.map((s) => [s.id, s.fullName]));
  const ids = studentRows.map((s) => s.id);

  const vRows = ids.length
    ? db
        .select({ studentId: violations.studentId, points: violations.points })
        .from(violations)
        .where(and(inArray(violations.studentId, ids), gte(violations.date, from), lte(violations.date, to)))
        .all()
    : [];
  const aRows = ids.length
    ? db
        .select({ studentId: attendance.studentId, kind: attendance.kind })
        .from(attendance)
        .where(and(inArray(attendance.studentId, ids), gte(attendance.date, from), lte(attendance.date, to)))
        .all()
    : [];
  const cCount = ids.length
    ? db
        .select({ id: commendations.id })
        .from(commendations)
        .where(and(inArray(commendations.studentId, ids), gte(commendations.date, from), lte(commendations.date, to)))
        .all().length
    : 0;
  const lRows = db
    .select({ rating: lessonLogs.rating })
    .from(lessonLogs)
    .where(and(eq(lessonLogs.classId, classId), gte(lessonLogs.date, from), lte(lessonLogs.date, to)))
    .orderBy(asc(lessonLogs.date))
    .all();

  const byViolator = new Map<number, { count: number; points: number }>();
  for (const v of vRows) {
    const cur = byViolator.get(v.studentId) ?? { count: 0, points: 0 };
    cur.count += 1;
    cur.points += v.points;
    byViolator.set(v.studentId, cur);
  }
  const topViolations = [...byViolator.entries()]
    .map(([studentId, x]) => ({ studentId, studentName: names.get(studentId) ?? '', count: x.count, points: x.points }))
    .sort((a, b) => b.points - a.points || b.count - a.count || compareVietnameseName(a.studentName, b.studentName))
    .slice(0, TOP_VIOLATIONS);

  const byAbsent = new Map<number, { count: number; unexcused: number }>();
  for (const a of aRows) {
    const cur = byAbsent.get(a.studentId) ?? { count: 0, unexcused: 0 };
    cur.count += 1;
    if (a.kind === 'khong_phep') cur.unexcused += 1;
    byAbsent.set(a.studentId, cur);
  }
  const absentStudents = [...byAbsent.entries()]
    .map(([studentId, x]) => ({ studentId, studentName: names.get(studentId) ?? '', count: x.count, unexcused: x.unexcused }))
    .sort((a, b) => b.count - a.count || b.unexcused - a.unexcused || compareVietnameseName(a.studentName, b.studentName));

  const lessonRatings: Record<LessonRating, number> = { tot: 0, kha: 0, trung_binh: 0, yeu: 0 };
  for (const l of lRows) if (l.rating) lessonRatings[l.rating] += 1;

  return {
    weekStart: from,
    weekEnd: to,
    violations: vRows.length,
    absences: aRows.length,
    commendations: cCount,
    lessonRatings,
    topViolations,
    absentStudents,
  };
}
