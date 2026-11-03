import { describe, expect, it } from 'vitest';
import { and, asc, desc, eq } from 'drizzle-orm';
import { seedDatabase } from '../../src/server/db/seed-data';
import {
  activityLog,
  announcements,
  classes,
  contactLogs,
  fundItems,
  fundPayments,
  fundTransactions,
  guardians,
  leaveRequests,
  seatingLayouts,
  students,
} from '../../src/server/db/schema';
import type { Announcement, ContactLog, LeaveRequest, PortalOverview, PortalSession, PortalSettings, Student } from '../../src/shared/types';
import { json, jsonInit, makeTestApp, type ApiErrorBody, type TestApp } from './helpers';

const TODAY = '2026-10-24';
const NOW_ISO = `${TODAY}T08:00:00.000Z`;

type Seeded = TestApp & { classId: number };

function seededApp(): Seeded {
  const t = makeTestApp();
  t.ctx.now = () => new Date(NOW_ISO);
  const r = seedDatabase(t.ctx.db, { today: TODAY });
  return { ...t, classId: r.classId };
}

/** Bật cổng (qua request GVCN) với các tuỳ chọn thêm */
async function enablePortal(t: Seeded, patch: Partial<PortalSettings> = {}): Promise<PortalSettings> {
  const res = await t.request('/api/portal-settings', jsonInit('PUT', { enabled: true, ...patch }));
  expect(res.status).toBe(200);
  return json<PortalSettings>(res);
}

/** Học sinh active đầu tiên (theo id) có phụ huynh chính + học sinh khác */
function pickStudents(t: Seeded): { student: typeof students.$inferSelect; guardian: typeof guardians.$inferSelect; other: typeof students.$inferSelect } {
  const rows = t.ctx.db
    .select()
    .from(students)
    .where(and(eq(students.classId, t.classId), eq(students.status, 'active')))
    .orderBy(asc(students.id))
    .all();
  for (const s of rows) {
    const g = t.ctx.db
      .select()
      .from(guardians)
      .where(and(eq(guardians.studentId, s.id), eq(guardians.isPrimary, true)))
      .get();
    if (g && g.phone) {
      const other = rows.find((o) => o.id !== s.id)!;
      return { student: s, guardian: g, other };
    }
  }
  throw new Error('Dữ liệu mẫu không có học sinh với phụ huynh chính');
}

/** Lấy phần `name=value` của cookie cn_portal từ Set-Cookie */
function portalCookie(res: Response): string | undefined {
  const raw = res.headers.get('set-cookie') ?? '';
  const part = raw
    .split(/,(?=\s*\w+=)/)
    .map((s) => s.trim())
    .find((s) => s.startsWith('cn_portal='));
  return part?.split(';')[0];
}

function withCookie(cookie: string, init: RequestInit = {}): RequestInit {
  return { ...init, headers: { ...(init.headers as Record<string, string> | undefined), cookie } };
}

async function login(t: Seeded, studentCode: string, phone: string, headers: Record<string, string> = {}): Promise<Response> {
  const init = jsonInit('POST', { studentCode, phone });
  return t.request('/api/portal/login', { ...init, headers: { ...(init.headers as Record<string, string>), ...headers } });
}

async function loginOk(t: Seeded): Promise<{ cookie: string; session: PortalSession; student: typeof students.$inferSelect; guardian: typeof guardians.$inferSelect; other: typeof students.$inferSelect }> {
  const picked = pickStudents(t);
  const res = await login(t, picked.student.code, picked.guardian.phone);
  expect(res.status).toBe(200);
  const cookie = portalCookie(res);
  if (!cookie) throw new Error('Không có cookie cn_portal');
  return { cookie, session: await json<PortalSession>(res), ...picked };
}

describe('API /portal-settings (GVCN)', () => {
  it('GET trả mặc định (tắt, không hiện vi phạm); PUT cập nhật từng phần và giữ các khoá khác', async () => {
    const t = seededApp();
    const res = await t.request('/api/portal-settings');
    expect(res.status).toBe(200);
    const def = await json<PortalSettings>(res);
    expect(def.enabled).toBe(false);
    expect(def.showViolations).toBe(false);
    expect(def.showScores).toBe(true);

    const put = await t.request('/api/portal-settings', jsonInit('PUT', { enabled: true, welcomeMessage: 'Chào phụ huynh' }));
    expect(put.status).toBe(200);
    const next = await json<PortalSettings>(put);
    expect(next.enabled).toBe(true);
    expect(next.welcomeMessage).toBe('Chào phụ huynh');
    expect(next.showScores).toBe(true);

    const again = await json<PortalSettings>(await t.request('/api/portal-settings'));
    expect(again).toEqual(next);

    const bad = await t.request('/api/portal-settings', jsonInit('PUT', { enabled: 'yes' }));
    expect(bad.status).toBe(400);
  });
});

describe('API /portal – đăng nhập', () => {
  it('cổng chưa bật → login 403 portal_disabled; các route khác cũng 403', async () => {
    const t = seededApp();
    const { student, guardian } = pickStudents(t);
    const res = await login(t, student.code, guardian.phone);
    expect(res.status).toBe(403);
    const body = await json<ApiErrorBody>(res);
    expect(body.error.code).toBe('portal_disabled');
    expect(body.error.message).toBe('GVCN chưa bật cổng phụ huynh');
    const me = await t.request('/api/portal/me');
    expect(me.status).toBe(403);
    expect((await json<ApiErrorBody>(me)).error.code).toBe('portal_disabled');
  });

  it('sai mã hoặc sai SĐT → 401 invalid_credentials (thông điệp chung chung); body không hợp lệ → 400', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { student, guardian } = pickStudents(t);
    const wrongPhone = await login(t, student.code, '0900000001');
    expect(wrongPhone.status).toBe(401);
    const b1 = await json<ApiErrorBody>(wrongPhone);
    expect(b1.error.code).toBe('invalid_credentials');
    expect(b1.error.message).toBe('Mã học sinh hoặc số điện thoại không đúng');

    const wrongCode = await login(t, 'KHONGCO', guardian.phone);
    expect(wrongCode.status).toBe(401);
    expect((await json<ApiErrorBody>(wrongCode)).error.code).toBe('invalid_credentials');

    const invalid = await login(t, student.code, 'abc');
    expect(invalid.status).toBe(400);
    expect((await json<ApiErrorBody>(invalid)).error.code).toBe('validation');
  });

  it('5 lần sai trong 15 phút theo (IP, SĐT) → lần tiếp theo 429 too_many_attempts; IP khác không bị chặn', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { student, guardian } = pickStudents(t);
    for (let i = 0; i < 5; i++) {
      const res = await login(t, 'SAI', guardian.phone);
      expect(res.status).toBe(401);
    }
    const blocked = await login(t, student.code, guardian.phone);
    expect(blocked.status).toBe(429);
    expect((await json<ApiErrorBody>(blocked)).error.code).toBe('too_many_attempts');

    // cùng SĐT nhưng IP khác → vẫn đăng nhập được
    const otherIp = await login(t, student.code, guardian.phone, { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' });
    expect(otherIp.status).toBe(200);
    // SĐT khác cùng IP → không bị chặn (khoá theo ip|phone)
    const otherPhone = await login(t, student.code, '0900000002');
    expect(otherPhone.status).toBe(401);
  });

  it('đúng mã (không phân biệt hoa thường) + SĐT phụ huynh chính (dạng +84) → 200 PortalSession + cookie cn_portal; ghi activity_log actor phu_huynh', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { student, guardian } = pickStudents(t);
    const res = await login(t, student.code.toLowerCase(), '+84 ' + guardian.phone.slice(1));
    expect(res.status).toBe(200);
    const session = await json<PortalSession>(res);
    expect(session).toEqual({
      studentId: student.id,
      guardianId: guardian.id,
      studentName: student.fullName,
      guardianName: guardian.name,
      className: '7A',
      schoolYear: '2026-2027',
    });
    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^cn_portal=v1\.\d+\.\d+\.\d+\.[A-Za-z0-9_-]+;/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain(`Max-Age=${7 * 24 * 3600}`);
    expect(setCookie).toContain('Path=/');

    const log = t.ctx.db.select().from(activityLog).where(eq(activityLog.actor, 'phu_huynh')).orderBy(desc(activityLog.id)).get();
    expect(log).toBeDefined();
    expect(log!.actorDetail).toBe(guardian.name);
    expect(log!.studentId).toBe(student.id);
    expect(log!.classId).toBe(t.classId);
    expect(log!.summary).toBe(`Phụ huynh ${guardian.name} đăng nhập cổng`);
    expect(log!.details).not.toContain(guardian.phone);
  });

  it('cùng mã ở hai lớp → ưu tiên lớp hiện tại; SĐT Zalo cũng đăng nhập được', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { student, guardian } = pickStudents(t);
    // lớp cũ (không hiện tại) có học sinh cùng mã và phụ huynh cùng SĐT
    const old = t.ctx.db
      .insert(classes)
      .values({
        name: '6A',
        grade: 6,
        schoolYear: '2025-2026',
        hk1Start: '2025-09-05',
        hk1End: '2026-01-15',
        hk2Start: '2026-01-16',
        hk2End: '2026-05-31',
        isCurrent: false,
      })
      .returning()
      .get();
    const oldStudent = t.ctx.db.insert(students).values({ classId: old.id, code: student.code, fullName: student.fullName }).returning().get();
    t.ctx.db.insert(guardians).values({ studentId: oldStudent.id, name: guardian.name, relation: 'me', phone: '', zaloPhone: guardian.phone, isPrimary: true }).run();

    const res = await login(t, student.code, guardian.phone);
    expect(res.status).toBe(200);
    const session = await json<PortalSession>(res);
    expect(session.studentId).toBe(student.id);
    expect(session.className).toBe('7A');

    // chỉ còn lớp cũ khớp qua zaloPhone → vẫn đăng nhập (vào lớp cũ)
    t.ctx.db.update(guardians).set({ phone: '0999999999', zaloPhone: '' }).where(eq(guardians.id, guardian.id)).run();
    const viaZalo = await login(t, student.code, guardian.phone);
    expect(viaZalo.status).toBe(200);
    expect((await json<PortalSession>(viaZalo)).className).toBe('6A');
  });
});

describe('API /portal – phiên', () => {
  it('GET /portal/me: không cookie → 401 portal_unauthorized; cookie giả → 401; cookie hợp lệ → PortalSession', async () => {
    const t = seededApp();
    await enablePortal(t);
    const noCookie = await t.request('/api/portal/me');
    expect(noCookie.status).toBe(401);
    expect((await json<ApiErrorBody>(noCookie)).error.code).toBe('portal_unauthorized');

    const { cookie, session } = await loginOk(t);
    const me = await t.request('/api/portal/me', withCookie(cookie));
    expect(me.status).toBe(200);
    expect(await json<PortalSession>(me)).toEqual(session);

    // sửa payload (đổi studentId) → chữ ký sai → 401
    const [name, token] = cookie.split('=') as [string, string];
    const parts = token.split('.');
    parts[1] = String(Number(parts[1]) + 1);
    const forged = await t.request('/api/portal/me', withCookie(`${name}=${parts.join('.')}`));
    expect(forged.status).toBe(401);
    expect((await json<ApiErrorBody>(forged)).error.code).toBe('portal_unauthorized');
  });

  it('học sinh/phụ huynh không còn tồn tại → 401; cổng bị tắt sau khi đăng nhập → 403', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { cookie, guardian } = await loginOk(t);
    t.ctx.db.delete(guardians).where(eq(guardians.id, guardian.id)).run();
    const me = await t.request('/api/portal/me', withCookie(cookie));
    expect(me.status).toBe(401);

    const t2 = seededApp();
    await enablePortal(t2);
    const s2 = await loginOk(t2);
    await t2.request('/api/portal-settings', jsonInit('PUT', { enabled: false }));
    const off = await t2.request('/api/portal/overview', withCookie(s2.cookie));
    expect(off.status).toBe(403);
    expect((await json<ApiErrorBody>(off)).error.code).toBe('portal_disabled');
  });

  it('POST /portal/logout xoá cookie; sau đó /portal/me → 401', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { cookie } = await loginOk(t);
    const out = await t.request('/api/portal/logout', withCookie(cookie, { method: 'POST' }));
    expect(out.status).toBe(200);
    expect(await json<{ ok: boolean }>(out)).toEqual({ ok: true });
    const cleared = out.headers.get('set-cookie') ?? '';
    expect(cleared).toContain('cn_portal=');
    expect(cleared).toMatch(/Max-Age=0/i);
    // logout không cần cookie
    expect((await t.request('/api/portal/logout', { method: 'POST' })).status).toBe(200);
  });

  it('cookie cổng phụ huynh không ảnh hưởng tới API GVCN', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { cookie } = await loginOk(t);
    const list = await t.request(`/api/classes/${t.classId}/students`, withCookie(cookie));
    expect(list.status).toBe(200);
    expect((await json<Student[]>(list)).length).toBeGreaterThan(0);
    const settingsRes = await t.request('/api/portal-settings', withCookie(cookie));
    expect(settingsRes.status).toBe(200);
  });
});

describe('API /portal/overview', () => {
  /** Σthu − Σchi hiện có trong sổ quỹ của lớp (seed-ext có thể đã chèn dữ liệu) */
  function balanceOf(t: Seeded): number {
    return t.ctx.db
      .select()
      .from(fundTransactions)
      .where(eq(fundTransactions.classId, t.classId))
      .all()
      .reduce((sum, r) => sum + (r.type === 'thu' ? r.amount : -r.amount), 0);
  }

  /** Chèn sơ đồ, khoản thu, giao dịch, thông báo mẫu cho lớp (vô hiệu dữ liệu seed-ext để kiểm tra chính xác) */
  function seedExtras(t: Seeded, student: typeof students.$inferSelect, other: typeof students.$inferSelect) {
    t.ctx.db.update(seatingLayouts).set({ isActive: false }).where(eq(seatingLayouts.classId, t.classId)).run();
    t.ctx.db.update(fundItems).set({ isActive: false }).where(eq(fundItems.classId, t.classId)).run();
    // dữ liệu mẫu của seed-ext (thông báo, đơn xin phép) không được ảnh hưởng tới kỳ vọng của test
    t.ctx.db.delete(announcements).where(eq(announcements.classId, t.classId)).run();
    t.ctx.db.delete(leaveRequests).where(eq(leaveRequests.studentId, student.id)).run();
    const baseline = balanceOf(t);
    const room = { rows: 3, cols: 4, deskType: 'double', aisles: [1], teacherDesk: 'center', door: 'front-left', windowsSide: 'left' };
    const seats = [
      { id: 'r0c0s0', row: 0, col: 0, side: 0, studentId: other.id, locked: true },
      { id: 'r0c0s1', row: 0, col: 0, side: 1, studentId: student.id },
      { id: 'r0c1s0', row: 0, col: 1, side: 0, studentId: null },
      { id: 'r0c1s1', row: 0, col: 1, side: 1, studentId: 999999 }, // học sinh không tồn tại → coi như trống
    ];
    // sơ đồ cũ không active → không dùng
    t.ctx.db
      .insert(seatingLayouts)
      .values({ classId: t.classId, name: 'Sơ đồ cũ', isActive: false, room: JSON.stringify(room), seats: JSON.stringify([{ id: 'r0c0s0', row: 0, col: 0, side: 0, studentId: student.id }]) })
      .run();
    t.ctx.db
      .insert(seatingLayouts)
      .values({ classId: t.classId, name: 'Sơ đồ HK1', isActive: true, room: JSON.stringify(room), seats: JSON.stringify(seats), updatedAt: NOW_ISO })
      .run();

    const quy = t.ctx.db.insert(fundItems).values({ classId: t.classId, name: 'Quỹ lớp HK1', kind: 'quy_lop', amount: 200000, dueDate: '2026-10-01', semester: 1 }).returning().get();
    const bh = t.ctx.db.insert(fundItems).values({ classId: t.classId, name: 'Bảo hiểm y tế', kind: 'bao_hiem', amount: 700000, dueDate: '2026-10-15' }).returning().get();
    const dp = t.ctx.db.insert(fundItems).values({ classId: t.classId, name: 'Đồng phục', kind: 'dong_phuc', amount: 300000 }).returning().get();
    const old = t.ctx.db.insert(fundItems).values({ classId: t.classId, name: 'Khoản cũ', kind: 'khac', amount: 50000, isActive: false }).returning().get();
    t.ctx.db.insert(fundPayments).values({ itemId: quy.id, studentId: student.id, amount: 120000, paidAt: '2026-09-20' }).run();
    t.ctx.db.insert(fundPayments).values({ itemId: bh.id, studentId: student.id, amount: 0, paidAt: '2026-09-21', exempt: true, note: 'Hộ nghèo' }).run();
    t.ctx.db.insert(fundPayments).values({ itemId: dp.id, studentId: other.id, amount: 300000, paidAt: '2026-09-22' }).run(); // của học sinh khác
    t.ctx.db.insert(fundPayments).values({ itemId: old.id, studentId: student.id, amount: 50000, paidAt: '2026-09-23' }).run();
    t.ctx.db.insert(fundTransactions).values({ classId: t.classId, date: '2026-09-20', type: 'thu', category: 'thu_quy_lop', amount: 5000000 }).run();
    t.ctx.db.insert(fundTransactions).values({ classId: t.classId, date: '2026-10-01', type: 'chi', category: 'van_phong_pham', amount: 1200000 }).run();

    const ann = (v: Partial<typeof announcements.$inferInsert>) =>
      t.ctx.db
        .insert(announcements)
        .values({ classId: t.classId, title: 'TB', body: '', audience: 'tat_ca', publishAt: '2026-10-20T00:00:00.000Z', ...v })
        .run();
    ann({ title: 'Họp phụ huynh', audience: 'phu_huynh', pinned: true });
    ann({ title: 'Thông báo chung', audience: 'tat_ca', publishAt: '2026-10-23T00:00:00.000Z' });
    ann({ title: 'Chỉ học sinh', audience: 'hoc_sinh' });
    ann({ title: 'Đã hết hạn', expiresAt: '2026-10-23T00:00:00.000Z' });
    ann({ title: 'Chưa đăng', publishAt: '2026-11-01T00:00:00.000Z' });
    ann({ title: 'Còn hạn', expiresAt: '2026-12-31T00:00:00.000Z', publishAt: '2026-10-01T00:00:00.000Z' });
    return { quy, bh, dp, baseline };
  }

  it('trả đủ các phần theo cài đặt: điểm, chuyên cần, sơ đồ ẩn danh, quỹ, thông báo; không có vi phạm khi showViolations=false', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { cookie, session, student, other } = await loginOk(t);
    const { quy, bh, dp, baseline } = seedExtras(t, student, other);

    const res = await t.request('/api/portal/overview', withCookie(cookie));
    expect(res.status).toBe(200);
    const ov = await json<PortalOverview>(res);

    expect(ov.session).toEqual(session);
    expect(ov.settings.enabled).toBe(true);
    expect(ov.today).toBe(TODAY);
    expect(ov.classInfo).toEqual({ name: '7A', schoolYear: '2026-2027', schoolName: 'THCS Nguyễn Du', teacherName: 'Nguyễn Thị Hương', teacherPhone: '0912345678' });
    expect(ov.student).toEqual({
      id: student.id,
      code: student.code,
      fullName: student.fullName,
      gender: student.gender,
      role: student.role,
      groupNo: student.groupNo ?? null,
      status: 'active',
    });

    // điểm kì hiện tại (HK1, dữ liệu mẫu đến 24/10)
    expect(ov.scores).not.toBeNull();
    expect(ov.scores!.period).toBe('hk1');
    expect(ov.scores!.subjects.length).toBeGreaterThan(0);
    for (const s of ov.scores!.subjects) {
      expect(s.name).not.toBe('');
      expect(['score', 'comment']).toContain(s.kind);
      if (s.value !== null) expect(s.kind === 'score' ? typeof s.value === 'number' : ['D', 'CD'].includes(String(s.value))).toBe(true);
    }
    expect(ov.scores!.subjects.some((s) => s.value !== null)).toBe(true);
    expect([null, 'T', 'K', 'D', 'CD']).toContain(ov.scores!.academic);
    expect([null, 'T', 'K', 'D', 'CD']).toContain(ov.scores!.conduct);

    // chuyên cần
    expect(ov.attendance).not.toBeNull();
    expect(ov.attendance!.total).toBe(ov.attendance!.excused + ov.attendance!.unexcused);
    expect(ov.attendance!.recent.length).toBeLessThanOrEqual(10);
    expect(ov.attendance!.recent.every((a) => a.studentId === student.id)).toBe(true);
    for (let i = 1; i < ov.attendance!.recent.length; i++) expect(ov.attendance!.recent[i - 1]!.date >= ov.attendance!.recent[i]!.date).toBe(true);

    // vi phạm tắt
    expect(ov.violations).toBeNull();

    // sơ đồ ẩn danh
    expect(ov.seating).not.toBeNull();
    const seating = ov.seating!;
    expect(seating.layoutName).toBe('Sơ đồ HK1');
    expect(seating.room.rows).toBe(3);
    expect(seating.room.deskType).toBe('double');
    expect(seating.mySeatId).toBe('r0c0s1');
    expect(seating.seats).toHaveLength(4);
    for (const seat of seating.seats) {
      expect(Object.keys(seat).sort()).toEqual(['col', 'id', 'initials', 'mine', 'occupied', 'row', 'side']);
      expect(seat).not.toHaveProperty('studentId');
      expect(seat).not.toHaveProperty('name');
      expect(seat.initials.length).toBeLessThanOrEqual(1);
    }
    const mine = seating.seats.find((s) => s.id === 'r0c0s1')!;
    const otherSeat = seating.seats.find((s) => s.id === 'r0c0s0')!;
    const empty = seating.seats.find((s) => s.id === 'r0c1s0')!;
    const ghost = seating.seats.find((s) => s.id === 'r0c1s1')!;
    const initial = (name: string) => name.trim().split(/\s+/).pop()!.charAt(0).toUpperCase();
    expect(mine).toMatchObject({ occupied: true, mine: true, initials: initial(student.fullName) });
    expect(otherSeat).toMatchObject({ occupied: true, mine: false, initials: initial(other.fullName) });
    expect(empty).toMatchObject({ occupied: false, mine: false, initials: '' });
    expect(ghost).toMatchObject({ occupied: false, mine: false, initials: '' });
    // không rò rỉ tên/điểm học sinh khác ở bất kỳ đâu
    const text = JSON.stringify(ov);
    expect(text).not.toContain(other.fullName);
    expect(text).not.toContain(other.code);

    // quỹ: chỉ khoản đang hoạt động, trạng thái của chính học sinh
    expect(ov.fund).not.toBeNull();
    expect(ov.fund!.classBalance).toBe(baseline + 5000000 - 1200000);
    expect(ov.fund!.items.map((i) => i.item.name)).toEqual(['Quỹ lớp HK1', 'Bảo hiểm y tế', 'Đồng phục']);
    const byId = new Map(ov.fund!.items.map((i) => [i.itemId, i]));
    expect(byId.get(quy.id)).toMatchObject({ amountDue: 200000, paid: 120000, status: 'thieu' });
    expect(byId.get(quy.id)!.payments).toHaveLength(1);
    expect(byId.get(quy.id)!.payments[0]!.studentId).toBe(student.id);
    expect(byId.get(bh.id)).toMatchObject({ amountDue: 700000, paid: 0, status: 'mien' });
    expect(byId.get(dp.id)).toMatchObject({ amountDue: 300000, paid: 0, status: 'chua' });
    expect(byId.get(dp.id)!.payments).toEqual([]); // không lấy nộp tiền của học sinh khác

    // thông báo: phu_huynh/tat_ca, đã đăng, chưa hết hạn; ghim trước, mới trước
    expect(ov.announcements.map((a) => a.title)).toEqual(['Họp phụ huynh', 'Thông báo chung', 'Còn hạn']);
    expect(ov.leaveRequests).toEqual([]);
  });

  it('tôn trọng cài đặt: showViolations=true → có vi phạm rút gọn; tắt điểm/sơ đồ/quỹ/thông báo → null/[]', async () => {
    const t = seededApp();
    await enablePortal(t, { showViolations: true, showScores: false, showSeating: false, showFund: false, showAnnouncements: false, showAttendance: false });
    const { cookie, student, other } = await loginOk(t);
    seedExtras(t, student, other);
    const ov = await json<PortalOverview>(await t.request('/api/portal/overview', withCookie(cookie)));
    expect(ov.scores).toBeNull();
    expect(ov.seating).toBeNull();
    expect(ov.fund).toBeNull();
    expect(ov.attendance).toBeNull();
    expect(ov.announcements).toEqual([]);
    expect(ov.violations).not.toBeNull();
    expect(ov.violations!.count).toBeGreaterThanOrEqual(ov.violations!.recent.length);
    expect(ov.violations!.recent.length).toBeLessThanOrEqual(5);
    for (const v of ov.violations!.recent) {
      expect(Object.keys(v).sort()).toEqual(['date', 'id', 'measure', 'severity', 'title']);
    }
    // thông báo tắt → endpoint riêng cũng rỗng
    expect(await json<Announcement[]>(await t.request('/api/portal/announcements', withCookie(cookie)))).toEqual([]);
  });

  it('GET /portal/announcements trả cùng danh sách như overview', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { cookie, student, other } = await loginOk(t);
    seedExtras(t, student, other);
    const res = await t.request('/api/portal/announcements', withCookie(cookie));
    expect(res.status).toBe(200);
    const list = await json<Announcement[]>(res);
    expect(list.map((a) => a.title)).toEqual(['Họp phụ huynh', 'Thông báo chung', 'Còn hạn']);
    expect(list[0]!.pinned).toBe(true);
    expect(list.every((a) => a.classId === t.classId)).toBe(true);
  });
});

describe('API /portal – xin phép & góp ý', () => {
  it('POST /portal/leave-requests → 201 cho_duyet/portal với guardianId từ phiên; GET và overview có đơn; ghi activity_log', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { cookie, student, guardian } = await loginOk(t);
    const res = await t.request(
      '/api/portal/leave-requests',
      withCookie(cookie, jsonInit('POST', { fromDate: '2026-10-26', toDate: '2026-10-27', sessions: 'ca_ngay', reason: 'Về quê có việc gia đình' })),
    );
    expect(res.status).toBe(201);
    const lr = await json<LeaveRequest>(res);
    expect(lr).toMatchObject({
      studentId: student.id,
      studentName: student.fullName,
      guardianId: guardian.id,
      guardianName: guardian.name,
      fromDate: '2026-10-26',
      toDate: '2026-10-27',
      sessions: 'ca_ngay',
      reason: 'Về quê có việc gia đình',
      status: 'cho_duyet',
      source: 'portal',
      teacherNote: '',
      decidedAt: null,
      createdAt: NOW_ISO,
    });

    const list = await json<LeaveRequest[]>(await t.request('/api/portal/leave-requests', withCookie(cookie)));
    expect(list.map((x) => x.id)).toEqual([lr.id]);
    const ov = await json<PortalOverview>(await t.request('/api/portal/overview', withCookie(cookie)));
    expect(ov.leaveRequests.map((x) => x.id)).toEqual([lr.id]);

    const row = t.ctx.db.select().from(leaveRequests).where(eq(leaveRequests.id, lr.id)).get();
    expect(row).toMatchObject({ studentId: student.id, guardianId: guardian.id, status: 'cho_duyet', source: 'portal' });
    const log = t.ctx.db.select().from(activityLog).where(and(eq(activityLog.entity, 'leave_requests'), eq(activityLog.entityId, lr.id))).get();
    expect(log).toMatchObject({ actor: 'phu_huynh', actorDetail: guardian.name, action: 'create', studentId: student.id, classId: t.classId });
    expect(log!.summary).toContain('26/10/2026');

    // sessions mặc định ca_ngay; đơn của học sinh khác không lộ
    const other = t.ctx.db.insert(leaveRequests).values({ studentId: student.id + 1, fromDate: '2026-10-26', toDate: '2026-10-26', reason: 'khác' }).run();
    expect(other.changes).toBe(1);
    const list2 = await json<LeaveRequest[]>(await t.request('/api/portal/leave-requests', withCookie(cookie)));
    expect(list2.every((x) => x.studentId === student.id)).toBe(true);
  });

  it('kiểm tra đơn: fromDate > toDate → 400; quá 30 ngày → 400; thiếu lý do → 400; allowLeaveRequests=false → 403', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { cookie } = await loginOk(t);
    const post = (body: unknown) => t.request('/api/portal/leave-requests', withCookie(cookie, jsonInit('POST', body)));
    expect((await post({ fromDate: '2026-10-27', toDate: '2026-10-26', reason: 'x' })).status).toBe(400);
    expect((await post({ fromDate: '2026-10-01', toDate: '2026-10-31', reason: 'x' })).status).toBe(400);
    const ok = await post({ fromDate: '2026-10-01', toDate: '2026-10-30', reason: 'x' });
    expect(ok.status).toBe(201);
    expect((await post({ fromDate: '2026-10-27', toDate: '2026-10-27', reason: '' })).status).toBe(400);

    await t.request('/api/portal-settings', jsonInit('PUT', { allowLeaveRequests: false }));
    const off = await post({ fromDate: '2026-10-27', toDate: '2026-10-27', reason: 'x' });
    expect(off.status).toBe(403);
    expect((await json<ApiErrorBody>(off)).error.code).toBe('portal_feature_disabled');
    // không cookie → 401
    expect((await t.request('/api/portal/leave-requests', jsonInit('POST', { fromDate: '2026-10-27', toDate: '2026-10-27', reason: 'x' }))).status).toBe(401);
  });

  it('POST /portal/feedback → 201 và tạo contact_log channel cong_phu_huynh / direction ph_den_gvcn; allowFeedback=false → 403', async () => {
    const t = seededApp();
    await enablePortal(t);
    const { cookie, student, guardian } = await loginOk(t);
    const res = await t.request('/api/portal/feedback', withCookie(cookie, jsonInit('POST', { subject: 'Góp ý bữa trưa', content: 'Mong cô xem lại suất ăn.' })));
    expect(res.status).toBe(201);
    const cl = await json<ContactLog>(res);
    expect(cl).toMatchObject({
      studentId: student.id,
      guardianId: guardian.id,
      date: TODAY,
      channel: 'cong_phu_huynh',
      direction: 'ph_den_gvcn',
      subject: 'Góp ý bữa trưa',
      content: 'Mong cô xem lại suất ăn.',
      outcome: '',
      followUpDate: null,
      studentName: student.fullName,
      guardianName: guardian.name,
    });
    const row = t.ctx.db.select().from(contactLogs).where(eq(contactLogs.id, cl.id)).get();
    expect(row).toMatchObject({ studentId: student.id, guardianId: guardian.id, channel: 'cong_phu_huynh', direction: 'ph_den_gvcn' });
    const log = t.ctx.db.select().from(activityLog).where(and(eq(activityLog.entity, 'contact_logs'), eq(activityLog.entityId, cl.id))).get();
    expect(log).toMatchObject({ actor: 'phu_huynh', actorDetail: guardian.name, studentId: student.id });

    expect((await t.request('/api/portal/feedback', withCookie(cookie, jsonInit('POST', { content: '' })))).status).toBe(400);
    await t.request('/api/portal-settings', jsonInit('PUT', { allowFeedback: false }));
    const off = await t.request('/api/portal/feedback', withCookie(cookie, jsonInit('POST', { content: 'x' })));
    expect(off.status).toBe(403);
    expect((await json<ApiErrorBody>(off)).error.code).toBe('portal_feature_disabled');
  });
});
