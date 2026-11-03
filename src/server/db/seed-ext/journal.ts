/**
 * Dữ liệu mẫu cho sổ chủ nhiệm: nhật ký tuần (từ tuần 07/09/2026 tới tuần chứa `today`), biên bản họp phụ huynh đầu năm,
 * sự kiện Trung thu, thông báo lớp, đơn xin phép, sổ đầu bài 2 tuần gần nhất.
 * Dựa trên dữ liệu seed chính đã có (học sinh, phụ huynh, môn, chuyên cần, vi phạm, khen thưởng) để nội dung khớp nhau.
 * PRNG theo `ctx.seed` → tái lập được.
 */
import { and, asc, eq, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '../../lib/db';
import { announcements, attendance, commendations, guardians, journalEntries, leaveRequests, lessonLogs, students, subjects, violationTypes, violations } from '../schema';
import { addDays, formatDateVN, weekRange } from '../../../shared/dates';
import type { LeaveSessions, LessonRating } from '../../../shared/types';
import type { SeedExtContext } from './index';

// ---------- PRNG (bản sao nhỏ của mulberry32 trong seed-data, tránh import vòng) ----------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Rng {
  private readonly next: () => number;
  constructor(seed: number) {
    this.next = mulberry32(seed);
  }
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    if (arr.length === 0) throw new Error('Rng.pick: mảng rỗng');
    return arr[Math.floor(this.next() * arr.length)] as T;
  }
  weighted<T>(items: ReadonlyArray<readonly [T, number]>): T {
    const total = items.reduce((s, [, w]) => s + w, 0);
    let r = this.next() * total;
    for (const [item, w] of items) {
      r -= w;
      if (r < 0) return item;
    }
    return (items[items.length - 1] as readonly [T, number])[0];
  }
  shuffle<T>(arr: readonly T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = a[i] as T;
      a[i] = a[j] as T;
      a[j] = tmp;
    }
    return a;
  }
}

// ---------- Hằng ----------

/** Tuần học đầu tiên có nhật ký */
const FIRST_WEEK = '2026-09-07';
const MEETING_DATE = '2026-09-12';
const MID_AUTUMN_DATE = '2026-10-04';
const MAX_WEEKS = 45;
const PERIODS_PER_DAY = 5;

const dmy = (d: string) => formatDateVN(d);
const dm = (d: string) => formatDateVN(d).slice(0, 5);
/** 8h00 giờ VN của ngày d (ISO UTC) */
const at8h = (d: string) => `${d}T01:00:00.000Z`;
const atHour = (d: string, hourVN: number) => `${d}T${String((hourVN - 7 + 24) % 24).padStart(2, '0')}:00:00.000Z`;

const STUDY_NOTES = [
  'Lớp duy trì tốt việc truy bài đầu giờ; cán sự môn kiểm tra vở bài tập đầy đủ.',
  'Nhiều em tích cực phát biểu trong giờ Toán, Khoa học tự nhiên; còn vài em chưa thuộc bài môn Ngữ văn.',
  'Kết quả kiểm tra thường xuyên môn Tiếng Anh tiến bộ so với tuần trước.',
  'Một số em chưa hoàn thành bài tập về nhà, GVCN đã nhắc nhở và phân công bạn kèm cặp.',
  'Đôi bạn cùng tiến hoạt động hiệu quả; nhóm học tập tổ 2 được GV bộ môn khen.',
  'Lớp chuẩn bị bài tốt cho tiết thao giảng của GV bộ môn Lịch sử và Địa lí.',
];
const OTHER_NOTES = [
  'Hoàn thành vệ sinh lớp học, chăm sóc bồn hoa theo lịch; trang trí góc học tập.',
  'Tham gia hoạt động dưới cờ đầy đủ; đội văn nghệ luyện tập tiết mục chào mừng 20/11.',
  'Thu quỹ lớp đợt 1, thủ quỹ đã công khai số tiền trước lớp.',
  'Lớp tham gia lao động sân trường; ý thức giữ gìn vệ sinh chung tốt.',
  'Tổ chức sinh nhật tháng cho các bạn, không khí vui vẻ, đoàn kết.',
  'Phối hợp với Đội tổ chức thi tìm hiểu an toàn giao thông, lớp đạt giải khuyến khích.',
];
const PLAN_NOTES = [
  'Tiếp tục duy trì nề nếp truy bài, kiểm tra việc chuẩn bị bài trước khi đến lớp.',
  'Nhắc nhở các em còn vi phạm; mời phụ huynh em vi phạm nhiều lần trao đổi riêng.',
  'Phân công tổ trực nhật tuần tới; kiểm tra vệ sinh lớp, bàn ghế đầu giờ.',
  'Ôn tập chuẩn bị kiểm tra giữa kì I các môn Toán, Ngữ văn, Tiếng Anh.',
  'Tập văn nghệ chào mừng 20/11; hoàn thành báo tường theo kế hoạch của Đội.',
  'Thu hồ sơ bảo hiểm y tế còn thiếu; nhắc phụ huynh xác nhận qua Zalo.',
  'Đẩy mạnh phong trào "Đôi bạn cùng tiến", kiểm tra tiến bộ của các em còn yếu.',
];
const LEAVE_REASONS = [
  'Cháu bị sốt, gia đình xin phép cho cháu nghỉ để đi khám',
  'Gia đình có việc ở quê, xin phép cho cháu nghỉ học',
  'Cháu đi khám răng theo lịch hẹn của bệnh viện',
  'Cháu bị đau bụng, gia đình cho ở nhà theo dõi',
  'Gia đình có đám giỗ ở xa, xin phép cho cháu nghỉ',
];
const LESSON_NOTES_LOW = [
  'Lớp ồn, một số em nói chuyện riêng.',
  'Nhiều em chưa chuẩn bị bài, không làm bài tập về nhà.',
  'Một số em chưa mang đủ sách vở, dụng cụ học tập.',
  'Có em ngủ gật trong giờ, GV đã nhắc nhở.',
];
const LESSON_NOTES_GOOD = ['Lớp học sôi nổi, nhiều em xung phong lên bảng.', 'Lớp trật tự, hoàn thành bài tập đầy đủ.', 'Tuyên dương tổ 1 chuẩn bị bài tốt.'];
const RATING_WEIGHTS: ReadonlyArray<readonly [LessonRating, number]> = [
  ['tot', 60],
  ['kha', 30],
  ['trung_binh', 8],
  ['yeu', 2],
];

// ---------- Seed ----------

export function seedJournal(db: DbOrTx, ctx: SeedExtContext): void {
  const rng = new Rng((ctx.seed ^ 0x5a17) >>> 0);
  const studentRows = db
    .select()
    .from(students)
    .where(and(eq(students.classId, ctx.classId), eq(students.status, 'active')))
    .orderBy(asc(students.sortOrder), asc(students.id))
    .all();
  if (studentRows.length === 0) return;
  const studentIds = studentRows.map((s) => s.id);
  const nameOf = new Map(studentRows.map((s) => [s.id, s.fullName]));
  const guardianRows = db.select().from(guardians).where(inArray(guardians.studentId, studentIds)).orderBy(asc(guardians.id)).all();
  const primaryGuardian = new Map<number, (typeof guardianRows)[number]>();
  for (const g of guardianRows) if (!primaryGuardian.has(g.studentId) || g.isPrimary) primaryGuardian.set(g.studentId, g);
  const subjectRows = db
    .select()
    .from(subjects)
    .where(and(eq(subjects.classId, ctx.classId), eq(subjects.isActive, true)))
    .orderBy(asc(subjects.sortOrder), asc(subjects.id))
    .all();
  const attRows = db
    .select()
    .from(attendance)
    .where(and(inArray(attendance.studentId, studentIds), lte(attendance.date, ctx.today)))
    .all();
  const vRows = db
    .select({ studentId: violations.studentId, date: violations.date, points: violations.points, title: violations.title, typeName: violationTypes.name })
    .from(violations)
    .leftJoin(violationTypes, eq(violationTypes.id, violations.typeId))
    .where(inArray(violations.studentId, studentIds))
    .all();
  const cRows = db
    .select({ studentId: commendations.studentId, date: commendations.date, title: commendations.title })
    .from(commendations)
    .where(inArray(commendations.studentId, studentIds))
    .all();

  const data = { ctx, rng, studentRows, nameOf, guardianRows, primaryGuardian, subjectRows, attRows, vRows, cRows };
  seedWeeklyJournal(db, data);
  seedMeetingMinutes(db, data);
  seedEvent(db, data);
  seedAnnouncements(db, data);
  seedLeaveRequests(db, data);
  seedLessonLogs(db, data);
}

type SeedJournalData = {
  ctx: SeedExtContext;
  rng: Rng;
  studentRows: Array<typeof students.$inferSelect>;
  nameOf: Map<number, string>;
  guardianRows: Array<typeof guardians.$inferSelect>;
  primaryGuardian: Map<number, typeof guardians.$inferSelect>;
  subjectRows: Array<typeof subjects.$inferSelect>;
  attRows: Array<typeof attendance.$inferSelect>;
  vRows: Array<{ studentId: number; date: string; points: number; title: string; typeName: string | null }>;
  cRows: Array<{ studentId: number; date: string; title: string }>;
};

/** Tên ngắn (tên + đệm cuối) để liệt kê trong nhật ký: "Nguyễn Văn An" → "Văn An" */
function shortName(full: string): string {
  const parts = full.trim().split(/\s+/);
  return parts.slice(-2).join(' ');
}

function listNames(names: string[], max = 3): string {
  const shown = names.slice(0, max).map(shortName);
  return names.length > max ? `${shown.join(', ')}…` : shown.join(', ');
}

/** 7 nhật ký tuần (với today mặc định 24/10/2026): từ tuần 07/09 tới tuần chứa today; nội dung tính từ dữ liệu seed chính */
function seedWeeklyJournal(db: DbOrTx, d: SeedJournalData): void {
  const { ctx, rng } = d;
  let week = 0;
  for (let ws = FIRST_WEEK; ws <= ctx.today && week < MAX_WEEKS; ws = addDays(ws, 7)) {
    week += 1;
    const we = addDays(ws, 6);
    const date = addDays(ws, 5) <= ctx.today ? addDays(ws, 5) : ctx.today; // thứ Bảy: tiết sinh hoạt lớp
    const inWeek = (x: { date: string }) => x.date >= ws && x.date <= we;
    const att = d.attRows.filter(inWeek);
    const excused = att.filter((a) => a.kind === 'co_phep').length;
    const absentCount = new Map<number, number>();
    for (const a of att) absentCount.set(a.studentId, (absentCount.get(a.studentId) ?? 0) + 1);
    const frequentAbsent = [...absentCount.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => d.nameOf.get(id) ?? '');
    const viols = d.vRows.filter(inWeek);
    const points = viols.reduce((s, v) => s + v.points, 0);
    const typeCount = new Map<string, number>();
    for (const v of viols) typeCount.set(v.typeName ?? v.title, (typeCount.get(v.typeName ?? v.title) ?? 0) + 1);
    const commonTypes = [...typeCount.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t.toLowerCase());
    const violatorCount = new Map<number, number>();
    for (const v of viols) violatorCount.set(v.studentId, (violatorCount.get(v.studentId) ?? 0) + 1);
    const repeatViolators = [...violatorCount.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => d.nameOf.get(id) ?? '');
    const comms = d.cRows.filter(inWeek);

    const lines = [
      `1. Nề nếp, chuyên cần: ${att.length} buổi nghỉ (${excused} có phép, ${att.length - excused} không phép)` +
        (frequentAbsent.length ? `; nghỉ nhiều: ${listNames(frequentAbsent)}.` : '.'),
      `2. Kỷ luật: ${viols.length} lượt vi phạm, trừ ${points} điểm thi đua` +
        (commonTypes.length ? `; thường gặp: ${commonTypes.slice(0, 2).join(', ')}` : '') +
        (repeatViolators.length ? `; nhắc nhở trước lớp: ${listNames(repeatViolators)}.` : '.'),
      `3. Học tập: ${rng.pick(STUDY_NOTES)}`,
      `4. Khen thưởng: ` +
        (comms.length ? `${comms.length} lượt tuyên dương (${listNames([...new Set(comms.map((c) => d.nameOf.get(c.studentId) ?? ''))])}).` : 'không có.'),
      `5. Hoạt động khác: ${rng.pick(OTHER_NOTES)}`,
    ];
    const plans = rng.shuffle(PLAN_NOTES).slice(0, 2);
    const now = atHour(date, 11);
    db.insert(journalEntries)
      .values({
        classId: ctx.classId,
        kind: 'tuan',
        date,
        weekStart: ws,
        title: `Tuần ${week} (${dm(ws)}–${dm(we)})`,
        content: lines.join('\n'),
        planNext: plans.map((p, i) => `${i + 1}. ${p}`).join('\n'),
        attendees: '[]',
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }
}

/** Biên bản họp phụ huynh đầu năm (12/09/2026), ~30 phụ huynh dự */
function seedMeetingMinutes(db: DbOrTx, d: SeedJournalData): void {
  const { ctx, rng } = d;
  const names = rng.shuffle([...d.primaryGuardian.values()].map((g) => g.name)).slice(0, 30);
  const content = [
    `Thời gian: 8h00 ngày ${dmy(MEETING_DATE)}. Địa điểm: phòng học lớp. Chủ trì: ${ctx.teacherName} (GVCN).`,
    `Thành phần: ${names.length}/${d.studentRows.length} phụ huynh có mặt; vắng ${Math.max(0, d.studentRows.length - names.length)} (có báo).`,
    '',
    'Nội dung:',
    '1. GVCN thông báo kế hoạch năm học 2026–2027, nội quy nhà trường, quy định về đồng phục, giờ giấc, sử dụng điện thoại.',
    '2. Thông tư 22/2021 về đánh giá học sinh THCS: hình thức đánh giá, cách xếp loại học tập, rèn luyện; Thông tư 19/2025 về khen thưởng và kỷ luật.',
    '3. Phụ huynh thống nhất các khoản thu đầu năm: quỹ lớp 300.000 đ/học sinh/học kì; bảo hiểm y tế theo quy định; đồng phục theo nhu cầu.',
    '4. Bầu Ban đại diện cha mẹ học sinh: Trưởng ban ' + (names[0] ?? '') + ', Phó ban ' + (names[1] ?? '') + ', Thủ quỹ ' + (names[2] ?? '') + '.',
    '5. Thống nhất kênh liên lạc: nhóm Zalo lớp và cổng phụ huynh của ứng dụng; GVCN gửi thông báo, phiếu liên lạc định kì hằng tháng.',
    '6. Ý kiến phụ huynh: đề nghị tăng cường kèm cặp học sinh yếu môn Toán, Tiếng Anh; nhà trường bố trí phụ đạo buổi chiều.',
    '',
    'Kết luận: 100% phụ huynh có mặt nhất trí với các nội dung trên. Cuộc họp kết thúc lúc 10h00 cùng ngày.',
  ].join('\n');
  const now = atHour(MEETING_DATE, 10);
  db.insert(journalEntries)
    .values({
      classId: ctx.classId,
      kind: 'hop_phu_huynh',
      date: MEETING_DATE,
      weekStart: null,
      title: 'Biên bản họp phụ huynh đầu năm học 2026–2027',
      content,
      planNext: 'GVCN tổng hợp ý kiến gửi nhà trường; Ban đại diện CMHS lập kế hoạch thu, chi quỹ lớp và công khai trước ngày 30/09.',
      attendees: JSON.stringify(names),
      createdAt: now,
      updatedAt: now,
    })
    .run();
}

/** Sự kiện: Tết Trung thu 2026 */
function seedEvent(db: DbOrTx, d: SeedJournalData): void {
  const { ctx } = d;
  const now = atHour(MID_AUTUMN_DATE, 17);
  db.insert(journalEntries)
    .values({
      classId: ctx.classId,
      kind: 'su_kien',
      date: MID_AUTUMN_DATE,
      weekStart: null,
      title: 'Vui Tết Trung thu 2026',
      content: [
        `Lớp tổ chức "Vui Tết Trung thu" chiều ${dmy(MID_AUTUMN_DATE)} tại sân trường cùng khối 7.`,
        'Hoạt động: thi làm đèn lồng (tổ 3 đạt giải Nhất khối), bày mâm cỗ, văn nghệ, rước đèn.',
        `Kinh phí từ quỹ lớp và phụ huynh ủng hộ: 1.200.000 đ (bánh, nước, trang trí). ${d.studentRows.length}/${d.studentRows.length} học sinh tham gia.`,
        'Ban đại diện CMHS hỗ trợ chuẩn bị mâm cỗ; nhiều phụ huynh đến dự.',
      ].join('\n'),
      planNext: 'Rút kinh nghiệm: phân công sớm hơn, chuẩn bị âm thanh tốt hơn cho phần văn nghệ.',
      attendees: '[]',
      createdAt: now,
      updatedAt: now,
    })
    .run();
}

/** Chủ nhật đầu tiên sau `date` + ít nhất `minDays` ngày */
function nextSunday(date: string, minDays: number): string {
  let d = addDays(date, minDays);
  while (new Date(d + 'T00:00:00Z').getUTCDay() !== 0) d = addDays(d, 1);
  return d;
}

/** 4 thông báo: 1 ghim (lịch họp PH), thu quỹ, lịch kiểm tra giữa kì, 1 đã hết hạn (BHYT) */
function seedAnnouncements(db: DbOrTx, d: SeedJournalData): void {
  const { ctx } = d;
  const meeting = nextSunday(ctx.today, 7);
  const examStart = addDays(weekRange(ctx.today, 1).from, 14);
  const scoreSubjects = d.subjectRows.filter((s) => s.kind === 'score').slice(0, 6);
  const examLines = scoreSubjects.map((s, i) => `- ${dmy(addDays(examStart, Math.floor(i / 2)))}: ${s.name}`);
  const rows: Array<typeof announcements.$inferInsert> = [
    {
      classId: ctx.classId,
      title: `Lịch họp phụ huynh giữa học kì I – ${dmy(meeting)}`,
      body: `Kính mời quý phụ huynh dự họp lúc 8h00 Chủ nhật ${dmy(meeting)} tại phòng học của lớp. Nội dung: sơ kết nửa đầu học kì I, trao đổi về tình hình học tập, rèn luyện của các em và kế hoạch ôn tập kiểm tra giữa kì. Rất mong quý phụ huynh có mặt đầy đủ, đúng giờ.`,
      pinned: true,
      audience: 'phu_huynh',
      publishAt: at8h(addDays(ctx.today, -2)),
      expiresAt: `${addDays(meeting, 1)}T00:00:00.000Z`,
      sentCount: 0,
      createdAt: at8h(addDays(ctx.today, -2)),
      updatedAt: at8h(addDays(ctx.today, -2)),
    },
    {
      classId: ctx.classId,
      title: 'Thu quỹ lớp học kì I',
      body: `Theo thống nhất tại cuộc họp phụ huynh đầu năm, lớp thu quỹ học kì I: 300.000 đ/học sinh. Phụ huynh nộp cho thủ quỹ lớp hoặc chuyển khoản cho Ban đại diện CMHS trước ngày ${dmy(addDays(ctx.today, 10))}. Số tiền thu, chi sẽ được công khai trên cổng phụ huynh.`,
      pinned: false,
      audience: 'phu_huynh',
      publishAt: at8h(addDays(ctx.today, -10)),
      expiresAt: `${addDays(ctx.today, 20)}T00:00:00.000Z`,
      sentCount: d.studentRows.length,
      createdAt: at8h(addDays(ctx.today, -10)),
      updatedAt: at8h(addDays(ctx.today, -10)),
    },
    {
      classId: ctx.classId,
      title: 'Lịch kiểm tra giữa học kì I',
      body: ['Lịch kiểm tra giữa học kì I (tuần từ ' + dmy(examStart) + '):', ...examLines, 'Đề nghị các em ôn tập theo đề cương GV bộ môn đã phát; phụ huynh nhắc nhở các em học bài.'].join('\n'),
      pinned: false,
      audience: 'tat_ca',
      publishAt: at8h(addDays(ctx.today, -5)),
      expiresAt: `${addDays(examStart, 7)}T00:00:00.000Z`,
      sentCount: 0,
      createdAt: at8h(addDays(ctx.today, -5)),
      updatedAt: at8h(addDays(ctx.today, -5)),
    },
    {
      classId: ctx.classId,
      title: 'Nộp hồ sơ bảo hiểm y tế năm học 2026–2027',
      body: 'Phụ huynh nộp tờ khai tham gia BHYT học sinh (có chữ ký) và phí bảo hiểm cho GVCN trước ngày 30/09/2026 để nhà trường tổng hợp gửi cơ quan BHXH.',
      pinned: false,
      audience: 'phu_huynh',
      publishAt: at8h('2026-09-14'),
      expiresAt: `${addDays(ctx.today, -14)}T00:00:00.000Z`,
      sentCount: d.studentRows.length,
      createdAt: at8h('2026-09-14'),
      updatedAt: at8h('2026-09-14'),
    },
  ];
  for (const r of rows) db.insert(announcements).values(r).run();
}

/** 5 đơn xin phép: 3 đã duyệt từ cổng (khớp bản ghi co_phep sẵn có), 1 chờ duyệt, 1 từ chối */
function seedLeaveRequests(db: DbOrTx, d: SeedJournalData): void {
  const { ctx, rng } = d;
  // (học sinh, ngày) có nghỉ có phép – chọn 3 học sinh khác nhau
  const excused = new Map<string, { studentId: number; date: string; sessions: Set<string> }>();
  for (const a of d.attRows) {
    if (a.kind !== 'co_phep' || a.date < '2026-09-07') continue;
    const key = `${a.studentId}|${a.date}`;
    const cur = excused.get(key) ?? { studentId: a.studentId, date: a.date, sessions: new Set<string>() };
    cur.sessions.add(a.session);
    excused.set(key, cur);
  }
  const candidates = rng.shuffle([...excused.values()]);
  const approved: Array<{ studentId: number; date: string; sessions: LeaveSessions }> = [];
  const usedStudents = new Set<number>();
  for (const c of candidates) {
    if (approved.length >= 3) break;
    if (usedStudents.has(c.studentId)) continue;
    usedStudents.add(c.studentId);
    approved.push({ studentId: c.studentId, date: c.date, sessions: c.sessions.size === 2 ? 'ca_ngay' : c.sessions.has('chieu') ? 'chieu' : 'sang' });
  }
  // thiếu dữ liệu chuyên cần (seed nhỏ) → tạo đơn với ngày bất kì trong quá khứ (không tạo chuyên cần)
  while (approved.length < 3 && d.studentRows.length > approved.length) {
    const s = rng.pick(d.studentRows.filter((x) => !usedStudents.has(x.id)));
    usedStudents.add(s.id);
    approved.push({ studentId: s.id, date: addDays(ctx.today, -rng.int(3, 20)), sessions: 'ca_ngay' });
  }
  const rows: Array<typeof leaveRequests.$inferInsert> = approved.map((a) => {
    const created = atHour(addDays(a.date, -1), rng.int(18, 21));
    return {
      studentId: a.studentId,
      guardianId: d.primaryGuardian.get(a.studentId)?.id ?? null,
      fromDate: a.date,
      toDate: a.date,
      sessions: a.sessions,
      reason: rng.pick(LEAVE_REASONS),
      status: 'da_duyet',
      source: 'portal',
      teacherNote: rng.pick(['Đã duyệt. Nhắc em chép bài đầy đủ.', 'Đồng ý. Chúc em mau khỏe.', '']),
      decidedAt: atHour(addDays(a.date, -1), 22),
      createdAt: created,
    };
  });

  const others = d.studentRows.filter((s) => !usedStudents.has(s.id));
  const pendingStudent = others.length ? rng.pick(others) : d.studentRows[0]!;
  let nextMonday = addDays(ctx.today, 1);
  while (new Date(nextMonday + 'T00:00:00Z').getUTCDay() !== 1) nextMonday = addDays(nextMonday, 1);
  rows.push({
    studentId: pendingStudent.id,
    guardianId: d.primaryGuardian.get(pendingStudent.id)?.id ?? null,
    fromDate: nextMonday,
    toDate: addDays(nextMonday, 1),
    sessions: 'ca_ngay',
    reason: 'Gia đình có việc ở quê, xin phép cho cháu nghỉ 2 ngày đầu tuần. Cháu sẽ mượn vở bạn chép bài bù.',
    status: 'cho_duyet',
    source: 'portal',
    teacherNote: '',
    decidedAt: null,
    createdAt: atHour(ctx.today, 7),
  });

  const rejectedPool = others.filter((s) => s.id !== pendingStudent.id);
  const rejectedStudent = rejectedPool.length ? rng.pick(rejectedPool) : d.studentRows[0]!;
  let rejectedDate = addDays(ctx.today, -rng.int(3, 6));
  while (new Date(rejectedDate + 'T00:00:00Z').getUTCDay() === 0) rejectedDate = addDays(rejectedDate, -1);
  rows.push({
    studentId: rejectedStudent.id,
    guardianId: d.primaryGuardian.get(rejectedStudent.id)?.id ?? null,
    fromDate: rejectedDate,
    toDate: rejectedDate,
    sessions: 'sang',
    reason: 'Xin phép cho cháu nghỉ buổi sáng để đi thi đấu bóng đá của phường',
    status: 'tu_choi',
    source: 'portal',
    teacherNote: 'Buổi sáng có kiểm tra giữa kì môn Toán, đề nghị gia đình sắp xếp cho em đi học. GVCN đã gọi điện trao đổi.',
    decidedAt: atHour(addDays(rejectedDate, -1), 20),
    createdAt: atHour(addDays(rejectedDate, -2), 19),
  });

  for (const r of rows) db.insert(leaveRequests).values(r).run();
}

/** Sổ đầu bài 2 tuần gần nhất: thứ 2–6 (≤ today), 5 tiết/ngày, môn xoay vòng, GV = GV bộ môn, xếp loại 60/30/8/2, vắng theo chuyên cần buổi sáng */
function seedLessonLogs(db: DbOrTx, d: SeedJournalData): void {
  const { ctx, rng } = d;
  if (d.subjectRows.length === 0) return;
  const thisWeek = weekRange(ctx.today, 1).from;
  const lessonNo = new Map<number, number>();
  for (const s of d.subjectRows) lessonNo.set(s.id, rng.int(4, 9));
  const absentOn = new Map<string, number[]>();
  for (const a of d.attRows) {
    if (a.session !== 'sang') continue;
    const list = absentOn.get(a.date) ?? [];
    list.push(a.studentId);
    absentOn.set(a.date, list);
  }
  const rows: Array<typeof lessonLogs.$inferInsert> = [];
  for (const ws of [addDays(thisWeek, -7), thisWeek]) {
    for (let day = 0; day < 5; day++) {
      const date = addDays(ws, day);
      if (date > ctx.today) break;
      for (let period = 1; period <= PERIODS_PER_DAY; period++) {
        const subject = d.subjectRows[(day * PERIODS_PER_DAY + period - 1) % d.subjectRows.length]!;
        const rating = rng.weighted(RATING_WEIGHTS);
        const n = lessonNo.get(subject.id) ?? 1;
        const topic = rng.pick([`Bài ${n} (tiết 1)`, `Bài ${n} (tiết 2)`, `Luyện tập bài ${n}`, 'Ôn tập chương', 'Kiểm tra 15 phút', 'Thực hành', `Bài ${n}: học bài mới`]);
        if (topic.startsWith('Bài') && topic.includes('tiết 2')) lessonNo.set(subject.id, n + 1);
        const note = rating === 'yeu' || rating === 'trung_binh' ? rng.pick(LESSON_NOTES_LOW) : rng.chance(0.15) ? rng.pick(LESSON_NOTES_GOOD) : '';
        const absent = absentOn.get(date) ?? [];
        const at = atHour(date, 7 + period);
        rows.push({
          classId: ctx.classId,
          date,
          period,
          subjectId: subject.id,
          subjectName: subject.name,
          teacherName: subject.teacherName,
          content: topic,
          rating,
          absentStudentIds: JSON.stringify(absent),
          note,
          createdAt: at,
          updatedAt: at,
        });
      }
    }
  }
  for (const r of rows) db.insert(lessonLogs).values(r).run();
}
