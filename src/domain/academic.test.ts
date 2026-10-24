import { describe, expect, it } from 'vitest';
import type { CommentLevel } from '../shared/types';
import { type AcademicSubjectInput, aggregateGroups, classifyAcademic, countAcademic, levelFromCounts } from './academic';

const SCORE_NAMES = ['Ngữ văn', 'Toán', 'Tiếng Anh', 'GDCD', 'Lịch sử và Địa lí', 'KHTN', 'Công nghệ', 'Tin học'];
const COMMENT_NAMES = ['Giáo dục thể chất', 'Nghệ thuật', 'HĐTN', 'GDĐP'];

function score(id: number, name: string, value: number | null): AcademicSubjectInput {
  return { subjectId: id, code: `S${id}`, name, kind: 'score', groupCode: null, value };
}
function comment(id: number, name: string, value: CommentLevel | null, groupCode: string | null = null): AcademicSubjectInput {
  return { subjectId: id, code: `C${id}`, name, kind: 'comment', groupCode, value };
}
/** 8 môn điểm (id 1..8) + 4 môn nhận xét (id 11..14) */
function build(scores: Array<number | null>, comments: Array<CommentLevel | null> = ['D', 'D', 'D', 'D']): AcademicSubjectInput[] {
  return [
    ...scores.map((v, i) => score(i + 1, SCORE_NAMES[i] ?? `Môn ${i + 1}`, v)),
    ...comments.map((v, i) => comment(11 + i, COMMENT_NAMES[i] ?? `NX ${i + 1}`, v)),
  ];
}
const all = (v: number, n = 8): number[] => Array.from({ length: n }, () => v);

describe('classifyAcademic – 4 mức theo TT22 Điều 9 khoản 2', () => {
  it('Tốt chuẩn: 8 môn 8,5, mọi môn nhận xét Đ', () => {
    const r = classifyAcademic(build(all(8.5)), 'hk1');
    expect(r.level).toBe('T');
    expect(r.rawLevel).toBe('T');
    expect(r.adjusted).toBe(false);
    expect(r.complete).toBe(true);
    expect(r.counts).toEqual({ scoreSubjects: 8, commentSubjects: 4, ge8: 8, ge65: 8, ge5: 8, lt35: 0, commentCD: 0, allCommentD: true });
    expect(r.weakSubjects).toEqual([]);
    expect(r.period).toBe('hk1');
  });

  it('Tốt với đúng 6 môn ≥ 8,0 và 2 môn 6,5', () => {
    const r = classifyAcademic(build([8, 8, 8, 8, 8, 8, 6.5, 6.5]), 'year');
    expect(r.level).toBe('T');
    expect(r.counts.ge8).toBe(6);
  });

  it('Khá: chỉ 5 môn ≥ 8,0, còn lại ≥ 6,5', () => {
    const r = classifyAcademic(build([8, 8, 8, 8, 8, 7.9, 6.5, 7]), 'hk1');
    expect(r.level).toBe('K');
    expect(r.explanation.some((s) => s.includes('chỉ có 5 môn ≥ 8,0'))).toBe(true);
  });

  it('Rớt Khá vì 1 môn 6,4 – không điều chỉnh vì chỉ tụt 1 mức', () => {
    const r = classifyAcademic(build([8, 8, 8, 8, 8, 8, 8, 6.4]), 'hk1');
    expect(r.rawLevel).toBe('K');
    expect(r.level).toBe('K');
    expect(r.adjusted).toBe(false);
    expect(r.explanation.some((s) => s.includes('Tin học 6,4 dưới 6,5'))).toBe(true);
  });

  it('Tụt từ Tốt xuống Chưa đạt vì 1 môn 3,4 → điều chỉnh lên Đạt', () => {
    const r = classifyAcademic(build([8, 8, 8, 8, 8, 3.4, 8, 8]), 'year');
    expect(r.rawLevel).toBe('CD');
    expect(r.level).toBe('D');
    expect(r.adjusted).toBe(true);
    expect(r.adjustedBySubjectId).toBe(6);
    expect(r.adjustedBySubjectName).toBe('KHTN');
    expect(r.explanation.some((s) => s.startsWith('Điều chỉnh từ Chưa đạt lên Đạt do chỉ môn KHTN'))).toBe(true);
    expect(r.weakSubjects).toEqual([{ subjectId: 6, name: 'KHTN', value: 3.4 }]);
  });

  it('Tụt từ Tốt xuống Đạt vì 1 môn 4,9 → điều chỉnh lên Khá', () => {
    const r = classifyAcademic(build([8, 4.9, 8, 8, 8, 8, 8, 8]), 'hk2');
    expect(r.rawLevel).toBe('D');
    expect(r.level).toBe('K');
    expect(r.adjusted).toBe(true);
    expect(r.adjustedBySubjectName).toBe('Toán');
    expect(r.explanation.some((s) => s.includes('Toán 4,9 dưới 5,0'))).toBe(true);
  });

  it('2 môn kéo xuống (3,4 và 3,4) → Chưa đạt, không điều chỉnh', () => {
    const r = classifyAcademic(build([8, 3.4, 8, 8, 8, 3.4, 8, 8]), 'year');
    expect(r.rawLevel).toBe('CD');
    expect(r.level).toBe('CD');
    expect(r.adjusted).toBe(false);
    expect(r.weakSubjects.map((w) => w.name)).toEqual(['Toán', 'KHTN']);
  });

  it('1 môn 3,4 và 1 môn 4,9 → Chưa đạt; bỏ môn 3,4 chỉ lên Đạt (1 mức) → không điều chỉnh', () => {
    const r = classifyAcademic(build([8, 3.4, 8, 8, 8, 4.9, 8, 8]), 'year');
    expect(r.level).toBe('CD');
    expect(r.adjusted).toBe(false);
  });

  it('Môn nhận xét CĐ duy nhất với toàn điểm ≥ 8 → thô Đạt → điều chỉnh lên Khá', () => {
    const r = classifyAcademic(build(all(8.5), ['D', 'CD', 'D', 'D']), 'hk1');
    expect(r.rawLevel).toBe('D');
    expect(r.level).toBe('K');
    expect(r.adjusted).toBe(true);
    expect(r.adjustedBySubjectName).toBe('Nghệ thuật');
    expect(r.counts.commentCD).toBe(1);
    expect(r.counts.allCommentD).toBe(false);
  });

  it('tuỳ chọn adjustIncludesCommentSubjects=false → môn nhận xét CĐ không được điều chỉnh', () => {
    const r = classifyAcademic(build(all(8.5), ['D', 'CD', 'D', 'D']), 'hk1', { adjustIncludesCommentSubjects: false });
    expect(r.level).toBe('D');
    expect(r.adjusted).toBe(false);
  });

  it('2 môn nhận xét CĐ → Chưa đạt (bỏ 1 môn chỉ lên Đạt)', () => {
    const r = classifyAcademic(build(all(8.5), ['CD', 'CD', 'D', 'D']), 'hk1');
    expect(r.level).toBe('CD');
    expect(r.adjusted).toBe(false);
    expect(r.explanation.some((s) => s.includes('có 2 môn nhận xét CĐ'))).toBe(true);
  });

  it('Đạt: 6 môn 5,0, 2 môn 3,5 (không môn nào dưới 3,5)', () => {
    const r = classifyAcademic(build([5, 5, 5, 5, 5, 5, 3.5, 3.5]), 'hk1');
    expect(r.level).toBe('D');
    expect(r.counts.lt35).toBe(0);
    expect(r.weakSubjects.map((w) => w.value)).toEqual([3.5, 3.5]);
  });

  it('Chưa đạt: chỉ 5 môn ≥ 5,0 dù không môn nào dưới 3,5', () => {
    const r = classifyAcademic(build([5, 5, 5, 5, 5, 4, 4, 4]), 'hk1');
    expect(r.level).toBe('CD');
    expect(r.explanation.some((s) => s.includes('chỉ có 5 môn ≥ 5,0'))).toBe(true);
  });

  it('Khá: 6 môn 6,5 và 2 môn 5,0', () => {
    expect(classifyAcademic(build([6.5, 6.5, 6.5, 6.5, 6.5, 6.5, 5, 5]), 'hk1').level).toBe('K');
  });

  it('Khá: 6 môn 8,0, một môn 6,4 và một môn 6,0 (hai môn dưới 6,5 → không điều chỉnh)', () => {
    const r = classifyAcademic(build([8, 8, 8, 8, 8, 8, 6.4, 6.0]), 'hk1');
    expect(r.level).toBe('K');
    expect(r.adjusted).toBe(false);
  });

  it('Biên 6,5 / 8,0: 6,5 đạt, 6,4 không; 8,0 đếm, 7,9 không', () => {
    expect(classifyAcademic(build([8, 8, 8, 8, 8, 8, 6.5, 6.5]), 'hk1').level).toBe('T');
    expect(classifyAcademic(build([8, 8, 8, 8, 8, 8, 6.5, 6.4]), 'hk1').level).toBe('K');
    expect(classifyAcademic(build([8, 8, 8, 8, 8, 7.9, 7.9, 7.9]), 'hk1').level).toBe('K');
  });

  it('Biên 5,0 / 3,5: 5,0 đạt Khá, 4,9 không; 3,5 còn Đạt, 3,4 Chưa đạt', () => {
    expect(classifyAcademic(build([6.5, 6.5, 6.5, 6.5, 6.5, 6.5, 5.0, 5.0]), 'hk1').level).toBe('K');
    expect(classifyAcademic(build([6.5, 6.5, 6.5, 6.5, 6.5, 6.5, 5.0, 4.9]), 'hk1').rawLevel).toBe('D');
    expect(classifyAcademic(build([6, 6, 6, 6, 6, 6, 3.5, 3.5]), 'hk1').level).toBe('D');
    expect(classifyAcademic(build([6, 6, 6, 6, 6, 6, 3.5, 3.4]), 'hk1').rawLevel).toBe('CD');
  });

  it('So sánh theo phần mười: giá trị nhiễu nhị phân 6.49999999999 và 7.99999999999 vẫn được coi là 6,5 và 8,0', () => {
    const r = classifyAcademic(build([8, 8, 8, 8, 8, 7.99999999999, 6.49999999999, 6.5]), 'hk1');
    expect(r.level).toBe('T');
    expect(r.counts.ge8).toBe(6);
  });

  it('Thiếu điểm → complete=false, level/rawLevel null nhưng counts/weakSubjects vẫn điền', () => {
    const r = classifyAcademic(build([8, null, 8, 8, 8, 4.0, 8, 8]), 'hk1');
    expect(r.complete).toBe(false);
    expect(r.level).toBeNull();
    expect(r.rawLevel).toBeNull();
    expect(r.counts.scoreSubjects).toBe(7);
    expect(r.counts.ge8).toBe(6);
    expect(r.weakSubjects).toEqual([{ subjectId: 6, name: 'KHTN', value: 4.0 }]);
    expect(r.explanation[0]).toContain('thiếu kết quả môn Toán');
  });

  it('requireComplete=false → bỏ qua môn thiếu khi xếp (complete vẫn false)', () => {
    const r = classifyAcademic(build([8, null, 8, 8, 8, 8, 8, 8]), 'hk1', { requireComplete: false });
    expect(r.level).toBe('T');
    expect(r.complete).toBe(false);
    expect(r.explanation[0]).toContain('Bỏ qua môn chưa có kết quả: Toán');
  });

  it('Miễn GDTC (exempt) → loại khỏi xét dù CĐ', () => {
    const inputs = build(all(8.5), ['CD', 'D', 'D', 'D']);
    const gdtc = inputs.find((s) => s.name === 'Giáo dục thể chất');
    if (gdtc) gdtc.exempt = true;
    const r = classifyAcademic(inputs, 'year');
    expect(r.level).toBe('T');
    expect(r.counts.commentSubjects).toBe(3);
  });

  it('weakSubjects sắp tăng dần theo điểm, môn CĐ xếp sau', () => {
    const r = classifyAcademic(build([4.0, 3.0, 8, 8, 8, 8, 8, 8], ['D', 'CD', 'D', 'D']), 'hk1');
    expect(r.weakSubjects.map((w) => [w.name, w.value])).toEqual([
      ['Toán', 3.0],
      ['Ngữ văn', 4.0],
      ['Nghệ thuật', 'CD'],
    ]);
  });

  it('Chỉ có 5 môn điểm số (cấu hình thiếu) → không thể đạt ≥ 6 môn → Chưa đạt', () => {
    const r = classifyAcademic(build(all(9, 5)), 'hk1');
    expect(r.level).toBe('CD');
  });

  it('Mức Tốt có explanation nêu đủ điều kiện', () => {
    const r = classifyAcademic(build([9, 9, 9, 9, 9, 9, 8, 7]), 'hk1');
    expect(r.level).toBe('T');
    expect(r.explanation[0]).toBe('Có 7/8 môn điểm số ≥ 8,0; 8/8 môn ≥ 6,5; 8/8 môn ≥ 5,0.');
    expect(r.explanation.some((s) => s.includes('Đạt mức Tốt'))).toBe(true);
  });

  it('Điều chỉnh nêu rõ mức sẽ đạt nếu bỏ môn', () => {
    const r = classifyAcademic(build([8, 8, 8, 8, 8, 8, 8, 3.0]), 'hk1');
    expect(r.level).toBe('D');
    expect(r.explanation.some((s) => s.includes('(3,0) kéo xuống (nếu bỏ môn này sẽ đạt Tốt)'))).toBe(true);
  });

  it('Toàn bộ 0 điểm → Chưa đạt, weakSubjects đủ 8 môn', () => {
    const r = classifyAcademic(build(all(0)), 'hk1');
    expect(r.level).toBe('CD');
    expect(r.weakSubjects).toHaveLength(8);
  });
});

describe('aggregateGroups – gộp nhóm môn nhận xét (vd Âm nhạc + Mĩ thuật → Nghệ thuật)', () => {
  const an = (v: CommentLevel | null) => comment(21, 'Âm nhạc', v, 'NT');
  const mt = (v: CommentLevel | null) => comment(22, 'Mĩ thuật', v, 'NT');

  it('AN Đ + MT CĐ → nhóm NT CĐ (all_D), lấy tên từ SUBJECT_GROUP_NAMES', () => {
    const out = aggregateGroups([score(1, 'Toán', 8), an('D'), mt('CD')]);
    expect(out).toHaveLength(2);
    const nt = out[1];
    expect(nt).toMatchObject({ subjectId: 21, code: 'NT', name: 'Nghệ thuật', kind: 'comment', value: 'CD', memberSubjectIds: [21, 22] });
  });

  it('AN Đ + MT Đ → Đ', () => {
    expect(aggregateGroups([an('D'), mt('D')])[0]?.value).toBe('D');
  });

  it('thành phần null → nhóm null', () => {
    expect(aggregateGroups([an('D'), mt(null)])[0]?.value).toBeNull();
    expect(aggregateGroups([an('D'), mt(null)], 'any_D')[0]?.value).toBeNull();
  });

  it("groupRule 'any_D': AN Đ + MT CĐ → Đ", () => {
    expect(aggregateGroups([an('D'), mt('CD')], 'any_D')[0]?.value).toBe('D');
    expect(aggregateGroups([an('CD'), mt('CD')], 'any_D')[0]?.value).toBe('CD');
  });

  it('môn exempt bị loại trước khi gộp', () => {
    const out = aggregateGroups([{ ...an('CD'), exempt: true }, mt('D')]);
    expect(out[0]?.value).toBe('D');
    expect(out[0]?.memberSubjectIds).toEqual([22]);
  });

  it('môn điểm số có groupCode không bị gộp', () => {
    const out = aggregateGroups([{ ...score(1, 'Toán', 8), groupCode: 'X' }, { ...score(2, 'Văn', 7), groupCode: 'X' }]);
    expect(out).toHaveLength(2);
  });

  it('classifyAcademic với AN Đ + MT CĐ: toàn điểm 8,5 → thô Đạt → điều chỉnh Khá, ghi môn Nghệ thuật', () => {
    const inputs = [...build(all(8.5), ['D', 'D', 'D']), an('D'), mt('CD')];
    const r = classifyAcademic(inputs, 'hk1');
    expect(r.rawLevel).toBe('D');
    expect(r.level).toBe('K');
    expect(r.adjustedBySubjectName).toBe('Nghệ thuật');
    expect(r.counts.commentSubjects).toBe(4);
  });

  it('classifyAcademic với AN Đ + MT null → chưa đủ dữ liệu', () => {
    const r = classifyAcademic([...build(all(8.5), ['D', 'D', 'D']), an('D'), mt(null)], 'hk1');
    expect(r.complete).toBe(false);
    expect(r.explanation[0]).toContain('Nghệ thuật');
  });
});

describe('countAcademic / levelFromCounts', () => {
  it('đếm đúng và suy mức', () => {
    const c = countAcademic(build([8, 8, 8, 8, 8, 8, 6.5, 4.9], ['D', 'D', 'D', 'CD']));
    expect(c).toEqual({ scoreSubjects: 8, commentSubjects: 4, ge8: 6, ge65: 7, ge5: 7, lt35: 0, commentCD: 1, allCommentD: false });
    expect(levelFromCounts(c)).toBe('D');
  });

  it('giá trị sai kiểu (chuỗi cho môn điểm) được coi là thiếu', () => {
    const c = countAcademic([{ ...score(1, 'Toán', null), value: 'D' as unknown as number }]);
    expect(c.scoreSubjects).toBe(0);
  });
});
