import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import type { Guardian, ImportResult, Student, StudentWithGuardians } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, multipartXlsx, type ApiErrorBody } from './helpers';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function loadXlsx(res: Response): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  // kiểu `Buffer` riêng trong index.d.ts của exceljs không khớp Buffer<ArrayBuffer> của Node 22 → ép kiểu
  await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
}

function cellStr(ws: ExcelJS.Worksheet, row: number, col: number): string {
  const v = ws.getCell(row, col).value;
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object' && 'richText' in v) return v.richText.map((t) => t.text).join('');
  return String(v);
}

async function buildImportFile(rows: Array<Array<ExcelJS.CellValue>>, headers?: string[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('HocSinh');
  ws.addRow(
    headers ?? [
      'STT',
      'Mã HS',
      'Họ và tên',
      'Ngày sinh (dd/mm/yyyy)',
      'Giới tính (Nam/Nữ)',
      'Dân tộc',
      'Địa chỉ',
      'Họ tên phụ huynh',
      'Quan hệ (Bố/Mẹ/Ông/Bà/Người giám hộ)',
      'SĐT phụ huynh',
      'SĐT Zalo',
      'Phụ huynh 2',
      'Quan hệ 2',
      'SĐT phụ huynh 2',
      'Ghi chú',
    ],
  );
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('API /students', () => {
  it('POST tạo học sinh: mã tự sinh HS001, sortOrder tăng dần, phụ huynh chuẩn hoá SĐT', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const s1 = await createTestStudent(app, cls.id, {
      fullName: 'Nguyễn Văn An',
      dob: '2013-03-15',
      gender: 'nam',
      guardians: [
        { name: 'Nguyễn Văn Bình', relation: 'bo', phone: '+84 912 345 678', zaloPhone: '84912345678' },
        { name: 'Trần Thị Hoa', relation: 'me', phone: '0987.654.321' },
      ],
    });
    expect(s1.code).toBe('HS001');
    expect(s1.sortOrder).toBe(1);
    expect(s1.classId).toBe(cls.id);
    expect(s1.exemptSubjectCodes).toEqual([]);
    expect(s1.guardians.length).toBe(2);
    expect(s1.guardians[0]?.phone).toBe('0912345678');
    expect(s1.guardians[0]?.zaloPhone).toBe('0912345678');
    expect(s1.guardians[1]?.phone).toBe('0987654321');
    // chưa ai được đánh dấu chính → phụ huynh đầu tiên là chính
    expect(s1.guardians.filter((g) => g.isPrimary).map((g) => g.name)).toEqual(['Nguyễn Văn Bình']);

    const s2 = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    expect(s2.code).toBe('HS002');
    expect(s2.sortOrder).toBe(2);

    const s3 = await createTestStudent(app, cls.id, { fullName: 'Lê Văn Cường', code: 'HS010', exemptSubjectCodes: ['GDTC'] });
    expect(s3.code).toBe('HS010');
    expect(s3.exemptSubjectCodes).toEqual(['GDTC']);

    const dup = await request(`/api/classes/${cls.id}/students`, jsonInit('POST', { fullName: 'Ai Đó', code: 'HS010' }));
    expect(dup.status).toBe(409);
    expect((await json<ApiErrorBody>(dup)).error.code).toBe('conflict');

    const bad = await request(`/api/classes/${cls.id}/students`, jsonInit('POST', { fullName: '', dob: '15/03/2013' }));
    expect(bad.status).toBe(400);
    const err = await json<ApiErrorBody>(bad);
    expect(err.error.code).toBe('validation');
    expect((err.error.details as Array<{ path: string }>).map((d) => d.path)).toEqual(expect.arrayContaining(['fullName', 'dob']));

    const badPhone = await request(
      `/api/classes/${cls.id}/students`,
      jsonInit('POST', { fullName: 'X', guardians: [{ name: 'PH', phone: '12345' }] }),
    );
    expect(badPhone.status).toBe(400);
    expect((await json<ApiErrorBody>(badPhone)).error.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'guardians.0.phone' })]));

    expect((await request('/api/classes/9999/students', jsonInit('POST', { fullName: 'X' }))).status).toBe(404);
  });

  it('GET danh sách: sắp xếp tên tiếng Việt, lọc status, tìm không dấu', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    // cùng sortOrder → sắp theo TÊN rồi họ
    await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình', sortOrder: 0 });
    await createTestStudent(app, cls.id, { fullName: 'Phạm Văn An', sortOrder: 0 });
    await createTestStudent(app, cls.id, { fullName: 'Lê Anh', sortOrder: 0 });
    await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An', sortOrder: 0 });
    await createTestStudent(app, cls.id, { fullName: 'Đỗ Thị Ánh', sortOrder: 0 });
    await createTestStudent(app, cls.id, { fullName: 'Vũ Đức Dũng', sortOrder: 0, status: 'transferred_out' });

    const all = await json<Student[]>(await request(`/api/classes/${cls.id}/students`));
    expect(all.map((s) => s.fullName)).toEqual([
      'Nguyễn Văn An',
      'Phạm Văn An',
      'Lê Anh',
      'Đỗ Thị Ánh',
      'Trần Thị Bình',
      'Vũ Đức Dũng',
    ]);

    const active = await json<Student[]>(await request(`/api/classes/${cls.id}/students?status=active`));
    expect(active.length).toBe(5);
    const moved = await json<Student[]>(await request(`/api/classes/${cls.id}/students?status=transferred_out`));
    expect(moved.map((s) => s.fullName)).toEqual(['Vũ Đức Dũng']);
    expect((await request(`/api/classes/${cls.id}/students?status=xyz`)).status).toBe(400);

    const q1 = await json<Student[]>(await request(`/api/classes/${cls.id}/students?q=${encodeURIComponent('do thi anh')}`));
    expect(q1.map((s) => s.fullName)).toEqual(['Đỗ Thị Ánh']);
    const q2 = await json<Student[]>(await request(`/api/classes/${cls.id}/students?q=${encodeURIComponent('VAN AN')}`));
    expect(q2.map((s) => s.fullName)).toEqual(['Nguyễn Văn An', 'Phạm Văn An']); // không phân biệt hoa/thường, dấu
    const q2b = await json<Student[]>(await request(`/api/classes/${cls.id}/students?q=anh`));
    expect(q2b.map((s) => s.fullName)).toEqual(['Lê Anh', 'Đỗ Thị Ánh']);
    const q2c = await json<Student[]>(await request(`/api/classes/${cls.id}/students?q=an`));
    expect(q2c.length).toBe(5); // "an" là chuỗi con của "tran" → tìm theo chuỗi con
    const q3 = await json<Student[]>(await request(`/api/classes/${cls.id}/students?q=hs003`));
    expect(q3.length).toBe(1);
    expect(q3[0]?.code).toBe('HS003');
  });

  it('GET/PUT/DELETE /students/:id và thay toàn bộ phụ huynh', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const s = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An', address: 'Hà Nội', guardians: [{ name: 'PH1', phone: '0911111111' }] });

    const got = await json<StudentWithGuardians>(await request(`/api/students/${s.id}`));
    expect(got.fullName).toBe('Nguyễn Văn An');
    expect(got.guardians.length).toBe(1);

    const put = await request(`/api/students/${s.id}`, jsonInit('PUT', { note: 'Ghi chú', exemptSubjectCodes: ['GDTC', 'NT'] }));
    expect(put.status).toBe(200);
    const updated = await json<StudentWithGuardians>(put);
    expect(updated.note).toBe('Ghi chú');
    expect(updated.exemptSubjectCodes).toEqual(['GDTC', 'NT']);
    expect(updated.address).toBe('Hà Nội'); // partial không xoá trường khác
    expect(updated.code).toBe('HS001');
    expect(updated.guardians.length).toBe(1); // không gửi guardians → giữ nguyên

    const put2 = await request(
      `/api/students/${s.id}`,
      jsonInit('PUT', { guardians: [{ name: 'Mẹ Mới', relation: 'me', phone: '0922222222' }, { name: 'Bố Mới', relation: 'bo', isPrimary: true }] }),
    );
    const replaced = await json<StudentWithGuardians>(put2);
    expect(replaced.guardians.map((g) => g.name)).toEqual(['Bố Mới', 'Mẹ Mới']); // phụ huynh chính trước
    expect(replaced.guardians.map((g) => g.isPrimary)).toEqual([true, false]);

    const invalid = await request(`/api/students/${s.id}`, jsonInit('PUT', { gender: 'x' }));
    expect(invalid.status).toBe(400);

    const del = await request(`/api/students/${s.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect((await request(`/api/students/${s.id}`)).status).toBe(404);
    expect((await request(`/api/students/${s.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await request('/api/students/abc')).status).toBe(404);
  });

  it('PUT /classes/:classId/students/reorder', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const a = await createTestStudent(app, cls.id, { fullName: 'A' });
    const b = await createTestStudent(app, cls.id, { fullName: 'B' });
    const c = await createTestStudent(app, cls.id, { fullName: 'C' });

    const res = await request(`/api/classes/${cls.id}/students/reorder`, jsonInit('PUT', { ids: [c.id, a.id] }));
    expect(res.status).toBe(200);
    const list = await json<Student[]>(res);
    expect(list.map((s) => s.id)).toEqual([c.id, a.id, b.id]);
    expect(list.map((s) => s.sortOrder)).toEqual([1, 2, 3]);

    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Z' });
    const bad = await request(`/api/classes/${cls.id}/students/reorder`, jsonInit('PUT', { ids: [foreign.id] }));
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.details).toEqual({ ids: [foreign.id] });
    expect((await request(`/api/classes/${cls.id}/students/reorder`, jsonInit('PUT', { ids: [] }))).status).toBe(400);
  });

  it('Phụ huynh: thêm/sửa/xoá, chỉ một phụ huynh chính', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const s = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    expect(s.guardians).toEqual([]);

    const g1Res = await request(`/api/students/${s.id}/guardians`, jsonInit('POST', { name: 'Mẹ', relation: 'me', phone: '+84987654321' }));
    expect(g1Res.status).toBe(201);
    const g1 = await json<Guardian>(g1Res);
    expect(g1.isPrimary).toBe(true); // phụ huynh đầu tiên tự là chính
    expect(g1.phone).toBe('0987654321');
    expect(g1.notify).toBe(true);

    const g2 = await json<Guardian>(await request(`/api/students/${s.id}/guardians`, jsonInit('POST', { name: 'Bố', relation: 'bo' })));
    expect(g2.isPrimary).toBe(false);

    const g3 = await json<Guardian>(
      await request(`/api/students/${s.id}/guardians`, jsonInit('POST', { name: 'Bà', relation: 'ba', isPrimary: true })),
    );
    expect(g3.isPrimary).toBe(true);
    let list = (await json<StudentWithGuardians>(await request(`/api/students/${s.id}`))).guardians;
    expect(list.filter((g) => g.isPrimary).map((g) => g.id)).toEqual([g3.id]);

    const putRes = await request(`/api/guardians/${g2.id}`, jsonInit('PUT', { isPrimary: true, zaloPhone: '0912 345 678' }));
    expect(putRes.status).toBe(200);
    const g2b = await json<Guardian>(putRes);
    expect(g2b.isPrimary).toBe(true);
    expect(g2b.zaloPhone).toBe('0912345678');
    expect(g2b.name).toBe('Bố');
    list = (await json<StudentWithGuardians>(await request(`/api/students/${s.id}`))).guardians;
    expect(list.filter((g) => g.isPrimary).map((g) => g.id)).toEqual([g2.id]);
    expect(list[0]?.id).toBe(g2.id); // chính xếp trước

    // xoá phụ huynh chính → phụ huynh đầu tiên còn lại thành chính
    expect((await request(`/api/guardians/${g2.id}`, { method: 'DELETE' })).status).toBe(200);
    list = (await json<StudentWithGuardians>(await request(`/api/students/${s.id}`))).guardians;
    expect(list.length).toBe(2);
    expect(list.filter((g) => g.isPrimary).map((g) => g.id)).toEqual([g1.id]);

    expect((await request('/api/guardians/9999', jsonInit('PUT', { name: 'X' }))).status).toBe(404);
    expect((await request('/api/guardians/9999', { method: 'DELETE' })).status).toBe(404);
    expect((await request('/api/students/9999/guardians', jsonInit('POST', { name: 'X' }))).status).toBe(404);
    expect((await request(`/api/students/${s.id}/guardians`, jsonInit('POST', { name: '' }))).status).toBe(400);
  });

  it('GET /students/import-template.xlsx trả mẫu có sheet HocSinh', async () => {
    const { request } = makeTestApp();
    const res = await request('/api/students/import-template.xlsx');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain(XLSX_MIME);
    expect(res.headers.get('content-disposition')).toContain("filename*=UTF-8''");
    const wb = await loadXlsx(res);
    const ws = wb.getWorksheet('HocSinh');
    expect(ws).toBeDefined();
    const headers: string[] = [];
    ws!.getRow(1).eachCell((cell) => headers.push(String(cell.value)));
    expect(headers).toEqual([
      'STT',
      'Mã HS',
      'Họ và tên',
      'Ngày sinh (dd/mm/yyyy)',
      'Giới tính (Nam/Nữ)',
      'Dân tộc',
      'Địa chỉ',
      'Họ tên phụ huynh',
      'Quan hệ (Bố/Mẹ/Ông/Bà/Người giám hộ)',
      'SĐT phụ huynh',
      'SĐT Zalo',
      'Phụ huynh 2',
      'Quan hệ 2',
      'SĐT phụ huynh 2',
      'Ghi chú',
    ]);
    expect(ws!.getRow(1).getCell(3).font?.bold).toBe(true);
    expect(cellStr(ws!, 2, 3)).toBe('Nguyễn Văn An'); // dòng ví dụ
    expect(cellStr(ws!, 3, 3)).toBe('Trần Thị Bích');
    expect(wb.getWorksheet('HuongDan')).toBeDefined();
  });

  it('POST import: tạo mới, cập nhật theo mã / họ tên + ngày sinh, lỗi theo dòng, bỏ qua dòng ví dụ', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    await createTestStudent(app, cls.id, { fullName: 'Hoàng Văn Cũ', dob: '2013-01-01', code: 'HS777', address: 'Cũ' });

    const file = await buildImportFile([
      [1, '', 'Nguyễn Văn An', '15/03/2013', 'Nam', 'Kinh', 'Hà Nội', 'Nguyễn Văn Bình', 'Bố', '+84 912 345 678', '', 'Trần Thị Hoa', 'Mẹ', 987654321, ''],
      [2, 'HS100', 'Trần Thị Bích', new Date(Date.UTC(2013, 10, 20)), 'Nữ', '', '', 'Trần Văn Cường', 'Cha', '0901234567', '0901234567', '', '', '', ''],
      [3, '', '', '', '', '', '', '', '', '', '', '', '', '', ''], // thiếu tên
      [4, '', 'Lê Văn Lỗi', '31/02/2013', 'Nam', '', '', '', '', '', '', '', '', '', ''], // ngày sai
      [5, '', 'Phạm Sai SĐT', '01/01/2013', 'Nam', '', '', 'PH', 'Mẹ', '12345', '', '', '', '', ''], // sđt sai
      [6, '', 'Ví Dụ', '01/01/2013', 'Nam', '', '', '', '', '', '', '', '', '', 'Dòng ví dụ – xoá trước khi nhập'],
      [7, 'HS777', 'Hoàng Văn Cũ', '', '', '', 'Mới', 'Hoàng Mẹ', 'Mẹ', '0933333333', '', '', '', '', ''], // cập nhật theo mã
      [8, '', 'Đặng  Thị  Ngày', '2013-07-04', 'nữ', 'Tày', '', '', '', '', '', '', '', '', ''], // yyyy-mm-dd + khoảng trắng thừa
    ]);
    const res = await request(`/api/classes/${cls.id}/students/import`, multipartXlsx(file, 'ds.xlsx'));
    expect(res.status).toBe(200);
    const result = await json<ImportResult>(res);
    expect(result.created).toBe(3);
    expect(result.updated).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.errors.map((e) => e.row)).toEqual([4, 5, 6]);
    expect(result.errors[0]?.message).toContain('họ và tên');
    expect(result.errors[1]?.message).toContain('Ngày sinh');
    expect(result.errors[2]?.message).toContain('SĐT');

    const list = await json<Student[]>(await request(`/api/classes/${cls.id}/students`));
    expect(list.length).toBe(4);
    const an = list.find((s) => s.fullName === 'Nguyễn Văn An');
    expect(an?.dob).toBe('2013-03-15');
    expect(an?.code).toMatch(/^HS\d{3}$/);
    const anFull = await json<StudentWithGuardians>(await request(`/api/students/${an!.id}`));
    expect(anFull.guardians.map((g) => [g.name, g.relation, g.phone, g.isPrimary])).toEqual([
      ['Nguyễn Văn Bình', 'bo', '0912345678', true],
      ['Trần Thị Hoa', 'me', '0987654321', false], // số Excel mất số 0 đầu được thêm lại
    ]);
    const bich = list.find((s) => s.code === 'HS100');
    expect(bich?.dob).toBe('2013-11-20');
    expect(bich?.gender).toBe('nu');
    const bichFull = await json<StudentWithGuardians>(await request(`/api/students/${bich!.id}`));
    expect(bichFull.guardians[0]?.relation).toBe('bo');
    expect(bichFull.guardians[0]?.zaloPhone).toBe('0901234567');
    const cu = await json<StudentWithGuardians>(await request(`/api/students/${list.find((s) => s.code === 'HS777')!.id}`));
    expect(cu.address).toBe('Mới');
    expect(cu.dob).toBe('2013-01-01'); // ô trống không xoá dữ liệu cũ
    expect(cu.guardians.map((g) => g.name)).toEqual(['Hoàng Mẹ']);
    const ngay = list.find((s) => s.fullName === 'Đặng Thị Ngày');
    expect(ngay?.dob).toBe('2013-07-04');
    expect(ngay?.gender).toBe('nu');
    expect(ngay?.ethnicity).toBe('Tày');

    // Nhập lại cùng tệp: không tạo trùng (khớp theo mã hoặc họ tên + ngày sinh)
    const again = await json<ImportResult>(await request(`/api/classes/${cls.id}/students/import`, multipartXlsx(file)));
    expect(again.created).toBe(0);
    expect(again.updated).toBe(4);
    expect((await json<Student[]>(await request(`/api/classes/${cls.id}/students`))).length).toBe(4);
    const anAgain = await json<StudentWithGuardians>(await request(`/api/students/${an!.id}`));
    expect(anAgain.guardians.length).toBe(2); // phụ huynh không bị nhân đôi
  });

  it('POST import: header linh hoạt (không dấu, thứ tự khác), thiếu tệp / không phải xlsx → 400', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const file = await buildImportFile(
      [['Bùi Thị Linh', '0909999999', 'Mẹ Linh', 'me', '5/9/2012', 'nu']],
      ['ho ten hoc sinh', 'dien thoai', 'ten phu huynh', 'quan he', 'ngay sinh', 'gioi tinh'],
    );
    const result = await json<ImportResult>(await request(`/api/classes/${cls.id}/students/import`, multipartXlsx(file)));
    expect(result).toMatchObject({ created: 1, updated: 0, errors: [] });
    const [s] = await json<Student[]>(await request(`/api/classes/${cls.id}/students`));
    expect(s?.fullName).toBe('Bùi Thị Linh');
    expect(s?.dob).toBe('2012-09-05');
    expect(s?.gender).toBe('nu');
    const full = await json<StudentWithGuardians>(await request(`/api/students/${s!.id}`));
    expect(full.guardians[0]).toMatchObject({ name: 'Mẹ Linh', relation: 'me', phone: '0909999999', isPrimary: true });

    const noFile = await request(`/api/classes/${cls.id}/students/import`, { method: 'POST', body: new FormData() });
    expect(noFile.status).toBe(400);
    expect((await json<ApiErrorBody>(noFile)).error.code).toBe('bad_request');

    const notXlsx = await request(`/api/classes/${cls.id}/students/import`, multipartXlsx(Buffer.from('hello,world'), 'a.csv'));
    expect(notXlsx.status).toBe(400);

    const noHeader = await buildImportFile([['x', 'y']], ['Cột A', 'Cột B']);
    const r2 = await json<ImportResult>(await request(`/api/classes/${cls.id}/students/import`, multipartXlsx(noHeader)));
    expect(r2.created).toBe(0);
    expect(r2.errors[0]?.row).toBe(0);
    expect(r2.errors[0]?.message).toContain('Họ và tên');

    expect((await request('/api/classes/9999/students/import', multipartXlsx(file))).status).toBe(404);
  });

  it('GET export.xlsx: tên tệp UTF-8, nội dung đầy đủ + phụ huynh, nhập lại được (round-trip)', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    await createTestStudent(app, cls.id, {
      fullName: 'Nguyễn Văn An',
      dob: '2013-03-15',
      address: 'Hà Nội',
      guardians: [
        { name: 'Nguyễn Văn Bình', relation: 'bo', phone: '0912345678', zaloPhone: '0912345678', isPrimary: true },
        { name: 'Trần Thị Hoa', relation: 'me', phone: '0987654321' },
      ],
    });
    await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bích', dob: '2013-11-20', gender: 'nu', status: 'transferred_out', exemptSubjectCodes: ['GDTC'] });

    const res = await request(`/api/classes/${cls.id}/students/export.xlsx`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain(XLSX_MIME);
    const cd = res.headers.get('content-disposition') ?? '';
    expect(cd).toContain('attachment');
    expect(cd).toContain(`filename*=UTF-8''${encodeURIComponent('DanhSach_7A_2026-2027.xlsx')}`);
    expect(cd).toContain('filename="DanhSach_7A_2026-2027.xlsx"');

    const wb = await loadXlsx(res);
    const ws = wb.getWorksheet('HocSinh')!;
    expect(ws).toBeDefined();
    expect(cellStr(ws, 1, 3)).toBe('Họ và tên');
    expect(ws.getRow(1).getCell(1).font?.bold).toBe(true);
    expect(cellStr(ws, 2, 2)).toBe('HS001');
    expect(cellStr(ws, 2, 3)).toBe('Nguyễn Văn An');
    expect(cellStr(ws, 2, 4)).toBe('2013-03-15'); // ô ngày thật của Excel
    expect(cellStr(ws, 2, 5)).toBe('Nam');
    const headers: string[] = [];
    ws.getRow(1).eachCell((cell) => headers.push(String(cell.value)));
    const col = (h: string) => headers.indexOf(h) + 1;
    expect(cellStr(ws, 2, col('Họ tên phụ huynh'))).toBe('Nguyễn Văn Bình');
    expect(cellStr(ws, 2, col('Quan hệ (Bố/Mẹ/Ông/Bà/Người giám hộ)'))).toBe('Bố');
    expect(cellStr(ws, 2, col('SĐT phụ huynh'))).toBe('0912345678');
    expect(cellStr(ws, 2, col('Phụ huynh 2'))).toBe('Trần Thị Hoa');
    expect(cellStr(ws, 2, col('SĐT phụ huynh 2'))).toBe('0987654321');
    expect(cellStr(ws, 3, col('Trạng thái'))).toBe('Chuyển trường');
    expect(cellStr(ws, 3, col('Miễn môn (mã, cách nhau dấu phẩy)'))).toBe('GDTC');

    // round-trip: nhập tệp xuất vào lớp khác
    const other = await createTestClass(app, { name: '7B' });
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const imported = await json<ImportResult>(await request(`/api/classes/${other.id}/students/import`, multipartXlsx(buf)));
    expect(imported).toMatchObject({ created: 2, updated: 0, skipped: 0, errors: [] });
    const list = await json<Student[]>(await request(`/api/classes/${other.id}/students`));
    expect(list.map((s) => [s.code, s.fullName, s.dob, s.gender, s.status])).toEqual([
      ['HS001', 'Nguyễn Văn An', '2013-03-15', 'nam', 'active'],
      ['HS002', 'Trần Thị Bích', '2013-11-20', 'nu', 'transferred_out'],
    ]);
    expect(list[1]?.exemptSubjectCodes).toEqual(['GDTC']);
    const an = await json<StudentWithGuardians>(await request(`/api/students/${list[0]!.id}`));
    expect(an.guardians.map((g) => [g.name, g.relation, g.phone, g.zaloPhone, g.isPrimary])).toEqual([
      ['Nguyễn Văn Bình', 'bo', '0912345678', '0912345678', true],
      ['Trần Thị Hoa', 'me', '0987654321', '', false],
    ]);

    expect((await request('/api/classes/9999/students/export.xlsx')).status).toBe(404);
  });
});
