/**
 * Quỹ lớp & chi phí (docs/DESIGN.md mục 9.2): khoản thu, nộp tiền, sổ quỹ thu/chi.
 * - Nộp tiền → tự sinh giao dịch `thu` liên kết `paymentId` (xoá nộp tiền → xoá giao dịch).
 * - Trạng thái học sinh với khoản thu: mien / du / thieu / chua.
 * - Tổng quan (số dư, theo danh mục, theo tháng), ma trận học sinh × khoản thu, nội dung công khai quỹ.
 */
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { AppContext } from '../context';
import { fundItems, fundPayments, fundTransactions, students } from '../db/schema';
import type { DbOrTx } from '../lib/db';
import { HttpError, badRequest, notFound } from '../lib/errors';
import { todayVN } from '../lib/util';
import type { z } from 'zod';
import type { fundItemInputSchema, fundPaymentInputSchema, fundTransactionInputSchema } from '../../shared/schemas';
import type {
  FundItem,
  FundItemKind,
  FundItemStatus,
  FundPayment,
  FundPaymentStatus,
  FundStudentItemStatus,
  FundStudentRow,
  FundSummary,
  FundTransaction,
  FundTransactionType,
} from '../../shared/types';
import { FUND_CATEGORY_LABEL, formatVND } from '../../shared/labels';
import { formatDateVN } from '../../shared/dates';
import { logActivity } from './activity';
import { requireClassRow } from './classes';
import type { ClassRow, StudentRow } from './mappers';
import { sortStudentRows } from './students';

export type FundItemInput = z.infer<typeof fundItemInputSchema>;
export type FundPaymentInput = z.infer<typeof fundPaymentInputSchema>;
export type FundTransactionInput = z.infer<typeof fundTransactionInputSchema>;

export type FundItemRow = typeof fundItems.$inferSelect;
export type FundPaymentRow = typeof fundPayments.$inferSelect;
export type FundTransactionRow = typeof fundTransactions.$inferSelect;

// ---------- Mappers ----------

export function toFundItem(r: FundItemRow): FundItem {
  return {
    id: r.id,
    classId: r.classId,
    name: r.name,
    kind: r.kind,
    amount: r.amount,
    dueDate: r.dueDate,
    semester: r.semester === 2 ? 2 : r.semester === 1 ? 1 : null,
    description: r.description,
    isActive: r.isActive,
    createdAt: r.createdAt,
  };
}

export function toFundPayment(r: FundPaymentRow): FundPayment {
  return {
    id: r.id,
    itemId: r.itemId,
    studentId: r.studentId,
    amount: r.amount,
    paidAt: r.paidAt,
    method: r.method,
    exempt: r.exempt,
    note: r.note,
    createdAt: r.createdAt,
  };
}

export function toFundTransaction(r: FundTransactionRow): FundTransaction {
  return {
    id: r.id,
    classId: r.classId,
    date: r.date,
    type: r.type,
    category: r.category,
    amount: r.amount,
    description: r.description,
    paymentId: r.paymentId,
    studentId: r.studentId,
    receiptNote: r.receiptNote,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
  };
}

// ---------- Quy ước ----------

/** Danh mục giao dịch thu tự sinh theo loại khoản thu */
export function categoryForKind(kind: FundItemKind): string {
  if (kind === 'quy_lop') return 'thu_quy_lop';
  if (kind === 'bao_hiem' || kind === 'dong_phuc' || kind === 'hoc_pham') return 'thu_ho';
  return 'thu_khac';
}

/** Nội dung giao dịch thu tự sinh: "Nộp Quỹ lớp HK1 – Nguyễn Văn A" */
export function paymentDescription(itemName: string, studentName: string): string {
  return `Nộp ${itemName} – ${studentName}`;
}

export function categoryLabel(category: string): string {
  return FUND_CATEGORY_LABEL[category] ?? category;
}

/** Lỗi 409 khi sửa/xoá giao dịch tự sinh từ nộp tiền */
export const linkedPaymentError = (tx: FundTransactionRow) =>
  new HttpError(409, 'linked_payment', 'Giao dịch tự sinh từ nộp tiền – hãy sửa/xoá lần nộp tiền tương ứng', {
    transactionId: tx.id,
    paymentId: tx.paymentId,
  });

// ---------- Truy vấn cơ bản ----------

export function getFundItemRow(db: DbOrTx, id: number): FundItemRow | undefined {
  return db.select().from(fundItems).where(eq(fundItems.id, id)).get();
}

export function requireFundItemRow(db: DbOrTx, id: number): FundItemRow {
  const row = getFundItemRow(db, id);
  if (!row) throw notFound('Khoản thu');
  return row;
}

export function requireFundPaymentRow(db: DbOrTx, id: number): FundPaymentRow {
  const row = db.select().from(fundPayments).where(eq(fundPayments.id, id)).get();
  if (!row) throw notFound('Lần nộp tiền');
  return row;
}

export function requireFundTransactionRow(db: DbOrTx, id: number): FundTransactionRow {
  const row = db.select().from(fundTransactions).where(eq(fundTransactions.id, id)).get();
  if (!row) throw notFound('Giao dịch');
  return row;
}

export function listFundItemRows(db: DbOrTx, classId: number, includeInactive = false): FundItemRow[] {
  const where = includeInactive ? eq(fundItems.classId, classId) : and(eq(fundItems.classId, classId), eq(fundItems.isActive, true));
  return db.select().from(fundItems).where(where).orderBy(asc(fundItems.id)).all();
}

export function listFundItems(db: DbOrTx, classId: number, includeInactive = false): FundItem[] {
  return listFundItemRows(db, classId, includeInactive).map(toFundItem);
}

/** Học sinh thuộc lớp (400 nếu không) */
export function requireStudentInClass(db: DbOrTx, classId: number, studentId: number): StudentRow {
  const row = db.select().from(students).where(eq(students.id, studentId)).get();
  if (!row || row.classId !== classId) throw badRequest('Học sinh không thuộc lớp này', { studentId });
  return row;
}

/** Nhiều học sinh thuộc lớp (400 kèm danh sách id lạ) */
export function requireStudentsInClass(db: DbOrTx, classId: number, ids: ReadonlyArray<number>): Map<number, StudentRow> {
  const unique = [...new Set(ids)];
  const map = new Map<number, StudentRow>();
  if (unique.length === 0) return map;
  const rows = db
    .select()
    .from(students)
    .where(and(eq(students.classId, classId), inArray(students.id, unique)))
    .all();
  for (const r of rows) map.set(r.id, r);
  const foreign = unique.filter((id) => !map.has(id));
  if (foreign.length) throw badRequest('Có học sinh không thuộc lớp này', { studentIds: foreign });
  return map;
}

function paymentsOfItems(db: DbOrTx, itemIds: ReadonlyArray<number>): FundPaymentRow[] {
  if (itemIds.length === 0) return [];
  return db
    .select()
    .from(fundPayments)
    .where(inArray(fundPayments.itemId, [...itemIds]))
    .orderBy(asc(fundPayments.paidAt), asc(fundPayments.id))
    .all();
}

/** Nhóm nộp tiền theo (studentId → itemId → payments) */
function groupPayments(rows: ReadonlyArray<FundPaymentRow>): Map<number, Map<number, FundPaymentRow[]>> {
  const byStudent = new Map<number, Map<number, FundPaymentRow[]>>();
  for (const p of rows) {
    let byItem = byStudent.get(p.studentId);
    if (!byItem) {
      byItem = new Map();
      byStudent.set(p.studentId, byItem);
    }
    const list = byItem.get(p.itemId);
    if (list) list.push(p);
    else byItem.set(p.itemId, [p]);
  }
  return byStudent;
}

// ---------- Trạng thái ----------

/** Trạng thái một học sinh với một khoản thu (mien nếu có payment exempt; du/thieu/chua theo Σpaid so với amount) */
export function studentItemStatus(item: Pick<FundItemRow, 'id' | 'amount'>, payments: ReadonlyArray<FundPaymentRow>): FundStudentItemStatus {
  const exempt = payments.some((p) => p.exempt);
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  const amountDue = exempt ? 0 : item.amount;
  let status: FundPaymentStatus;
  if (exempt) status = 'mien';
  else if (paid <= 0) status = 'chua';
  else if (paid >= item.amount) status = 'du';
  else status = 'thieu';
  return { itemId: item.id, amountDue, paid, status, payments: payments.map(toFundPayment) };
}

function emptyCounts(): Pick<FundItemStatus, 'expectedTotal' | 'collected' | 'paidCount' | 'partialCount' | 'unpaidCount' | 'exemptCount'> {
  return { expectedTotal: 0, collected: 0, paidCount: 0, partialCount: 0, unpaidCount: 0, exemptCount: 0 };
}

function accumulate(acc: ReturnType<typeof emptyCounts>, st: FundStudentItemStatus): void {
  acc.expectedTotal += st.amountDue;
  acc.collected += st.paid;
  if (st.status === 'du') acc.paidCount += 1;
  else if (st.status === 'thieu') acc.partialCount += 1;
  else if (st.status === 'chua') acc.unpaidCount += 1;
  else acc.exemptCount += 1;
}

/**
 * Trạng thái một khoản thu: học sinh đang học của lớp + học sinh đã có nộp tiền dù không còn active.
 * Thứ tự học sinh theo sortStudentRows.
 */
export function itemStatus(db: DbOrTx, item: FundItemRow): FundItemStatus {
  const payments = paymentsOfItems(db, [item.id]);
  const grouped = groupPayments(payments);
  const studentRows = sortStudentRows(
    db
      .select()
      .from(students)
      .where(eq(students.classId, item.classId))
      .all()
      .filter((s) => s.status === 'active' || grouped.has(s.id)),
  );
  const acc = emptyCounts();
  const list: FundItemStatus['students'] = [];
  for (const s of studentRows) {
    const st = studentItemStatus(item, grouped.get(s.id)?.get(item.id) ?? []);
    accumulate(acc, st);
    list.push({ studentId: s.id, studentName: s.fullName, ...st });
  }
  return { item: toFundItem(item), ...acc, students: list };
}

/** Ma trận học sinh đang học × khoản thu đang hoạt động */
export function studentMatrix(db: DbOrTx, classId: number): FundStudentRow[] {
  const items = listFundItemRows(db, classId, false);
  const grouped = groupPayments(paymentsOfItems(db, items.map((i) => i.id)));
  const studentRows = sortStudentRows(
    db
      .select()
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.status, 'active')))
      .all(),
  );
  return studentRows.map((s) => {
    const byItem = grouped.get(s.id);
    const rec: Record<string, FundStudentItemStatus> = {};
    let totalDue = 0;
    let totalPaid = 0;
    for (const item of items) {
      const st = studentItemStatus(item, byItem?.get(item.id) ?? []);
      rec[String(item.id)] = st;
      totalDue += st.amountDue;
      totalPaid += st.paid;
    }
    return { studentId: s.id, studentCode: s.code, studentName: s.fullName, items: rec, totalDue, totalPaid };
  });
}

// ---------- Sổ quỹ ----------

export interface TransactionFilters {
  from?: string;
  to?: string;
  type?: FundTransactionType;
  category?: string;
}

/** Giao dịch của lớp, ngày giảm dần (id giảm dần khi cùng ngày) */
export function listTransactionRows(db: DbOrTx, classId: number, f: TransactionFilters = {}): FundTransactionRow[] {
  const conds = [eq(fundTransactions.classId, classId)];
  if (f.from) conds.push(gte(fundTransactions.date, f.from));
  if (f.to) conds.push(lte(fundTransactions.date, f.to));
  if (f.type) conds.push(eq(fundTransactions.type, f.type));
  if (f.category) conds.push(eq(fundTransactions.category, f.category));
  return db
    .select()
    .from(fundTransactions)
    .where(and(...conds))
    .orderBy(desc(fundTransactions.date), desc(fundTransactions.id))
    .all();
}

export function listTransactions(db: DbOrTx, classId: number, f: TransactionFilters = {}): FundTransaction[] {
  return listTransactionRows(db, classId, f).map(toFundTransaction);
}

function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** Danh sách tháng 'YYYY-MM' từ `from` tới `to` (bao gồm cả hai đầu) */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.slice(0, 7).split('-').map(Number) as [number, number];
  const end = to.slice(0, 7);
  for (let i = 0; i < 120; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    out.push(key);
    if (key >= end) break;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** Tổng quan quỹ: số dư, theo danh mục, theo tháng (hk1Start..hôm nay), các khoản thu đang hoạt động, 10 giao dịch gần nhất */
export function fundSummary(ctx: AppContext, classId: number): FundSummary {
  const cls = requireClassRow(ctx.db, classId);
  const txs = listTransactionRows(ctx.db, classId);
  let totalThu = 0;
  let totalChi = 0;
  const byCat = new Map<string, FundSummary['byCategory'][number]>();
  const today = todayVN(ctx.now());
  const byMonth = new Map<string, { month: string; thu: number; chi: number }>();
  for (const month of monthsBetween(cls.hk1Start, today < cls.hk1Start ? cls.hk1Start : today)) byMonth.set(month, { month, thu: 0, chi: 0 });
  for (const t of txs) {
    if (t.type === 'thu') totalThu += t.amount;
    else totalChi += t.amount;
    const key = `${t.type}:${t.category}`;
    const cat = byCat.get(key) ?? { category: t.category, type: t.type, amount: 0, count: 0 };
    cat.amount += t.amount;
    cat.count += 1;
    byCat.set(key, cat);
    const mk = monthOf(t.date);
    const mo = byMonth.get(mk) ?? { month: mk, thu: 0, chi: 0 };
    if (t.type === 'thu') mo.thu += t.amount;
    else mo.chi += t.amount;
    byMonth.set(mk, mo);
  }
  const byCategory = [...byCat.values()].sort((a, b) => (a.type === b.type ? b.amount - a.amount : a.type === 'thu' ? -1 : 1));
  const items = listFundItemRows(ctx.db, classId, false).map((item) => {
    const { students: _students, ...rest } = itemStatus(ctx.db, item);
    return rest;
  });
  return {
    balance: totalThu - totalChi,
    totalThu,
    totalChi,
    byCategory,
    byMonth: [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)),
    items,
    recentTransactions: txs.slice(0, 10).map(toFundTransaction),
  };
}

// ---------- Khoản thu ----------

export function insertFundItem(db: DbOrTx, classId: number, input: FundItemInput): FundItemRow {
  return db
    .insert(fundItems)
    .values({ ...input, classId })
    .returning()
    .get();
}

export function updateFundItem(db: DbOrTx, existing: FundItemRow, input: Partial<FundItemInput>): FundItemRow {
  db.update(fundItems).set(input).where(eq(fundItems.id, existing.id)).run();
  return requireFundItemRow(db, existing.id);
}

export function countPaymentsOfItem(db: DbOrTx, itemId: number): number {
  return db.select({ id: fundPayments.id }).from(fundPayments).where(eq(fundPayments.itemId, itemId)).all().length;
}

/** Xoá khoản thu; đã có nộp tiền → 409 `has_payments` trừ khi `force` (xoá kèm nộp tiền + giao dịch liên kết) */
export function deleteFundItem(ctx: AppContext, item: FundItemRow, force: boolean): { deletedPayments: number } {
  return ctx.db.transaction((tx) => {
    const payments = tx.select({ id: fundPayments.id }).from(fundPayments).where(eq(fundPayments.itemId, item.id)).all();
    if (payments.length > 0 && !force) {
      throw new HttpError(409, 'has_payments', 'Khoản thu đã có nộp tiền – thêm ?force=1 để xoá kèm', {
        itemId: item.id,
        payments: payments.length,
      });
    }
    if (payments.length > 0) {
      tx.delete(fundTransactions)
        .where(inArray(fundTransactions.paymentId, payments.map((p) => p.id)))
        .run();
    }
    tx.delete(fundItems).where(eq(fundItems.id, item.id)).run();
    return { deletedPayments: payments.length };
  });
}

// ---------- Nộp tiền ----------

function insertPaymentWithTransaction(
  tx: DbOrTx,
  cls: ClassRow,
  item: FundItemRow,
  student: StudentRow,
  input: Omit<FundPaymentInput, 'studentId'>,
): { payment: FundPaymentRow; transaction: FundTransactionRow | null } {
  const payment = tx
    .insert(fundPayments)
    .values({
      itemId: item.id,
      studentId: student.id,
      amount: input.amount,
      paidAt: input.paidAt,
      method: input.method,
      exempt: input.exempt,
      note: input.note,
    })
    .returning()
    .get();
  let transaction: FundTransactionRow | null = null;
  if (input.amount > 0) {
    transaction = tx
      .insert(fundTransactions)
      .values({
        classId: cls.id,
        date: input.paidAt,
        type: 'thu',
        category: categoryForKind(item.kind),
        amount: input.amount,
        description: paymentDescription(item.name, student.fullName),
        paymentId: payment.id,
        studentId: student.id,
        receiptNote: input.note,
        createdBy: cls.teacherName,
      })
      .returning()
      .get();
  }
  return { payment, transaction };
}

function logPayment(ctx: AppContext, cls: ClassRow, item: FundItemRow, student: StudentRow, payment: FundPaymentRow, transaction: FundTransactionRow | null): void {
  const prefix = payment.exempt && payment.amount === 0 ? 'Miễn nộp' : `Nộp ${formatVND(payment.amount)}`;
  logActivity(ctx, {
    action: 'create',
    entity: 'fund_payment',
    entityId: payment.id,
    classId: cls.id,
    studentId: student.id,
    summary: `${prefix} – ${item.name} – ${student.fullName}`,
    details: {
      itemId: item.id,
      amount: payment.amount,
      method: payment.method,
      exempt: payment.exempt,
      paidAt: payment.paidAt,
      transactionId: transaction?.id ?? null,
    },
  });
}

/**
 * Ghi nhận một lần nộp tiền (trong transaction): payment + giao dịch thu liên kết (amount > 0) + activity_log.
 * Học sinh phải thuộc lớp của khoản thu (400).
 */
export function recordPayment(ctx: AppContext, item: FundItemRow, input: FundPaymentInput): FundPaymentRow {
  return recordPayments(ctx, item, [input.studentId], input)[0]!;
}

/** Ghi nhận nộp tiền cho nhiều học sinh cùng nội dung (một transaction) */
export function recordPayments(ctx: AppContext, item: FundItemRow, studentIds: ReadonlyArray<number>, input: Omit<FundPaymentInput, 'studentId'>): FundPaymentRow[] {
  const cls = requireClassRow(ctx.db, item.classId);
  const studentMap = requireStudentsInClass(ctx.db, cls.id, studentIds);
  const unique = [...new Set(studentIds)];
  return ctx.db.transaction((tx) => {
    const out: FundPaymentRow[] = [];
    for (const sid of unique) {
      const student = studentMap.get(sid)!;
      const { payment, transaction } = insertPaymentWithTransaction(tx, cls, item, student, input);
      logPayment(ctx, cls, item, student, payment, transaction);
      out.push(payment);
    }
    return out;
  });
}

/** Xoá lần nộp tiền kèm giao dịch thu liên kết */
export function deletePayment(ctx: AppContext, payment: FundPaymentRow): void {
  const item = requireFundItemRow(ctx.db, payment.itemId);
  const cls = requireClassRow(ctx.db, item.classId);
  const student = ctx.db.select().from(students).where(eq(students.id, payment.studentId)).get();
  ctx.db.transaction((tx) => {
    tx.delete(fundTransactions).where(eq(fundTransactions.paymentId, payment.id)).run();
    tx.delete(fundPayments).where(eq(fundPayments.id, payment.id)).run();
    logActivity(ctx, {
      action: 'delete',
      entity: 'fund_payment',
      entityId: payment.id,
      classId: cls.id,
      studentId: payment.studentId,
      summary: `Xoá nộp tiền ${formatVND(payment.amount)} – ${item.name} – ${student?.fullName ?? `#${payment.studentId}`}`,
      details: { itemId: item.id, amount: payment.amount, paidAt: payment.paidAt, exempt: payment.exempt },
    });
  });
}

// ---------- Giao dịch thủ công ----------

export function insertTransaction(db: DbOrTx, cls: ClassRow, input: FundTransactionInput): FundTransactionRow {
  return db
    .insert(fundTransactions)
    .values({ ...input, classId: cls.id, paymentId: null, createdBy: cls.teacherName })
    .returning()
    .get();
}

export function updateTransaction(db: DbOrTx, existing: FundTransactionRow, input: Partial<FundTransactionInput>): FundTransactionRow {
  if (existing.paymentId !== null) throw linkedPaymentError(existing);
  db.update(fundTransactions).set(input).where(eq(fundTransactions.id, existing.id)).run();
  return requireFundTransactionRow(db, existing.id);
}

export function deleteTransaction(db: DbOrTx, existing: FundTransactionRow): void {
  if (existing.paymentId !== null) throw linkedPaymentError(existing);
  db.delete(fundTransactions).where(eq(fundTransactions.id, existing.id)).run();
}

// ---------- Công khai quỹ ----------

/**
 * Nội dung công khai quỹ lớp (tiếng Việt, để gửi Zalo bằng mẫu `thong_bao_chung`):
 * số dư đầu kì, tổng thu/chi trong kì, số dư cuối kì, các khoản thu theo khoản thu, tối đa 10 khoản chi lớn nhất.
 */
export function publicStatement(ctx: AppContext, classId: number, from: string, to: string): string {
  const cls = requireClassRow(ctx.db, classId);
  const all = listTransactionRows(ctx.db, classId);
  const before = all.filter((t) => t.date < from);
  const inRange = all.filter((t) => t.date >= from && t.date <= to);
  const sum = (rows: ReadonlyArray<FundTransactionRow>, type: FundTransactionType) =>
    rows.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
  const opening = sum(before, 'thu') - sum(before, 'chi');
  const thu = sum(inRange, 'thu');
  const chi = sum(inRange, 'chi');
  const closing = opening + thu - chi;

  // Thu theo khoản thu (giao dịch có paymentId → tên khoản; còn lại → nhãn danh mục)
  const paymentIds = inRange.filter((t) => t.paymentId !== null).map((t) => t.paymentId as number);
  const itemOfPayment = new Map<number, string>();
  if (paymentIds.length) {
    const rows = ctx.db
      .select({ paymentId: fundPayments.id, itemName: fundItems.name })
      .from(fundPayments)
      .innerJoin(fundItems, eq(fundItems.id, fundPayments.itemId))
      .where(inArray(fundPayments.id, paymentIds))
      .all();
    for (const r of rows) itemOfPayment.set(r.paymentId, r.itemName);
  }
  const thuGroups = new Map<string, { amount: number; count: number }>();
  for (const t of inRange) {
    if (t.type !== 'thu') continue;
    const name = (t.paymentId !== null && itemOfPayment.get(t.paymentId)) || categoryLabel(t.category);
    const g = thuGroups.get(name) ?? { amount: 0, count: 0 };
    g.amount += t.amount;
    g.count += 1;
    thuGroups.set(name, g);
  }
  const topChi = inRange
    .filter((t) => t.type === 'chi')
    .sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date))
    .slice(0, 10);

  const lines: string[] = [];
  lines.push(`CÔNG KHAI QUỸ LỚP ${cls.name} – NĂM HỌC ${cls.schoolYear}`);
  lines.push(`Kì báo cáo: ${formatDateVN(from)} – ${formatDateVN(to)}`);
  lines.push(`Số dư đầu kì: ${formatVND(opening)}`);
  lines.push(`Tổng thu: ${formatVND(thu)}`);
  lines.push(`Tổng chi: ${formatVND(chi)}`);
  lines.push(`Số dư cuối kì: ${formatVND(closing)}`);
  if (thuGroups.size) {
    lines.push('');
    lines.push('Các khoản thu:');
    for (const [name, g] of [...thuGroups.entries()].sort((a, b) => b[1].amount - a[1].amount)) {
      lines.push(`- ${name}: ${formatVND(g.amount)} (${g.count} lượt nộp)`);
    }
  }
  if (topChi.length) {
    lines.push('');
    lines.push(topChi.length < inRange.filter((t) => t.type === 'chi').length ? 'Các khoản chi lớn nhất:' : 'Các khoản chi:');
    topChi.forEach((t, i) => {
      const desc = t.description || categoryLabel(t.category);
      lines.push(`${i + 1}. ${formatDateVN(t.date)} – ${desc}: ${formatVND(t.amount)}`);
    });
  }
  lines.push('');
  lines.push(`GVCN ${cls.teacherName || ''}`.trimEnd() + ' – minh bạch quỹ lớp.');
  return lines.join('\n');
}
