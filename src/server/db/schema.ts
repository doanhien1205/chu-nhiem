import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(), // JSON
  updatedAt: text('updated_at').notNull().default(now),
});

export const classes = sqliteTable('classes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  grade: integer('grade').notNull(),
  schoolYear: text('school_year').notNull(),
  schoolName: text('school_name').notNull().default(''),
  teacherName: text('teacher_name').notNull().default(''),
  teacherPhone: text('teacher_phone').notNull().default(''),
  hk1Start: text('hk1_start').notNull(),
  hk1End: text('hk1_end').notNull(),
  hk2Start: text('hk2_start').notNull(),
  hk2End: text('hk2_end').notNull(),
  isCurrent: integer('is_current', { mode: 'boolean' }).notNull().default(false),
  note: text('note').notNull().default(''),
  createdAt: text('created_at').notNull().default(now),
  updatedAt: text('updated_at').notNull().default(now),
});

export const students = sqliteTable(
  'students',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    code: text('code').notNull().default(''),
    fullName: text('full_name').notNull(),
    dob: text('dob'),
    gender: text('gender', { enum: ['nam', 'nu', 'khac'] }).notNull().default('nam'),
    ethnicity: text('ethnicity').notNull().default(''),
    address: text('address').notNull().default(''),
    status: text('status', { enum: ['active', 'transferred_out', 'dropped'] }).notNull().default('active'),
    joinedAt: text('joined_at'),
    leftAt: text('left_at'),
    exemptSubjectCodes: text('exempt_subject_codes').notNull().default('[]'), // JSON string[]
    note: text('note').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [index('students_class_idx').on(t.classId)],
);

export const guardians = sqliteTable(
  'guardians',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    relation: text('relation', { enum: ['bo', 'me', 'ong', 'ba', 'nguoi_giam_ho', 'khac'] }).notNull().default('me'),
    phone: text('phone').notNull().default(''),
    zaloPhone: text('zalo_phone').notNull().default(''),
    zaloUserId: text('zalo_user_id'),
    isPrimary: integer('is_primary', { mode: 'boolean' }).notNull().default(false),
    notify: integer('notify', { mode: 'boolean' }).notNull().default(true),
    note: text('note').notNull().default(''),
  },
  (t) => [index('guardians_student_idx').on(t.studentId)],
);

export const subjects = sqliteTable(
  'subjects',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    shortName: text('short_name').notNull().default(''),
    kind: text('kind', { enum: ['score', 'comment'] }).notNull(),
    periodsPerYear: integer('periods_per_year').notNull().default(35),
    txCount: integer('tx_count').notNull().default(2),
    groupCode: text('group_code'),
    teacherName: text('teacher_name').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  },
  (t) => [uniqueIndex('subjects_class_code_uq').on(t.classId, t.code)],
);

export const scoreRecords = sqliteTable(
  'score_records',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    subjectId: integer('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    semester: integer('semester').notNull(),
    kind: text('kind', { enum: ['tx', 'gk', 'ck'] }).notNull(),
    seq: integer('seq').notNull().default(1),
    value: real('value'),
    level: text('level', { enum: ['D', 'CD'] }),
    note: text('note').notNull().default(''),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [
    uniqueIndex('score_records_uq').on(t.studentId, t.subjectId, t.semester, t.kind, t.seq),
    index('score_records_subject_sem_idx').on(t.subjectId, t.semester),
  ],
);

export const retests = sqliteTable(
  'retests',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    subjectId: integer('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    value: real('value'),
    level: text('level', { enum: ['D', 'CD'] }),
    date: text('date'),
    note: text('note').notNull().default(''),
  },
  (t) => [uniqueIndex('retests_uq').on(t.studentId, t.subjectId)],
);

export const conductAssessments = sqliteTable(
  'conduct_assessments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    semester: integer('semester').notNull(), // 0 = rèn luyện lại trong hè, 1, 2
    level: text('level', { enum: ['T', 'K', 'D', 'CD'] }).notNull(),
    comment: text('comment').notNull().default(''),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [uniqueIndex('conduct_uq').on(t.studentId, t.semester)],
);

export const violationTypes = sqliteTable('violation_types', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  classId: integer('class_id').references(() => classes.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  points: integer('points').notNull().default(1),
  severity: text('severity', { enum: ['nhe', 'vua', 'nang'] }).notNull().default('nhe'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const violations = sqliteTable(
  'violations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    typeId: integer('type_id').references(() => violationTypes.id, { onDelete: 'set null' }),
    date: text('date').notNull(),
    title: text('title').notNull().default(''),
    description: text('description').notNull().default(''),
    points: integer('points').notNull().default(0),
    severity: text('severity', { enum: ['nhe', 'vua', 'nang'] }).notNull().default('nhe'),
    measure: text('measure', { enum: ['nhac_nho', 'phe_binh', 'tu_kiem_diem', 'khac'] }),
    measureBy: text('measure_by').notNull().default(''),
    measureNote: text('measure_note').notNull().default(''),
    /** Hoạt động hỗ trợ khắc phục (TT19/2025 Điều 16) */
    supportActivities: text('support_activities').notNull().default(''),
    /** Người ghi nhận vi phạm (GV bộ môn, sao đỏ, ...) */
    reporter: text('reporter').notNull().default(''),
    parentNotifiedAt: text('parent_notified_at'),
    /** Gia đình đã xác nhận bản tự kiểm điểm (TT19 Điều 15 khoản 3) */
    familyConfirmedAt: text('family_confirmed_at'),
    /** Hoàn thành chấp hành biện pháp kỷ luật (để GVCN đánh giá lại rèn luyện – TT22 Điều 8 khoản 3 mới) */
    completedAt: text('completed_at'),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [index('violations_student_date_idx').on(t.studentId, t.date), index('violations_date_idx').on(t.date)],
);

export const attendance = sqliteTable(
  'attendance',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    session: text('session', { enum: ['sang', 'chieu'] }).notNull().default('sang'),
    kind: text('kind', { enum: ['co_phep', 'khong_phep'] }).notNull(),
    reason: text('reason').notNull().default(''),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [uniqueIndex('attendance_uq').on(t.studentId, t.date, t.session), index('attendance_date_idx').on(t.date)],
);

export const commendations = sqliteTable(
  'commendations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    kind: text('kind', { enum: ['tuyen_duong_lop', 'tuyen_duong_truong', 'giay_khen', 'thu_khen', 'khac'] })
      .notNull()
      .default('tuyen_duong_lop'),
    title: text('title').notNull(),
    points: integer('points').notNull().default(0),
    note: text('note').notNull().default(''),
  },
  (t) => [index('commendations_student_idx').on(t.studentId)],
);

export const messageTemplates = sqliteTable('message_templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  body: text('body').notNull(),
  znsTemplateId: text('zns_template_id').notNull().default(''),
  znsParamMap: text('zns_param_map').notNull().default('{}'), // JSON
  isSystem: integer('is_system', { mode: 'boolean' }).notNull().default(false),
});

export const messages = sqliteTable(
  'messages',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id').references(() => students.id, { onDelete: 'set null' }),
    guardianId: integer('guardian_id').references(() => guardians.id, { onDelete: 'set null' }),
    recipientName: text('recipient_name').notNull().default(''),
    recipientPhone: text('recipient_phone').notNull().default(''),
    recipientZaloUserId: text('recipient_zalo_user_id'),
    channel: text('channel', { enum: ['mock', 'manual', 'oa', 'zns'] }).notNull(),
    templateKey: text('template_key'),
    body: text('body').notNull(),
    status: text('status', { enum: ['pending', 'sent', 'failed', 'manual_pending'] }).notNull().default('pending'),
    providerMessageId: text('provider_message_id'),
    error: text('error'),
    deepLink: text('deep_link'),
    relatedType: text('related_type'),
    relatedId: integer('related_id'),
    createdAt: text('created_at').notNull().default(now),
    sentAt: text('sent_at'),
  },
  (t) => [index('messages_student_idx').on(t.studentId), index('messages_status_idx').on(t.status)],
);

export const alertDismissals = sqliteTable('alert_dismissals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  alertKey: text('alert_key').notNull().unique(),
  note: text('note').notNull().default(''),
  dismissedAt: text('dismissed_at').notNull().default(now),
});

export const zaloFollowers = sqliteTable('zalo_followers', {
  userId: text('user_id').primaryKey(),
  displayName: text('display_name').notNull().default(''),
  avatar: text('avatar').notNull().default(''),
  phone: text('phone').notNull().default(''),
  guardianId: integer('guardian_id').references(() => guardians.id, { onDelete: 'set null' }),
  syncedAt: text('synced_at').notNull().default(now),
});
