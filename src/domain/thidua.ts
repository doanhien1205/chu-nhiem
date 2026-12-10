/**
 * Điểm thi đua tuần (thực tiễn nhà trường, không phải quy định của Bộ):
 * điểm = điểm gốc − Σ điểm trừ vi phạm + Σ điểm cộng khen thưởng; xếp hạng giảm dần.
 */
import { compareVietnameseNames } from './util';

export interface ThiDuaEntry {
  studentId: number;
  /** YYYY-MM-DD */
  date: string;
  /** điểm trừ (violation) hoặc điểm cộng (commendation), luôn là số không âm */
  points: number;
  kind: 'violation' | 'commendation';
}

export interface ThiDuaRow {
  studentId: number;
  studentName: string;
  /** số vi phạm trong khoảng */
  violations: number;
  /** tổng điểm trừ */
  points: number;
  /** tổng điểm cộng */
  commendationPoints: number;
  /** điểm thi đua = basePoints − points + commendationPoints */
  thiDuaPoints: number;
  /** hạng (1 là cao nhất; đồng điểm thì đồng hạng, hạng kế tiếp bị nhảy) */
  rank: number;
}

/**
 * Tính điểm thi đua từng học sinh trong khoảng [from, to] (bao gồm hai đầu).
 * Mọi học sinh trong `students` đều có dòng (không vi phạm → đủ điểm gốc).
 * Kết quả sắp xếp theo hạng tăng dần rồi theo tên (kiểu Việt Nam).
 */
export function weeklyPoints(
  entries: ReadonlyArray<ThiDuaEntry>,
  students: ReadonlyArray<{ id: number; name: string }>,
  from: string,
  to: string,
  basePoints: number,
): ThiDuaRow[] {
  const rows = new Map<number, ThiDuaRow>();
  for (const s of students) {
    rows.set(s.id, {
      studentId: s.id,
      studentName: s.name,
      violations: 0,
      points: 0,
      commendationPoints: 0,
      thiDuaPoints: basePoints,
      rank: 0,
    });
  }
  for (const e of entries) {
    if (e.date < from || e.date > to) continue;
    const row = rows.get(e.studentId);
    if (!row) continue;
    if (e.kind === 'violation') {
      row.violations++;
      row.points += e.points;
    } else {
      row.commendationPoints += e.points;
    }
  }
  const list = [...rows.values()];
  for (const r of list) r.thiDuaPoints = basePoints - r.points + r.commendationPoints;

  // Xếp hạng kiểu "1, 1, 3": đồng điểm đồng hạng.
  const sortedByPoints = [...list].sort((a, b) => b.thiDuaPoints - a.thiDuaPoints);
  let prevPoints: number | null = null;
  let prevRank = 0;
  sortedByPoints.forEach((r, i) => {
    if (prevPoints === null || r.thiDuaPoints !== prevPoints) {
      prevRank = i + 1;
      prevPoints = r.thiDuaPoints;
    }
    r.rank = prevRank;
  });

  return list.sort((a, b) => a.rank - b.rank || compareVietnameseNames(a.studentName, b.studentName));
}
