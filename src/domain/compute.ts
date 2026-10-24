/**
 * Bộ điều phối tính kết quả học tập của MỘT học sinh từ bản ghi điểm thô:
 * ĐTBmhk/Đ-CĐ từng môn theo học kì → ĐTBmcn/Đ-CĐ cả năm (thay bằng kiểm tra lại nếu có) → xếp mức 3 kì.
 */
import type { CommentLevel, Period, Retest, ScoreRecord, Semester, Subject, SubjectSemesterResult, SubjectYearResult, AcademicResult } from '../shared/types';
import { type AcademicSubjectInput, type RuleOptions, classifyAcademic } from './academic';
import { type CommentYearRule, DEFAULT_COMMENT_YEAR_RULE, commentSemesterLevel, commentYearLevel, semesterAverage, yearAverage } from './averages';

export interface ComputeOptions extends RuleOptions {
  commentYearRule: CommentYearRule;
}

export interface ComputeStudentArgs {
  subjects: ReadonlyArray<Subject>;
  /** bản ghi điểm của học sinh (nếu truyền `studentId` sẽ lọc theo học sinh đó) */
  records: ReadonlyArray<ScoreRecord>;
  retests: ReadonlyArray<Retest>;
  /** mã môn được miễn (so khớp `Subject.code`, không phân biệt hoa thường) */
  exemptSubjectCodes: ReadonlyArray<string>;
  options?: Partial<ComputeOptions>;
  studentId?: number;
}

export interface StudentAcademics {
  semesters: Record<'1' | '2', SubjectSemesterResult[]>;
  year: SubjectYearResult[];
  academic: Record<Period, AcademicResult>;
}

/**
 * Gom bản ghi điểm (kind/seq) của một môn/học kì thành SubjectSemesterResult.
 * Mảng tx có độ dài đúng `subject.txCount` (vị trí thiếu = null); gk/ck lấy seq nhỏ nhất.
 * Môn điểm số dùng cột value, môn nhận xét dùng cột level.
 */
export function buildSubjectSemesterResult(
  subject: Subject,
  semester: Semester,
  records: ReadonlyArray<ScoreRecord>,
): SubjectSemesterResult {
  const txCount = Math.max(0, subject.txCount);
  const mine = records.filter((r) => r.subjectId === subject.id && r.semester === semester);
  const pick = (r: ScoreRecord): number | CommentLevel | null => (subject.kind === 'score' ? r.value : r.level);

  const tx: Array<number | CommentLevel | null> = Array.from({ length: txCount }, () => null);
  for (const r of mine) {
    if (r.kind !== 'tx' || r.seq < 1 || r.seq > txCount) continue;
    tx[r.seq - 1] = pick(r);
  }
  const firstOf = (kind: 'gk' | 'ck'): number | CommentLevel | null => {
    const list = mine.filter((r) => r.kind === kind).sort((a, b) => a.seq - b.seq);
    return list.length > 0 ? pick(list[0] as ScoreRecord) : null;
  };
  const gk = firstOf('gk');
  const ck = firstOf('ck');

  const base = { subjectId: subject.id, code: subject.code, name: subject.name, kind: subject.kind, semester, tx, gk, ck };
  if (subject.kind === 'score') {
    const num = (v: number | CommentLevel | null): number | null => (typeof v === 'number' ? v : null);
    const r = semesterAverage(tx.map(num), num(gk), num(ck), txCount);
    return { ...base, average: r.average, level: null, complete: r.complete, missing: r.missing };
  }
  const lv = (v: number | CommentLevel | null): CommentLevel | null => (v === 'D' || v === 'CD' ? v : null);
  const r = commentSemesterLevel(tx.map(lv), lv(gk), lv(ck), txCount);
  return { ...base, average: null, level: r.level, complete: r.complete, missing: r.missing };
}

/**
 * Kết quả cả năm của một môn từ hai học kì: ĐTBmcn (môn điểm) hoặc Đ/CĐ theo `commentYearRule`.
 * Nếu có kiểm tra lại (retest) với giá trị phù hợp loại môn → `year` = kết quả kiểm tra lại,
 * `yearBeforeRetest` giữ giá trị cũ. `complete` = đã có kết quả cả năm.
 */
export function yearResultFromSemesters(
  subject: Subject,
  hk1: SubjectSemesterResult,
  hk2: SubjectSemesterResult,
  retest: Retest | null = null,
  commentYearRule: CommentYearRule = DEFAULT_COMMENT_YEAR_RULE,
): SubjectYearResult {
  let hk1Value: number | CommentLevel | null;
  let hk2Value: number | CommentLevel | null;
  let yearBeforeRetest: number | CommentLevel | null;
  let retestValue: number | CommentLevel | null = null;

  if (subject.kind === 'score') {
    hk1Value = hk1.average;
    hk2Value = hk2.average;
    yearBeforeRetest = yearAverage(hk1.average, hk2.average);
    if (retest && typeof retest.value === 'number') retestValue = retest.value;
  } else {
    hk1Value = hk1.level;
    hk2Value = hk2.level;
    yearBeforeRetest = commentYearLevel(hk1.level, hk2.level, commentYearRule);
    if (retest && (retest.level === 'D' || retest.level === 'CD')) retestValue = retest.level;
  }
  const year = retestValue !== null ? retestValue : yearBeforeRetest;
  return {
    subjectId: subject.id,
    code: subject.code,
    name: subject.name,
    kind: subject.kind,
    hk1: hk1Value,
    hk2: hk2Value,
    year,
    yearBeforeRetest,
    retest: retestValue,
    complete: year !== null,
  };
}

/**
 * Tính toàn bộ kết quả học tập của một học sinh: từng môn theo học kì, cả năm (có kiểm tra lại),
 * và xếp mức học tập HK I / HK II / cả năm (môn miễn theo `exemptSubjectCodes` được loại khỏi xét).
 * Chỉ lấy môn `isActive`, sắp theo sortOrder rồi id.
 */
export function computeStudentAcademics(args: ComputeStudentArgs): StudentAcademics {
  const subjects = [...args.subjects].filter((s) => s.isActive).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const records = args.studentId === undefined ? args.records : args.records.filter((r) => r.studentId === args.studentId);
  const retests = args.studentId === undefined ? args.retests : args.retests.filter((r) => r.studentId === args.studentId);
  const exempt = new Set(args.exemptSubjectCodes.map((c) => c.trim().toUpperCase()));
  const commentYearRule = args.options?.commentYearRule ?? DEFAULT_COMMENT_YEAR_RULE;
  const ruleOptions: Partial<RuleOptions> = {};
  if (args.options?.groupRule !== undefined) ruleOptions.groupRule = args.options.groupRule;
  if (args.options?.adjustIncludesCommentSubjects !== undefined) ruleOptions.adjustIncludesCommentSubjects = args.options.adjustIncludesCommentSubjects;
  if (args.options?.requireComplete !== undefined) ruleOptions.requireComplete = args.options.requireComplete;

  const semesters: Record<'1' | '2', SubjectSemesterResult[]> = { '1': [], '2': [] };
  const year: SubjectYearResult[] = [];
  const retestBySubject = new Map<number, Retest>();
  for (const r of retests) retestBySubject.set(r.subjectId, r);

  for (const s of subjects) {
    const hk1 = buildSubjectSemesterResult(s, 1, records);
    const hk2 = buildSubjectSemesterResult(s, 2, records);
    semesters['1'].push(hk1);
    semesters['2'].push(hk2);
    year.push(yearResultFromSemesters(s, hk1, hk2, retestBySubject.get(s.id) ?? null, commentYearRule));
  }

  const toInput = (s: Subject, value: number | CommentLevel | null): AcademicSubjectInput => ({
    subjectId: s.id,
    code: s.code,
    name: s.name,
    kind: s.kind,
    groupCode: s.groupCode,
    value,
    exempt: exempt.has(s.code.toUpperCase()),
  });
  const semInputs = (sem: '1' | '2'): AcademicSubjectInput[] =>
    subjects.map((s, i) => {
      const r = semesters[sem][i] as SubjectSemesterResult;
      return toInput(s, s.kind === 'score' ? r.average : r.level);
    });
  const yearInputs: AcademicSubjectInput[] = subjects.map((s, i) => toInput(s, (year[i] as SubjectYearResult).year));

  return {
    semesters,
    year,
    academic: {
      hk1: classifyAcademic(semInputs('1'), 'hk1', ruleOptions),
      hk2: classifyAcademic(semInputs('2'), 'hk2', ruleOptions),
      year: classifyAcademic(yearInputs, 'year', ruleOptions),
    },
  };
}
