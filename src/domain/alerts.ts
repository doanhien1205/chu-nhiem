/**
 * Sinh cảnh báo cho GVCN theo bảng DESIGN.md 2.8 (nghiệp vụ riêng của ứng dụng, ngưỡng cấu hình được).
 * Hàm thuần: nhận dữ liệu đã tải sẵn, trả danh sách Alert có key ổn định để đánh dấu "đã xử lý".
 */
import { addDays, formatDateVN } from '../shared/dates';
import { LEVEL4_LABEL, MEASURE_LABEL, PERIOD_LABEL, SCORE_KIND_LABEL, formatScore } from '../shared/labels';
import type {
  AcademicResult,
  Alert,
  AlertSeverity,
  AlertThresholds,
  AttendanceRecord,
  Period,
  ScoreRecord,
  Semester,
  StudentStatus,
  Subject,
  SubjectSemesterResult,
  SubjectYearResult,
  Violation,
} from '../shared/types';
import { toTenths } from './rounding';
import { compareVietnameseNames } from './util';

export interface AlertInput {
  students: ReadonlyArray<{ id: number; name: string; status: StudentStatus }>;
  subjects: ReadonlyArray<Subject>;
  records: ReadonlyArray<ScoreRecord>;
  /** theo studentId → học kì → kết quả từng môn */
  semesterResults: Record<number, Record<'1' | '2', SubjectSemesterResult[]> | undefined>;
  yearResults: Record<number, SubjectYearResult[] | undefined>;
  academic: Record<number, Record<Period, AcademicResult> | undefined>;
  violations: ReadonlyArray<Violation>;
  attendance: ReadonlyArray<AttendanceRecord>;
  dismissedKeys: ReadonlySet<string>;
  classDates: { hk1Start: string; hk1End: string; hk2Start: string; hk2End: string };
  currentSemester: Semester;
}

/** Ngưỡng cảnh báo mặc định (trùng schema alertThresholdsSchema). */
export const DEFAULT_ALERT_THRESHOLDS: AlertThresholds = {
  lowScore: 5,
  dangerScore: 3.5,
  absenceInfo: 10,
  absenceWarning: 20,
  absenceDanger: 30,
  absenceLimit: 45,
  unexcusedIn30Days: 3,
  violationsIn30Days: 3,
  sameViolationIn30Days: 2,
  conductPointsDrop: 30,
};

const SEVERITY_ORDER: Record<AlertSeverity, number> = { danger: 0, warning: 1, info: 2 };

/** Số ngày của cửa sổ "gần đây" (bao gồm hôm nay). */
export const RECENT_WINDOW_DAYS = 30;

type ActiveStudent = { id: number; name: string };

/**
 * Tính toàn bộ cảnh báo cho lớp tại ngày `today`.
 * - Chỉ xét học sinh status 'active'; chỉ xét môn isActive.
 * - `dismissed` = key nằm trong dismissedKeys (vẫn trả về để tầng trên lọc).
 * - Sắp xếp: danger → warning → info; cùng mức thì theo tên học sinh; rồi theo key.
 */
export function computeAlerts(input: AlertInput, thresholds: AlertThresholds, today: string): Alert[] {
  const th = { ...DEFAULT_ALERT_THRESHOLDS, ...thresholds };
  const out: Alert[] = [];
  const students: ActiveStudent[] = input.students.filter((s) => s.status === 'active').map((s) => ({ id: s.id, name: s.name }));
  const studentById = new Map(students.map((s) => [s.id, s]));
  const subjectById = new Map(input.subjects.filter((s) => s.isActive).map((s) => [s.id, s]));
  const lowT = toTenths(th.lowScore);
  const dangerT = toTenths(th.dangerScore);
  const windowFrom = addDays(today, -(RECENT_WINDOW_DAYS - 1));
  const month = today.slice(0, 7);

  const push = (a: Omit<Alert, 'dismissed'>): void => {
    out.push({ ...a, dismissed: input.dismissedKeys.has(a.key) });
  };

  // 1. low_score: một ĐĐG (tx/gk/ck) dưới ngưỡng
  for (const r of input.records) {
    const st = studentById.get(r.studentId);
    const sj = subjectById.get(r.subjectId);
    if (!st || !sj || sj.kind !== 'score' || r.value === null) continue;
    const t = toTenths(r.value);
    if (t >= lowT) continue;
    const kindLabel = SCORE_KIND_LABEL[r.kind] + (r.kind === 'tx' ? ` lần ${r.seq}` : '');
    const diem = formatScore(r.value);
    push({
      key: `low_score:${st.id}:${sj.id}:${r.semester}:${r.kind}:${r.seq}`,
      type: 'low_score',
      severity: t < dangerT ? 'danger' : 'warning',
      studentId: st.id,
      studentName: st.name,
      title: `Điểm ${kindLabel} môn ${sj.name} thấp (${diem})`,
      detail: `Em ${st.name} có điểm ${kindLabel} môn ${sj.name} học kì ${r.semester === 1 ? 'I' : 'II'} là ${diem} (dưới ${formatScore(th.lowScore)}).`,
      templateKey: 'diem_thap',
      params: { ten_hs: st.name, mon: sj.name, loai_diem: kindLabel, diem, hoc_ki: r.semester === 1 ? 'I' : 'II' },
      date: r.updatedAt ? r.updatedAt.slice(0, 10) : today,
    });
  }

  // 2. low_avg_hk / 4. comment_cd
  for (const st of students) {
    const bySem = input.semesterResults[st.id];
    if (!bySem) continue;
    for (const sem of ['1', '2'] as const) {
      for (const res of bySem[sem] ?? []) {
        if (!subjectById.has(res.subjectId)) continue;
        if (res.kind === 'score' && res.average !== null && toTenths(res.average) < lowT) {
          const diem = formatScore(res.average);
          push({
            key: `low_avg_hk:${st.id}:${res.subjectId}:${sem}`,
            type: 'low_avg_hk',
            severity: 'danger',
            studentId: st.id,
            studentName: st.name,
            title: `ĐTBmhk môn ${res.name} học kì ${sem === '1' ? 'I' : 'II'} dưới ${formatScore(th.lowScore)} (${diem})`,
            detail: `Em ${st.name} có điểm trung bình môn ${res.name} học kì ${sem === '1' ? 'I' : 'II'} là ${diem}.`,
            templateKey: 'diem_thap',
            params: { ten_hs: st.name, mon: res.name, loai_diem: 'ĐTBmhk', diem, hoc_ki: sem === '1' ? 'I' : 'II' },
            date: today,
          });
        }
        if (res.kind === 'comment' && res.level === 'CD') {
          push({
            key: `comment_cd:${st.id}:${res.subjectId}:${sem}`,
            type: 'comment_cd',
            severity: 'warning',
            studentId: st.id,
            studentName: st.name,
            title: `Môn ${res.name} học kì ${sem === '1' ? 'I' : 'II'} xếp Chưa đạt`,
            detail: `Em ${st.name} được đánh giá Chưa đạt (CĐ) môn ${res.name} học kì ${sem === '1' ? 'I' : 'II'}.`,
            templateKey: 'thong_bao_chung',
            params: {
              ten_hs: st.name,
              mon: res.name,
              hoc_ki: sem === '1' ? 'I' : 'II',
              noi_dung: `Em ${st.name} được đánh giá Chưa đạt môn ${res.name} học kì ${sem === '1' ? 'I' : 'II'}. Kính mong gia đình quan tâm, động viên em.`,
            },
            date: today,
          });
        }
      }
    }
  }

  // 3. low_avg_cn
  for (const st of students) {
    for (const res of input.yearResults[st.id] ?? []) {
      if (!subjectById.has(res.subjectId)) continue;
      if (res.kind !== 'score' || typeof res.year !== 'number' || toTenths(res.year) >= lowT) continue;
      const diem = formatScore(res.year);
      push({
        key: `low_avg_cn:${st.id}:${res.subjectId}`,
        type: 'low_avg_cn',
        severity: 'danger',
        studentId: st.id,
        studentName: st.name,
        title: `ĐTBmcn môn ${res.name} dưới ${formatScore(th.lowScore)} (${diem})`,
        detail: `Em ${st.name} có điểm trung bình cả năm môn ${res.name} là ${diem} → thuộc diện kiểm tra lại nếu học tập cả năm Chưa đạt.`,
        templateKey: 'diem_thap',
        params: { ten_hs: st.name, mon: res.name, loai_diem: 'ĐTBmcn', diem, hoc_ki: 'cả năm' },
        date: today,
      });
    }
  }

  // 5. academic_risk
  for (const st of students) {
    const byPeriod = input.academic[st.id];
    if (!byPeriod) continue;
    for (const period of ['hk1', 'hk2', 'year'] as const) {
      const res = byPeriod[period];
      if (!res || res.level === null) continue;
      const isCD = res.level === 'CD';
      const isAdjustedD = res.level === 'D' && res.adjusted;
      if (!isCD && !isAdjustedD) continue;
      const weak = res.weakSubjects.map((w) => `${w.name} ${typeof w.value === 'number' ? formatScore(w.value) : w.value === 'CD' ? 'CĐ' : ''}`.trim()).join('; ');
      const detail = isCD
        ? `Kết quả học tập ${PERIOD_LABEL[period].toLowerCase()} của em ${st.name} xếp mức Chưa đạt.` + (weak ? ` Môn kéo xuống: ${weak}.` : '')
        : `Kết quả học tập ${PERIOD_LABEL[period].toLowerCase()} của em ${st.name} chỉ đạt mức Đạt nhờ điều chỉnh (môn ${res.adjustedBySubjectName ?? ''} kéo xuống).`;
      push({
        key: `academic_risk:${st.id}:${period}`,
        type: 'academic_risk',
        severity: isCD ? 'danger' : 'warning',
        studentId: st.id,
        studentName: st.name,
        title: `Học tập ${PERIOD_LABEL[period].toLowerCase()}: ${LEVEL4_LABEL[res.level]}${isAdjustedD ? ' (nhờ điều chỉnh)' : ''}`,
        detail,
        templateKey: 'thong_bao_chung',
        params: { ten_hs: st.name, ket_qua_hoc_tap: LEVEL4_LABEL[res.level], hoc_ki: PERIOD_LABEL[period], noi_dung: detail },
        date: today,
      });
    }
  }

  // 6. absence (ngưỡng cao nhất đạt tới) và 7. unexcused_absence (30 ngày)
  const absenceByStudent = new Map<number, { total: number; unexcusedRecent: number; lastDate: string }>();
  for (const a of input.attendance) {
    if (!studentById.has(a.studentId)) continue;
    const cur = absenceByStudent.get(a.studentId) ?? { total: 0, unexcusedRecent: 0, lastDate: '' };
    cur.total++;
    if (a.kind === 'khong_phep' && a.date >= windowFrom && a.date <= today) cur.unexcusedRecent++;
    if (a.date > cur.lastDate) cur.lastDate = a.date;
    absenceByStudent.set(a.studentId, cur);
  }
  const absenceLevels: Array<{ threshold: number; severity: AlertSeverity }> = [
    { threshold: th.absenceLimit, severity: 'danger' },
    { threshold: th.absenceDanger, severity: 'danger' },
    { threshold: th.absenceWarning, severity: 'warning' },
    { threshold: th.absenceInfo, severity: 'info' },
  ];
  for (const st of students) {
    const ab = absenceByStudent.get(st.id);
    if (!ab) continue;
    const hit = absenceLevels.find((l) => l.threshold > 0 && ab.total >= l.threshold);
    if (hit) {
      const overLimit = th.absenceLimit > 0 && ab.total >= th.absenceLimit;
      const soBuoi = String(ab.total);
      push({
        key: `absence:${st.id}:${hit.threshold}`,
        type: 'absence',
        severity: hit.severity,
        studentId: st.id,
        studentName: st.name,
        title: `Nghỉ học ${soBuoi} buổi` + (overLimit ? ` (chạm/vượt giới hạn ${th.absenceLimit} buổi)` : ''),
        detail:
          `Em ${st.name} đã nghỉ ${soBuoi} buổi trong năm học (ngưỡng ${hit.threshold}). ` +
          (ab.total > th.absenceLimit
            ? `Vượt quá ${th.absenceLimit} buổi → không được lên lớp.`
            : `Còn ${Math.max(0, th.absenceLimit - ab.total)} buổi là tới giới hạn ${th.absenceLimit} buổi/năm.`),
        templateKey: 'chuyen_can_canh_bao',
        params: { ten_hs: st.name, so_buoi_nghi: soBuoi },
        date: ab.lastDate || today,
      });
    }
    if (th.unexcusedIn30Days > 0 && ab.unexcusedRecent >= th.unexcusedIn30Days) {
      const soBuoi = String(ab.unexcusedRecent);
      push({
        key: `unexcused_absence:${st.id}:${month}`,
        type: 'unexcused_absence',
        severity: 'warning',
        studentId: st.id,
        studentName: st.name,
        title: `Nghỉ không phép ${soBuoi} buổi trong ${RECENT_WINDOW_DAYS} ngày`,
        detail: `Em ${st.name} nghỉ không phép ${soBuoi} buổi từ ${formatDateVN(windowFrom)} đến ${formatDateVN(today)} (tổng nghỉ cả năm: ${ab.total} buổi).`,
        templateKey: 'chuyen_can_canh_bao',
        params: { ten_hs: st.name, so_buoi_nghi: String(ab.total), noi_dung: `nghỉ không phép ${soBuoi} buổi trong ${RECENT_WINDOW_DAYS} ngày gần đây` },
        date: today,
      });
    }
  }

  // 8. violations_repeat (30 ngày) và 9. violation_severe
  const recentByStudent = new Map<number, Violation[]>();
  for (const v of input.violations) {
    const st = studentById.get(v.studentId);
    if (!st) continue;
    if (v.severity === 'nang') {
      const bienPhap = v.measure ? MEASURE_LABEL[v.measure] : '';
      push({
        key: `violation_severe:${st.id}:${v.id}`,
        type: 'violation_severe',
        severity: 'danger',
        studentId: st.id,
        studentName: st.name,
        title: `Vi phạm mức độ 3: ${v.title || 'không rõ'}`,
        detail: `Ngày ${formatDateVN(v.date)}, em ${st.name} vi phạm: ${v.title}${v.description ? ` – ${v.description}` : ''}.` + (bienPhap ? ` Biện pháp: ${bienPhap}.` : ''),
        templateKey: 'vi_pham',
        params: { ten_hs: st.name, ngay: formatDateVN(v.date), noi_dung: v.title, bien_phap: bienPhap },
        date: v.date,
      });
    }
    if (v.date >= windowFrom && v.date <= today) {
      const list = recentByStudent.get(st.id) ?? [];
      list.push(v);
      recentByStudent.set(st.id, list);
    }
  }
  for (const st of students) {
    const recent = recentByStudent.get(st.id);
    if (!recent || recent.length === 0) continue;
    const groups = new Map<string, { name: string; count: number }>();
    for (const v of recent) {
      const gKey = v.typeId !== null ? `type:${v.typeId}` : `title:${v.title.trim().toLowerCase()}`;
      const g = groups.get(gKey) ?? { name: v.title, count: 0 };
      g.count++;
      groups.set(gKey, g);
    }
    const repeated = [...groups.values()].filter((g) => th.sameViolationIn30Days > 0 && g.count >= th.sameViolationIn30Days);
    const tooMany = th.violationsIn30Days > 0 && recent.length >= th.violationsIn30Days;
    if (!tooMany && repeated.length === 0) continue;
    const summary = [...groups.values()].map((g) => `${g.name} (${g.count})`).join(', ');
    const lastDate = recent.reduce((m, v) => (v.date > m ? v.date : m), '');
    const reason = tooMany
      ? `${recent.length} vi phạm trong ${RECENT_WINDOW_DAYS} ngày`
      : `lặp lại lỗi ${repeated.map((g) => `${g.name} (${g.count} lần)`).join(', ')} trong ${RECENT_WINDOW_DAYS} ngày`;
    push({
      key: `violations_repeat:${st.id}:${month}`,
      type: 'violations_repeat',
      severity: 'warning',
      studentId: st.id,
      studentName: st.name,
      title: `Vi phạm lặp lại: ${reason}`,
      detail: `Em ${st.name} ${reason} (từ ${formatDateVN(windowFrom)} đến ${formatDateVN(today)}): ${summary}.`,
      templateKey: 'vi_pham',
      params: { ten_hs: st.name, ngay: formatDateVN(lastDate || today), noi_dung: `${reason}: ${summary}`, bien_phap: '' },
      date: lastDate || today,
    });
  }

  return out.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      compareVietnameseNames(a.studentName, b.studentName) ||
      a.key.localeCompare(b.key),
  );
}
