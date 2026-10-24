/**
 * Xếp mức kết quả học tập theo TT22/2021 Điều 9 khoản 2 (4 mức) và điều chỉnh mức theo khoản 3.
 * Hàm thuần: nhận danh sách môn với giá trị của kì đang xét (ĐTBmhk/ĐTBmcn hoặc Đ/CĐ).
 */
import { ACADEMIC_RULES, SUBJECT_GROUP_NAMES } from '../shared/constants';
import { LEVEL4_LABEL, LEVEL4_ORDER, LEVEL4_RANK, formatScore } from '../shared/labels';
import type { AcademicCounts, AcademicResult, CommentLevel, Level4, Period, SubjectKind } from '../shared/types';
import { toTenths } from './rounding';
import { formatValue, joinNames } from './util';

/** Một môn đưa vào xét mức: value = ĐTBmhk/ĐTBmcn (môn điểm) hoặc Đ/CĐ (môn nhận xét) của kì đang xét. */
export interface AcademicSubjectInput {
  subjectId: number;
  code: string;
  name: string;
  kind: SubjectKind;
  /** nhóm môn (vd 'NT' khi trường tách Âm nhạc/Mĩ thuật thành 2 dòng) */
  groupCode: string | null;
  value: number | CommentLevel | null;
  /** môn được miễn học → loại khỏi xét */
  exempt?: boolean;
}

/** Quy tắc gộp nhóm môn nhận xét: Đ khi tất cả thành phần Đ, hoặc Đ khi có ít nhất một thành phần Đ. */
export type GroupRule = 'all_D' | 'any_D';

/** Tuỳ chọn xếp mức. */
export interface RuleOptions {
  /** cách gộp các môn cùng groupCode (mặc định 'all_D') */
  groupRule: GroupRule;
  /** điều chỉnh khoản 3 có xét cả môn nhận xét không (mặc định có – TT22 không giới hạn) */
  adjustIncludesCommentSubjects: boolean;
  /** true: chỉ xếp mức khi mọi môn đã có kết quả; false: bỏ qua môn thiếu dữ liệu */
  requireComplete: boolean;
}

export const DEFAULT_RULE_OPTIONS: RuleOptions = {
  groupRule: 'all_D',
  adjustIncludesCommentSubjects: true,
  requireComplete: true,
};

/** Môn sau khi gộp nhóm; `memberSubjectIds` liệt kê các môn thành phần (1 phần tử nếu không gộp). */
export interface AggregatedSubject extends AcademicSubjectInput {
  memberSubjectIds: number[];
}

/** Ngưỡng theo phần mười (so sánh số nguyên để tránh 6.5 vs 6.49999). */
const T_GE8 = toTenths(ACADEMIC_RULES.tot.minSixSubjects);
const T_GE65 = toTenths(ACADEMIC_RULES.tot.minAll);
const T_GE5 = toTenths(ACADEMIC_RULES.kha.minAll);
const T_LT35 = toTenths(ACADEMIC_RULES.dat.minAny);

/** Chuẩn hoá giá trị theo loại môn: môn điểm chỉ nhận số, môn nhận xét chỉ nhận Đ/CĐ; sai kiểu → null. */
function normalizeValue(kind: SubjectKind, value: number | CommentLevel | null | undefined): number | CommentLevel | null {
  if (value === null || value === undefined) return null;
  if (kind === 'score') return typeof value === 'number' && Number.isFinite(value) ? value : null;
  return value === 'D' || value === 'CD' ? value : null;
}

/**
 * Gộp các môn nhận xét cùng `groupCode` (vd Âm nhạc + Mĩ thuật → 'NT' Nghệ thuật) thành một môn nhận xét.
 * - Môn exempt bị loại bỏ trước khi gộp.
 * - Nhóm: 'all_D' → Đ khi mọi thành phần Đ, ngược lại CĐ; 'any_D' → Đ khi có thành phần Đ.
 *   Thành phần nào null → nhóm null (chưa đủ dữ liệu) với cả hai quy tắc.
 * - Môn gộp lấy subjectId của thành phần đầu tiên, code = groupCode, tên từ SUBJECT_GROUP_NAMES.
 * - Môn điểm số có groupCode không được gộp (giữ nguyên).
 */
export function aggregateGroups(
  inputs: ReadonlyArray<AcademicSubjectInput>,
  groupRule: GroupRule = DEFAULT_RULE_OPTIONS.groupRule,
): AggregatedSubject[] {
  const out: AggregatedSubject[] = [];
  const groups = new Map<string, { agg: AggregatedSubject; values: Array<CommentLevel | null> }>();

  for (const s of inputs) {
    if (s.exempt) continue;
    const value = normalizeValue(s.kind, s.value);
    if (s.kind === 'comment' && s.groupCode) {
      let g = groups.get(s.groupCode);
      if (!g) {
        const agg: AggregatedSubject = {
          subjectId: s.subjectId,
          code: s.groupCode,
          name: SUBJECT_GROUP_NAMES[s.groupCode] ?? s.groupCode,
          kind: 'comment',
          groupCode: s.groupCode,
          value: null,
          memberSubjectIds: [],
        };
        g = { agg, values: [] };
        groups.set(s.groupCode, g);
        out.push(agg);
      }
      g.agg.memberSubjectIds.push(s.subjectId);
      g.values.push(value as CommentLevel | null);
    } else {
      out.push({
        subjectId: s.subjectId,
        code: s.code,
        name: s.name,
        kind: s.kind,
        groupCode: s.groupCode,
        value,
        memberSubjectIds: [s.subjectId],
      });
    }
  }

  for (const { agg, values } of groups.values()) {
    if (values.some((v) => v === null)) {
      agg.value = null;
    } else if (groupRule === 'any_D') {
      agg.value = values.some((v) => v === 'D') ? 'D' : 'CD';
    } else {
      agg.value = values.every((v) => v === 'D') ? 'D' : 'CD';
    }
  }
  return out;
}

/** Đếm các chỉ số xếp mức trên danh sách môn đã có giá trị. */
export function countAcademic(subjects: ReadonlyArray<AcademicSubjectInput>): AcademicCounts {
  const c: AcademicCounts = {
    scoreSubjects: 0,
    commentSubjects: 0,
    ge8: 0,
    ge65: 0,
    ge5: 0,
    lt35: 0,
    commentCD: 0,
    allCommentD: true,
  };
  for (const s of subjects) {
    const v = normalizeValue(s.kind, s.value);
    if (v === null) continue;
    if (s.kind === 'score' && typeof v === 'number') {
      c.scoreSubjects++;
      const t = toTenths(v);
      if (t >= T_GE8) c.ge8++;
      if (t >= T_GE65) c.ge65++;
      if (t >= T_GE5) c.ge5++;
      if (t < T_LT35) c.lt35++;
    } else if (s.kind === 'comment') {
      c.commentSubjects++;
      if (v === 'CD') c.commentCD++;
    }
  }
  c.allCommentD = c.commentCD === 0;
  return c;
}

/** Suy mức từ các chỉ số đếm (TT22 Điều 9 khoản 2). */
export function levelFromCounts(c: AcademicCounts): Level4 {
  const R = ACADEMIC_RULES;
  const allGe65 = c.ge65 === c.scoreSubjects;
  const allGe5 = c.ge5 === c.scoreSubjects;
  if (c.allCommentD && allGe65 && c.ge8 >= R.tot.countSubjects) return 'T';
  if (c.allCommentD && allGe5 && c.ge65 >= R.kha.countSubjects) return 'K';
  if (c.commentCD <= R.dat.maxCommentCD && c.ge5 >= R.dat.countSubjects && c.lt35 === 0) return 'D';
  return 'CD';
}

/** Mức thô của một danh sách môn (không điều chỉnh). */
export function rawAcademicLevel(subjects: ReadonlyArray<AcademicSubjectInput>): Level4 {
  return levelFromCounts(countAcademic(subjects));
}

/** Mức có thứ hạng `rank` (0 = Chưa đạt … 3 = Tốt). */
function levelFromRank(rank: number): Level4 {
  const idx = LEVEL4_ORDER.length - 1 - Math.max(0, Math.min(LEVEL4_ORDER.length - 1, rank));
  return LEVEL4_ORDER[idx] ?? 'CD';
}

function scoreOf(s: AcademicSubjectInput): number | null {
  const v = normalizeValue(s.kind, s.value);
  return typeof v === 'number' ? v : null;
}

/** Lý do không đạt mức `target` (chuỗi tiếng Việt), rỗng nếu đạt. */
function whyNot(target: Exclude<Level4, 'CD'>, subjects: ReadonlyArray<AcademicSubjectInput>, c: AcademicCounts): string[] {
  const R = ACADEMIC_RULES;
  const reasons: string[] = [];
  const cdNames = subjects.filter((s) => s.kind === 'comment' && normalizeValue(s.kind, s.value) === 'CD').map((s) => s.name);
  const below = (threshold: number): string[] =>
    subjects
      .filter((s) => {
        const v = scoreOf(s);
        return v !== null && toTenths(v) < threshold;
      })
      .map((s) => `môn ${s.name} ${formatScore(scoreOf(s))} dưới ${formatScore(threshold / 10)}`);

  if (target === 'T') {
    if (c.commentCD > 0) reasons.push(`có môn nhận xét CĐ (${joinNames(cdNames)})`);
    reasons.push(...below(T_GE65));
    if (c.ge8 < R.tot.countSubjects) reasons.push(`chỉ có ${c.ge8} môn ≥ 8,0 (cần ${R.tot.countSubjects})`);
  } else if (target === 'K') {
    if (c.commentCD > 0) reasons.push(`có môn nhận xét CĐ (${joinNames(cdNames)})`);
    reasons.push(...below(T_GE5));
    if (c.ge65 < R.kha.countSubjects) reasons.push(`chỉ có ${c.ge65} môn ≥ 6,5 (cần ${R.kha.countSubjects})`);
  } else {
    if (c.commentCD > R.dat.maxCommentCD) {
      reasons.push(`có ${c.commentCD} môn nhận xét CĐ (${joinNames(cdNames)}; tối đa ${R.dat.maxCommentCD})`);
    }
    if (c.ge5 < R.dat.countSubjects) reasons.push(`chỉ có ${c.ge5} môn ≥ 5,0 (cần ${R.dat.countSubjects})`);
    reasons.push(...below(T_LT35));
  }
  return reasons;
}

/** Môn kéo mức xuống: điểm < 5,0 hoặc nhận xét CĐ; điểm tăng dần, môn CĐ xếp sau. */
function weakSubjectsOf(subjects: ReadonlyArray<AcademicSubjectInput>): AcademicResult['weakSubjects'] {
  const weakScores = subjects
    .filter((s) => {
      const v = scoreOf(s);
      return v !== null && toTenths(v) < T_GE5;
    })
    .sort((a, b) => toTenths(scoreOf(a) ?? 0) - toTenths(scoreOf(b) ?? 0));
  const weakComments = subjects.filter((s) => s.kind === 'comment' && normalizeValue(s.kind, s.value) === 'CD');
  return [...weakScores, ...weakComments].map((s) => ({
    subjectId: s.subjectId,
    name: s.name,
    value: normalizeValue(s.kind, s.value),
  }));
}

/** Dòng tóm tắt số liệu. */
function describeCounts(c: AcademicCounts, subjects: ReadonlyArray<AcademicSubjectInput>): string[] {
  const lines: string[] = [];
  if (c.scoreSubjects > 0) {
    const n = c.scoreSubjects;
    let line = `Có ${c.ge8}/${n} môn điểm số ≥ 8,0; ${c.ge65}/${n} môn ≥ 6,5; ${c.ge5}/${n} môn ≥ 5,0`;
    if (c.lt35 > 0) line += `; ${c.lt35} môn dưới 3,5`;
    lines.push(line + '.');
  }
  if (c.commentSubjects > 0) {
    const cdNames = subjects
      .filter((s) => s.kind === 'comment' && normalizeValue(s.kind, s.value) === 'CD')
      .map((s) => s.name);
    lines.push(
      cdNames.length === 0
        ? `Tất cả ${c.commentSubjects} môn nhận xét đạt Đ.`
        : `Môn nhận xét: ${c.commentSubjects - c.commentCD}/${c.commentSubjects} Đ; CĐ: ${joinNames(cdNames)}.`,
    );
  }
  return lines;
}

/**
 * Xếp mức kết quả học tập của một kì (học kì hoặc cả năm) theo TT22 Điều 9.
 *
 * - Gộp nhóm môn (aggregateGroups), loại môn miễn.
 * - Nếu còn môn chưa có kết quả và `requireComplete` (mặc định) → level/rawLevel null, complete=false,
 *   nhưng vẫn điền counts/weakSubjects theo dữ liệu hiện có. `requireComplete=false` → bỏ qua môn thiếu.
 * - Điều chỉnh khoản 3: với từng môn s tính mức khi bỏ s; nếu tồn tại s làm mức tăng ≥ 2 bậc so với mức thô
 *   thì mức cuối = mức thô + 1 bậc (ghi adjustedBySubjectId/Name là môn cho hiệu ứng lớn nhất, môn đầu tiên nếu bằng nhau).
 */
export function classifyAcademic(
  inputs: ReadonlyArray<AcademicSubjectInput>,
  period: Period,
  options?: Partial<RuleOptions>,
): AcademicResult {
  const opts: RuleOptions = { ...DEFAULT_RULE_OPTIONS, ...options };
  const subjects = aggregateGroups(inputs, opts.groupRule);
  const missing = subjects.filter((s) => s.value === null);
  const available = subjects.filter((s) => s.value !== null);
  const counts = countAcademic(available);
  const weakSubjects = weakSubjectsOf(available);
  const explanation: string[] = [];

  const base = {
    period,
    counts,
    weakSubjects,
    explanation,
    adjusted: false,
    adjustedBySubjectId: null as number | null,
    adjustedBySubjectName: null as string | null,
  };

  if (missing.length > 0) {
    const names = joinNames(missing.map((s) => s.name));
    if (opts.requireComplete) {
      explanation.push(`Chưa đủ dữ liệu: thiếu kết quả môn ${names}.`);
      explanation.push(...describeCounts(counts, available));
      if (weakSubjects.length > 0) {
        explanation.push(`Môn kéo mức xuống: ${weakSubjects.map((w) => `${w.name} ${formatValue(w.value)}`).join('; ')}.`);
      }
      return { ...base, level: null, rawLevel: null, complete: false };
    }
    explanation.push(`Bỏ qua môn chưa có kết quả: ${names}.`);
  }

  const rawLevel = levelFromCounts(counts);
  const rawRank = LEVEL4_RANK[rawLevel];

  // Điều chỉnh (khoản 3): tìm môn mà khi bỏ đi, mức tăng nhiều nhất.
  let bestGap = 0;
  let bestSubject: AggregatedSubject | null = null;
  let bestLevel: Level4 = rawLevel;
  const candidates = opts.adjustIncludesCommentSubjects ? available : available.filter((s) => s.kind === 'score');
  for (const s of candidates) {
    const without = available.filter((x) => x !== s);
    const l = rawAcademicLevel(without);
    const gap = LEVEL4_RANK[l] - rawRank;
    if (gap > bestGap) {
      bestGap = gap;
      bestSubject = s;
      bestLevel = l;
    }
  }

  let level: Level4 = rawLevel;
  let adjusted = false;
  let adjustedBySubjectId: number | null = null;
  let adjustedBySubjectName: string | null = null;
  if (bestSubject && bestGap >= ACADEMIC_RULES.adjustGapLevels) {
    level = levelFromRank(rawRank + 1);
    adjusted = true;
    adjustedBySubjectId = bestSubject.subjectId;
    adjustedBySubjectName = bestSubject.name;
  }

  explanation.push(...describeCounts(counts, available));
  if (rawLevel !== 'T') {
    const target = levelFromRank(rawRank + 1) as Exclude<Level4, 'CD'>;
    const reasons = whyNot(target, available, counts);
    if (reasons.length > 0) {
      explanation.push(
        rawLevel === 'CD'
          ? `Chưa đạt vì ${reasons.join('; ')}.`
          : `Mức thô ${LEVEL4_LABEL[rawLevel]}; không đạt ${LEVEL4_LABEL[target]} vì ${reasons.join('; ')}.`,
      );
    }
  } else {
    explanation.push('Đạt mức Tốt: mọi môn nhận xét Đ, mọi môn điểm ≥ 6,5 và có ít nhất 6 môn ≥ 8,0.');
  }
  if (adjusted && bestSubject) {
    explanation.push(
      `Điều chỉnh từ ${LEVEL4_LABEL[rawLevel]} lên ${LEVEL4_LABEL[level]} do chỉ môn ${bestSubject.name} ` +
        `(${formatValue(bestSubject.value)}) kéo xuống (nếu bỏ môn này sẽ đạt ${LEVEL4_LABEL[bestLevel]}).`,
    );
  }
  if (weakSubjects.length > 0) {
    explanation.push(`Môn kéo mức xuống: ${weakSubjects.map((w) => `${w.name} ${formatValue(w.value)}`).join('; ')}.`);
  }

  return {
    ...base,
    level,
    rawLevel,
    adjusted,
    adjustedBySubjectId,
    adjustedBySubjectName,
    complete: missing.length === 0,
  };
}
