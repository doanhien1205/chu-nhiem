import { asc, desc, eq } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { classes } from '../db/schema';
import { notFound } from '../lib/errors';
import type { ClassInfo } from '../../shared/types';
import { toClassInfo, type ClassRow } from './mappers';

export function listClasses(db: DbOrTx): ClassInfo[] {
  return db
    .select()
    .from(classes)
    .orderBy(desc(classes.isCurrent), desc(classes.schoolYear), asc(classes.name), asc(classes.id))
    .all()
    .map(toClassInfo);
}

export function getClassRow(db: DbOrTx, id: number): ClassRow | undefined {
  return db.select().from(classes).where(eq(classes.id, id)).get();
}

/** Lấy lớp theo id, 404 nếu không có */
export function requireClassRow(db: DbOrTx, id: number | undefined): ClassRow {
  const row = id === undefined ? undefined : getClassRow(db, id);
  if (!row) throw notFound('Lớp');
  return row;
}

export function getCurrentClassRow(db: DbOrTx): ClassRow | undefined {
  return db.select().from(classes).where(eq(classes.isCurrent, true)).orderBy(desc(classes.updatedAt)).get();
}

type ClassDates = Pick<ClassInfo, 'hk1Start' | 'hk1End' | 'hk2Start' | 'hk2End'>;

/** hk1Start < hk1End < hk2Start < hk2End (so sánh chuỗi YYYY-MM-DD) */
export function semesterDatesValid(d: ClassDates): boolean {
  return d.hk1Start < d.hk1End && d.hk1End < d.hk2Start && d.hk2Start < d.hk2End;
}
