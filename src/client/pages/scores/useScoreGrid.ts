/**
 * State bản nháp của lưới nhập điểm: chỉ lưu các ô khác với dữ liệu đã lưu (sheet),
 * tự cắt bỏ ô trùng khi sheet được tải lại; cung cấp hàng dẫn xuất và danh sách entry để lưu.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ScoreSheet } from '../../../shared/types';
import {
  baseValue,
  buildColumns,
  cellKey,
  deriveRows,
  draftEntries,
  normalizeValue,
  parseCellKey,
  sameValue,
  type CellValue,
  type ColumnDef,
  type Draft,
} from './gridModel';

export interface CellChange {
  studentId: number;
  col: ColumnDef;
  value: CellValue;
}

export function useScoreGrid(sheet: ScoreSheet | undefined) {
  const [draft, setDraft] = useState<Draft>({});
  const kind = sheet?.subject.kind ?? 'score';
  const columns = useMemo(() => (sheet ? buildColumns(sheet.subject) : []), [sheet]);
  const rowById = useMemo(() => new Map((sheet?.rows ?? []).map((r) => [r.studentId, r] as const)), [sheet]);

  // Sheet tải lại (sau lưu / huỷ cache) → bỏ các ô nháp đã trùng với dữ liệu mới hoặc không còn tồn tại
  useEffect(() => {
    if (!sheet) return;
    setDraft((prev) => {
      let changed = false;
      const next: Draft = { ...prev };
      for (const k of Object.keys(prev)) {
        const parsed = parseCellKey(k);
        const row = parsed ? rowById.get(parsed.studentId) : undefined;
        const col = parsed ? columns.find((c) => c.key === parsed.colKey) : undefined;
        if (!row || !col || row.exempt || sameValue(baseValue(kind, row, col), normalizeValue(kind, prev[k]))) {
          delete next[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [sheet, rowById, columns, kind]);

  const rows = useMemo(() => (sheet ? deriveRows(sheet, columns, draft) : []), [sheet, columns, draft]);
  const entries = useMemo(() => (sheet ? draftEntries(sheet, columns, draft) : []), [sheet, columns, draft]);
  const dirtyCount = Object.keys(draft).length;

  const setCells = useCallback(
    (changes: ReadonlyArray<CellChange>) => {
      if (changes.length === 0) return;
      setDraft((prev) => {
        const next: Draft = { ...prev };
        for (const ch of changes) {
          const row = rowById.get(ch.studentId);
          if (!row || row.exempt) continue;
          const k = cellKey(ch.studentId, ch.col);
          const value = normalizeValue(kind, ch.value);
          if (sameValue(baseValue(kind, row, ch.col), value)) delete next[k];
          else next[k] = value;
        }
        return next;
      });
    },
    [rowById, kind],
  );

  const setCell = useCallback((studentId: number, col: ColumnDef, value: CellValue) => setCells([{ studentId, col, value }]), [setCells]);

  const reset = useCallback(() => setDraft({}), []);

  /** Điền 0 (môn điểm) / CĐ (môn nhận xét) vào mọi ô còn trống của học sinh không miễn. Trả số ô đã điền. */
  const fillMissing = useCallback((): number => {
    const changes: CellChange[] = [];
    for (const r of rows) {
      if (r.row.exempt) continue;
      columns.forEach((col, i) => {
        if (r.values[i] === null) changes.push({ studentId: r.row.studentId, col, value: kind === 'score' ? 0 : 'CD' });
      });
    }
    setCells(changes);
    return changes.length;
  }, [rows, columns, kind, setCells]);

  return { columns, rows, draft, dirtyCount, entries, setCell, setCells, reset, fillMissing };
}

export type ScoreGridState = ReturnType<typeof useScoreGrid>;
