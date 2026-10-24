import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { eq } from 'drizzle-orm';
import { seedDatabase, type SeedOptions } from '../../src/server/db/seed-data';
import { messages, students, violations } from '../../src/server/db/schema';
import { weekRange } from '../../src/shared/dates';
import type { ClassSummary, Dashboard, Level4, PromotionStatus, StudentReport, SubjectYearResult } from '../../src/shared/types';
import { json, makeTestApp, type ApiErrorBody, type TestApp } from './helpers';

const TODAY = '2026-10-24';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** App với lớp 7A mẫu (36 HS, 1 chuyển trường) và "hôm nay" cố định */
function seededApp(opts: SeedOptions = {}): TestApp & { classId: number } {
  const t = makeTestApp();
  t.ctx.now = () => new Date(`${TODAY}T08:00:00Z`);
  const r = seedDatabase(t.ctx.db, { today: TODAY, ...opts });
  return { ...t, classId: r.classId };
}

async function loadXlsx(res: Response): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
}

function rowStrings(ws: ExcelJS.Worksheet, row: number): string[] {
  const out: string[] = [];
  ws.getRow(row).eachCell({ includeEmpty: true }, (cell) => {
    const v = cell.value;
    out.push(v === null || v === undefined ? '' : typeof v === 'object' && 'richText' in v ? v.richText.map((t) => t.text).join('') : String(v));
  });
  return out;
}

const sum = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0);

describe('API /classes/:classId/summary', () => {
  it('HK1: mỗi học sinh đang học một dòng, giá trị mọi môn, phân bố mức, thống kê môn', async () => {
    const { ctx, request, classId } = seededApp();
    const active = ctx.db.select().from(students).where(eq(students.status, 'active')).all();

    const res = await request(`/api/classes/${classId}/summary?period=hk1`);
    expect(res.status).toBe(200);
    const s = await json<ClassSummary>(res);
    expect(s.period).toBe('hk1');
    expect(s.classInfo.id).toBe(classId);
    expect(s.rows).toHaveLength(active.length);
    expect(s.rows.every((r) => r.status === 'active')).toBe(true);
    expect(s.subjects).toHaveLength(12);
    expect(s.subjects.every((sub) => sub.isActive)).toBe(true);

    // subjectValues có khoá cho mọi môn; môn điểm → số, môn nhận xét → Đ/CĐ
    for (const row of s.rows) {
      expect(Object.keys(row.subjectValues).sort()).toEqual(s.subjects.map((sub) => String(sub.id)).sort());
      for (const sub of s.subjects) {
        const v = row.subjectValues[String(sub.id)];
        if (v === null) continue;
        if (sub.kind === 'score') expect(typeof v).toBe('number');
        else expect(['D', 'CD']).toContain(v);
      }
      expect(row.academic.period).toBe('hk1');
      // chưa phải cả năm → không có danh hiệu / xét lên lớp
      expect(row.reward).toBeNull();
      expect(row.promotion).toBeNull();
      expect(row.absences).toBeGreaterThanOrEqual(0);
    }

    // phân bố
    expect(sum(s.distribution.academic)).toBe(s.rows.length);
    expect(sum(s.distribution.conduct)).toBe(s.rows.length);
    expect(s.distribution.conduct.none).toBe(s.rows.length); // seed chưa có rèn luyện HK1
    expect(s.distribution.academic.T).toBeGreaterThanOrEqual(1);
    expect(s.distribution.academic.CD).toBeGreaterThanOrEqual(1);
    expect(s.rows.some((r) => r.academic.level === 'T')).toBe(true);
    expect(s.rows.some((r) => r.academic.level === 'CD')).toBe(true);
    expect(sum(s.distribution.rewards)).toBe(0);
    expect(sum(s.distribution.promotion)).toBe(0);

    // thống kê môn
    expect(s.subjectStats).toHaveLength(12);
    for (const st of s.subjectStats) {
      const sub = s.subjects.find((x) => x.id === st.subjectId)!;
      expect(st.name).toBe(sub.name);
      if (st.kind === 'score') {
        expect(st.average).not.toBeNull();
        expect(Math.abs(st.average! * 10 - Math.round(st.average! * 10))).toBeLessThan(1e-9); // 1 chữ số thập phân
        expect(st.ge8).toBeLessThanOrEqual(st.ge65);
        expect(st.ge65).toBeLessThanOrEqual(st.ge5);
        expect(st.ge5 + st.lt5).toBe(s.rows.filter((r) => typeof r.subjectValues[String(st.subjectId)] === 'number').length);
        expect(st.cd).toBe(0);
      } else {
        expect(st.average).toBeNull();
        expect(st.cd).toBe(s.rows.filter((r) => r.subjectValues[String(st.subjectId)] === 'CD').length);
      }
    }
    // kiểm tra chéo ĐTB lớp của môn đầu tiên
    const first = s.subjectStats.find((x) => x.kind === 'score')!;
    const vals = s.rows.map((r) => r.subjectValues[String(first.subjectId)]).filter((v): v is number => typeof v === 'number');
    expect(first.average).toBeCloseTo(Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10, 5);
  });

  it('includeInactive=1 gồm cả học sinh đã chuyển; period mặc định = học kì hiện tại; period sai → 400; lớp lạ → 404', async () => {
    const { ctx, request, classId } = seededApp();
    const total = ctx.db.select().from(students).where(eq(students.classId, classId)).all().length;
    const all = await json<ClassSummary>(await request(`/api/classes/${classId}/summary?period=hk1&includeInactive=1`));
    expect(all.rows).toHaveLength(total);
    expect(all.rows.some((r) => r.status === 'transferred_out')).toBe(true);

    const def = await json<ClassSummary>(await request(`/api/classes/${classId}/summary`));
    expect(def.period).toBe('hk1'); // 24/10/2026 thuộc HK1

    const bad = await request(`/api/classes/${classId}/summary?period=hk3`);
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.code).toBe('bad_request');

    expect((await request('/api/classes/9999/summary?period=hk1')).status).toBe(404);
  });

  it('export.xlsx HK1: sheet TongHop đọc lại được, đúng số dòng và cột môn; có ThongKe; không có KhenThuong', async () => {
    const { request, classId } = seededApp();
    const s = await json<ClassSummary>(await request(`/api/classes/${classId}/summary?period=hk1`));
    const res = await request(`/api/classes/${classId}/summary/export.xlsx?period=hk1`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(XLSX_MIME);
    expect(res.headers.get('content-disposition')).toContain('TongKet_7A_HK1.xlsx');

    const wb = await loadXlsx(res);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['TongHop', 'ThongKe']);
    const ws = wb.getWorksheet('TongHop')!;
    const header = rowStrings(ws, 3);
    expect(header.slice(0, 4)).toEqual(['STT', 'Mã HS', 'Họ và tên', 'Giới tính']);
    for (const sub of s.subjects) expect(header).toContain(sub.shortName || sub.name);
    expect(header).toEqual(expect.arrayContaining(['Kết quả học tập', 'Kết quả rèn luyện', 'Số buổi nghỉ', 'Vi phạm']));
    expect(header).not.toContain('Danh hiệu');
    expect(ws.rowCount).toBe(3 + s.rows.length);

    // dòng đầu khớp dữ liệu API
    const first = s.rows[0]!;
    const r4 = rowStrings(ws, 4);
    expect(r4[0]).toBe('1');
    expect(r4[1]).toBe(first.studentCode);
    expect(r4[2]).toBe(first.studentName);
    const toanIdx = header.indexOf('Toán');
    expect(toanIdx).toBeGreaterThan(3);
    const toan = s.subjects.find((x) => x.shortName === 'Toán')!;
    expect(ws.getCell(4, toanIdx + 1).value).toBe(first.subjectValues[String(toan.id)]);

    const stats = wb.getWorksheet('ThongKe')!;
    const text = stats.getSheetValues().flat().map(String).join('|');
    expect(text).toContain('Kết quả học tập');
    expect(text).toContain('Môn học');
    expect(text).toContain('Toán');
  });

  it('Cả năm (seed fillSemester2): danh hiệu, xét lên lớp, sheet KhenThuong + KiemTraLai', async () => {
    const { request, classId } = seededApp({ className: '7B', fillSemester2: true });
    const s = await json<ClassSummary>(await request(`/api/classes/${classId}/summary?period=year`));
    expect(s.period).toBe('year');
    expect(s.rows.every((r) => r.promotion !== null && r.academic.period === 'year')).toBe(true);
    expect(sum(s.distribution.promotion)).toBe(s.rows.length);
    expect(sum(s.distribution.conduct) - s.distribution.conduct.none).toBe(s.rows.length); // đã xếp rèn luyện 2 kì
    const statuses: PromotionStatus[] = ['len_lop', 'kiem_tra_lai', 'ren_luyen_he', 'kiem_tra_lai_va_ren_luyen_he', 'o_lai_lop', 'chua_du_du_lieu'];
    for (const st of statuses) expect(s.distribution.promotion[st]).toBe(s.rows.filter((r) => r.promotion?.status === st).length);
    expect(s.distribution.rewards.xuat_sac + s.distribution.rewards.gioi).toBe(s.rows.filter((r) => r.reward !== null).length);
    expect(s.distribution.rewards.xuat_sac + s.distribution.rewards.gioi).toBeGreaterThanOrEqual(1);
    for (const r of s.rows) {
      if (r.reward) {
        expect(r.academic.level).toBe('T');
        expect(r.conduct).toBe('T');
      }
      if (r.promotion?.status === 'kiem_tra_lai') expect(r.promotion.retestSubjects.length).toBeGreaterThanOrEqual(1);
    }

    const res = await request(`/api/classes/${classId}/summary/export.xlsx?period=year`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toContain('TongKet_7B_CaNam.xlsx');
    const wb = await loadXlsx(res);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['TongHop', 'ThongKe', 'KhenThuong', 'KiemTraLai']);
    const header = rowStrings(wb.getWorksheet('TongHop')!, 3);
    expect(header).toEqual(expect.arrayContaining(['Danh hiệu', 'Xét lên lớp']));
    const kt = wb.getWorksheet('KhenThuong')!;
    expect(kt.rowCount - 3).toBe(s.rows.filter((r) => r.reward !== null).length);
    const ktl = wb.getWorksheet('KiemTraLai')!;
    const retestRows = s.rows.filter((r) => r.promotion && r.promotion.status !== 'len_lop' && r.promotion.status !== 'chua_du_du_lieu');
    expect(ktl.rowCount - 3).toBe(Math.max(1, retestRows.length));
    if (retestRows.length > 0) {
      const names = Array.from({ length: retestRows.length }, (_, i) => String(ktl.getCell(4 + i, 3).value));
      expect(names).toEqual(retestRows.map((r) => r.studentName));
      expect(String(ktl.getCell(4, 5).value)).not.toBe(''); // môn kiểm tra lại
    }
  });
});

describe('API /students/:id/report', () => {
  it('HK1: 12 môn (SubjectSemesterResult), phụ huynh, chuyên cần/vi phạm trong kì, generatedAt = ctx.now', async () => {
    const { ctx, request, classId } = seededApp();
    const s = await json<ClassSummary>(await request(`/api/classes/${classId}/summary?period=hk1`));
    // chọn học sinh có vi phạm để kiểm tra sắp xếp ngày giảm dần
    const target = s.rows.find((r) => r.violations >= 2) ?? s.rows[0]!;
    const res = await request(`/api/students/${target.studentId}/report?period=hk1`);
    expect(res.status).toBe(200);
    const rep = await json<StudentReport>(res);
    expect(rep.period).toBe('hk1');
    expect(rep.classInfo.id).toBe(classId);
    expect(rep.student.id).toBe(target.studentId);
    expect(rep.student.guardians.length).toBeGreaterThanOrEqual(1);
    expect(rep.subjects).toHaveLength(12);
    expect(rep.subjects.every((x) => 'semester' in x && x.semester === 1)).toBe(true);
    expect(rep.academic.period).toBe('hk1');
    expect(rep.academic.level).toBe(target.academic.level);
    expect(rep.conduct).toEqual({ hk1: null, hk2: null, summer: null, year: null, final: null });
    expect(rep.conductComment).toBe('');
    expect(rep.reward).toBeNull();
    expect(rep.promotion).toBeNull();
    expect(rep.absences.total).toBe(rep.absences.excused + rep.absences.unexcused);
    expect(rep.absences.total).toBe(target.absences);
    expect(rep.violations).toHaveLength(target.violations);
    expect(rep.commendations).toHaveLength(target.commendations);
    for (let i = 1; i < rep.violations.length; i++) expect(rep.violations[i - 1]!.date >= rep.violations[i]!.date).toBe(true);
    expect(rep.violations.every((v) => v.studentId === target.studentId)).toBe(true);
    expect(rep.generatedAt).toBe(ctx.now().toISOString());

    expect((await request('/api/students/9999/report?period=hk1')).status).toBe(404);
    expect((await request(`/api/students/${target.studentId}/report?period=abc`)).status).toBe(400);
  });

  it('Cả năm (fillSemester2): SubjectYearResult, nhận xét rèn luyện HK2, danh hiệu/xét lên lớp', async () => {
    const { request, classId } = seededApp({ className: '7B', fillSemester2: true });
    const s = await json<ClassSummary>(await request(`/api/classes/${classId}/summary?period=year`));
    const target = s.rows.find((r) => r.reward !== null) ?? s.rows[0]!;
    const rep = await json<StudentReport>(await request(`/api/students/${target.studentId}/report?period=year`));
    expect(rep.period).toBe('year');
    expect(rep.subjects).toHaveLength(12);
    const ys = rep.subjects as SubjectYearResult[];
    expect(ys.every((x) => 'year' in x && 'yearBeforeRetest' in x)).toBe(true);
    expect(rep.promotion?.status).toBe(target.promotion?.status);
    expect(rep.reward).toBe(target.reward);
    const levels: Array<Level4 | null> = [rep.conduct.hk1, rep.conduct.hk2, rep.conduct.final];
    expect(levels.every((l) => l !== null)).toBe(true);
    expect(rep.conduct.final).toBe(target.conduct);
    expect(typeof rep.conductComment).toBe('string');
  });
});

describe('API /classes/:classId/dashboard', () => {
  it('số liệu nhanh của lớp mẫu', async () => {
    const { ctx, request, classId } = seededApp();
    const res = await request(`/api/classes/${classId}/dashboard`);
    expect(res.status).toBe(200);
    const d = await json<Dashboard>(res);
    expect(d.classInfo?.id).toBe(classId);
    expect(d.today).toBe(TODAY);
    expect(d.currentSemester).toBe(1);
    const active = ctx.db.select().from(students).where(eq(students.status, 'active')).all();
    expect(d.studentCount).toBe(active.length);

    // cảnh báo: seed có điểm < 3,5 và nghỉ nhiều → có mức danger
    expect(d.alerts.danger).toBeGreaterThan(0);
    expect(d.alerts.warning).toBeGreaterThan(0);
    expect(d.topAlerts.length).toBeLessThanOrEqual(10);
    expect(d.topAlerts.length).toBeGreaterThan(0);
    expect(d.topAlerts.every((a) => a.severity === 'danger' && !a.dismissed)).toBe(true);

    // vi phạm tuần này (tuần bắt đầu thứ Hai) – đối chiếu DB
    const week = weekRange(TODAY, 1);
    const activeIds = new Set(active.map((s) => s.id));
    const vio = ctx.db.select().from(violations).all().filter((v) => activeIds.has(v.studentId));
    expect(d.violationsThisWeek).toBe(vio.filter((v) => v.date >= week.from && v.date <= week.to).length);

    // thi đua tuần: mọi học sinh đang học đều có dòng, hạng từ 1
    expect(d.weekThiDua).toHaveLength(active.length);
    expect(d.weekThiDua[0]!.rank).toBe(1);
    expect(d.weekThiDua.every((r) => r.thiDuaPoints === 100 - r.points + r.commendationPoints)).toBe(true);
    expect(d.weekThiDua.some((r) => r.violations > 0)).toBe(true);

    // vi phạm gần đây: tối đa 10, mới nhất trước, có tên học sinh + tên lỗi
    expect(d.recentViolations).toHaveLength(Math.min(10, vio.length));
    for (let i = 1; i < d.recentViolations.length; i++) expect(d.recentViolations[i - 1]!.date >= d.recentViolations[i]!.date).toBe(true);
    expect(d.recentViolations.every((v) => v.studentName !== '' && v.typeName !== null)).toBe(true);

    // tin nhắn chờ gửi thủ công
    const pending = ctx.db.select().from(messages).all().filter((m) => m.status === 'manual_pending' || m.status === 'pending');
    expect(d.pendingMessages).toBe(pending.length);
    expect(d.absencesToday).toBeGreaterThanOrEqual(0);

    expect((await request('/api/classes/9999/dashboard')).status).toBe(404);
  });
});
