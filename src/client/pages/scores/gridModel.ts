/**
 * Mô hình lưới nhập điểm (hàm thuần, không phụ thuộc React):
 * cột theo môn (TX1..TXn, GK, CK), bản nháp (draft) các ô đã đổi, hàng dẫn xuất kèm ĐTBmhk/Đ-CĐ tức thời.
 */
import type { CommentLevel, ScoreKind, ScoreSheet, ScoreSheetRow, Subject, SubjectKind } from '../../../shared/types';
import { TX_LABEL_HINTS } from '../../../shared/constants';
import { formatScore } from '../../../shared/labels';
import { scoreValueSchema } from '../../../shared/schemas';
import { commentSemesterLevel, roundHalfUp1, semesterAverage, toTenths } from '../../../domain';
import type { ScoreEntryBody } from '../../api/endpoints';
import { parseScoreInput, stripDiacritics } from '../../lib/format';

/** Giá trị một ô: điểm số, Đ/CĐ hoặc trống. */
export type CellValue = number | CommentLevel | null;

/** Bản nháp: khoá ô → giá trị mới (chỉ chứa ô khác với dữ liệu đã lưu). */
export type Draft = Record<string, CellValue>;

export interface ColumnDef {
  /** 'tx1' | 'tx2' | … | 'gk' | 'ck' */
  key: string;
  kind: ScoreKind;
  seq: number;
  /** Nhãn ngắn: TX1, GK, CK */
  label: string;
  /** Gợi ý nội dung (vd Nghệ thuật: Âm nhạc / Mĩ thuật) */
  hint: string | null;
  /** Mô tả đầy đủ cho title/aria */
  title: string;
}

export interface DerivedRow {
  row: ScoreSheetRow;
  index: number;
  /** giá trị hiện tại (đã gộp bản nháp) theo thứ tự `columns` */
  values: CellValue[];
  /** ô đã đổi so với dữ liệu đã lưu */
  dirty: boolean[];
  /** ĐTBmhk tức thời (môn điểm số) */
  average: number | null;
  /** Đ/CĐ tức thời (môn nhận xét) */
  level: CommentLevel | null;
  complete: boolean;
  /** cột còn thiếu: 'tx1', 'gk', 'ck' */
  missing: string[];
}

/** Cột của bảng điểm theo môn: TX1..TXn (n = txCount), GK, CK. */
export function buildColumns(subject: Subject): ColumnDef[] {
  const hints = TX_LABEL_HINTS[subject.code.toUpperCase()] ?? [];
  const n = Math.max(1, Math.floor(subject.txCount));
  const cols: ColumnDef[] = [];
  for (let i = 1; i <= n; i++) {
    cols.push({ key: `tx${i}`, kind: 'tx', seq: i, label: `TX${i}`, hint: hints[i - 1] ?? null, title: `Đánh giá thường xuyên lần ${i} (hệ số 1)` });
  }
  cols.push({ key: 'gk', kind: 'gk', seq: 1, label: 'GK', hint: null, title: 'Đánh giá giữa kì (hệ số 2)' });
  cols.push({ key: 'ck', kind: 'ck', seq: 1, label: 'CK', hint: null, title: 'Đánh giá cuối kì (hệ số 3)' });
  return cols;
}

export function cellKey(studentId: number, col: ColumnDef): string {
  return `${studentId}:${col.key}`;
}

/** Tách khoá ô → { studentId, colKey }. */
export function parseCellKey(key: string): { studentId: number; colKey: string } | null {
  const i = key.indexOf(':');
  if (i <= 0) return null;
  const studentId = Number(key.slice(0, i));
  if (!Number.isInteger(studentId)) return null;
  return { studentId, colKey: key.slice(i + 1) };
}

/** Chuẩn hoá giá trị theo loại môn (môn điểm chỉ nhận số, môn nhận xét chỉ nhận Đ/CĐ). */
export function normalizeValue(kind: SubjectKind, v: CellValue | undefined): CellValue {
  if (v === null || v === undefined) return null;
  if (kind === 'score') return typeof v === 'number' && Number.isFinite(v) ? v : null;
  return v === 'D' || v === 'CD' ? v : null;
}

/** Giá trị đã lưu của một ô. */
export function baseValue(kind: SubjectKind, row: ScoreSheetRow, col: ColumnDef): CellValue {
  if (col.kind === 'tx') return normalizeValue(kind, row.tx[col.seq - 1]);
  return normalizeValue(kind, col.kind === 'gk' ? row.gk : row.ck);
}

export function sameValue(a: CellValue, b: CellValue): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a === 'number' && typeof b === 'number') return toTenths(a) === toTenths(b);
  return a === b;
}

/** Chữ hiển thị trong ô nhập: 7.5 → "7,5"; Đ/CĐ; trống → "". */
export function formatCellText(v: CellValue): string {
  if (v === null) return '';
  if (typeof v === 'number') return formatScore(v);
  return v === 'D' ? 'Đ' : 'CĐ';
}

export type ParseResult = { ok: true; value: CellValue } | { ok: false; message: string };

/** Đọc chuỗi người dùng gõ/dán thành giá trị ô theo loại môn (rỗng → null). */
export function parseCellText(kind: SubjectKind, raw: string): ParseResult {
  const text = raw.trim();
  if (text === '') return { ok: true, value: null };
  if (kind === 'score') {
    const n = parseScoreInput(text);
    if (n === null) return { ok: false, message: `"${text}" không phải là điểm hợp lệ (0–10, tối đa 1 chữ số thập phân)` };
    const r = scoreValueSchema.safeParse(n);
    if (!r.success) return { ok: false, message: r.error.issues[0]?.message ?? 'Điểm không hợp lệ' };
    return { ok: true, value: r.data };
  }
  const s = stripDiacritics(text).replace(/[\s.]+/g, '');
  if (s === 'd' || s === 'dat' || s === '1' || s === 'x') return { ok: true, value: 'D' };
  if (s === 'cd' || s === 'chuadat' || s === '0') return { ok: true, value: 'CD' };
  return { ok: false, message: `"${text}" không phải Đ hoặc CĐ` };
}

/** Tách văn bản dán từ Excel thành lưới (dòng theo xuống dòng, ô theo tab). */
export function parsePasteGrid(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  while (lines.length > 0 && (lines[lines.length - 1] ?? '').trim() === '') lines.pop();
  return lines.map((l) => l.split('\t'));
}

/** Tính hàng dẫn xuất (gộp bản nháp + ĐTBmhk / Đ-CĐ tức thời). */
export function deriveRows(sheet: ScoreSheet, columns: ColumnDef[], draft: Draft): DerivedRow[] {
  const kind = sheet.subject.kind;
  const txCount = Math.max(0, Math.floor(sheet.subject.txCount));
  const txCols = columns.filter((c) => c.kind === 'tx').length;
  return sheet.rows.map((row, index) => {
    const values = columns.map((col) => {
      const k = cellKey(row.studentId, col);
      return k in draft ? normalizeValue(kind, draft[k]) : baseValue(kind, row, col);
    });
    const dirty = columns.map((col) => cellKey(row.studentId, col) in draft);
    if (row.exempt) return { row, index, values, dirty, average: null, level: null, complete: true, missing: [] };
    const tx = values.slice(0, txCols);
    const gk = values[txCols] ?? null;
    const ck = values[txCols + 1] ?? null;
    if (kind === 'score') {
      const num = (v: CellValue): number | null => (typeof v === 'number' ? v : null);
      const r = semesterAverage(tx.map(num), num(gk), num(ck), txCount);
      return { row, index, values, dirty, average: r.average, level: null, complete: r.complete, missing: r.missing };
    }
    const lv = (v: CellValue): CommentLevel | null => (v === 'D' || v === 'CD' ? v : null);
    const r = commentSemesterLevel(tx.map(lv), lv(gk), lv(ck), txCount);
    return { row, index, values, dirty, average: null, level: r.level, complete: r.complete, missing: r.missing };
  });
}

/** Các ô đã đổi → ScoreEntry để PUT /classes/:id/scores (xoá = value & level cùng null). */
export function draftEntries(sheet: ScoreSheet, columns: ColumnDef[], draft: Draft): ScoreEntryBody[] {
  const out: ScoreEntryBody[] = [];
  for (const row of sheet.rows) {
    for (const col of columns) {
      const k = cellKey(row.studentId, col);
      if (!(k in draft)) continue;
      const v = normalizeValue(sheet.subject.kind, draft[k]);
      const base = { studentId: row.studentId, subjectId: sheet.subject.id, semester: sheet.semester, kind: col.kind, seq: col.seq };
      if (v === null) out.push({ ...base, value: null, level: null });
      else if (typeof v === 'number') out.push({ ...base, value: v, level: null });
      else out.push({ ...base, value: null, level: v });
    }
  }
  return out;
}

export interface LiveStats {
  count: number;
  averageOfAverages: number | null;
  below5: number;
  ge8: number;
  /** môn nhận xét */
  dCount: number;
  cdCount: number;
  incomplete: number;
}

/** Thống kê tức thời trên các hàng (bỏ học sinh miễn). */
export function liveStats(rows: ReadonlyArray<DerivedRow>): LiveStats {
  const active = rows.filter((r) => !r.row.exempt);
  const averages = active.map((r) => r.average).filter((a): a is number => a !== null);
  const sum = averages.reduce((acc, a) => acc + toTenths(a), 0);
  return {
    count: active.length,
    averageOfAverages: averages.length > 0 ? roundHalfUp1(sum / averages.length / 10) : null,
    below5: averages.filter((a) => toTenths(a) < 50).length,
    ge8: averages.filter((a) => toTenths(a) >= 80).length,
    dCount: active.filter((r) => r.level === 'D').length,
    cdCount: active.filter((r) => r.level === 'CD').length,
    incomplete: active.filter((r) => !r.complete).length,
  };
}

/** 'tx2' → 'TX2', 'gk' → 'GK'. */
export function missingLabel(key: string): string {
  return key.toUpperCase();
}
