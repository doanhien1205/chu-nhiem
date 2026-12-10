/**
 * Bản nháp xếp mức rèn luyện: chỉ lưu trường đã đổi so với dữ liệu đã lưu (ConductRow),
 * tính cả năm / kết quả cuối tức thời bằng domain (TT22 Điều 8, 13) và sinh entry để PUT /conduct.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ConductRow, Level4 } from '../../../shared/types';
import { conductFinal, conductYear } from '../../../domain';
import type { ConductEntryBody } from '../../api/endpoints';

export type SemesterKey = 'hk1' | 'hk2';
export type LevelField = SemesterKey | 'summer';

export interface RowDraft {
  hk1?: Level4 | null;
  hk2?: Level4 | null;
  summer?: Level4 | null;
  comment1?: string;
  comment2?: string;
}

export type ConductDraft = Record<number, RowDraft>;

export interface EffectiveRow {
  row: ConductRow;
  index: number;
  hk1: Level4 | null;
  hk2: Level4 | null;
  summer: Level4 | null;
  comment1: string;
  comment2: string;
  /** cả năm suy từ hai học kì */
  year: Level4 | null;
  /** chỉ nhập rèn luyện hè khi cả năm Chưa đạt */
  summerApplicable: boolean;
  /** kết quả cuối (sau rèn luyện hè) */
  final: Level4 | null;
  dirty: { hk1: boolean; hk2: boolean; summer: boolean; comment1: boolean; comment2: boolean };
  isDirty: boolean;
}

function baseOf(row: ConductRow) {
  return {
    hk1: row.hk1?.level ?? null,
    hk2: row.hk2?.level ?? null,
    summer: row.summer?.level ?? null,
    comment1: row.hk1?.comment ?? '',
    comment2: row.hk2?.comment ?? '',
  };
}

function isEmptyDraft(d: RowDraft): boolean {
  return d.hk1 === undefined && d.hk2 === undefined && d.summer === undefined && d.comment1 === undefined && d.comment2 === undefined;
}

export function effectiveRow(row: ConductRow, index: number, d: RowDraft | undefined): EffectiveRow {
  const base = baseOf(row);
  const hk1 = d?.hk1 !== undefined ? d.hk1 : base.hk1;
  const hk2 = d?.hk2 !== undefined ? d.hk2 : base.hk2;
  const summer = d?.summer !== undefined ? d.summer : base.summer;
  const comment1 = d?.comment1 !== undefined ? d.comment1 : base.comment1;
  const comment2 = d?.comment2 !== undefined ? d.comment2 : base.comment2;
  const year = conductYear(hk1, hk2);
  const summerApplicable = year === 'CD';
  const final = conductFinal(year, summerApplicable ? summer : null);
  const dirty = {
    hk1: d?.hk1 !== undefined,
    hk2: d?.hk2 !== undefined,
    summer: d?.summer !== undefined,
    comment1: d?.comment1 !== undefined,
    comment2: d?.comment2 !== undefined,
  };
  return {
    row,
    index,
    hk1,
    hk2,
    summer,
    comment1,
    comment2,
    year,
    summerApplicable,
    final,
    dirty,
    isDirty: Object.values(dirty).some(Boolean),
  };
}

export function useConductDraft(rows: ConductRow[] | undefined) {
  const [draft, setDraft] = useState<ConductDraft>({});
  const rowById = useMemo(() => new Map((rows ?? []).map((r) => [r.studentId, r] as const)), [rows]);

  // Dữ liệu tải lại → bỏ trường nháp đã trùng với dữ liệu mới / học sinh không còn
  useEffect(() => {
    if (!rows) return;
    setDraft((prev) => {
      let changed = false;
      const next: ConductDraft = {};
      for (const [k, d] of Object.entries(prev)) {
        const id = Number(k);
        const row = rowById.get(id);
        if (!row) {
          changed = true;
          continue;
        }
        const base = baseOf(row);
        const nd: RowDraft = { ...d };
        (['hk1', 'hk2', 'summer'] as const).forEach((f) => {
          if (nd[f] !== undefined && nd[f] === base[f]) {
            delete nd[f];
            changed = true;
          }
        });
        (['comment1', 'comment2'] as const).forEach((f) => {
          if (nd[f] !== undefined && nd[f] === base[f]) {
            delete nd[f];
            changed = true;
          }
        });
        if (isEmptyDraft(nd)) changed = true;
        else next[id] = nd;
      }
      return changed ? next : prev;
    });
  }, [rows, rowById]);

  const effective = useMemo(() => (rows ?? []).map((r, i) => effectiveRow(r, i, draft[r.studentId])), [rows, draft]);
  const dirtyRows = effective.filter((r) => r.isDirty).length;

  const setLevels = useCallback(
    (changes: ReadonlyArray<{ studentId: number; field: LevelField; level: Level4 | null }>) => {
      if (changes.length === 0) return;
      setDraft((prev) => {
        const next: ConductDraft = { ...prev };
        for (const ch of changes) {
          const row = rowById.get(ch.studentId);
          if (!row) continue;
          const base = baseOf(row);
          const d: RowDraft = { ...(next[ch.studentId] ?? {}) };
          if (ch.level === base[ch.field]) delete d[ch.field];
          else d[ch.field] = ch.level;
          if (isEmptyDraft(d)) delete next[ch.studentId];
          else next[ch.studentId] = d;
        }
        return next;
      });
    },
    [rowById],
  );

  const setLevel = useCallback((studentId: number, field: LevelField, level: Level4 | null) => setLevels([{ studentId, field, level }]), [setLevels]);

  const setComment = useCallback(
    (studentId: number, semester: 1 | 2, text: string) => {
      setDraft((prev) => {
        const row = rowById.get(studentId);
        if (!row) return prev;
        const base = baseOf(row);
        const field = semester === 1 ? 'comment1' : 'comment2';
        const d: RowDraft = { ...(prev[studentId] ?? {}) };
        if (text === base[field]) delete d[field];
        else d[field] = text;
        const next: ConductDraft = { ...prev };
        if (isEmptyDraft(d)) delete next[studentId];
        else next[studentId] = d;
        return next;
      });
    },
    [rowById],
  );

  /** Áp dụng gợi ý cho một học kì với mọi học sinh có gợi ý. Trả số học sinh được áp. */
  const applySuggestions = useCallback(
    (sem: SemesterKey): number => {
      const changes = effective
        .filter((r) => r.row.suggestion[sem] !== null)
        .map((r) => ({ studentId: r.row.studentId, field: sem, level: r.row.suggestion[sem] }));
      setLevels(changes);
      return changes.length;
    },
    [effective, setLevels],
  );

  const reset = useCallback(() => setDraft({}), []);

  /** Entry gửi lên máy chủ: chỉ học sinh/học kì có thay đổi; hè chỉ gửi khi cả năm Chưa đạt (hoặc xoá). */
  const entries = useMemo<ConductEntryBody[]>(() => {
    const out: ConductEntryBody[] = [];
    for (const r of effective) {
      if (!r.isDirty) continue;
      if (r.dirty.hk1 || r.dirty.comment1) out.push({ studentId: r.row.studentId, semester: 1, level: r.hk1, comment: r.comment1 });
      if (r.dirty.hk2 || r.dirty.comment2) out.push({ studentId: r.row.studentId, semester: 2, level: r.hk2, comment: r.comment2 });
      if (r.dirty.summer && (r.summerApplicable || r.summer === null)) out.push({ studentId: r.row.studentId, semester: 0, level: r.summer });
    }
    return out;
  }, [effective]);

  return { draft, effective, dirtyRows, entries, setLevel, setLevels, setComment, applySuggestions, reset };
}

export type ConductDraftState = ReturnType<typeof useConductDraft>;
