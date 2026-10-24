import { z } from 'zod';

/** Ngày 'YYYY-MM-DD' */
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD');
export const optionalDateStr = z.union([dateStr, z.literal(''), z.null()]).transform((v) => (v ? v : null));

export const semesterSchema = z.union([z.literal(1), z.literal(2)]);
export const periodSchema = z.enum(['hk1', 'hk2', 'year']);
export const subjectKindSchema = z.enum(['score', 'comment']);
export const commentLevelSchema = z.enum(['D', 'CD']);
export const scoreKindSchema = z.enum(['tx', 'gk', 'ck']);
export const level4Schema = z.enum(['T', 'K', 'D', 'CD']);
export const genderSchema = z.enum(['nam', 'nu', 'khac']);
export const studentStatusSchema = z.enum(['active', 'transferred_out', 'dropped']);
export const guardianRelationSchema = z.enum(['bo', 'me', 'ong', 'ba', 'nguoi_giam_ho', 'khac']);
export const severitySchema = z.enum(['nhe', 'vua', 'nang']);
export const measureSchema = z.enum(['nhac_nho', 'phe_binh', 'tu_kiem_diem', 'khac']);
export const attendanceSessionSchema = z.enum(['sang', 'chieu']);
export const attendanceKindSchema = z.enum(['co_phep', 'khong_phep']);
export const commendationKindSchema = z.enum(['tuyen_duong_lop', 'tuyen_duong_truong', 'giay_khen', 'thu_khen', 'khac']);
export const channelSchema = z.enum(['mock', 'manual', 'oa', 'zns']);

/** Điểm thang 10, tối đa 1 chữ số thập phân (TT22) */
export const scoreValueSchema = z
  .number()
  .min(0, 'Điểm nhỏ nhất là 0')
  .max(10, 'Điểm lớn nhất là 10')
  .refine((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-6, 'Điểm chỉ lấy đến 1 chữ số thập phân');

export const phoneSchema = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s.\-()]/g, ''))
  .refine((s) => s === '' || /^(\+?84|0)\d{9}$/.test(s), 'Số điện thoại không hợp lệ (10 số, bắt đầu bằng 0 hoặc +84)');

// ---------- Lớp ----------
export const classInputSchema = z.object({
  name: z.string().trim().min(1, 'Tên lớp bắt buộc').max(20),
  grade: z.number().int().min(6).max(9),
  schoolYear: z.string().trim().regex(/^\d{4}-\d{4}$/, 'Năm học dạng 2026-2027'),
  schoolName: z.string().trim().max(200).default(''),
  teacherName: z.string().trim().max(100).default(''),
  teacherPhone: phoneSchema.default(''),
  hk1Start: dateStr,
  hk1End: dateStr,
  hk2Start: dateStr,
  hk2End: dateStr,
  note: z.string().max(2000).default(''),
});
export type ClassInput = z.infer<typeof classInputSchema>;

// ---------- Học sinh ----------
export const studentInputSchema = z.object({
  code: z.string().trim().max(30).default(''),
  fullName: z.string().trim().min(1, 'Họ tên bắt buộc').max(100),
  dob: optionalDateStr.default(null),
  gender: genderSchema.default('nam'),
  ethnicity: z.string().trim().max(50).default(''),
  address: z.string().trim().max(300).default(''),
  status: studentStatusSchema.default('active'),
  joinedAt: optionalDateStr.default(null),
  leftAt: optionalDateStr.default(null),
  exemptSubjectCodes: z.array(z.string().trim().min(1)).default([]),
  note: z.string().max(2000).default(''),
  sortOrder: z.number().int().optional(),
});
export type StudentInput = z.infer<typeof studentInputSchema>;

export const guardianInputSchema = z.object({
  name: z.string().trim().min(1, 'Tên phụ huynh bắt buộc').max(100),
  relation: guardianRelationSchema.default('me'),
  phone: phoneSchema.default(''),
  zaloPhone: phoneSchema.default(''),
  zaloUserId: z.string().trim().max(50).nullable().default(null),
  isPrimary: z.boolean().default(false),
  notify: z.boolean().default(true),
  note: z.string().max(1000).default(''),
});
export type GuardianInput = z.infer<typeof guardianInputSchema>;

export const studentWithGuardiansInputSchema = studentInputSchema.extend({
  guardians: z.array(guardianInputSchema).optional(),
});

// ---------- Môn học ----------
export const subjectInputSchema = z.object({
  code: z.string().trim().min(1).max(20).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(1, 'Tên môn bắt buộc').max(100),
  shortName: z.string().trim().max(20).default(''),
  kind: subjectKindSchema,
  periodsPerYear: z.number().int().min(0).max(500).default(35),
  txCount: z.number().int().min(1).max(6).optional(),
  groupCode: z.string().trim().max(20).nullable().default(null),
  teacherName: z.string().trim().max(100).default(''),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().default(true),
});
export type SubjectInput = z.infer<typeof subjectInputSchema>;

// ---------- Điểm ----------
export const scoreEntrySchema = z.object({
  studentId: z.number().int().positive(),
  subjectId: z.number().int().positive(),
  semester: semesterSchema,
  kind: scoreKindSchema,
  seq: z.number().int().min(1).max(6),
  value: scoreValueSchema.nullable().optional(),
  level: commentLevelSchema.nullable().optional(),
  note: z.string().max(500).optional(),
});
export const scoreBulkSchema = z.object({ entries: z.array(scoreEntrySchema).max(5000) });

export const retestEntrySchema = z.object({
  studentId: z.number().int().positive(),
  subjectId: z.number().int().positive(),
  value: scoreValueSchema.nullable().optional(),
  level: commentLevelSchema.nullable().optional(),
  date: optionalDateStr.optional(),
  note: z.string().max(500).optional(),
});
export const retestBulkSchema = z.object({ entries: z.array(retestEntrySchema).max(1000) });

// ---------- Rèn luyện ----------
export const conductEntrySchema = z.object({
  studentId: z.number().int().positive(),
  semester: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  level: level4Schema.nullable(),
  comment: z.string().max(2000).optional(),
});
export const conductBulkSchema = z.object({ entries: z.array(conductEntrySchema).max(1000) });

// ---------- Vi phạm ----------
export const violationTypeInputSchema = z.object({
  classId: z.number().int().positive().nullable().default(null),
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(200),
  points: z.number().int().min(0).max(100).default(1),
  severity: severitySchema.default('nhe'),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().optional(),
});
export type ViolationTypeInput = z.infer<typeof violationTypeInputSchema>;

export const violationInputSchema = z.object({
  studentId: z.number().int().positive(),
  typeId: z.number().int().positive().nullable().default(null),
  date: dateStr,
  title: z.string().trim().max(200).default(''),
  description: z.string().max(2000).default(''),
  points: z.number().int().min(0).max(100).optional(),
  severity: severitySchema.optional(),
  measure: measureSchema.nullable().default(null),
  measureBy: z.string().trim().max(100).default(''),
  measureNote: z.string().max(2000).default(''),
  supportActivities: z.string().max(2000).default(''),
  reporter: z.string().trim().max(100).default(''),
  parentNotifiedAt: z.string().nullable().default(null),
  familyConfirmedAt: z.string().nullable().default(null),
  completedAt: z.string().nullable().default(null),
});
export type ViolationInput = z.infer<typeof violationInputSchema>;

/** Ghi nhiều vi phạm cùng lúc (nhiều học sinh cùng lỗi) */
export const violationBulkInputSchema = violationInputSchema.omit({ studentId: true }).extend({
  studentIds: z.array(z.number().int().positive()).min(1).max(100),
});

// ---------- Chuyên cần ----------
export const attendanceDaySchema = z.object({
  date: dateStr,
  entries: z
    .array(
      z.object({
        studentId: z.number().int().positive(),
        session: attendanceSessionSchema,
        /** null = có mặt (xoá bản ghi nghỉ) */
        kind: attendanceKindSchema.nullable(),
        reason: z.string().max(300).optional(),
      }),
    )
    .max(500),
});

// ---------- Khen thưởng ----------
export const commendationInputSchema = z.object({
  studentId: z.number().int().positive(),
  date: dateStr,
  kind: commendationKindSchema.default('tuyen_duong_lop'),
  title: z.string().trim().min(1).max(200),
  points: z.number().int().min(0).max(100).default(0),
  note: z.string().max(2000).default(''),
});
export type CommendationInput = z.infer<typeof commendationInputSchema>;

// ---------- Tin nhắn ----------
export const messageTemplateInputSchema = z.object({
  key: z.string().trim().min(1).max(50).regex(/^[a-z0-9_]+$/, 'Khoá chỉ gồm chữ thường, số, gạch dưới'),
  name: z.string().trim().min(1).max(100),
  body: z.string().min(1).max(4000),
  znsTemplateId: z.string().trim().max(50).default(''),
  znsParamMap: z.record(z.string(), z.string()).default({}),
});
export type MessageTemplateInput = z.infer<typeof messageTemplateInputSchema>;

export const messagePreviewSchema = z.object({
  studentId: z.number().int().positive(),
  templateKey: z.string().optional(),
  body: z.string().max(4000).optional(),
  params: z.record(z.string(), z.string()).default({}),
});

export const messageSendSchema = z.object({
  studentIds: z.array(z.number().int().positive()).min(1).max(200),
  templateKey: z.string().optional(),
  body: z.string().max(4000).optional(),
  params: z.record(z.string(), z.string()).default({}),
  channel: channelSchema.optional(),
  relatedType: z.string().max(50).optional(),
  relatedId: z.number().int().optional(),
  /** gửi cho mọi phụ huynh có notify=true (mặc định chỉ phụ huynh chính) */
  allGuardians: z.boolean().default(false),
});

// ---------- Cảnh báo ----------
export const alertDismissSchema = z.object({ key: z.string().min(1).max(200), note: z.string().max(500).optional() });

// ---------- Cài đặt ----------
export const alertThresholdsSchema = z.object({
  lowScore: z.number().min(0).max(10).default(5),
  dangerScore: z.number().min(0).max(10).default(3.5),
  absenceInfo: z.number().int().min(0).default(10),
  absenceWarning: z.number().int().min(0).default(20),
  absenceDanger: z.number().int().min(0).default(30),
  absenceLimit: z.number().int().min(0).default(45),
  unexcusedIn30Days: z.number().int().min(0).default(3),
  violationsIn30Days: z.number().int().min(0).default(3),
  sameViolationIn30Days: z.number().int().min(0).default(2),
  conductPointsDrop: z.number().int().min(0).default(30),
});
export const thiDuaConfigSchema = z.object({
  basePoints: z.number().int().min(0).max(1000).default(100),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]).default(1),
});

export const zaloConfigSchema = z.object({
  provider: channelSchema.optional(),
  oa: z
    .object({
      appId: z.string().trim().max(50).optional(),
      appSecret: z.string().trim().max(200).optional(),
      oaId: z.string().trim().max(50).optional(),
      accessToken: z.string().trim().max(4000).optional(),
      refreshToken: z.string().trim().max(4000).optional(),
      /** OA secret key – kiểm tra chữ ký webhook */
      oaSecretKey: z.string().trim().max(200).optional(),
    })
    .optional(),
  zns: z.object({ enabled: z.boolean().optional() }).optional(),
});

export const settingsUpdateSchema = z.object({
  alertThresholds: alertThresholdsSchema.partial().optional(),
  thiDua: thiDuaConfigSchema.partial().optional(),
  zalo: zaloConfigSchema.optional(),
});

export const passwordUpdateSchema = z.object({
  current: z.string().max(200).optional(),
  next: z.string().max(200), // rỗng = bỏ mật khẩu
});

export const loginSchema = z.object({ password: z.string().max(200) });
