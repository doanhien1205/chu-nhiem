import { describe, expect, it } from 'vitest';
import { attendance, commendations, violations } from '../../src/server/db/schema';
import { DEFAULT_THIDUA, SETTING_KEYS } from '../../src/server/services/settings';
import type { ConductRow } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

/** 10/11/2026 (HK1) và 01/03/2027 (HK2) theo giờ VN */
const IN_HK1 = () => new Date('2026-11-10T03:00:00Z');
const IN_HK2 = () => new Date('2027-03-01T03:00:00Z');

describe('API /conduct', () => {
  it('PUT/GET: HK1 Khá + HK2 Tốt → cả năm Tốt; nhận xét; xoá bằng level null; validate', async () => {
    const { app, ctx, request } = makeTestApp();
    ctx.now = IN_HK2;
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const cuong = await createTestStudent(app, cls.id, { fullName: 'Lê Văn Cường', status: 'dropped' });

    const put = await request(
      `/api/classes/${cls.id}/conduct`,
      jsonInit('PUT', { entries: [{ studentId: an.id, semester: 1, level: 'K', comment: 'Ngoan, cần mạnh dạn hơn' }, { studentId: an.id, semester: 2, level: 'T' }] }),
    );
    expect(put.status).toBe(200);
    const rows = await json<ConductRow[]>(put);
    expect(rows.map((r) => r.studentName)).toEqual(['Nguyễn Văn An', 'Trần Thị Bình']);
    const rowAn = rows[0]!;
    expect(rowAn.studentCode).toBe('HS001');
    expect(rowAn.hk1).toMatchObject({ studentId: an.id, semester: 1, level: 'K', comment: 'Ngoan, cần mạnh dạn hơn' });
    expect(rowAn.hk2).toMatchObject({ semester: 2, level: 'T', comment: '' });
    expect(rowAn.summer).toBeNull();
    expect(rowAn.result).toEqual({ hk1: 'K', hk2: 'T', summer: null, year: 'T', final: 'T' });
    expect(rows[1]!.result).toEqual({ hk1: null, hk2: null, summer: null, year: null, final: null });
    expect(rows[1]!.hk1).toBeNull();

    const got = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct`));
    expect(got).toEqual(rows);
    const all = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct?includeInactive=1`));
    expect(all.map((r) => r.studentId)).toEqual([an.id, binh.id, cuong.id]);

    // cập nhật (giữ nhận xét cũ khi không gửi) rồi xoá HK2
    const upd = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: an.id, semester: 1, level: 'T' }] })));
    expect(upd[0]!.hk1).toMatchObject({ level: 'T', comment: 'Ngoan, cần mạnh dạn hơn' });
    expect(upd[0]!.result.year).toBe('T');
    const del = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: an.id, semester: 2, level: null }] })));
    expect(del[0]!.hk2).toBeNull();
    expect(del[0]!.result).toMatchObject({ hk1: 'T', hk2: null, year: null, final: null });

    // bảng cả năm TT22 Điều 8: Tốt + Đạt → Khá; Chưa đạt + Tốt → Khá
    const t = await json<ConductRow[]>(
      await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: an.id, semester: 2, level: 'D' }, { studentId: binh.id, semester: 1, level: 'CD' }, { studentId: binh.id, semester: 2, level: 'T' }] })),
    );
    expect(t[0]!.result.year).toBe('K');
    expect(t[1]!.result.year).toBe('K');

    const invalid = await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: an.id, semester: 1, level: 'X' }] }));
    expect(invalid.status).toBe(400);
    expect((await json<ApiErrorBody>(invalid)).error.code).toBe('validation');
    expect((await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: an.id, semester: 3, level: 'T' }] }))).status).toBe(400);
    const other = await createTestClass(app, { name: '7B' });
    const foreign = await createTestStudent(app, other.id, { fullName: 'X' });
    const bad = await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: foreign.id, semester: 1, level: 'T' }] }));
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.details).toEqual({ studentIds: [foreign.id] });
    expect((await request('/api/classes/9999/conduct')).status).toBe(404);
    expect((await request('/api/classes/9999/conduct', jsonInit('PUT', { entries: [] }))).status).toBe(404);
  });

  it('Rèn luyện trong hè (semester 0): 400 summer_not_applicable khi cả năm không Chưa đạt; hợp lệ khi CĐ, kể cả trong cùng lô', async () => {
    const { app, ctx, request } = makeTestApp();
    ctx.now = IN_HK2;
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: an.id, semester: 1, level: 'K' }, { studentId: an.id, semester: 2, level: 'D' }] }));

    const res = await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: an.id, semester: 1, level: 'T' }, { studentId: an.id, semester: 0, level: 'D' }] }));
    expect(res.status).toBe(400);
    const err = await json<ApiErrorBody>(res);
    expect(err.error.code).toBe('summer_not_applicable');
    expect(err.error.details).toMatchObject({ studentId: an.id, hk1: 'T', hk2: 'D', year: 'K' }); // HK1 'T' của cùng lô đã được áp dụng trước khi xét hè
    // giao dịch bị huỷ: HK1 vẫn là Khá
    const rows = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct`));
    expect(rows[0]!.hk1?.level).toBe('K');
    expect(rows[0]!.summer).toBeNull();
    // chưa có HK1/HK2 → cũng không được nhập hè
    expect((await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: binh.id, semester: 0, level: 'D' }] }))).status).toBe(400);

    const ok = await json<ConductRow[]>(
      await request(
        `/api/classes/${cls.id}/conduct`,
        jsonInit('PUT', { entries: [{ studentId: an.id, semester: 1, level: 'CD' }, { studentId: an.id, semester: 2, level: 'CD' }, { studentId: an.id, semester: 0, level: 'D', comment: 'Đã rèn luyện hè' }] }),
      ),
    );
    expect(ok[0]!.summer).toMatchObject({ semester: 0, level: 'D', comment: 'Đã rèn luyện hè' });
    expect(ok[0]!.result).toEqual({ hk1: 'CD', hk2: 'CD', summer: 'D', year: 'CD', final: 'D' });

    // HK1 Đạt + HK2 Chưa đạt → cả năm CĐ → hè hợp lệ; xoá hè bằng null
    const b = await json<ConductRow[]>(
      await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: binh.id, semester: 1, level: 'D' }, { studentId: binh.id, semester: 2, level: 'CD' }, { studentId: binh.id, semester: 0, level: 'CD' }] })),
    );
    expect(b[1]!.result).toEqual({ hk1: 'D', hk2: 'CD', summer: 'CD', year: 'CD', final: 'CD' });
    const b2 = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct`, jsonInit('PUT', { entries: [{ studentId: binh.id, semester: 0, level: null }] })));
    expect(b2[1]!.summer).toBeNull();
    expect(b2[1]!.result.final).toBe('CD');
  });

  it('Gợi ý mức rèn luyện + thống kê theo học kì từ vi phạm/khen thưởng/chuyên cần; HK2 chưa bắt đầu → null; basePoints từ cài đặt', async () => {
    const { app, ctx, request } = makeTestApp();
    ctx.now = IN_HK1;
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    ctx.db
      .insert(violations)
      .values([
        { studentId: an.id, date: '2026-10-01', title: 'Đi học muộn', points: 2, severity: 'nhe', measure: 'nhac_nho' },
        { studentId: an.id, date: '2026-10-15', title: 'Đánh nhau', points: 10, severity: 'nang', measure: 'tu_kiem_diem' },
        { studentId: binh.id, date: '2027-02-01', title: 'Nói chuyện riêng', points: 2, severity: 'nhe' },
      ])
      .run();
    ctx.db.insert(commendations).values({ studentId: an.id, date: '2026-10-20', kind: 'tuyen_duong_lop', title: 'Giúp bạn', points: 2 }).run();
    ctx.db
      .insert(attendance)
      .values([
        { studentId: an.id, date: '2026-10-05', session: 'sang', kind: 'khong_phep' },
        { studentId: an.id, date: '2026-10-06', session: 'chieu', kind: 'co_phep' },
        { studentId: an.id, date: '2027-02-10', session: 'sang', kind: 'co_phep' },
      ])
      .run();

    const rows = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct`));
    const rowAn = rows[0]!;
    expect(rowAn.stats).toEqual({
      violations: { '1': 2, '2': 0 },
      violationPoints: { '1': 12, '2': 0 },
      commendations: { '1': 1, '2': 0 },
      absences: { '1': 2, '2': 1 },
    });
    // điểm 100 − 12 + 1×2 = 90 nhưng có vi phạm nặng + tự kiểm điểm → không Tốt; ≥ 75 và ≤ 1 vi phạm nặng → Khá
    expect(rowAn.suggestion.hk1).toBe('K');
    expect(rowAn.suggestion.hk2).toBe('T'); // HK2 chưa bắt đầu nhưng đã có dữ liệu (buổi nghỉ) → vẫn gợi ý (0 vi phạm → Tốt)
    expect(rowAn.suggestion.reason).toContain('2 vi phạm');
    expect(rowAn.suggestion.reason).toContain('1 vi phạm nặng');
    expect(rowAn.suggestion.reason).toContain('nghỉ không phép 1 buổi');
    expect(rowAn.suggestion.reason).toContain('Khá');
    const rowBinh = rows[1]!;
    expect(rowBinh.stats.violations).toEqual({ '1': 0, '2': 1 });
    expect(rowBinh.suggestion.hk1).toBe('T'); // HK1 đang diễn ra, không vi phạm
    expect(rowBinh.suggestion.hk2).toBe('T'); // đã có vi phạm HK2 (2 điểm) → 98 → Tốt
    expect(rowBinh.suggestion.reason).toContain('0 vi phạm'); // lý do của học kì hiện tại (HK1)

    // học sinh không có dữ liệu HK2 và HK2 chưa bắt đầu → hk2 null
    const cuong = await createTestStudent(app, cls.id, { fullName: 'Lê Văn Cường' });
    const rows2 = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct`));
    const rowCuong = rows2.find((r) => r.studentId === cuong.id)!;
    expect(rowCuong.suggestion).toMatchObject({ hk1: 'T', hk2: null });
    expect(rowCuong.stats.absences).toEqual({ '1': 0, '2': 0 });

    // sang HK2 → có gợi ý HK2, lý do theo HK2
    ctx.now = IN_HK2;
    const rows3 = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct`));
    expect(rows3.find((r) => r.studentId === cuong.id)!.suggestion).toMatchObject({ hk1: 'T', hk2: 'T' });
    expect(rows3[1]!.suggestion.reason).toContain('1 vi phạm');

    // điểm gốc thi đua 80 → An: 80 − 12 + 2 = 70 < 75 → Đạt
    ctx.settings.patch(SETTING_KEYS.thiDua, DEFAULT_THIDUA, { basePoints: 80 });
    const rows4 = await json<ConductRow[]>(await request(`/api/classes/${cls.id}/conduct`));
    expect(rows4[0]!.suggestion.hk1).toBe('D');
    expect(rows4[0]!.suggestion.reason).toContain('(80 −');
  });
});
