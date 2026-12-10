import { describe, expect, it } from 'vitest';
import { seedDatabase } from '../../src/server/db/seed-data';
import { alertDismissals } from '../../src/server/db/schema';
import type { Alert, OkResult } from '../../src/shared/types';
import { json, jsonInit, makeTestApp, type ApiErrorBody, type TestApp } from './helpers';

const TODAY = '2026-10-24';

function seededApp(): TestApp & { classId: number } {
  const t = makeTestApp();
  t.ctx.now = () => new Date(`${TODAY}T08:00:00Z`);
  const r = seedDatabase(t.ctx.db, { today: TODAY });
  return { ...t, classId: r.classId };
}

const SEVERITY_RANK = { danger: 0, warning: 1, info: 2 } as const;

describe('API /classes/:classId/alerts', () => {
  it('trả danh sách cảnh báo của lớp mẫu: có low_score, absence; sắp xếp danger → warning → info', async () => {
    const { request, classId } = seededApp();
    const res = await request(`/api/classes/${classId}/alerts`);
    expect(res.status).toBe(200);
    const alerts = await json<Alert[]>(res);
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.some((a) => a.key.startsWith('low_score:'))).toBe(true);
    expect(alerts.some((a) => a.key.startsWith('absence:'))).toBe(true);
    expect(alerts.some((a) => a.severity === 'danger')).toBe(true);
    expect(alerts.every((a) => a.dismissed === false && a.dismissedNote === undefined)).toBe(true);
    expect(new Set(alerts.map((a) => a.key)).size).toBe(alerts.length); // key duy nhất
    for (let i = 1; i < alerts.length; i++) {
      expect(SEVERITY_RANK[alerts[i - 1]!.severity]).toBeLessThanOrEqual(SEVERITY_RANK[alerts[i]!.severity]);
    }
    for (const a of alerts) {
      expect(a.studentId).toBeGreaterThan(0);
      expect(a.studentName).not.toBe('');
      expect(a.title).not.toBe('');
      expect(a.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.key.startsWith(`${a.type}:`)).toBe(true);
    }
    const low = alerts.find((a) => a.type === 'low_score')!;
    expect(low.templateKey).toBe('diem_thap');
    expect(low.params.mon).toBeTruthy();

    expect((await request('/api/classes/9999/alerts')).status).toBe(404);
  });

  it('lọc theo studentId; studentId sai → 400', async () => {
    const { request, classId } = seededApp();
    const all = await json<Alert[]>(await request(`/api/classes/${classId}/alerts`));
    const sid = all[0]!.studentId;
    const mine = await json<Alert[]>(await request(`/api/classes/${classId}/alerts?studentId=${sid}`));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((a) => a.studentId === sid)).toBe(true);
    expect(mine.map((a) => a.key)).toEqual(all.filter((a) => a.studentId === sid).map((a) => a.key));

    const bad = await request(`/api/classes/${classId}/alerts?studentId=abc`);
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.code).toBe('bad_request');
    // học sinh không thuộc lớp → không có cảnh báo
    expect(await json<Alert[]>(await request(`/api/classes/${classId}/alerts?studentId=99999`))).toEqual([]);
  });

  it('dismiss: POST ẩn khỏi danh sách, includeDismissed=1 vẫn thấy với dismissed=true + ghi chú; DELETE khôi phục', async () => {
    const { ctx, request, classId } = seededApp();
    const before = await json<Alert[]>(await request(`/api/classes/${classId}/alerts`));
    const target = before.find((a) => a.key.startsWith('low_score:'))!;
    expect(target.key.split(':').length).toBe(6);

    const post = await request('/api/alerts/dismiss', jsonInit('POST', { key: target.key, note: 'Đã gọi phụ huynh' }));
    expect(post.status).toBe(200);
    expect(await json<OkResult>(post)).toEqual({ ok: true });
    const stored = ctx.db.select().from(alertDismissals).all();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ alertKey: target.key, note: 'Đã gọi phụ huynh', dismissedAt: ctx.now().toISOString() });

    const after = await json<Alert[]>(await request(`/api/classes/${classId}/alerts`));
    expect(after.find((a) => a.key === target.key)).toBeUndefined();
    expect(after).toHaveLength(before.length - 1);

    const withDismissed = await json<Alert[]>(await request(`/api/classes/${classId}/alerts?includeDismissed=1`));
    expect(withDismissed).toHaveLength(before.length);
    const d = withDismissed.find((a) => a.key === target.key)!;
    expect(d.dismissed).toBe(true);
    expect(d.dismissedNote).toBe('Đã gọi phụ huynh');
    expect(withDismissed.filter((a) => a.dismissed)).toHaveLength(1);

    // POST lần 2 cùng key → cập nhật ghi chú (upsert), không tạo dòng mới
    await request('/api/alerts/dismiss', jsonInit('POST', { key: target.key, note: 'Ghi chú mới' }));
    expect(ctx.db.select().from(alertDismissals).all()).toHaveLength(1);
    const again = await json<Alert[]>(await request(`/api/classes/${classId}/alerts?includeDismissed=1`));
    expect(again.find((a) => a.key === target.key)?.dismissedNote).toBe('Ghi chú mới');

    // DELETE với key chứa dấu ':' (không mã hoá)
    const del = await request(`/api/alerts/dismiss/${target.key}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await json<OkResult>(del)).toEqual({ ok: true });
    expect(ctx.db.select().from(alertDismissals).all()).toHaveLength(0);
    const restored = await json<Alert[]>(await request(`/api/classes/${classId}/alerts`));
    expect(restored.find((a) => a.key === target.key)?.dismissed).toBe(false);
    expect(restored).toHaveLength(before.length);

    // xoá lần nữa → 404
    const del2 = await request(`/api/alerts/dismiss/${target.key}`, { method: 'DELETE' });
    expect(del2.status).toBe(404);
    expect((await json<ApiErrorBody>(del2)).error.code).toBe('not_found');
  });

  it('DELETE nhận key đã mã hoá URL (%3A); POST body sai → 400 validation', async () => {
    const { request, classId } = seededApp();
    const alerts = await json<Alert[]>(await request(`/api/classes/${classId}/alerts`));
    const target = alerts.find((a) => a.key.startsWith('absence:'))!;
    await request('/api/alerts/dismiss', jsonInit('POST', { key: target.key }));
    const hidden = await json<Alert[]>(await request(`/api/classes/${classId}/alerts`));
    expect(hidden.find((a) => a.key === target.key)).toBeUndefined();
    const shown = await json<Alert[]>(await request(`/api/classes/${classId}/alerts?includeDismissed=1`));
    expect(shown.find((a) => a.key === target.key)).toMatchObject({ dismissed: true, dismissedNote: '' });

    const del = await request(`/api/alerts/dismiss/${encodeURIComponent(target.key)}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    const restored = await json<Alert[]>(await request(`/api/classes/${classId}/alerts`));
    expect(restored.find((a) => a.key === target.key)).toBeDefined();

    const bad = await request('/api/alerts/dismiss', jsonInit('POST', { note: 'x' }));
    expect(bad.status).toBe(400);
    const body = await json<ApiErrorBody>(bad);
    expect(body.error.code).toBe('validation');
    expect((body.error.details as Array<{ path: string }>).map((d) => d.path)).toContain('key');
    expect((await request('/api/alerts/dismiss', jsonInit('POST', { key: '' }))).status).toBe(400);
  });
});
