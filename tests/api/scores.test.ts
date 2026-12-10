import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import type { Hono } from 'hono';
import type { ImportResult, Retest, ScoreEntry, ScoreSheet, Student, StudentScoreOverview, Subject } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, multipartXlsx, type ApiErrorBody } from './helpers';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** 10/11/2026 10:00 giờ VN → học kì I của năm học 2026-2027 */
const IN_HK1 = () => new Date('2026-11-10T03:00:00Z');

type ScoreImportResult = Omit<ImportResult, 'errors'> & { errors: Array<{ row: number; sheet: string; message: string }> };
type SaveResponse = { saved: number; deleted: number; sheet?: ScoreSheet };

async function loadXlsx(res: Response): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
}

function rowValues(ws: ExcelJS.Worksheet, row: number): ExcelJS.CellValue[] {
  const out: ExcelJS.CellValue[] = [];
  ws.getRow(row).eachCell({ includeEmpty: true }, (cell) => out.push(cell.value));
  return out;
}

async function toBuffer(wb: ExcelJS.Workbook): Promise<Buffer> {
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function importInit(buffer: Buffer, semester?: string): RequestInit {
  const init = multipartXlsx(buffer, 'diem.xlsx');
  if (semester !== undefined) (init.body as FormData).append('semester', semester);
  return init;
}

async function getSubjects(app: Hono, classId: number): Promise<Subject[]> {
  return json<Subject[]>(await app.request(`/api/classes/${classId}/subjects`));
}

function cell(studentId: number, subjectId: number, kind: ScoreEntry['kind'], seq: number, value: number | null, semester: 1 | 2 = 1): ScoreEntry {
  return { studentId, subjectId, semester, kind, seq, value };
}

/** Đủ điểm một môn/học kì: tx1..N, gk, ck cùng một giá trị (số cho môn điểm, Đ/CĐ cho môn nhận xét) */
function fullEntries(studentId: number, subject: Subject, semester: 1 | 2, v: number | 'D' | 'CD'): ScoreEntry[] {
  const base = (kind: ScoreEntry['kind'], seq: number): ScoreEntry =>
    typeof v === 'number'
      ? { studentId, subjectId: subject.id, semester, kind, seq, value: v }
      : { studentId, subjectId: subject.id, semester, kind, seq, level: v };
  const out: ScoreEntry[] = [];
  for (let i = 1; i <= subject.txCount; i++) out.push(base('tx', i));
  out.push(base('gk', 1), base('ck', 1));
  return out;
}

describe('API /scores', () => {
  it('PUT upsert hàng loạt → GET bảng điểm: tx/gk/ck, ĐTBmhk 7,6, cờ thiếu, xoá ô bằng null, thống kê', async () => {
    const { app, ctx, request } = makeTestApp();
    ctx.now = IN_HK1;
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const cuong = await createTestStudent(app, cls.id, { fullName: 'Lê Văn Cường', status: 'transferred_out' });
    const subjects = await getSubjects(app, cls.id);
    const toan = subjects.find((s) => s.code === 'TOAN')!;
    expect(toan.txCount).toBe(4);

    const put = await request(
      `/api/classes/${cls.id}/scores`,
      jsonInit('PUT', {
        entries: [
          cell(an.id, toan.id, 'tx', 1, 7),
          cell(an.id, toan.id, 'tx', 2, 8),
          cell(an.id, toan.id, 'tx', 3, 6.5),
          cell(an.id, toan.id, 'tx', 4, 9),
          cell(an.id, toan.id, 'gk', 1, 7),
          cell(an.id, toan.id, 'ck', 1, 8),
          cell(binh.id, toan.id, 'tx', 1, 4),
          cell(cuong.id, toan.id, 'tx', 1, 5),
        ],
      }),
    );
    expect(put.status).toBe(200);
    const saved = await json<SaveResponse>(put);
    expect(saved).toMatchObject({ saved: 8, deleted: 0 });
    expect(saved.sheet?.subject.id).toBe(toan.id);
    expect(saved.sheet?.semester).toBe(1);

    // GET mặc định học kì hiện tại (HK1 theo ctx.now), chỉ học sinh đang học
    const res = await request(`/api/classes/${cls.id}/scores?subjectId=${toan.id}`);
    expect(res.status).toBe(200);
    const sheet = await json<ScoreSheet>(res);
    expect(sheet.semester).toBe(1);
    expect(sheet.subject.code).toBe('TOAN');
    expect(sheet.rows.map((r) => r.studentName)).toEqual(['Nguyễn Văn An', 'Trần Thị Bình']);
    const rowAn = sheet.rows[0]!;
    expect(rowAn).toMatchObject({
      studentId: an.id,
      studentCode: 'HS001',
      exempt: false,
      tx: [7, 8, 6.5, 9],
      gk: 7,
      ck: 8,
      average: 7.6, // (30,5 + 2·7 + 3·8) / 9 = 7,611… → 7,6
      level: null,
      complete: true,
      missing: [],
    });
    expect(sheet.rows[1]).toMatchObject({ tx: [4, null, null, null], gk: null, ck: null, average: null, complete: false, missing: ['tx2', 'tx3', 'tx4', 'gk', 'ck'] });
    expect(sheet.stats).toEqual({ count: 1, averageOfAverages: 7.6, below5: 0, ge8: 0 });

    const all = await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${toan.id}&semester=1&includeInactive=1`));
    expect(all.rows.map((r) => r.studentId)).toEqual([an.id, binh.id, cuong.id]);
    expect(all.rows[2]?.tx).toEqual([5, null, null, null]);

    const hk2 = await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${toan.id}&semester=2`));
    expect(hk2.semester).toBe(2);
    expect(hk2.rows.every((r) => r.tx.every((v) => v === null) && r.average === null)).toBe(true);
    expect(hk2.stats).toEqual({ count: 0, averageOfAverages: null, below5: 0, ge8: 0 });

    // xoá ô bằng null (value & level cùng null), ô chưa có → deleted không tăng
    const del = await json<SaveResponse>(
      await request(
        `/api/classes/${cls.id}/scores`,
        jsonInit('PUT', { entries: [cell(an.id, toan.id, 'tx', 2, null), { studentId: binh.id, subjectId: toan.id, semester: 1, kind: 'ck', seq: 1, value: null, level: null }] }),
      ),
    );
    expect(del).toMatchObject({ saved: 0, deleted: 1 });
    expect(del.sheet?.rows[0]).toMatchObject({ tx: [7, null, 6.5, 9], average: null, complete: false, missing: ['tx2'] });

    // cập nhật lại ô (onConflictDoUpdate) + thêm học sinh thứ hai đủ điểm → thống kê
    const again = await json<SaveResponse>(
      await request(
        `/api/classes/${cls.id}/scores`,
        jsonInit('PUT', { entries: [cell(an.id, toan.id, 'tx', 2, 8.5), ...fullEntries(binh.id, toan, 1, 4.5), cell(binh.id, toan.id, 'ck', 1, 4)] }),
      ),
    );
    expect(again.saved).toBe(8);
    const sheet2 = again.sheet!;
    expect(sheet2.rows[0]?.average).toBe(7.7); // (31 + 14 + 24) / 9 = 7,666… → 7,7
    expect(sheet2.rows[1]?.average).toBe(4.3); // (18 + 9 + 12) / 9 = 4,333… → 4,3
    expect(sheet2.stats).toEqual({ count: 2, averageOfAverages: 6.0, below5: 1, ge8: 0 });
    expect(ctx.db.select().from((await import('../../src/server/db/schema')).scoreRecords).all().length).toBe(13);

    // lỗi tham số
    expect((await request(`/api/classes/${cls.id}/scores`)).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/scores?subjectId=${toan.id}&semester=3`)).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/scores?subjectId=9999`)).status).toBe(404);
    expect((await request(`/api/classes/9999/scores?subjectId=${toan.id}`)).status).toBe(404);
    const other = await createTestClass(app, { name: '7B' });
    const otherToan = (await getSubjects(app, other.id)).find((s) => s.code === 'TOAN')!;
    expect((await request(`/api/classes/${cls.id}/scores?subjectId=${otherToan.id}`)).status).toBe(404);
  });

  it('PUT kiểm tra dữ liệu: môn nhận xét không nhận điểm, seq ngoài txCount, học sinh/môn lớp khác → 400 kèm details', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An', exemptSubjectCodes: ['gdtc'] });
    const subjects = await getSubjects(app, cls.id);
    const toan = subjects.find((s) => s.code === 'TOAN')!;
    const gdtc = subjects.find((s) => s.code === 'GDTC')!;
    const other = await createTestClass(app, { name: '7B' });
    const otherStudent = await createTestStudent(app, other.id, { fullName: 'Người Lớp Khác' });
    const otherToan = (await getSubjects(app, other.id)).find((s) => s.code === 'TOAN')!;

    const expectBad = async (entries: unknown[], index: number, fragment: string) => {
      const res = await request(`/api/classes/${cls.id}/scores`, jsonInit('PUT', { entries }));
      expect(res.status).toBe(400);
      const err = await json<ApiErrorBody>(res);
      expect(err.error.code).toBe('bad_request');
      const errors = (err.error.details as { errors: Array<{ index: number; message: string }> }).errors;
      expect(errors[0]?.index).toBe(index);
      expect(errors[0]?.message).toContain(fragment);
    };
    await expectBad([cell(an.id, gdtc.id, 'tx', 1, 7)], 0, 'nhận xét');
    await expectBad([cell(an.id, toan.id, 'tx', 1, 7), { studentId: an.id, subjectId: toan.id, semester: 1, kind: 'tx', seq: 2, level: 'D' }], 1, 'điểm số');
    await expectBad([cell(an.id, toan.id, 'tx', 5, 7)], 0, '4 ĐĐGtx');
    await expectBad([cell(an.id, toan.id, 'gk', 2, 7)], 0, 'seq phải là 1');
    await expectBad([cell(otherStudent.id, toan.id, 'tx', 1, 7)], 0, 'Học sinh');
    await expectBad([cell(an.id, otherToan.id, 'tx', 1, 7)], 0, 'Môn học');
    // không ghi gì khi có lỗi (giao dịch): ô hợp lệ ở index 0 cũng không được lưu
    const sheet = await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${toan.id}&semester=1`));
    expect(sheet.rows[0]?.tx).toEqual([null, null, null, null]);
    expect(sheet.rows[0]?.exempt).toBe(false);

    // zod: điểm ngoài [0,10] hoặc > 1 chữ số thập phân
    for (const value of [10.5, -1, 7.55]) {
      const res = await request(`/api/classes/${cls.id}/scores`, jsonInit('PUT', { entries: [cell(an.id, toan.id, 'tx', 1, value)] }));
      expect(res.status).toBe(400);
      expect((await json<ApiErrorBody>(res)).error.code).toBe('validation');
    }
    expect((await request(`/api/classes/${cls.id}/scores`, jsonInit('PUT', { entries: [{ studentId: an.id }] }))).status).toBe(400);
    expect((await request(`/api/classes/9999/scores`, jsonInit('PUT', { entries: [] }))).status).toBe(404);

    // môn nhận xét: Đ/CĐ, cờ miễn môn; nhiều môn trong một lô → không trả sheet
    const mixed = await json<SaveResponse>(
      await request(
        `/api/classes/${cls.id}/scores`,
        jsonInit('PUT', { entries: [...fullEntries(an.id, gdtc, 1, 'D'), { studentId: an.id, subjectId: gdtc.id, semester: 1, kind: 'ck', seq: 1, level: 'CD' }, cell(an.id, toan.id, 'tx', 1, 8)] }),
      ),
    );
    expect(mixed).toEqual({ saved: 6, deleted: 0 });
    const gdtcSheet = await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${gdtc.id}&semester=1`));
    expect(gdtcSheet.rows[0]).toMatchObject({ exempt: true, tx: ['D', 'D'], gk: 'D', ck: 'CD', average: null, level: 'CD', complete: true, missing: [] });
    expect(gdtcSheet.stats).toEqual({ count: 1, averageOfAverages: null, below5: 0, ge8: 0 });
    const empty = await json<SaveResponse>(await request(`/api/classes/${cls.id}/scores`, jsonInit('PUT', { entries: [] })));
    expect(empty).toEqual({ saved: 0, deleted: 0 });
  });

  it('GET /students/:id/scores: tổng quan mọi môn, mức học tập HK1 Tốt khi đủ 12 môn điểm cao; 404', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const subjects = await getSubjects(app, cls.id);
    expect(subjects.length).toBe(12);

    const before = await json<StudentScoreOverview>(await request(`/api/students/${an.id}/scores`));
    expect(before.student.id).toBe(an.id);
    expect(before.subjects.length).toBe(12);
    expect(before.semesters['1'].length).toBe(12);
    expect(before.academic.hk1.level).toBeNull();
    expect(before.academic.hk1.complete).toBe(false);

    const entries: ScoreEntry[] = [];
    for (const s of subjects) entries.push(...fullEntries(an.id, s, 1, s.kind === 'score' ? 9 : 'D'));
    const put = await request(`/api/classes/${cls.id}/scores`, jsonInit('PUT', { entries }));
    expect(put.status).toBe(200);
    expect((await json<SaveResponse>(put)).saved).toBe(entries.length);

    const ov = await json<StudentScoreOverview>(await request(`/api/students/${an.id}/scores`));
    expect(ov.academic.hk1).toMatchObject({ period: 'hk1', level: 'T', rawLevel: 'T', adjusted: false, complete: true });
    expect(ov.academic.hk1.counts.ge8).toBe(8);
    expect(ov.academic.hk2.level).toBeNull();
    expect(ov.academic.year.level).toBeNull();
    const toanHk1 = ov.semesters['1'].find((r) => r.code === 'TOAN')!;
    expect(toanHk1).toMatchObject({ average: 9, complete: true, tx: [9, 9, 9, 9], gk: 9, ck: 9 });
    expect(ov.semesters['1'].find((r) => r.code === 'GDTC')).toMatchObject({ level: 'D', average: null, complete: true });
    expect(ov.year.find((r) => r.code === 'TOAN')).toMatchObject({ hk1: 9, hk2: null, year: null, complete: false });

    // đủ HK2 (thấp hơn) → ĐTBmcn và mức cả năm
    const hk2Entries: ScoreEntry[] = [];
    for (const s of subjects) hk2Entries.push(...fullEntries(an.id, s, 2, s.kind === 'score' ? 7 : 'D'));
    await request(`/api/classes/${cls.id}/scores`, jsonInit('PUT', { entries: hk2Entries }));
    const ov2 = await json<StudentScoreOverview>(await request(`/api/students/${an.id}/scores`));
    expect(ov2.year.find((r) => r.code === 'TOAN')).toMatchObject({ hk1: 9, hk2: 7, year: 7.7, complete: true }); // (9 + 14) / 3 = 7,666… → 7,7
    expect(ov2.academic.hk2.level).toBe('K');
    expect(ov2.academic.year.level).toBe('K');

    expect((await request('/api/students/9999/scores')).status).toBe(404);
    expect((await request('/api/students/abc/scores')).status).toBe(404);
  });

  it('GET export.xlsx: sheet TongHop + 1 sheet/môn, điểm đã nhập, mức học tập; semester=year xuất ĐTBmcn', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const subjects = await getSubjects(app, cls.id);
    const entries: ScoreEntry[] = [];
    for (const s of subjects) entries.push(...fullEntries(an.id, s, 1, s.kind === 'score' ? 8 : 'D'));
    const toan = subjects.find((s) => s.code === 'TOAN')!;
    entries.push(cell(an.id, toan.id, 'ck', 1, 9.5));
    await request(`/api/classes/${cls.id}/scores`, jsonInit('PUT', { entries }));

    const res = await request(`/api/classes/${cls.id}/scores/export.xlsx?semester=1`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain(XLSX_MIME);
    expect(res.headers.get('content-disposition')).toContain(`filename*=UTF-8''${encodeURIComponent('BangDiem_7A_HK1.xlsx')}`);
    const wb = await loadXlsx(res);
    expect(wb.worksheets[0]?.name).toBe('TongHop');
    expect(wb.worksheets.map((w) => w.name)).toEqual(['TongHop', ...subjects.map((s) => s.code)]);

    const sum = wb.getWorksheet('TongHop')!;
    expect(rowValues(sum, 2)).toEqual(['STT', 'Mã HS', 'Họ và tên', ...subjects.map((s) => s.shortName || s.code), 'Kết quả học tập']);
    expect(String(sum.getCell(1, 1).value)).toContain('Học kì I');
    const r3 = rowValues(sum, 3);
    expect(r3.slice(0, 3)).toEqual([1, 'HS001', 'Nguyễn Văn An']);
    expect(r3[3 + subjects.findIndex((s) => s.code === 'VAN')]).toBe(8);
    expect(r3[3 + subjects.findIndex((s) => s.code === 'TOAN')]).toBe(8.5); // (32 + 16 + 28,5) / 9 = 8,5
    expect(r3[3 + subjects.findIndex((s) => s.code === 'GDTC')]).toBe('Đ');
    expect(r3[r3.length - 1]).toBe('Tốt');
    const r4 = rowValues(sum, 4);
    expect(r4.slice(0, 3)).toEqual([2, 'HS002', 'Trần Thị Bình']);
    expect(r4[3]).toBeNull();

    const toanWs = wb.getWorksheet('TOAN')!;
    expect(String(toanWs.getCell(1, 1).value)).toBe('Môn: Toán – Học kì I – Lớp 7A');
    expect(rowValues(toanWs, 2)).toEqual(['Mã HS', 'Họ và tên', 'ĐĐGtx1', 'ĐĐGtx2', 'ĐĐGtx3', 'ĐĐGtx4', 'ĐĐGgk', 'ĐĐGck', 'ĐTBmhk']);
    expect(rowValues(toanWs, 3)).toEqual(['HS001', 'Nguyễn Văn An', 8, 8, 8, 8, 8, 9.5, 8.5]);
    expect(toanWs.getRow(2).getCell(3).font?.bold).toBe(true);
    const gdtcWs = wb.getWorksheet('GDTC')!;
    expect(rowValues(gdtcWs, 2)).toEqual(['Mã HS', 'Họ và tên', 'ĐĐGtx1', 'ĐĐGtx2', 'ĐĐGgk', 'ĐĐGck', 'Kết quả']);
    expect(rowValues(gdtcWs, 3)).toEqual(['HS001', 'Nguyễn Văn An', 'Đ', 'Đ', 'Đ', 'Đ', 'Đ']);

    // cả năm (chưa có HK2 → ĐTBmcn trống)
    const yearRes = await request(`/api/classes/${cls.id}/scores/export.xlsx?semester=year`);
    expect(yearRes.headers.get('content-disposition')).toContain(encodeURIComponent('BangDiem_7A_CaNam.xlsx'));
    const ywb = await loadXlsx(yearRes);
    const ysum = ywb.getWorksheet('TongHop')!;
    expect(String(ysum.getCell(1, 1).value)).toContain('Cả năm');
    expect(rowValues(ysum, 3)[3]).toBeNull();
    expect(rowValues(ywb.getWorksheet('TOAN')!, 2)).toEqual(['Mã HS', 'Họ và tên', 'ĐTBmhkI', 'ĐTBmhkII', 'ĐTBmcn', 'Kiểm tra lại']);
    expect(rowValues(ywb.getWorksheet('TOAN')!, 3).slice(0, 4)).toEqual(['HS001', 'Nguyễn Văn An', 8.5, null]);

    expect((await request(`/api/classes/${cls.id}/scores/export.xlsx?semester=x`)).status).toBe(400);
    expect((await request('/api/classes/9999/scores/export.xlsx')).status).toBe(404);
  });

  it('Import round-trip: tải mẫu, điền điểm bằng exceljs, nhập → created/skipped/errors; nhập lại không đổi; thiếu semester → 400', async () => {
    const { app, ctx, request } = makeTestApp();
    ctx.now = IN_HK1;
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const subjects = await getSubjects(app, cls.id);
    const toan = subjects.find((s) => s.code === 'TOAN')!;
    const gdtc = subjects.find((s) => s.code === 'GDTC')!;

    const tplRes = await request(`/api/classes/${cls.id}/scores/import-template.xlsx`);
    expect(tplRes.status).toBe(200);
    expect(tplRes.headers.get('content-type')).toContain(XLSX_MIME);
    expect(tplRes.headers.get('content-disposition')).toContain(encodeURIComponent('Mau_NhapDiem_7A_HK1.xlsx'));
    const wb = await loadXlsx(tplRes);
    expect(wb.worksheets.map((w) => w.name)).toEqual([...subjects.map((s) => s.code), 'HuongDan']);
    const toanWs = wb.getWorksheet('TOAN')!;
    expect(String(toanWs.getCell(1, 1).value)).toBe('Môn: Toán – Học kì I – Lớp 7A');
    expect(rowValues(toanWs, 2)).toEqual(['Mã HS', 'Họ và tên', 'ĐĐGtx1', 'ĐĐGtx2', 'ĐĐGtx3', 'ĐĐGtx4', 'ĐĐGgk', 'ĐĐGck']);
    expect(rowValues(toanWs, 3).slice(0, 2)).toEqual(['HS001', 'Nguyễn Văn An']);
    expect(rowValues(toanWs, 4).slice(0, 2)).toEqual(['HS002', 'Trần Thị Bình']);
    expect(toanWs.getCell(3, 3).dataValidation?.type).toBe('decimal');
    const gdtcWs = wb.getWorksheet('GDTC')!;
    expect(rowValues(gdtcWs, 2)).toEqual(['Mã HS', 'Họ và tên', 'ĐĐGtx1', 'ĐĐGtx2', 'ĐĐGgk', 'ĐĐGck']);
    expect(gdtcWs.getCell(3, 3).dataValidation).toMatchObject({ type: 'list', formulae: ['"Đ,CĐ"'] });

    // chỉ giữ TOAN + GDTC + HuongDan để đếm ô chính xác
    for (const ws of [...wb.worksheets]) if (!['TOAN', 'GDTC', 'HuongDan'].includes(ws.name)) wb.removeWorksheet(ws.id);
    // An: đủ điểm (có "8,5" dạng chuỗi); Bình: 3 ô sai, ck = 5, tx3/tx4 trống
    toanWs.getCell(3, 3).value = 7;
    toanWs.getCell(3, 4).value = '8,5';
    toanWs.getCell(3, 5).value = 6;
    toanWs.getCell(3, 6).value = 9;
    toanWs.getCell(3, 7).value = 7;
    toanWs.getCell(3, 8).value = 8;
    toanWs.getCell(4, 3).value = 'abc';
    toanWs.getCell(4, 4).value = 11;
    toanWs.getCell(4, 7).value = 7.55;
    toanWs.getCell(4, 8).value = 5;
    gdtcWs.getCell(3, 3).value = 'Đ';
    gdtcWs.getCell(3, 4).value = 'Đạt';
    gdtcWs.getCell(3, 5).value = 'CD';
    gdtcWs.getCell(3, 6).value = 'd';
    gdtcWs.getCell(4, 3).value = 'x';
    const file = await toBuffer(wb);

    const res = await request(`/api/classes/${cls.id}/scores/import`, importInit(file, '1'));
    expect(res.status).toBe(200);
    const result = await json<ScoreImportResult>(res);
    expect(result.created).toBe(11); // TOAN: 6 (An) + 1 (Bình ck); GDTC: 4 (An)
    expect(result.updated).toBe(0);
    expect(result.skipped).toBe(5); // TOAN Bình tx3, tx4; GDTC Bình tx2, gk, ck
    expect(result.errors.map((e) => [e.sheet, e.row])).toEqual([
      ['TOAN', 4],
      ['TOAN', 4],
      ['TOAN', 4],
      ['GDTC', 4],
    ]);
    expect(result.errors[0]?.message).toContain('ĐĐGtx1');
    expect(result.errors[0]?.message).toContain('abc');
    expect(result.errors[1]?.message).toContain('11');
    expect(result.errors[2]?.message).toContain('ĐĐGgk');
    expect(result.errors[3]?.message).toContain('Đ hoặc CĐ');

    const sheet = await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${toan.id}&semester=1`));
    expect(sheet.rows[0]).toMatchObject({ tx: [7, 8.5, 6, 9], gk: 7, ck: 8, average: 7.6 }); // (30,5 + 14 + 24) / 9 = 7,611…
    expect(sheet.rows[1]).toMatchObject({ tx: [null, null, null, null], gk: null, ck: 5 });
    const gdtcSheet = await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${gdtc.id}&semester=1`));
    expect(gdtcSheet.rows[0]).toMatchObject({ tx: ['D', 'D'], gk: 'CD', ck: 'D', level: 'CD' });
    expect(gdtcSheet.rows[1]).toMatchObject({ tx: [null, null], gk: null, ck: null });

    // nhập lại cùng tệp: không tạo/cập nhật, các ô không đổi tính skipped
    const again = await json<ScoreImportResult>(await request(`/api/classes/${cls.id}/scores/import`, importInit(file, '1')));
    expect(again).toMatchObject({ created: 0, updated: 0, skipped: 16 });
    expect(again.errors.length).toBe(4);

    // sửa một ô rồi nhập (semester qua query) → updated 1; không xoá điểm cũ ở ô trống
    toanWs.getCell(3, 3).value = 8;
    const changed = await json<ScoreImportResult>(await request(`/api/classes/${cls.id}/scores/import?semester=1`, importInit(await toBuffer(wb))));
    expect(changed).toMatchObject({ created: 0, updated: 1 });
    const after = await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${toan.id}&semester=1`));
    expect(after.rows[0]?.tx).toEqual([8, 8.5, 6, 9]);
    expect(after.rows[1]?.ck).toBe(5);

    // nhập vào HK2 → tạo mới (bản ghi khác học kì)
    const hk2 = await json<ScoreImportResult>(await request(`/api/classes/${cls.id}/scores/import`, importInit(await toBuffer(wb), '2')));
    expect(hk2.created).toBe(11);
    expect((await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${toan.id}&semester=2`))).rows[0]?.average).toBe(7.7);

    // thiếu/sai semester, thiếu tệp, lớp lạ
    const noSem = await request(`/api/classes/${cls.id}/scores/import`, importInit(file));
    expect(noSem.status).toBe(400);
    expect((await json<ApiErrorBody>(noSem)).error.message).toContain('semester');
    expect((await request(`/api/classes/${cls.id}/scores/import`, importInit(file, '3'))).status).toBe(400);
    const fd = new FormData();
    fd.append('semester', '1');
    expect((await request(`/api/classes/${cls.id}/scores/import`, { method: 'POST', body: fd })).status).toBe(400);
    expect((await request('/api/classes/9999/scores/import', importInit(file, '1'))).status).toBe(404);

    // tệp không có sheet môn nào → lỗi chung (row 0), không ném lỗi
    const junk = new ExcelJS.Workbook();
    junk.addWorksheet('Sheet1').addRow(['a', 'b']);
    const junkRes = await json<ScoreImportResult>(await request(`/api/classes/${cls.id}/scores/import`, importInit(await toBuffer(junk), '1')));
    expect(junkRes).toMatchObject({ created: 0, updated: 0, skipped: 0 });
    expect(junkRes.errors[0]).toMatchObject({ row: 0, sheet: '' });
  });

  it('Import linh hoạt: nhận diện môn theo "Môn: <tên>" hoặc tên sheet, header TX1/Giữa kì/Cuối kì, khớp theo họ tên không dấu, trùng tên → lỗi', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' }); // trùng tên
    const subjects = await getSubjects(app, cls.id);
    const toan = subjects.find((s) => s.code === 'TOAN')!;
    const tin = subjects.find((s) => s.code === 'TIN')!;

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Bảng điểm');
    ws.addRow(['Môn: Toán - Học kì I']);
    ws.addRow([]);
    ws.addRow(['STT', 'Họ tên', 'TX1', 'TX 2', 'Thường xuyên 3', 'tx4', 'Giữa kì', 'Cuối kì', 'Ghi chú']);
    ws.addRow([1, 'nguyen van an', 6, 7, 8, 9, 7, 8, 'khớp không dấu']);
    ws.addRow([2, 'Trần Thị Bình', 5, 5, 5, 5, 5, 5, '']);
    ws.addRow([3, 'Không Có Ai', 5, 5, 5, 5, 5, 5, '']);
    const tinWs = wb.addWorksheet('Tin học');
    tinWs.addRow(['Mã HS', 'Họ và tên', 'ĐĐGtx1', 'ĐĐGtx2', 'ĐĐGgk', 'ĐĐGck']);
    tinWs.addRow(['hs001', '', 9, 9, 9, 9]);
    wb.addWorksheet('HuongDan').addRow(['bỏ qua']);

    const result = await json<ScoreImportResult>(await request(`/api/classes/${cls.id}/scores/import`, importInit(await toBuffer(wb), '1')));
    expect(result.created).toBe(10);
    expect(result.errors.map((e) => [e.sheet, e.row])).toEqual([
      ['Bảng điểm', 5],
      ['Bảng điểm', 6],
    ]);
    expect(result.errors[0]?.message).toContain('2 học sinh cùng tên');
    expect(result.errors[1]?.message).toContain('Không tìm thấy học sinh');
    const toanSheet = await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${toan.id}&semester=1`));
    expect(toanSheet.rows.find((r) => r.studentId === an.id)).toMatchObject({ tx: [6, 7, 8, 9], gk: 7, ck: 8, average: 7.6 });
    const tinSheet = await json<ScoreSheet>(await request(`/api/classes/${cls.id}/scores?subjectId=${tin.id}&semester=1`));
    expect(tinSheet.rows.find((r) => r.studentId === an.id)).toMatchObject({ tx: [9, 9], gk: 9, ck: 9, average: 9 });

    // sheet đúng mã môn nhưng không có header → lỗi riêng của sheet
    const bad = new ExcelJS.Workbook();
    bad.addWorksheet('TOAN').addRow(['x', 'y']);
    const badRes = await json<ScoreImportResult>(await request(`/api/classes/${cls.id}/scores/import`, importInit(await toBuffer(bad), '1')));
    expect(badRes.errors).toEqual([{ row: 0, sheet: 'TOAN', message: expect.stringContaining('Mã HS') }]);
  });

  it('Retests: PUT upsert/xoá theo (học sinh, môn), GET kèm tên; kiểm tra lại thay ĐTBmcn; validate 400', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const subjects = await getSubjects(app, cls.id);
    const toan = subjects.find((s) => s.code === 'TOAN')!;
    const gdtc = subjects.find((s) => s.code === 'GDTC')!;
    // An: đủ điểm 2 học kì, Toán thấp (4,0) → ĐTBmcn 4,0
    const entries: ScoreEntry[] = [];
    for (const sem of [1, 2] as const) for (const s of subjects) entries.push(...fullEntries(an.id, s, sem, s.kind === 'score' ? (s.id === toan.id ? 4 : 8) : 'D'));
    await request(`/api/classes/${cls.id}/scores`, jsonInit('PUT', { entries }));

    const put = await request(
      `/api/classes/${cls.id}/retests`,
      jsonInit('PUT', {
        entries: [
          { studentId: binh.id, subjectId: gdtc.id, level: 'D', date: '2027-07-15' },
          { studentId: an.id, subjectId: toan.id, value: 5.5, date: '2027-07-10', note: 'Thi lại đợt 1' },
          { studentId: an.id, subjectId: gdtc.id, level: 'CD', date: '' },
        ],
      }),
    );
    expect(put.status).toBe(200);
    const saved = await json<{ saved: number; deleted: number; retests: Array<Retest & { studentName: string; subjectName: string }> }>(put);
    expect(saved).toMatchObject({ saved: 3, deleted: 0 });

    const list = await json<Array<Retest & { studentName: string; subjectName: string }>>(await request(`/api/classes/${cls.id}/retests`));
    expect(list.map((r) => [r.studentName, r.subjectName, r.value, r.level, r.date, r.note])).toEqual([
      ['Nguyễn Văn An', 'Toán', 5.5, null, '2027-07-10', 'Thi lại đợt 1'],
      ['Nguyễn Văn An', 'Giáo dục thể chất', null, 'CD', null, ''],
      ['Trần Thị Bình', 'Giáo dục thể chất', null, 'D', '2027-07-15', ''],
    ]);
    const ov = await json<StudentScoreOverview>(await request(`/api/students/${an.id}/scores`));
    expect(ov.year.find((r) => r.code === 'TOAN')).toMatchObject({ yearBeforeRetest: 4, retest: 5.5, year: 5.5 });

    // cập nhật (onConflictDoUpdate) + xoá bằng null
    const put2 = await json<{ saved: number; deleted: number }>(
      await request(
        `/api/classes/${cls.id}/retests`,
        jsonInit('PUT', { entries: [{ studentId: an.id, subjectId: toan.id, value: 6 }, { studentId: binh.id, subjectId: gdtc.id, value: null, level: null }, { studentId: binh.id, subjectId: toan.id, value: null }] }),
      ),
    );
    expect(put2).toMatchObject({ saved: 1, deleted: 1 });
    const list2 = await json<Retest[]>(await request(`/api/classes/${cls.id}/retests`));
    expect(list2.map((r) => [r.subjectId, r.value, r.level, r.note])).toEqual([
      [toan.id, 6, null, 'Thi lại đợt 1'], // ghi chú cũ được giữ khi không gửi
      [gdtc.id, null, 'CD', ''],
    ]);

    const bad = await request(`/api/classes/${cls.id}/retests`, jsonInit('PUT', { entries: [{ studentId: an.id, subjectId: gdtc.id, value: 7 }] }));
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.code).toBe('bad_request');
    const other = await createTestClass(app, { name: '7B' });
    const foreign = await createTestStudent(app, other.id, { fullName: 'X' });
    expect((await request(`/api/classes/${cls.id}/retests`, jsonInit('PUT', { entries: [{ studentId: foreign.id, subjectId: toan.id, value: 7 }] }))).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/retests`, jsonInit('PUT', { entries: [{ studentId: an.id, subjectId: toan.id, value: 12 }] }))).status).toBe(400);
    expect((await request('/api/classes/9999/retests')).status).toBe(404);
    const students = await json<Student[]>(await request(`/api/classes/${cls.id}/students`));
    expect(students.length).toBe(2);
  });
});
