/**
 * Dịch vụ rèn luyện: bảng xếp mức rèn luyện của lớp (HK1, HK2, hè, cả năm tính theo TT22 Điều 8,
 * gợi ý từ vi phạm/khen thưởng/chuyên cần) và lưu hàng loạt.
 */
import { and, eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx } from '../lib/db';
import { conductAssessments } from '../db/schema';
import { HttpError, badRequest } from '../lib/errors';
import { nowIso } from '../lib/util';
import { conductYear, suggestConduct, type ConductStats } from '../../domain';
import type { conductEntrySchema } from '../../shared/schemas';
import { currentSemester, semesterOfDate } from '../../shared/dates';
import type { ConductRow, Level4 } from '../../shared/types';
import { loadClassResults, type ClassResults } from './results';
import { listStudentRows } from './students';

export type ConductEntry = z.infer<typeof conductEntrySchema>;

export interface ConductRowsOptions {
  /** mặc định chỉ học sinh đang học; true = tất cả */
  includeInactive?: boolean;
  /** ngày hôm nay (YYYY-MM-DD, giờ VN) – xác định học kì hiện tại và học kì đã bắt đầu */
  today: string;
  /** điểm thi đua gốc (settings thiDua.basePoints) */
  basePoints: number;
}

type SemKey = '1' | '2';
const SEMS: SemKey[] = ['1', '2'];

function emptyStats(): ConductStats {
  return { violations: 0, violationPoints: 0, severeViolations: 0, commendations: 0, unexcusedAbsences: 0, measures: [] };
}

/** Dựng ConductRow[] từ kết quả lớp đã nạp (loadClassResults) */
export function conductRowsFromResults(res: ClassResults, opts: Pick<ConductRowsOptions, 'today' | 'basePoints'>): ConductRow[] {
  const cls = res.classInfo;
  const started: Record<SemKey, boolean> = { '1': opts.today >= cls.hk1Start, '2': opts.today >= cls.hk2Start };
  const current = String(currentSemester(cls, opts.today)) as SemKey;
  const semOf = (date: string): SemKey => String(semesterOfDate(cls, date)) as SemKey;

  // buổi nghỉ không phép theo học sinh/học kì (ClassResults.attendance chứa mọi bản ghi của các học sinh đang xét)
  const unexcused = new Map<number, Record<SemKey, number>>();
  for (const a of res.attendance) {
    if (a.kind !== 'khong_phep') continue;
    let rec = unexcused.get(a.studentId);
    if (!rec) {
      rec = { '1': 0, '2': 0 };
      unexcused.set(a.studentId, rec);
    }
    rec[semOf(a.date)] += 1;
  }

  return res.students.map((st) => {
    const sr = res.byStudent.get(st.id);
    const stats: ConductRow['stats'] = {
      violations: { '1': 0, '2': 0 },
      violationPoints: { '1': 0, '2': 0 },
      commendations: { '1': 0, '2': 0 },
      absences: { '1': sr?.absences.bySemester['1'] ?? 0, '2': sr?.absences.bySemester['2'] ?? 0 },
    };
    const input: Record<SemKey, ConductStats> = { '1': emptyStats(), '2': emptyStats() };
    for (const v of sr?.violations ?? []) {
      const k = semOf(v.date);
      stats.violations[k] += 1;
      stats.violationPoints[k] += v.points;
      input[k].violations += 1;
      input[k].violationPoints += v.points;
      if (v.severity === 'nang') input[k].severeViolations += 1;
      if (v.measure) input[k].measures.push(v.measure);
    }
    for (const cm of sr?.commendations ?? []) {
      const k = semOf(cm.date);
      stats.commendations[k] += 1;
      input[k].commendations += 1;
    }
    const ue = unexcused.get(st.id);
    for (const k of SEMS) input[k].unexcusedAbsences = ue?.[k] ?? 0;

    // chỉ gợi ý cho học kì đã/đang diễn ra hoặc đã có dữ liệu
    const suggestions: Record<SemKey, { level: Level4; reason: string } | null> = { '1': null, '2': null };
    for (const k of SEMS) {
      const hasData = stats.violations[k] > 0 || stats.commendations[k] > 0 || stats.absences[k] > 0;
      suggestions[k] = hasData || started[k] ? suggestConduct(input[k], opts.basePoints) : null;
    }
    const reason = (suggestions[current] ?? suggestions['1'] ?? suggestions['2'])?.reason ?? '';

    return {
      studentId: st.id,
      studentCode: st.code,
      studentName: st.fullName,
      hk1: sr?.conductRows.hk1 ?? null,
      hk2: sr?.conductRows.hk2 ?? null,
      summer: sr?.conductRows.summer ?? null,
      result: sr?.conduct ?? { hk1: null, hk2: null, summer: null, year: null, final: null },
      suggestion: { hk1: suggestions['1']?.level ?? null, hk2: suggestions['2']?.level ?? null, reason },
      stats,
    };
  });
}

/** Bảng rèn luyện của lớp */
export function buildConductRows(db: DbOrTx, classId: number, opts: ConductRowsOptions): ConductRow[] {
  const res = loadClassResults(db, classId, { includeInactive: opts.includeInactive });
  return conductRowsFromResults(res, opts);
}

function levelOf(db: DbOrTx, studentId: number, semester: number): Level4 | null {
  const row = db
    .select({ level: conductAssessments.level })
    .from(conductAssessments)
    .where(and(eq(conductAssessments.studentId, studentId), eq(conductAssessments.semester, semester)))
    .get();
  return row?.level ?? null;
}

/**
 * Lưu hàng loạt xếp mức rèn luyện (gọi trong transaction). level null → xoá;
 * semester 0 (rèn luyện trong hè) chỉ khi cả năm (từ HK1, HK2 – kể cả entry trước đó trong cùng lô) là Chưa đạt → 400 summer_not_applicable.
 */
export function saveConduct(db: DbOrTx, classId: number, entries: ReadonlyArray<ConductEntry>): { saved: number; deleted: number } {
  const ids = new Set(listStudentRows(db, classId).map((s) => s.id));
  const foreign = [...new Set(entries.map((e) => e.studentId).filter((id) => !ids.has(id)))];
  if (foreign.length > 0) throw badRequest('Có học sinh không thuộc lớp này', { studentIds: foreign });

  const now = nowIso();
  let saved = 0;
  let deleted = 0;
  for (const e of entries) {
    const where = and(eq(conductAssessments.studentId, e.studentId), eq(conductAssessments.semester, e.semester));
    if (e.level === null) {
      deleted += db.delete(conductAssessments).where(where).run().changes;
      continue;
    }
    if (e.semester === 0) {
      const hk1 = levelOf(db, e.studentId, 1);
      const hk2 = levelOf(db, e.studentId, 2);
      const year = conductYear(hk1, hk2);
      if (year !== 'CD') {
        throw new HttpError(
          400,
          'summer_not_applicable',
          'Chỉ nhập kết quả rèn luyện trong hè khi kết quả rèn luyện cả năm (từ HK I, HK II) là Chưa đạt',
          { studentId: e.studentId, hk1, hk2, year },
        );
      }
    }
    db.insert(conductAssessments)
      .values({ studentId: e.studentId, semester: e.semester, level: e.level, comment: e.comment ?? '', updatedAt: now })
      .onConflictDoUpdate({
        target: [conductAssessments.studentId, conductAssessments.semester],
        set: { level: e.level, comment: e.comment, updatedAt: now },
      })
      .run();
    saved += 1;
  }
  return { saved, deleted };
}
