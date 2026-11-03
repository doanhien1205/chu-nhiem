import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { activityLog } from '../../src/server/db/schema';
import type { AppContext } from '../../src/server/context';
import { activityMiddleware, buildActivitySummary, parseActivityPath } from '../../src/server/services/activity';
import type { ActivityEntry, ContactLog, SendResult, StudentWithGuardians, TimelineItem, Violation } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

const allLogs = (ctx: AppContext) => ctx.db.select().from(activityLog).orderBy(activityLog.id).all();

async function studentWithGuardian(app: Hono, classId: number, fullName: string, phone: string): Promise<StudentWithGuardians> {
  return createTestStudent(app, classId, { fullName, guardians: [{ name: `Mẹ ${fullName.split(' ').at(-1)}`, relation: 'me', phone, isPrimary: true }] });
}

describe('activityMiddleware – ghi dấu vết tự động', () => {
  it('POST /classes/:id/students → create students (summary có "học sinh", bodyKeys, classId/studentId); GET, /auth, lỗi 4xx không ghi', async () => {
    const { app, ctx, request } = makeTestApp();
    const cls = await createTestClass(app);
    const clsLog = allLogs(ctx).at(-1)!;
    expect(clsLog).toMatchObject({ actor: 'gvcn', action: 'create', entity: 'classes', entityId: cls.id, classId: cls.id, summary: `Tạo lớp #${cls.id}` });

    const before = allLogs(ctx).length;
    const st = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình', gender: 'nu' });
    const logs = allLogs(ctx);
    expect(logs).toHaveLength(before + 1);
    const last = logs.at(-1)!;
    expect(last).toMatchObject({ actor: 'gvcn', actorDetail: '', action: 'create', entity: 'students', entityId: st.id, classId: cls.id, studentId: st.id });
    expect(last.summary).toContain('học sinh');
    expect(last.summary).toBe(`Tạo học sinh #${st.id}`);
    const details = JSON.parse(last.details) as { method: string; path: string; status: number; bodyKeys: string[] };
    expect(details).toMatchObject({ method: 'POST', path: `/api/classes/${cls.id}/students`, status: 201 });
    expect(details.bodyKeys).toEqual(expect.arrayContaining(['fullName', 'gender']));
    expect(Object.keys(details).sort()).toEqual(['bodyKeys', 'method', 'path', 'status']);

    // GET không ghi
    expect((await request(`/api/classes/${cls.id}/students`)).status).toBe(200);
    expect((await request(`/api/students/${st.id}`)).status).toBe(200);
    expect((await request(`/api/classes/${cls.id}/activity`)).status).toBe(200);
    expect(allLogs(ctx)).toHaveLength(before + 1);

    // /api/auth/* không ghi (kể cả thành công)
    expect((await request('/api/auth/login', jsonInit('POST', { password: 'bat-ky' }))).status).toBe(200);
    expect((await request('/api/auth/logout', { method: 'POST' })).status).toBe(200);
    expect(allLogs(ctx)).toHaveLength(before + 1);

    // thất bại (400/404) không ghi
    expect((await request(`/api/classes/${cls.id}/students`, jsonInit('POST', {}))).status).toBe(400);
    expect((await request('/api/students/999999', jsonInit('PUT', { note: 'x' }))).status).toBe(404);
    expect(allLogs(ctx)).toHaveLength(before + 1);

    // PUT/DELETE: update/delete, studentId từ /students/:id
    await request(`/api/students/${st.id}`, jsonInit('PUT', { note: 'ghi chú', fullName: 'Trần Thị Bình' }));
    expect(allLogs(ctx).at(-1)).toMatchObject({ action: 'update', entity: 'students', entityId: st.id, studentId: st.id, classId: cls.id, summary: `Cập nhật học sinh #${st.id}` });
    const g = await request(`/api/students/${st.id}/guardians`, jsonInit('POST', { name: 'Bố Bình', relation: 'bo', phone: '0911111111' }));
    expect(g.status).toBe(201);
    const gId = (await json<{ id: number }>(g)).id;
    expect(allLogs(ctx).at(-1)).toMatchObject({ action: 'create', entity: 'guardians', entityId: gId, studentId: st.id, classId: cls.id, summary: `Tạo phụ huynh #${gId}` });
    await request(`/api/guardians/${gId}`, { method: 'DELETE' });
    expect(allLogs(ctx).at(-1)).toMatchObject({ action: 'delete', entity: 'guardians', entityId: gId, classId: cls.id, summary: `Xoá phụ huynh #${gId}` });
  });

  it('bỏ qua khi route đặt activityLogged; động từ cuối đường dẫn → action; body.entries → "(n mục)"; không lưu khoá nhạy cảm', async () => {
    const { ctx } = makeTestApp();
    const h = new Hono();
    h.use('*', activityMiddleware(ctx));
    h.post('/api/things', (c) => {
      c.set('activityLogged', true);
      return c.json({ id: 1 }, 201);
    });
    h.post('/api/seating/4/swap', (c) => c.json({ ok: true }));
    h.put('/api/classes/1/scores', (c) => c.json({ saved: 3 }));
    h.put('/api/zalo/config', (c) => c.json({ ok: true }));
    h.post('/api/messages/send', (c) => c.json({ results: [] }));
    h.post('/api/messages/preview', (c) => c.json({ body: '' }));
    h.post('/api/broken', () => {
      throw new Error('boom');
    });
    h.onError((_e, c) => c.json({ error: 'x' }, 500));

    expect((await h.request('/api/things', jsonInit('POST', { a: 1 }))).status).toBe(201);
    expect(allLogs(ctx)).toHaveLength(0);

    expect((await h.request('/api/seating/4/swap', jsonInit('POST', { seatA: 'r0c0s0', seatB: 'r1c0s0' }))).status).toBe(200);
    let last = allLogs(ctx).at(-1)!;
    expect(last).toMatchObject({ action: 'swap', entity: 'seating', entityId: 4, classId: null, studentId: null, summary: 'Đổi chỗ sơ đồ lớp #4' });
    expect(JSON.parse(last.details)).toEqual({ method: 'POST', path: '/api/seating/4/swap', status: 200, bodyKeys: ['seatA', 'seatB'] });

    expect((await h.request('/api/classes/1/scores', jsonInit('PUT', { entries: [{}, {}, {}] }))).status).toBe(200);
    last = allLogs(ctx).at(-1)!;
    expect(last).toMatchObject({ action: 'update', entity: 'scores', entityId: null, classId: 1, summary: 'Lưu điểm (3 mục)' });

    expect((await h.request('/api/zalo/config', jsonInit('PUT', { appId: 'a', appSecret: 's', accessToken: 't', oaSecretKey: 'k', provider: 'oa' }))).status).toBe(200);
    last = allLogs(ctx).at(-1)!;
    expect(last).toMatchObject({ action: 'update', entity: 'zalo_config', summary: 'Cập nhật cấu hình Zalo' });
    expect((JSON.parse(last.details) as { bodyKeys: string[] }).bodyKeys).toEqual(['appId', 'provider']);

    await h.request('/api/messages/send', jsonInit('POST', { studentIds: [1, 2, 3], templateKey: 'vi_pham' }));
    expect(allLogs(ctx).at(-1)).toMatchObject({ action: 'send', entity: 'messages', summary: 'Gửi tin nhắn (3 học sinh)' });

    const n = allLogs(ctx).length;
    await h.request('/api/messages/preview', jsonInit('POST', { studentId: 1 }));
    expect((await h.request('/api/broken', jsonInit('POST', { a: 1 }))).status).toBe(500);
    expect(allLogs(ctx)).toHaveLength(n);
  });

  it('parseActivityPath / buildActivitySummary suy entity, id, lớp, học sinh, động từ', () => {
    expect(parseActivityPath('/api/classes/1/students')).toEqual({ actor: 'gvcn', entity: 'students', entityId: null, classId: 1, studentId: null, verb: null });
    expect(parseActivityPath('/api/students/5/guardians')).toMatchObject({ entity: 'guardians', entityId: null, studentId: 5, classId: null });
    expect(parseActivityPath('/api/students/5')).toMatchObject({ entity: 'students', entityId: 5, studentId: 5 });
    expect(parseActivityPath('/api/violations/3')).toMatchObject({ entity: 'violations', entityId: 3, studentId: null, verb: null });
    expect(parseActivityPath('/api/fund/items/3/payments')).toMatchObject({ entity: 'fund_payments', entityId: null });
    expect(parseActivityPath('/api/fund/items/3')).toMatchObject({ entity: 'fund_items', entityId: 3 });
    expect(parseActivityPath('/api/classes/2/fund/items')).toMatchObject({ entity: 'fund_items', classId: 2 });
    expect(parseActivityPath('/api/classes/7/current')).toMatchObject({ entity: 'classes', entityId: 7, classId: 7, verb: 'current' });
    expect(parseActivityPath('/api/classes/7')).toMatchObject({ entity: 'classes', entityId: 7, classId: 7, verb: null });
    expect(parseActivityPath('/api/messages/9/mark-sent')).toMatchObject({ entity: 'messages', entityId: 9, verb: 'mark-sent' });
    expect(parseActivityPath('/api/classes/1/students/reorder')).toMatchObject({ entity: 'students', classId: 1, verb: 'reorder' });
    expect(parseActivityPath('/api/classes/1/scores/import')).toMatchObject({ entity: 'scores', classId: 1, verb: 'import' });
    expect(parseActivityPath('/api/seating/4/auto-arrange')).toMatchObject({ entity: 'seating', entityId: 4, verb: 'auto-arrange' });
    expect(parseActivityPath('/api/portal/leave-requests')).toMatchObject({ actor: 'phu_huynh', entity: 'leave-requests' });
    expect(parseActivityPath('/api/alerts/dismiss/low_score:12:2026-10-01')).toMatchObject({ entity: 'alerts', verb: 'dismiss' });
    expect(parseActivityPath('/api/zalo/followers/1234567890/match')).toMatchObject({ entity: 'zalo_followers', entityId: 1234567890, verb: 'match' });
    expect(parseActivityPath('/api/zalo/followers/12345678901234567890/match')).toMatchObject({ entity: 'zalo_followers', entityId: null, verb: 'match' });
    expect(parseActivityPath('/api/classes/1/organization/auto-groups')).toMatchObject({ entity: 'organization', classId: 1, verb: 'auto-groups' });

    expect(buildActivitySummary('create', 'violations', 12, {})).toBe('Tạo vi phạm #12');
    expect(buildActivitySummary('update', 'students', 3, {})).toBe('Cập nhật học sinh #3');
    expect(buildActivitySummary('delete', 'contact-logs', 8, undefined)).toBe('Xoá nhật ký liên lạc #8');
    expect(buildActivitySummary('update', 'scores', null, { entries: [1, 2] })).toBe('Lưu điểm (2 mục)');
    expect(buildActivitySummary('update', 'organization', null, { assignments: [1, 2, 3, 4] })).toBe('Lưu tổ chức lớp (4 mục)');
    expect(buildActivitySummary('send', 'messages', null, { studentIds: [1, 2, 3] })).toBe('Gửi tin nhắn (3 học sinh)');
    expect(buildActivitySummary('duplicate', 'seating', 2, {})).toBe('Nhân bản sơ đồ lớp #2');
    expect(buildActivitySummary('frobnicate', 'widgets', null, {})).toBe('Frobnicate widgets');
  });
});

describe('GET /classes/:classId/activity', () => {
  it('mới nhất trước, kèm tên học sinh; lọc entity/studentId/actor/from/to/limit; tham số sai → 400', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Lê Thị Bình', gender: 'nu' });
    const vRes = await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, title: 'Nói chuyện riêng', date: '2026-10-20' }));
    expect(vRes.status).toBe(201);
    const v = await json<Violation>(vRes);
    expect((await request(`/api/classes/${cls.id}/attendance`, jsonInit('PUT', { date: '2026-10-21', entries: [{ studentId: binh.id, session: 'sang', kind: 'co_phep' }] }))).status).toBe(200);

    const all = await json<ActivityEntry[]>(await request(`/api/classes/${cls.id}/activity`));
    expect(all.map((e) => e.entity)).toEqual(['attendance', 'violations', 'students', 'students', 'classes']);
    for (let i = 1; i < all.length; i++) expect(all[i - 1]!.at >= all[i]!.at).toBe(true);
    expect(all[0]).toMatchObject({ actor: 'gvcn', action: 'update', entity: 'attendance', classId: cls.id, studentId: null, studentName: null, summary: 'Lưu chuyên cần (1 mục)' });
    expect(all[1]).toMatchObject({ action: 'create', entity: 'violations', entityId: v.id, studentId: an.id, studentName: 'Nguyễn Văn An', summary: `Tạo vi phạm #${v.id}` });
    expect(all[1]!.details).toMatchObject({ method: 'POST', status: 201, bodyKeys: ['studentId', 'title', 'date'] });

    const onlyV = await json<ActivityEntry[]>(await request(`/api/classes/${cls.id}/activity?entity=violations`));
    expect(onlyV.map((e) => e.id)).toEqual([all[1]!.id]);
    const ofBinh = await json<ActivityEntry[]>(await request(`/api/classes/${cls.id}/activity?studentId=${binh.id}`));
    expect(ofBinh).toHaveLength(1);
    expect(ofBinh[0]).toMatchObject({ entity: 'students', entityId: binh.id, studentName: 'Lê Thị Bình' });
    expect(await json<ActivityEntry[]>(await request(`/api/classes/${cls.id}/activity?actor=phu_huynh`))).toEqual([]);
    expect(await json<ActivityEntry[]>(await request(`/api/classes/${cls.id}/activity?actor=gvcn`))).toHaveLength(5);
    expect(await json<ActivityEntry[]>(await request(`/api/classes/${cls.id}/activity?limit=2`))).toHaveLength(2);
    expect(await json<ActivityEntry[]>(await request(`/api/classes/${cls.id}/activity?from=2030-01-01`))).toEqual([]);
    expect(await json<ActivityEntry[]>(await request(`/api/classes/${cls.id}/activity?to=2000-01-01`))).toEqual([]);
    expect(await json<ActivityEntry[]>(await request(`/api/classes/${cls.id}/activity?from=2000-01-01&to=2099-12-31`))).toHaveLength(5);

    expect((await request(`/api/classes/${cls.id}/activity?actor=ai_do`)).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/activity?studentId=abc`)).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/activity?from=2026-13-01`)).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/activity?from=2026-10-02&to=2026-10-01`)).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/activity?limit=0`)).status).toBe(400);
    expect((await request('/api/classes/9999/activity')).status).toBe(404);
  });
});

describe('GET /students/:id/timeline', () => {
  it('gộp vi phạm, chuyên cần, liên lạc, khen thưởng, tin nhắn; mới nhất trước; lọc kinds và from/to', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await studentWithGuardian(app, cls.id, 'Nguyễn Văn An', '0912345678');
    const guardianId = an.guardians[0]!.id;

    expect((await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, title: 'Đánh nhau', severity: 'nang', date: '2026-10-20', points: 10, measure: 'phe_binh' }))).status).toBe(201);
    expect((await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, title: 'Đi muộn', severity: 'vua', date: '2026-10-18' }))).status).toBe(201);
    expect(
      (await request(`/api/classes/${cls.id}/attendance`, jsonInit('PUT', { date: '2026-10-21', entries: [{ studentId: an.id, session: 'sang', kind: 'khong_phep', reason: 'Không lý do' }] }))).status,
    ).toBe(200);
    const cl = await request(`/api/students/${an.id}/contact-logs`, jsonInit('POST', { date: '2026-10-22', channel: 'goi_dien', subject: 'Báo vi phạm', content: 'Đã gọi mẹ An trao đổi', guardianId, outcome: 'PH hứa nhắc nhở' }));
    expect(cl.status).toBe(201);
    expect((await request(`/api/classes/${cls.id}/commendations`, jsonInit('POST', { studentId: an.id, date: '2026-10-15', kind: 'tuyen_duong_lop', title: 'Giúp bạn học tập' }))).status).toBe(201);
    const send = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [an.id], body: 'Xin chào {{ten_ph}}', channel: 'mock' })));
    expect(send.results[0]?.status).toBe('sent');

    const items = await json<TimelineItem[]>(await request(`/api/students/${an.id}/timeline`));
    expect(new Set(items.map((i) => i.kind))).toEqual(new Set(['violation', 'attendance', 'contact', 'commendation', 'message']));
    expect(items).toHaveLength(6);
    for (let i = 1; i < items.length; i++) expect(items[i - 1]!.at >= items[i]!.at).toBe(true);
    expect(items[0]!.kind).toBe('message'); // sentAt = bây giờ
    expect(items[0]!.title).toBe('Gửi tin Zalo: Tin tự soạn');
    expect(items[0]!.link).toBe('/tin-nhan');
    expect(items.map((i) => i.kind).slice(1)).toEqual(['contact', 'attendance', 'violation', 'violation', 'commendation']);

    const danhNhau = items.find((i) => i.title.includes('Đánh nhau'))!;
    expect(danhNhau).toMatchObject({ kind: 'violation', at: '2026-10-20T00:00:00', severity: 'danger', link: `/vi-pham?tab=list&studentId=${an.id}` });
    expect(danhNhau.detail).toContain('-10 điểm');
    expect(danhNhau.detail).toContain('Phê bình');
    expect(items.find((i) => i.title.includes('Đi muộn'))!.severity).toBe('warning');
    const att = items.find((i) => i.kind === 'attendance')!;
    expect(att).toMatchObject({ at: '2026-10-21T00:00:00', title: 'Nghỉ học không phép (buổi sáng)', detail: 'Không lý do', severity: 'warning', link: '/chuyen-can' });
    const contact = items.find((i) => i.kind === 'contact')!;
    expect(contact.title).toBe('Gọi điện: Báo vi phạm');
    expect(contact.detail).toContain('Đã gọi mẹ An trao đổi');
    expect(contact.detail).toContain('PH: Mẹ An');
    expect(contact.link).toBe(`/hoc-sinh/${an.id}?tab=lien-lac`);
    expect(items.find((i) => i.kind === 'commendation')).toMatchObject({ title: 'Khen thưởng: Giúp bạn học tập', severity: 'info', link: `/vi-pham?tab=khen-thuong&studentId=${an.id}` });
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);

    const filtered = await json<TimelineItem[]>(await request(`/api/students/${an.id}/timeline?kinds=violation,contact`));
    expect(filtered.map((i) => i.kind)).toEqual(['contact', 'violation', 'violation']);
    const ranged = await json<TimelineItem[]>(await request(`/api/students/${an.id}/timeline?from=2026-10-21&to=2026-10-22`));
    expect(ranged.map((i) => i.kind)).toEqual(['contact', 'attendance']);
    // kind 'activity' chỉ gộp khi yêu cầu: các dòng activity_log gắn học sinh (tạo vi phạm, liên lạc...)
    const withActivity = await json<TimelineItem[]>(await request(`/api/students/${an.id}/timeline?kinds=activity`));
    expect(withActivity.length).toBeGreaterThanOrEqual(3);
    expect(withActivity.every((i) => i.kind === 'activity')).toBe(true);

    expect((await request(`/api/students/${an.id}/timeline?kinds=violation,foo`)).status).toBe(400);
    expect((await request(`/api/students/${an.id}/timeline?from=2026-10-30&to=2026-10-01`)).status).toBe(400);
    expect((await request('/api/students/999999/timeline')).status).toBe(404);
  });
});

describe('Nhật ký liên lạc /contact-logs', () => {
  it('POST/GET/PUT/DELETE; guardianId lạ → 400; kèm studentName/guardianName; lọc studentId/from/to/channel', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await studentWithGuardian(app, cls.id, 'Nguyễn Văn An', '0912345678');
    const binh = await studentWithGuardian(app, cls.id, 'Lê Thị Bình', '0987654321');
    const gAn = an.guardians[0]!;
    const gBinh = binh.guardians[0]!;

    // phụ huynh của học sinh khác → 400
    const wrong = await request(`/api/students/${an.id}/contact-logs`, jsonInit('POST', { date: '2026-10-20', content: 'x', guardianId: gBinh.id }));
    expect(wrong.status).toBe(400);
    expect((await json<ApiErrorBody>(wrong)).error.code).toBe('bad_request');
    expect((await request(`/api/students/${an.id}/contact-logs`, jsonInit('POST', { date: '2026-10-20', content: 'x', guardianId: 999999 }))).status).toBe(400);
    // validation
    expect((await request(`/api/students/${an.id}/contact-logs`, jsonInit('POST', { date: '2026-10-20', content: '' }))).status).toBe(400);
    expect((await request(`/api/students/${an.id}/contact-logs`, jsonInit('POST', { date: '20/10/2026', content: 'x' }))).status).toBe(400);
    expect((await request('/api/students/999999/contact-logs', jsonInit('POST', { date: '2026-10-20', content: 'x' }))).status).toBe(404);

    const created = await request(
      `/api/students/${an.id}/contact-logs`,
      jsonInit('POST', { date: '2026-10-20', channel: 'goi_dien', subject: 'Báo vi phạm', content: 'Đã gọi trao đổi', guardianId: gAn.id }),
    );
    expect(created.status).toBe(201);
    const a = await json<ContactLog>(created);
    expect(a).toMatchObject({
      studentId: an.id,
      guardianId: gAn.id,
      date: '2026-10-20',
      channel: 'goi_dien',
      direction: 'gvcn_den_ph',
      subject: 'Báo vi phạm',
      content: 'Đã gọi trao đổi',
      outcome: '',
      followUpDate: null,
      studentName: 'Nguyễn Văn An',
      guardianName: gAn.name,
    });
    expect(a.createdAt).toBeTruthy();

    const b = await json<ContactLog>(
      await request(`/api/students/${binh.id}/contact-logs`, jsonInit('POST', { date: '2026-10-01', channel: 'zalo', direction: 'ph_den_gvcn', content: 'PH hỏi lịch thi', followUpDate: '' })),
    );
    expect(b).toMatchObject({ studentId: binh.id, guardianId: null, guardianName: null, channel: 'zalo', direction: 'ph_den_gvcn', followUpDate: null, studentName: 'Lê Thị Bình' });

    const list = await json<ContactLog[]>(await request(`/api/classes/${cls.id}/contact-logs`));
    expect(list.map((x) => x.id)).toEqual([a.id, b.id]); // ngày giảm dần
    expect((await json<ContactLog[]>(await request(`/api/classes/${cls.id}/contact-logs?studentId=${an.id}`))).map((x) => x.id)).toEqual([a.id]);
    expect((await json<ContactLog[]>(await request(`/api/classes/${cls.id}/contact-logs?channel=zalo`))).map((x) => x.id)).toEqual([b.id]);
    expect((await json<ContactLog[]>(await request(`/api/classes/${cls.id}/contact-logs?from=2026-10-10`))).map((x) => x.id)).toEqual([a.id]);
    expect((await json<ContactLog[]>(await request(`/api/classes/${cls.id}/contact-logs?from=2026-10-01&to=2026-10-19`))).map((x) => x.id)).toEqual([b.id]);
    expect((await request(`/api/classes/${cls.id}/contact-logs?channel=thu_tay`)).status).toBe(400);
    expect((await request('/api/classes/9999/contact-logs')).status).toBe(404);

    // PUT từng phần
    const put = await request(`/api/contact-logs/${a.id}`, jsonInit('PUT', { outcome: 'PH đồng ý phối hợp', followUpDate: '2026-10-30' }));
    expect(put.status).toBe(200);
    const updated = await json<ContactLog>(put);
    expect(updated).toMatchObject({ id: a.id, subject: 'Báo vi phạm', content: 'Đã gọi trao đổi', outcome: 'PH đồng ý phối hợp', followUpDate: '2026-10-30', guardianName: gAn.name });
    expect((await request(`/api/contact-logs/${a.id}`, jsonInit('PUT', { guardianId: gBinh.id }))).status).toBe(400);
    expect((await request(`/api/contact-logs/${a.id}`, jsonInit('PUT', { guardianId: null }))).status).toBe(200);
    expect((await json<ContactLog>(await request(`/api/contact-logs/${a.id}`, jsonInit('PUT', {})))).guardianId).toBeNull();
    expect((await request(`/api/contact-logs/${a.id}`, jsonInit('PUT', { content: '' }))).status).toBe(400);
    expect((await request('/api/contact-logs/999999', jsonInit('PUT', { outcome: 'x' }))).status).toBe(404);

    // DELETE
    const del = await request(`/api/contact-logs/${b.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await json(del)).toEqual({ ok: true, id: b.id });
    expect((await json<ContactLog[]>(await request(`/api/classes/${cls.id}/contact-logs`))).map((x) => x.id)).toEqual([a.id]);
    expect((await request(`/api/contact-logs/${b.id}`, { method: 'DELETE' })).status).toBe(404);
  });
});
