/**
 * Excel học sinh: mẫu nhập, nhập từ tệp (upsert), xuất danh sách.
 */
import type ExcelJS from 'exceljs';
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { guardians, students } from '../db/schema';
import { normalizePhoneVN, nowIso, removeDiacritics } from '../lib/util';
import { GENDER_LABEL, GUARDIAN_RELATION_LABEL, STUDENT_STATUS_LABEL } from '../../shared/labels';
import type { ClassInfo, Gender, GuardianRelation, ImportResult, StudentStatus } from '../../shared/types';
import {
  applyBorders,
  autoWidth,
  cellPhoneText,
  cellText,
  createWorkbook,
  parseDateCell,
  readFirstMatchingSheet,
  setHeader,
  setListValidation,
  ymdToDate,
  type ColumnSpec,
  type ParsedRow,
} from './excel';
import type { GuardianRow, StudentRow } from './mappers';
import { ensurePrimaryGuardian, guardiansByStudent, listStudentRows, nextSortOrder, nextStudentCode } from './students';

export const STUDENT_SHEET_NAME = 'HocSinh';
export const GUIDE_SHEET_NAME = 'HuongDan';
/** Dòng có Ghi chú bắt đầu bằng cụm này sẽ bị bỏ qua khi nhập (dòng ví dụ trong mẫu) */
export const EXAMPLE_NOTE_PREFIX = 'Dòng ví dụ';

export type StudentColumnKey =
  | 'stt'
  | 'code'
  | 'fullName'
  | 'dob'
  | 'gender'
  | 'ethnicity'
  | 'address'
  | 'status'
  | 'joinedAt'
  | 'leftAt'
  | 'exempt'
  | 'g1Name'
  | 'g1Relation'
  | 'g1Phone'
  | 'g1Zalo'
  | 'g2Name'
  | 'g2Relation'
  | 'g2Phone'
  | 'g2Zalo'
  | 'note';

/** Header chuẩn của mẫu nhập (15 cột) */
export const TEMPLATE_HEADERS: Array<[StudentColumnKey, string]> = [
  ['stt', 'STT'],
  ['code', 'Mã HS'],
  ['fullName', 'Họ và tên'],
  ['dob', 'Ngày sinh (dd/mm/yyyy)'],
  ['gender', 'Giới tính (Nam/Nữ)'],
  ['ethnicity', 'Dân tộc'],
  ['address', 'Địa chỉ'],
  ['g1Name', 'Họ tên phụ huynh'],
  ['g1Relation', 'Quan hệ (Bố/Mẹ/Ông/Bà/Người giám hộ)'],
  ['g1Phone', 'SĐT phụ huynh'],
  ['g1Zalo', 'SĐT Zalo'],
  ['g2Name', 'Phụ huynh 2'],
  ['g2Relation', 'Quan hệ 2'],
  ['g2Phone', 'SĐT phụ huynh 2'],
  ['note', 'Ghi chú'],
];

/** Header của tệp xuất (đầy đủ hơn mẫu nhập; nhập lại được) */
export const EXPORT_HEADERS: Array<[StudentColumnKey, string]> = [
  ['stt', 'STT'],
  ['code', 'Mã HS'],
  ['fullName', 'Họ và tên'],
  ['dob', 'Ngày sinh (dd/mm/yyyy)'],
  ['gender', 'Giới tính (Nam/Nữ)'],
  ['ethnicity', 'Dân tộc'],
  ['address', 'Địa chỉ'],
  ['status', 'Trạng thái'],
  ['joinedAt', 'Ngày vào lớp'],
  ['leftAt', 'Ngày rời lớp'],
  ['exempt', 'Miễn môn (mã, cách nhau dấu phẩy)'],
  ['g1Name', 'Họ tên phụ huynh'],
  ['g1Relation', 'Quan hệ (Bố/Mẹ/Ông/Bà/Người giám hộ)'],
  ['g1Phone', 'SĐT phụ huynh'],
  ['g1Zalo', 'SĐT Zalo'],
  ['g2Name', 'Phụ huynh 2'],
  ['g2Relation', 'Quan hệ 2'],
  ['g2Phone', 'SĐT phụ huynh 2'],
  ['g2Zalo', 'SĐT Zalo 2'],
  ['note', 'Ghi chú'],
];

/** Nhận diện header linh hoạt (không dấu, chữ thường, chứa cụm; cụm dài nhất thắng) */
export const STUDENT_COLUMN_SPECS: ReadonlyArray<ColumnSpec<StudentColumnKey>> = [
  { key: 'stt', match: ['stt', 'so thu tu'] },
  { key: 'code', match: ['ma hs', 'ma hoc sinh', 'ma so hs', 'ma so'] },
  { key: 'fullName', match: ['ho va ten', 'ho ten', 'ho va ten hoc sinh', 'ten hoc sinh'] },
  { key: 'dob', match: ['ngay sinh', 'ngay thang nam sinh', 'sinh ngay'] },
  { key: 'gender', match: ['gioi tinh', 'gioi'] },
  { key: 'ethnicity', match: ['dan toc'] },
  { key: 'address', match: ['dia chi', 'noi o', 'cho o'] },
  { key: 'status', match: ['trang thai'] },
  { key: 'joinedAt', match: ['ngay vao lop', 'ngay vao', 'ngay nhap hoc'] },
  { key: 'leftAt', match: ['ngay roi lop', 'ngay roi', 'ngay chuyen'] },
  { key: 'exempt', match: ['mien mon', 'mien hoc', 'mon mien'] },
  { key: 'g1Name', match: ['ho ten phu huynh', 'ten phu huynh', 'phu huynh', 'ho ten cha me', 'cha me', 'ten bo me', 'bo me'] },
  { key: 'g1Relation', match: ['quan he', 'moi quan he'] },
  { key: 'g1Phone', match: ['sdt phu huynh', 'so dien thoai phu huynh', 'dien thoai phu huynh', 'sdt', 'so dien thoai', 'dien thoai', 'so dt'] },
  { key: 'g1Zalo', match: ['sdt zalo', 'so zalo', 'zalo'] },
  { key: 'g2Name', match: ['phu huynh 2', 'ho ten phu huynh 2', 'ten phu huynh 2'] },
  { key: 'g2Relation', match: ['quan he 2', 'moi quan he 2'] },
  { key: 'g2Phone', match: ['sdt phu huynh 2', 'so dien thoai phu huynh 2', 'dien thoai phu huynh 2', 'sdt 2', 'dien thoai 2'] },
  { key: 'g2Zalo', match: ['sdt zalo 2', 'so zalo 2', 'zalo 2'] },
  { key: 'note', match: ['ghi chu'] },
];

const GUIDE_LINES = [
  'HƯỚNG DẪN NHẬP DANH SÁCH HỌC SINH',
  '',
  `1. Nhập mỗi học sinh một dòng trong sheet "${STUDENT_SHEET_NAME}". Có thể bỏ bớt cột không dùng nhưng không đổi tên cột; cột "Họ và tên" là bắt buộc.`,
  '2. Mã HS: để trống → hệ thống tự sinh (HS001, HS002…). Nếu mã trùng với học sinh đã có trong lớp → cập nhật thông tin học sinh đó.',
  '   Không có mã: hệ thống khớp theo Họ và tên + Ngày sinh; khớp được → cập nhật, không → tạo mới.',
  '3. Ngày sinh: dd/mm/yyyy (vd 15/03/2013), yyyy-mm-dd, hoặc định dạng ngày của Excel.',
  '4. Giới tính: Nam / Nữ. Quan hệ: Bố, Mẹ, Ông, Bà, Người giám hộ, Khác.',
  '5. SĐT: 10 số bắt đầu bằng 0 (hoặc +84). Nên định dạng cột SĐT kiểu Text để không mất số 0 đầu (hệ thống tự thêm lại nếu còn 9 số).',
  '6. Phụ huynh đầu tiên (cột "Họ tên phụ huynh") là phụ huynh chính – người nhận thông báo mặc định.',
  `7. Dòng có Ghi chú bắt đầu bằng "${EXAMPLE_NOTE_PREFIX}" (2 dòng mẫu) sẽ bị bỏ qua khi nhập – hãy xoá hoặc ghi đè.`,
  '8. Dòng lỗi (thiếu họ tên, ngày sinh/SĐT sai) được báo lại theo số dòng; các dòng khác vẫn được nhập bình thường.',
];

const EXAMPLE_NOTE = `${EXAMPLE_NOTE_PREFIX} – xoá hoặc ghi đè trước khi nhập`;

/** Mẫu nhập danh sách học sinh */
export function buildStudentTemplate(): ExcelJS.Workbook {
  const wb = createWorkbook();
  const ws = wb.addWorksheet(STUDENT_SHEET_NAME);
  const headers = TEMPLATE_HEADERS.map(([, h]) => h);
  setHeader(ws, headers, { height: 36 });
  const col = (key: StudentColumnKey) => TEMPLATE_HEADERS.findIndex(([k]) => k === key) + 1;

  ws.getCell(1, col('code')).note = 'Để trống để hệ thống tự sinh mã (HS001…). Mã trùng → cập nhật học sinh đã có.';
  ws.getCell(1, col('dob')).note = 'Nhập dd/mm/yyyy, ví dụ 15/03/2013.';
  ws.getCell(1, col('gender')).note = 'Nam hoặc Nữ.';
  ws.getCell(1, col('g1Relation')).note = 'Bố, Mẹ, Ông, Bà, Người giám hộ hoặc Khác.';
  ws.getCell(1, col('g1Phone')).note = '10 số, bắt đầu bằng 0 (hoặc +84). Nên để cột dạng Text.';
  ws.getCell(1, col('g1Name')).note = 'Phụ huynh chính – người nhận thông báo mặc định.';

  const examples: Array<Partial<Record<StudentColumnKey, ExcelJS.CellValue>>> = [
    {
      stt: 1,
      code: '',
      fullName: 'Nguyễn Văn An',
      dob: '15/03/2013',
      gender: 'Nam',
      ethnicity: 'Kinh',
      address: 'Số 1 Lê Lợi, Phường 1',
      g1Name: 'Nguyễn Văn Bình',
      g1Relation: 'Bố',
      g1Phone: '0912345678',
      g1Zalo: '0912345678',
      g2Name: 'Trần Thị Hoa',
      g2Relation: 'Mẹ',
      g2Phone: '0987654321',
      note: EXAMPLE_NOTE,
    },
    {
      stt: 2,
      code: '',
      fullName: 'Trần Thị Bích',
      dob: '20/11/2013',
      gender: 'Nữ',
      ethnicity: 'Kinh',
      address: '',
      g1Name: 'Trần Văn Cường',
      g1Relation: 'Bố',
      g1Phone: '0901234567',
      note: EXAMPLE_NOTE,
    },
  ];
  for (const ex of examples) {
    const row = ws.addRow(TEMPLATE_HEADERS.map(([k]) => ex[k] ?? ''));
    row.font = { italic: true, color: { argb: 'FF7F7F7F' } };
  }
  applyBorders(ws, 1, 3, 1, headers.length);

  const LAST = 300;
  setListValidation(ws, col('gender'), 2, LAST, Object.values(GENDER_LABEL).filter((v) => v !== 'Khác'), 'Chọn Nam hoặc Nữ');
  const relations = Object.values(GUARDIAN_RELATION_LABEL);
  setListValidation(ws, col('g1Relation'), 2, LAST, relations);
  setListValidation(ws, col('g2Relation'), 2, LAST, relations);
  for (const key of ['g1Phone', 'g1Zalo', 'g2Phone', 'code'] as const) ws.getColumn(col(key)).numFmt = '@';

  autoWidth(ws, { min: 8, max: 40 });
  ws.getColumn(col('stt')).width = 6;
  ws.getColumn(col('fullName')).width = 26;
  ws.getColumn(col('address')).width = 30;
  ws.getColumn(col('g1Relation')).width = 18;
  ws.getColumn(col('note')).width = 36;

  const guide = wb.addWorksheet(GUIDE_SHEET_NAME);
  GUIDE_LINES.forEach((line, i) => {
    const cell = guide.getCell(i + 1, 1);
    cell.value = line;
    if (i === 0) cell.font = { bold: true, size: 13 };
    cell.alignment = { wrapText: true, vertical: 'top' };
  });
  guide.getColumn(1).width = 120;
  return wb;
}

// ---------- Xuất ----------

export interface StudentExportRow {
  student: StudentRow;
  guardians: GuardianRow[];
}

export function exportFilename(cls: Pick<ClassInfo, 'name' | 'schoolYear'>): string {
  const safe = (s: string) => s.trim().replace(/[\s/\\:*?"<>|]+/g, '_');
  return `DanhSach_${safe(cls.name)}_${safe(cls.schoolYear)}.xlsx`;
}

/** Danh sách đầy đủ + phụ huynh của lớp */
export function buildStudentsExport(cls: ClassInfo, rows: StudentExportRow[]): ExcelJS.Workbook {
  const wb = createWorkbook();
  const ws = wb.addWorksheet(STUDENT_SHEET_NAME);
  const headers = EXPORT_HEADERS.map(([, h]) => h);
  setHeader(ws, headers, { height: 36 });
  const col = (key: StudentColumnKey) => EXPORT_HEADERS.findIndex(([k]) => k === key) + 1;

  rows.forEach(({ student: s, guardians: gs }, i) => {
    const [g1, g2] = gs;
    const values: Record<StudentColumnKey, ExcelJS.CellValue> = {
      stt: i + 1,
      code: s.code,
      fullName: s.fullName,
      dob: ymdToDate(s.dob),
      gender: GENDER_LABEL[s.gender],
      ethnicity: s.ethnicity,
      address: s.address,
      status: STUDENT_STATUS_LABEL[s.status],
      joinedAt: ymdToDate(s.joinedAt),
      leftAt: ymdToDate(s.leftAt),
      exempt: parseExempt(s.exemptSubjectCodes).join(', '),
      g1Name: g1?.name ?? '',
      g1Relation: g1 ? GUARDIAN_RELATION_LABEL[g1.relation] : '',
      g1Phone: g1?.phone ?? '',
      g1Zalo: g1?.zaloPhone ?? '',
      g2Name: g2?.name ?? '',
      g2Relation: g2 ? GUARDIAN_RELATION_LABEL[g2.relation] : '',
      g2Phone: g2?.phone ?? '',
      g2Zalo: g2?.zaloPhone ?? '',
      note: s.note,
    };
    ws.addRow(EXPORT_HEADERS.map(([k]) => values[k]));
  });
  for (const key of ['dob', 'joinedAt', 'leftAt'] as const) ws.getColumn(col(key)).numFmt = 'dd/mm/yyyy';
  for (const key of ['g1Phone', 'g1Zalo', 'g2Phone', 'g2Zalo', 'code'] as const) ws.getColumn(col(key)).numFmt = '@';
  applyBorders(ws, 1, rows.length + 1, 1, headers.length);
  autoWidth(ws, { min: 8, max: 40 });
  ws.getColumn(col('stt')).width = 6;
  ws.getColumn(col('dob')).width = 14;
  ws.getColumn(col('joinedAt')).width = 14;
  ws.getColumn(col('leftAt')).width = 14;

  const info = wb.addWorksheet('ThongTin');
  info.addRow(['Lớp', cls.name]);
  info.addRow(['Khối', cls.grade]);
  info.addRow(['Năm học', cls.schoolYear]);
  info.addRow(['Trường', cls.schoolName]);
  info.addRow(['GVCN', cls.teacherName]);
  info.addRow(['Sĩ số', rows.length]);
  info.addRow(['Xuất lúc', new Date().toISOString()]);
  info.getColumn(1).width = 14;
  info.getColumn(2).width = 40;
  return wb;
}

function parseExempt(text: string): string[] {
  try {
    const arr: unknown = JSON.parse(text);
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Dữ liệu xuất của một lớp (đã sắp xếp) */
export function collectExportRows(db: DbOrTx, classId: number): StudentExportRow[] {
  const byStudent = guardiansByStudent(db, classId);
  return listStudentRows(db, classId).map((student) => ({ student, guardians: byStudent.get(student.id) ?? [] }));
}

// ---------- Nhập ----------

export function parseGender(raw: string): Gender | undefined {
  const t = removeDiacritics(raw).trim();
  if (!t) return undefined;
  if (['nam', 'male', 'm', 'trai', 'boy', 'nam gioi'].includes(t)) return 'nam';
  if (['nu', 'female', 'f', 'gai', 'girl', 'nu gioi'].includes(t)) return 'nu';
  return 'khac';
}

/** Quan hệ: so sánh chữ thường CÓ dấu vì "ba" (bố, miền Nam) ≠ "bà" */
export function parseRelation(raw: string): GuardianRelation {
  const t = raw.trim().toLowerCase().replace(/_/g, ' ');
  if (!t) return 'khac';
  if (['bố', 'cha', 'ba', 'bo', 'father', 'tía', 'thầy'].includes(t)) return 'bo';
  if (['mẹ', 'má', 'me', 'ma', 'mother', 'mợ', 'u', 'bầm'].includes(t)) return 'me';
  if (['ông', 'ong', 'ông nội', 'ông ngoại'].includes(t)) return 'ong';
  if (['bà', 'bà nội', 'bà ngoại'].includes(t)) return 'ba';
  const nd = removeDiacritics(t);
  if (nd.includes('giam ho')) return 'nguoi_giam_ho';
  if (nd.startsWith('ong')) return 'ong';
  if (t.startsWith('bà')) return 'ba';
  if (nd.startsWith('bo') || nd.startsWith('cha')) return 'bo';
  if (nd.startsWith('me') || nd.startsWith('ma')) return 'me';
  return 'khac';
}

export function parseStatus(raw: string): StudentStatus | undefined {
  const t = removeDiacritics(raw).trim();
  if (!t) return undefined;
  if (t === 'active' || t.includes('dang hoc')) return 'active';
  if (t === 'transferred_out' || t.includes('chuyen')) return 'transferred_out';
  if (t === 'dropped' || t.includes('thoi hoc') || t.includes('bo hoc') || t.includes('nghi hoc')) return 'dropped';
  return undefined;
}

export function parseExemptCodes(raw: string): string[] {
  return raw
    .split(/[,;\s]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

class RowError extends Error {}

interface ParsedGuardian {
  name: string;
  relation: GuardianRelation;
  phone: string;
  zaloPhone: string;
}

function parseGuardian(r: ParsedRow<StudentColumnKey>, idx: 1 | 2): ParsedGuardian | null {
  const keys =
    idx === 1
      ? ({ name: 'g1Name', relation: 'g1Relation', phone: 'g1Phone', zalo: 'g1Zalo' } as const)
      : ({ name: 'g2Name', relation: 'g2Relation', phone: 'g2Phone', zalo: 'g2Zalo' } as const);
  const name = r.text(keys.name);
  const relationRaw = r.text(keys.relation);
  const phoneRaw = cellPhoneText(r.cells[keys.phone]);
  const zaloRaw = cellPhoneText(r.cells[keys.zalo]);
  if (!name && !phoneRaw && !zaloRaw) return null;
  const phone = phoneRaw ? normalizePhoneVN(phoneRaw) : '';
  if (phoneRaw && !phone) throw new RowError(`SĐT phụ huynh ${idx} không hợp lệ: "${phoneRaw}"`);
  const zaloPhone = zaloRaw ? normalizePhoneVN(zaloRaw) : '';
  if (zaloRaw && !zaloPhone) throw new RowError(`SĐT Zalo phụ huynh ${idx} không hợp lệ: "${zaloRaw}"`);
  const relation = parseRelation(relationRaw);
  // chỉ có SĐT, không có tên → đặt tên theo quan hệ ("Mẹ", "Bố"…) hoặc "Phụ huynh"
  return { name: name || (relation === 'khac' ? 'Phụ huynh' : GUARDIAN_RELATION_LABEL[relation]), relation, phone, zaloPhone };
}

function nameKey(fullName: string): string {
  return removeDiacritics(fullName).replace(/\s+/g, ' ').trim();
}

/**
 * Nhập học sinh từ workbook vào lớp. Upsert theo Mã HS; không có mã → khớp họ tên + ngày sinh; còn lại tạo mới.
 * Lỗi từng dòng được gom vào `errors`, không ném lỗi toàn cục. Chạy trong một transaction (đồng bộ).
 */
export function importStudentsFromWorkbook(db: DbOrTx, classId: number, wb: ExcelJS.Workbook): ImportResult {
  const parsed = readFirstMatchingSheet(wb, STUDENT_COLUMN_SPECS, { requiredKeys: ['fullName'], preferName: STUDENT_SHEET_NAME });
  const result: ImportResult = { created: 0, updated: 0, skipped: 0, errors: [] };
  if (!parsed) {
    result.errors.push({ row: 0, message: 'Không tìm thấy dòng tiêu đề có cột "Họ và tên" trong tệp' });
    return result;
  }

  const existing = db.select().from(students).where(eq(students.classId, classId)).all();
  const byCode = new Map<string, StudentRow>();
  const byNameDob = new Map<string, StudentRow[]>();
  const index = (s: StudentRow) => {
    if (s.code) byCode.set(s.code, s);
    const k = `${nameKey(s.fullName)}|${s.dob ?? ''}`;
    const list = byNameDob.get(k);
    if (list) list.push(s);
    else byNameDob.set(k, [s]);
  };
  existing.forEach(index);

  for (const r of parsed.rows) {
    try {
      const note = r.text('note');
      if (removeDiacritics(note).startsWith(removeDiacritics(EXAMPLE_NOTE_PREFIX))) {
        result.skipped += 1;
        continue;
      }
      const fullName = r.text('fullName').replace(/\s+/g, ' ');
      if (!fullName) throw new RowError('Thiếu họ và tên');
      if (fullName.length > 100) throw new RowError('Họ và tên quá dài (tối đa 100 kí tự)');

      const dobParse = parseDateCell(r.cells.dob);
      if (dobParse.kind === 'invalid') throw new RowError(`Ngày sinh không hợp lệ: "${dobParse.raw}" (cần dd/mm/yyyy)`);
      const dob = dobParse.kind === 'ok' ? dobParse.value : null;

      const joined = parseDateCell(r.cells.joinedAt);
      if (joined.kind === 'invalid') throw new RowError(`Ngày vào lớp không hợp lệ: "${joined.raw}"`);
      const left = parseDateCell(r.cells.leftAt);
      if (left.kind === 'invalid') throw new RowError(`Ngày rời lớp không hợp lệ: "${left.raw}"`);

      const code = r.text('code').slice(0, 30);
      const gender = parseGender(r.text('gender'));
      const statusRaw = r.text('status');
      const status = parseStatus(statusRaw);
      if (statusRaw && !status) throw new RowError(`Trạng thái không hợp lệ: "${statusRaw}"`);
      const ethnicity = r.text('ethnicity');
      const address = r.text('address');
      const exemptRaw = r.text('exempt');
      const exempt = parsed.columns.exempt !== undefined ? parseExemptCodes(exemptRaw) : undefined;
      const guardiansIn = [parseGuardian(r, 1), parseGuardian(r, 2)].filter((g): g is ParsedGuardian => g !== null);

      // Khớp học sinh đã có
      let target: StudentRow | undefined;
      if (code) {
        target = byCode.get(code);
      } else {
        const matches = byNameDob.get(`${nameKey(fullName)}|${dob ?? ''}`) ?? [];
        if (matches.length > 1) throw new RowError(`Có ${matches.length} học sinh trùng họ tên và ngày sinh – hãy ghi Mã HS để phân biệt`);
        target = matches[0];
      }

      const now = nowIso();
      if (target) {
        // Cập nhật: chỉ ghi đè bằng giá trị không rỗng
        db.update(students)
          .set({
            fullName,
            dob: dob ?? target.dob,
            gender: gender ?? target.gender,
            ethnicity: ethnicity || target.ethnicity,
            address: address || target.address,
            status: status ?? target.status,
            joinedAt: joined.kind === 'ok' ? joined.value : target.joinedAt,
            leftAt: left.kind === 'ok' ? left.value : target.leftAt,
            exemptSubjectCodes: exempt !== undefined && exemptRaw ? JSON.stringify(exempt) : target.exemptSubjectCodes,
            note: note || target.note,
            updatedAt: now,
          })
          .where(eq(students.id, target.id))
          .run();
        upsertGuardians(db, target.id, guardiansIn);
        result.updated += 1;
      } else {
        const finalCode = code || nextStudentCode(db, classId);
        if (byCode.has(finalCode)) throw new RowError(`Mã học sinh "${finalCode}" bị trùng trong tệp`);
        const inserted = db
          .insert(students)
          .values({
            classId,
            code: finalCode,
            fullName,
            dob,
            gender: gender ?? 'nam',
            ethnicity,
            address,
            status: status ?? 'active',
            joinedAt: joined.kind === 'ok' ? joined.value : null,
            leftAt: left.kind === 'ok' ? left.value : null,
            exemptSubjectCodes: JSON.stringify(exempt ?? []),
            note,
            sortOrder: nextSortOrder(db, classId),
            createdAt: now,
            updatedAt: now,
          })
          .returning()
          .get();
        index(inserted);
        for (const g of guardiansIn) {
          db.insert(guardians).values({ studentId: inserted.id, name: g.name, relation: g.relation, phone: g.phone, zaloPhone: g.zaloPhone }).run();
        }
        ensurePrimaryGuardian(db, inserted.id);
        result.created += 1;
      }
    } catch (err) {
      const message = err instanceof RowError ? err.message : err instanceof Error ? `Lỗi xử lý dòng: ${err.message}` : 'Lỗi không xác định';
      result.errors.push({ row: r.row, message });
    }
  }
  return result;
}

/** Cập nhật phụ huynh theo SĐT (ưu tiên) hoặc tên; thêm mới nếu chưa có; không xoá phụ huynh cũ */
function upsertGuardians(db: DbOrTx, studentId: number, inputs: ParsedGuardian[]): void {
  if (inputs.length === 0) return;
  const current = db.select().from(guardians).where(eq(guardians.studentId, studentId)).all();
  for (const g of inputs) {
    const found =
      (g.phone && current.find((c) => c.phone === g.phone)) ||
      current.find((c) => nameKey(c.name) === nameKey(g.name)) ||
      undefined;
    if (found) {
      db.update(guardians)
        .set({
          name: g.name || found.name,
          relation: g.relation === 'khac' ? found.relation : g.relation,
          phone: g.phone || found.phone,
          zaloPhone: g.zaloPhone || found.zaloPhone,
        })
        .where(eq(guardians.id, found.id))
        .run();
    } else {
      const row = db
        .insert(guardians)
        .values({ studentId, name: g.name, relation: g.relation, phone: g.phone, zaloPhone: g.zaloPhone })
        .returning()
        .get();
      current.push(row);
    }
  }
  ensurePrimaryGuardian(db, studentId);
}
