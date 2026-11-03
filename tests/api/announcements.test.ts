import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { activityLog, messages } from '../../src/server/db/schema';
import { SETTING_KEYS } from '../../src/server/services/settings';
import type { Announcement, SendResult } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

describe('API /announcements', () => {
  it('CRUD: ghim trước rồi mới trước; includeExpired mặc định ẩn thông báo hết hạn; publishAt/expiresAt chuẩn hoá ISO; validate', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const url = `/api/classes/${cls.id}/announcements`;
    const post = (body: unknown) => request(url, jsonInit('POST', body));

    const before = new Date().toISOString();
    const r1 = await post({ title: 'Thu quỹ', body: 'Nộp 300.000 đ', publishAt: '2026-10-01T01:00:00.000Z' });
    expect(r1.status).toBe(201);
    const a1 = await json<Announcement>(r1);
    expect(a1).toMatchObject({ classId: cls.id, title: 'Thu quỹ', body: 'Nộp 300.000 đ', pinned: false, audience: 'tat_ca', publishAt: '2026-10-01T01:00:00.000Z', expiresAt: null, sentCount: 0 });
    const a2 = await json<Announcement>(await post({ title: 'Họp PH', pinned: true, audience: 'phu_huynh', publishAt: '2026-09-20T01:00:00.000Z' }));
    const a3 = await json<Announcement>(await post({ title: 'Mới nhất', publishAt: '2026-10-10' })); // ngày → ISO
    expect(a3.publishAt).toBe('2026-10-10T00:00:00.000Z');
    const a4 = await json<Announcement>(await post({ title: 'Hết hạn', publishAt: '2026-09-01T00:00:00.000Z', expiresAt: '2026-09-15T00:00:00.000Z' }));
    const a5 = await json<Announcement>(await post({ title: 'Còn hạn', publishAt: '2026-09-02T00:00:00.000Z', expiresAt: '2999-01-01' }));
    expect(a5.expiresAt).toBe('2999-01-01T00:00:00.000Z');
    // không gửi publishAt → bây giờ
    const a6 = await json<Announcement>(await post({ title: 'Bây giờ' }));
    expect(a6.publishAt >= before).toBe(true);
    await request(`/api/classes/${other.id}/announcements`, jsonInit('POST', { title: 'Lớp khác', pinned: true }));

    const list = await json<Announcement[]>(await request(url));
    expect(list.map((a) => a.id)).toEqual([a2.id, a6.id, a3.id, a1.id, a5.id]); // a4 hết hạn bị ẩn
    const all = await json<Announcement[]>(await request(`${url}?includeExpired=1`));
    expect(all.map((a) => a.id)).toEqual([a2.id, a6.id, a3.id, a1.id, a5.id, a4.id]);
    expect((await json<Announcement[]>(await request(`${url}?includeExpired=true`))).length).toBe(6);
    expect((await json<Announcement[]>(await request(`${url}?includeExpired=0`))).length).toBe(5);

    expect((await post({ body: 'thiếu tiêu đề' })).status).toBe(400);
    expect((await post({ title: 'x', publishAt: 'abc' })).status).toBe(400);
    expect((await post({ title: 'x', expiresAt: 'abc' })).status).toBe(400);
    expect((await post({ title: 'x', audience: 'ai_do' })).status).toBe(400);

    // cập nhật từng phần: ghim + đặt hạn đã qua → ẩn dù ghim; ghim xếp trước a2 (publishAt mới hơn)
    const u1 = await json<Announcement>(await request(`/api/announcements/${a1.id}`, jsonInit('PUT', { pinned: true, expiresAt: '2026-09-01T00:00:00.000Z' })));
    expect(u1).toMatchObject({ id: a1.id, pinned: true, expiresAt: '2026-09-01T00:00:00.000Z', title: 'Thu quỹ', body: 'Nộp 300.000 đ', sentCount: 0 });
    expect((await json<Announcement[]>(await request(url))).map((a) => a.id)).toEqual([a2.id, a6.id, a3.id, a5.id]);
    expect((await json<Announcement[]>(await request(`${url}?includeExpired=1`))).map((a) => a.id)).toEqual([a1.id, a2.id, a6.id, a3.id, a5.id, a4.id]);
    const u2 = await json<Announcement>(await request(`/api/announcements/${a1.id}`, jsonInit('PUT', { expiresAt: null, body: 'Sửa' })));
    expect(u2).toMatchObject({ expiresAt: null, body: 'Sửa', pinned: true });
    expect((await json<Announcement[]>(await request(url)))[0]?.id).toBe(a1.id);
    expect((await request(`/api/announcements/${a1.id}`, jsonInit('PUT', { title: '' }))).status).toBe(400);
    expect((await request(`/api/announcements/${a1.id}`, jsonInit('PUT', { publishAt: 'x' }))).status).toBe(400);

    expect(await json(await request(`/api/announcements/${a3.id}`, { method: 'DELETE' }))).toEqual({ ok: true, id: a3.id });
    expect((await request(`/api/announcements/${a3.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await request(`/api/announcements/${a3.id}`, jsonInit('PUT', { title: 'x' }))).status).toBe(404);
    expect((await json<Announcement[]>(await request(url))).map((a) => a.id)).toEqual([a1.id, a2.id, a6.id, a5.id]);
    expect((await request('/api/classes/9999/announcements')).status).toBe(404);
    expect((await request('/api/classes/9999/announcements', jsonInit('POST', { title: 'x' }))).status).toBe(404);
  });

  it('send: gửi cho phụ huynh chính của mọi học sinh đang học qua kênh mock; sentCount = số học sinh có phụ huynh, cộng dồn; ghi activity_log một lần', async () => {
    const { app, ctx, request } = makeTestApp();
    ctx.settings.set(SETTING_KEYS.zaloProvider, 'mock');
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, {
      fullName: 'Nguyễn Văn An',
      guardians: [
        { name: 'Mẹ An', relation: 'me', phone: '0912345678', isPrimary: true },
        { name: 'Bố An', relation: 'bo', phone: '0912345679' },
      ],
    });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình', guardians: [{ name: 'Bố Bình', relation: 'bo', phone: '0987654321' }] });
    const cuong = await createTestStudent(app, cls.id, { fullName: 'Lê Văn Cường' }); // chưa có phụ huynh
    await createTestStudent(app, cls.id, { fullName: 'Phạm Thị Dung', status: 'transferred_out', guardians: [{ name: 'Mẹ Dung', phone: '0911111111' }] });
    const a = await json<Announcement>(await request(`/api/classes/${cls.id}/announcements`, jsonInit('POST', { title: 'Họp phụ huynh', body: '8h Chủ nhật 01/11' })));

    const res = await request(`/api/announcements/${a.id}/send`, { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await json<{ results: SendResult[]; sentCount: number; announcement: Announcement }>(res);
    expect(body.sentCount).toBe(2);
    expect(body.announcement).toMatchObject({ id: a.id, sentCount: 2 });
    expect(body.results.map((r) => [r.studentId, r.status, r.channel]).sort((x, y) => Number(x[0]) - Number(y[0]))).toEqual([
      [an.id, 'sent', 'mock'],
      [binh.id, 'sent', 'mock'],
      [cuong.id, 'failed', 'mock'],
    ]);
    expect(body.results.find((r) => r.studentId === cuong.id)?.error).toContain('chưa có phụ huynh');
    expect(body.results.find((r) => r.studentId === an.id)?.recipientName).toBe('Mẹ An'); // chỉ phụ huynh chính

    const rows = ctx.db.select().from(messages).where(eq(messages.relatedId, a.id)).all();
    expect(rows).toHaveLength(3);
    expect(rows.every((m) => m.relatedType === 'announcement' && m.templateKey === 'thong_bao_chung')).toBe(true);
    const anMsg = rows.find((m) => m.studentId === an.id)!;
    expect(anMsg.body).toContain('Họp phụ huynh\n8h Chủ nhật 01/11');
    expect(anMsg.body).toContain('chị Mẹ An');
    expect(anMsg.body).toContain('Nguyễn Văn An');
    expect(anMsg.body).not.toContain('{{');

    // gửi lần 2 → cộng dồn
    const again = await json<{ sentCount: number; announcement: Announcement }>(await request(`/api/announcements/${a.id}/send`, { method: 'POST' }));
    expect(again.sentCount).toBe(2);
    expect(again.announcement.sentCount).toBe(4);
    expect((await json<Announcement[]>(await request(`/api/classes/${cls.id}/announcements`)))[0]?.sentCount).toBe(4);

    // kênh manual → manual_pending vẫn tính là đã gửi
    ctx.settings.set(SETTING_KEYS.zaloProvider, 'manual');
    const manual = await json<{ results: SendResult[]; sentCount: number }>(await request(`/api/announcements/${a.id}/send`, { method: 'POST' }));
    expect(manual.sentCount).toBe(2);
    expect(manual.results.filter((r) => r.status === 'manual_pending').every((r) => r.deepLink?.startsWith('https://zalo.me/'))).toBe(true);

    // activity_log: service ghi tường minh đúng 1 dòng mỗi lần gửi (middleware không ghi trùng)
    const logs = ctx.db.select().from(activityLog).where(eq(activityLog.entity, 'announcements')).all();
    const sends = logs.filter((l) => l.action === 'send');
    expect(sends).toHaveLength(3);
    expect(sends[0]).toMatchObject({ entityId: a.id, classId: cls.id, summary: 'Gửi thông báo "Họp phụ huynh" tới 2/3 phụ huynh' });

    // lớp không có học sinh đang học → 400; không tồn tại → 404
    const empty = await createTestClass(app, { name: '9C', grade: 9 });
    const b = await json<Announcement>(await request(`/api/classes/${empty.id}/announcements`, jsonInit('POST', { title: 'Trống' })));
    const bad = await request(`/api/announcements/${b.id}/send`, { method: 'POST' });
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.code).toBe('bad_request');
    expect((await request('/api/announcements/9999/send', { method: 'POST' })).status).toBe(404);
  });
});
