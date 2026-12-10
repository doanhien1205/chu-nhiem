/**
 * Chuyển row drizzle (snake_case trong DB, camelCase trong TS) → kiểu dùng chung trong `src/shared/types.ts`.
 * Mọi route/service nên trả dữ liệu qua các hàm này để hợp đồng API thống nhất
 * (parse JSON, ép kiểu literal, không rò rỉ cột nội bộ).
 */
import type {
  attendance,
  classes,
  commendations,
  conductAssessments,
  guardians,
  messageTemplates,
  messages,
  retests,
  scoreRecords,
  students,
  subjects,
  violationTypes,
  zaloFollowers,
} from '../db/schema';
import type {
  AttendanceRecord,
  ClassInfo,
  Commendation,
  ConductAssessment,
  Guardian,
  Message,
  MessageTemplate,
  Retest,
  ScoreRecord,
  Student,
  StudentWithGuardians,
  Subject,
  ViolationType,
  ZaloFollower,
} from '../../shared/types';
import { parseJson } from '../lib/util';

export type ClassRow = typeof classes.$inferSelect;
export type StudentRow = typeof students.$inferSelect;
export type StudentInsert = typeof students.$inferInsert;
export type GuardianRow = typeof guardians.$inferSelect;
export type GuardianInsert = typeof guardians.$inferInsert;
export type SubjectRow = typeof subjects.$inferSelect;
export type SubjectInsert = typeof subjects.$inferInsert;
export type ScoreRecordRow = typeof scoreRecords.$inferSelect;
export type RetestRow = typeof retests.$inferSelect;
export type ConductRow = typeof conductAssessments.$inferSelect;
export type ViolationTypeRow = typeof violationTypes.$inferSelect;
export type AttendanceRow = typeof attendance.$inferSelect;
export type CommendationRow = typeof commendations.$inferSelect;
export type MessageTemplateRow = typeof messageTemplates.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type ZaloFollowerRow = typeof zaloFollowers.$inferSelect;

export function toClassInfo(r: ClassRow): ClassInfo {
  return {
    id: r.id,
    name: r.name,
    grade: r.grade,
    schoolYear: r.schoolYear,
    schoolName: r.schoolName,
    teacherName: r.teacherName,
    teacherPhone: r.teacherPhone,
    hk1Start: r.hk1Start,
    hk1End: r.hk1End,
    hk2Start: r.hk2Start,
    hk2End: r.hk2End,
    isCurrent: r.isCurrent,
    note: r.note,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/** Parse cột JSON `exempt_subject_codes` an toàn (chỉ giữ chuỗi) */
export function parseExemptCodes(text: string | null | undefined): string[] {
  const arr = parseJson<unknown>(text, []);
  return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
}

export function toStudent(r: StudentRow): Student {
  return {
    id: r.id,
    classId: r.classId,
    code: r.code,
    fullName: r.fullName,
    dob: r.dob,
    gender: r.gender,
    ethnicity: r.ethnicity,
    address: r.address,
    status: r.status,
    joinedAt: r.joinedAt,
    leftAt: r.leftAt,
    exemptSubjectCodes: parseExemptCodes(r.exemptSubjectCodes),
    role: (r.role || '') as Student['role'],
    groupNo: r.groupNo ?? null,
    note: r.note,
    sortOrder: r.sortOrder,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export function toGuardian(r: GuardianRow): Guardian {
  return {
    id: r.id,
    studentId: r.studentId,
    name: r.name,
    relation: r.relation,
    phone: r.phone,
    zaloPhone: r.zaloPhone,
    zaloUserId: r.zaloUserId,
    isPrimary: r.isPrimary,
    notify: r.notify,
    note: r.note,
  };
}

export function toStudentWithGuardians(r: StudentRow, g: GuardianRow[]): StudentWithGuardians {
  return { ...toStudent(r), guardians: g.map(toGuardian) };
}

export function toSubject(r: SubjectRow): Subject {
  return {
    id: r.id,
    classId: r.classId,
    code: r.code,
    name: r.name,
    shortName: r.shortName,
    kind: r.kind,
    periodsPerYear: r.periodsPerYear,
    txCount: r.txCount,
    groupCode: r.groupCode,
    teacherName: r.teacherName,
    sortOrder: r.sortOrder,
    isActive: r.isActive,
  };
}

export function toScoreRecord(r: ScoreRecordRow): ScoreRecord {
  return {
    id: r.id,
    studentId: r.studentId,
    subjectId: r.subjectId,
    semester: r.semester === 2 ? 2 : 1,
    kind: r.kind,
    seq: r.seq,
    value: r.value,
    level: r.level,
    note: r.note,
    updatedAt: r.updatedAt,
  };
}

export function toRetest(r: RetestRow): Retest {
  return { id: r.id, studentId: r.studentId, subjectId: r.subjectId, value: r.value, level: r.level, date: r.date, note: r.note };
}

export function toConductAssessment(r: ConductRow): ConductAssessment {
  return {
    id: r.id,
    studentId: r.studentId,
    semester: r.semester === 0 ? 0 : r.semester === 2 ? 2 : 1,
    level: r.level,
    comment: r.comment,
    updatedAt: r.updatedAt,
  };
}

export function toViolationType(r: ViolationTypeRow): ViolationType {
  return {
    id: r.id,
    classId: r.classId,
    code: r.code,
    name: r.name,
    points: r.points,
    severity: r.severity,
    isActive: r.isActive,
    sortOrder: r.sortOrder,
  };
}

export function toAttendanceRecord(r: AttendanceRow): AttendanceRecord {
  return { id: r.id, studentId: r.studentId, date: r.date, session: r.session, kind: r.kind, reason: r.reason, createdAt: r.createdAt };
}

export function toCommendation(r: CommendationRow): Commendation {
  return { id: r.id, studentId: r.studentId, date: r.date, kind: r.kind, title: r.title, points: r.points, note: r.note };
}

export function toMessageTemplate(r: MessageTemplateRow): MessageTemplate {
  const map = parseJson<unknown>(r.znsParamMap, {});
  const znsParamMap: Record<string, string> = {};
  if (map && typeof map === 'object' && !Array.isArray(map)) {
    for (const [k, v] of Object.entries(map as Record<string, unknown>)) if (typeof v === 'string') znsParamMap[k] = v;
  }
  return { id: r.id, key: r.key, name: r.name, body: r.body, znsTemplateId: r.znsTemplateId, znsParamMap, isSystem: r.isSystem };
}

export function toMessage(r: MessageRow): Message {
  return {
    id: r.id,
    studentId: r.studentId,
    guardianId: r.guardianId,
    recipientName: r.recipientName,
    recipientPhone: r.recipientPhone,
    recipientZaloUserId: r.recipientZaloUserId,
    channel: r.channel,
    templateKey: r.templateKey,
    body: r.body,
    status: r.status,
    providerMessageId: r.providerMessageId,
    error: r.error,
    deepLink: r.deepLink,
    relatedType: r.relatedType,
    relatedId: r.relatedId,
    createdAt: r.createdAt,
    sentAt: r.sentAt,
  };
}

export function toZaloFollower(r: ZaloFollowerRow): ZaloFollower {
  return { userId: r.userId, displayName: r.displayName, avatar: r.avatar, phone: r.phone, guardianId: r.guardianId, syncedAt: r.syncedAt };
}
