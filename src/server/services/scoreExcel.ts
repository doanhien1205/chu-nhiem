/**
 * Excel điểm số: mẫu nhập điểm theo môn (1 sheet/môn), xuất bảng điểm (sheet TongHop + 1 sheet/môn),
 * nhập điểm từ tệp (nhận diện môn theo tên sheet/dòng tiêu đề, header linh hoạt, khớp học sinh theo mã hoặc tên).
 */
import type ExcelJS from 'exceljs';
import { and, eq } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { scoreRecords } from '../db/schema';
import { nowIso, removeDiacritics } from '../lib/util';
import { COMMENT_LABEL, LEVEL4_LABEL, PERIOD_LABEL } from '../../shared/labels';
import type {
  AcademicResult,
  ClassInfo,
  CommentLevel,
  ImportResult,
  Period,
  Semester,
  Student,
  Subject,
  SubjectSemesterResult,
  SubjectYearResult,
} from '../../shared/types';
import {
  applyBorders,
  cellNumber,
  cellText,
  createWorkbook,
  filenamePart,
  normalizeHeader,
  readSheet,
  setHeader,
  setListValidation,
  type ColumnSpec,
  type ParsedRow,
} from './excel';
import { listSubjects } from './defaults';
import type { StudentRow } from './mappers';
import { subjectValueForPeriod, type ClassResults } from './results';
import { listStudentRows } from './students';

export const SUMMARY_SHEET_NAME = 'TongHop';
export const GUIDE_SHEET_NAME = 'HuongDan';
export const CODE_HEADER = 'Mã HS';
export const NAME_HEADER = 'Họ và tên';
export const GK_HEADER = 'ĐĐGgk';
export const CK_HEADER = 'ĐĐGck';
export const AVG_HEADER = 'ĐTBmhk';
export const RESULT_HEADER = 'Kết quả';
export const txHeader = (i: number): string => `ĐĐGtx${i}`;

const COMMENT_OPTIONS = [COMMENT_LABEL.D, COMMENT_LABEL.CD];
/** số dòng tối thiểu có dropdown/kiểm tra dữ liệu trong mẫu (phòng khi lớp ít học sinh) */
const MIN_VALIDATION_ROWS = 60;

export function periodOfQuery(semester: Semester | 'year'): Period {
  return semester === 'year' ? 'year' : semester === 1 ? 'hk1' : 'hk2';
}

export function templateFilename(cls: Pick<ClassInfo, 'name'>, semester: Semester): string {
  return `Mau_NhapDiem_${filenamePart(cls.name)}_HK${semester}.xlsx`;
}

export function exportFilename(cls: Pick<ClassInfo, 'name'>, period: Period): string {
  const part = period === 'year' ? 'CaNam' : period === 'hk1' ? 'HK1' : 'HK2';
  return `BangDiem_${filenamePart(cls.name)}_${part}.xlsx`;
}

// ---------- Tiện ích dựng sheet ----------

/** Tên sheet hợp lệ cho Excel (≤ 31 kí tự, không chứa * ? : \ / [ ]), không trùng trong workbook */
export function subjectSheetName(code: string, used: Set<string>): string {
  const base = (code.replace(/[*?:\\/[\]]/g, '_').trim() || 'MON').slice(0, 31);
  let name = base;
  let i = 2;
  while (used.has(name.toLowerCase())) {
    name = `${base.slice(0, 28)}_${i}`;
    i += 1;
  }
  used.add(name.toLowerCase());
  return name;
}

function writeTitle(ws: ExcelJS.Worksheet, text: string, span: number): void {
  if (span > 1) ws.mergeCells(1, 1, 1, span);
  const cell = ws.getCell(1, 1);
  cell.value = text;
  cell.font = { bold: true, size: 13 };
  cell.alignment = { vertical: 'middle', horizontal: 'left' };
  ws.getRow(1).height = 24;
}

function toCell(v: number | CommentLevel | null | undefined): ExcelJS.CellValue {
  if (v === null || v === undefined) return null;
  return typeof v === 'number' ? v : COMMENT_LABEL[v];
}

function subjectTitle(subject: Subject, period: Period, cls: Pick<ClassInfo, 'name'>): string {
  return `Môn: ${subject.name} – ${PERIOD_LABEL[period]} – Lớp ${cls.name}`;
}

function setWidths(ws: ExcelJS.Worksheet, headerCount: number): void {
  ws.getColumn(1).width = 10;
  ws.getColumn(2).width = 28;
  for (let c = 3; c <= headerCount; c++) ws.getColumn(c).width = 11;
  ws.getColumn(1).numFmt = '@';
}

/** Kiểm tra dữ liệu cho các cột điểm: dropdown Đ/CĐ (môn nhận xét) hoặc số 0–10 (môn điểm) */
function setScoreValidation(ws: ExcelJS.Worksheet, kind: Subject['kind'], fromCol: number, toCol: number, lastRow: number): void {
  for (let c = fromCol; c <= toCol; c++) {
    if (kind === 'comment') {
      setListValidation(ws, c, 3, lastRow, COMMENT_OPTIONS, 'Chọn Đ hoặc CĐ');
      continue;
    }
    ws.getColumn(c).numFmt = '0.0';
    for (let r = 3; r <= lastRow; r++) {
      ws.getCell(r, c).dataValidation = {
        type: 'decimal',
        operator: 'between',
        allowBlank: true,
        formulae: [0, 10],
        showErrorMessage: true,
        errorTitle: 'Điểm không hợp lệ',
        error: 'Nhập điểm từ 0 đến 10, tối đa 1 chữ số thập phân',
      };
    }
  }
}

interface SubjectSemesterSheetArgs {
  wb: ExcelJS.Workbook;
  cls: ClassInfo;
  subject: Subject;
  semester: Semester;
  students: ReadonlyArray<Student>;
  used: Set<string>;
  /** kết quả điền sẵn theo studentId (xuất); bỏ trống = mẫu nhập */
  values?: Map<number, SubjectSemesterResult>;
  /** thêm cột ĐTBmhk / Kết quả */
  withResult: boolean;
  /** thêm kiểm tra dữ liệu (dropdown Đ/CĐ, số 0–10) */
  withValidation: boolean;
}

/** Sheet một môn/học kì: dòng 1 tiêu đề, dòng 2 header, mỗi học sinh một dòng từ dòng 3 */
function addSubjectSemesterSheet(a: SubjectSemesterSheetArgs): ExcelJS.Worksheet {
  const { subject } = a;
  const ws = a.wb.addWorksheet(subjectSheetName(subject.code, a.used));
  const txCount = Math.max(0, subject.txCount);
  const headers = [CODE_HEADER, NAME_HEADER];
  for (let i = 1; i <= txCount; i++) headers.push(txHeader(i));
  headers.push(GK_HEADER, CK_HEADER);
  if (a.withResult) headers.push(subject.kind === 'score' ? AVG_HEADER : RESULT_HEADER);
  writeTitle(ws, subjectTitle(subject, a.semester === 1 ? 'hk1' : 'hk2', a.cls), headers.length);
  setHeader(ws, headers, { row: 2 });

  for (const s of a.students) {
    const r = a.values?.get(s.id);
    const cells: ExcelJS.CellValue[] = [s.code, s.fullName];
    for (let i = 0; i < txCount; i++) cells.push(toCell(r?.tx[i]));
    cells.push(toCell(r?.gk), toCell(r?.ck));
    if (a.withResult) cells.push(toCell(subject.kind === 'score' ? r?.average : r?.level));
    ws.addRow(cells);
  }
  const lastDataRow = 2 + a.students.length;
  applyBorders(ws, 2, Math.max(lastDataRow, 2), 1, headers.length);
  setWidths(ws, headers.length);
  const firstScoreCol = 3;
  const lastScoreCol = 2 + txCount + 2;
  if (subject.kind === 'score') for (let c = firstScoreCol; c <= headers.length; c++) ws.getColumn(c).numFmt = '0.0';
  if (a.withValidation) setScoreValidation(ws, subject.kind, firstScoreCol, lastScoreCol, Math.max(lastDataRow, 2 + MIN_VALIDATION_ROWS));
  if (a.withResult) {
    const col = headers.length;
    for (let r = 3; r <= lastDataRow; r++) ws.getCell(r, col).font = { bold: true };
  }
  return ws;
}

/** Sheet một môn cả năm: HK I, HK II, cả năm (đã thay bằng kiểm tra lại nếu có), kiểm tra lại */
function addSubjectYearSheet(args: {
  wb: ExcelJS.Workbook;
  cls: ClassInfo;
  subject: Subject;
  students: ReadonlyArray<Student>;
  used: Set<string>;
  values: Map<number, SubjectYearResult>;
}): ExcelJS.Worksheet {
  const { subject } = args;
  const ws = args.wb.addWorksheet(subjectSheetName(subject.code, args.used));
  const headers =
    subject.kind === 'score'
      ? [CODE_HEADER, NAME_HEADER, 'ĐTBmhkI', 'ĐTBmhkII', 'ĐTBmcn', 'Kiểm tra lại']
      : [CODE_HEADER, NAME_HEADER, 'Kết quả HK I', 'Kết quả HK II', 'Cả năm', 'Kiểm tra lại'];
  writeTitle(ws, subjectTitle(subject, 'year', args.cls), headers.length);
  setHeader(ws, headers, { row: 2 });
  for (const s of args.students) {
    const r = args.values.get(s.id);
    ws.addRow([s.code, s.fullName, toCell(r?.hk1), toCell(r?.hk2), toCell(r?.year), toCell(r?.retest)]);
  }
  const lastDataRow = 2 + args.students.length;
  applyBorders(ws, 2, Math.max(lastDataRow, 2), 1, headers.length);
  setWidths(ws, headers.length);
  if (subject.kind === 'score') for (let c = 3; c <= headers.length; c++) ws.getColumn(c).numFmt = '0.0';
  for (let r = 3; r <= lastDataRow; r++) ws.getCell(r, 5).font = { bold: true };
  return ws;
}

export function academicLabel(a: AcademicResult | undefined): string {
  if (!a || !a.level) return '';
  return LEVEL4_LABEL[a.level] + (a.adjusted ? ' (đã điều chỉnh)' : '');
}

/** Sheet TongHop: STT | Mã HS | Họ và tên | ĐTB từng môn (theo thứ tự môn) | Kết quả học tập */
function addSummarySheet(wb: ExcelJS.Workbook, res: ClassResults, period: Period, used: Set<string>): ExcelJS.Worksheet {
  used.add(SUMMARY_SHEET_NAME.toLowerCase());
  const ws = wb.addWorksheet(SUMMARY_SHEET_NAME);
  const subjects = res.activeSubjects;
  const headers = ['STT', CODE_HEADER, NAME_HEADER, ...subjects.map((s) => s.shortName || s.code), 'Kết quả học tập'];
  writeTitle(ws, `Bảng điểm ${PERIOD_LABEL[period]} – Lớp ${res.classInfo.name} – Năm học ${res.classInfo.schoolYear}`, headers.length);
  setHeader(ws, headers, { row: 2 });
  res.students.forEach((s, i) => {
    const sr = res.byStudent.get(s.id);
    const values = subjects.map((sub) => toCell(sr ? subjectValueForPeriod(sr.academics, sub.id, period) : null));
    ws.addRow([i + 1, s.code, s.fullName, ...values, academicLabel(sr?.academics.academic[period])]);
  });
  const lastDataRow = 2 + res.students.length;
  applyBorders(ws, 2, Math.max(lastDataRow, 2), 1, headers.length);
  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 10;
  ws.getColumn(2).numFmt = '@';
  ws.getColumn(3).width = 28;
  subjects.forEach((sub, i) => {
    const col = ws.getColumn(4 + i);
    col.width = 9;
    if (sub.kind === 'score') col.numFmt = '0.0';
  });
  ws.getColumn(headers.length).width = 24;
  for (let r = 3; r <= lastDataRow; r++) ws.getCell(r, headers.length).font = { bold: true };
  return ws;
}

const GUIDE_LINES = [
  'HƯỚNG DẪN NHẬP ĐIỂM',
  '',
  '1. Mỗi môn một sheet, tên sheet là mã môn (vd TOAN); dòng 1 ghi "Môn: <tên môn> – Học kì …". Không đổi tên sheet/tiêu đề để hệ thống nhận diện môn.',
  '2. Dòng 2 là tiêu đề cột: Mã HS | Họ và tên | ĐĐGtx1 … ĐĐGtxN | ĐĐGgk | ĐĐGck. Hệ thống cũng chấp nhận "TX1", "Thường xuyên 1", "GK", "Giữa kì", "CK", "Cuối kì".',
  '3. Học sinh được khớp theo Mã HS; nếu để trống mã thì khớp theo Họ và tên (không dấu). Trùng tên → cần ghi Mã HS.',
  '4. Môn điểm số: nhập điểm 0–10, tối đa 1 chữ số thập phân (7,5 hoặc 7.5). Môn nhận xét: nhập Đ hoặc CĐ (chấp nhận Đạt/Chưa đạt, D/CD).',
  '5. Ô để trống sẽ được bỏ qua (không xoá điểm đã có). Ô sai định dạng được báo lỗi theo sheet và dòng; các ô khác vẫn được nhập.',
  '6. Khi tải lên, chọn đúng học kì (1 hoặc 2) – học kì trong tệp chỉ để tham khảo.',
  '7. Có thể xoá bớt sheet môn không cần nhập; sheet HuongDan và TongHop được bỏ qua.',
];

function addGuideSheet(wb: ExcelJS.Workbook, used: Set<string>): void {
  used.add(GUIDE_SHEET_NAME.toLowerCase());
  const guide = wb.addWorksheet(GUIDE_SHEET_NAME);
  GUIDE_LINES.forEach((line, i) => {
    const cell = guide.getCell(i + 1, 1);
    cell.value = line;
    if (i === 0) cell.font = { bold: true, size: 13 };
    cell.alignment = { wrapText: true, vertical: 'top' };
  });
  guide.getColumn(1).width = 120;
}

// ---------- Mẫu nhập ----------

/** Mẫu nhập điểm một học kì: 1 sheet/môn đang hoạt động (mã + tên học sinh điền sẵn, ô điểm trống) + sheet HuongDan */
export function buildScoreTemplate(cls: ClassInfo, subjects: ReadonlyArray<Subject>, students: ReadonlyArray<Student>, semester: Semester): ExcelJS.Workbook {
  const wb = createWorkbook();
  const used = new Set<string>([GUIDE_SHEET_NAME.toLowerCase(), SUMMARY_SHEET_NAME.toLowerCase()]);
  for (const subject of subjects) {
    if (!subject.isActive) continue;
    addSubjectSemesterSheet({ wb, cls, subject, semester, students, used, withResult: false, withValidation: true });
  }
  addGuideSheet(wb, used);
  return wb;
}

// ---------- Xuất ----------

/** Bảng điểm của lớp theo kì: sheet TongHop đầu tiên + 1 sheet/môn (điểm thành phần + ĐTBmhk, hoặc HK I/HK II/ĐTBmcn khi cả năm) */
export function buildScoreExport(res: ClassResults, period: Period): ExcelJS.Workbook {
  const wb = createWorkbook();
  const used = new Set<string>([GUIDE_SHEET_NAME.toLowerCase()]);
  addSummarySheet(wb, res, period, used);
  const semester: Semester | null = period === 'hk1' ? 1 : period === 'hk2' ? 2 : null;
  for (const subject of res.activeSubjects) {
    if (semester === null) {
      const values = new Map<number, SubjectYearResult>();
      for (const s of res.students) {
        const y = res.byStudent.get(s.id)?.academics.year.find((r) => r.subjectId === subject.id);
        if (y) values.set(s.id, y);
      }
      addSubjectYearSheet({ wb, cls: res.classInfo, subject, students: res.students, used, values });
      continue;
    }
    const key = String(semester) as '1' | '2';
    const values = new Map<number, SubjectSemesterResult>();
    for (const s of res.students) {
      const r = res.byStudent.get(s.id)?.academics.semesters[key].find((x) => x.subjectId === subject.id);
      if (r) values.set(s.id, r);
    }
    addSubjectSemesterSheet({ wb, cls: res.classInfo, subject, semester, students: res.students, used, values, withResult: true, withValidation: false });
  }
  return wb;
}

// ---------- Nhập ----------

export interface ScoreImportError {
  /** số dòng trong sheet (1-based); 0 = lỗi chung của sheet/tệp */
  row: number;
  /** tên sheet (rỗng = lỗi chung của tệp) */
  sheet: string;
  message: string;
}

/** Kết quả nhập điểm: created/updated/skipped đếm theo Ô điểm; lỗi kèm tên sheet */
export interface ScoreImportResult extends ImportResult {
  errors: ScoreImportError[];
}

export type ScoreParse = { kind: 'empty' } | { kind: 'ok'; value: number } | { kind: 'invalid'; raw: string };
export type LevelParse = { kind: 'empty' } | { kind: 'ok'; value: CommentLevel } | { kind: 'invalid'; raw: string };

/** Ô điểm: số hoặc chuỗi "7,5"/"7.5"; phải trong [0, 10] và tối đa 1 chữ số thập phân */
export function parseScoreCell(v: ExcelJS.CellValue): ScoreParse {
  const raw = cellText(v);
  if (!raw) return { kind: 'empty' };
  if (typeof v !== 'number' && !/^[+-]?\d+([.,]\d+)?$/.test(raw)) return { kind: 'invalid', raw };
  const n = cellNumber(v);
  if (n === null || n < 0 || n > 10) return { kind: 'invalid', raw };
  const tenths = n * 10;
  if (Math.abs(tenths - Math.round(tenths)) > 1e-6) return { kind: 'invalid', raw };
  return { kind: 'ok', value: Math.round(tenths) / 10 };
}

/** Ô nhận xét: Đ/CĐ/Đạt/Chưa đạt/D/CD (không dấu, không phân biệt hoa thường) */
export function parseLevelCell(v: ExcelJS.CellValue): LevelParse {
  const raw = cellText(v);
  if (!raw) return { kind: 'empty' };
  const t = removeDiacritics(raw).replace(/[^a-z]/g, '');
  if (t === 'd' || t === 'dat' || t === 'pass') return { kind: 'ok', value: 'D' };
  if (t === 'cd' || t === 'chuadat' || t === 'c' || t === 'fail') return { kind: 'ok', value: 'CD' };
  return { kind: 'invalid', raw };
}

interface ScoreColumn {
  key: string;
  kind: 'tx' | 'gk' | 'ck';
  seq: number;
  label: string;
}

function scoreColumns(txCount: number): ScoreColumn[] {
  const cols: ScoreColumn[] = [];
  for (let i = 1; i <= txCount; i++) cols.push({ key: `tx${i}`, kind: 'tx', seq: i, label: txHeader(i) });
  cols.push({ key: 'gk', kind: 'gk', seq: 1, label: GK_HEADER }, { key: 'ck', kind: 'ck', seq: 1, label: CK_HEADER });
  return cols;
}

/** Header linh hoạt: ĐĐGtx1 / TX1 / Thường xuyên 1; ĐĐGgk / GK / Giữa kì; ĐĐGck / CK / Cuối kì */
export function scoreColumnSpecs(txCount: number): ColumnSpec<string>[] {
  const specs: ColumnSpec<string>[] = [
    { key: 'code', match: ['ma hs', 'ma hoc sinh', 'ma so hs', 'ma so'] },
    { key: 'fullName', match: ['ho va ten', 'ho ten', 'ten hoc sinh', 'ho va ten hoc sinh'] },
  ];
  for (let i = 1; i <= txCount; i++) {
    specs.push({
      key: `tx${i}`,
      match: [`ddgtx${i}`, `ddgtx ${i}`, `dgtx${i}`, `dgtx ${i}`, `tx${i}`, `tx ${i}`, `thuong xuyen ${i}`, `thuong xuyen lan ${i}`, `kttx${i}`, `kttx ${i}`],
    });
  }
  specs.push(
    { key: 'gk', match: ['ddggk', 'dggk', 'gk', 'giua ki', 'giua ky', 'giua hoc ki', 'giua hoc ky', 'kiem tra giua ki', 'ktgk'] },
    { key: 'ck', match: ['ddgck', 'dgck', 'ck', 'cuoi ki', 'cuoi ky', 'cuoi hoc ki', 'cuoi hoc ky', 'kiem tra cuoi ki', 'ktck'] },
  );
  return specs;
}

/** Tên sheet = mã môn, hoặc dòng tiêu đề "Môn: <tên>", hoặc tên sheet khớp tên/tên ngắn môn (không dấu) */
export function identifySubject(ws: ExcelJS.Worksheet, subjects: ReadonlyArray<Subject>): Subject | undefined {
  const byKey = new Map<string, Subject>();
  for (const s of subjects) {
    for (const k of [s.code, s.name, s.shortName]) {
      const n = normalizeHeader(k);
      if (n && !byKey.has(n)) byKey.set(n, s);
    }
  }
  const direct = byKey.get(normalizeHeader(ws.name));
  if (direct) return direct;

  let found: Subject | undefined;
  const maxScan = Math.min(5, ws.rowCount);
  for (let r = 1; r <= maxScan && !found; r++) {
    ws.getRow(r).eachCell({ includeEmpty: false }, (cell) => {
      if (found) return;
      const text = cellText(cell.value);
      const m = /^m[oô]n\s*:\s*(.+)$/i.exec(text);
      if (!m || !m[1]) return;
      const after = m[1];
      const first = after.split(/\s*[–—|]\s*|\s+-\s+/)[0] ?? after;
      found = byKey.get(normalizeHeader(first));
      if (found) return;
      const nAfter = normalizeHeader(after);
      const candidates = [...subjects].sort((a, b) => b.name.length - a.name.length);
      found = candidates.find((s) => {
        const n = normalizeHeader(s.name);
        return n.length > 0 && (nAfter === n || nAfter.startsWith(n + ' '));
      });
    });
  }
  return found;
}

function nameKey(fullName: string): string {
  return removeDiacritics(fullName).replace(/\s+/g, ' ').trim();
}

class RowError extends Error {}

interface StudentIndex {
  byCode: Map<string, StudentRow>;
  byName: Map<string, StudentRow[]>;
}

function indexStudents(rows: ReadonlyArray<StudentRow>): StudentIndex {
  const byCode = new Map<string, StudentRow>();
  const byName = new Map<string, StudentRow[]>();
  for (const s of rows) {
    if (s.code) byCode.set(s.code.trim().toUpperCase(), s);
    const k = nameKey(s.fullName);
    const list = byName.get(k);
    if (list) list.push(s);
    else byName.set(k, [s]);
  }
  return { byCode, byName };
}

/** Khớp theo Mã HS, không có/không thấy mã → theo họ tên không dấu; nhiều kết quả → lỗi dòng */
function matchStudent(idx: StudentIndex, codeRaw: string, nameRaw: string): StudentRow {
  const code = codeRaw.trim();
  if (code) {
    const s = idx.byCode.get(code.toUpperCase());
    if (s) return s;
  }
  const key = nameKey(nameRaw);
  if (!key) throw new RowError(code ? `Không tìm thấy học sinh có mã "${code}"` : 'Thiếu Mã HS và Họ và tên');
  const list = idx.byName.get(key) ?? [];
  if (list.length === 0) {
    throw new RowError(code ? `Không tìm thấy học sinh có mã "${code}" hoặc tên "${nameRaw.trim()}"` : `Không tìm thấy học sinh "${nameRaw.trim()}"`);
  }
  if (list.length > 1) throw new RowError(`Có ${list.length} học sinh cùng tên "${nameRaw.trim()}" – hãy ghi Mã HS để phân biệt`);
  return list[0] as StudentRow;
}

type ExistingRecord = { id: number; value: number | null; level: CommentLevel | null };

function recordKey(studentId: number, kind: string, seq: number): string {
  return `${studentId}|${kind}|${seq}`;
}

/**
 * Nhập điểm một học kì từ workbook vào lớp (gọi trong transaction). Đọc mọi sheet, nhận diện môn,
 * đọc header linh hoạt, khớp học sinh, parse từng ô; ô trống bỏ qua, ô không đổi tính skipped,
 * ô sai → lỗi (sheet + dòng) nhưng các ô khác vẫn được nhập. Không ném lỗi toàn cục vì một ô sai.
 */
export function importScoresFromWorkbook(db: DbOrTx, classId: number, wb: ExcelJS.Workbook, semester: Semester): ScoreImportResult {
  const result: ScoreImportResult = { created: 0, updated: 0, skipped: 0, errors: [] };
  const subjects = listSubjects(db, classId).filter((s) => s.isActive);
  const idx = indexStudents(listStudentRows(db, classId));
  let recognized = 0;
  for (const ws of wb.worksheets) {
    const subject = identifySubject(ws, subjects);
    if (!subject) continue;
    recognized += 1;
    importSheet(db, ws, subject, semester, idx, result);
  }
  if (recognized === 0) {
    result.errors.push({
      row: 0,
      sheet: '',
      message: 'Không nhận diện được sheet môn học nào (tên sheet phải là mã môn, vd TOAN, hoặc dòng 1 ghi "Môn: <tên môn>")',
    });
  }
  return result;
}

function importSheet(db: DbOrTx, ws: ExcelJS.Worksheet, subject: Subject, semester: Semester, idx: StudentIndex, result: ScoreImportResult): void {
  const parsed = readSheet(ws, scoreColumnSpecs(subject.txCount));
  if (!parsed || (parsed.columns.code === undefined && parsed.columns.fullName === undefined)) {
    result.errors.push({ row: 0, sheet: ws.name, message: `Sheet "${ws.name}" (môn ${subject.name}): không tìm thấy dòng tiêu đề có cột "Mã HS" hoặc "Họ và tên"` });
    return;
  }
  const columns = scoreColumns(subject.txCount).filter((c) => parsed.columns[c.key] !== undefined);
  if (columns.length === 0) {
    result.errors.push({ row: parsed.headerRow, sheet: ws.name, message: `Sheet "${ws.name}" (môn ${subject.name}): không có cột điểm (ĐĐGtx1…, ĐĐGgk, ĐĐGck)` });
    return;
  }

  const existing = new Map<string, ExistingRecord>();
  for (const r of db
    .select({ id: scoreRecords.id, studentId: scoreRecords.studentId, kind: scoreRecords.kind, seq: scoreRecords.seq, value: scoreRecords.value, level: scoreRecords.level })
    .from(scoreRecords)
    .where(and(eq(scoreRecords.subjectId, subject.id), eq(scoreRecords.semester, semester)))
    .all()) {
    existing.set(recordKey(r.studentId, r.kind, r.seq), { id: r.id, value: r.value, level: r.level });
  }

  const now = nowIso();
  for (const row of parsed.rows) {
    let student: StudentRow;
    try {
      student = matchStudent(idx, row.text('code'), row.text('fullName'));
    } catch (err) {
      result.errors.push({ row: row.row, sheet: ws.name, message: err instanceof Error ? err.message : 'Lỗi không xác định' });
      continue;
    }
    for (const col of columns) {
      const cellValue = (row as ParsedRow<string>).cells[col.key];
      let value: number | null = null;
      let level: CommentLevel | null = null;
      if (subject.kind === 'score') {
        const p = parseScoreCell(cellValue);
        if (p.kind === 'empty') {
          result.skipped += 1;
          continue;
        }
        if (p.kind === 'invalid') {
          result.errors.push({ row: row.row, sheet: ws.name, message: `${col.label}: điểm không hợp lệ "${p.raw}" (cần số từ 0 đến 10, tối đa 1 chữ số thập phân)` });
          continue;
        }
        value = p.value;
      } else {
        const p = parseLevelCell(cellValue);
        if (p.kind === 'empty') {
          result.skipped += 1;
          continue;
        }
        if (p.kind === 'invalid') {
          result.errors.push({ row: row.row, sheet: ws.name, message: `${col.label}: giá trị không hợp lệ "${p.raw}" (cần Đ hoặc CĐ)` });
          continue;
        }
        level = p.value;
      }
      const key = recordKey(student.id, col.kind, col.seq);
      const cur = existing.get(key);
      if (cur) {
        if (cur.value === value && cur.level === level) {
          result.skipped += 1;
          continue;
        }
        db.update(scoreRecords).set({ value, level, updatedAt: now }).where(eq(scoreRecords.id, cur.id)).run();
        existing.set(key, { id: cur.id, value, level });
        result.updated += 1;
      } else {
        const inserted = db
          .insert(scoreRecords)
          .values({ studentId: student.id, subjectId: subject.id, semester, kind: col.kind, seq: col.seq, value, level, updatedAt: now })
          .returning({ id: scoreRecords.id })
          .get();
        existing.set(key, { id: inserted.id, value, level });
        result.created += 1;
      }
    }
  }
}
