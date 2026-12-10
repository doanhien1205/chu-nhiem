/**
 * Dữ liệu mẫu cho dấu vết số: nhật ký liên lạc với phụ huynh (contact_logs) và nhật ký hoạt động (activity_log).
 * Chạy trong cùng transaction với seed chính; chỉ dùng dữ liệu đã có của lớp (học sinh, phụ huynh, vi phạm, chuyên cần...).
 * Dùng PRNG có hạt (ctx.seed) để dữ liệu tái lập được.
 */
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '../../lib/db';
import type { SeedExtContext } from './index';
import { activityLog, attendance, commendations, contactLogs, guardians, messages, students, violations } from '../schema';
import { addDays, formatDateVN } from '../../../shared/dates';
import type { ActivityActor, ContactChannel, ContactDirection } from '../../../shared/types';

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

const pad = (n: number) => String(n).padStart(2, '0');
const givenName = (full: string) => full.trim().split(/\s+/).at(-1) ?? full;

interface ActivitySeed {
  at: string;
  actor?: ActivityActor;
  actorDetail?: string;
  action: string;
  entity: string;
  entityId?: number | null;
  studentId?: number | null;
  summary: string;
  details?: Record<string, unknown>;
}

interface ContactSeed {
  studentId: number;
  guardianId: number | null;
  date: string;
  channel: ContactChannel;
  direction: ContactDirection;
  subject: string;
  content: string;
  outcome: string;
  followUpDate: string | null;
}

export function seedActivity(db: DbOrTx, ctx: SeedExtContext): void {
  const rand = mulberry32((ctx.seed ^ 0x5eed_ac71) >>> 0);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!;
  const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  /** Thời điểm ISO (UTC) trong ngày `date` theo giờ Việt Nam (mặc định 07–17h); giờ < 7 rơi về ngày trước theo UTC */
  const atOf = (date: string, hourVN?: number) => {
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d, (hourVN ?? between(7, 17)) - 7, between(0, 59), between(0, 59))).toISOString();
  };
  const minDate = (a: string, b: string) => (a < b ? a : b);
  const today = ctx.today;

  const active = db
    .select()
    .from(students)
    .where(and(eq(students.classId, ctx.classId), eq(students.status, 'active')))
    .orderBy(asc(students.sortOrder), asc(students.id))
    .all();
  if (active.length < 3) return;
  const ids = active.map((s) => s.id);
  const byId = new Map(active.map((s) => [s.id, s] as const));

  const primaryGuardian = new Map<number, { id: number; name: string }>();
  for (const g of db.select().from(guardians).where(inArray(guardians.studentId, ids)).orderBy(desc(guardians.isPrimary), asc(guardians.id)).all()) {
    if (!primaryGuardian.has(g.studentId)) primaryGuardian.set(g.studentId, { id: g.id, name: g.name });
  }
  const guardianOf = (studentId: number) => primaryGuardian.get(studentId) ?? null;

  const viols = db.select().from(violations).where(inArray(violations.studentId, ids)).orderBy(desc(violations.date), desc(violations.id)).all();
  const unexcused = db
    .select()
    .from(attendance)
    .where(and(inArray(attendance.studentId, ids), eq(attendance.kind, 'khong_phep')))
    .orderBy(desc(attendance.date))
    .all();
  const kudos = db.select().from(commendations).where(inArray(commendations.studentId, ids)).orderBy(desc(commendations.date)).all();
  const sentMessages = db.select().from(messages).where(inArray(messages.studentId, ids)).orderBy(desc(messages.createdAt)).all();

  // ---------- Nhật ký liên lạc (~12 bản ghi, ~8 học sinh) ----------
  const used = new Set<number>();
  const takeStudent = (preferred: number[]): number => {
    const fresh = preferred.find((id) => !used.has(id)) ?? ids.find((id) => !used.has(id)) ?? pick(ids);
    used.add(fresh);
    return fresh;
  };
  const contacts: ContactSeed[] = [];

  // 4 cuộc gọi báo vi phạm (học sinh có vi phạm gần đây, mức 2–3 ưu tiên)
  const seriousFirst = [...viols].sort((a, b) => (b.severity === 'nang' ? 2 : b.severity === 'vua' ? 1 : 0) - (a.severity === 'nang' ? 2 : a.severity === 'vua' ? 1 : 0));
  const violStudents = [...new Set(seriousFirst.map((v) => v.studentId))];
  for (let i = 0; i < 4; i++) {
    const studentId = takeStudent(violStudents);
    const v = viols.find((x) => x.studentId === studentId);
    const s = byId.get(studentId)!;
    const date = v ? minDate(addDays(v.date, between(0, 1)), today) : addDays(today, -between(3, 30));
    const g = guardianOf(studentId);
    const title = v?.title || 'vi phạm nội quy';
    contacts.push({
      studentId,
      guardianId: g?.id ?? null,
      date,
      channel: 'goi_dien',
      direction: 'gvcn_den_ph',
      subject: `Thông báo vi phạm: ${title}`,
      content: `Gọi điện cho ${g ? g.name : 'phụ huynh'} thông báo em ${givenName(s.fullName)} ${title.toLowerCase()} ngày ${formatDateVN(v?.date ?? date)}${
        v?.measure ? `; biện pháp: ${v.measure === 'tu_kiem_diem' ? 'viết bản tự kiểm điểm' : v.measure === 'phe_binh' ? 'phê bình trước lớp' : 'nhắc nhở'}` : ''
      }. Đề nghị gia đình phối hợp nhắc nhở.`,
      outcome: pick([
        'Phụ huynh đã nắm thông tin, hứa nhắc nhở con ở nhà.',
        'Phụ huynh xin lỗi và cam kết theo dõi việc học của con sát hơn.',
        'Phụ huynh bận, hẹn gọi lại; đã nhắn Zalo tóm tắt nội dung.',
        'Gia đình đồng ý cho em viết bản tự kiểm điểm và sẽ ký xác nhận.',
      ]),
      followUpDate: i < 2 ? minDate(addDays(date, 7), addDays(today, 14)) : null,
    });
  }

  // 2 lần gặp trực tiếp
  for (let i = 0; i < 2; i++) {
    const studentId = takeStudent(i === 0 ? violStudents.slice(4) : [...new Set(unexcused.map((a) => a.studentId))]);
    const s = byId.get(studentId)!;
    const g = guardianOf(studentId);
    const date = addDays(today, -between(5, 25));
    contacts.push({
      studentId,
      guardianId: g?.id ?? null,
      date,
      channel: 'gap_truc_tiep',
      direction: 'gvcn_den_ph',
      subject: i === 0 ? 'Trao đổi về kết quả học tập và nề nếp' : 'Trao đổi về việc nghỉ học không phép',
      content:
        i === 0
          ? `Mời ${g ? g.name : 'phụ huynh'} đến trường trao đổi: em ${givenName(s.fullName)} có dấu hiệu sa sút điểm thường xuyên và hay mất trật tự trong giờ. Thống nhất kế hoạch kèm cặp tại nhà, kiểm tra vở ghi hằng tuần.`
          : `Gặp ${g ? g.name : 'phụ huynh'} sau buổi học: em ${givenName(s.fullName)} nghỉ không phép nhiều buổi gần đây. Gia đình cho biết em hay viện lý do ốm; thống nhất phụ huynh sẽ gọi báo GVCN khi em nghỉ.`,
      outcome: i === 0 ? 'Phụ huynh đồng ý kế hoạch; GVCN sẽ báo kết quả sau 2 tuần.' : 'Phụ huynh cam kết đưa em đến lớp đúng giờ và báo khi nghỉ.',
      followUpDate: minDate(addDays(date, 14), addDays(today, 10)),
    });
  }

  // 3 tin Zalo nhắc nghỉ học
  const absentStudents = [...new Set(unexcused.map((a) => a.studentId))];
  for (let i = 0; i < 3; i++) {
    const studentId = takeStudent(absentStudents);
    const a = unexcused.find((x) => x.studentId === studentId);
    const s = byId.get(studentId)!;
    const g = guardianOf(studentId);
    const date = a ? minDate(a.date, today) : addDays(today, -between(2, 20));
    contacts.push({
      studentId,
      guardianId: g?.id ?? null,
      date,
      channel: 'zalo',
      direction: 'gvcn_den_ph',
      subject: 'Nhắc nghỉ học không phép',
      content: `Nhắn Zalo cho ${g ? g.name : 'phụ huynh'}: em ${givenName(s.fullName)} vắng ${a?.session === 'chieu' ? 'buổi chiều' : 'buổi sáng'} ngày ${formatDateVN(date)} không có lý do. Đề nghị gia đình xác nhận và nhắc em đi học đầy đủ.`,
      outcome: pick(['Phụ huynh trả lời: em ốm, quên xin phép; sẽ gửi đơn sau.', 'Phụ huynh đã xem, chưa phản hồi.', 'Phụ huynh xác nhận em đi học lại từ hôm sau.']),
      followUpDate: null,
    });
  }

  // 1 họp phụ huynh đầu năm (ghi cho học sinh có nhiều vi phạm nhất còn lại)
  {
    const studentId = takeStudent(violStudents.slice(2));
    const s = byId.get(studentId)!;
    const g = guardianOf(studentId);
    const date = minDate(addDays(today, -between(28, 40)), today);
    contacts.push({
      studentId,
      guardianId: g?.id ?? null,
      date,
      channel: 'hop_phu_huynh',
      direction: 'gvcn_den_ph',
      subject: 'Họp phụ huynh đầu năm – trao đổi riêng',
      content: `Sau buổi họp phụ huynh đầu năm, trao đổi riêng với ${g ? g.name : 'phụ huynh'} về tình hình em ${givenName(s.fullName)}: nề nếp chưa ổn định, cần gia đình quản lý giờ giấc và điện thoại.`,
      outcome: 'Phụ huynh ghi nhận, sẽ hạn chế điện thoại buổi tối.',
      followUpDate: null,
    });
  }

  // 1 giấy mời phụ huynh (vi phạm mức 3 nếu có)
  {
    const nang = viols.find((v) => v.severity === 'nang');
    const studentId = nang ? nang.studentId : takeStudent([]);
    const s = byId.get(studentId)!;
    const g = guardianOf(studentId);
    const date = nang ? minDate(addDays(nang.date, 1), today) : addDays(today, -between(3, 15));
    contacts.push({
      studentId,
      guardianId: g?.id ?? null,
      date,
      channel: 'thu_giay',
      direction: 'gvcn_den_ph',
      subject: 'Giấy mời phụ huynh đến trường',
      content: `Gửi giấy mời ${g ? g.name : 'phụ huynh'} đến trường làm việc về vi phạm "${nang?.title ?? 'vi phạm nội quy'}" của em ${givenName(s.fullName)}; có mặt Ban giám hiệu và GVCN.`,
      outcome: 'Phụ huynh đã nhận giấy mời, xác nhận sẽ đến đúng hẹn.',
      followUpDate: minDate(addDays(date, 3), addDays(today, 5)),
    });
  }

  // 1 phụ huynh gửi góp ý qua cổng phụ huynh (chiều ph_den_gvcn)
  const withGuardian = ids.filter((id) => primaryGuardian.has(id)).slice(0, 12);
  const portalStudentId = pick(withGuardian.length ? withGuardian : ids);
  {
    const s = byId.get(portalStudentId)!;
    const g = guardianOf(portalStudentId);
    const date = addDays(today, -between(1, 6));
    contacts.push({
      studentId: portalStudentId,
      guardianId: g?.id ?? null,
      date,
      channel: 'cong_phu_huynh',
      direction: 'ph_den_gvcn',
      subject: 'Góp ý qua cổng phụ huynh',
      content: `${g ? g.name : 'Phụ huynh'} gửi góp ý: mong cô thông báo lịch kiểm tra giữa kì sớm hơn để gia đình nhắc em ${givenName(s.fullName)} ôn tập; hỏi thêm về khoản thu quỹ lớp học kì I.`,
      outcome: 'Đã trả lời qua Zalo: gửi lịch kiểm tra và công khai quỹ lớp cho phụ huynh.',
      followUpDate: null,
    });
  }

  const insertedContacts = db
    .insert(contactLogs)
    .values(
      contacts.map((c) => ({
        ...c,
        createdAt: atOf(c.date),
        updatedAt: atOf(c.date),
      })),
    )
    .returning({ id: contactLogs.id, studentId: contactLogs.studentId, date: contactLogs.date, channel: contactLogs.channel })
    .all();

  // ---------- Nhật ký hoạt động ----------
  const acts: ActivitySeed[] = [];
  const details = (method: string, path: string, bodyKeys: string[], status = 200) => ({ method, path, status, bodyKeys });
  const cid = ctx.classId;

  // GVCN tạo vi phạm (8 vi phạm gần nhất)
  for (const v of viols.slice(0, 8)) {
    acts.push({
      at: atOf(minDate(v.date, today), between(8, 16)),
      action: 'create',
      entity: 'violations',
      entityId: v.id,
      studentId: v.studentId,
      summary: `Tạo vi phạm #${v.id}`,
      details: details('POST', `/api/classes/${cid}/violations`, ['studentId', 'typeId', 'date', 'description', 'measure', 'reporter'], 201),
    });
  }
  // Lưu điểm (4 lần)
  const scoreSubjects = ['Toán', 'Ngữ văn', 'Tiếng Anh', 'Khoa học tự nhiên'];
  for (let i = 0; i < 4; i++) {
    const n = active.length;
    acts.push({
      at: atOf(addDays(today, -between(2, 40)), between(13, 17)),
      action: 'update',
      entity: 'scores',
      summary: `Lưu điểm (${n} mục) – ${scoreSubjects[i]}, HK1`,
      details: details('PUT', `/api/classes/${cid}/scores`, ['entries']),
    });
  }
  // Gửi tin nhắn (3 lần, bám theo tin đã có nếu seed chính đã tạo)
  for (let i = 0; i < 3; i++) {
    const k = between(1, 4);
    const m = sentMessages[i];
    acts.push({
      at: m ? m.createdAt : atOf(addDays(today, -between(1, 30)), between(16, 17)),
      action: 'send',
      entity: 'messages',
      studentId: m?.studentId ?? null,
      summary: `Gửi tin nhắn (${k} học sinh)`,
      details: details('POST', '/api/messages/send', ['studentIds', 'templateKey', 'params', 'relatedType', 'relatedId']),
    });
  }
  // Lưu chuyên cần (3 ngày)
  for (let i = 0; i < 3; i++) {
    const d = addDays(today, -between(0, 14));
    acts.push({
      at: atOf(d, between(7, 8)),
      action: 'update',
      entity: 'attendance',
      summary: `Lưu chuyên cần (${between(1, 4)} mục) – ${formatDateVN(d)}`,
      details: details('PUT', `/api/classes/${cid}/attendance`, ['date', 'entries']),
    });
  }
  // Cập nhật học sinh (2)
  for (const s of [active[between(0, active.length - 1)]!, active[between(0, active.length - 1)]!]) {
    acts.push({
      at: atOf(addDays(today, -between(5, 45)), between(9, 11)),
      action: 'update',
      entity: 'students',
      entityId: s.id,
      studentId: s.id,
      summary: `Cập nhật học sinh #${s.id}`,
      details: details('PUT', `/api/students/${s.id}`, ['address', 'guardians', 'note']),
    });
  }
  // Tạo nhật ký liên lạc (3 bản ghi GVCN ghi)
  for (const c of insertedContacts.filter((x) => x.channel !== 'cong_phu_huynh').slice(0, 3)) {
    acts.push({
      at: atOf(minDate(c.date, today), between(17, 17)),
      action: 'create',
      entity: 'contact-logs',
      entityId: c.id,
      studentId: c.studentId,
      summary: `Tạo nhật ký liên lạc #${c.id}`,
      details: details('POST', `/api/students/${c.studentId}/contact-logs`, ['guardianId', 'date', 'channel', 'subject', 'content', 'outcome'], 201),
    });
  }
  // Khen thưởng (2)
  for (const k of kudos.slice(0, 2)) {
    acts.push({
      at: atOf(minDate(k.date, today), between(10, 15)),
      action: 'create',
      entity: 'commendations',
      entityId: k.id,
      studentId: k.studentId,
      summary: `Tạo khen thưởng #${k.id}`,
      details: details('POST', `/api/classes/${cid}/commendations`, ['studentId', 'date', 'kind', 'title', 'note'], 201),
    });
  }
  // Đổi chỗ ngồi (2) – entity seating (hiện trên dòng thời gian học sinh, kind 'seat')
  const seatMoves: Array<[string, string]> = [
    ['r0c1s0', 'r2c0s1'],
    ['r3c2s1', 'r1c1s0'],
  ];
  seatMoves.forEach(([from, to], i) => {
    const s = active[(i * 7 + 3) % active.length]!;
    acts.push({
      at: atOf(addDays(today, -between(1, 20)), between(7, 8)),
      action: i === 0 ? 'assign' : 'swap',
      entity: 'seating',
      entityId: 1,
      studentId: s.id,
      summary: `Chuyển ${s.fullName} từ ${from} sang ${to}`,
      details: details('POST', `/api/seating/1/${i === 0 ? 'assign' : 'swap'}`, i === 0 ? ['seatId', 'studentId'] : ['seatA', 'seatB']),
    });
  });

  // Phụ huynh (3): đăng nhập cổng, gửi đơn xin phép, gửi góp ý
  {
    const g = guardianOf(portalStudentId);
    const d1 = addDays(today, -between(1, 6));
    const feedback = insertedContacts.find((x) => x.channel === 'cong_phu_huynh');
    acts.push({
      at: atOf(d1, between(19, 21)),
      actor: 'phu_huynh',
      actorDetail: g?.name ?? 'Phụ huynh',
      action: 'login',
      entity: 'portal',
      studentId: portalStudentId,
      summary: 'Đăng nhập cổng phụ huynh',
      details: details('POST', '/api/portal/login', ['studentCode', 'phone']),
    });
    acts.push({
      at: atOf(d1, between(21, 21)),
      actor: 'phu_huynh',
      actorDetail: g?.name ?? 'Phụ huynh',
      action: 'create',
      entity: 'feedback',
      entityId: feedback?.id ?? null,
      studentId: portalStudentId,
      summary: 'Gửi góp ý qua cổng phụ huynh',
      details: details('POST', '/api/portal/feedback', ['subject', 'content'], 201),
    });
    const leaveStudent = absentStudents[0] ?? ids[1]!;
    const lg = guardianOf(leaveStudent);
    acts.push({
      at: atOf(addDays(today, -between(0, 3)), between(6, 7)),
      actor: 'phu_huynh',
      actorDetail: lg?.name ?? 'Phụ huynh',
      action: 'create',
      entity: 'leave-requests',
      studentId: leaveStudent,
      summary: 'Gửi đơn xin phép nghỉ học (cả ngày, lý do ốm)',
      details: details('POST', '/api/portal/leave-requests', ['fromDate', 'toDate', 'sessions', 'reason'], 201),
    });
  }

  // Thiết bị (2): check-in thẻ, số liệu cảm biến
  {
    const s = active[between(0, active.length - 1)]!;
    const d = addDays(today, -between(0, 2));
    acts.push({
      at: atOf(d, 6),
      actor: 'thiet_bi',
      actorDetail: 'Đầu đọc thẻ cửa lớp',
      action: 'create',
      entity: 'checkins',
      studentId: s.id,
      summary: `Check-in thẻ RFID: ${s.fullName}`,
      details: details('POST', '/api/iot/checkin', ['studentCode', 'at'], 201),
    });
    acts.push({
      at: atOf(d, 7),
      actor: 'thiet_bi',
      actorDetail: 'Cảm biến phòng học',
      action: 'create',
      entity: 'telemetry',
      summary: `Gửi số liệu cảm biến (nhiệt độ ${between(27, 31)}°C, độ ẩm ${between(60, 80)}%)`,
      details: details('POST', '/api/iot/telemetry', ['metrics', 'at'], 201),
    });
  }

  db.insert(activityLog)
    .values(
      acts.map((a) => ({
        at: a.at,
        actor: a.actor ?? 'gvcn',
        actorDetail: a.actorDetail ?? (a.actor === undefined || a.actor === 'gvcn' ? ctx.teacherName : ''),
        action: a.action,
        entity: a.entity,
        entityId: a.entityId ?? null,
        classId: ctx.classId,
        studentId: a.studentId ?? null,
        summary: a.summary,
        details: JSON.stringify(a.details ?? {}),
      })),
    )
    .run();
}
