/**
 * Sổ đầu bài điện tử: từng tiết học của lớp (UNIQUE theo lớp, ngày, tiết) + tổng hợp xếp loại tiết.
 */
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { lessonLogs, subjects } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { nowIso, parseJson } from '../lib/util';
import type { LessonLog, LessonRating } from '../../shared/types';
import { requireStudentsInClass } from './violations';

export type LessonLogRow = typeof lessonLogs.$inferSelect;

export interface LessonLogEntryInput {
  date: string;
  period: number;
  subjectId: number | null;
  subjectName: string;
  teacherName: string;
  content: string;
  rating: LessonRating | null;
  absentStudentIds: number[];
  note: string;
  /** true = xoá tiết này */
  remove?: boolean;
}

export type RatingCounts = Record<LessonRating, number>;

export interface LessonSummary {
  from: string;
  to: string;
  /** số tiết theo xếp loại (tiết chưa xếp loại không tính) */
  byRating: RatingCounts;
  /** theo ngày (ngày tăng dần); total = mọi tiết trong ngày, kể cả chưa xếp loại */
  byDay: Array<{ date: string } & RatingCounts & { total: number }>;
  /** theo môn (tổng tiết giảm dần rồi tên); tiết không rõ môn gộp vào "(Chưa rõ môn)" */
  bySubject: Array<{ subjectName: string } & RatingCounts & { total: number }>;
}

const EMPTY_RATINGS = (): RatingCounts => ({ tot: 0, kha: 0, trung_binh: 0, yeu: 0 });
export const UNKNOWN_SUBJECT_LABEL = '(Chưa rõ môn)';

/** Parse cột JSON `absent_student_ids` an toàn (chỉ giữ số nguyên dương) */
function parseAbsentIds(text: string | null | undefined): number[] {
  const arr = parseJson<unknown>(text, []);
  return Array.isArray(arr) ? arr.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0) : [];
}

export function toLessonLog(r: LessonLogRow): LessonLog {
  return {
    id: r.id,
    classId: r.classId,
    date: r.date,
    period: r.period,
    subjectId: r.subjectId,
    subjectName: r.subjectName,
    teacherName: r.teacherName,
    content: r.content,
    rating: r.rating,
    absentStudentIds: parseAbsentIds(r.absentStudentIds),
    note: r.note,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/** Tiết học của lớp trong [from, to], sắp ngày rồi tiết tăng dần */
export function listLessonLogs(db: DbOrTx, classId: number, from: string, to: string): LessonLog[] {
  return db
    .select()
    .from(lessonLogs)
    .where(and(eq(lessonLogs.classId, classId), gte(lessonLogs.date, from), lte(lessonLogs.date, to)))
    .orderBy(asc(lessonLogs.date), asc(lessonLogs.period), asc(lessonLogs.id))
    .all()
    .map(toLessonLog);
}

export function getLessonLogRow(db: DbOrTx, id: number): LessonLogRow | undefined {
  return db.select().from(lessonLogs).where(eq(lessonLogs.id, id)).get();
}

export function requireLessonLogRow(db: DbOrTx, id: number): LessonLogRow {
  const row = getLessonLogRow(db, id);
  if (!row) throw notFound('Tiết học');
  return row;
}

export function deleteLessonLog(db: DbOrTx, id: number): void {
  db.delete(lessonLogs).where(eq(lessonLogs.id, id)).run();
}

/**
 * Ghi nhiều tiết: upsert theo UNIQUE(classId, date, period); `remove: true` → xoá tiết (date, period).
 * `subjectId` phải là môn của lớp (400); có `subjectId` mà `subjectName` rỗng → điền tên môn (teacherName rỗng → GV bộ môn).
 * `absentStudentIds` phải thuộc lớp (400), trùng id được gộp. Cùng (date, period) xuất hiện nhiều lần → mục sau thắng.
 * Trả về các tiết của lớp trong khoảng [min(date), max(date)] của các mục gửi lên.
 */
export function upsertLessonLogs(db: DbOrTx, classId: number, entries: ReadonlyArray<LessonLogEntryInput>): LessonLog[] {
  if (entries.length === 0) return [];
  const kept = entries.filter((e) => !e.remove);
  const subjectIds = [...new Set(kept.map((e) => e.subjectId).filter((x): x is number => x !== null))];
  const subjectMap = new Map<number, { name: string; teacherName: string }>();
  if (subjectIds.length) {
    for (const s of db
      .select({ id: subjects.id, name: subjects.name, teacherName: subjects.teacherName })
      .from(subjects)
      .where(and(eq(subjects.classId, classId), inArray(subjects.id, subjectIds)))
      .all()) {
      subjectMap.set(s.id, { name: s.name, teacherName: s.teacherName });
    }
    const foreign = subjectIds.filter((id) => !subjectMap.has(id));
    if (foreign.length) throw badRequest('Có môn học không thuộc lớp này', { subjectIds: foreign });
  }
  requireStudentsInClass(
    db,
    classId,
    kept.flatMap((e) => e.absentStudentIds),
  );

  const now = nowIso();
  for (const e of entries) {
    if (e.remove) {
      db.delete(lessonLogs)
        .where(and(eq(lessonLogs.classId, classId), eq(lessonLogs.date, e.date), eq(lessonLogs.period, e.period)))
        .run();
      continue;
    }
    const subject = e.subjectId === null ? undefined : subjectMap.get(e.subjectId);
    const values = {
      subjectId: e.subjectId,
      subjectName: e.subjectName || subject?.name || '',
      teacherName: e.teacherName || subject?.teacherName || '',
      content: e.content,
      rating: e.rating,
      absentStudentIds: JSON.stringify([...new Set(e.absentStudentIds)]),
      note: e.note,
      updatedAt: now,
    };
    db.insert(lessonLogs)
      .values({ classId, date: e.date, period: e.period, ...values, createdAt: now })
      .onConflictDoUpdate({ target: [lessonLogs.classId, lessonLogs.date, lessonLogs.period], set: values })
      .run();
  }
  const dates = entries.map((e) => e.date).sort();
  return listLessonLogs(db, classId, dates[0]!, dates[dates.length - 1]!);
}

/** Tổng hợp xếp loại tiết của lớp trong [from, to] theo xếp loại, theo ngày, theo môn */
export function lessonSummary(db: DbOrTx, classId: number, from: string, to: string): LessonSummary {
  const rows = db
    .select({ date: lessonLogs.date, rating: lessonLogs.rating, subjectId: lessonLogs.subjectId, subjectName: lessonLogs.subjectName })
    .from(lessonLogs)
    .where(and(eq(lessonLogs.classId, classId), gte(lessonLogs.date, from), lte(lessonLogs.date, to)))
    .orderBy(asc(lessonLogs.date), asc(lessonLogs.period))
    .all();
  const subjectIds = [...new Set(rows.map((r) => r.subjectId).filter((x): x is number => x !== null))];
  const subjectNames = new Map<number, string>();
  if (subjectIds.length) {
    for (const s of db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(inArray(subjects.id, subjectIds)).all()) subjectNames.set(s.id, s.name);
  }

  const byRating = EMPTY_RATINGS();
  const byDayMap = new Map<string, LessonSummary['byDay'][number]>();
  const bySubjectMap = new Map<string, LessonSummary['bySubject'][number]>();
  for (const r of rows) {
    const day = byDayMap.get(r.date) ?? { date: r.date, ...EMPTY_RATINGS(), total: 0 };
    byDayMap.set(r.date, day);
    const name = r.subjectName || (r.subjectId !== null ? subjectNames.get(r.subjectId) : undefined) || UNKNOWN_SUBJECT_LABEL;
    const sub = bySubjectMap.get(name) ?? { subjectName: name, ...EMPTY_RATINGS(), total: 0 };
    bySubjectMap.set(name, sub);
    day.total += 1;
    sub.total += 1;
    if (r.rating) {
      byRating[r.rating] += 1;
      day[r.rating] += 1;
      sub[r.rating] += 1;
    }
  }
  return {
    from,
    to,
    byRating,
    byDay: [...byDayMap.values()],
    bySubject: [...bySubjectMap.values()].sort((a, b) => b.total - a.total || a.subjectName.localeCompare(b.subjectName, 'vi')),
  };
}
