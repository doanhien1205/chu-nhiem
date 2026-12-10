/**
 * Dịch vụ thiết bị trong lớp (camera, cảm biến, đầu đọc thẻ), số liệu cảm biến và check-in (docs/DESIGN.md mục 9.1).
 *
 * Mã thiết bị: sinh ngẫu nhiên 32 byte (hex), chỉ trả về một lần khi tạo/cấp lại. DB lưu cột `token` dạng
 * `<sha256 hex>:<4 ký tự cuối của mã gốc>` để vừa xác thực bằng hash vừa hiển thị được `tokenMasked`.
 */
import { createHash, randomBytes } from 'node:crypto';
import { and, asc, desc, eq, gte, lt, lte, sql } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { checkins, classDevices, deviceReadings, students } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { parseJson } from '../lib/util';
import type { Checkin, CheckinSource, ClassDevice, DevicePosition, DeviceReading } from '../../shared/types';
import type { StudentRow } from './mappers';

export type DeviceRow = typeof classDevices.$inferSelect;
export type DeviceReadingRow = typeof deviceReadings.$inferSelect;
export type CheckinRow = typeof checkins.$inferSelect;

export const DEFAULT_DEVICE_POSITION: DevicePosition = { x: 0, y: 2.5, z: 0, ry: 0 };
/** Hai lần check-in của cùng học sinh cách nhau dưới mức này được coi là trùng */
export const CHECKIN_DUPLICATE_WINDOW_MS = 5 * 60 * 1000;
export const DEFAULT_READINGS_LIMIT = 200;
export const MAX_READINGS_LIMIT = 2000;

// ---------- Mã thiết bị ----------

export function generateDeviceToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Giá trị lưu trong cột `token`: "<sha256 hex>:<4 ký tự cuối>" */
export function storedToken(token: string): string {
  return `${hashToken(token)}:${token.slice(-4)}`;
}

/** "••••" + 4 ký tự cuối của mã gốc ('' nếu thiết bị chưa có mã) */
export function maskStoredToken(stored: string): string {
  const i = stored.lastIndexOf(':');
  const last4 = i >= 0 ? stored.slice(i + 1) : '';
  return last4 ? '••••' + last4 : '';
}

export function findDeviceByToken(db: DbOrTx, token: string): DeviceRow | undefined {
  const t = token.trim();
  if (!t) return undefined;
  return db.select().from(classDevices).where(eq(classDevices.token, storedToken(t))).get();
}

// ---------- Thời gian ----------

/** Khoảng [from, to) ISO UTC của một ngày theo giờ Việt Nam */
export function vnDayRange(date: string): { from: string; to: string } {
  const start = new Date(`${date}T00:00:00+07:00`);
  return { from: start.toISOString(), to: new Date(start.getTime() + 86_400_000).toISOString() };
}

/** Chuẩn hoá thời điểm về ISO UTC; thiếu → fallback; sai định dạng → 400 */
export function normalizeIsoTime(v: string | undefined | null, fallback: Date): string {
  if (v === undefined || v === null || v.trim() === '') return fallback.toISOString();
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw badRequest('Thời điểm không hợp lệ (cần ISO 8601)', { at: v });
  return d.toISOString();
}

/** HH:mm theo giờ Việt Nam */
export function timeVN(iso: string): string {
  return new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000).toISOString().slice(11, 16);
}

// ---------- Mappers ----------

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function normalizePosition(raw: unknown): DevicePosition {
  const r = isRecord(raw) ? raw : {};
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  return {
    x: num(r.x, DEFAULT_DEVICE_POSITION.x),
    y: num(r.y, DEFAULT_DEVICE_POSITION.y),
    z: num(r.z, DEFAULT_DEVICE_POSITION.z),
    ry: num(r.ry, DEFAULT_DEVICE_POSITION.ry),
  };
}

export function normalizeMetrics(raw: unknown): DeviceReading['metrics'] {
  const out: DeviceReading['metrics'] = {};
  if (!isRecord(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

export function toDeviceReading(r: DeviceReadingRow): DeviceReading {
  return { id: r.id, deviceId: r.deviceId, at: r.at, metrics: normalizeMetrics(parseJson<unknown>(r.metrics, {})) };
}

export function toClassDevice(r: DeviceRow, latestReading: DeviceReading | null): ClassDevice {
  return {
    id: r.id,
    classId: r.classId,
    kind: r.kind,
    name: r.name,
    streamUrl: r.streamUrl,
    streamType: r.streamType,
    tokenMasked: maskStoredToken(r.token),
    position: normalizePosition(parseJson<unknown>(r.position, {})),
    isActive: r.isActive,
    note: r.note,
    lastSeenAt: r.lastSeenAt ?? null,
    createdAt: r.createdAt,
    latestReading,
  };
}

export function toCheckin(r: CheckinRow, studentName: string): Checkin {
  return {
    id: r.id,
    classId: r.classId,
    studentId: r.studentId,
    studentName,
    at: r.at,
    source: r.source,
    deviceId: r.deviceId ?? null,
    note: r.note,
  };
}

// ---------- Thiết bị ----------

export function getDeviceRow(db: DbOrTx, id: number): DeviceRow | undefined {
  return db.select().from(classDevices).where(eq(classDevices.id, id)).get();
}

export function requireDeviceRow(db: DbOrTx, id: number | undefined): DeviceRow {
  const row = id === undefined ? undefined : getDeviceRow(db, id);
  if (!row) throw notFound('Thiết bị');
  return row;
}

/** Bản ghi số liệu mới nhất của thiết bị */
export function latestReading(db: DbOrTx, deviceId: number): DeviceReading | null {
  const row = db.select().from(deviceReadings).where(eq(deviceReadings.deviceId, deviceId)).orderBy(desc(deviceReadings.at), desc(deviceReadings.id)).limit(1).get();
  return row ? toDeviceReading(row) : null;
}

export function deviceWithLatest(db: DbOrTx, row: DeviceRow): ClassDevice {
  return toClassDevice(row, latestReading(db, row.id));
}

/** Thiết bị của lớp (kèm số liệu mới nhất), theo thứ tự tạo */
export function listDevices(db: DbOrTx, classId: number): ClassDevice[] {
  return db
    .select()
    .from(classDevices)
    .where(eq(classDevices.classId, classId))
    .orderBy(asc(classDevices.id))
    .all()
    .map((r) => deviceWithLatest(db, r));
}

// ---------- Số liệu cảm biến ----------

export function insertReading(db: DbOrTx, deviceId: number, at: string, metrics: DeviceReading['metrics']): DeviceReadingRow {
  return db.insert(deviceReadings).values({ deviceId, at, metrics: JSON.stringify(metrics) }).returning().get();
}

export interface ReadingFilters {
  /** ISO hoặc YYYY-MM-DD (cả ngày theo giờ VN) */
  from?: string;
  to?: string;
  limit?: number;
}

const isDateOnly = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Số liệu của thiết bị, mới nhất trước; limit mặc định 200 (tối đa 2000) */
export function listReadings(db: DbOrTx, deviceId: number, f: ReadingFilters = {}): DeviceReading[] {
  const conds = [eq(deviceReadings.deviceId, deviceId)];
  if (f.from) conds.push(gte(deviceReadings.at, isDateOnly(f.from) ? vnDayRange(f.from).from : normalizeIsoTime(f.from, new Date())));
  if (f.to) conds.push(isDateOnly(f.to) ? lt(deviceReadings.at, vnDayRange(f.to).to) : lte(deviceReadings.at, normalizeIsoTime(f.to, new Date())));
  const limit = Math.min(MAX_READINGS_LIMIT, Math.max(1, f.limit ?? DEFAULT_READINGS_LIMIT));
  return db
    .select()
    .from(deviceReadings)
    .where(and(...conds))
    .orderBy(desc(deviceReadings.at), desc(deviceReadings.id))
    .limit(limit)
    .all()
    .map(toDeviceReading);
}

// ---------- Check-in ----------

export function getCheckinRow(db: DbOrTx, id: number): CheckinRow | undefined {
  return db.select().from(checkins).where(eq(checkins.id, id)).get();
}

export function requireCheckinRow(db: DbOrTx, id: number | undefined): CheckinRow {
  const row = id === undefined ? undefined : getCheckinRow(db, id);
  if (!row) throw notFound('Check-in');
  return row;
}

/** Check-in của lớp trong một ngày (giờ VN), kèm tên học sinh; sớm nhất trước */
export function listCheckins(db: DbOrTx, classId: number, date: string): Checkin[] {
  const range = vnDayRange(date);
  return db
    .select({ c: checkins, studentName: students.fullName })
    .from(checkins)
    .innerJoin(students, eq(students.id, checkins.studentId))
    .where(and(eq(checkins.classId, classId), gte(checkins.at, range.from), lt(checkins.at, range.to)))
    .orderBy(asc(checkins.at), asc(checkins.id))
    .all()
    .map((r) => toCheckin(r.c, r.studentName));
}

/** Check-in gần nhất của học sinh trong cửa sổ ±5 phút quanh `at` (phát hiện quẹt thẻ lặp) */
export function findRecentCheckin(db: DbOrTx, studentId: number, at: string): CheckinRow | undefined {
  const t = new Date(at).getTime();
  const from = new Date(t - CHECKIN_DUPLICATE_WINDOW_MS).toISOString();
  const to = new Date(t + CHECKIN_DUPLICATE_WINDOW_MS).toISOString();
  return db
    .select()
    .from(checkins)
    .where(and(eq(checkins.studentId, studentId), gte(checkins.at, from), lte(checkins.at, to)))
    .orderBy(asc(checkins.at), asc(checkins.id))
    .get();
}

export interface CheckinInsert {
  classId: number;
  studentId: number;
  at: string;
  source: CheckinSource;
  deviceId: number | null;
  note: string;
}

export function insertCheckin(db: DbOrTx, v: CheckinInsert): CheckinRow {
  return db.insert(checkins).values(v).returning().get();
}

/** Tìm học sinh theo mã trong lớp, không phân biệt hoa thường */
export function findStudentByCodeCI(db: DbOrTx, classId: number, code: string): StudentRow | undefined {
  const needle = code.trim().toLowerCase();
  if (!needle) return undefined;
  return db
    .select()
    .from(students)
    .where(and(eq(students.classId, classId), sql`lower(${students.code}) = ${needle}`))
    .get();
}
