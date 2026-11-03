/**
 * Nhật ký liên lạc với phụ huynh (gọi điện, gặp trực tiếp, Zalo, họp, cổng phụ huynh...) – docs/DESIGN.md mục 9.3.
 */
import { and, desc, eq, gte, lte } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx } from '../lib/db';
import { contactLogs, guardians, students } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { nowIso } from '../lib/util';
import type { contactLogInputSchema } from '../../shared/schemas';
import type { ContactChannel, ContactLog } from '../../shared/types';

export type ContactLogInput = z.infer<typeof contactLogInputSchema>;
export type ContactLogRow = typeof contactLogs.$inferSelect;

export function toContactLog(r: ContactLogRow, names: { studentName?: string; guardianName?: string | null } = {}): ContactLog {
  return {
    id: r.id,
    studentId: r.studentId,
    guardianId: r.guardianId ?? null,
    date: r.date,
    channel: r.channel,
    direction: r.direction,
    subject: r.subject,
    content: r.content,
    outcome: r.outcome,
    followUpDate: r.followUpDate ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    studentName: names.studentName,
    guardianName: names.guardianName ?? null,
  };
}

export interface ContactLogFilters {
  studentId?: number;
  from?: string;
  to?: string;
  channel?: ContactChannel;
}

/** Nhật ký liên lạc của lớp (ngày giảm dần rồi id giảm dần) kèm tên học sinh / phụ huynh */
export function listContactLogs(db: DbOrTx, classId: number, f: ContactLogFilters = {}): ContactLog[] {
  const conds = [eq(students.classId, classId)];
  if (f.studentId !== undefined) conds.push(eq(contactLogs.studentId, f.studentId));
  if (f.from) conds.push(gte(contactLogs.date, f.from));
  if (f.to) conds.push(lte(contactLogs.date, f.to));
  if (f.channel) conds.push(eq(contactLogs.channel, f.channel));
  return db
    .select({ c: contactLogs, studentName: students.fullName, guardianName: guardians.name })
    .from(contactLogs)
    .innerJoin(students, eq(students.id, contactLogs.studentId))
    .leftJoin(guardians, eq(guardians.id, contactLogs.guardianId))
    .where(and(...conds))
    .orderBy(desc(contactLogs.date), desc(contactLogs.id))
    .all()
    .map((r) => toContactLog(r.c, { studentName: r.studentName, guardianName: r.guardianName }));
}

export function getContactLogRow(db: DbOrTx, id: number): ContactLogRow | undefined {
  return db.select().from(contactLogs).where(eq(contactLogs.id, id)).get();
}

export function requireContactLogRow(db: DbOrTx, id: number): ContactLogRow {
  const row = getContactLogRow(db, id);
  if (!row) throw notFound('Nhật ký liên lạc');
  return row;
}

/** Một bản ghi kèm tên học sinh / phụ huynh (404 nếu không có) */
export function getContactLog(db: DbOrTx, id: number): ContactLog {
  const r = db
    .select({ c: contactLogs, studentName: students.fullName, guardianName: guardians.name })
    .from(contactLogs)
    .innerJoin(students, eq(students.id, contactLogs.studentId))
    .leftJoin(guardians, eq(guardians.id, contactLogs.guardianId))
    .where(eq(contactLogs.id, id))
    .get();
  if (!r) throw notFound('Nhật ký liên lạc');
  return toContactLog(r.c, { studentName: r.studentName, guardianName: r.guardianName });
}

/** guardianId (nếu có) phải là phụ huynh của học sinh → 400 */
export function assertGuardianOfStudent(db: DbOrTx, studentId: number, guardianId: number | null | undefined): void {
  if (guardianId === null || guardianId === undefined) return;
  const g = db.select({ id: guardians.id }).from(guardians).where(and(eq(guardians.id, guardianId), eq(guardians.studentId, studentId))).get();
  if (!g) throw badRequest('Phụ huynh không thuộc học sinh này', { guardianId, studentId });
}

export function createContactLog(db: DbOrTx, studentId: number, input: ContactLogInput): ContactLog {
  assertGuardianOfStudent(db, studentId, input.guardianId);
  const now = nowIso();
  const row = db
    .insert(contactLogs)
    .values({
      studentId,
      guardianId: input.guardianId,
      date: input.date,
      channel: input.channel,
      direction: input.direction,
      subject: input.subject,
      content: input.content,
      outcome: input.outcome,
      followUpDate: input.followUpDate,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
  return getContactLog(db, row.id);
}

export function updateContactLog(db: DbOrTx, existing: ContactLogRow, patch: Partial<ContactLogInput>): ContactLog {
  if (patch.guardianId !== undefined) assertGuardianOfStudent(db, existing.studentId, patch.guardianId);
  db.update(contactLogs)
    .set({
      guardianId: patch.guardianId,
      date: patch.date,
      channel: patch.channel,
      direction: patch.direction,
      subject: patch.subject,
      content: patch.content,
      outcome: patch.outcome,
      followUpDate: patch.followUpDate,
      updatedAt: nowIso(),
    })
    .where(eq(contactLogs.id, existing.id))
    .run();
  return getContactLog(db, existing.id);
}

export function deleteContactLog(db: DbOrTx, id: number): void {
  db.delete(contactLogs).where(eq(contactLogs.id, id)).run();
}
