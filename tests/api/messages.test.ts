import { describe, expect, it } from 'vitest';
import { and, eq, isNull } from 'drizzle-orm';
import { seedDatabase } from '../../src/server/db/seed-data';
import { guardians, messageTemplates, messages, students, violations } from '../../src/server/db/schema';
import { SETTING_KEYS } from '../../src/server/services/settings';
import { DEFAULT_MESSAGE_TEMPLATES } from '../../src/shared/constants';
import type { Message, MessagePreview, MessageTemplate, SendResult, StudentWithGuardians } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, type ApiErrorBody } from './helpers';
import { OAUTH_TOKEN, OA_CS, OA_TEMPLATE, ZBS_SEND, makeZaloTestApp } from './zaloFake';

const FUTURE = '2030-01-01T00:00:00.000Z';
const PAST = '2020-01-01T00:00:00.000Z';

/** App đã seed lớp 7A; trả về học sinh HS001 kèm phụ huynh */
async function seededApp() {
  const t = makeZaloTestApp();
  const seeded = seedDatabase(t.ctx.db);
  const hs001 = t.ctx.db.select().from(students).where(eq(students.code, 'HS001')).get()!;
  const student = await json<StudentWithGuardians>(await t.request(`/api/students/${hs001.id}`));
  return { ...t, classId: seeded.classId, student };
}

function connectOa(t: ReturnType<typeof makeZaloTestApp>, extra: Partial<Record<string, unknown>> = {}) {
  t.ctx.settings.set(SETTING_KEYS.zaloOa, {
    appId: 'app1',
    appSecret: 'secret1',
    oaId: 'oa1',
    accessToken: 'at1',
    refreshToken: 'rt1',
    expiresAt: FUTURE,
    oaName: 'OA Test',
    oaSecretKey: '',
    oauthState: null,
    ...extra,
  });
}

describe('API /messages – xem trước và gửi', () => {
  it('POST /messages/preview kết xuất tên phụ huynh chính, tên học sinh và liệt kê mọi phụ huynh', async () => {
    const { request, student } = await seededApp();
    const res = await request('/api/messages/preview', jsonInit('POST', { studentId: student.id, templateKey: 'thong_bao_chung', params: { noi_dung: 'Họp phụ huynh ngày 30/10' } }));
    expect(res.status).toBe(200);
    const p = await json<MessagePreview>(res);
    const primary = student.guardians.find((g) => g.isPrimary)!;
    expect(p.body).toContain(primary.name);
    expect(p.body).toContain(student.fullName);
    expect(p.body).toContain('Họp phụ huynh ngày 30/10');
    expect(p.body).toContain('lớp 7A');
    expect(p.recipients).toHaveLength(student.guardians.length);
    expect(p.recipients[0]).toMatchObject({ guardianId: primary.id, isPrimary: true, phone: primary.phone });
  });

  it('preview tự điền số buổi nghỉ, bảng điểm, kết quả học tập, học kì từ dữ liệu', async () => {
    const { request, student } = await seededApp();
    const res = await request(
      '/api/messages/preview',
      jsonInit('POST', { studentId: student.id, body: 'Nghỉ {{so_buoi_nghi}} buổi. {{hoc_ki}}. KQ: {{ket_qua_hoc_tap}}.\n{{bang_diem}}' }),
    );
    const p = await json<MessagePreview>(res);
    expect(p.body).toMatch(/Nghỉ \d+ buổi/);
    expect(p.body).toContain('học kì I');
    expect(p.body).toMatch(/Toán: \d+,\d/);
    expect(p.body).toMatch(/GDTC: (Đ|CĐ)/);
  });

  it('preview: thiếu cả mẫu lẫn nội dung → 400; mẫu không tồn tại → 400; học sinh không tồn tại → 404', async () => {
    const { request, student } = await seededApp();
    expect((await request('/api/messages/preview', jsonInit('POST', { studentId: student.id }))).status).toBe(400);
    expect((await request('/api/messages/preview', jsonInit('POST', { studentId: student.id, templateKey: 'khong_co' }))).status).toBe(400);
    expect((await request('/api/messages/preview', jsonInit('POST', { studentId: 999999, body: 'x' }))).status).toBe(404);
  });

  it('kênh manual (mặc định): tạo tin manual_pending kèm deep link zalo.me/84…; mark-sent → sent', async () => {
    const { request, ctx, student } = await seededApp();
    const primary = student.guardians.find((g) => g.isPrimary)!;
    const res = await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], templateKey: 'thong_bao_chung', params: { noi_dung: 'Thử' } }));
    expect(res.status).toBe(200);
    const { results } = await json<{ results: SendResult[] }>(res);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ studentId: student.id, status: 'manual_pending', channel: 'manual', recipientName: primary.name, error: null });
    expect(results[0]!.deepLink).toBe(`https://zalo.me/84${primary.phone.slice(1)}`);
    const row = ctx.db.select().from(messages).where(eq(messages.id, results[0]!.messageId)).get()!;
    expect(row.status).toBe('manual_pending');
    expect(row.body).toContain(primary.name);
    expect(row.sentAt).toBeNull();

    const marked = await json<Message>(await request(`/api/messages/${row.id}/mark-sent`, { method: 'POST' }));
    expect(marked.status).toBe('sent');
    expect(marked.sentAt).toBeTruthy();
    // đã gửi rồi → không đánh dấu lại
    expect((await request(`/api/messages/${row.id}/mark-sent`, { method: 'POST' })).status).toBe(400);
    expect((await request('/api/messages/999999/mark-sent', { method: 'POST' })).status).toBe(404);
  });

  it('kênh mock: sent với providerMessageId mock-<n>; allGuardians gửi cho mọi phụ huynh có notify', async () => {
    const { request, ctx, student } = await seededApp();
    const r1 = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], body: 'Xin chào {{ten_ph}}', channel: 'mock' })));
    expect(r1.results[0]!.status).toBe('sent');
    const row = ctx.db.select().from(messages).where(eq(messages.id, r1.results[0]!.messageId)).get()!;
    expect(row.providerMessageId).toMatch(/^mock-\d+$/);
    expect(row.sentAt).toBeTruthy();
    expect(row.channel).toBe('mock');

    const notify = student.guardians.filter((g) => g.notify);
    const r2 = await json<{ results: SendResult[] }>(
      await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], body: 'Xin chào {{ten_ph}}', channel: 'mock', allGuardians: true })),
    );
    expect(r2.results).toHaveLength(notify.length);
    expect(new Set(r2.results.map((r) => r.recipientName))).toEqual(new Set(notify.map((g) => g.name)));
  });

  it('học sinh chưa có phụ huynh → SendResult failed (vẫn ghi log); học sinh không tồn tại → 404', async () => {
    const t = makeZaloTestApp();
    const cls = await createTestClass(t.app);
    const st = await createTestStudent(t.app, cls.id, { fullName: 'Không Phụ Huynh' });
    const { results } = await json<{ results: SendResult[] }>(await t.request('/api/messages/send', jsonInit('POST', { studentIds: [st.id], body: 'x', channel: 'mock' })));
    expect(results[0]).toMatchObject({ studentId: st.id, status: 'failed', error: 'Học sinh chưa có phụ huynh' });
    expect((await t.request('/api/messages/send', jsonInit('POST', { studentIds: [999999], body: 'x' }))).status).toBe(404);
  });

  it('kênh OA: gọi /v3.0/oa/message/cs với user_id + access_token; sent → cập nhật violations.parentNotifiedAt', async () => {
    const t = await seededApp();
    const { request, ctx, fake, student } = t;
    connectOa(t);
    const primary = student.guardians.find((g) => g.isPrimary)!;
    ctx.db.update(guardians).set({ zaloUserId: 'uid-primary' }).where(eq(guardians.id, primary.id)).run();
    const v = ctx.db
      .select()
      .from(violations)
      .where(and(eq(violations.studentId, student.id), isNull(violations.parentNotifiedAt)))
      .get();
    let violationId = v?.id;
    if (!violationId) {
      violationId = ctx.db
        .insert(violations)
        .values({ studentId: student.id, date: '2026-10-20', title: 'Đi học muộn', points: 2, severity: 'nhe', measure: 'nhac_nho' })
        .returning()
        .get().id;
    }
    fake.on('POST', OA_CS, () => ({ error: 0, message: 'Success', data: { message_id: 'oa-msg-1', user_id: 'uid-primary', sent_time: '1' } }));

    const { results } = await json<{ results: SendResult[] }>(
      await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], templateKey: 'vi_pham', channel: 'oa', relatedType: 'violation', relatedId: violationId })),
    );
    expect(results[0]).toMatchObject({ status: 'sent', channel: 'oa', error: null });
    const call = fake.callsTo('POST', OA_CS)[0]!;
    expect(call.headers['access_token']).toBe('at1');
    const body = call.json<{ recipient: { user_id: string }; message: { text: string } }>();
    expect(body.recipient.user_id).toBe('uid-primary');
    expect(body.message.text).toContain(student.fullName);
    const row = ctx.db.select().from(messages).where(eq(messages.id, results[0]!.messageId)).get()!;
    expect(row.providerMessageId).toBe('oa-msg-1');
    expect(row.relatedType).toBe('violation');
    expect(ctx.db.select().from(violations).where(eq(violations.id, violationId)).get()!.parentNotifiedAt).toBeTruthy();
  });

  it('kênh OA: phụ huynh chưa ghép user_id → failed có deep link; Zalo trả -230 → failed với thông điệp tiếng Việt', async () => {
    const t = await seededApp();
    const { request, ctx, fake, student } = t;
    connectOa(t);
    const primary = student.guardians.find((g) => g.isPrimary)!;
    ctx.db.update(guardians).set({ zaloUserId: null }).where(eq(guardians.id, primary.id)).run();
    const r1 = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], body: 'x', channel: 'oa' })));
    expect(r1.results[0]!.status).toBe('failed');
    expect(r1.results[0]!.error).toContain('chưa được ghép');
    expect(r1.results[0]!.deepLink).toBe(`https://zalo.me/84${primary.phone.slice(1)}`);
    expect(fake.count('POST', OA_CS)).toBe(0);

    ctx.db.update(guardians).set({ zaloUserId: 'uid-230' }).where(eq(guardians.id, primary.id)).run();
    fake.on('POST', OA_CS, () => ({ error: -230, message: 'User has not interacted with the OA in the past 7 days' }));
    const r2 = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], body: 'x', channel: 'oa' })));
    expect(r2.results[0]!.status).toBe('failed');
    expect(r2.results[0]!.error).toContain('7 ngày');
    expect(r2.results[0]!.error).toContain('-230');
    expect(r2.results[0]!.deepLink).toContain('https://zalo.me/84');
    // không thử ZBS qua UID vì tin tự soạn không có mẫu ZNS
    expect(fake.count('POST', OA_TEMPLATE)).toBe(0);
  });

  it('kênh OA: -230 nhưng mẫu có mã ZNS → gửi ZBS template qua UID với template_data theo zns_param_map', async () => {
    const t = await seededApp();
    const { request, ctx, fake, student } = t;
    connectOa(t);
    const primary = student.guardians.find((g) => g.isPrimary)!;
    ctx.db.update(guardians).set({ zaloUserId: 'uid-x' }).where(eq(guardians.id, primary.id)).run();
    ctx.db
      .update(messageTemplates)
      .set({ znsTemplateId: '777', znsParamMap: JSON.stringify({ customer: 'ten_ph', student: 'ten_hs', content: 'noi_dung', lop: 'Lớp {{lop}}' }) })
      .where(eq(messageTemplates.key, 'thong_bao_chung'))
      .run();
    fake.on('POST', OA_CS, () => ({ error: -232, message: 'User has not interacted with the OA' }));
    fake.on('POST', OA_TEMPLATE, () => ({ error: 0, message: 'Success', data: { message_id: 'uid-msg-1' } }));
    const { results } = await json<{ results: SendResult[] }>(
      await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], templateKey: 'thong_bao_chung', params: { noi_dung: 'Họp' }, channel: 'oa' })),
    );
    expect(results[0]).toMatchObject({ status: 'sent', error: null });
    const body = fake.callsTo('POST', OA_TEMPLATE)[0]!.json<{ user_id: string; template_id: string; template_data: Record<string, string> }>();
    expect(body.user_id).toBe('uid-x');
    expect(body.template_id).toBe('777');
    expect(body.template_data).toEqual({ customer: expect.stringContaining(primary.name), student: student.fullName, content: 'Họp', lop: 'Lớp 7A' });
  });

  it('kênh OA: access token hết hạn → làm mới đúng 1 lần, lưu cặp token mới rồi gửi', async () => {
    const t = await seededApp();
    const { request, ctx, fake, student } = t;
    connectOa(t, { expiresAt: PAST });
    const primary = student.guardians.find((g) => g.isPrimary)!;
    ctx.db.update(guardians).set({ zaloUserId: 'uid-1' }).where(eq(guardians.id, primary.id)).run();
    fake.on('POST', OAUTH_TOKEN, (call) => {
      expect(call.headers['secret_key']).toBe('secret1');
      const form = call.form();
      expect(form.get('grant_type')).toBe('refresh_token');
      expect(form.get('refresh_token')).toBe('rt1');
      expect(form.get('app_id')).toBe('app1');
      return { access_token: 'at2', refresh_token: 'rt2', expires_in: '90000' };
    });
    fake.on('POST', OA_CS, (call) => (call.headers['access_token'] === 'at2' ? { error: 0, data: { message_id: 'm2' } } : { error: -216, message: 'Access token is invalid' }));

    const { results } = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], body: 'x', channel: 'oa' })));
    expect(results[0]!.status).toBe('sent');
    expect(fake.count('POST', OAUTH_TOKEN)).toBe(1);
    expect(fake.callsTo('POST', OA_CS).map((c) => c.headers['access_token'])).toEqual(['at2']);
    const oa = ctx.settings.zaloOa();
    expect(oa.accessToken).toBe('at2');
    expect(oa.refreshToken).toBe('rt2');
    expect(Date.parse(oa.expiresAt!)).toBeGreaterThan(Date.now() + 80000 * 1000);
  });

  it('kênh OA: Zalo trả -220 dù token "còn hạn" → làm mới 1 lần rồi gọi lại', async () => {
    const t = await seededApp();
    const { request, ctx, fake, student } = t;
    connectOa(t);
    const primary = student.guardians.find((g) => g.isPrimary)!;
    ctx.db.update(guardians).set({ zaloUserId: 'uid-1' }).where(eq(guardians.id, primary.id)).run();
    fake.on('POST', OAUTH_TOKEN, () => ({ access_token: 'at9', refresh_token: 'rt9', expires_in: '90000' }));
    fake.on('POST', OA_CS, (call) => (call.headers['access_token'] === 'at9' ? { error: 0, data: { message_id: 'm9' } } : { error: -220, message: 'access_token is expired or removed' }));
    const { results } = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], body: 'x', channel: 'oa' })));
    expect(results[0]!.status).toBe('sent');
    expect(fake.count('POST', OAUTH_TOKEN)).toBe(1);
    expect(fake.count('POST', OA_CS)).toBe(2);
    expect(ctx.settings.zaloOa().accessToken).toBe('at9');
  });

  it('kênh OA chưa kết nối → failed với hướng dẫn kết nối (không ném 500)', async () => {
    const t = await seededApp();
    const { request, ctx, student } = t;
    const primary = student.guardians.find((g) => g.isPrimary)!;
    ctx.db.update(guardians).set({ zaloUserId: 'uid-1' }).where(eq(guardians.id, primary.id)).run();
    const res = await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], body: 'x', channel: 'oa' }));
    expect(res.status).toBe(200);
    const { results } = await json<{ results: SendResult[] }>(res);
    expect(results[0]!.status).toBe('failed');
    expect(results[0]!.error).toContain('Chưa kết nối Zalo OA');
  });

  it('kênh ZNS: gọi business.openapi với phone 84…, template_id, template_data, tracking_id; mẫu chưa có mã ZNS → failed', async () => {
    const t = await seededApp();
    const { request, ctx, fake, student } = t;
    connectOa(t);
    ctx.settings.set(SETTING_KEYS.zaloProvider, 'zns');
    const primary = student.guardians.find((g) => g.isPrimary)!;
    ctx.db
      .update(messageTemplates)
      .set({ znsTemplateId: '333', znsParamMap: JSON.stringify({ customer: 'ten_ph', student: 'ten_hs', date: 'ngay' }) })
      .where(eq(messageTemplates.key, 'nghi_hoc'))
      .run();
    fake.on('POST', ZBS_SEND, () => ({ error: 0, message: 'Success', data: { msg_id: 'zns-1', sent_time: '1' } }));

    const { results } = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], templateKey: 'nghi_hoc', params: { noi_dung: 'không phép' } })));
    expect(results[0]).toMatchObject({ status: 'sent', channel: 'zns' });
    const call = fake.callsTo('POST', ZBS_SEND)[0]!;
    expect(call.headers['access_token']).toBe('at1');
    const body = call.json<{ phone: string; template_id: string; template_data: Record<string, string>; tracking_id: string }>();
    expect(body.phone).toBe(`84${primary.phone.slice(1)}`);
    expect(body.template_id).toBe('333');
    expect(body.template_data.student).toBe(student.fullName);
    expect(body.template_data.date).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(body.tracking_id).toMatch(/^cn-\d+-\d+$/);
    expect(body.tracking_id.length).toBeLessThanOrEqual(48);
    expect(ctx.db.select().from(messages).where(eq(messages.id, results[0]!.messageId)).get()!.providerMessageId).toBe('zns-1');

    const r2 = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], templateKey: 'khen_thuong', params: { noi_dung: 'Giấy khen' } })));
    expect(r2.results[0]!.status).toBe('failed');
    expect(r2.results[0]!.error).toContain('chưa cấu hình ZNS');

    fake.on('POST', ZBS_SEND, () => ({ error: -118, message: 'Tài khoản Zalo không tồn tại' }));
    const r3 = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], templateKey: 'nghi_hoc' })));
    expect(r3.results[0]!.status).toBe('failed');
    expect(r3.results[0]!.error).toContain('không có tài khoản Zalo');
  });

  it('POST /messages/:id/retry gửi lại tin lỗi qua kênh hiện tại và giữ nguyên nội dung', async () => {
    const t = await seededApp();
    const { request, ctx, student } = t;
    connectOa(t);
    const primary = student.guardians.find((g) => g.isPrimary)!;
    ctx.db.update(guardians).set({ zaloUserId: null }).where(eq(guardians.id, primary.id)).run();
    const { results } = await json<{ results: SendResult[] }>(await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], body: 'Nội dung gốc {{ten_hs}}', channel: 'oa' })));
    expect(results[0]!.status).toBe('failed');
    const id = results[0]!.messageId;
    const before = ctx.db.select().from(messages).where(eq(messages.id, id)).get()!;

    ctx.settings.set(SETTING_KEYS.zaloProvider, 'mock');
    const retried = await json<Message>(await request(`/api/messages/${id}/retry`, { method: 'POST' }));
    expect(retried).toMatchObject({ id, status: 'sent', channel: 'mock', error: null, body: before.body });
    expect(retried.providerMessageId).toMatch(/^mock-/);
    // đã gửi → không retry nữa
    expect((await request(`/api/messages/${id}/retry`, { method: 'POST' })).status).toBe(400);
  });

  it('GET /classes/:classId/messages lọc theo status, studentId, limit; sắp xếp mới nhất trước', async () => {
    const { request, classId, student } = await seededApp();
    const all = await json<Message[]>(await request(`/api/classes/${classId}/messages`));
    expect(all.length).toBeGreaterThan(0);
    for (let i = 1; i < all.length; i++) expect(all[i - 1]!.createdAt >= all[i]!.createdAt).toBe(true);

    await request('/api/messages/send', jsonInit('POST', { studentIds: [student.id], body: 'x', channel: 'mock' }));
    const sent = await json<Message[]>(await request(`/api/classes/${classId}/messages?status=sent&studentId=${student.id}`));
    expect(sent.length).toBeGreaterThanOrEqual(1);
    expect(sent.every((m) => m.status === 'sent' && m.studentId === student.id)).toBe(true);
    expect(sent[0]!.body).toBe('x');

    const limited = await json<Message[]>(await request(`/api/classes/${classId}/messages?limit=2`));
    expect(limited).toHaveLength(2);
    expect((await request(`/api/classes/${classId}/messages?status=abc`)).status).toBe(400);
    expect((await request(`/api/classes/${classId}/messages?from=2026-1-1`)).status).toBe(400);
    expect((await request('/api/classes/999999/messages')).status).toBe(404);
    const none = await json<Message[]>(await request(`/api/classes/${classId}/messages?from=2031-01-01`));
    expect(none).toHaveLength(0);
  });
});

describe('API /message-templates', () => {
  it('GET tự tạo bộ mẫu mặc định khi bảng trống', async () => {
    const { request, ctx } = makeZaloTestApp();
    expect(ctx.db.select().from(messageTemplates).all()).toHaveLength(0);
    const list = await json<MessageTemplate[]>(await request('/api/message-templates'));
    expect(list).toHaveLength(DEFAULT_MESSAGE_TEMPLATES.length);
    expect(list.map((t) => t.key)).toEqual(DEFAULT_MESSAGE_TEMPLATES.map((t) => t.key));
    expect(list.every((t) => t.isSystem && t.znsTemplateId === '' && Object.keys(t.znsParamMap).length === 0)).toBe(true);
  });

  it('PUT upsert theo key: sửa mẫu hệ thống, thêm mẫu riêng, xoá mẫu riêng không còn trong danh sách, giữ mẫu hệ thống thiếu', async () => {
    const { request } = makeZaloTestApp();
    await request('/api/message-templates');
    const r1 = await request(
      '/api/message-templates',
      jsonInit('PUT', {
        templates: [
          { key: 'vi_pham', name: 'Vi phạm (sửa)', body: 'Em {{ten_hs}} vi phạm {{noi_dung}}', znsTemplateId: '123', znsParamMap: { student: 'ten_hs' } },
          { key: 'hop_ph', name: 'Mời họp', body: 'Mời {{ten_ph}} họp' },
          { key: 'tam', name: 'Tạm', body: 'tạm' },
        ],
      }),
    );
    expect(r1.status).toBe(200);
    const l1 = await json<MessageTemplate[]>(r1);
    expect(l1).toHaveLength(DEFAULT_MESSAGE_TEMPLATES.length + 2);
    expect(l1.find((t) => t.key === 'vi_pham')).toMatchObject({ name: 'Vi phạm (sửa)', znsTemplateId: '123', znsParamMap: { student: 'ten_hs' }, isSystem: true });
    expect(l1.find((t) => t.key === 'hop_ph')).toMatchObject({ isSystem: false, body: 'Mời {{ten_ph}} họp' });

    const l2 = await json<MessageTemplate[]>(await request('/api/message-templates', jsonInit('PUT', { templates: [{ key: 'hop_ph', name: 'Mời họp 2', body: 'x' }] })));
    expect(l2.find((t) => t.key === 'tam')).toBeUndefined();
    expect(l2.find((t) => t.key === 'hop_ph')?.name).toBe('Mời họp 2');
    expect(l2.filter((t) => t.isSystem)).toHaveLength(DEFAULT_MESSAGE_TEMPLATES.length);

    const bad = await request('/api/message-templates', jsonInit('PUT', { templates: [{ key: 'Sai Khoá', name: 'x', body: 'y' }] }));
    expect(bad.status).toBe(400);
    const dup = await request('/api/message-templates', jsonInit('PUT', { templates: [{ key: 'a', name: 'x', body: 'y' }, { key: 'a', name: 'x', body: 'y' }] }));
    expect(dup.status).toBe(400);
    expect((await json<ApiErrorBody>(dup)).error.message).toContain('trùng');
  });

  it('POST reset-defaults khôi phục nội dung mẫu hệ thống, giữ mẫu riêng và cấu hình ZNS', async () => {
    const { request } = makeZaloTestApp();
    await request('/api/message-templates', jsonInit('PUT', { templates: [{ key: 'vi_pham', name: 'Đổi', body: 'đổi', znsTemplateId: '5' }, { key: 'rieng', name: 'Riêng', body: 'r' }] }));
    const list = await json<MessageTemplate[]>(await request('/api/message-templates/reset-defaults', { method: 'POST' }));
    const vp = list.find((t) => t.key === 'vi_pham')!;
    const def = DEFAULT_MESSAGE_TEMPLATES.find((t) => t.key === 'vi_pham')!;
    expect(vp.body).toBe(def.body);
    expect(vp.name).toBe(def.name);
    expect(vp.znsTemplateId).toBe('5');
    expect(list.find((t) => t.key === 'rieng')).toBeDefined();
  });
});
