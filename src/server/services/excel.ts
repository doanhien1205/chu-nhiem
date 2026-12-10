/**
 * Helper dùng chung cho exceljs: tạo workbook, style header, auto width,
 * đọc sheet thành mảng object theo header "linh hoạt" (không dấu, chữ thường, chứa từ khoá),
 * parse ngày, đọc tệp upload, tạo response .xlsx.
 * Thiết kế để module học sinh và module điểm số cùng dùng.
 */
import ExcelJS from 'exceljs';
import type { Context } from 'hono';
import { badRequest } from '../lib/errors';
import { removeDiacritics } from '../lib/util';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
};

export function createWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sổ chủ nhiệm';
  wb.created = new Date();
  return wb;
}

/** Ghi dòng header (mặc định dòng 1), in đậm, nền xám nhạt, căn giữa, viền; tuỳ chọn đóng băng dòng header */
export function setHeader(ws: ExcelJS.Worksheet, headers: string[], opts: { row?: number; freeze?: boolean; height?: number } = {}): void {
  const rowNumber = opts.row ?? 1;
  const row = ws.getRow(rowNumber);
  row.values = headers;
  styleHeaderRow(ws, rowNumber, opts.height);
  if (opts.freeze ?? true) ws.views = [{ state: 'frozen', ySplit: rowNumber }];
}

export function styleHeaderRow(ws: ExcelJS.Worksheet, rowNumber = 1, height = 30): void {
  const row = ws.getRow(rowNumber);
  row.height = height;
  row.eachCell({ includeEmpty: false }, (cell) => {
    cell.font = { bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
    cell.border = thinBorder;
  });
}

/** Kẻ viền mỏng cho vùng dữ liệu */
export function applyBorders(ws: ExcelJS.Worksheet, fromRow: number, toRow: number, fromCol: number, toCol: number): void {
  for (let r = fromRow; r <= toRow; r++) {
    for (let c = fromCol; c <= toCol; c++) ws.getCell(r, c).border = thinBorder;
  }
}

/** Độ rộng cột theo nội dung dài nhất (tính theo dòng dài nhất nếu có xuống dòng) */
export function autoWidth(ws: ExcelJS.Worksheet, opts: { min?: number; max?: number } = {}): void {
  const min = opts.min ?? 6;
  const max = opts.max ?? 50;
  for (let c = 1; c <= ws.columnCount; c++) {
    const col = ws.getColumn(c);
    let width = min;
    col.eachCell({ includeEmpty: false }, (cell) => {
      const longest = cellText(cell.value)
        .split('\n')
        .reduce((m, line) => Math.max(m, line.length), 0);
      width = Math.max(width, Math.min(max, longest + 2));
    });
    col.width = width;
  }
}

/** Danh sách chọn (dropdown) cho một cột trong khoảng dòng */
export function setListValidation(ws: ExcelJS.Worksheet, col: number, fromRow: number, toRow: number, options: string[], error?: string): void {
  const formula = `"${options.join(',')}"`;
  for (let r = fromRow; r <= toRow; r++) {
    ws.getCell(r, col).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [formula],
      showErrorMessage: Boolean(error),
      errorTitle: 'Giá trị không hợp lệ',
      error,
    };
  }
}

// ---------- Đọc giá trị ô ----------

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Date (exceljs trả về theo UTC) → 'YYYY-MM-DD' */
export function dateToYMD(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** 'YYYY-MM-DD' → Date UTC nửa đêm (để ghi ô ngày trong Excel) */
export function ymdToDate(ymd: string | null | undefined): Date | null {
  if (!ymd) return null;
  const d = new Date(ymd + 'T00:00:00Z');
  return Number.isNaN(d.getTime()) ? null : d;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** Chuỗi hiển thị của một ô (rich text, formula, hyperlink, Date → dd/mm/yyyy, số → chuỗi) */
export function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (v instanceof Date) {
    const y = dateToYMD(v);
    return `${y.slice(8, 10)}/${y.slice(5, 7)}/${y.slice(0, 4)}`;
  }
  if (isObject(v)) {
    if ('richText' in v && Array.isArray(v.richText)) {
      return (v.richText as Array<{ text?: string }>).map((t) => t.text ?? '').join('').trim();
    }
    if ('text' in v) return cellText(v.text as ExcelJS.CellValue);
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue);
    if ('error' in v) return '';
  }
  return '';
}

/** Giá trị số của ô (hoặc chuỗi số kiểu "7,5"); null nếu rỗng/không phải số */
export function cellNumber(v: ExcelJS.CellValue): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (isObject(v) && 'result' in v) return cellNumber(v.result as ExcelJS.CellValue);
  const t = cellText(v).replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * SĐT trong ô: Excel thường mất số 0 đầu khi ô là kiểu số (912345678) → thêm lại.
 * Chỉ làm sạch, không kiểm tra hợp lệ (dùng normalizePhoneVN sau).
 */
export function cellPhoneText(v: ExcelJS.CellValue): string {
  let s: string;
  if (typeof v === 'number') s = String(Math.round(v));
  else if (isObject(v) && 'result' in v && typeof v.result === 'number') s = String(Math.round(v.result));
  else s = cellText(v);
  s = s.replace(/[\s.\-()]/g, '');
  return /^\d{9}$/.test(s) ? '0' + s : s;
}

export type DateCellParse = { kind: 'empty' } | { kind: 'ok'; value: string } | { kind: 'invalid'; raw: string };

function isValidYMD(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Parse chuỗi ngày: dd/mm/yyyy, d/m/yyyy, dd-mm-yyyy, dd.mm.yyyy, yyyy-mm-dd, yyyy/mm/dd, dd/mm/yy, ISO datetime */
export function parseDateText(raw: string): DateCellParse {
  const t = raw.trim();
  if (!t) return { kind: 'empty' };
  let y: number | undefined;
  let m: number | undefined;
  let d: number | undefined;
  let match: RegExpExecArray | null;
  if ((match = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(t))) {
    d = Number(match[1]);
    m = Number(match[2]);
    y = Number(match[3]);
  } else if ((match = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})(?:[T\s].*)?$/.exec(t))) {
    y = Number(match[1]);
    m = Number(match[2]);
    d = Number(match[3]);
  } else if ((match = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2})$/.exec(t))) {
    d = Number(match[1]);
    m = Number(match[2]);
    const yy = Number(match[3]);
    y = yy < 50 ? 2000 + yy : 1900 + yy;
  }
  if (y === undefined || m === undefined || d === undefined || !isValidYMD(y, m, d)) return { kind: 'invalid', raw: t };
  return { kind: 'ok', value: `${y}-${pad2(m)}-${pad2(d)}` };
}

/** Parse ô ngày: Date của Excel, số serial Excel, hoặc chuỗi (xem parseDateText) */
export function parseDateCell(v: ExcelJS.CellValue): DateCellParse {
  if (v === null || v === undefined || v === '') return { kind: 'empty' };
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? { kind: 'invalid', raw: String(v) } : { kind: 'ok', value: dateToYMD(v) };
  if (typeof v === 'number') {
    // serial Excel (1900-based): 1 = 1900-01-01; chỉ chấp nhận khoảng hợp lý
    if (v >= 1000 && v < 100000) {
      const d = new Date(Math.round((v - 25569) * 86400000));
      return { kind: 'ok', value: dateToYMD(d) };
    }
    return { kind: 'invalid', raw: String(v) };
  }
  if (isObject(v) && 'result' in v) return parseDateCell(v.result as ExcelJS.CellValue);
  return parseDateText(cellText(v));
}

// ---------- Đọc sheet theo header linh hoạt ----------

/** Chuẩn hoá header để so khớp: bỏ dấu, chữ thường, chỉ giữ chữ/số, gộp khoảng trắng */
export function normalizeHeader(s: string): string {
  return removeDiacritics(s)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface ColumnSpec<K extends string> {
  key: K;
  /** Các cách gọi header (so khớp "chứa" sau khi chuẩn hoá; cụm dài nhất thắng) */
  match: string[];
}

export interface ParsedRow<K extends string> {
  /** số dòng trong sheet (1-based) */
  row: number;
  cells: Partial<Record<K, ExcelJS.CellValue>>;
  text: (key: K) => string;
}

export interface ParsedSheet<K extends string> {
  sheetName: string;
  headerRow: number;
  /** cột (1-based) của từng khoá tìm thấy */
  columns: Partial<Record<K, number>>;
  rows: ParsedRow<K>[];
}

/** Khớp các ô của một dòng với spec cột; mỗi khoá chỉ nhận một cột (cột đầu tiên), mỗi ô chọn cụm dài nhất */
export function matchHeaderRow<K extends string>(row: ExcelJS.Row, specs: ReadonlyArray<ColumnSpec<K>>): Partial<Record<K, number>> {
  const columns: Partial<Record<K, number>> = {};
  const used = new Set<K>();
  row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const h = normalizeHeader(cellText(cell.value));
    if (!h) return;
    let best: { key: K; len: number } | null = null;
    for (const spec of specs) {
      if (used.has(spec.key)) continue;
      for (const phrase of spec.match) {
        const p = normalizeHeader(phrase);
        if (!p) continue;
        if (h === p || h.includes(p)) {
          if (!best || p.length > best.len) best = { key: spec.key, len: p.length };
        }
      }
    }
    if (best) {
      columns[best.key] = colNumber;
      used.add(best.key);
    }
  });
  return columns;
}

export interface ReadSheetOptions<K extends string> {
  /** các khoá bắt buộc phải có trong header (mặc định: ít nhất 2 khoá bất kì) */
  requiredKeys?: K[];
  /** số dòng đầu tối đa quét tìm header (mặc định 15) */
  maxHeaderScan?: number;
}

/** Tìm dòng header trong sheet; null nếu không có */
export function findHeader<K extends string>(
  ws: ExcelJS.Worksheet,
  specs: ReadonlyArray<ColumnSpec<K>>,
  opts: ReadSheetOptions<K> = {},
): { headerRow: number; columns: Partial<Record<K, number>> } | null {
  const maxScan = Math.min(opts.maxHeaderScan ?? 15, ws.rowCount);
  for (let r = 1; r <= maxScan; r++) {
    const columns = matchHeaderRow(ws.getRow(r), specs);
    const found = Object.keys(columns).length;
    const ok = opts.requiredKeys
      ? opts.requiredKeys.every((k) => columns[k] !== undefined)
      : found >= Math.min(2, specs.length);
    if (ok) return { headerRow: r, columns };
  }
  return null;
}

/** Đọc sheet thành các dòng dữ liệu theo header đã khớp; bỏ qua dòng mà mọi ô đã khớp đều rỗng */
export function readSheet<K extends string>(
  ws: ExcelJS.Worksheet,
  specs: ReadonlyArray<ColumnSpec<K>>,
  opts: ReadSheetOptions<K> = {},
): ParsedSheet<K> | null {
  const header = findHeader(ws, specs, opts);
  if (!header) return null;
  const entries = Object.entries(header.columns) as Array<[K, number]>;
  const rows: ParsedRow<K>[] = [];
  for (let r = header.headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cells: Partial<Record<K, ExcelJS.CellValue>> = {};
    let hasValue = false;
    for (const [key, col] of entries) {
      const v = row.getCell(col).value;
      cells[key] = v;
      if (!hasValue && cellText(v) !== '') hasValue = true;
    }
    if (!hasValue) continue;
    rows.push({ row: r, cells, text: (key) => cellText(cells[key]) });
  }
  return { sheetName: ws.name, headerRow: header.headerRow, columns: header.columns, rows };
}

/** Tìm sheet đầu tiên trong workbook có header hợp lệ (ưu tiên sheet có tên khớp `preferName`) */
export function readFirstMatchingSheet<K extends string>(
  wb: ExcelJS.Workbook,
  specs: ReadonlyArray<ColumnSpec<K>>,
  opts: ReadSheetOptions<K> & { preferName?: string } = {},
): ParsedSheet<K> | null {
  const sheets = [...wb.worksheets];
  if (opts.preferName) {
    const want = normalizeHeader(opts.preferName);
    sheets.sort((a, b) => Number(normalizeHeader(b.name).includes(want)) - Number(normalizeHeader(a.name).includes(want)));
  }
  for (const ws of sheets) {
    const parsed = readSheet(ws, specs, opts);
    if (parsed) return parsed;
  }
  return null;
}

// ---------- I/O ----------

export async function workbookToBuffer(wb: ExcelJS.Workbook): Promise<Buffer> {
  const out = await wb.xlsx.writeBuffer();
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}

export async function loadWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  // index.d.ts của exceljs khai báo `interface Buffer extends ArrayBuffer` riêng → không khớp Buffer của Node; runtime nhận Buffer bình thường
  await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
}

/** Đọc tệp .xlsx từ multipart (trường `field`, mặc định "file"); lỗi → 400 */
export async function readUploadedWorkbook(c: Context, field = 'file'): Promise<ExcelJS.Workbook> {
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    throw badRequest(`Yêu cầu phải là multipart/form-data có trường "${field}"`);
  }
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0) throw badRequest(`Thiếu tệp Excel (trường "${field}")`);
  const buf = Buffer.from(await file.arrayBuffer());
  // .xlsx là tệp zip → bắt đầu bằng "PK"
  if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) throw badRequest('Tệp không phải định dạng Excel .xlsx');
  try {
    return await loadWorkbook(buf);
  } catch {
    throw badRequest('Không đọc được tệp Excel');
  }
}

/** Tên tệp an toàn: bỏ dấu, thay kí tự lạ bằng "_" (dùng cho filename= dự phòng) */
export function asciiFilename(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\;]/g, '_');
}

/** Giá trị Content-Disposition có filename* UTF-8 (RFC 5987) kèm filename ASCII dự phòng */
export function contentDisposition(filename: string): string {
  return `attachment; filename="${asciiFilename(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** Response tải tệp .xlsx */
export function xlsxResponse(c: Context, buffer: Buffer, filename: string): Response {
  c.header('Content-Type', XLSX_MIME);
  c.header('Content-Disposition', contentDisposition(filename));
  c.header('Cache-Control', 'no-store');
  return c.body(new Uint8Array(buffer));
}

/** Làm sạch một đoạn tên để ghép vào tên tệp (7A → 7A, "7A 1" → 7A_1) */
export function filenamePart(s: string): string {
  return s.trim().replace(/[\s/\\:*?"<>|]+/g, '_');
}
