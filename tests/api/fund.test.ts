import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { eq } from 'drizzle-orm';
import { activityLog, fundPayments, fundTransactions } from '../../src/server/db/schema';
import { seedDatabase } from '../../src/server/db/seed-data';
import type {
  FundItem,
  FundItemStatus,
  FundPayment,
  FundStudentRow,
  FundSummary,
  FundTransaction,
  StudentWithGuardians,
} from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody, type TestApp } from './helpers';

const TODAY = '2026-10-24';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** App với lớp 7A trống + 4 học sinh (An, Bình, Cúc, Dũng) và "hôm nay" cố định */
async function appWithStudents(): Promise<TestApp & { classId: number; students: StudentWithGuardians[] }> {
  const t = makeTestApp();
  t.ctx.now = () => new Date(`${TODAY}T08:00:00Z`);
  const cls = await createTestClass(t.app);
  const names = ['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Thị Cúc', 'Phạm Văn Dũng'];
  const students: StudentWithGuardians[] = [];
  for (const fullName of names) students.push(await createTestStudent(t.app, cls.id, { fullName }));
  return { ...t, classId: cls.id, students };
}

async function createItem(t: TestApp, classId: number, overrides: Record<string, unknown> = {}): Promise<FundItem> {
  const res = await t.request(`/api/classes/${classId}/fund/items`, jsonInit('POST', { name: 'Quỹ lớp HK1', kind: 'quy_lop', amount: 150000, dueDate: '2026-09-30', semester: 1, ...overrides }));
  expect(res.status).toBe(201);
  return json<FundItem>(res);
}

async function pay(t: TestApp, itemId: number, body: Record<string, unknown>): Promise<FundPayment> {
  const res = await t.request(`/api/fund/items/${itemId}/payments`, jsonInit('POST', { paidAt: '2026-09-15', ...body }));
  expect(res.status, await res.clone().text()).toBe(201);
  return json<FundPayment>(res);
}

async function loadXlsx(res: Response): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
}

function rowStrings(ws: ExcelJS.Worksheet, row: number): string[] {
  const out: string[] = [];
  ws.getRow(row).eachCell({ includeEmpty: true }, (cell) => {
    const v = cell.value;
    out.push(v === null || v === undefined ? '' : typeof v === 'object' && 'richText' in v ? v.richText.map((x) => x.text).join('') : String(v));
  });
  return out;
}

describe('API quỹ lớp – khoản thu', () => {
  it('tạo/liệt kê/sửa khoản thu; includeInactive; 404 lớp lạ; validation', async () => {
    const t = await appWithStudents();
    const item = await createItem(t, t.classId);
    expect(item).toMatchObject({ classId: t.classId, name: 'Quỹ lớp HK1', kind: 'quy_lop', amount: 150000, dueDate: '2026-09-30', semester: 1, description: '', isActive: true });
    const inactive = await createItem(t, t.classId, { name: 'Cũ', isActive: false, kind: 'khac', dueDate: null, semester: null });
    expect(inactive).toMatchObject({ isActive: false, dueDate: null, semester: null });

    const active = await json<FundItem[]>(await t.request(`/api/classes/${t.classId}/fund/items`));
    expect(active.map((i) => i.id)).toEqual([item.id]);
    const all = await json<FundItem[]>(await t.request(`/api/classes/${t.classId}/fund/items?includeInactive=1`));
    expect(all.map((i) => i.id)).toEqual([item.id, inactive.id]);

    const upd = await t.request(`/api/fund/items/${item.id}`, jsonInit('PUT', { amount: 200000, dueDate: '' }));
    expect(upd.status).toBe(200);
    expect(await json<FundItem>(upd)).toMatchObject({ amount: 200000, dueDate: null, name: 'Quỹ lớp HK1', semester: 1 });

    expect((await t.request('/api/classes/9999/fund/items')).status).toBe(404);
    expect((await t.request('/api/fund/items/9999', jsonInit('PUT', { amount: 1 }))).status).toBe(404);
    expect((await t.request(`/api/classes/${t.classId}/fund/items`, jsonInit('POST', { name: '', amount: -1 }))).status).toBe(400);
  });

  it('xoá khoản thu: chưa có nộp tiền → OK; đã có → 409 has_payments; ?force=1 xoá kèm nộp tiền + giao dịch', async () => {
    const t = await appWithStudents();
    const [an] = t.students;
    const empty = await createItem(t, t.classId, { name: 'Trống' });
    const del = await t.request(`/api/fund/items/${empty.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await json(del)).toMatchObject({ ok: true, id: empty.id, deletedPayments: 0 });

    const item = await createItem(t, t.classId);
    await pay(t, item.id, { studentId: an!.id, amount: 150000 });
    const blocked = await t.request(`/api/fund/items/${item.id}`, { method: 'DELETE' });
    expect(blocked.status).toBe(409);
    expect((await json<ApiErrorBody>(blocked)).error.code).toBe('has_payments');
    expect(t.ctx.db.select().from(fundTransactions).all()).toHaveLength(1);

    const forced = await t.request(`/api/fund/items/${item.id}?force=1`, { method: 'DELETE' });
    expect(forced.status).toBe(200);
    expect(await json(forced)).toMatchObject({ ok: true, deletedPayments: 1 });
    expect(t.ctx.db.select().from(fundPayments).all()).toHaveLength(0);
    expect(t.ctx.db.select().from(fundTransactions).all()).toHaveLength(0);
    expect((await t.request(`/api/fund/items/${item.id}/status`)).status).toBe(404);
  });
});

describe('API quỹ lớp – nộp tiền', () => {
  it('nộp đơn/bulk → giao dịch thu tự sinh (thu_quy_lop / thu_ho / thu_khac), activity_log; trạng thái du/thieu/chua/mien', async () => {
    const t = await appWithStudents();
    const [an, binh, cuc, dung] = t.students;
    const quy = await createItem(t, t.classId);

    const p1 = await pay(t, quy.id, { studentId: an!.id, amount: 150000, method: 'chuyen_khoan', note: 'CK' });
    expect(p1).toMatchObject({ itemId: quy.id, studentId: an!.id, amount: 150000, paidAt: '2026-09-15', method: 'chuyen_khoan', exempt: false, note: 'CK' });
    const p2 = await pay(t, quy.id, { studentId: binh!.id, amount: 100000 });
    const exempt = await pay(t, quy.id, { studentId: cuc!.id, amount: 0, exempt: true, note: 'Hộ nghèo' });
    expect(exempt).toMatchObject({ exempt: true, amount: 0 });

    const txs = await json<FundTransaction[]>(await t.request(`/api/classes/${t.classId}/fund/transactions`));
    expect(txs).toHaveLength(2); // miễn với amount 0 → không tạo giao dịch
    const txAn = txs.find((x) => x.paymentId === p1.id)!;
    expect(txAn).toMatchObject({
      classId: t.classId,
      date: '2026-09-15',
      type: 'thu',
      category: 'thu_quy_lop',
      amount: 150000,
      description: 'Nộp Quỹ lớp HK1 – Nguyễn Văn An',
      studentId: an!.id,
      receiptNote: 'CK',
      createdBy: 'Cô Giáo',
    });
    expect(txs.find((x) => x.paymentId === p2.id)).toMatchObject({ amount: 100000, studentId: binh!.id });

    const logs = t.ctx.db.select().from(activityLog).where(eq(activityLog.entity, 'fund_payment')).all();
    expect(logs).toHaveLength(3);
    expect(logs.find((l) => l.entityId === p1.id)).toMatchObject({ actor: 'gvcn', action: 'create', classId: t.classId, studentId: an!.id, summary: 'Nộp 150.000 ₫ – Quỹ lớp HK1 – Nguyễn Văn An' });
    expect(logs.find((l) => l.entityId === exempt.id)?.summary).toBe('Miễn nộp – Quỹ lớp HK1 – Lê Thị Cúc');

    const status = await json<FundItemStatus>(await t.request(`/api/fund/items/${quy.id}/status`));
    expect(status.item.id).toBe(quy.id);
    expect(status).toMatchObject({ expectedTotal: 450000, collected: 250000, paidCount: 1, partialCount: 1, unpaidCount: 1, exemptCount: 1 });
    // thứ tự tên tiếng Việt: An, Bình, Cúc, Dũng
    expect(status.students.map((s) => s.studentName)).toEqual(['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Thị Cúc', 'Phạm Văn Dũng']);
    const byId = Object.fromEntries(status.students.map((s) => [s.studentId, s]));
    expect(byId[an!.id]).toMatchObject({ amountDue: 150000, paid: 150000, status: 'du' });
    expect(byId[binh!.id]).toMatchObject({ amountDue: 150000, paid: 100000, status: 'thieu' });
    expect(byId[cuc!.id]).toMatchObject({ amountDue: 0, paid: 0, status: 'mien' });
    expect(byId[dung!.id]).toMatchObject({ amountDue: 150000, paid: 0, status: 'chua', payments: [] });
    expect(byId[an!.id]!.payments.map((p) => p.id)).toEqual([p1.id]);

    // nộp thêm → đủ
    await pay(t, quy.id, { studentId: binh!.id, amount: 50000, paidAt: '2026-09-20' });
    const status2 = await json<FundItemStatus>(await t.request(`/api/fund/items/${quy.id}/status`));
    expect(status2.students.find((s) => s.studentId === binh!.id)).toMatchObject({ paid: 150000, status: 'du' });
    expect(status2.paidCount).toBe(2);

    // bulk: thu hộ → thu_ho; loại khác → thu_khac
    const bh = await createItem(t, t.classId, { name: 'Bảo hiểm', kind: 'bao_hiem', amount: 680000 });
    const bulkRes = await t.request(`/api/fund/items/${bh.id}/payments`, jsonInit('POST', { studentIds: [an!.id, dung!.id], amount: 680000, paidAt: '2026-10-01' }));
    expect(bulkRes.status).toBe(201);
    const bulk = await json<FundPayment[]>(bulkRes);
    expect(bulk.map((p) => p.studentId)).toEqual([an!.id, dung!.id]);
    const bhTx = await json<FundTransaction[]>(await t.request(`/api/classes/${t.classId}/fund/transactions?category=thu_ho`));
    expect(bhTx).toHaveLength(2);
    expect(bhTx.every((x) => x.type === 'thu' && x.amount === 680000 && x.date === '2026-10-01')).toBe(true);
    const khac = await createItem(t, t.classId, { name: 'Dã ngoại', kind: 'hoat_dong', amount: 50000 });
    await pay(t, khac.id, { studentId: an!.id, amount: 50000 });
    expect(await json<FundTransaction[]>(await t.request(`/api/classes/${t.classId}/fund/transactions?category=thu_khac`))).toHaveLength(1);

    // validation: học sinh lớp khác → 400; khoản lạ → 404; thiếu paidAt → 400
    const other = await createTestClass(t.app, { name: '7B' });
    const foreign = await createTestStudent(t.app, other.id, { fullName: 'Lạ' });
    const bad = await t.request(`/api/fund/items/${quy.id}/payments`, jsonInit('POST', { studentId: foreign.id, amount: 1, paidAt: '2026-09-15' }));
    expect(bad.status).toBe(400);
    const badBulk = await t.request(`/api/fund/items/${quy.id}/payments`, jsonInit('POST', { studentIds: [an!.id, foreign.id], amount: 1, paidAt: '2026-09-15' }));
    expect(badBulk.status).toBe(400);
    expect((await json<ApiErrorBody>(badBulk)).error.details).toMatchObject({ studentIds: [foreign.id] });
    expect((await t.request('/api/fund/items/9999/payments', jsonInit('POST', { studentId: an!.id, amount: 1, paidAt: '2026-09-15' }))).status).toBe(404);
    expect((await t.request(`/api/fund/items/${quy.id}/payments`, jsonInit('POST', { studentId: an!.id, amount: 1 }))).status).toBe(400);
  });

  it('xoá nộp tiền → xoá giao dịch liên kết; summary balance = Σthu − Σchi, byCategory, byMonth, recentTransactions', async () => {
    const t = await appWithStudents();
    const [an, binh] = t.students;
    const quy = await createItem(t, t.classId);
    const p1 = await pay(t, quy.id, { studentId: an!.id, amount: 150000, paidAt: '2026-09-10' });
    await pay(t, quy.id, { studentId: binh!.id, amount: 150000, paidAt: '2026-10-02' });
    const chi = await t.request(
      `/api/classes/${t.classId}/fund/transactions`,
      jsonInit('POST', { date: '2026-10-05', type: 'chi', category: 'chi_khen_thuong', amount: 120000, description: 'Khen thưởng tháng 9' }),
    );
    expect(chi.status).toBe(201);
    expect(await json<FundTransaction>(chi)).toMatchObject({ type: 'chi', amount: 120000, paymentId: null, createdBy: 'Cô Giáo' });
    await t.request(`/api/classes/${t.classId}/fund/transactions`, jsonInit('POST', { date: '2026-09-20', type: 'thu', category: 'thu_tai_tro', amount: 500000, description: 'PH ủng hộ' }));

    let s = await json<FundSummary>(await t.request(`/api/classes/${t.classId}/fund/summary`));
    expect(s.totalThu).toBe(800000);
    expect(s.totalChi).toBe(120000);
    expect(s.balance).toBe(s.totalThu - s.totalChi);
    expect(s.byCategory).toEqual([
      { category: 'thu_tai_tro', type: 'thu', amount: 500000, count: 1 },
      { category: 'thu_quy_lop', type: 'thu', amount: 300000, count: 2 },
      { category: 'chi_khen_thuong', type: 'chi', amount: 120000, count: 1 },
    ]);
    expect(s.byMonth).toEqual([
      { month: '2026-09', thu: 650000, chi: 0 },
      { month: '2026-10', thu: 150000, chi: 120000 },
    ]);
    expect(s.items).toHaveLength(1);
    expect(s.items[0]).toMatchObject({ collected: 300000, paidCount: 2, unpaidCount: 2 });
    expect('students' in s.items[0]!).toBe(false);
    expect(s.recentTransactions.map((x) => x.date)).toEqual(['2026-10-05', '2026-10-02', '2026-09-20', '2026-09-10']);

    const del = await t.request(`/api/fund/payments/${p1.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(t.ctx.db.select().from(fundTransactions).where(eq(fundTransactions.paymentId, p1.id)).all()).toHaveLength(0);
    s = await json<FundSummary>(await t.request(`/api/classes/${t.classId}/fund/summary`));
    expect(s.totalThu).toBe(650000);
    expect(s.balance).toBe(530000);
    expect(s.items[0]).toMatchObject({ collected: 150000, paidCount: 1, unpaidCount: 3 });
    expect(t.ctx.db.select().from(activityLog).where(eq(activityLog.action, 'delete')).all()[0]).toMatchObject({ entity: 'fund_payment', entityId: p1.id, studentId: an!.id });
    expect((await t.request(`/api/fund/payments/${p1.id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('ma trận học sinh × khoản thu đang hoạt động: chỉ học sinh active, totalDue bỏ khoản miễn, totalPaid', async () => {
    const t = await appWithStudents();
    const [an, binh, cuc, dung] = t.students;
    const quy = await createItem(t, t.classId);
    const bh = await createItem(t, t.classId, { name: 'Bảo hiểm', kind: 'bao_hiem', amount: 680000 });
    await createItem(t, t.classId, { name: 'Ẩn', isActive: false, amount: 999 });
    await pay(t, quy.id, { studentId: an!.id, amount: 150000 });
    await pay(t, quy.id, { studentId: binh!.id, amount: 0, exempt: true });
    await pay(t, bh.id, { studentId: binh!.id, amount: 680000 });
    await pay(t, bh.id, { studentId: cuc!.id, amount: 300000 });
    // Dũng chuyển trường → không còn trong ma trận
    expect((await t.request(`/api/students/${dung!.id}`, jsonInit('PUT', { status: 'transferred_out', leftAt: '2026-10-01' }))).status).toBe(200);

    const rows = await json<FundStudentRow[]>(await t.request(`/api/classes/${t.classId}/fund/students`));
    expect(rows.map((r) => r.studentName)).toEqual(['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Thị Cúc']);
    for (const r of rows) expect(Object.keys(r.items).sort()).toEqual([String(quy.id), String(bh.id)].sort());
    const [rAn, rBinh, rCuc] = rows;
    expect(rAn).toMatchObject({ studentCode: an!.code, totalDue: 830000, totalPaid: 150000 });
    expect(rAn!.items[String(quy.id)]).toMatchObject({ status: 'du', paid: 150000 });
    expect(rAn!.items[String(bh.id)]).toMatchObject({ status: 'chua', paid: 0 });
    expect(rBinh).toMatchObject({ totalDue: 680000, totalPaid: 680000 });
    expect(rBinh!.items[String(quy.id)]).toMatchObject({ status: 'mien', amountDue: 0 });
    expect(rCuc).toMatchObject({ totalDue: 830000, totalPaid: 300000 });
    expect(rCuc!.items[String(bh.id)]).toMatchObject({ status: 'thieu', paid: 300000, amountDue: 680000 });
  });
});

describe('API quỹ lớp – sổ quỹ', () => {
  it('giao dịch thủ công: tạo/sửa/xoá, lọc from/to/type/category, 400 học sinh lạ, 409 linked_payment', async () => {
    const t = await appWithStudents();
    const [an] = t.students;
    const quy = await createItem(t, t.classId);
    const p = await pay(t, quy.id, { studentId: an!.id, amount: 150000, paidAt: '2026-09-15' });

    const created = await json<FundTransaction>(
      await t.request(`/api/classes/${t.classId}/fund/transactions`, jsonInit('POST', { date: '2026-10-03', type: 'chi', category: 'chi_tham_hoi', amount: 200000, description: 'Thăm hỏi', studentId: an!.id })),
    );
    expect(created).toMatchObject({ studentId: an!.id, category: 'chi_tham_hoi', receiptNote: '' });
    const other = await createTestClass(t.app, { name: '7B' });
    const foreign = await createTestStudent(t.app, other.id, { fullName: 'Lạ' });
    expect(
      (await t.request(`/api/classes/${t.classId}/fund/transactions`, jsonInit('POST', { date: '2026-10-03', type: 'chi', amount: 1, studentId: foreign.id }))).status,
    ).toBe(400);
    expect((await t.request(`/api/classes/${t.classId}/fund/transactions`, jsonInit('POST', { date: '2026-10-03', type: 'xxx', amount: 1 }))).status).toBe(400);

    const upd = await t.request(`/api/fund/transactions/${created.id}`, jsonInit('PUT', { amount: 250000, receiptNote: 'HĐ 12' }));
    expect(upd.status).toBe(200);
    expect(await json<FundTransaction>(upd)).toMatchObject({ amount: 250000, receiptNote: 'HĐ 12', description: 'Thăm hỏi', date: '2026-10-03' });

    const all = await json<FundTransaction[]>(await t.request(`/api/classes/${t.classId}/fund/transactions`));
    expect(all.map((x) => x.date)).toEqual(['2026-10-03', '2026-09-15']);
    expect(await json<FundTransaction[]>(await t.request(`/api/classes/${t.classId}/fund/transactions?type=chi`))).toHaveLength(1);
    expect(await json<FundTransaction[]>(await t.request(`/api/classes/${t.classId}/fund/transactions?from=2026-10-01&to=2026-10-31`))).toHaveLength(1);
    expect(await json<FundTransaction[]>(await t.request(`/api/classes/${t.classId}/fund/transactions?to=2026-09-30`))).toHaveLength(1);
    expect(await json<FundTransaction[]>(await t.request(`/api/classes/${t.classId}/fund/transactions?category=thu_quy_lop`))).toHaveLength(1);
    expect((await t.request(`/api/classes/${t.classId}/fund/transactions?type=abc`)).status).toBe(400);
    expect((await t.request(`/api/classes/${t.classId}/fund/transactions?from=2026-13-01`)).status).toBe(400);

    // giao dịch tự sinh từ nộp tiền → 409 linked_payment
    const linked = all.find((x) => x.paymentId === p.id)!;
    const putLinked = await t.request(`/api/fund/transactions/${linked.id}`, jsonInit('PUT', { amount: 1 }));
    expect(putLinked.status).toBe(409);
    const err = await json<ApiErrorBody>(putLinked);
    expect(err.error.code).toBe('linked_payment');
    expect(err.error.details).toMatchObject({ transactionId: linked.id, paymentId: p.id });
    const delLinked = await t.request(`/api/fund/transactions/${linked.id}`, { method: 'DELETE' });
    expect(delLinked.status).toBe(409);
    expect((await json<ApiErrorBody>(delLinked)).error.code).toBe('linked_payment');
    expect(t.ctx.db.select().from(fundTransactions).where(eq(fundTransactions.id, linked.id)).all()).toHaveLength(1);

    const del = await t.request(`/api/fund/transactions/${created.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await json<FundTransaction[]>(await t.request(`/api/classes/${t.classId}/fund/transactions`))).toHaveLength(1);
    expect((await t.request(`/api/fund/transactions/${created.id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('export.xlsx: 3 sheet SoQuy/KhoanThu/TongHop, số dư luỹ kế, ma trận, tên tệp', async () => {
    const t = await appWithStudents();
    const [an, binh] = t.students;
    const quy = await createItem(t, t.classId);
    await pay(t, quy.id, { studentId: an!.id, amount: 150000, paidAt: '2026-09-10' });
    await pay(t, quy.id, { studentId: binh!.id, amount: 100000, paidAt: '2026-09-12' });
    await t.request(`/api/classes/${t.classId}/fund/transactions`, jsonInit('POST', { date: '2026-09-20', type: 'chi', category: 'chi_van_phong_pham', amount: 80000, description: 'In ấn' }));

    const res = await t.request(`/api/classes/${t.classId}/fund/export.xlsx`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(XLSX_MIME);
    expect(res.headers.get('content-disposition')).toContain('QuyLop_7A_2026-2027.xlsx');
    const wb = await loadXlsx(res);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['SoQuy', 'KhoanThu', 'TongHop']);

    const ledger = wb.getWorksheet('SoQuy')!;
    expect(rowStrings(ledger, 3)).toEqual(['STT', 'Ngày', 'Loại', 'Danh mục', 'Nội dung', 'Thu', 'Chi', 'Số dư luỹ kế']);
    expect(ledger.getCell(4, 3).value).toBe('Thu');
    expect(ledger.getCell(4, 4).value).toBe('Thu quỹ lớp');
    expect(ledger.getCell(4, 6).value).toBe(150000);
    expect(ledger.getCell(4, 6).numFmt).toBe('#,##0');
    expect(ledger.getCell(4, 8).value).toBe(150000);
    expect(ledger.getCell(5, 8).value).toBe(250000);
    expect(ledger.getCell(6, 3).value).toBe('Chi');
    expect(ledger.getCell(6, 7).value).toBe(80000);
    expect(ledger.getCell(6, 8).value).toBe(170000);
    expect(ledger.getCell(7, 8).value).toBe(170000); // dòng tổng cộng

    const matrix = wb.getWorksheet('KhoanThu')!;
    const header = rowStrings(matrix, 3);
    expect(header.slice(0, 3)).toEqual(['STT', 'Mã', 'Họ tên']);
    expect(header[3]).toContain('Quỹ lớp HK1');
    expect(header[4]).toBe('Trạng thái');
    expect(header.slice(-2)).toEqual(['Tổng phải nộp', 'Tổng đã nộp']);
    expect(matrix.getCell(4, 3).value).toBe('Nguyễn Văn An');
    expect(matrix.getCell(4, 4).value).toBe(150000);
    expect(matrix.getCell(4, 5).value).toBe('Đã nộp đủ');
    expect(matrix.getCell(5, 5).value).toBe('Nộp thiếu');
    expect(matrix.getCell(6, 5).value).toBe('Chưa nộp');
    expect(matrix.getCell(4, 6).value).toBe(150000);
    expect(matrix.getCell(4, 7).value).toBe(150000);
    expect(matrix.getCell(5, 7).numFmt).toBe('#,##0');

    const tong = wb.getWorksheet('TongHop')!;
    expect(tong.getCell(4, 1).value).toBe('Số dư hiện tại');
    expect(tong.getCell(4, 2).value).toBe(170000);
    expect(tong.getCell(5, 2).value).toBe(250000);
    expect(tong.getCell(6, 2).value).toBe(80000);
    const texts: string[] = [];
    tong.eachRow((row) => row.eachCell((cell) => texts.push(String(cell.value ?? ''))));
    expect(texts).toEqual(expect.arrayContaining(['THEO DANH MỤC', 'THEO THÁNG', 'Thu quỹ lớp', 'Chi văn phòng phẩm, trang trí lớp', '09/2026', '10/2026', 'Quỹ lớp HK1']));
  });

  it('public-statement: tổng thu/chi, "Số dư", khoản chi lớn, dòng kết GVCN; from > to → 400', async () => {
    const t = await appWithStudents();
    const [an, binh] = t.students;
    const quy = await createItem(t, t.classId);
    await pay(t, quy.id, { studentId: an!.id, amount: 150000, paidAt: '2026-09-10' });
    await pay(t, quy.id, { studentId: binh!.id, amount: 150000, paidAt: '2026-10-02' });
    await t.request(`/api/classes/${t.classId}/fund/transactions`, jsonInit('POST', { date: '2026-10-05', type: 'chi', category: 'chi_khen_thuong', amount: 120000, description: 'Khen thưởng tháng 9' }));
    await t.request(`/api/classes/${t.classId}/fund/transactions`, jsonInit('POST', { date: '2026-10-06', type: 'chi', category: 'chi_tham_hoi', amount: 50000, description: '' }));

    const res = await t.request(`/api/classes/${t.classId}/fund/public-statement`);
    expect(res.status).toBe(200);
    const body = await json<{ text: string; from: string; to: string }>(res);
    expect(body.from).toBe('2026-09-05');
    expect(body.to).toBe(TODAY);
    const { text } = body;
    expect(text).toContain('CÔNG KHAI QUỸ LỚP 7A');
    expect(text).toContain('Số dư');
    expect(text).toContain('Tổng thu: 300.000 ₫');
    expect(text).toContain('Tổng chi: 170.000 ₫');
    expect(text).toContain('Số dư cuối kì: 130.000 ₫');
    expect(text).toContain('- Quỹ lớp HK1: 300.000 ₫ (2 lượt nộp)');
    expect(text).toContain('1. 05/10/2026 – Khen thưởng tháng 9: 120.000 ₫');
    expect(text).toContain('2. 06/10/2026 – Chi thăm hỏi: 50.000 ₫');
    expect(text.trim().endsWith('GVCN Cô Giáo – minh bạch quỹ lớp.')).toBe(true);

    // chỉ tháng 10: số dư đầu kì = 150.000
    const oct = await json<{ text: string }>(await t.request(`/api/classes/${t.classId}/fund/public-statement?from=2026-10-01&to=2026-10-31`));
    expect(oct.text).toContain('Số dư đầu kì: 150.000 ₫');
    expect(oct.text).toContain('Tổng thu: 150.000 ₫');
    expect(oct.text).toContain('Số dư cuối kì: 130.000 ₫');
    expect((await t.request(`/api/classes/${t.classId}/fund/public-statement?from=2026-10-31&to=2026-10-01`)).status).toBe(400);
  });
});

describe('Dữ liệu mẫu quỹ lớp', () => {
  it('seedDatabase chạy không lỗi; 3 khoản thu; nộp tiền đa dạng; summary balance > 0; tái lập theo hạt', async () => {
    const t = makeTestApp();
    t.ctx.now = () => new Date(`${TODAY}T08:00:00Z`);
    const r = seedDatabase(t.ctx.db, { today: TODAY });
    expect(r.skipped).toBe(false);

    const items = await json<FundItem[]>(await t.request(`/api/classes/${r.classId}/fund/items`));
    expect(items.map((i) => i.kind)).toEqual(['quy_lop', 'bao_hiem', 'dong_phuc']);
    expect(items[0]).toMatchObject({ name: 'Quỹ lớp HK1', amount: 150000, dueDate: '2026-09-30', semester: 1 });
    expect(items[2]).toMatchObject({ amount: 220000, dueDate: '2026-11-15' });

    const s = await json<FundSummary>(await t.request(`/api/classes/${r.classId}/fund/summary`));
    expect(s.balance).toBeGreaterThan(0);
    expect(s.balance).toBe(s.totalThu - s.totalChi);
    expect(s.items).toHaveLength(3);
    const quy = s.items[0]!;
    expect(quy.exemptCount).toBe(2);
    expect(quy.unpaidCount).toBe(3);
    expect(quy.partialCount).toBe(0);
    expect(quy.paidCount).toBeGreaterThanOrEqual(25);
    expect(s.items[1]!.paidCount).toBeGreaterThanOrEqual(25);
    expect(s.items[2]!.unpaidCount).toBeGreaterThan(s.items[2]!.paidCount);
    const chi = s.byCategory.filter((c) => c.type === 'chi');
    expect(chi.reduce((n, c) => n + c.count, 0)).toBeGreaterThanOrEqual(6);
    expect(chi.map((c) => c.category)).toEqual(expect.arrayContaining(['chi_van_phong_pham', 'chi_khen_thuong', 'chi_tham_hoi', 'chi_nop_truong']));
    expect(s.byMonth.map((m) => m.month)).toEqual(['2026-09', '2026-10']);

    // học sinh nộp 2 lần (100k + 50k) → đủ
    const st = await json<FundItemStatus>(await t.request(`/api/fund/items/${quy.item.id}/status`));
    expect(st.students.filter((x) => x.payments.length === 2 && x.status === 'du').length).toBeGreaterThanOrEqual(2);
    // học sinh đã chuyển trường vẫn xuất hiện trong trạng thái khoản thu vì đã nộp, nhưng không có trong ma trận
    const matrix = await json<FundStudentRow[]>(await t.request(`/api/classes/${r.classId}/fund/students`));
    expect(matrix).toHaveLength(35);
    expect(st.students.length).toBeGreaterThanOrEqual(35);

    const txs = await json<FundTransaction[]>(await t.request(`/api/classes/${r.classId}/fund/transactions`));
    expect(txs.every((x) => x.date <= TODAY && x.date >= '2026-09-01' && x.createdBy === 'Nguyễn Thị Hương')).toBe(true);
    expect(txs.filter((x) => x.type === 'thu').every((x) => x.paymentId !== null)).toBe(true);
    expect(txs.find((x) => x.category === 'chi_nop_truong')!.amount % 680000).toBe(0);

    const xlsx = await t.request(`/api/classes/${r.classId}/fund/export.xlsx`);
    expect(xlsx.status).toBe(200);
    expect((await loadXlsx(xlsx)).worksheets.map((w) => w.name)).toEqual(['SoQuy', 'KhoanThu', 'TongHop']);
    const stmt = await json<{ text: string }>(await t.request(`/api/classes/${r.classId}/fund/public-statement`));
    expect(stmt.text).toContain('Số dư');
    expect(stmt.text).toContain('Nguyễn Thị Hương');

    // tái lập: cùng hạt → cùng dữ liệu
    const t2 = makeTestApp();
    const r2 = seedDatabase(t2.ctx.db, { today: TODAY });
    const a = t.ctx.db.select().from(fundPayments).all().map((p) => [p.studentId, p.itemId, p.amount, p.paidAt, p.exempt]);
    const b = t2.ctx.db.select().from(fundPayments).all().map((p) => [p.studentId, p.itemId, p.amount, p.paidAt, p.exempt]);
    expect(r2.classId).toBe(r.classId);
    expect(a).toEqual(b);
  });
});
