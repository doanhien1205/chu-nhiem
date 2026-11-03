/**
 * Dữ liệu mẫu sơ đồ chỗ ngồi: một sơ đồ đang dùng (6 hàng × 4 cột bàn đôi = 48 chỗ, lối đi sau cột 1, bàn GV giữa,
 * cửa trước-trái, cửa sổ bên trái), học sinh đang học xếp theo thứ tự tên (autoArrange), khoá 2 chỗ hàng đầu;
 * đặt tổ theo cột (4 tổ) và một số chức vụ cho học sinh chưa có chức vụ.
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '../../lib/db';
import { seatingLayouts, students } from '../schema';
import { activeStudentsForSeating, autoArrange, generateSeats, mulberry32 } from '../../services/seating';
import type { SeatingLayout, SeatingRoom, StudentRole } from '../../../shared/types';
import type { SeedExtContext } from './index';

export const SEED_ROOM: SeatingRoom = {
  rows: 6,
  cols: 4,
  deskType: 'double',
  aisles: [1],
  teacherDesk: 'center',
  door: 'front-left',
  windowsSide: 'left',
};

/** Hai chỗ hàng đầu được cố định (vd học sinh cận thị) */
export const SEED_LOCKED_SEATS = ['r0c1s1', 'r0c2s0'];

export function seedSeating(db: DbOrTx, ctx: SeedExtContext): void {
  const list = activeStudentsForSeating(db, ctx.classId);
  // đủ chỗ cho mọi học sinh khi seed với --students lớn
  const perRow = SEED_ROOM.cols * (SEED_ROOM.deskType === 'double' ? 2 : 1);
  const room: SeatingRoom = { ...SEED_ROOM, rows: Math.min(12, Math.max(SEED_ROOM.rows, Math.ceil(list.length / perRow))) };
  const at = `${ctx.today}T01:00:00.000Z`;
  const base: SeatingLayout = { id: 0, classId: ctx.classId, name: 'Sơ đồ HK1', isActive: true, room, seats: generateSeats(room), note: '', createdAt: at, updatedAt: at };
  const seats = autoArrange(base, list, 'alphabet');
  for (const s of seats) if (SEED_LOCKED_SEATS.includes(s.id)) s.locked = true;

  db.insert(seatingLayouts)
    .values({
      classId: ctx.classId,
      name: base.name,
      isActive: true,
      room: JSON.stringify(room),
      seats: JSON.stringify(seats),
      note: 'Sơ đồ mẫu: xếp theo thứ tự tên từ bảng xuống, 4 tổ theo cột; hai chỗ hàng đầu được cố định (học sinh cận thị).',
      createdAt: at,
      updatedAt: at,
    })
    .run();

  // Tổ theo cột (chỉ học sinh chưa có tổ)
  for (const s of seats) {
    if (s.studentId === null) continue;
    db.update(students)
      .set({ groupNo: s.col + 1 })
      .where(and(eq(students.id, s.studentId), isNull(students.groupNo)))
      .run();
  }

  // Chức vụ (chỉ học sinh chưa có chức vụ): lớp trưởng, 2 lớp phó, thủ quỹ, sao đỏ chọn ngẫu nhiên theo hạt; tổ trưởng = học sinh đầu mỗi cột
  const rng = mulberry32(ctx.seed + 91);
  const pool = list.map((s) => s.id);
  const taken = new Set<number>();
  const pick = (): number | undefined => {
    const free = pool.filter((id) => !taken.has(id));
    if (!free.length) return undefined;
    const id = free[Math.floor(rng() * free.length)]!;
    taken.add(id);
    return id;
  };
  const setRole = (id: number | undefined, role: StudentRole): void => {
    if (id === undefined) return;
    db.update(students)
      .set({ role })
      .where(and(eq(students.id, id), eq(students.role, '')))
      .run();
  };
  for (const role of ['lop_truong', 'lop_pho_hoc_tap', 'lop_pho_lao_dong', 'thu_quy', 'sao_do'] as const) setRole(pick(), role);
  for (let col = 0; col < room.cols; col++) {
    const head = seats.find((s) => s.col === col && s.studentId !== null && !taken.has(s.studentId));
    if (head?.studentId !== null && head?.studentId !== undefined) {
      taken.add(head.studentId);
      setRole(head.studentId, 'to_truong');
    }
  }
}
