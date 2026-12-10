/**
 * Dữ liệu mẫu quỹ lớp: 3 khoản thu (quỹ lớp HK1, bảo hiểm y tế thu hộ, đồng phục mùa đông),
 * nộp tiền của học sinh (kèm giao dịch thu tự sinh như service), 7 khoản chi trong 09–10/2026.
 * PRNG theo hạt `ctx.seed` → tái lập được; chỉ sinh dữ liệu có ngày ≤ `ctx.today`.
 */
import { asc, eq } from 'drizzle-orm';
import type { DbOrTx } from '../../lib/db';
import { fundItems, fundPayments, fundTransactions, students } from '../schema';
import { addDays, diffDays } from '../../../shared/dates';
import { categoryForKind, paymentDescription } from '../../services/fund';
import type { SeedExtContext } from './index';

/** mulberry32 – bản sao nhỏ để tránh import vòng với seed-data */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Rng {
  private readonly next: () => number;
  constructor(seed: number) {
    this.next = mulberry32(seed);
  }
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)] as T;
  }
  shuffle<T>(arr: readonly T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = a[i] as T;
      a[i] = a[j] as T;
      a[j] = tmp;
    }
    return a;
  }
}

const minDate = (a: string, b: string): string => (a < b ? a : b);
const maxDate = (a: string, b: string): string => (a > b ? a : b);
const METHODS = ['tien_mat', 'tien_mat', 'tien_mat', 'chuyen_khoan'] as const;

interface ItemSpec {
  name: string;
  kind: 'quy_lop' | 'bao_hiem' | 'dong_phuc';
  amount: number;
  dueDate: string;
  semester: 1 | null;
  description: string;
  /** khoảng ngày nộp phổ biến */
  payFrom: string;
  payTo: string;
}

const ITEMS: ItemSpec[] = [
  {
    name: 'Quỹ lớp HK1',
    kind: 'quy_lop',
    amount: 150_000,
    dueDate: '2026-09-30',
    semester: 1,
    description: 'Quỹ lớp học kì I: khen thưởng, trang trí lớp, thăm hỏi, hoạt động tập thể.',
    payFrom: '2026-09-07',
    payTo: '2026-09-30',
  },
  {
    name: 'Bảo hiểm y tế 2026 (thu hộ)',
    kind: 'bao_hiem',
    amount: 680_000,
    dueDate: '2026-10-10',
    semester: null,
    description: 'Thu hộ nhà trường tiền BHYT học sinh năm 2026 – nộp về trường sau khi thu.',
    payFrom: '2026-09-14',
    payTo: '2026-10-08',
  },
  {
    name: 'Đồng phục mùa đông',
    kind: 'dong_phuc',
    amount: 220_000,
    dueDate: '2026-11-15',
    semester: null,
    description: 'Áo khoác đồng phục mùa đông (thu hộ, đăng ký theo nhu cầu).',
    payFrom: '2026-10-08',
    payTo: '2026-11-10',
  },
];

interface ChiSpec {
  date: string;
  category: string;
  description: string;
  amount: number;
  receiptNote?: string;
  /** chi thăm hỏi gắn với một học sinh */
  withStudent?: boolean;
}

const CHI: ChiSpec[] = [
  { date: '2026-09-12', category: 'chi_van_phong_pham', description: 'Trang trí lớp đầu năm: bảng tên, khăn trải bàn, cây xanh', amount: 350_000, receiptNote: 'Hoá đơn VPP Minh Anh' },
  { date: '2026-09-28', category: 'chi_khen_thuong', description: 'Khen thưởng học sinh tiến bộ tháng 9', amount: 300_000 },
  { date: '2026-10-03', category: 'chi_tham_hoi', description: 'Thăm hỏi học sinh nằm viện', amount: 200_000, withStudent: true },
  { date: '2026-10-08', category: 'chi_van_phong_pham', description: 'In ấn tài liệu sinh hoạt lớp, phiếu liên lạc', amount: 80_000 },
  { date: '2026-10-10', category: 'chi_nop_truong', description: 'Nộp về trường tiền BHYT đã thu hộ', amount: 0 /* tính theo số đã thu */ },
  { date: '2026-10-17', category: 'chi_hoat_dong', description: 'Hoa, nước uống hoạt động chào mừng 20/10', amount: 250_000 },
  { date: '2026-10-21', category: 'chi_khac', description: 'Bổ sung tủ thuốc y tế của lớp', amount: 120_000 },
];

export function seedFund(db: DbOrTx, ctx: SeedExtContext): void {
  const rng = new Rng((ctx.seed ^ 0x51a7) >>> 0);
  const today = ctx.today;
  const all = db.select().from(students).where(eq(students.classId, ctx.classId)).orderBy(asc(students.sortOrder), asc(students.id)).all();
  const active = all.filter((s) => s.status === 'active');
  const left = all.filter((s) => s.status !== 'active');
  if (active.length === 0) return;

  const createdAt = (date: string) => `${date}T01:00:00.000Z`;
  /** ngày ngẫu nhiên trong [from, to] nhưng không vượt quá hôm nay; null nếu from > hôm nay */
  const randDate = (from: string, to: string): string | null => {
    const hi = minDate(to, today);
    if (from > hi) return null;
    return addDays(from, rng.int(0, diffDays(from, hi)));
  };

  // Khoản thu
  const itemIds = ITEMS.map(
    (it) =>
      db
        .insert(fundItems)
        .values({
          classId: ctx.classId,
          name: it.name,
          kind: it.kind,
          amount: it.amount,
          dueDate: it.dueDate,
          semester: it.semester,
          description: it.description,
          isActive: true,
          createdAt: createdAt(maxDate(minDate(addDays(it.payFrom, -3), today), '2026-09-05')),
        })
        .returning({ id: fundItems.id })
        .get().id,
  );

  type Pay = { itemIndex: number; studentId: number; studentName: string; amount: number; paidAt: string; exempt: boolean; note: string };
  const pays: Pay[] = [];
  const push = (itemIndex: number, s: { id: number; fullName: string }, amount: number, paidAt: string | null, opts: { exempt?: boolean; note?: string } = {}) => {
    if (!paidAt) return;
    pays.push({ itemIndex, studentId: s.id, studentName: s.fullName, amount, paidAt, exempt: opts.exempt ?? false, note: opts.note ?? '' });
  };

  // Quỹ lớp HK1: ~90% nộp đủ (vài em nộp 2 lần 100k + 50k), 2 em miễn, 3 em chưa nộp
  {
    const spec = ITEMS[0]!;
    const order = rng.shuffle(active);
    const exempt = order.slice(0, 2);
    const unpaid = order.slice(2, 5);
    const split = order.slice(5, 8);
    const full = order.slice(8);
    for (const s of exempt) push(0, s, 0, randDate(spec.payFrom, spec.payTo), { exempt: true, note: 'Miễn – hoàn cảnh khó khăn' });
    void unpaid;
    for (const s of split) {
      const first = randDate(spec.payFrom, addDays(spec.payTo, -7));
      push(0, s, 100_000, first, { note: 'Nộp đợt 1' });
      if (first) push(0, s, 50_000, randDate(addDays(first, 3), addDays(spec.payTo, 14)), { note: 'Nộp đợt 2' });
    }
    for (const s of full) push(0, s, spec.amount, randDate(spec.payFrom, spec.payTo));
    // Học sinh đã chuyển trường vẫn kịp nộp quỹ lớp trước khi đi (xuất hiện trong trạng thái khoản thu dù không còn active)
    for (const s of left) {
      if (!s.leftAt || s.leftAt < addDays(spec.payFrom, 3)) continue;
      push(0, s, spec.amount, randDate(spec.payFrom, minDate(spec.payTo, addDays(s.leftAt, -1))), { note: 'Nộp trước khi chuyển trường' });
    }
  }

  // Bảo hiểm y tế: ~85% nộp đủ
  {
    const spec = ITEMS[1]!;
    const order = rng.shuffle(active);
    const n = Math.round(active.length * 0.85);
    for (const s of order.slice(0, n)) push(1, s, spec.amount, randDate(spec.payFrom, spec.payTo));
  }

  // Đồng phục mùa đông: ~40% đã nộp
  {
    const spec = ITEMS[2]!;
    const order = rng.shuffle(active);
    const n = Math.round(active.length * 0.4);
    for (const s of order.slice(0, n)) push(2, s, spec.amount, randDate(spec.payFrom, spec.payTo));
  }

  pays.sort((a, b) => a.paidAt.localeCompare(b.paidAt) || a.itemIndex - b.itemIndex || a.studentId - b.studentId);
  for (const p of pays) {
    const spec = ITEMS[p.itemIndex]!;
    const itemId = itemIds[p.itemIndex]!;
    const payment = db
      .insert(fundPayments)
      .values({
        itemId,
        studentId: p.studentId,
        amount: p.amount,
        paidAt: p.paidAt,
        method: rng.pick(METHODS),
        exempt: p.exempt,
        note: p.note,
        createdAt: createdAt(p.paidAt),
      })
      .returning({ id: fundPayments.id })
      .get();
    if (p.amount > 0) {
      db.insert(fundTransactions)
        .values({
          classId: ctx.classId,
          date: p.paidAt,
          type: 'thu',
          category: categoryForKind(spec.kind),
          amount: p.amount,
          description: paymentDescription(spec.name, p.studentName),
          paymentId: payment.id,
          studentId: p.studentId,
          receiptNote: p.note,
          createdBy: ctx.teacherName,
          createdAt: createdAt(p.paidAt),
        })
        .run();
    }
  }

  // Chi
  const sickStudent = rng.pick(active);
  for (const chi of CHI) {
    if (chi.date > today) continue;
    let amount = chi.amount;
    let description = chi.description;
    if (chi.category === 'chi_nop_truong') {
      const collected = pays.filter((p) => p.itemIndex === 1 && p.paidAt <= chi.date).reduce((s, p) => s + p.amount, 0);
      if (collected <= 0) continue;
      amount = collected;
      description = `${chi.description} (${pays.filter((p) => p.itemIndex === 1 && p.paidAt <= chi.date).length} học sinh)`;
    }
    if (chi.withStudent) description = `${chi.description} – ${sickStudent.fullName}`;
    db.insert(fundTransactions)
      .values({
        classId: ctx.classId,
        date: chi.date,
        type: 'chi',
        category: chi.category,
        amount,
        description,
        paymentId: null,
        studentId: chi.withStudent ? sickStudent.id : null,
        receiptNote: chi.receiptNote ?? '',
        createdBy: ctx.teacherName,
        createdAt: createdAt(chi.date),
      })
      .run();
  }
}
