/**
 * Dữ liệu mẫu thiết bị: camera bảng (HLS công khai), cảm biến môi trường (48 số liệu/ngày today), đầu đọc thẻ "Cổng lớp"
 * với check-in RFID của ~80% học sinh đang học lúc 6:45–7:05 ngày today.
 * Mã thiết bị demo cố định (xem DEMO_DEVICE_TOKENS) – mã gốc ghi vào `note` để người dùng demo biết.
 */
import { and, eq } from 'drizzle-orm';
import type { DbOrTx } from '../../lib/db';
import { checkins, classDevices, deviceReadings, students } from '../schema';
import { storedToken } from '../../services/devices';
import { mulberry32 } from '../../services/seating';
import { sortStudentRows } from '../../services/students';
import type { SeedExtContext } from './index';

/** Mã gốc của thiết bị demo (header X-Device-Token) */
export const DEMO_DEVICE_TOKENS = {
  camera: 'demo-camera-token',
  sensor: 'demo-sensor-token',
  rfid: 'demo-rfid-token',
} as const;

export const DEMO_STREAM_URL = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

const pad2 = (n: number) => String(n).padStart(2, '0');
const round1 = (n: number) => Math.round(n * 10) / 10;

export function seedDevices(db: DbOrTx, ctx: SeedExtContext): void {
  const rng = mulberry32(ctx.seed + 101);
  /** ISO UTC của giờ:phút (giờ VN) trong ngày today */
  const vn = (hh: number, mm: number, ss = 0) => new Date(`${ctx.today}T${pad2(hh)}:${pad2(mm)}:${pad2(ss)}+07:00`).toISOString();
  const createdAt = `${ctx.today}T01:00:00.000Z`;

  // Camera bảng
  db.insert(classDevices)
    .values({
      classId: ctx.classId,
      kind: 'camera',
      name: 'Camera bảng',
      streamUrl: DEMO_STREAM_URL,
      streamType: 'hls',
      token: storedToken(DEMO_DEVICE_TOKENS.camera),
      position: JSON.stringify({ x: 0, y: 2.6, z: -3.5, ry: 0 }),
      isActive: true,
      note: `Luồng HLS mẫu công khai (Mux). Token demo: ${DEMO_DEVICE_TOKENS.camera}`,
      lastSeenAt: null,
      createdAt,
    })
    .run();

  // Cảm biến môi trường: 48 số liệu, 30 phút/lần
  const readings: Array<{ at: string; metrics: Record<string, number> }> = [];
  for (let i = 0; i < 48; i++) {
    const hh = Math.floor(i / 2);
    const mm = (i % 2) * 30;
    const h = hh + mm / 60;
    const day = Math.max(0, Math.sin(((h - 6) / 16) * Math.PI)); // 0 ban đêm → 1 khoảng 14h
    const inClass = (h >= 7 && h < 11.5) || (h >= 13.5 && h < 17);
    const temperature = Math.min(31, Math.max(26, round1(26 + 5 * day + (rng() - 0.5) * 0.6)));
    const humidity = Math.min(75, Math.max(55, Math.round(75 - 20 * day + (rng() - 0.5) * 4)));
    const noise = Math.round(inClass ? 55 + rng() * 15 : 40 + rng() * 8);
    const co2 = Math.round(inClass ? 800 + rng() * 300 : 500 + rng() * 120);
    readings.push({ at: vn(hh, mm), metrics: { temperature, humidity, noise, co2 } });
  }
  const sensor = db
    .insert(classDevices)
    .values({
      classId: ctx.classId,
      kind: 'sensor',
      name: 'Cảm biến môi trường',
      streamUrl: '',
      streamType: '',
      token: storedToken(DEMO_DEVICE_TOKENS.sensor),
      position: JSON.stringify({ x: 3.2, y: 2.2, z: 0, ry: -90 }),
      isActive: true,
      note: `Nhiệt độ (°C), độ ẩm (%), tiếng ồn (dB), CO₂ (ppm) mỗi 30 phút. Token demo: ${DEMO_DEVICE_TOKENS.sensor}`,
      lastSeenAt: readings[readings.length - 1]!.at,
      createdAt,
    })
    .returning({ id: classDevices.id })
    .get();
  db.insert(deviceReadings)
    .values(readings.map((r) => ({ deviceId: sensor.id, at: r.at, metrics: JSON.stringify(r.metrics) })))
    .run();

  // Đầu đọc thẻ "Cổng lớp" + check-in RFID
  const active = sortStudentRows(
    db
      .select()
      .from(students)
      .where(and(eq(students.classId, ctx.classId), eq(students.status, 'active')))
      .all(),
  );
  const rows: Array<{ studentId: number; at: string }> = [];
  for (const s of active) {
    if (rng() >= 0.8) continue;
    const minute = Math.floor(rng() * 21); // 6:45 → 7:05
    const total = 6 * 60 + 45 + minute;
    rows.push({ studentId: s.id, at: vn(Math.floor(total / 60), total % 60, Math.floor(rng() * 60)) });
  }
  rows.sort((a, b) => a.at.localeCompare(b.at));
  const reader = db
    .insert(classDevices)
    .values({
      classId: ctx.classId,
      kind: 'rfid',
      name: 'Cổng lớp',
      streamUrl: '',
      streamType: '',
      token: storedToken(DEMO_DEVICE_TOKENS.rfid),
      position: JSON.stringify({ x: -2.6, y: 1.3, z: 3.6, ry: 90 }),
      isActive: true,
      note: `Đầu đọc thẻ RFID cạnh cửa lớp. Token demo: ${DEMO_DEVICE_TOKENS.rfid}`,
      lastSeenAt: rows.length ? rows[rows.length - 1]!.at : null,
      createdAt,
    })
    .returning({ id: classDevices.id })
    .get();
  if (rows.length) {
    db.insert(checkins)
      .values(rows.map((r) => ({ classId: ctx.classId, studentId: r.studentId, at: r.at, source: 'rfid' as const, deviceId: reader.id, note: '' })))
      .run();
  }
}
