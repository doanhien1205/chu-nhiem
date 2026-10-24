import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from './client';
import { attendance, classes, conductAssessments, guardians, messageTemplates, messages, scoreRecords, settings, students, subjects, violations } from './schema';
import { DEFAULT_SEED_OPTIONS, averageHk, buildSeedData, parseCliArgs, seedDatabase, seedOptionsFromArgs } from './seed-data';

describe('seedDatabase', () => {
  let db: Db;
  let close: () => void;

  beforeEach(() => {
    const opened = openDatabase(':memory:');
    db = opened.db;
    close = () => opened.sqlite.close();
  });
  afterEach(() => close());

  it('tạo lớp 7A với 36 học sinh, mã HS và thứ tự tên tiếng Việt', () => {
    const result = seedDatabase(db);
    expect(result.skipped).toBe(false);
    const cls = db.select().from(classes).all();
    expect(cls).toHaveLength(1);
    expect(cls[0]).toMatchObject({ name: '7A', grade: 7, schoolYear: '2026-2027', isCurrent: true, hk1Start: '2026-09-05', hk2End: '2027-05-31' });

    const list = db.select().from(students).orderBy(students.sortOrder).all();
    expect(list).toHaveLength(36);
    expect(list[0]?.code).toBe('HS001');
    expect(list[35]?.code).toBe('HS036');
    expect(new Set(list.map((s) => s.fullName)).size).toBe(36);
    expect(list.filter((s) => s.gender === 'nam').length).toBe(18);
    expect(list.every((s) => s.dob?.startsWith('2014-'))).toBe(true);
    expect(list.filter((s) => s.status === 'transferred_out')).toHaveLength(1);
    expect(list.filter((s) => s.exemptSubjectCodes === '["GDTC"]')).toHaveLength(1);
    expect(list.filter((s) => s.ethnicity !== 'Kinh').length).toBeGreaterThanOrEqual(1);

    const collator = new Intl.Collator('vi');
    const given = (n: string) => n.split(' ').at(-1) ?? n;
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1]!;
      const b = list[i]!;
      expect(collator.compare(given(a.fullName), given(b.fullName)) || collator.compare(a.fullName, b.fullName)).toBeLessThanOrEqual(0);
    }
  });

  it('mỗi học sinh đang học có đủ điểm HK1 ở mọi môn; điểm trong [0,10]; có điểm dưới 5', () => {
    seedDatabase(db);
    const subs = db.select().from(subjects).all();
    expect(subs).toHaveLength(12);
    const active = db.select().from(students).where(eq(students.status, 'active')).all();
    const all = db.select().from(scoreRecords).all();

    for (const s of active) {
      for (const sub of subs) {
        const rows = all.filter((r) => r.studentId === s.id && r.subjectId === sub.id && r.semester === 1);
        const tx = rows.filter((r) => r.kind === 'tx');
        expect(tx, `${s.fullName} – ${sub.code} tx`).toHaveLength(sub.txCount);
        expect(new Set(tx.map((r) => r.seq)).size).toBe(sub.txCount);
        expect(rows.filter((r) => r.kind === 'gk'), `${s.fullName} – ${sub.code} gk`).toHaveLength(1);
        expect(rows.filter((r) => r.kind === 'ck'), `${s.fullName} – ${sub.code} ck`).toHaveLength(1);
        for (const r of rows) {
          if (sub.kind === 'score') {
            expect(r.value).not.toBeNull();
            expect(r.level).toBeNull();
          } else {
            expect(r.value).toBeNull();
            expect(['D', 'CD']).toContain(r.level);
          }
        }
      }
    }
    // HK2 trống khi chưa bật fillSemester2
    expect(all.filter((r) => r.semester === 2)).toHaveLength(0);
    expect(db.select().from(conductAssessments).all()).toHaveLength(0);

    const values = all.map((r) => r.value).filter((v): v is number => v !== null);
    expect(values.every((v) => v >= 0 && v <= 10)).toBe(true);
    expect(values.every((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9)).toBe(true);
    expect(values.some((v) => v < 5)).toBe(true);
    expect(values.some((v) => v >= 9)).toBe(true);
    expect(all.some((r) => r.level === 'CD')).toBe(true);

    // Có học sinh ĐTBmhk một môn < 3,5 (kích hoạt cảnh báo)
    let danger = 0;
    for (const s of active) {
      for (const sub of subs.filter((x) => x.kind === 'score')) {
        const rows = all.filter((r) => r.studentId === s.id && r.subjectId === sub.id && r.semester === 1);
        const tx = rows.filter((r) => r.kind === 'tx').map((r) => r.value as number);
        const gk = rows.find((r) => r.kind === 'gk')?.value as number;
        const ck = rows.find((r) => r.kind === 'ck')?.value as number;
        if (averageHk(tx, gk, ck) < 3.5) danger++;
      }
    }
    expect(danger).toBeGreaterThanOrEqual(1);
  });

  it('chuyên cần, vi phạm, phụ huynh, tin nhắn, cài đặt', () => {
    seedDatabase(db);
    const att = db.select().from(attendance).all();
    expect(att.length).toBeGreaterThanOrEqual(50);
    const byStudent = new Map<number, number>();
    for (const a of att) byStudent.set(a.studentId, (byStudent.get(a.studentId) ?? 0) + 1);
    expect([...byStudent.values()].some((n) => n >= 10)).toBe(true);
    expect(att.every((a) => a.date >= '2026-09-05' && a.date <= DEFAULT_SEED_OPTIONS.today)).toBe(true);
    const recentUnexcused = new Map<number, number>();
    for (const a of att) if (a.kind === 'khong_phep' && a.date >= '2026-09-24') recentUnexcused.set(a.studentId, (recentUnexcused.get(a.studentId) ?? 0) + 1);
    expect([...recentUnexcused.values()].some((n) => n >= 4)).toBe(true);

    const viols = db.select().from(violations).all();
    expect(viols.length).toBeGreaterThanOrEqual(40);
    expect(viols.every((v) => v.date >= '2026-09-07' && v.date <= DEFAULT_SEED_OPTIONS.today && v.typeId !== null)).toBe(true);
    expect(viols.filter((v) => v.severity === 'nang').length).toBeGreaterThanOrEqual(1);
    expect(viols.some((v) => v.measure === 'tu_kiem_diem')).toBe(true);
    expect(viols.some((v) => v.parentNotifiedAt !== null)).toBe(true);

    const gds = db.select().from(guardians).all();
    expect(gds.length).toBeGreaterThanOrEqual(36);
    expect(new Set(gds.map((g) => g.phone)).size).toBe(gds.length);
    expect(gds.every((g) => /^0[379]\d{8}$/.test(g.phone) && g.zaloPhone === g.phone)).toBe(true);
    const primaryPerStudent = new Map<number, number>();
    for (const g of gds) if (g.isPrimary) primaryPerStudent.set(g.studentId, (primaryPerStudent.get(g.studentId) ?? 0) + 1);
    expect(primaryPerStudent.size).toBe(36);
    expect([...primaryPerStudent.values()].every((n) => n === 1)).toBe(true);

    const msgs = db.select().from(messages).all();
    expect(msgs.length).toBeGreaterThanOrEqual(4);
    expect(msgs.every((m) => m.channel === 'manual' && m.relatedType === 'violation' && m.relatedId !== null && !m.body.includes('{{'))).toBe(true);

    expect(db.select().from(messageTemplates).all().every((t) => t.isSystem)).toBe(true);
    const provider = db.select().from(settings).where(eq(settings.key, 'zalo.provider')).get();
    expect(provider && JSON.parse(provider.value)).toBe('manual');
  });

  it('idempotent: seed lần 2 trả về skipped', () => {
    const first = seedDatabase(db);
    const second = seedDatabase(db);
    expect(second.skipped).toBe(true);
    expect(second.classId).toBe(first.classId);
    expect(db.select().from(students).all()).toHaveLength(36);
  });

  it('fillSemester2: có điểm HK2 và rèn luyện HK1/HK2 cho học sinh đang học', () => {
    seedDatabase(db, { fillSemester2: true });
    const active = db.select().from(students).where(eq(students.status, 'active')).all();
    const hk2 = db.select().from(scoreRecords).where(eq(scoreRecords.semester, 2)).all();
    const hk1 = db.select().from(scoreRecords).where(and(eq(scoreRecords.semester, 1), eq(scoreRecords.kind, 'ck'))).all();
    expect(hk2.length).toBeGreaterThan(0);
    expect(hk2.filter((r) => r.kind === 'ck')).toHaveLength(hk1.length);
    const conducts = db.select().from(conductAssessments).all();
    expect(conducts).toHaveLength(active.length * 2);
    expect(new Set(conducts.map((c) => c.level)).size).toBeGreaterThanOrEqual(2);
  });
});

describe('buildSeedData', () => {
  it('tái lập được với cùng hạt, khác hạt cho dữ liệu khác', () => {
    const a = buildSeedData(7);
    const b = buildSeedData(7);
    const c = buildSeedData(8);
    expect(a).toEqual(b);
    expect(a.students.map((s) => s.fullName)).not.toEqual(c.students.map((s) => s.fullName));
  });

  it('tôn trọng studentCount nhỏ', () => {
    const d = buildSeedData(1, { studentCount: 10 });
    expect(d.students).toHaveLength(10);
    expect(d.scores.length).toBeGreaterThan(0);
  });
});

describe('seedOptionsFromArgs', () => {
  it('đọc --hk2, --seed, --today, --students', () => {
    const opts = seedOptionsFromArgs(parseCliArgs(['--hk2', '--seed=5', '--today=2027-03-01', '--students=20', '--force']));
    expect(opts).toEqual({ fillSemester2: true, seed: 5, today: '2027-03-01', studentCount: 20 });
    expect(seedOptionsFromArgs(parseCliArgs([]))).toEqual({ fillSemester2: false });
  });
});
