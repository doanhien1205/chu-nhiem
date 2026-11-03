/**
 * Dịch vụ sơ đồ chỗ ngồi (docs/DESIGN.md mục 9.1): sinh lưới chỗ theo cấu hình phòng, chuẩn hoá khi đổi phòng,
 * tự xếp chỗ theo chiến lược, gán/đổi chỗ, và lớp phủ trạng thái (`SeatingOverlay`) cho lớp học 3D.
 *
 * Quy ước: hàng 0 gần bảng; id chỗ `r<row>c<col>s<side>` (side 0 = trái, 1 = phải với bàn đôi; luôn 0 với bàn đơn).
 * Chỗ `locked` được giữ nguyên khi tự xếp (trừ chiến lược `random` xáo toàn bộ).
 */
import { and, asc, eq, gte, inArray, lt } from 'drizzle-orm';
import type { AppContext } from '../context';
import type { DbOrTx } from '../lib/db';
import { attendance, checkins, seatingLayouts, students } from '../db/schema';
import { HttpError, badRequest, notFound } from '../lib/errors';
import { parseJson } from '../lib/util';
import { currentSemester, weekRange } from '../../shared/dates';
import type {
  AlertSeverity,
  AttendanceKind,
  AutoArrangeStrategy,
  Gender,
  Seat,
  SeatingLayout,
  SeatingOverlay,
  SeatingOverlayStudent,
  SeatingRoom,
} from '../../shared/types';
import { alertsForResults } from './alerts';
import { requireClassRow } from './classes';
import { loadClassResults } from './results';
import { compareVietnameseName, sortStudentRows } from './students';
import { vnDayRange } from './devices';

export type SeatingLayoutRow = typeof seatingLayouts.$inferSelect;

/** Nhãn chiến lược tự xếp (dùng cho nhật ký hoạt động) */
export const AUTO_ARRANGE_STRATEGY_LABEL: Record<AutoArrangeStrategy, string> = {
  alphabet: 'thứ tự tên',
  alternate_gender: 'nam nữ xen kẽ',
  by_group: 'tổ',
  random: 'ngẫu nhiên',
  keep_locked_shuffle: 'xáo trộn (giữ chỗ cố định)',
};

export const DEFAULT_ROOM: SeatingRoom = {
  rows: 6,
  cols: 4,
  deskType: 'double',
  aisles: [1],
  teacherDesk: 'center',
  door: 'front-left',
  windowsSide: 'left',
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function pickEnum<T extends string>(v: unknown, allowed: ReadonlyArray<T>, fallback: T): T {
  return typeof v === 'string' && (allowed as ReadonlyArray<string>).includes(v) ? (v as T) : fallback;
}

function clampInt(v: unknown, fallback: number, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

/** Cấu hình phòng từ JSON bất kỳ: điền mặc định cho trường thiếu/sai, bỏ lối đi ngoài phạm vi cột */
export function normalizeRoom(raw: unknown): SeatingRoom {
  const r = isRecord(raw) ? raw : {};
  const rows = clampInt(r.rows, DEFAULT_ROOM.rows, 1, 12);
  const cols = clampInt(r.cols, DEFAULT_ROOM.cols, 1, 12);
  const aisles = Array.isArray(r.aisles)
    ? [...new Set(r.aisles.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < cols - 1))].sort((a, b) => a - b)
    : [];
  return {
    rows,
    cols,
    deskType: pickEnum(r.deskType, ['single', 'double'], DEFAULT_ROOM.deskType),
    aisles,
    teacherDesk: pickEnum(r.teacherDesk, ['left', 'center', 'right'], DEFAULT_ROOM.teacherDesk),
    door: pickEnum(r.door, ['front-left', 'front-right', 'back-left', 'back-right'], DEFAULT_ROOM.door),
    windowsSide: pickEnum(r.windowsSide, ['left', 'right', 'both', 'none'], DEFAULT_ROOM.windowsSide),
  };
}

export const seatId = (row: number, col: number, side: 0 | 1): string => `r${row}c${col}s${side}`;

/** Lưới chỗ trống theo phòng, thứ tự hàng → cột → bên (row-major) */
export function generateSeats(room: SeatingRoom): Seat[] {
  const sides: Array<0 | 1> = room.deskType === 'double' ? [0, 1] : [0];
  const seats: Seat[] = [];
  for (let row = 0; row < room.rows; row++) {
    for (let col = 0; col < room.cols; col++) {
      for (const side of sides) seats.push({ id: seatId(row, col, side), row, col, side, studentId: null, locked: false });
    }
  }
  return seats;
}

export type SeatLike = { id: string; studentId?: number | null; locked?: boolean };

/**
 * Chuẩn hoá danh sách chỗ theo phòng: lưới luôn do `room` quyết định; chỗ cũ còn tồn tại (cùng id) giữ học sinh
 * và cờ `locked`; học sinh xuất hiện ở nhiều chỗ chỉ giữ lần xuất hiện đầu (theo thứ tự danh sách vào).
 */
export function normalizeSeats(room: SeatingRoom, seats: ReadonlyArray<SeatLike>): Seat[] {
  const byId = new Map<string, { studentId: number | null; locked: boolean }>();
  const seen = new Set<number>();
  for (const s of seats) {
    if (typeof s?.id !== 'string' || byId.has(s.id)) continue;
    let studentId = typeof s.studentId === 'number' && Number.isInteger(s.studentId) && s.studentId > 0 ? s.studentId : null;
    if (studentId !== null) {
      if (seen.has(studentId)) studentId = null;
      else seen.add(studentId);
    }
    byId.set(s.id, { studentId, locked: s.locked === true });
  }
  return generateSeats(room).map((seat) => {
    const old = byId.get(seat.id);
    return old ? { ...seat, studentId: old.studentId, locked: old.locked } : seat;
  });
}

/** Parse cột JSON `seats` an toàn */
export function parseSeats(text: string | null | undefined): SeatLike[] {
  const arr = parseJson<unknown>(text, []);
  return Array.isArray(arr) ? arr.filter((x): x is SeatLike => isRecord(x) && typeof x.id === 'string') : [];
}

export function toSeatingLayout(r: SeatingLayoutRow): SeatingLayout {
  const room = normalizeRoom(parseJson<unknown>(r.room, {}));
  return {
    id: r.id,
    classId: r.classId,
    name: r.name,
    isActive: r.isActive,
    room,
    seats: normalizeSeats(room, parseSeats(r.seats)),
    note: r.note,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

// ---------- Truy vấn ----------

export function getLayoutRow(db: DbOrTx, id: number): SeatingLayoutRow | undefined {
  return db.select().from(seatingLayouts).where(eq(seatingLayouts.id, id)).get();
}

export function requireLayoutRow(db: DbOrTx, id: number | undefined): SeatingLayoutRow {
  const row = id === undefined ? undefined : getLayoutRow(db, id);
  if (!row) throw notFound('Sơ đồ chỗ ngồi');
  return row;
}

export function requireLayout(db: DbOrTx, id: number | undefined): SeatingLayout {
  return toSeatingLayout(requireLayoutRow(db, id));
}

/** Sơ đồ của lớp: đang dùng trước, rồi mới cập nhật trước */
export function listLayouts(db: DbOrTx, classId: number): SeatingLayout[] {
  return db
    .select()
    .from(seatingLayouts)
    .where(eq(seatingLayouts.classId, classId))
    .all()
    .map(toSeatingLayout)
    .sort((a, b) => Number(b.isActive) - Number(a.isActive) || b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id);
}

/** Đặt một sơ đồ làm sơ đồ đang dùng (bỏ cờ của các sơ đồ khác cùng lớp) */
export function activateLayout(db: DbOrTx, classId: number, id: number): void {
  db.update(seatingLayouts).set({ isActive: false }).where(and(eq(seatingLayouts.classId, classId), eq(seatingLayouts.isActive, true))).run();
  db.update(seatingLayouts).set({ isActive: true }).where(eq(seatingLayouts.id, id)).run();
}

/** Học sinh đang học của lớp (đúng thứ tự danh sách) – đầu vào cho tự xếp chỗ */
export function activeStudentsForSeating(db: DbOrTx, classId: number): ArrangeStudent[] {
  return sortStudentRows(
    db
      .select()
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.status, 'active')))
      .all(),
  ).map((s) => ({ id: s.id, fullName: s.fullName, gender: s.gender, groupNo: s.groupNo ?? null }));
}

// ---------- Tự xếp chỗ ----------

export interface ArrangeStudent {
  id: number;
  fullName: string;
  gender: Gender;
  groupNo: number | null;
}

/** mulberry32 – PRNG 32-bit có hạt để tái lập kết quả xáo trộn */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: ReadonlyArray<T>, rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

const byName = (a: ArrangeStudent, b: ArrangeStudent) => compareVietnameseName(a.fullName, b.fullName) || a.id - b.id;

function notEnoughSeats(seats: number, count: number): HttpError {
  return new HttpError(400, 'not_enough_seats', `Không đủ chỗ ngồi: ${seats} chỗ cho ${count} học sinh`, { seats, students: count });
}

/** Điền lần lượt học sinh vào các chỗ (theo thứ tự cho trước) */
function fill(seats: Seat[], order: ReadonlyArray<Seat>, list: ReadonlyArray<ArrangeStudent>): void {
  const target = new Map(order.map((s, i) => [s.id, list[i]?.id ?? null] as const));
  for (const seat of seats) if (target.has(seat.id)) seat.studentId = target.get(seat.id) ?? null;
}

/** Thứ tự điền "theo cột": cột 0 từ trước ra sau, rồi cột 1... (mỗi tổ chiếm một khối cột liên tiếp) */
function columnMajor(seats: ReadonlyArray<Seat>): Seat[] {
  return [...seats].sort((a, b) => a.col - b.col || a.row - b.row || a.side - b.side);
}

function arrangeAlternateGender(free: ReadonlyArray<Seat>, list: ReadonlyArray<ArrangeStudent>, deskType: SeatingRoom['deskType']): ArrangeStudent[] {
  // 'khac' xếp cùng hàng đợi nữ để vẫn ghép được cặp
  const boys = list.filter((s) => s.gender === 'nam').sort(byName);
  const girls = list.filter((s) => s.gender !== 'nam').sort(byName);
  const take = (preferBoy: boolean): ArrangeStudent | undefined => {
    const first = preferBoy ? boys : girls;
    const second = preferBoy ? girls : boys;
    return first.shift() ?? second.shift();
  };
  const out: ArrangeStudent[] = [];
  if (deskType === 'single') {
    free.forEach((_, i) => {
      const s = take(i % 2 === 0);
      if (s) out.push(s);
    });
    return out;
  }
  // gom chỗ trống theo bàn (row, col), giữ thứ tự row-major
  const desks: Seat[][] = [];
  for (const seat of free) {
    const last = desks[desks.length - 1];
    if (last && last[0]!.row === seat.row && last[0]!.col === seat.col) last.push(seat);
    else desks.push([seat]);
  }
  desks.forEach((desk, i) => {
    const boyLeft = i % 2 === 0; // xen kẽ theo bàn: bàn chẵn nam ngồi trái, bàn lẻ nữ ngồi trái
    if (desk.length >= 2) {
      const a = take(boyLeft);
      const b = take(!boyLeft);
      if (a) out.push(a);
      if (b) out.push(b);
    } else {
      // chỉ một chỗ trống (chỗ kia đã khoá): lấy từ hàng đợi còn nhiều hơn
      const s = take(boys.length === girls.length ? boyLeft : boys.length > girls.length);
      if (s) out.push(s);
    }
  });
  return out;
}

/**
 * Tự xếp chỗ cho học sinh đang học. Trả về danh sách chỗ mới (không sửa `layout`).
 * - Mọi chiến lược trừ `random` giữ nguyên chỗ `locked` (học sinh ở chỗ khoá không bị xếp lại, nếu vẫn đang học).
 * - Thiếu chỗ → 400 `not_enough_seats` { seats, students }.
 */
export function autoArrange(layout: SeatingLayout, studentsIn: ReadonlyArray<ArrangeStudent>, strategy: AutoArrangeStrategy, seed?: number): Seat[] {
  const seats: Seat[] = layout.seats.map((s) => ({ ...s, studentId: null }));
  const activeIds = new Set(studentsIn.map((s) => s.id));
  const rng = mulberry32(seed ?? Math.floor(Math.random() * 0x7fffffff));

  if (strategy === 'random') {
    if (studentsIn.length > seats.length) throw notEnoughSeats(seats.length, studentsIn.length);
    fill(seats, seats, shuffle(studentsIn, rng));
    return seats;
  }

  // giữ chỗ khoá
  const kept = new Set<number>();
  for (const s of layout.seats) {
    if (s.locked && s.studentId !== null && activeIds.has(s.studentId) && !kept.has(s.studentId)) {
      kept.add(s.studentId);
      seats.find((x) => x.id === s.id)!.studentId = s.studentId;
    }
  }
  const free = seats.filter((s) => !s.locked || s.studentId === null);
  const toPlace = studentsIn.filter((s) => !kept.has(s.id));
  if (toPlace.length > free.length) throw notEnoughSeats(free.length, toPlace.length);

  switch (strategy) {
    case 'alphabet':
      fill(seats, free, [...toPlace].sort(byName));
      return seats;
    case 'keep_locked_shuffle':
      fill(seats, free, shuffle(toPlace, rng));
      return seats;
    case 'alternate_gender':
      fill(seats, free, arrangeAlternateGender(free, toPlace, layout.room.deskType));
      return seats;
    case 'by_group': {
      const order = columnMajor(free);
      const groupNos = [...new Set(toPlace.map((s) => s.groupNo).filter((g): g is number => g !== null))].sort((a, b) => a - b);
      const groups = groupNos.map((g) => toPlace.filter((s) => s.groupNo === g).sort(byName));
      const ungrouped = toPlace.filter((s) => s.groupNo === null).sort(byName);
      if (ungrouped.length) groups.push(ungrouped);
      const target = new Map<string, number>();
      let p = 0;
      let remaining = toPlace.length;
      for (const group of groups) {
        // bắt đầu tổ ở cột mới nếu vẫn còn đủ chỗ cho số học sinh còn lại
        if (p > 0 && p < order.length && order[p]!.col === order[p - 1]!.col) {
          let q = p;
          while (q < order.length && order[q]!.col === order[p - 1]!.col) q++;
          if (order.length - q >= remaining) p = q;
        }
        for (const s of group) {
          target.set(order[p]!.id, s.id);
          p++;
          remaining--;
        }
      }
      for (const seat of seats) if (target.has(seat.id)) seat.studentId = target.get(seat.id)!;
      return seats;
    }
  }
  throw badRequest('Chiến lược xếp chỗ không hợp lệ', { strategy });
}

// ---------- Gán / đổi chỗ ----------

export interface SeatChangeResult {
  seats: Seat[];
  /** tóm tắt tiếng Việt cho nhật ký hoạt động (null = không có gì thay đổi) */
  summary: string | null;
  /** học sinh liên quan (khi chỉ một học sinh) */
  studentId: number | null;
}

function findSeat(seats: Seat[], id: string): Seat {
  const s = seats.find((x) => x.id === id);
  if (!s) throw notFound(`Chỗ ngồi ${id}`);
  return s;
}

/**
 * Gán học sinh vào một chỗ (hoặc bỏ trống với studentId = null). Học sinh đang ở chỗ khác thì được chuyển;
 * người đang ngồi ở chỗ đích (nếu có) chuyển sang chỗ cũ của học sinh được gán, không có thì rời sơ đồ.
 */
export function assignSeat(layout: SeatingLayout, seatIdTo: string, studentId: number | null, nameOf: (id: number) => string): SeatChangeResult {
  const seats = layout.seats.map((s) => ({ ...s }));
  const target = findSeat(seats, seatIdTo);
  if (studentId === null) {
    if (target.studentId === null) return { seats, summary: null, studentId: null };
    const prev = target.studentId;
    target.studentId = null;
    return { seats, summary: `Bỏ chỗ ${target.id} của ${nameOf(prev)}`, studentId: prev };
  }
  if (target.studentId === studentId) return { seats, summary: null, studentId };
  const from = seats.find((s) => s.studentId === studentId) ?? null;
  const displaced = target.studentId;
  if (from) from.studentId = displaced; // người bị thế chỗ sang chỗ cũ (hoặc chỗ cũ trống)
  target.studentId = studentId;
  const name = nameOf(studentId);
  let summary = from ? `Chuyển ${name} từ ${from.id} sang ${target.id}` : `Xếp ${name} vào chỗ ${target.id}`;
  if (displaced !== null) summary += from ? ` (đổi chỗ với ${nameOf(displaced)})` : ` (${nameOf(displaced)} rời chỗ)`;
  return { seats, summary, studentId };
}

/** Đổi học sinh giữa hai chỗ (kể cả chỗ trống); cờ `locked` đi theo chỗ */
export function swapSeats(layout: SeatingLayout, seatA: string, seatB: string, nameOf: (id: number) => string): SeatChangeResult {
  if (seatA === seatB) throw badRequest('Hai chỗ phải khác nhau', { seatA, seatB });
  const seats = layout.seats.map((s) => ({ ...s }));
  const a = findSeat(seats, seatA);
  const b = findSeat(seats, seatB);
  const sa = a.studentId;
  const sb = b.studentId;
  if (sa === null && sb === null) return { seats, summary: null, studentId: null };
  a.studentId = sb;
  b.studentId = sa;
  if (sa !== null && sb !== null) return { seats, summary: `Đổi chỗ ${nameOf(sa)} (${a.id}) với ${nameOf(sb)} (${b.id})`, studentId: null };
  const moved = (sa ?? sb) as number;
  const [from, to] = sa !== null ? [a.id, b.id] : [b.id, a.id];
  return { seats, summary: `Chuyển ${nameOf(moved)} từ ${from} sang ${to}`, studentId: moved };
}

/** So sánh hai danh sách chỗ: học sinh nào đổi chỗ (kể cả vào/ra sơ đồ) */
export function diffSeatAssignments(before: ReadonlyArray<Seat>, after: ReadonlyArray<Seat>): Array<{ studentId: number; from: string | null; to: string | null }> {
  const pos = (seats: ReadonlyArray<Seat>) => new Map(seats.filter((s) => s.studentId !== null).map((s) => [s.studentId as number, s.id]));
  const a = pos(before);
  const b = pos(after);
  const out: Array<{ studentId: number; from: string | null; to: string | null }> = [];
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const from = a.get(id) ?? null;
    const to = b.get(id) ?? null;
    if (from !== to) out.push({ studentId: id, from, to });
  }
  return out;
}

// ---------- Lớp phủ trạng thái ----------

/** Tên gọi ngắn: tên (từ cuối); trùng tên trong lớp → 2 từ cuối */
export function shortNames(list: ReadonlyArray<{ id: number; fullName: string }>): Map<number, string> {
  const parts = (n: string) => n.trim().split(/\s+/).filter(Boolean);
  const key = (s: string) => s.normalize('NFC').toLowerCase();
  const count = new Map<string, number>();
  for (const s of list) {
    const k = key(parts(s.fullName).at(-1) ?? s.fullName);
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  const out = new Map<number, string>();
  for (const s of list) {
    const p = parts(s.fullName);
    const given = p.at(-1) ?? s.fullName;
    out.set(s.id, (count.get(key(given)) ?? 0) > 1 ? p.slice(-2).join(' ') : given);
  }
  return out;
}

/**
 * Trạng thái từng học sinh đang học (kể cả chưa có chỗ) tại ngày `date`: nghỉ (ưu tiên không phép), check-in đầu tiên
 * trong ngày (giờ VN), số cảnh báo chưa xử lý theo mức, số vi phạm trong tuần (theo weekStartsOn thi đua),
 * ĐTB các môn điểm số kì hiện tại, sinh nhật, tên ngắn, chức vụ, tổ.
 */
export function buildOverlay(ctx: AppContext, classId: number, date: string): SeatingOverlay {
  requireClassRow(ctx.db, classId);
  const res = loadClassResults(ctx.db, classId, { absenceLimit: ctx.settings.alertThresholds().absenceLimit });
  const ids = res.students.map((s) => s.id);

  const alertCounts = new Map<number, Record<AlertSeverity, number>>();
  for (const a of alertsForResults(ctx, res)) {
    const c = alertCounts.get(a.studentId) ?? { danger: 0, warning: 0, info: 0 };
    c[a.severity]++;
    alertCounts.set(a.studentId, c);
  }

  const week = weekRange(date, ctx.settings.thiDua().weekStartsOn);
  const violationsThisWeek = new Map<number, number>();
  for (const v of res.violations) {
    if (v.date >= week.from && v.date <= week.to) violationsThisWeek.set(v.studentId, (violationsThisWeek.get(v.studentId) ?? 0) + 1);
  }

  const absent = new Map<number, AttendanceKind>();
  if (ids.length) {
    const rows = ctx.db
      .select()
      .from(attendance)
      .where(and(inArray(attendance.studentId, ids), eq(attendance.date, date)))
      .all();
    for (const r of rows) {
      if (r.kind === 'khong_phep' || !absent.has(r.studentId)) absent.set(r.studentId, r.kind);
    }
  }

  const range = vnDayRange(date);
  const firstCheckin = new Map<number, string>();
  const checkinRows = ctx.db
    .select({ studentId: checkins.studentId, at: checkins.at })
    .from(checkins)
    .where(and(eq(checkins.classId, classId), gte(checkins.at, range.from), lt(checkins.at, range.to)))
    .orderBy(asc(checkins.at), asc(checkins.id))
    .all();
  for (const r of checkinRows) if (!firstCheckin.has(r.studentId)) firstCheckin.set(r.studentId, r.at);

  const sem = String(currentSemester(res.classInfo, date)) as '1' | '2';
  const names = shortNames(res.students);
  const mmdd = date.slice(5);

  const list: SeatingOverlayStudent[] = res.students.map((s) => {
    const values = (res.byStudent.get(s.id)?.academics.semesters[sem] ?? [])
      .filter((r) => r.kind === 'score' && typeof r.average === 'number')
      .map((r) => r.average as number);
    const averageScore = values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;
    return {
      studentId: s.id,
      name: s.fullName,
      shortName: names.get(s.id) ?? s.fullName,
      gender: s.gender,
      role: s.role,
      groupNo: s.groupNo,
      absentToday: absent.get(s.id) ?? null,
      checkedInAt: firstCheckin.get(s.id) ?? null,
      alerts: alertCounts.get(s.id) ?? { danger: 0, warning: 0, info: 0 },
      violationsThisWeek: violationsThisWeek.get(s.id) ?? 0,
      averageScore,
      birthdayToday: Boolean(s.dob && s.dob.slice(5) === mmdd),
    };
  });
  return { date, students: list };
}
