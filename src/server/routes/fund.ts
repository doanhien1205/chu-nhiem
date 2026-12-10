/**
 * Route: quỹ lớp & chi phí – khoản thu, nộp tiền, sổ quỹ thu/chi, xuất Excel, công khai quỹ.
 * Xem docs/DESIGN.md mục 9.2.
 */
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import type { AppContext } from '../context';
import { dateStr, fundItemInputSchema, fundPaymentBulkSchema, fundPaymentInputSchema, fundTransactionInputSchema } from '../../shared/schemas';
import { badRequest, zodHook } from '../lib/errors';
import { todayVN } from '../lib/util';
import { idParam, partialInput, queryFlag } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { toClassInfo } from '../services/mappers';
import { workbookToBuffer, xlsxResponse } from '../services/excel';
import {
  deleteFundItem,
  deletePayment,
  deleteTransaction,
  fundSummary,
  insertFundItem,
  insertTransaction,
  itemStatus,
  listFundItems,
  listTransactions,
  publicStatement,
  recordPayment,
  recordPayments,
  requireFundItemRow,
  requireFundPaymentRow,
  requireFundTransactionRow,
  requireStudentInClass,
  studentMatrix,
  toFundItem,
  toFundPayment,
  toFundTransaction,
  updateFundItem,
  updateTransaction,
} from '../services/fund';
import { buildFundExport, fundExportFilename } from '../services/fundExcel';

const fundItemUpdateSchema = partialInput(fundItemInputSchema);
const fundTransactionUpdateSchema = partialInput(fundTransactionInputSchema);
const txTypeSchema = z.enum(['thu', 'chi']);

// ---------- Tiện ích đọc tham số ----------

/** Tham số ngày YYYY-MM-DD tuỳ chọn; sai định dạng → 400 */
function dateQuery(c: Context, name: string): string | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = dateStr.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} phải có dạng YYYY-MM-DD`, { [name]: v });
  return r.data;
}

/** Khoảng [from, to]; thiếu → mặc định; from > to → 400 */
function dateRangeQuery(c: Context, fallback: { from: string; to: string }): { from: string; to: string } {
  const from = dateQuery(c, 'from') ?? fallback.from;
  const to = dateQuery(c, 'to') ?? fallback.to;
  if (from > to) throw badRequest('Tham số from phải không lớn hơn to', { from, to });
  return { from, to };
}

/** Body JSON thô (để quyết định schema trước khi validate); body rỗng → {}; JSON hỏng → 400 */
async function readJsonBody(c: Context): Promise<unknown> {
  const text = await c.req.text();
  if (!text.trim()) return {};
  try {
    return (JSON.parse(text) as unknown) ?? {};
  } catch {
    throw badRequest('Nội dung JSON không hợp lệ');
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function fundRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  // ---------- Tổng quan ----------

  r.get('/classes/:classId/fund/summary', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(fundSummary(ctx, cls.id));
  });

  /** Ma trận học sinh đang học × khoản thu đang hoạt động */
  r.get('/classes/:classId/fund/students', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(studentMatrix(ctx.db, cls.id));
  });

  // ---------- Khoản thu ----------

  r.get('/classes/:classId/fund/items', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(listFundItems(ctx.db, cls.id, queryFlag(c, 'includeInactive')));
  });

  r.post('/classes/:classId/fund/items', zValidator('json', fundItemInputSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const row = ctx.db.transaction((tx) => insertFundItem(tx, cls.id, c.req.valid('json')));
    return c.json(toFundItem(row), 201);
  });

  r.put('/fund/items/:id', zValidator('json', fundItemUpdateSchema, zodHook), (c) => {
    const existing = requireFundItemRow(ctx.db, idParam(c, 'id', 'Khoản thu'));
    const row = ctx.db.transaction((tx) => updateFundItem(tx, existing, c.req.valid('json')));
    return c.json(toFundItem(row));
  });

  /** Đã có nộp tiền → 409 `has_payments`; `?force=1` xoá kèm nộp tiền và giao dịch thu liên kết */
  r.delete('/fund/items/:id', (c) => {
    const existing = requireFundItemRow(ctx.db, idParam(c, 'id', 'Khoản thu'));
    const result = deleteFundItem(ctx, existing, queryFlag(c, 'force'));
    return c.json({ ok: true, id: existing.id, ...result });
  });

  r.get('/fund/items/:id/status', (c) => {
    const existing = requireFundItemRow(ctx.db, idParam(c, 'id', 'Khoản thu'));
    return c.json(itemStatus(ctx.db, existing));
  });

  // ---------- Nộp tiền ----------

  /** Body có `studentIds` → ghi hàng loạt (FundPayment[]); ngược lại một học sinh (FundPayment). Tự sinh giao dịch thu. */
  r.post('/fund/items/:id/payments', async (c) => {
    const item = requireFundItemRow(ctx.db, idParam(c, 'id', 'Khoản thu'));
    const raw = await readJsonBody(c);
    if (isRecord(raw) && 'studentIds' in raw) {
      const { studentIds, ...input } = fundPaymentBulkSchema.parse(raw);
      const rows = recordPayments(ctx, item, studentIds, input);
      c.set('activityLogged', true); // service đã ghi nhật ký tường minh
      return c.json(rows.map(toFundPayment), 201);
    }
    const input = fundPaymentInputSchema.parse(raw);
    const row = recordPayment(ctx, item, input);
    c.set('activityLogged', true);
    return c.json(toFundPayment(row), 201);
  });

  /** Xoá lần nộp tiền kèm giao dịch thu liên kết */
  r.delete('/fund/payments/:id', (c) => {
    const existing = requireFundPaymentRow(ctx.db, idParam(c, 'id', 'Lần nộp tiền'));
    deletePayment(ctx, existing);
    c.set('activityLogged', true);
    return c.json({ ok: true, id: existing.id });
  });

  // ---------- Sổ quỹ ----------

  r.get('/classes/:classId/fund/transactions', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const typeRaw = c.req.query('type') || undefined;
    const type = typeRaw ? txTypeSchema.safeParse(typeRaw) : undefined;
    if (type && !type.success) throw badRequest('Tham số type phải là thu hoặc chi', { type: typeRaw });
    const from = dateQuery(c, 'from');
    const to = dateQuery(c, 'to');
    if (from && to && from > to) throw badRequest('Tham số from phải không lớn hơn to', { from, to });
    return c.json(listTransactions(ctx.db, cls.id, { from, to, type: type?.data, category: c.req.query('category')?.trim() || undefined }));
  });

  r.post('/classes/:classId/fund/transactions', zValidator('json', fundTransactionInputSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const input = c.req.valid('json');
    if (input.studentId !== null) requireStudentInClass(ctx.db, cls.id, input.studentId);
    const row = ctx.db.transaction((tx) => insertTransaction(tx, cls, input));
    return c.json(toFundTransaction(row), 201);
  });

  /** Giao dịch tự sinh từ nộp tiền → 409 `linked_payment` */
  r.put('/fund/transactions/:id', zValidator('json', fundTransactionUpdateSchema, zodHook), (c) => {
    const existing = requireFundTransactionRow(ctx.db, idParam(c, 'id', 'Giao dịch'));
    const input = c.req.valid('json');
    if (input.studentId !== undefined && input.studentId !== null) requireStudentInClass(ctx.db, existing.classId, input.studentId);
    const row = ctx.db.transaction((tx) => updateTransaction(tx, existing, input));
    return c.json(toFundTransaction(row));
  });

  r.delete('/fund/transactions/:id', (c) => {
    const existing = requireFundTransactionRow(ctx.db, idParam(c, 'id', 'Giao dịch'));
    deleteTransaction(ctx.db, existing);
    return c.json({ ok: true, id: existing.id });
  });

  // ---------- Xuất Excel & công khai ----------

  r.get('/classes/:classId/fund/export.xlsx', async (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const wb = buildFundExport({
      classInfo: toClassInfo(cls),
      transactions: listTransactions(ctx.db, cls.id),
      items: listFundItems(ctx.db, cls.id, false),
      matrix: studentMatrix(ctx.db, cls.id),
      summary: fundSummary(ctx, cls.id),
    });
    return xlsxResponse(c, await workbookToBuffer(wb), fundExportFilename(cls));
  });

  /** Mặc định from = đầu HK1, to = hôm nay */
  r.get('/classes/:classId/fund/public-statement', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const today = todayVN(ctx.now());
    const range = dateRangeQuery(c, { from: cls.hk1Start, to: today < cls.hk1Start ? cls.hk1Start : today });
    return c.json({ text: publicStatement(ctx, cls.id, range.from, range.to), from: range.from, to: range.to });
  });

  return r;
}
