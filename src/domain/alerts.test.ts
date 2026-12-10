import { describe, expect, it } from 'vitest';
import type {
  AcademicResult,
  AttendanceRecord,
  Period,
  ScoreRecord,
  Subject,
  SubjectSemesterResult,
  SubjectYearResult,
  Violation,
} from '../shared/types';
import { type AlertInput, DEFAULT_ALERT_THRESHOLDS, computeAlerts } from './alerts';

const TODAY = '2026-10-24';

const subject = (id: number, name: string, kind: 'score' | 'comment', isActive = true): Subject => ({
  id,
  classId: 1,
  code: name.toUpperCase(),
  name,
  shortName: name,
  kind,
  periodsPerYear: 140,
  txCount: kind === 'score' ? 4 : 2,
  groupCode: null,
  teacherName: '',
  sortOrder: id,
  isActive,
});

const record = (studentId: number, subjectId: number, semester: 1 | 2, kind: 'tx' | 'gk' | 'ck', seq: number, value: number | null): ScoreRecord => ({
  id: studentId * 1000 + subjectId * 10 + seq,
  studentId,
  subjectId,
  semester,
  kind,
  seq,
  value,
  level: null,
  note: '',
  updatedAt: '2026-10-20T08:00:00Z',
});

const semResult = (subjectId: number, name: string, kind: 'score' | 'comment', semester: 1 | 2, average: number | null, level: 'D' | 'CD' | null = null): SubjectSemesterResult => ({
  subjectId,
  code: name.toUpperCase(),
  name,
  kind,
  semester,
  average,
  level,
  complete: true,
  missing: [],
  tx: [],
  gk: null,
  ck: null,
});

const yearResult = (subjectId: number, name: string, kind: 'score' | 'comment', year: number | 'D' | 'CD' | null): SubjectYearResult => ({
  subjectId,
  code: name.toUpperCase(),
  name,
  kind,
  hk1: year,
  hk2: year,
  year,
  yearBeforeRetest: year,
  retest: null,
  complete: true,
});

const academic = (period: Period, level: 'T' | 'K' | 'D' | 'CD' | null, adjusted = false): AcademicResult => ({
  period,
  level,
  rawLevel: adjusted ? 'CD' : level,
  adjusted,
  adjustedBySubjectId: adjusted ? 1 : null,
  adjustedBySubjectName: adjusted ? 'Toán' : null,
  complete: level !== null,
  counts: { scoreSubjects: 8, commentSubjects: 4, ge8: 0, ge65: 0, ge5: 6, lt35: 0, commentCD: 0, allCommentD: true },
  weakSubjects: level === 'CD' ? [{ subjectId: 1, name: 'Toán', value: 3.0 }] : [],
  explanation: [],
});

const attendance = (studentId: number, date: string, kind: 'co_phep' | 'khong_phep', session: 'sang' | 'chieu' = 'sang'): AttendanceRecord => ({
  id: Math.floor(Math.random() * 1e9),
  studentId,
  date,
  session,
  kind,
  reason: '',
  createdAt: date,
});

const violation = (id: number, studentId: number, date: string, title: string, severity: 'nhe' | 'vua' | 'nang', typeId: number | null = null): Violation => ({
  id,
  studentId,
  typeId,
  date,
  title,
  description: '',
  points: 2,
  severity,
  measure: severity === 'nang' ? 'tu_kiem_diem' : null,
  measureBy: '',
  measureNote: '',
  supportActivities: '',
  reporter: '',
  parentNotifiedAt: null,
  familyConfirmedAt: null,
  completedAt: null,
  createdAt: date,
  updatedAt: date,
});

/** n buổi nghỉ liên tiếp (1 buổi/ngày) kết thúc trước hôm nay, loại có phép */
function absences(studentId: number, n: number, kind: 'co_phep' | 'khong_phep' = 'co_phep', endDate = '2026-10-01'): AttendanceRecord[] {
  const out: AttendanceRecord[] = [];
  const end = new Date(endDate + 'T00:00:00Z');
  for (let i = 0; i < n; i++) {
    const d = new Date(end);
    d.setUTCDate(end.getUTCDate() - i);
    out.push(attendance(studentId, d.toISOString().slice(0, 10), kind));
  }
  return out;
}

function baseInput(over: Partial<AlertInput> = {}): AlertInput {
  return {
    students: [
      { id: 1, name: 'Nguyễn Văn An', status: 'active' },
      { id: 2, name: 'Trần Thị Bình', status: 'active' },
      { id: 3, name: 'Lê Văn Cường', status: 'dropped' },
    ],
    subjects: [subject(1, 'Toán', 'score'), subject(2, 'GDTC', 'comment'), subject(3, 'Môn cũ', 'score', false)],
    records: [],
    semesterResults: {},
    yearResults: {},
    academic: {},
    violations: [],
    attendance: [],
    dismissedKeys: new Set(),
    classDates: { hk1Start: '2026-09-05', hk1End: '2027-01-15', hk2Start: '2027-01-16', hk2End: '2027-05-31' },
    currentSemester: 1,
    ...over,
  };
}

const run = (over: Partial<AlertInput>, today = TODAY) => computeAlerts(baseInput(over), DEFAULT_ALERT_THRESHOLDS, today);

describe('computeAlerts – cảnh báo theo DESIGN.md 2.8', () => {
  it('low_score: ĐĐG < 5,0 → warning; < 3,5 → danger; ≥ 5,0 không cảnh báo; key ổn định', () => {
    const alerts = run({
      records: [record(1, 1, 1, 'tx', 2, 4.5), record(1, 1, 1, 'gk', 1, 3.0), record(1, 1, 1, 'ck', 1, 5.0), record(2, 1, 2, 'tx', 1, 4.9)],
    });
    const low = alerts.filter((a) => a.type === 'low_score');
    expect(low.map((a) => a.key).sort()).toEqual(['low_score:1:1:1:gk:1', 'low_score:1:1:1:tx:2', 'low_score:2:1:2:tx:1']);
    const tx2 = low.find((a) => a.key === 'low_score:1:1:1:tx:2');
    expect(tx2).toMatchObject({
      severity: 'warning',
      templateKey: 'diem_thap',
      params: { ten_hs: 'Nguyễn Văn An', mon: 'Toán', loai_diem: 'ĐĐGtx lần 2', diem: '4,5', hoc_ki: 'I' },
      date: '2026-10-20',
    });
    expect(low.find((a) => a.key === 'low_score:1:1:1:gk:1')?.severity).toBe('danger');
  });

  it('low_score bỏ qua môn không active, môn nhận xét và học sinh không active', () => {
    const alerts = run({
      records: [record(1, 3, 1, 'tx', 1, 2.0), record(1, 2, 1, 'tx', 1, 2.0), record(3, 1, 1, 'tx', 1, 2.0)],
    });
    expect(alerts).toEqual([]);
  });

  it('low_avg_hk: ĐTBmhk < 5,0 → danger', () => {
    const alerts = run({
      semesterResults: { 1: { '1': [semResult(1, 'Toán', 'score', 1, 4.8)], '2': [semResult(1, 'Toán', 'score', 2, 6.0)] } },
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      key: 'low_avg_hk:1:1:1',
      type: 'low_avg_hk',
      severity: 'danger',
      templateKey: 'diem_thap',
      params: { loai_diem: 'ĐTBmhk', diem: '4,8', mon: 'Toán' },
    });
  });

  it('low_avg_cn: ĐTBmcn < 5,0 → danger; 5,0 thì không', () => {
    const alerts = run({ yearResults: { 1: [yearResult(1, 'Toán', 'score', 4.9)], 2: [yearResult(1, 'Toán', 'score', 5.0)] } });
    expect(alerts.map((a) => a.key)).toEqual(['low_avg_cn:1:1']);
    expect(alerts[0]?.params.loai_diem).toBe('ĐTBmcn');
  });

  it('comment_cd: môn nhận xét CĐ → warning, mẫu thong_bao_chung', () => {
    const alerts = run({
      semesterResults: { 2: { '1': [semResult(2, 'GDTC', 'comment', 1, null, 'D')], '2': [semResult(2, 'GDTC', 'comment', 2, null, 'CD')] } },
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ key: 'comment_cd:2:2:2', severity: 'warning', templateKey: 'thong_bao_chung' });
    expect(alerts[0]?.params.noi_dung).toContain('Chưa đạt môn GDTC');
  });

  it('academic_risk: Chưa đạt → danger; Đạt nhờ điều chỉnh → warning; mức khác không cảnh báo', () => {
    const alerts = run({
      academic: {
        1: { hk1: academic('hk1', 'CD'), hk2: academic('hk2', null), year: academic('year', null) },
        2: { hk1: academic('hk1', 'D', true), hk2: academic('hk2', 'K'), year: academic('year', null) },
      },
    });
    expect(alerts.map((a) => [a.key, a.severity])).toEqual([
      ['academic_risk:1:hk1', 'danger'],
      ['academic_risk:2:hk1', 'warning'],
    ]);
    expect(alerts[0]?.detail).toContain('Toán 3,0');
    expect(alerts[1]?.title).toContain('nhờ điều chỉnh');
    expect(alerts[0]?.params.ket_qua_hoc_tap).toBe('Chưa đạt');
  });

  it('absence: chỉ ngưỡng cao nhất đạt tới; 10 info, 20 warning, 30 danger, 45 danger', () => {
    const alerts = run({
      attendance: [...absences(1, 12), ...absences(2, 21)],
    });
    expect(alerts.map((a) => [a.key, a.severity])).toEqual([
      ['absence:2:20', 'warning'],
      ['absence:1:10', 'info'],
    ]);
    expect(alerts[0]?.params).toEqual({ ten_hs: 'Trần Thị Bình', so_buoi_nghi: '21' });
    expect(alerts[0]?.templateKey).toBe('chuyen_can_canh_bao');

    const a30 = run({ attendance: absences(1, 30) });
    expect(a30.map((a) => [a.key, a.severity])).toEqual([['absence:1:30', 'danger']]);
    const a46 = run({ attendance: absences(1, 46) });
    expect(a46.map((a) => [a.key, a.severity])).toEqual([['absence:1:45', 'danger']]);
    expect(a46[0]?.detail).toContain('không được lên lớp');
  });

  it('absence: dưới 10 buổi không cảnh báo; ngưỡng 0 = tắt', () => {
    expect(run({ attendance: absences(1, 9) })).toEqual([]);
    const off = computeAlerts(baseInput({ attendance: absences(1, 12) }), { ...DEFAULT_ALERT_THRESHOLDS, absenceInfo: 0 }, TODAY);
    expect(off).toEqual([]);
  });

  it('unexcused_absence: ≥ 3 buổi không phép trong 30 ngày → warning, key theo tháng của today', () => {
    const alerts = run({
      attendance: [attendance(1, '2026-10-01', 'khong_phep'), attendance(1, '2026-10-10', 'khong_phep'), attendance(1, '2026-10-24', 'khong_phep', 'chieu')],
    });
    expect(alerts.map((a) => a.key)).toEqual(['unexcused_absence:1:2026-10']);
    expect(alerts[0]?.params.noi_dung).toContain('nghỉ không phép 3 buổi');
  });

  it('unexcused_absence: buổi ngoài cửa sổ 30 ngày không tính; có phép không tính', () => {
    const alerts = run({
      attendance: [
        attendance(1, '2026-09-24', 'khong_phep'), // 31 ngày trước → ngoài cửa sổ [25/9, 24/10]
        attendance(1, '2026-10-10', 'khong_phep'),
        attendance(1, '2026-10-20', 'khong_phep'),
        attendance(1, '2026-10-21', 'co_phep'),
      ],
    });
    expect(alerts.filter((a) => a.type === 'unexcused_absence')).toEqual([]);
    const inWindow = run({
      attendance: [attendance(1, '2026-09-25', 'khong_phep'), attendance(1, '2026-10-10', 'khong_phep'), attendance(1, '2026-10-20', 'khong_phep')],
    });
    expect(inWindow.map((a) => a.type)).toEqual(['unexcused_absence']);
  });

  it('violations_repeat: ≥ 3 vi phạm trong 30 ngày → warning', () => {
    const alerts = run({
      violations: [
        violation(1, 1, '2026-10-01', 'Đi học muộn', 'nhe', 10),
        violation(2, 1, '2026-10-05', 'Không làm bài tập', 'nhe', 11),
        violation(3, 1, '2026-10-20', 'Nói chuyện riêng', 'nhe', 12),
        violation(4, 2, '2026-10-20', 'Đi học muộn', 'nhe', 10), // chỉ 1 lỗi → không
      ],
    });
    expect(alerts.map((a) => a.key)).toEqual(['violations_repeat:1:2026-10']);
    expect(alerts[0]).toMatchObject({ severity: 'warning', templateKey: 'vi_pham', date: '2026-10-20' });
    expect(alerts[0]?.title).toContain('3 vi phạm trong 30 ngày');
    expect(alerts[0]?.params.noi_dung).toContain('Đi học muộn (1)');
  });

  it('violations_repeat: cùng lỗi ≥ 2 lần trong 30 ngày → warning (dù tổng < 3)', () => {
    const alerts = run({
      violations: [violation(1, 2, '2026-10-02', 'Đi học muộn', 'nhe', 10), violation(2, 2, '2026-10-15', 'Đi học muộn', 'nhe', 10)],
    });
    expect(alerts.map((a) => a.key)).toEqual(['violations_repeat:2:2026-10']);
    expect(alerts[0]?.title).toContain('lặp lại lỗi Đi học muộn (2 lần)');
  });

  it('violations_repeat: vi phạm ngoài 30 ngày không tính', () => {
    const alerts = run({
      violations: [violation(1, 1, '2026-09-01', 'Đi học muộn', 'nhe', 10), violation(2, 1, '2026-09-10', 'Đi học muộn', 'nhe', 10), violation(3, 1, '2026-10-20', 'Đi học muộn', 'nhe', 10)],
    });
    expect(alerts).toEqual([]);
  });

  it('violation_severe: vi phạm mức độ 3 → danger với biện pháp và ngày', () => {
    const alerts = run({ violations: [violation(7, 1, '2026-10-03', 'Gây gổ, đánh nhau', 'nang', 16)] });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      key: 'violation_severe:1:7',
      severity: 'danger',
      templateKey: 'vi_pham',
      date: '2026-10-03',
      params: { ten_hs: 'Nguyễn Văn An', ngay: '03/10/2026', noi_dung: 'Gây gổ, đánh nhau', bien_phap: 'Yêu cầu viết bản tự kiểm điểm' },
    });
  });

  it('dismissed=true khi key nằm trong dismissedKeys nhưng vẫn trả về', () => {
    const alerts = run({
      records: [record(1, 1, 1, 'tx', 1, 4.0)],
      dismissedKeys: new Set(['low_score:1:1:1:tx:1']),
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.dismissed).toBe(true);
  });

  it('học sinh không active bị bỏ qua ở mọi loại cảnh báo', () => {
    const alerts = run({
      records: [record(3, 1, 1, 'tx', 1, 1.0)],
      semesterResults: { 3: { '1': [semResult(1, 'Toán', 'score', 1, 2.0)], '2': [] } },
      yearResults: { 3: [yearResult(1, 'Toán', 'score', 2.0)] },
      academic: { 3: { hk1: academic('hk1', 'CD'), hk2: academic('hk2', 'CD'), year: academic('year', 'CD') } },
      violations: [violation(1, 3, '2026-10-20', 'Đánh nhau', 'nang')],
      attendance: absences(3, 50, 'khong_phep', '2026-10-24'),
    });
    expect(alerts).toEqual([]);
  });

  it('sắp xếp: danger → warning → info; cùng mức theo tên học sinh (tên riêng trước)', () => {
    const alerts = run({
      records: [record(2, 1, 1, 'tx', 1, 4.0)], // Bình: warning
      attendance: absences(1, 10), // An: info
      violations: [violation(1, 2, '2026-10-20', 'Đánh nhau', 'nang'), violation(2, 1, '2026-10-21', 'Vô lễ', 'nang')], // Bình danger, An danger
    });
    expect(alerts.map((a) => [a.severity, a.studentName, a.type])).toEqual([
      ['danger', 'Nguyễn Văn An', 'violation_severe'],
      ['danger', 'Trần Thị Bình', 'violation_severe'],
      ['warning', 'Trần Thị Bình', 'low_score'],
      ['info', 'Nguyễn Văn An', 'absence'],
    ]);
  });

  it('ngưỡng tuỳ chỉnh: lowScore 6,5 → điểm 6,0 bị cảnh báo', () => {
    const alerts = computeAlerts(baseInput({ records: [record(1, 1, 1, 'ck', 1, 6.0)] }), { ...DEFAULT_ALERT_THRESHOLDS, lowScore: 6.5 }, TODAY);
    expect(alerts.map((a) => a.key)).toEqual(['low_score:1:1:1:ck:1']);
    expect(alerts[0]?.detail).toContain('dưới 6,5');
  });
});
