import { describe, expect, it } from 'vitest';
import { TX_COUNT_COMMENT_SUBJECT, defaultSubjectsForGrade, txCountForScoreSubject } from '../shared/constants';
import type { CommentLevel, Retest, ScoreRecord, Subject } from '../shared/types';
import { buildSubjectSemesterResult, computeStudentAcademics, yearResultFromSemesters } from './compute';

/** 12 môn mặc định khối 6 (8 môn điểm + 4 môn nhận xét, Nghệ thuật là một môn), id 1..12 */
const SUBJECTS: Subject[] = defaultSubjectsForGrade(6).map((d, i) => ({
  id: i + 1,
  classId: 1,
  code: d.code,
  name: d.name,
  shortName: d.shortName,
  kind: d.kind,
  periodsPerYear: d.periodsPerYear,
  txCount: d.kind === 'score' ? txCountForScoreSubject(d.periodsPerYear) : TX_COUNT_COMMENT_SUBJECT,
  groupCode: d.groupCode ?? null,
  teacherName: '',
  sortOrder: i + 1,
  isActive: true,
}));
const byCode = (code: string): Subject => {
  const s = SUBJECTS.find((x) => x.code === code);
  if (!s) throw new Error(code);
  return s;
};

const STUDENT = 7;
let nextId = 1;
function rec(subject: Subject, semester: 1 | 2, kind: 'tx' | 'gk' | 'ck', seq: number, v: number | CommentLevel): ScoreRecord {
  return {
    id: nextId++,
    studentId: STUDENT,
    subjectId: subject.id,
    semester,
    kind,
    seq,
    value: typeof v === 'number' ? v : null,
    level: typeof v === 'string' ? v : null,
    note: '',
    updatedAt: '2026-10-20T00:00:00Z',
  };
}
/** Bộ điểm đủ cho một môn/học kì với cùng một giá trị */
function fullSemester(subject: Subject, semester: 1 | 2, v: number | CommentLevel): ScoreRecord[] {
  const out: ScoreRecord[] = [];
  for (let i = 1; i <= subject.txCount; i++) out.push(rec(subject, semester, 'tx', i, v));
  out.push(rec(subject, semester, 'gk', 1, v), rec(subject, semester, 'ck', 1, v));
  return out;
}
/** Học sinh: Toán 3,0 và Ngữ văn 4,0 cả hai học kì; các môn điểm khác 8,5; môn nhận xét Đ */
function studentRecords(over: Partial<Record<string, [number | CommentLevel, number | CommentLevel]>> = {}): ScoreRecord[] {
  const out: ScoreRecord[] = [];
  for (const s of SUBJECTS) {
    const def: [number | CommentLevel, number | CommentLevel] = s.kind === 'score' ? [8.5, 8.5] : ['D', 'D'];
    const [v1, v2] = over[s.code] ?? def;
    out.push(...fullSemester(s, 1, v1), ...fullSemester(s, 2, v2));
  }
  return out;
}
const retest = (subject: Subject, value: number | null, level: CommentLevel | null = null): Retest => ({
  id: 1,
  studentId: STUDENT,
  subjectId: subject.id,
  value,
  level,
  date: '2027-08-10',
  note: '',
});

describe('buildSubjectSemesterResult', () => {
  it('Toán (140 tiết, 4 ĐĐGtx): mảng tx dài 4, tính ĐTBmhk', () => {
    const toan = byCode('TOAN');
    const records = [rec(toan, 1, 'tx', 1, 7), rec(toan, 1, 'tx', 2, 8), rec(toan, 1, 'tx', 3, 6.5), rec(toan, 1, 'tx', 4, 9), rec(toan, 1, 'gk', 1, 7), rec(toan, 1, 'ck', 1, 8)];
    const r = buildSubjectSemesterResult(toan, 1, records);
    expect(r.tx).toEqual([7, 8, 6.5, 9]);
    expect(r.gk).toBe(7);
    expect(r.ck).toBe(8);
    // (30,5 + 14 + 24)/9 = 68,5/9 = 7,611 → 7,6
    expect(r.average).toBe(7.6);
    expect(r.complete).toBe(true);
    expect(r.level).toBeNull();
  });

  it('thiếu tx3 và ck → average null, missing đúng; bản ghi của học kì khác không lẫn', () => {
    const toan = byCode('TOAN');
    const records = [rec(toan, 1, 'tx', 1, 7), rec(toan, 1, 'tx', 2, 8), rec(toan, 1, 'tx', 4, 9), rec(toan, 1, 'gk', 1, 7), rec(toan, 2, 'ck', 1, 8)];
    const r = buildSubjectSemesterResult(toan, 1, records);
    expect(r.average).toBeNull();
    expect(r.missing).toEqual(['tx3', 'ck']);
    expect(r.tx).toEqual([7, 8, null, 9]);
  });

  it('GDCD (35 tiết) có 2 ĐĐGtx; seq vượt txCount bị bỏ qua', () => {
    const gdcd = byCode('GDCD');
    const r = buildSubjectSemesterResult(gdcd, 1, [rec(gdcd, 1, 'tx', 1, 8), rec(gdcd, 1, 'tx', 2, 9), rec(gdcd, 1, 'tx', 3, 1), rec(gdcd, 1, 'gk', 1, 7.5), rec(gdcd, 1, 'ck', 1, 8)]);
    expect(r.tx).toEqual([8, 9]);
    expect(r.average).toBe(8.0);
  });

  it('Nghệ thuật (một môn nhận xét, 2 ĐĐGtx = Âm nhạc / Mĩ thuật): Đ khi tất cả Đ', () => {
    const nt = byCode('NT');
    expect(nt.kind).toBe('comment');
    expect(nt.txCount).toBe(2);
    const d = buildSubjectSemesterResult(nt, 1, fullSemester(nt, 1, 'D'));
    expect(d.level).toBe('D');
    expect(d.average).toBeNull();
    const cd = buildSubjectSemesterResult(nt, 1, [rec(nt, 1, 'tx', 1, 'D'), rec(nt, 1, 'tx', 2, 'CD'), rec(nt, 1, 'gk', 1, 'D'), rec(nt, 1, 'ck', 1, 'D')]);
    expect(cd.level).toBe('CD');
    expect(cd.tx).toEqual(['D', 'CD']);
  });

  it('môn nhận xét thiếu lần → level null', () => {
    const gdtc = byCode('GDTC');
    const r = buildSubjectSemesterResult(gdtc, 2, [rec(gdtc, 2, 'tx', 1, 'D'), rec(gdtc, 2, 'gk', 1, 'D'), rec(gdtc, 2, 'ck', 1, 'D')]);
    expect(r.level).toBeNull();
    expect(r.missing).toEqual(['tx2']);
  });
});

describe('yearResultFromSemesters', () => {
  const toan = byCode('TOAN');
  const gdtc = byCode('GDTC');

  it('ĐTBmcn từ hai ĐTBmhk đã làm tròn; không có kiểm tra lại', () => {
    const hk1 = buildSubjectSemesterResult(toan, 1, fullSemester(toan, 1, 6.4));
    const hk2 = buildSubjectSemesterResult(toan, 2, fullSemester(toan, 2, 7.9));
    const r = yearResultFromSemesters(toan, hk1, hk2);
    expect(r).toMatchObject({ hk1: 6.4, hk2: 7.9, year: 7.4, yearBeforeRetest: 7.4, retest: null, complete: true });
  });

  it('kiểm tra lại thay kết quả cả năm, giữ yearBeforeRetest', () => {
    const hk1 = buildSubjectSemesterResult(toan, 1, fullSemester(toan, 1, 3));
    const hk2 = buildSubjectSemesterResult(toan, 2, fullSemester(toan, 2, 3));
    const r = yearResultFromSemesters(toan, hk1, hk2, retest(toan, 5.5));
    expect(r).toMatchObject({ year: 5.5, yearBeforeRetest: 3.0, retest: 5.5 });
  });

  it('kiểm tra lại không hợp kiểu (level cho môn điểm) bị bỏ qua', () => {
    const hk1 = buildSubjectSemesterResult(toan, 1, fullSemester(toan, 1, 3));
    const hk2 = buildSubjectSemesterResult(toan, 2, fullSemester(toan, 2, 3));
    const r = yearResultFromSemesters(toan, hk1, hk2, retest(toan, null, 'D'));
    expect(r.year).toBe(3.0);
    expect(r.retest).toBeNull();
  });

  it('môn nhận xét: cả năm theo HK II (mặc định) hoặc both_D', () => {
    const hk1 = buildSubjectSemesterResult(gdtc, 1, [rec(gdtc, 1, 'tx', 1, 'CD'), rec(gdtc, 1, 'tx', 2, 'D'), rec(gdtc, 1, 'gk', 1, 'D'), rec(gdtc, 1, 'ck', 1, 'D')]);
    const hk2 = buildSubjectSemesterResult(gdtc, 2, fullSemester(gdtc, 2, 'D'));
    expect(hk1.level).toBe('CD');
    expect(yearResultFromSemesters(gdtc, hk1, hk2).year).toBe('D');
    expect(yearResultFromSemesters(gdtc, hk1, hk2, null, 'both_D').year).toBe('CD');
    expect(yearResultFromSemesters(gdtc, hk1, hk2, retest(gdtc, null, 'D'), 'both_D')).toMatchObject({ year: 'D', yearBeforeRetest: 'CD', retest: 'D' });
  });

  it('thiếu một học kì → year null, complete=false', () => {
    const hk1 = buildSubjectSemesterResult(toan, 1, fullSemester(toan, 1, 7));
    const hk2 = buildSubjectSemesterResult(toan, 2, []);
    const r = yearResultFromSemesters(toan, hk1, hk2);
    expect(r.year).toBeNull();
    expect(r.complete).toBe(false);
  });
});

describe('computeStudentAcademics – tích hợp 1 học sinh, 12 môn mặc định, có kiểm tra lại', () => {
  const records = studentRecords({ TOAN: [3, 3], VAN: [4, 4] });

  it('không kiểm tra lại: cả năm Chưa đạt (Toán 3,0 < 3,5; bỏ Toán chỉ lên Đạt vì Văn 4,0)', () => {
    const r = computeStudentAcademics({ subjects: SUBJECTS, records, retests: [], exemptSubjectCodes: [] });
    expect(SUBJECTS).toHaveLength(12);
    expect(r.semesters['1']).toHaveLength(12);
    expect(r.year).toHaveLength(12);
    const toan = r.year.find((y) => y.code === 'TOAN');
    expect(toan).toMatchObject({ hk1: 3.0, hk2: 3.0, year: 3.0, yearBeforeRetest: 3.0, retest: null });
    expect(r.academic.hk1.level).toBe('CD');
    expect(r.academic.hk2.level).toBe('CD');
    expect(r.academic.year).toMatchObject({ level: 'CD', rawLevel: 'CD', adjusted: false, complete: true });
    expect(r.academic.year.counts).toMatchObject({ scoreSubjects: 8, commentSubjects: 4, lt35: 1, ge5: 6 });
    expect(r.academic.year.weakSubjects.map((w) => w.name)).toEqual(['Toán', 'Ngữ văn']);
  });

  it('kiểm tra lại Toán 5,0 → ĐTBmcn Toán = 5,0, cả năm Đạt; học kì không đổi', () => {
    const r = computeStudentAcademics({
      subjects: SUBJECTS,
      records,
      retests: [retest(byCode('TOAN'), 5.0)],
      exemptSubjectCodes: [],
    });
    const toan = r.year.find((y) => y.code === 'TOAN');
    expect(toan).toMatchObject({ year: 5.0, yearBeforeRetest: 3.0, retest: 5.0 });
    expect(r.academic.year.level).toBe('D');
    expect(r.academic.year.adjusted).toBe(false);
    expect(r.academic.hk1.level).toBe('CD');
  });

  it('miễn GDTC → loại khỏi xét (commentSubjects = 3) dù GDTC CĐ', () => {
    const recs = studentRecords({ GDTC: ['CD', 'CD'] });
    const withExempt = computeStudentAcademics({ subjects: SUBJECTS, records: recs, retests: [], exemptSubjectCodes: ['gdtc'] });
    expect(withExempt.academic.year.level).toBe('T');
    expect(withExempt.academic.year.counts.commentSubjects).toBe(3);
    const without = computeStudentAcademics({ subjects: SUBJECTS, records: recs, retests: [], exemptSubjectCodes: [] });
    expect(without.academic.year).toMatchObject({ rawLevel: 'D', level: 'K', adjusted: true, adjustedBySubjectName: 'Giáo dục thể chất' });
  });

  it('học sinh giỏi toàn diện: Tốt cả 3 kì', () => {
    const r = computeStudentAcademics({ subjects: SUBJECTS, records: studentRecords(), retests: [], exemptSubjectCodes: [] });
    expect([r.academic.hk1.level, r.academic.hk2.level, r.academic.year.level]).toEqual(['T', 'T', 'T']);
    expect(r.year.filter((y) => y.kind === 'score').every((y) => y.year === 8.5)).toBe(true);
  });

  it('thiếu một điểm ở HK II → HK II và cả năm chưa đủ dữ liệu, HK I vẫn xếp mức', () => {
    const recs = studentRecords().filter((x) => !(x.subjectId === byCode('KHTN').id && x.semester === 2 && x.kind === 'ck'));
    const r = computeStudentAcademics({ subjects: SUBJECTS, records: recs, retests: [], exemptSubjectCodes: [] });
    expect(r.academic.hk1.level).toBe('T');
    expect(r.academic.hk2.level).toBeNull();
    expect(r.academic.hk2.complete).toBe(false);
    expect(r.academic.year.level).toBeNull();
    const khtn = r.semesters['2'].find((s) => s.code === 'KHTN');
    expect(khtn?.missing).toEqual(['ck']);
    expect(r.year.find((y) => y.code === 'KHTN')?.complete).toBe(false);
  });

  it('requireComplete=false → xếp mức bỏ qua môn thiếu', () => {
    const recs = studentRecords().filter((x) => !(x.subjectId === byCode('KHTN').id && x.semester === 2 && x.kind === 'ck'));
    const r = computeStudentAcademics({ subjects: SUBJECTS, records: recs, retests: [], exemptSubjectCodes: [], options: { requireComplete: false } });
    expect(r.academic.hk2.level).toBe('T');
    expect(r.academic.hk2.complete).toBe(false);
  });

  it('môn nhận xét HK I CĐ, HK II Đ → cả năm Đ (mặc định) / CĐ với commentYearRule both_D', () => {
    const recs = studentRecords({ HDTN: ['CD', 'D'] });
    const def = computeStudentAcademics({ subjects: SUBJECTS, records: recs, retests: [], exemptSubjectCodes: [] });
    expect(def.year.find((y) => y.code === 'HDTN')?.year).toBe('D');
    expect(def.academic.hk1).toMatchObject({ rawLevel: 'D', level: 'K', adjusted: true });
    expect(def.academic.year.level).toBe('T');
    const strict = computeStudentAcademics({ subjects: SUBJECTS, records: recs, retests: [], exemptSubjectCodes: [], options: { commentYearRule: 'both_D' } });
    expect(strict.year.find((y) => y.code === 'HDTN')?.year).toBe('CD');
    expect(strict.academic.year.level).toBe('K');
  });

  it('chỉ lấy môn isActive; lọc theo studentId khi truyền', () => {
    const subjects = SUBJECTS.map((s) => (s.code === 'TIN' ? { ...s, isActive: false } : s));
    const other: ScoreRecord = { ...studentRecords()[0] as ScoreRecord, id: 99999, studentId: 999 };
    const r = computeStudentAcademics({ subjects, records: [...studentRecords(), other], retests: [], exemptSubjectCodes: [], studentId: STUDENT });
    expect(r.year).toHaveLength(11);
    expect(r.year.some((y) => y.code === 'TIN')).toBe(false);
    expect(r.academic.year.counts.scoreSubjects).toBe(7);
  });

  it('trường tách Âm nhạc/Mĩ thuật (groupCode NT) → gộp thành Nghệ thuật khi xét', () => {
    const subjects: Subject[] = [
      ...SUBJECTS.filter((s) => s.code !== 'NT'),
      { ...byCode('NT'), id: 21, code: 'AN', name: 'Âm nhạc', groupCode: 'NT', sortOrder: 21 },
      { ...byCode('NT'), id: 22, code: 'MT', name: 'Mĩ thuật', groupCode: 'NT', sortOrder: 22 },
    ];
    const an = subjects.find((s) => s.code === 'AN') as Subject;
    const mt = subjects.find((s) => s.code === 'MT') as Subject;
    const recs: ScoreRecord[] = [];
    for (const s of subjects) {
      const v: number | CommentLevel = s.kind === 'score' ? 8.5 : s.code === 'MT' ? 'CD' : 'D';
      recs.push(...fullSemester(s, 1, v), ...fullSemester(s, 2, v));
    }
    const r = computeStudentAcademics({ subjects, records: recs, retests: [], exemptSubjectCodes: [] });
    expect(r.year).toHaveLength(13);
    expect(r.year.find((y) => y.subjectId === an.id)?.year).toBe('D');
    expect(r.year.find((y) => y.subjectId === mt.id)?.year).toBe('CD');
    expect(r.academic.year.counts.commentSubjects).toBe(4);
    expect(r.academic.year).toMatchObject({ rawLevel: 'D', level: 'K', adjustedBySubjectName: 'Nghệ thuật', adjustedBySubjectId: 21 });
  });
});
