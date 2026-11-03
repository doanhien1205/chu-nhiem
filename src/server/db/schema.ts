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
    /** Chức vụ trong lớp (lop_truong, lop_pho_hoc_tap, to_truong, ...) */
    role: text('role').notNull().default(''),
    /** Tổ (1..n) */
    groupNo: integer('group_no'),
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

// ====================== Mở rộng: sơ đồ lớp 3D, IoT, quỹ lớp, nhật ký số, cổng phụ huynh ======================

/** Sơ đồ chỗ ngồi (một lớp có thể có nhiều sơ đồ, một sơ đồ đang dùng) */
export const seatingLayouts = sqliteTable(
  'seating_layouts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    name: text('name').notNull().default('Sơ đồ lớp'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false),
    /** JSON SeatingRoom: rows, cols, deskType, aisles, teacherDesk, door, windowsSide, ... */
    room: text('room').notNull().default('{}'),
    /** JSON Seat[]: { id, row, col, side, studentId, locked } */
    seats: text('seats').notNull().default('[]'),
    note: text('note').notNull().default(''),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [index('seating_layouts_class_idx').on(t.classId)],
);

/** Thiết bị trong lớp: camera, cảm biến, đầu đọc thẻ... */
export const classDevices = sqliteTable(
  'class_devices',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['camera', 'sensor', 'rfid', 'other'] }).notNull().default('camera'),
    name: text('name').notNull(),
    streamUrl: text('stream_url').notNull().default(''),
    streamType: text('stream_type', { enum: ['hls', 'mjpeg', 'iframe', 'webrtc', 'rtsp', ''] }).notNull().default(''),
    /** Mã xác thực thiết bị gửi dữ liệu (header X-Device-Token) */
    token: text('token').notNull().default(''),
    /** JSON { x, y, z, ry } vị trí trong phòng 3D */
    position: text('position').notNull().default('{}'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    note: text('note').notNull().default(''),
    lastSeenAt: text('last_seen_at'),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [index('class_devices_class_idx').on(t.classId)],
);

/** Số liệu cảm biến gửi về */
export const deviceReadings = sqliteTable(
  'device_readings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    deviceId: integer('device_id')
      .notNull()
      .references(() => classDevices.id, { onDelete: 'cascade' }),
    at: text('at').notNull(),
    /** JSON { temperature, humidity, noise, co2, light, occupancy, ... } */
    metrics: text('metrics').notNull().default('{}'),
  },
  (t) => [index('device_readings_device_at_idx').on(t.deviceId, t.at)],
);

/** Điểm danh tự động (thẻ RFID/QR/nhận diện) */
export const checkins = sqliteTable(
  'checkins',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    at: text('at').notNull(),
    source: text('source', { enum: ['rfid', 'qr', 'face', 'manual', 'other'] }).notNull().default('manual'),
    deviceId: integer('device_id').references(() => classDevices.id, { onDelete: 'set null' }),
    note: text('note').notNull().default(''),
  },
  (t) => [index('checkins_class_at_idx').on(t.classId, t.at), index('checkins_student_idx').on(t.studentId)],
);

/** Khoản thu của lớp (quỹ lớp, bảo hiểm, đồng phục...) */
export const fundItems = sqliteTable(
  'fund_items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['quy_lop', 'bao_hiem', 'dong_phuc', 'hoc_pham', 'hoat_dong', 'khac'] }).notNull().default('quy_lop'),
    /** số tiền mỗi học sinh (VND) */
    amount: integer('amount').notNull().default(0),
    dueDate: text('due_date'),
    semester: integer('semester'),
    description: text('description').notNull().default(''),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [index('fund_items_class_idx').on(t.classId)],
);

/** Nộp tiền của từng học sinh cho một khoản thu (có thể nhiều lần) */
export const fundPayments = sqliteTable(
  'fund_payments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => fundItems.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    amount: integer('amount').notNull().default(0),
    paidAt: text('paid_at').notNull(),
    method: text('method', { enum: ['tien_mat', 'chuyen_khoan', 'khac'] }).notNull().default('tien_mat'),
    /** miễn/giảm (amount có thể 0) */
    exempt: integer('exempt', { mode: 'boolean' }).notNull().default(false),
    note: text('note').notNull().default(''),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [index('fund_payments_item_idx').on(t.itemId), index('fund_payments_student_idx').on(t.studentId)],
);

/** Sổ quỹ lớp: mọi khoản thu/chi */
export const fundTransactions = sqliteTable(
  'fund_transactions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    type: text('type', { enum: ['thu', 'chi'] }).notNull(),
    category: text('category').notNull().default('khac'),
    amount: integer('amount').notNull(),
    description: text('description').notNull().default(''),
    /** liên kết với lần nộp tiền (tự sinh) */
    paymentId: integer('payment_id').references(() => fundPayments.id, { onDelete: 'set null' }),
    studentId: integer('student_id').references(() => students.id, { onDelete: 'set null' }),
    receiptNote: text('receipt_note').notNull().default(''),
    createdBy: text('created_by').notNull().default(''),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [index('fund_transactions_class_date_idx').on(t.classId, t.date)],
);

/** Nhật ký hoạt động (dấu vết số của mọi thay đổi) */
export const activityLog = sqliteTable(
  'activity_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    at: text('at').notNull().default(now),
    actor: text('actor', { enum: ['gvcn', 'phu_huynh', 'thiet_bi', 'he_thong'] }).notNull().default('gvcn'),
    actorDetail: text('actor_detail').notNull().default(''),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: integer('entity_id'),
    classId: integer('class_id'),
    studentId: integer('student_id'),
    summary: text('summary').notNull().default(''),
    /** JSON chi tiết (method, path, thay đổi tóm tắt) */
    details: text('details').notNull().default('{}'),
  },
  (t) => [index('activity_log_at_idx').on(t.at), index('activity_log_student_idx').on(t.studentId), index('activity_log_class_idx').on(t.classId)],
);

/** Nhật ký liên lạc với phụ huynh (gọi điện, gặp, Zalo, họp...) */
export const contactLogs = sqliteTable(
  'contact_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    guardianId: integer('guardian_id').references(() => guardians.id, { onDelete: 'set null' }),
    date: text('date').notNull(),
    channel: text('channel', { enum: ['goi_dien', 'gap_truc_tiep', 'zalo', 'hop_phu_huynh', 'thu_giay', 'cong_phu_huynh', 'khac'] })
      .notNull()
      .default('goi_dien'),
    direction: text('direction', { enum: ['gvcn_den_ph', 'ph_den_gvcn'] }).notNull().default('gvcn_den_ph'),
    subject: text('subject').notNull().default(''),
    content: text('content').notNull().default(''),
    outcome: text('outcome').notNull().default(''),
    followUpDate: text('follow_up_date'),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [index('contact_logs_student_date_idx').on(t.studentId, t.date)],
);

/** Sổ chủ nhiệm điện tử: nhật ký tuần, sinh hoạt lớp, họp phụ huynh, sự kiện, ghi chú */
export const journalEntries = sqliteTable(
  'journal_entries',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['tuan', 'sinh_hoat_lop', 'hop_phu_huynh', 'su_kien', 'ghi_chu'] }).notNull().default('tuan'),
    date: text('date').notNull(),
    /** thứ Hai đầu tuần (kind = tuan) */
    weekStart: text('week_start'),
    title: text('title').notNull().default(''),
    content: text('content').notNull().default(''),
    /** kế hoạch tuần tới / kết luận */
    planNext: text('plan_next').notNull().default(''),
    /** JSON: tên người dự / studentIds */
    attendees: text('attendees').notNull().default('[]'),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [index('journal_entries_class_date_idx').on(t.classId, t.date)],
);

/** Thông báo của lớp (hiển thị ở cổng phụ huynh, có thể gửi Zalo) */
export const announcements = sqliteTable(
  'announcements',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
    audience: text('audience', { enum: ['phu_huynh', 'hoc_sinh', 'tat_ca'] }).notNull().default('tat_ca'),
    publishAt: text('publish_at').notNull().default(now),
    expiresAt: text('expires_at'),
    sentCount: integer('sent_count').notNull().default(0),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [index('announcements_class_idx').on(t.classId)],
);

/** Đơn xin phép nghỉ học (phụ huynh gửi qua cổng hoặc GVCN ghi nhận) */
export const leaveRequests = sqliteTable(
  'leave_requests',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    guardianId: integer('guardian_id').references(() => guardians.id, { onDelete: 'set null' }),
    fromDate: text('from_date').notNull(),
    toDate: text('to_date').notNull(),
    sessions: text('sessions', { enum: ['sang', 'chieu', 'ca_ngay'] }).notNull().default('ca_ngay'),
    reason: text('reason').notNull().default(''),
    status: text('status', { enum: ['cho_duyet', 'da_duyet', 'tu_choi'] }).notNull().default('cho_duyet'),
    source: text('source', { enum: ['portal', 'gvcn'] }).notNull().default('gvcn'),
    teacherNote: text('teacher_note').notNull().default(''),
    decidedAt: text('decided_at'),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [index('leave_requests_student_idx').on(t.studentId), index('leave_requests_status_idx').on(t.status)],
);

/** Sổ đầu bài điện tử: từng tiết học */
export const lessonLogs = sqliteTable(
  'lesson_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    classId: integer('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    period: integer('period').notNull(),
    subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
    subjectName: text('subject_name').notNull().default(''),
    teacherName: text('teacher_name').notNull().default(''),
    content: text('content').notNull().default(''),
    rating: text('rating', { enum: ['tot', 'kha', 'trung_binh', 'yeu'] }),
    /** JSON number[] học sinh vắng */
    absentStudentIds: text('absent_student_ids').notNull().default('[]'),
    note: text('note').notNull().default(''),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [uniqueIndex('lesson_logs_uq').on(t.classId, t.date, t.period), index('lesson_logs_date_idx').on(t.date)],
);
