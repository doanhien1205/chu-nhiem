/**
 * Xuất Excel quỹ lớp (GET /classes/:classId/fund/export.xlsx):
 * - "SoQuy": sổ quỹ thu/chi theo ngày tăng dần, số dư luỹ kế
 * - "KhoanThu": ma trận học sinh × khoản thu đang hoạt động (đã nộp / trạng thái từng khoản, tổng phải nộp, tổng đã nộp)
 * - "TongHop": số dư, tổng thu/chi, theo danh mục, theo tháng, tình hình từng khoản thu
 */
import type ExcelJS from 'exceljs';
import { FUND_ITEM_KIND_LABEL, FUND_PAYMENT_STATUS_LABEL, FUND_TX_TYPE_LABEL } from '../../shared/labels';
import type { ClassInfo, FundItem, FundStudentRow, FundSummary, FundTransaction } from '../../shared/types';
import { applyBorders, autoWidth, createWorkbook, filenamePart, setHeader, styleHeaderRow, ymdToDate } from './excel';
import { categoryLabel } from './fund';

export const LEDGER_SHEET = 'SoQuy';
export const ITEMS_SHEET = 'KhoanThu';
export const FUND_SUMMARY_SHEET = 'TongHop';

/** Định dạng tiền VND trong Excel */
export const VND_FMT = '#,##0';
const DATE_FMT = 'dd/mm/yyyy';
const TITLE_FONT: Partial<ExcelJS.Font> = { bold: true, size: 14 };
const RED = 'FFC00000';

export interface FundExportData {
  classInfo: ClassInfo;
  /** mọi giao dịch của lớp (thứ tự bất kì – sheet tự sắp theo ngày tăng dần) */
  transactions: FundTransaction[];
  /** khoản thu đang hoạt động (cột của ma trận) */
  items: FundItem[];
  matrix: FundStudentRow[];
  summary: FundSummary;
}

/** QuyLop_7A_2026-2027.xlsx */
export function fundExportFilename(cls: Pick<ClassInfo, 'name' | 'schoolYear'>): string {
  return `QuyLop_${filenamePart(cls.name)}_${filenamePart(cls.schoolYear)}.xlsx`;
}

function titleRows(ws: ExcelJS.Worksheet, cls: ClassInfo, title: string, cols: number): void {
  ws.mergeCells(1, 1, 1, cols);
  const t = ws.getCell(1, 1);
  t.value = title;
  t.font = TITLE_FONT;
  t.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;
  ws.mergeCells(2, 1, 2, cols);
  const sub = ws.getCell(2, 1);
  sub.value = [cls.schoolName ? `Trường: ${cls.schoolName}` : '', `Lớp: ${cls.name}`, `Năm học: ${cls.schoolYear}`, cls.teacherName ? `GVCN: ${cls.teacherName}` : '']
    .filter(Boolean)
    .join(' – ');
  sub.alignment = { horizontal: 'center' };
}

function money(cell: ExcelJS.Cell, value: number | null | undefined): void {
  cell.value = value === null || value === undefined ? '' : value;
  cell.numFmt = VND_FMT;
  cell.alignment = { horizontal: 'right' };
}

/** Sheet SoQuy */
function addLedgerSheet(wb: ExcelJS.Workbook, data: FundExportData): void {
  const ws = wb.addWorksheet(LEDGER_SHEET);
  const headers = ['STT', 'Ngày', 'Loại', 'Danh mục', 'Nội dung', 'Thu', 'Chi', 'Số dư luỹ kế'];
  const headerRow = 3;
  titleRows(ws, data.classInfo, 'SỔ QUỸ LỚP', headers.length);
  setHeader(ws, headers, { row: headerRow });
  const rows = [...data.transactions].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  let balance = 0;
  rows.forEach((t, i) => {
    const r = headerRow + 1 + i;
    balance += t.type === 'thu' ? t.amount : -t.amount;
    const row = ws.getRow(r);
    row.getCell(1).value = i + 1;
    const d = row.getCell(2);
    d.value = ymdToDate(t.date) ?? t.date;
    d.numFmt = DATE_FMT;
    d.alignment = { horizontal: 'center' };
    row.getCell(3).value = FUND_TX_TYPE_LABEL[t.type];
    row.getCell(4).value = categoryLabel(t.category);
    row.getCell(5).value = t.description;
    money(row.getCell(6), t.type === 'thu' ? t.amount : null);
    money(row.getCell(7), t.type === 'chi' ? t.amount : null);
    money(row.getCell(8), balance);
    if (balance < 0) row.getCell(8).font = { color: { argb: RED } };
  });
  const totalRow = headerRow + rows.length + 1;
  ws.getCell(totalRow, 5).value = 'Tổng cộng';
  ws.getCell(totalRow, 5).font = { bold: true };
  money(ws.getCell(totalRow, 6), data.summary.totalThu);
  money(ws.getCell(totalRow, 7), data.summary.totalChi);
  money(ws.getCell(totalRow, 8), data.summary.balance);
  for (let c = 6; c <= 8; c++) ws.getCell(totalRow, c).font = { bold: true };
  applyBorders(ws, headerRow, totalRow, 1, headers.length);
  autoWidth(ws, { min: 6, max: 50 });
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 12;
  ws.getColumn(5).width = 44;
  for (let c = 6; c <= 8; c++) ws.getColumn(c).width = 16;
}

/** Sheet KhoanThu (ma trận) */
function addMatrixSheet(wb: ExcelJS.Workbook, data: FundExportData): void {
  const ws = wb.addWorksheet(ITEMS_SHEET);
  const { items, matrix } = data;
  const headers = ['STT', 'Mã', 'Họ tên'];
  for (const item of items) headers.push(`${item.name}\n(${FUND_ITEM_KIND_LABEL[item.kind]} – ${item.amount.toLocaleString('vi-VN')} đ)`, 'Trạng thái');
  headers.push('Tổng phải nộp', 'Tổng đã nộp');
  const headerRow = 3;
  titleRows(ws, data.classInfo, 'THEO DÕI NỘP TIỀN CÁC KHOẢN THU', headers.length);
  setHeader(ws, headers, { row: headerRow, height: 48 });
  ws.views = [{ state: 'frozen', xSplit: 3, ySplit: headerRow }];
  matrix.forEach((row, i) => {
    const r = headerRow + 1 + i;
    const xr = ws.getRow(r);
    xr.getCell(1).value = i + 1;
    xr.getCell(2).value = row.studentCode;
    xr.getCell(3).value = row.studentName;
    items.forEach((item, j) => {
      const st = row.items[String(item.id)];
      const paidCell = xr.getCell(4 + j * 2);
      const statusCell = xr.getCell(5 + j * 2);
      money(paidCell, st?.paid ?? 0);
      statusCell.value = st ? FUND_PAYMENT_STATUS_LABEL[st.status] : '';
      statusCell.alignment = { horizontal: 'center' };
      if (st?.status === 'chua' || st?.status === 'thieu') statusCell.font = { color: { argb: RED } };
    });
    money(xr.getCell(4 + items.length * 2), row.totalDue);
    money(xr.getCell(5 + items.length * 2), row.totalPaid);
  });
  const totalRow = headerRow + matrix.length + 1;
  ws.getCell(totalRow, 3).value = 'Tổng cộng';
  ws.getCell(totalRow, 3).font = { bold: true };
  items.forEach((item, j) => {
    const sum = matrix.reduce((s, row) => s + (row.items[String(item.id)]?.paid ?? 0), 0);
    money(ws.getCell(totalRow, 4 + j * 2), sum);
    ws.getCell(totalRow, 4 + j * 2).font = { bold: true };
  });
  money(ws.getCell(totalRow, 4 + items.length * 2), matrix.reduce((s, r) => s + r.totalDue, 0));
  money(ws.getCell(totalRow, 5 + items.length * 2), matrix.reduce((s, r) => s + r.totalPaid, 0));
  applyBorders(ws, headerRow, totalRow, 1, headers.length);
  autoWidth(ws, { min: 6, max: 30 });
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 9;
  ws.getColumn(3).width = 26;
  for (let j = 0; j < items.length; j++) {
    ws.getColumn(4 + j * 2).width = 16;
    ws.getColumn(5 + j * 2).width = 13;
  }
  ws.getColumn(4 + items.length * 2).width = 16;
  ws.getColumn(5 + items.length * 2).width = 16;
}

/** Sheet TongHop */
function addSummarySheet(wb: ExcelJS.Workbook, data: FundExportData): void {
  const ws = wb.addWorksheet(FUND_SUMMARY_SHEET);
  const { summary } = data;
  const cols = 8;
  titleRows(ws, data.classInfo, 'TỔNG HỢP QUỸ LỚP', cols);
  let r = 4;
  const kv = (label: string, value: number) => {
    ws.getCell(r, 1).value = label;
    ws.getCell(r, 1).font = { bold: true };
    money(ws.getCell(r, 2), value);
    r += 1;
  };
  kv('Số dư hiện tại', summary.balance);
  kv('Tổng thu', summary.totalThu);
  kv('Tổng chi', summary.totalChi);
  r += 1;

  // Theo danh mục
  ws.getCell(r, 1).value = 'THEO DANH MỤC';
  ws.getCell(r, 1).font = { bold: true };
  r += 1;
  const catHeader = r;
  ws.getRow(r).values = ['Loại', 'Danh mục', 'Số giao dịch', 'Số tiền'];
  styleHeaderRow(ws, r, 22);
  r += 1;
  for (const c of summary.byCategory) {
    ws.getCell(r, 1).value = FUND_TX_TYPE_LABEL[c.type];
    ws.getCell(r, 2).value = categoryLabel(c.category);
    ws.getCell(r, 3).value = c.count;
    money(ws.getCell(r, 4), c.amount);
    r += 1;
  }
  if (summary.byCategory.length === 0) {
    ws.getCell(r, 1).value = '(chưa có giao dịch)';
    r += 1;
  }
  applyBorders(ws, catHeader, r - 1, 1, 4);
  r += 1;

  // Theo tháng
  ws.getCell(r, 1).value = 'THEO THÁNG';
  ws.getCell(r, 1).font = { bold: true };
  r += 1;
  const monthHeader = r;
  ws.getRow(r).values = ['Tháng', 'Thu', 'Chi', 'Chênh lệch'];
  styleHeaderRow(ws, r, 22);
  r += 1;
  for (const m of summary.byMonth) {
    const [y, mo] = m.month.split('-');
    ws.getCell(r, 1).value = `${mo}/${y}`;
    money(ws.getCell(r, 2), m.thu);
    money(ws.getCell(r, 3), m.chi);
    money(ws.getCell(r, 4), m.thu - m.chi);
    r += 1;
  }
  applyBorders(ws, monthHeader, r - 1, 1, 4);
  r += 1;

  // Các khoản thu
  ws.getCell(r, 1).value = 'CÁC KHOẢN THU ĐANG HOẠT ĐỘNG';
  ws.getCell(r, 1).font = { bold: true };
  r += 1;
  const itemHeader = r;
  ws.getRow(r).values = ['Khoản thu', 'Loại', 'Mức thu/HS', 'Dự kiến', 'Đã thu', 'Đủ', 'Thiếu', 'Chưa', 'Miễn'];
  styleHeaderRow(ws, r, 22);
  r += 1;
  for (const it of summary.items) {
    ws.getCell(r, 1).value = it.item.name;
    ws.getCell(r, 2).value = FUND_ITEM_KIND_LABEL[it.item.kind];
    money(ws.getCell(r, 3), it.item.amount);
    money(ws.getCell(r, 4), it.expectedTotal);
    money(ws.getCell(r, 5), it.collected);
    ws.getCell(r, 6).value = it.paidCount;
    ws.getCell(r, 7).value = it.partialCount;
    ws.getCell(r, 8).value = it.unpaidCount;
    ws.getCell(r, 9).value = it.exemptCount;
    r += 1;
  }
  if (summary.items.length === 0) {
    ws.getCell(r, 1).value = '(chưa có khoản thu)';
    r += 1;
  }
  applyBorders(ws, itemHeader, r - 1, 1, 9);
  autoWidth(ws, { min: 8, max: 40 });
  ws.getColumn(1).width = 30;
  for (let c = 2; c <= 5; c++) ws.getColumn(c).width = Math.max(ws.getColumn(c).width ?? 0, 16);
}

export function buildFundExport(data: FundExportData): ExcelJS.Workbook {
  const wb = createWorkbook();
  addLedgerSheet(wb, data);
  addMatrixSheet(wb, data);
  addSummarySheet(wb, data);
  return wb;
}
