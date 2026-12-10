/**
 * Xuất Excel bảng tổng kết (GET /classes/:classId/summary/export.xlsx):
 * - "TongHop": mỗi học sinh một dòng (ĐTB/Đ-CĐ từng môn, học tập, rèn luyện, danh hiệu, lên lớp, nghỉ, vi phạm)
 * - "ThongKe": phân bố mức + thống kê theo môn
 * - "KhenThuong", "KiemTraLai": chỉ khi xuất cả năm
 */
import type ExcelJS from 'exceljs';
import { formatValue } from '../../domain';
import { COMMENT_LABEL, GENDER_LABEL, LEVEL4_LABEL, PERIOD_LABEL, PROMOTION_LABEL, REWARD_LABEL, SUBJECT_KIND_LABEL } from '../../shared/labels';
import type { ClassInfo, ClassSummary, Level4, Period, PromotionStatus, RewardTitle, SummaryRow } from '../../shared/types';
import { applyBorders, autoWidth, createWorkbook, filenamePart, setHeader, styleHeaderRow } from './excel';

export const SUMMARY_SHEET = 'TongHop';
export const STATS_SHEET = 'ThongKe';
export const REWARD_SHEET = 'KhenThuong';
export const RETEST_SHEET = 'KiemTraLai';

const PERIOD_FILE_PART: Record<Period, string> = { hk1: 'HK1', hk2: 'HK2', year: 'CaNam' };
const LEVEL_ROWS: Array<[Level4 | 'none', string]> = [
  ['T', LEVEL4_LABEL.T],
  ['K', LEVEL4_LABEL.K],
  ['D', LEVEL4_LABEL.D],
  ['CD', LEVEL4_LABEL.CD],
  ['none', 'Chưa xếp'],
];
const REWARD_ROWS: RewardTitle[] = ['xuat_sac', 'gioi'];
const PROMOTION_ROWS: PromotionStatus[] = ['len_lop', 'kiem_tra_lai', 'ren_luyen_he', 'kiem_tra_lai_va_ren_luyen_he', 'o_lai_lop', 'chua_du_du_lieu'];
/** Trạng thái đưa vào sheet "KiemTraLai" */
const RETEST_STATUSES: ReadonlySet<PromotionStatus> = new Set(['kiem_tra_lai', 'ren_luyen_he', 'kiem_tra_lai_va_ren_luyen_he', 'o_lai_lop']);

const RED = 'FFC00000';
const TITLE_FONT: Partial<ExcelJS.Font> = { bold: true, size: 14 };

/** TongKet_7A_HK1.xlsx */
export function summaryExportFilename(cls: Pick<ClassInfo, 'name'>, period: Period): string {
  return `TongKet_${filenamePart(cls.name)}_${PERIOD_FILE_PART[period]}.xlsx`;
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

function academicText(row: SummaryRow): string {
  const a = row.academic;
  if (a.level === null) return '';
  return LEVEL4_LABEL[a.level] + (a.adjusted ? ' (điều chỉnh)' : '');
}

function percent(n: number, total: number): number | '' {
  return total > 0 ? Math.round((n / total) * 1000) / 10 : '';
}

/** Sheet TongHop */
function addSummarySheet(wb: ExcelJS.Workbook, summary: ClassSummary): void {
  const { classInfo, period, subjects, rows } = summary;
  const isYear = period === 'year';
  const ws = wb.addWorksheet(SUMMARY_SHEET);
  const headers = [
    'STT',
    'Mã HS',
    'Họ và tên',
    'Giới tính',
    ...subjects.map((s) => s.shortName || s.name),
    'Kết quả học tập',
    'Kết quả rèn luyện',
    ...(isYear ? ['Danh hiệu', 'Xét lên lớp'] : []),
    'Số buổi nghỉ',
    'Vi phạm',
  ];
  const headerRow = 3;
  const firstSubjectCol = 5;
  titleRows(ws, classInfo, `TỔNG HỢP KẾT QUẢ HỌC TẬP, RÈN LUYỆN – ${PERIOD_LABEL[period].toUpperCase()}`, headers.length);
  setHeader(ws, headers, { row: headerRow, height: 40 });

  rows.forEach((row, i) => {
    const r = headerRow + 1 + i;
    const values: ExcelJS.CellValue[] = [
      i + 1,
      row.studentCode,
      row.studentName,
      GENDER_LABEL[row.gender],
      ...subjects.map((s): ExcelJS.CellValue => {
        const v = row.subjectValues[String(s.id)];
        if (v === null || v === undefined) return '';
        return typeof v === 'number' ? v : COMMENT_LABEL[v];
      }),
      academicText(row),
      row.conduct ? LEVEL4_LABEL[row.conduct] : '',
      ...(isYear ? [row.reward ? REWARD_LABEL[row.reward] : '', row.promotion ? PROMOTION_LABEL[row.promotion.status] : ''] : []),
      row.absences,
      row.violations,
    ];
    ws.getRow(r).values = values;
    subjects.forEach((s, j) => {
      const cell = ws.getCell(r, firstSubjectCol + j);
      cell.alignment = { horizontal: 'center' };
      if (s.kind === 'score') cell.numFmt = '0.0';
      const v = row.subjectValues[String(s.id)];
      if ((typeof v === 'number' && v < 5) || v === 'CD') cell.font = { color: { argb: RED } };
    });
    const acadCell = ws.getCell(r, firstSubjectCol + subjects.length);
    if (row.academic.level === 'CD') acadCell.font = { color: { argb: RED } };
  });

  applyBorders(ws, headerRow, headerRow + rows.length, 1, headers.length);
  autoWidth(ws, { min: 6, max: 30 });
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 9;
  ws.getColumn(3).width = 26;
  ws.getColumn(4).width = 9;
  subjects.forEach((_s, j) => {
    ws.getColumn(firstSubjectCol + j).width = 7;
  });
  ws.getColumn(2).numFmt = '@';
}

/** Sheet ThongKe */
function addStatsSheet(wb: ExcelJS.Workbook, summary: ClassSummary): void {
  const { classInfo, period, rows, distribution, subjectStats } = summary;
  const ws = wb.addWorksheet(STATS_SHEET);
  titleRows(ws, classInfo, `THỐNG KÊ KẾT QUẢ – ${PERIOD_LABEL[period].toUpperCase()}`, 8);
  const total = rows.length;
  let r = 3;

  const section = (header: string[], body: ExcelJS.CellValue[][]): void => {
    ws.getRow(r).values = header;
    styleHeaderRow(ws, r, 22);
    const start = r;
    r++;
    for (const line of body) {
      ws.getRow(r).values = line;
      r++;
    }
    applyBorders(ws, start, r - 1, 1, header.length);
    r++; // dòng trống giữa các phần
  };

  section(
    ['Kết quả học tập', 'Số HS', 'Tỉ lệ (%)'],
    LEVEL_ROWS.map(([k, label]) => [label, distribution.academic[k], percent(distribution.academic[k], total)]),
  );
  section(
    ['Kết quả rèn luyện', 'Số HS', 'Tỉ lệ (%)'],
    LEVEL_ROWS.map(([k, label]) => [label, distribution.conduct[k], percent(distribution.conduct[k], total)]),
  );
  if (period === 'year') {
    section(
      ['Danh hiệu', 'Số HS', 'Tỉ lệ (%)'],
      REWARD_ROWS.map((k) => [REWARD_LABEL[k], distribution.rewards[k], percent(distribution.rewards[k], total)]),
    );
    section(
      ['Xét lên lớp', 'Số HS', 'Tỉ lệ (%)'],
      PROMOTION_ROWS.map((k) => [PROMOTION_LABEL[k], distribution.promotion[k], percent(distribution.promotion[k], total)]),
    );
  }
  const statsStart = r;
  section(
    ['Môn học', 'Hình thức', 'ĐTB lớp', 'Số HS ≥ 8,0', 'Số HS ≥ 6,5', 'Số HS ≥ 5,0', 'Số HS < 5,0', 'Số HS CĐ'],
    subjectStats.map((s) => [s.name, SUBJECT_KIND_LABEL[s.kind], s.average ?? '', s.ge8, s.ge65, s.ge5, s.lt5, s.cd]),
  );
  for (let i = statsStart + 1; i < statsStart + 1 + subjectStats.length; i++) ws.getCell(i, 3).numFmt = '0.0';

  ws.getRow(1).height = 24;
  autoWidth(ws, { min: 10, max: 40 });
  ws.getColumn(1).width = 34;
  ws.getColumn(2).width = 28;
}

/** Sheet KhenThuong (cả năm): học sinh đạt danh hiệu Xuất sắc / Giỏi */
function addRewardSheet(wb: ExcelJS.Workbook, summary: ClassSummary): void {
  const ws = wb.addWorksheet(REWARD_SHEET);
  const headers = ['STT', 'Mã HS', 'Họ và tên', 'Danh hiệu', 'Học tập cả năm', 'Rèn luyện cả năm'];
  titleRows(ws, summary.classInfo, 'DANH SÁCH HỌC SINH ĐƯỢC KHEN THƯỞNG CUỐI NĂM (TT22/2021 Điều 15)', headers.length);
  setHeader(ws, headers, { row: 3 });
  const awarded = REWARD_ROWS.flatMap((title) => summary.rows.filter((row) => row.reward === title));
  awarded.forEach((row, i) => {
    ws.getRow(4 + i).values = [
      i + 1,
      row.studentCode,
      row.studentName,
      row.reward ? REWARD_LABEL[row.reward] : '',
      row.academic.level ? LEVEL4_LABEL[row.academic.level] : '',
      row.conduct ? LEVEL4_LABEL[row.conduct] : '',
    ];
  });
  if (awarded.length === 0) ws.getCell(4, 1).value = 'Không có học sinh đạt danh hiệu.';
  applyBorders(ws, 3, 3 + Math.max(1, awarded.length), 1, headers.length);
  autoWidth(ws, { min: 6, max: 30 });
  ws.getColumn(1).width = 5;
  ws.getColumn(3).width = 26;
  ws.getColumn(2).numFmt = '@';
}

/** Sheet KiemTraLai (cả năm): kiểm tra lại / rèn luyện hè / không được lên lớp, kèm môn */
function addRetestSheet(wb: ExcelJS.Workbook, summary: ClassSummary): void {
  const ws = wb.addWorksheet(RETEST_SHEET);
  const headers = ['STT', 'Mã HS', 'Họ và tên', 'Kết quả xét', 'Môn kiểm tra lại', 'Học tập cả năm', 'Rèn luyện cả năm', 'Số buổi nghỉ', 'Lý do'];
  titleRows(ws, summary.classInfo, 'DANH SÁCH KIỂM TRA LẠI – RÈN LUYỆN TRONG HÈ – KHÔNG ĐƯỢC LÊN LỚP (TT22/2021 Điều 12–14)', headers.length);
  setHeader(ws, headers, { row: 3 });
  const list = summary.rows.filter((row) => row.promotion && RETEST_STATUSES.has(row.promotion.status));
  list.forEach((row, i) => {
    const p = row.promotion;
    ws.getRow(4 + i).values = [
      i + 1,
      row.studentCode,
      row.studentName,
      p ? PROMOTION_LABEL[p.status] : '',
      p ? p.retestSubjects.map((s) => `${s.name} (${formatValue(s.value)})`).join('; ') : '',
      row.academic.level ? LEVEL4_LABEL[row.academic.level] : '',
      row.conduct ? LEVEL4_LABEL[row.conduct] : '',
      row.absences,
      p ? p.reasons.join(' ') : '',
    ];
    ws.getCell(4 + i, 9).alignment = { wrapText: true, vertical: 'top' };
  });
  if (list.length === 0) ws.getCell(4, 1).value = 'Không có học sinh thuộc diện kiểm tra lại, rèn luyện trong hè hoặc không được lên lớp.';
  applyBorders(ws, 3, 3 + Math.max(1, list.length), 1, headers.length);
  autoWidth(ws, { min: 6, max: 40 });
  ws.getColumn(1).width = 5;
  ws.getColumn(3).width = 26;
  ws.getColumn(5).width = 40;
  ws.getColumn(9).width = 60;
  ws.getColumn(2).numFmt = '@';
}

/** Workbook tổng kết theo kì (KhenThuong/KiemTraLai chỉ có khi xuất cả năm) */
export function buildSummaryWorkbook(summary: ClassSummary): ExcelJS.Workbook {
  const wb = createWorkbook();
  addSummarySheet(wb, summary);
  addStatsSheet(wb, summary);
  if (summary.period === 'year') {
    addRewardSheet(wb, summary);
    addRetestSheet(wb, summary);
  }
  return wb;
}
