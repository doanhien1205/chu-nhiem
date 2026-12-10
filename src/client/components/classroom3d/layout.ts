/**
 * Hình học phòng học dùng chung cho cảnh 3D và sơ đồ 2D: tính kích thước phòng, toạ độ bàn/ghế/chỗ ngồi,
 * bàn giáo viên, cửa, cửa sổ từ `SeatingRoom`. Đơn vị mét; gốc toạ độ ở giữa phòng, trục z âm về phía bảng,
 * hàng 0 gần bảng, x âm là bên trái (nhìn từ cuối lớp lên bảng).
 */
import type { Seat, SeatingRoom } from '../../../shared/types';

export const DESK_DEPTH = 0.5;
export const DESK_HEIGHT = 0.72;
export const CHAIR_SEAT_HEIGHT = 0.44;
export const WALL_HEIGHT = 3.2;
export const DESK_WIDTH_DOUBLE = 1.2;
export const DESK_WIDTH_SINGLE = 0.65;
/** khoảng cách ghế tính từ tâm bàn về phía cuối lớp */
export const CHAIR_OFFSET = DESK_DEPTH / 2 + 0.22;

const DESK_GAP = 0.45;
const AISLE_EXTRA = 0.75;
const ROW_PITCH = 1.15;
const FRONT_ZONE = 2.5;
const BACK_MARGIN = 1.1;
const SIDE_MARGIN = 1.35;
const MIN_WIDTH = 6;
const MIN_DEPTH = 6;

export interface RoomGeometry {
  width: number;
  depth: number;
  deskWidth: number;
  /** x tâm từng cột bàn */
  colX: number[];
  /** z tâm từng hàng bàn */
  rowZ: number[];
  /** z của tường có bảng (= -depth/2) */
  boardZ: number;
  teacherDesk: { x: number; z: number };
  door: { x: number; z: number; wall: 'front' | 'back' };
  windows: Array<{ side: 'left' | 'right'; z: number }>;
}

export function computeRoomGeometry(room: SeatingRoom): RoomGeometry {
  const deskWidth = room.deskType === 'double' ? DESK_WIDTH_DOUBLE : DESK_WIDTH_SINGLE;
  const aisles = new Set(room.aisles);
  const xs: number[] = [];
  let cursor = 0;
  for (let c = 0; c < room.cols; c++) {
    xs.push(cursor + deskWidth / 2);
    cursor += deskWidth + DESK_GAP + (aisles.has(c) && c < room.cols - 1 ? AISLE_EXTRA : 0);
  }
  const span = (xs[xs.length - 1] ?? 0) + deskWidth / 2;
  const colX = xs.map((x) => x - span / 2);
  const width = Math.max(MIN_WIDTH, span + 2 * SIDE_MARGIN);
  const depth = Math.max(MIN_DEPTH, FRONT_ZONE + room.rows * ROW_PITCH + BACK_MARGIN);
  const boardZ = -depth / 2;
  const rowZ = Array.from({ length: room.rows }, (_, r) => boardZ + FRONT_ZONE + r * ROW_PITCH + DESK_DEPTH / 2);

  const teacherX = room.teacherDesk === 'left' ? -width / 2 + 1.6 : room.teacherDesk === 'right' ? width / 2 - 1.6 : 0;
  const teacherDesk = { x: teacherX, z: boardZ + 1.05 };

  const doorLeft = room.door.endsWith('left');
  const doorFront = room.door.startsWith('front');
  const door = { x: doorLeft ? -width / 2 + 0.95 : width / 2 - 0.95, z: doorFront ? boardZ : depth / 2, wall: doorFront ? ('front' as const) : ('back' as const) };

  const windows: RoomGeometry['windows'] = [];
  const sides: Array<'left' | 'right'> = room.windowsSide === 'both' ? ['left', 'right'] : room.windowsSide === 'none' ? [] : [room.windowsSide];
  for (const side of sides) {
    for (let z = boardZ + 2.2; z < depth / 2 - 1.2; z += 2.2) windows.push({ side, z });
  }
  return { width, depth, deskWidth, colX, rowZ, boardZ, teacherDesk, door, windows };
}

/** Toạ độ tâm bàn của một chỗ (x, z) */
export function deskPosition(seat: Pick<Seat, 'row' | 'col'>, geo: RoomGeometry): { x: number; z: number } {
  return { x: geo.colX[seat.col] ?? 0, z: geo.rowZ[seat.row] ?? 0 };
}

/** Toạ độ ghế (x, z) của một chỗ: lệch trái/phải với bàn đôi, lùi về cuối lớp */
export function seatPosition(seat: Pick<Seat, 'row' | 'col' | 'side'>, geo: RoomGeometry, room: SeatingRoom): { x: number; z: number } {
  const d = deskPosition(seat, geo);
  const dx = room.deskType === 'double' ? (seat.side === 0 ? -0.3 : 0.3) : 0;
  return { x: d.x + dx, z: d.z + CHAIR_OFFSET };
}

/** Các bàn (row, col) duy nhất trong danh sách chỗ */
export function uniqueDesks(seats: ReadonlyArray<Seat>): Array<{ row: number; col: number; key: string }> {
  const seen = new Set<string>();
  const out: Array<{ row: number; col: number; key: string }> = [];
  for (const s of seats) {
    const key = `r${s.row}c${s.col}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ row: s.row, col: s.col, key });
  }
  return out;
}

/** "hàng 2, bàn 3 (bên trái)" – số 1-based; bàn đơn không có bên */
export function describeSeat(seat: Pick<Seat, 'row' | 'col' | 'side'>, room: SeatingRoom): string {
  const base = `hàng ${seat.row + 1}, bàn ${seat.col + 1}`;
  if (room.deskType !== 'double') return base;
  return `${base} (bên ${seat.side === 0 ? 'trái' : 'phải'})`;
}

/** Khoảng cách camera cho phép (khớp giới hạn zoom của OrbitControls) */
export const MIN_CAMERA_DISTANCE = 4;
export const MAX_CAMERA_DISTANCE = 25;

/** Vị trí camera cho từng preset, tính theo kích thước phòng (khoảng cách đã kẹp trong giới hạn zoom) */
export function cameraPresetFor(preset: 'orbit' | 'top' | 'teacher' | 'back', geo: RoomGeometry): { position: [number, number, number]; target: [number, number, number] } {
  const { width, depth } = geo;
  let position: [number, number, number];
  let target: [number, number, number];
  switch (preset) {
    case 'top':
      position = [0, Math.max(width, depth) * 1.15, 0.01];
      target = [0, 0, 0];
      break;
    case 'teacher':
      position = [geo.teacherDesk.x * 0.5, 3.1, geo.boardZ + 0.5];
      target = [0, 0.4, depth * 0.15];
      break;
    case 'back':
      position = [0, 2.6, depth / 2 + 1.2];
      target = [0, 0.8, -depth * 0.25];
      break;
    case 'orbit':
    default:
      position = [width * 0.55, Math.max(5.5, depth * 0.6), depth / 2 + 3.5];
      target = [0, 0.4, 0.3];
  }
  const d = [position[0] - target[0], position[1] - target[1], position[2] - target[2]] as const;
  const len = Math.hypot(d[0], d[1], d[2]);
  const clamped = Math.min(MAX_CAMERA_DISTANCE - 1, Math.max(MIN_CAMERA_DISTANCE + 0.5, len));
  if (len > 0 && clamped !== len) {
    const k = clamped / len;
    position = [target[0] + d[0] * k, target[1] + d[1] * k, target[2] + d[2] * k];
  }
  return { position, target };
}
