/**
 * Dữ liệu mẫu cho ứng dụng Sổ chủ nhiệm.
 *
 * - `buildSeedData(seed, overrides)`: hàm THUẦN, dùng PRNG có hạt (mulberry32) → cùng hạt cho cùng dữ liệu.
 * - `seedDatabase(db, opts)`: chèn toàn bộ dữ liệu trong một transaction, theo lô; idempotent theo (tên lớp, năm học).
 * - `removeClassData(db, className, schoolYear)`: xoá lớp (và tin nhắn liên quan) để seed lại với `--force`.
 */
import { and, eq, inArray } from 'drizzle-orm';
import { runSeedExtensions } from './seed-ext';
import type { Db } from './client';
import {
  attendance,
  classes,
  commendations,
  conductAssessments,
  guardians,
  messageTemplates,
  messages,
  scoreRecords,
  settings,
  students,
  subjects,
  violationTypes,
  violations,
} from './schema';
import {
  DEFAULT_COMMENDATION_POINTS,
  DEFAULT_MESSAGE_TEMPLATES,
  DEFAULT_VIOLATION_TYPES,
  TX_COUNT_COMMENT_SUBJECT,
  defaultSubjectsForGrade,
  txCountForScoreSubject,
} from '../../shared/constants';
import { addDays, defaultSemesterDates, formatDateVN } from '../../shared/dates';
import type {
  AttendanceKind,
  AttendanceSession,
  Channel,
  CommendationKind,
  CommentLevel,
  Gender,
  GuardianRelation,
  Level4,
  Measure,
  MessageStatus,
  ScoreKind,
  Semester,
  Severity,
  StudentStatus,
  SubjectKind,
} from '../../shared/types';

// ====================================================================================
// Tuỳ chọn
// ====================================================================================

export interface SeedOptions {
  schoolYear?: string;
  className?: string;
  grade?: number;
  studentCount?: number;
  /** Hạt PRNG – cùng hạt cho cùng dữ liệu */
  seed?: number;
  /** Ngày "hôm nay" của bộ dữ liệu (YYYY-MM-DD) – vi phạm/chuyên cần chỉ sinh đến ngày này */
  today?: string;
  /** Điền luôn điểm HK2 + xếp loại rèn luyện HK1/HK2 (demo tổng kết năm) */
  fillSemester2?: boolean;
  schoolName?: string;
  teacherName?: string;
  teacherPhone?: string;
  /** Số vi phạm / số buổi nghỉ mục tiêu (xấp xỉ) */
  violationTarget?: number;
  absenceTarget?: number;
}

export type ResolvedSeedOptions = Required<SeedOptions>;

export const DEFAULT_SEED_OPTIONS: ResolvedSeedOptions = {
  schoolYear: '2026-2027',
  className: '7A',
  grade: 7,
  studentCount: 36,
  seed: 20262027,
  today: '2026-10-24',
  fillSemester2: false,
  schoolName: 'THCS Nguyễn Du',
  teacherName: 'Nguyễn Thị Hương',
  teacherPhone: '0912345678',
  violationTarget: 45,
  absenceTarget: 60,
};

export function resolveSeedOptions(opts: SeedOptions = {}): ResolvedSeedOptions {
  const merged: ResolvedSeedOptions = { ...DEFAULT_SEED_OPTIONS };
  for (const [k, v] of Object.entries(opts)) {
    if (v !== undefined) (merged as unknown as Record<string, unknown>)[k] = v;
  }
  return merged;
}

// ====================================================================================
// PRNG có hạt
// ====================================================================================

/** mulberry32 – PRNG 32-bit nhỏ gọn, đủ tốt cho dữ liệu mẫu */
export function mulberry32(seed: number): () => number {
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
  private readonly nextFloat: () => number;
  constructor(seed: number) {
    this.nextFloat = mulberry32(seed);
  }
  float(): number {
    return this.nextFloat();
  }
  /** Số nguyên trong [min, max] */
  int(min: number, max: number): number {
    return min + Math.floor(this.nextFloat() * (max - min + 1));
  }
  chance(p: number): boolean {
    return this.nextFloat() < p;
  }
  pick<T>(arr: readonly T[]): T {
    if (arr.length === 0) throw new Error('Rng.pick: mảng rỗng');
    return arr[Math.floor(this.nextFloat() * arr.length)] as T;
  }
  weighted<T>(items: ReadonlyArray<readonly [T, number]>): T {
    const total = items.reduce((s, [, w]) => s + w, 0);
    let r = this.nextFloat() * total;
    for (const [item, w] of items) {
      r -= w;
      if (r < 0) return item;
    }
    return (items[items.length - 1] as readonly [T, number])[0];
  }
  /** Phân phối chuẩn (Box–Muller) */
  gauss(mean = 0, sd = 1): number {
    let u = 0;
    while (u === 0) u = this.nextFloat();
    const v = this.nextFloat();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  shuffle<T>(arr: readonly T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.nextFloat() * (i + 1));
      const tmp = a[i] as T;
      a[i] = a[j] as T;
      a[j] = tmp;
    }
    return a;
  }
  digits(n: number): string {
    let s = '';
    for (let i = 0; i < n; i++) s += this.int(0, 9);
    return s;
  }
}

// ====================================================================================
// Kiểu dữ liệu sinh ra (tham chiếu bằng CHỈ SỐ, chưa có id DB)
// ====================================================================================

export type Tier = 'gioi' | 'kha' | 'tb' | 'yeu';

export interface SeedClass {
  name: string;
  grade: number;
  schoolYear: string;
  schoolName: string;
  teacherName: string;
  teacherPhone: string;
  hk1Start: string;
  hk1End: string;
  hk2Start: string;
  hk2End: string;
  isCurrent: boolean;
  note: string;
}

export interface SeedStudent {
  code: string;
  fullName: string;
  dob: string;
  gender: Gender;
  ethnicity: string;
  address: string;
  status: StudentStatus;
  joinedAt: string;
  leftAt: string | null;
  exemptSubjectCodes: string[];
  note: string;
  sortOrder: number;
  /** nhóm năng lực (nội bộ, không lưu DB) */
  tier: Tier;
}

export interface SeedGuardian {
  studentIndex: number;
  name: string;
  relation: GuardianRelation;
  phone: string;
  zaloPhone: string;
  zaloUserId: string | null;
  isPrimary: boolean;
  notify: boolean;
  note: string;
}

export interface SeedSubject {
  code: string;
  name: string;
  shortName: string;
  kind: SubjectKind;
  periodsPerYear: number;
  txCount: number;
  groupCode: string | null;
  teacherName: string;
  sortOrder: number;
}

export interface SeedScore {
  studentIndex: number;
  subjectIndex: number;
  semester: Semester;
  kind: ScoreKind;
  seq: number;
  value: number | null;
  level: CommentLevel | null;
}

export interface SeedConduct {
  studentIndex: number;
  semester: 1 | 2;
  level: Level4;
  comment: string;
}

export interface SeedViolationType {
  code: string;
  name: string;
  points: number;
  severity: Severity;
  sortOrder: number;
}

export interface SeedViolation {
  studentIndex: number;
  typeCode: string;
  date: string;
  title: string;
  description: string;
  points: number;
  severity: Severity;
  measure: Measure | null;
  measureBy: string;
  measureNote: string;
  supportActivities: string;
  reporter: string;
  parentNotifiedAt: string | null;
  familyConfirmedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface SeedAttendance {
  studentIndex: number;
  date: string;
  session: AttendanceSession;
  kind: AttendanceKind;
  reason: string;
  createdAt: string;
}

export interface SeedCommendation {
  studentIndex: number;
  date: string;
  kind: CommendationKind;
  title: string;
  points: number;
  note: string;
}

export interface SeedTemplate {
  key: string;
  name: string;
  body: string;
  isSystem: boolean;
}

export interface SeedMessage {
  studentIndex: number;
  /** chỉ số trong mảng guardians */
  guardianIndex: number;
  /** chỉ số trong mảng violations */
  violationIndex: number;
  channel: Channel;
  templateKey: string;
  body: string;
  status: MessageStatus;
  deepLink: string | null;
  createdAt: string;
  sentAt: string | null;
}

export interface SeedData {
  options: ResolvedSeedOptions;
  classInfo: SeedClass;
  students: SeedStudent[];
  guardians: SeedGuardian[];
  subjects: SeedSubject[];
  scores: SeedScore[];
  conducts: SeedConduct[];
  violationTypes: SeedViolationType[];
  violations: SeedViolation[];
  attendance: SeedAttendance[];
  commendations: SeedCommendation[];
  templates: SeedTemplate[];
  messages: SeedMessage[];
  settings: Array<{ key: string; value: string }>;
}

// ====================================================================================
// Danh mục tên / địa chỉ
// ====================================================================================

const SURNAME_WEIGHTS: ReadonlyArray<readonly [string, number]> = [
  ['Nguyễn', 30],
  ['Trần', 12],
  ['Lê', 10],
  ['Phạm', 7],
  ['Hoàng', 5],
  ['Vũ', 4],
  ['Đặng', 4],
  ['Bùi', 3],
  ['Đỗ', 3],
  ['Hồ', 3],
  ['Ngô', 3],
  ['Dương', 3],
  ['Phan', 3],
  ['Đinh', 2],
  ['Lý', 2],
  ['Trương', 2],
  ['Võ', 2],
  ['Mai', 1],
  ['Tạ', 1],
  ['Cao', 1],
  ['Lưu', 1],
  ['Đoàn', 1],
  ['Lương', 1],
];

const FEMALE_MIDDLE = ['Thị', 'Ngọc', 'Thu', 'Phương', 'Minh', 'Khánh', 'Bảo', 'Gia', 'Thùy', 'Hà', 'Thanh', 'Mai', 'Kim', 'Diệu', 'Quỳnh', 'Hoàng', 'Thị Thu', 'Thị Ngọc'];
const FEMALE_GIVEN = [
  'An', 'Anh', 'Châu', 'Chi', 'Dương', 'Giang', 'Hân', 'Hà', 'Hiền', 'Hương', 'Huyền', 'Lam', 'Linh', 'Ly', 'Mai', 'My',
  'Ngân', 'Ngọc', 'Nhi', 'Như', 'Phương', 'Quỳnh', 'Thảo', 'Thư', 'Trang', 'Trâm', 'Trúc', 'Uyên', 'Vân', 'Vy', 'Yến',
  'Khuê', 'Nguyên', 'Diệp', 'Tâm', 'Oanh',
];
const MALE_MIDDLE = ['Văn', 'Đức', 'Minh', 'Quang', 'Hữu', 'Gia', 'Bảo', 'Anh', 'Hoàng', 'Tuấn', 'Thanh', 'Duy', 'Nhật', 'Xuân', 'Công', 'Trọng', 'Tiến', 'Thành'];
const MALE_GIVEN = [
  'An', 'Bách', 'Bảo', 'Bình', 'Cường', 'Dũng', 'Duy', 'Đạt', 'Đức', 'Hải', 'Hiếu', 'Hoàng', 'Huy', 'Hùng', 'Khang',
  'Khánh', 'Khoa', 'Kiên', 'Lâm', 'Long', 'Minh', 'Nam', 'Nghĩa', 'Phong', 'Phúc', 'Quân', 'Quang', 'Sơn', 'Thắng',
  'Thành', 'Thịnh', 'Toàn', 'Trung', 'Tuấn', 'Tùng', 'Việt', 'Vinh', 'Kiệt', 'Nhân', 'Lộc',
];

const MOTHER_MIDDLE = ['Thị', 'Thị', 'Thị', 'Thu', 'Ngọc', 'Thanh', 'Kim', 'Hồng', 'Bích', 'Thị Thu', 'Thị Kim'];
const MOTHER_GIVEN = [
  'Lan', 'Hương', 'Hoa', 'Hạnh', 'Hằng', 'Thủy', 'Thu', 'Nga', 'Nhung', 'Phượng', 'Thảo', 'Loan', 'Hiền', 'Huệ', 'Mai',
  'Yến', 'Dung', 'Vân', 'Oanh', 'Hà', 'Liên', 'Tuyết', 'Xuân', 'Hồng', 'Thúy', 'Giang', 'Trang', 'Hoà', 'Tâm', 'Lý',
];
const FATHER_MIDDLE = ['Văn', 'Văn', 'Đức', 'Minh', 'Quang', 'Hữu', 'Xuân', 'Công', 'Đình', 'Ngọc', 'Thanh', 'Mạnh', 'Tiến', 'Trung'];
const FATHER_GIVEN = [
  'Hùng', 'Dũng', 'Tuấn', 'Thắng', 'Sơn', 'Hải', 'Quang', 'Cường', 'Thành', 'Hoàng', 'Nam', 'Long', 'Bình', 'Hiếu',
  'Trung', 'Kiên', 'Toàn', 'Vinh', 'Phong', 'Đức', 'Hưng', 'Tùng', 'Minh', 'Thanh', 'Tiến', 'Lâm', 'Hà', 'Khánh', 'Tâm', 'Hòa',
];

const STREETS = ['Trần Phú', 'Lê Lợi', 'Nguyễn Trãi', 'Quang Trung', 'Hai Bà Trưng', 'Lý Thường Kiệt', 'Phan Đình Phùng', 'Hùng Vương', 'Nguyễn Du', 'Lê Hồng Phong'];
const WARDS = ['phường Tân Bình', 'phường Hoà Hiếu', 'phường Quang Tiến', 'phường Long Sơn', 'phường Nghi Thu', 'phường Bắc Sơn'];
const VILLAGES: ReadonlyArray<readonly [string, string]> = [
  ['Đông', 'Tân Lập'],
  ['Thượng', 'Nghĩa Hoà'],
  ['Trung', 'Đồng Tiến'],
  ['Hạ', 'Quỳnh Lâm'],
  ['Phú Thọ', 'Tân Thành'],
  ['Bình Minh', 'Hưng Long'],
];

const PHONE_PREFIXES = ['090', '091', '093', '094', '096', '097', '098', '032', '033', '034', '035', '036', '037', '038', '039', '070', '076', '077', '078', '079'];

const SUBJECT_TEACHERS: Record<string, string> = {
  VAN: 'Nguyễn Thị Hương',
  TOAN: 'Lê Văn Minh',
  ANH: 'Phạm Thị Lan Anh',
  GDCD: 'Trần Thị Thu Hà',
  LSDL: 'Hoàng Thị Mai',
  KHTN: 'Vũ Đức Thắng',
  CN: 'Đỗ Thị Thanh',
  TIN: 'Bùi Quang Huy',
  GDTC: 'Ngô Văn Sơn',
  NT: 'Dương Thị Hồng Nhung',
  HDTN: 'Nguyễn Thị Hương',
  GDDP: 'Hoàng Thị Mai',
  NN2: 'Phan Thị Bích Ngọc',
  TDT: 'Lý Văn Thành',
};

/** Loại lỗi phổ biến + trọng số xuất hiện */
const COMMON_VIOLATION_WEIGHTS: ReadonlyArray<readonly [string, number]> = [
  ['DI_MUON', 10],
  ['KHONG_BAI_TAP', 14],
  ['KHONG_HOC_BAI', 10],
  ['THIEU_SACH_VO', 8],
  ['DONG_PHUC', 7],
  ['MAT_TRAT_TU', 14],
  ['TRUC_NHAT', 6],
  ['AN_QUA', 4],
  ['KHAN_QUANG', 6],
  ['DIEN_THOAI', 3],
  ['NOI_TUC', 3],
  ['GIAO_THONG', 2],
];
/** Lỗi "đặc trưng" của các em tái phạm nhiều lần */
const SIGNATURE_VIOLATIONS = ['KHONG_BAI_TAP', 'MAT_TRAT_TU', 'DI_MUON'];

const VIOLATION_DESCRIPTIONS: Record<string, string[]> = {
  DI_MUON: ['Vào lớp muộn 10 phút sau giờ truy bài', 'Đến trường lúc 7h20, muộn 15 phút', 'Muộn tiết 1 do ngủ quên'],
  KHONG_BAI_TAP: ['Không làm bài tập về nhà môn Toán', 'Không làm bài tập môn Tiếng Anh', 'Thiếu bài tập môn KHTN', 'Không soạn bài môn Ngữ văn'],
  KHONG_HOC_BAI: ['Kiểm tra miệng môn Lịch sử và Địa lí không thuộc bài', 'Không học bài cũ môn KHTN', 'Không thuộc từ vựng Tiếng Anh'],
  THIEU_SACH_VO: ['Quên vở bài tập Toán', 'Không mang sách giáo khoa Ngữ văn', 'Quên compa, thước kẻ giờ Toán'],
  DONG_PHUC: ['Không mặc áo đồng phục thứ Hai', 'Đi dép lê đến trường', 'Mặc sai trang phục thể dục'],
  MAT_TRAT_TU: ['Nói chuyện riêng trong giờ Tiếng Anh', 'Đùa nghịch trong giờ KHTN', 'Làm việc riêng trong giờ Ngữ văn', 'Gây ồn trong giờ truy bài'],
  TRUC_NHAT: ['Không trực nhật theo phân công của tổ', 'Bỏ trực nhật buổi sáng', 'Tổ trực nhật không hoàn thành, lớp còn rác'],
  AN_QUA: ['Ăn quà vặt để rác trong ngăn bàn', 'Ăn kẹo trong giờ học'],
  KHAN_QUANG: ['Không đeo khăn quàng đỏ', 'Quên thẻ học sinh'],
  DIEN_THOAI: ['Dùng điện thoại chơi game trong giờ Tin học', 'Nhắn tin trong giờ Ngữ văn'],
  NOI_TUC: ['Nói tục với bạn trong giờ ra chơi', 'Chửi bậy khi chơi bóng dưới sân trường'],
  GIAO_THONG: ['Đi xe đạp điện không đội mũ bảo hiểm', 'Đi xe dàn hàng ba trên đường đến trường'],
  BO_TIET: ['Bỏ tiết 4 môn GDTC ra ngoài trường'],
  VO_LE: ['Cãi lại giáo viên bộ môn khi bị nhắc nhở'],
  GIAN_LAN: ['Sử dụng tài liệu trong bài kiểm tra giữa kì I môn Toán', 'Chép bài bạn trong giờ kiểm tra 15 phút môn KHTN'],
  DANH_NHAU: ['Xô xát với bạn lớp 7B tại sân trường giờ ra chơi', 'Đánh nhau với bạn cùng lớp sau giờ tan học'],
  THUOC_LA: ['Hút thuốc lá điện tử trong nhà vệ sinh'],
  PHA_HOAI: ['Vẽ bậy lên bàn học', 'Làm vỡ kính cửa sổ lớp'],
  KHAC: ['Vi phạm khác'],
};

const REPORTER_BY_TYPE: Record<string, ReadonlyArray<readonly [string, number]>> = {
  DI_MUON: [['Sao đỏ', 8], ['GVCN', 2]],
  DONG_PHUC: [['Sao đỏ', 8], ['GVCN', 2]],
  KHAN_QUANG: [['Sao đỏ', 9], ['Lớp trưởng', 1]],
  TRUC_NHAT: [['Sao đỏ', 5], ['Lớp trưởng', 4], ['GVCN', 1]],
  AN_QUA: [['Sao đỏ', 5], ['GV bộ môn', 3], ['Lớp trưởng', 2]],
  GIAO_THONG: [['Đội cờ đỏ cổng trường', 6], ['Bảo vệ', 4]],
};
const DEFAULT_REPORTERS: ReadonlyArray<readonly [string, number]> = [['GV bộ môn', 7], ['GVCN', 2], ['Lớp trưởng', 1]];

const MEASURE_LABELS: Record<Measure, string> = {
  nhac_nho: 'Nhắc nhở',
  phe_binh: 'Phê bình',
  tu_kiem_diem: 'Yêu cầu viết bản tự kiểm điểm',
  khac: 'Biện pháp khác',
};

const EXCUSED_REASONS: ReadonlyArray<readonly [string, number]> = [
  ['Ốm', 8],
  ['Việc gia đình', 4],
  ['Đi khám bệnh', 3],
  ['Sốt', 2],
  ['Đau bụng', 1],
  ['Về quê có việc', 1],
];

const CONDUCT_COMMENTS: Record<Level4, string[]> = {
  T: [
    'Ngoan, lễ phép, tích cực tham gia các hoạt động của lớp.',
    'Chăm chỉ, có ý thức kỷ luật tốt, hoà đồng với bạn bè.',
    'Gương mẫu, có tinh thần giúp đỡ bạn trong học tập.',
  ],
  K: [
    'Ngoan, có ý thức học tập; đôi lúc còn nói chuyện riêng trong giờ.',
    'Thực hiện tương đối tốt nội quy, cần chủ động hơn trong học tập.',
  ],
  D: [
    'Còn vi phạm nội quy nhiều lần, cần cố gắng rèn luyện ý thức kỷ luật.',
    'Thường xuyên không làm bài tập về nhà, cần sự quan tâm sát sao của gia đình.',
  ],
  CD: ['Vi phạm nội quy nghiêm trọng, chưa có chuyển biến sau khi được nhắc nhở; cần rèn luyện thêm.'],
};

interface CommendationSpec {
  kind: CommendationKind;
  title: string;
  note: string;
  /** chọn học sinh từ nhóm nào */
  tiers: Tier[];
  /** true → ưu tiên một em hay vi phạm (cho câu chuyện "tiến bộ") */
  troublemaker?: boolean;
}
const COMMENDATION_SPECS: CommendationSpec[] = [
  { kind: 'tuyen_duong_lop', title: 'Tuyên dương tích cực phát biểu xây dựng bài', note: 'Giờ sinh hoạt lớp', tiers: ['gioi', 'kha'] },
  { kind: 'tuyen_duong_lop', title: 'Tuyên dương đạt nhiều điểm tốt trong tuần', note: '', tiers: ['gioi'] },
  { kind: 'tuyen_duong_lop', title: 'Tuyên dương giúp đỡ bạn học yếu tiến bộ', note: 'Kèm bạn cùng bàn môn Toán', tiers: ['gioi', 'kha'] },
  { kind: 'tuyen_duong_lop', title: 'Tuyên dương tổ trưởng hoàn thành tốt nhiệm vụ', note: '', tiers: ['kha', 'tb'] },
  { kind: 'giay_khen', title: 'Giấy khen giải Nhì cuộc thi vẽ tranh "An toàn giao thông" cấp trường', note: 'Hiệu trưởng kí ngày trao', tiers: ['kha', 'tb'] },
  { kind: 'giay_khen', title: 'Giấy khen giải Ba Olympic Tiếng Anh cấp trường', note: '', tiers: ['gioi'] },
  { kind: 'thu_khen', title: 'Thư khen nhặt được của rơi trả lại người đánh mất', note: 'Nhặt được ví tại sân trường, nộp văn phòng', tiers: ['tb', 'yeu'], troublemaker: true },
  { kind: 'thu_khen', title: 'Thư khen tích cực tham gia ủng hộ đồng bào vùng lũ', note: '', tiers: ['kha', 'tb'] },
];

// ====================================================================================
// Tiện ích
// ====================================================================================

const collator = new Intl.Collator('vi');

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}
function clamp(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}
function givenNameOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1] ?? fullName;
}
function surnameOf(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}
function pad2(n: number): string {
  return String(n).padStart(2, '0');
}
/** ISO tại một giờ UTC trong ngày (giờ Việt Nam = UTC + 7) */
function atTime(date: string, hourUtc: number, minute: number): string {
  return `${date}T${pad2(hourUtc)}:${pad2(minute)}:00.000Z`;
}
/** Thứ trong tuần (0 = CN) của ngày YYYY-MM-DD */
function dayOfWeek(date: string): number {
  return new Date(date + 'T00:00:00Z').getUTCDay();
}
/** Danh sách ngày học (thứ Hai → thứ Bảy) trong [from, to] */
function schoolDays(from: string, to: string): string[] {
  const out: string[] = [];
  if (from > to) return out;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const dow = dayOfWeek(d);
    if (dow >= 1 && dow <= 6) out.push(d);
  }
  return out;
}
function minDate(a: string, b: string): string {
  return a < b ? a : b;
}
/** ĐTBmhk = (Σtx + 2·gk + 3·ck) / (n + 5), làm tròn 1 chữ số (half-up) */
export function averageHk(tx: number[], gk: number, ck: number): number {
  const total = tx.reduce((s, v) => s + v, 0) + 2 * gk + 3 * ck;
  const avg = total / (tx.length + 5);
  return Math.round(avg * 10 + 1e-9) / 10;
}
/** Thay {{key}} trong mẫu tin nhắn */
export function renderTemplate(body: string, params: Record<string, string>): string {
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key: string) => params[key] ?? '');
}
function chunks<T>(arr: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

// ====================================================================================
// Sinh dữ liệu
// ====================================================================================

interface Roles {
  transferred: number | null;
  exempt: number | null;
  /** 2 em có ĐTBmhk một môn < 3,5 */
  danger: number[];
  /** 2–3 em có 1 lần CĐ ở môn nhận xét */
  cd: number[];
  troublemakers: number[];
  /** tái phạm nhiều lần cùng lỗi */
  repeaters: number[];
  /** nghỉ nhiều (ốm) */
  sick: number | null;
  /** nghỉ nhiều, ≥ 4 buổi không phép trong 30 ngày gần đây */
  truant: number | null;
  fighter: number | null;
  cheater: number | null;
}

function tierCounts(n: number): Record<Tier, number> {
  const gioi = Math.max(1, Math.round(n * 0.11));
  const kha = Math.max(1, Math.round(n * 0.28));
  const yeu = Math.max(2, Math.round(n * 0.165));
  const tb = Math.max(0, n - gioi - kha - yeu);
  return { gioi, kha, tb, yeu };
}

function generateStudents(rng: Rng, o: ResolvedSeedOptions, hk1Start: string): SeedStudent[] {
  const y1 = Number(o.schoolYear.split('-')[0]) || 2026;
  const birthYear = y1 - (o.grade + 5);
  const n = o.studentCount;
  const genders = rng.shuffle(Array.from({ length: n }, (_, i): Gender => (i % 2 === 0 ? 'nam' : 'nu')));
  const pools: Record<'nam' | 'nu', string[]> = { nam: rng.shuffle(MALE_GIVEN), nu: rng.shuffle(FEMALE_GIVEN) };
  const cursors = { nam: 0, nu: 0 };
  const used = new Set<string>();
  const list: SeedStudent[] = [];

  for (let i = 0; i < n; i++) {
    const gender = (genders[i] ?? 'nam') as 'nam' | 'nu';
    const pool = pools[gender];
    const given = pool[cursors[gender]++ % pool.length] as string;
    let fullName = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      const surname = rng.weighted(SURNAME_WEIGHTS);
      const middle = rng.pick(gender === 'nam' ? MALE_MIDDLE : FEMALE_MIDDLE);
      // tránh "Hoàng Hoàng Lộc" / "Mai Mai Anh": tên đệm trùng họ hoặc trùng tên
      if (middle === surname || middle === given) continue;
      const candidate = `${surname} ${middle} ${given}`;
      if (!used.has(candidate)) {
        fullName = candidate;
        break;
      }
    }
    if (!fullName) fullName = `${rng.weighted(SURNAME_WEIGHTS)} ${gender === 'nam' ? 'Văn' : 'Thị'} ${given} ${i + 1}`;
    used.add(fullName);

    const addrKind = rng.int(0, 2);
    let address: string;
    if (addrKind === 0) address = `Số ${rng.int(1, 250)}${rng.chance(0.4) ? `, ngõ ${rng.int(2, 120)}` : ''} ${rng.pick(STREETS)}`;
    else if (addrKind === 1) address = `Tổ ${rng.int(1, 15)}, ${rng.pick(WARDS)}`;
    else {
      const [thon, xa] = rng.pick(VILLAGES);
      address = `Thôn ${thon}, xã ${xa}`;
    }

    list.push({
      code: '',
      fullName,
      dob: `${birthYear}-${pad2(rng.int(1, 12))}-${pad2(rng.int(1, 28))}`,
      gender,
      ethnicity: 'Kinh',
      address,
      status: 'active',
      joinedAt: hk1Start,
      leftAt: null,
      exemptSubjectCodes: [],
      note: '',
      sortOrder: 0,
      tier: 'tb',
    });
  }

  // 1–2 em dân tộc thiểu số (đổi họ cho hợp lí)
  const minority: Array<[string, string]> = [
    ['Nông', 'Tày'],
    ['Đinh', 'Mường'],
  ];
  const minorityCount = n >= 20 ? 2 : n >= 8 ? 1 : 0;
  const minorityIdx = rng.shuffle(list.map((_, i) => i)).slice(0, minorityCount);
  minorityIdx.forEach((idx, k) => {
    const s = list[idx] as SeedStudent;
    const [surname, ethnicity] = minority[k] as [string, string];
    const parts = s.fullName.split(' ');
    parts[0] = surname;
    s.fullName = parts.join(' ');
    s.ethnicity = ethnicity;
  });

  // Sắp xếp theo TÊN rồi họ tên (Intl.Collator vi), gán mã + sortOrder
  list.sort((a, b) => collator.compare(givenNameOf(a.fullName), givenNameOf(b.fullName)) || collator.compare(a.fullName, b.fullName));
  list.forEach((s, i) => {
    s.code = `HS${String(i + 1).padStart(3, '0')}`;
    s.sortOrder = i + 1;
  });

  // Phân nhóm năng lực
  const counts = tierCounts(n);
  const tiers: Tier[] = [
    ...Array<Tier>(counts.gioi).fill('gioi'),
    ...Array<Tier>(counts.kha).fill('kha'),
    ...Array<Tier>(counts.tb).fill('tb'),
    ...Array<Tier>(counts.yeu).fill('yeu'),
  ];
  const shuffledTiers = rng.shuffle(tiers);
  list.forEach((s, i) => {
    s.tier = shuffledTiers[i] ?? 'tb';
  });
  return list;
}

function assignRoles(rng: Rng, list: SeedStudent[], o: ResolvedSeedOptions, hk1Start: string): Roles {
  const idxOf = (tier: Tier) => rng.shuffle(list.map((s, i) => (s.tier === tier ? i : -1)).filter((i) => i >= 0));
  const gioi = idxOf('gioi');
  const kha = idxOf('kha');
  const tb = idxOf('tb');
  const yeu = idxOf('yeu');
  const take = (arr: number[], i: number): number | null => arr[i] ?? null;

  // Nếu lớp quá nhỏ, ưu tiên các vai trò quan trọng
  const tbPool = tb.length >= 8 ? tb : [...tb, ...kha.slice(2), ...gioi.slice(1)];

  const kinhFirst = [...tbPool].sort((a, b) => Number((list[b] as SeedStudent).ethnicity === 'Kinh') - Number((list[a] as SeedStudent).ethnicity === 'Kinh'));
  const roles: Roles = {
    transferred: take(kinhFirst, 0),
    exempt: take(kha, 0) ?? take(tbPool, 1),
    danger: [take(yeu, 0), take(yeu, 1)].filter((x): x is number => x !== null),
    cd: [take(yeu, 3) ?? take(yeu, 0), take(tbPool, 2), take(tbPool, 3)].filter((x): x is number => x !== null),
    troublemakers: [...yeu.slice(0, 4), ...tbPool.slice(1, 7), ...kha.slice(1, 3)],
    repeaters: [take(yeu, 1), take(yeu, 2) ?? take(yeu, 0), take(tbPool, 1)].filter((x): x is number => x !== null),
    sick: take(tbPool, 7) ?? take(kha, 3) ?? take(gioi, 0),
    truant: take(yeu, 1),
    fighter: take(yeu, 2) ?? take(yeu, 0),
    cheater: take(tbPool, 2),
  };
  // loại trùng trong troublemakers / repeaters
  roles.troublemakers = [...new Set(roles.troublemakers)];
  roles.repeaters = [...new Set(roles.repeaters)];

  // Áp vào học sinh
  if (roles.transferred !== null) {
    const s = list[roles.transferred] as SeedStudent;
    s.status = 'transferred_out';
    const left = addDays(hk1Start, 35);
    s.leftAt = left <= o.today ? left : minDate(o.today, left);
    if (s.leftAt < hk1Start) s.leftAt = hk1Start;
    s.note = 'Chuyển trường đến THCS Lê Lợi từ ' + formatDateVN(s.leftAt) + ' (gia đình chuyển công tác).';
  }
  if (roles.exempt !== null) {
    const s = list[roles.exempt] as SeedStudent;
    s.exemptSubjectCodes = ['GDTC'];
    s.note = 'Miễn học phần thực hành môn GDTC theo giấy xác nhận của bệnh viện (hen phế quản); vẫn đánh giá bằng nhận xét.';
  }
  return roles;
}

function generateGuardians(rng: Rng, list: SeedStudent[]): SeedGuardian[] {
  const phones = new Set<string>();
  const uniquePhone = (): string => {
    for (;;) {
      const p = `${rng.pick(PHONE_PREFIXES)}${rng.digits(7)}`;
      if (!phones.has(p)) {
        phones.add(p);
        return p;
      }
    }
  };
  const out: SeedGuardian[] = [];
  list.forEach((s, i) => {
    const surname = surnameOf(s.fullName);
    const both = rng.chance(0.7);
    const motherFirst = both ? rng.chance(0.65) : rng.chance(0.6);
    const mother = (): Omit<SeedGuardian, 'isPrimary'> => ({
      studentIndex: i,
      name: `${rng.weighted(SURNAME_WEIGHTS)} ${rng.pick(MOTHER_MIDDLE)} ${rng.pick(MOTHER_GIVEN)}`,
      relation: 'me',
      phone: '',
      zaloPhone: '',
      zaloUserId: null,
      notify: true,
      note: '',
    });
    const father = (): Omit<SeedGuardian, 'isPrimary'> => ({
      studentIndex: i,
      name: `${surname} ${rng.pick(FATHER_MIDDLE)} ${rng.pick(FATHER_GIVEN)}`,
      relation: 'bo',
      phone: '',
      zaloPhone: '',
      zaloUserId: null,
      notify: true,
      note: '',
    });
    const chosen = both ? (motherFirst ? [mother(), father()] : [father(), mother()]) : [motherFirst ? mother() : father()];
    chosen.forEach((g, k) => {
      const phone = uniquePhone();
      out.push({
        ...g,
        phone,
        zaloPhone: phone,
        zaloUserId: rng.chance(0.3) ? rng.digits(19) : null,
        isPrimary: k === 0,
        note: rng.chance(0.1) ? rng.pick(['Liên hệ sau 18h', 'Đi làm xa, ưu tiên nhắn Zalo', 'Chỉ nhận cuộc gọi, không dùng Zalo']) : '',
      });
    });
  });
  return out;
}

function generateSubjects(o: ResolvedSeedOptions): SeedSubject[] {
  return defaultSubjectsForGrade(o.grade).map((s, i) => ({
    code: s.code,
    name: s.name,
    shortName: s.shortName,
    kind: s.kind,
    periodsPerYear: s.periodsPerYear,
    txCount: s.kind === 'score' ? txCountForScoreSubject(s.periodsPerYear) : TX_COUNT_COMMENT_SUBJECT,
    groupCode: s.groupCode ?? null,
    teacherName: SUBJECT_TEACHERS[s.code] ?? o.teacherName,
    sortOrder: i + 1,
  }));
}

interface Profile {
  ability: number;
  sd: number;
  offsets: number[];
  dangerSubject: number | null;
  cdSlot: { subjectIndex: number; kind: ScoreKind; seq: number } | null;
}

function buildProfiles(rng: Rng, list: SeedStudent[], subj: SeedSubject[], roles: Roles): Profile[] {
  const scoreIdx = subj.map((s, i) => (s.kind === 'score' ? i : -1)).filter((i) => i >= 0);
  const commentIdx = subj.map((s, i) => (s.kind === 'comment' ? i : -1)).filter((i) => i >= 0);
  return list.map((s, i) => {
    let ability: number;
    let sd: number;
    let offsetSd: number;
    switch (s.tier) {
      case 'gioi':
        ability = 9.1 + rng.float() * 0.4;
        sd = 0.4;
        offsetSd = 0.2;
        break;
      case 'kha':
        ability = 7.2 + rng.float() * 1.1;
        sd = 0.7;
        offsetSd = 0.45;
        break;
      case 'yeu':
        ability = 4.4 + rng.float() * 1.0;
        sd = 0.9;
        offsetSd = 0.4;
        break;
      default:
        ability = 5.6 + rng.float() * 1.3;
        sd = 0.9;
        offsetSd = 0.5;
    }
    const offsets = subj.map(() => rng.gauss(0, offsetSd));
    const dangerSubject = roles.danger.includes(i) && scoreIdx.length ? rng.pick(scoreIdx) : null;
    const cdSlot =
      roles.cd.includes(i) && commentIdx.length
        ? { subjectIndex: rng.pick(commentIdx), kind: (rng.chance(0.7) ? 'tx' : 'gk') as ScoreKind, seq: 1 }
        : null;
    return { ability, sd, offsets, dangerSubject, cdSlot };
  });
}

function genValue(rng: Rng, mean: number, sd: number, integerBias: boolean): number {
  const x = rng.gauss(mean, sd);
  const v = integerBias && rng.chance(0.5) ? Math.round(x) : round1(x);
  return clamp(v, 0, 10);
}

function generateScores(rng: Rng, list: SeedStudent[], subj: SeedSubject[], profiles: Profile[], o: ResolvedSeedOptions): SeedScore[] {
  const out: SeedScore[] = [];
  list.forEach((s, si) => {
    if (s.status === 'dropped') return;
    const p = profiles[si] as Profile;
    const semesters: Semester[] = s.status === 'active' && o.fillSemester2 ? [1, 2] : [1];
    const drift2 = rng.gauss(0.15, 0.3);

    for (const semester of semesters) {
      subj.forEach((sub, j) => {
        // Học sinh đã chuyển đi giữa HK1: chỉ có ĐĐGtx lần 1
        if (s.status === 'transferred_out') {
          out.push({ studentIndex: si, subjectIndex: j, semester, kind: 'tx', seq: 1, value: sub.kind === 'score' ? genValue(rng, p.ability + (p.offsets[j] ?? 0), p.sd, true) : null, level: sub.kind === 'comment' ? 'D' : null });
          return;
        }
        if (sub.kind === 'comment') {
          const push = (kind: ScoreKind, seq: number) => {
            const isCd = semester === 1 && p.cdSlot !== null && p.cdSlot.subjectIndex === j && p.cdSlot.kind === kind && p.cdSlot.seq === seq;
            out.push({ studentIndex: si, subjectIndex: j, semester, kind, seq, value: null, level: isCd ? 'CD' : 'D' });
          };
          for (let seq = 1; seq <= sub.txCount; seq++) push('tx', seq);
          push('gk', 1);
          push('ck', 1);
          return;
        }
        // Môn điểm số
        let mean = p.ability + (p.offsets[j] ?? 0) + (semester === 2 ? drift2 : 0);
        let sd = p.sd;
        const isDanger = p.dangerSubject === j;
        if (isDanger) {
          mean = semester === 1 ? 2.7 : 4.3;
          sd = 0.5;
        }
        const tx: number[] = [];
        for (let seq = 1; seq <= sub.txCount; seq++) tx.push(genValue(rng, mean, sd, true));
        const gk = genValue(rng, mean, sd, false);
        let ck = genValue(rng, mean, sd, false);
        if (isDanger && semester === 1) {
          // bảo đảm ĐTBmhk < 3,5 để kích hoạt cảnh báo
          let guard = 0;
          while (averageHk(tx, gk, ck) >= 3.5 && guard++ < 10) ck = clamp(round1(ck - 0.5), 0, 10);
        }
        tx.forEach((v, k) => out.push({ studentIndex: si, subjectIndex: j, semester, kind: 'tx', seq: k + 1, value: v, level: null }));
        out.push({ studentIndex: si, subjectIndex: j, semester, kind: 'gk', seq: 1, value: gk, level: null });
        out.push({ studentIndex: si, subjectIndex: j, semester, kind: 'ck', seq: 1, value: ck, level: null });
      });
    }
  });
  return out;
}

function generateViolations(rng: Rng, list: SeedStudent[], roles: Roles, days: string[], o: ResolvedSeedOptions): SeedViolation[] {
  if (days.length === 0 || roles.troublemakers.length === 0) return [];
  const typeByCode = new Map(DEFAULT_VIOLATION_TYPES.map((t) => [t.code, t] as const));
  const recentDays = days.filter((d) => d >= addDays(o.today, -28));
  const seen = new Set<string>();
  const raw: Array<{ studentIndex: number; code: string; date: string }> = [];
  const add = (studentIndex: number, code: string, date: string): boolean => {
    const s = list[studentIndex];
    if (!s || s.status !== 'active') return false;
    const key = `${studentIndex}|${code}|${date}`;
    if (seen.has(key)) return false;
    seen.add(key);
    raw.push({ studentIndex, code, date });
    return true;
  };
  const tryAdd = (studentIndex: number, code: string, pool: string[], want: number) => {
    let added = 0;
    let tries = 0;
    while (added < want && tries++ < 30 && pool.length) if (add(studentIndex, code, rng.pick(pool))) added++;
  };

  // Các em tái phạm: ≥ 3 lần cùng lỗi, trong đó 2 lần trong 30 ngày gần đây
  roles.repeaters.forEach((si, k) => {
    const sig = SIGNATURE_VIOLATIONS[k % SIGNATURE_VIOLATIONS.length] as string;
    tryAdd(si, sig, recentDays, 2);
    tryAdd(si, sig, days, 1);
    const extra = rng.int(3, 5);
    for (let i = 0; i < extra; i++) add(si, rng.weighted(COMMON_VIOLATION_WEIGHTS), rng.pick(days));
  });
  // Các em còn lại trong nhóm hay vi phạm: 1–3 lỗi
  for (const si of roles.troublemakers) {
    if (roles.repeaters.includes(si)) continue;
    const c = rng.int(1, 3);
    for (let i = 0; i < c; i++) add(si, rng.weighted(COMMON_VIOLATION_WEIGHTS), rng.pick(days));
  }
  // 1–2 vi phạm mức nặng
  if (roles.fighter !== null) tryAdd(roles.fighter, 'DANH_NHAU', recentDays.length ? recentDays : days, 1);
  if (roles.cheater !== null) tryAdd(roles.cheater, 'GIAN_LAN', recentDays.length ? recentDays : days, 1);
  // Bù cho đủ số lượng mục tiêu
  let guard = 0;
  while (raw.length < o.violationTarget && guard++ < 500) add(rng.pick(roles.troublemakers), rng.weighted(COMMON_VIOLATION_WEIGHTS), rng.pick(days));

  raw.sort((a, b) => a.date.localeCompare(b.date) || a.studentIndex - b.studentIndex);

  // Biện pháp leo thang theo số lần vi phạm của từng em
  const countBy = new Map<number, number>();
  return raw.map((r): SeedViolation => {
    const t = typeByCode.get(r.code) ?? { code: r.code, name: r.code, points: 0, severity: 'nhe' as Severity };
    const n = (countBy.get(r.studentIndex) ?? 0) + 1;
    countBy.set(r.studentIndex, n);

    let measure: Measure | null;
    if (t.severity === 'nang' || n >= 5) measure = 'tu_kiem_diem';
    else if (t.severity === 'vua' || n >= 3) measure = 'phe_binh';
    else if (n === 1 && rng.chance(0.3)) measure = null;
    else measure = 'nhac_nho';

    const notified =
      t.severity === 'nang' || measure === 'tu_kiem_diem' || (measure === 'phe_binh' && rng.chance(0.6)) || rng.chance(0.12);
    const isOld = r.date < addDays(o.today, -7);
    const familyConfirmedAt = measure === 'tu_kiem_diem' && isOld && rng.chance(0.7) ? atTime(addDays(r.date, 2), 12, rng.int(0, 59)) : null;
    const completedAt = measure !== null && isOld && rng.chance(0.8) ? atTime(addDays(r.date, measure === 'tu_kiem_diem' ? 5 : 1), 9, rng.int(0, 59)) : null;

    let measureNote = '';
    if (measure === 'tu_kiem_diem') measureNote = familyConfirmedAt ? 'Đã nộp bản tự kiểm điểm có chữ kí của phụ huynh' : 'Yêu cầu nộp bản tự kiểm điểm trong 3 ngày';
    else if (measure === 'phe_binh') measureNote = 'Phê bình trước lớp trong giờ sinh hoạt';

    let supportActivities = '';
    if (t.severity === 'nang') supportActivities = rng.pick(['Gặp gỡ, tư vấn tâm lí; mời phụ huynh trao đổi trực tiếp', 'Phối hợp gia đình theo dõi; phân công bạn cán sự lớp hỗ trợ']);
    else if (measure === 'tu_kiem_diem' && rng.chance(0.5)) supportActivities = 'Phân công bạn học cùng kèm cặp; trao đổi với gia đình hằng tuần';

    const reporter = rng.weighted(REPORTER_BY_TYPE[r.code] ?? DEFAULT_REPORTERS);

    return {
      studentIndex: r.studentIndex,
      typeCode: r.code,
      date: r.date,
      title: t.name,
      description: rng.pick(VIOLATION_DESCRIPTIONS[r.code] ?? ['']),
      points: t.points,
      severity: t.severity,
      measure,
      measureBy: measure ? o.teacherName : '',
      measureNote,
      supportActivities,
      reporter,
      parentNotifiedAt: notified ? atTime(r.date, 10, rng.int(0, 59)) : null,
      familyConfirmedAt,
      completedAt,
      createdAt: atTime(r.date, rng.int(0, 4), rng.int(0, 59)),
    };
  });
}

function generateAttendance(rng: Rng, list: SeedStudent[], roles: Roles, days: string[], o: ResolvedSeedOptions): SeedAttendance[] {
  if (days.length === 0) return [];
  const seen = new Set<string>();
  const out: SeedAttendance[] = [];
  const add = (studentIndex: number, date: string, kind: AttendanceKind, reason: string, session?: AttendanceSession): boolean => {
    const s = list[studentIndex];
    if (!s || s.status !== 'active') return false;
    const ses: AttendanceSession = session ?? (rng.chance(0.85) ? 'sang' : 'chieu');
    const key = `${studentIndex}|${date}|${ses}`;
    if (seen.has(key)) return false;
    seen.add(key);
    out.push({ studentIndex, date, session: ses, kind, reason, createdAt: atTime(date, 1, rng.int(0, 59)) });
    return true;
  };
  const excusedReason = () => rng.weighted(EXCUSED_REASONS);
  const unexcusedReason = () => (rng.chance(0.7) ? '' : 'Gia đình không báo');

  // Em nghỉ nhiều do ốm: 6 ngày liên tiếp nằm viện + nghỉ lẻ
  if (roles.sick !== null) {
    const start = rng.int(0, Math.max(0, days.length - 8));
    for (let k = 0; k < 6; k++) {
      const d = days[start + k];
      if (d) add(roles.sick, d, 'co_phep', 'Nằm viện điều trị sốt xuất huyết', 'sang');
    }
    let tries = 0;
    while (tries++ < 40 && out.filter((a) => a.studentIndex === roles.sick).length < 13) add(roles.sick, rng.pick(days), 'co_phep', excusedReason(), 'sang');
  }
  // Em trốn học: ≥ 4 buổi không phép trong 30 ngày gần đây + nghỉ lẻ
  if (roles.truant !== null) {
    const recent = days.filter((d) => d >= addDays(o.today, -30));
    let tries = 0;
    while (tries++ < 40 && out.filter((a) => a.studentIndex === roles.truant && a.kind === 'khong_phep' && a.date >= addDays(o.today, -30)).length < 5 && recent.length)
      add(roles.truant, rng.pick(recent), 'khong_phep', unexcusedReason(), 'sang');
    tries = 0;
    while (tries++ < 40 && out.filter((a) => a.studentIndex === roles.truant).length < 13) {
      const excused = rng.chance(0.6);
      add(roles.truant, rng.pick(days), excused ? 'co_phep' : 'khong_phep', excused ? excusedReason() : unexcusedReason());
    }
  }
  // Các em khác: 1–3 buổi, ~80% có phép (tổng thể ≈ 70% vì có em trốn học)
  const others = rng.shuffle(list.map((s, i) => (s.status === 'active' && i !== roles.sick && i !== roles.truant ? i : -1)).filter((i) => i >= 0));
  let cursor = 0;
  let guard = 0;
  while (out.length < o.absenceTarget && guard++ < 400 && others.length) {
    const si = others[cursor++ % others.length] as number;
    const c = rng.int(1, 3);
    for (let k = 0; k < c && out.length < o.absenceTarget; k++) {
      const excused = rng.chance(0.8);
      add(si, rng.pick(days), excused ? 'co_phep' : 'khong_phep', excused ? excusedReason() : unexcusedReason());
    }
  }
  out.sort((a, b) => a.date.localeCompare(b.date) || a.studentIndex - b.studentIndex);
  return out;
}

function generateCommendations(rng: Rng, list: SeedStudent[], roles: Roles, days: string[]): SeedCommendation[] {
  if (days.length === 0) return [];
  const out: SeedCommendation[] = [];
  const usedStudents = new Set<number>();
  for (const spec of COMMENDATION_SPECS) {
    let pool = list.map((s, i) => (s.status === 'active' && spec.tiers.includes(s.tier) ? i : -1)).filter((i) => i >= 0);
    if (spec.troublemaker) {
      const tm = pool.filter((i) => roles.troublemakers.includes(i));
      if (tm.length) pool = tm;
    }
    const fresh = pool.filter((i) => !usedStudents.has(i));
    const candidates = fresh.length ? fresh : pool.length ? pool : list.map((s, i) => (s.status === 'active' ? i : -1)).filter((i) => i >= 0);
    if (!candidates.length) continue;
    const si = rng.pick(candidates);
    usedStudents.add(si);
    out.push({ studentIndex: si, date: rng.pick(days), kind: spec.kind, title: spec.title, points: DEFAULT_COMMENDATION_POINTS[spec.kind], note: spec.note });
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

function generateConducts(rng: Rng, list: SeedStudent[], viols: SeedViolation[], att: SeedAttendance[], o: ResolvedSeedOptions): SeedConduct[] {
  if (!o.fillSemester2) return [];
  const out: SeedConduct[] = [];
  const order: Level4[] = ['CD', 'D', 'K', 'T'];
  const step = (lv: Level4, delta: number): Level4 => order[clamp(order.indexOf(lv) + delta, 0, 3)] as Level4;
  list.forEach((s, si) => {
    if (s.status !== 'active') return;
    const pts = viols.filter((v) => v.studentIndex === si).reduce((sum, v) => sum + v.points, 0);
    const severe = viols.some((v) => v.studentIndex === si && v.severity === 'nang');
    const unexcused = att.filter((a) => a.studentIndex === si && a.kind === 'khong_phep').length;
    let hk1: Level4 = pts <= 4 ? 'T' : pts <= 12 ? 'K' : pts <= 24 ? 'D' : 'CD';
    if (severe) hk1 = step(hk1, -1);
    if (unexcused >= 4) hk1 = step(hk1, -1);
    if (hk1 === 'T' && s.tier === 'yeu' && rng.chance(0.4)) hk1 = 'K';
    // HK2: phần lớn giữ nguyên, một số tiến bộ, ít em sa sút
    const r = rng.float();
    let hk2: Level4;
    if (hk1 === 'T') hk2 = r < 0.85 ? 'T' : 'K';
    else if (hk1 === 'K') hk2 = r < 0.4 ? 'T' : r < 0.9 ? 'K' : 'D';
    else if (hk1 === 'D') hk2 = r < 0.3 ? 'K' : r < 0.9 ? 'D' : 'CD';
    else hk2 = r < 0.5 ? 'D' : r < 0.7 ? 'K' : 'CD';
    out.push({ studentIndex: si, semester: 1, level: hk1, comment: rng.pick(CONDUCT_COMMENTS[hk1]) });
    out.push({ studentIndex: si, semester: 2, level: hk2, comment: rng.pick(CONDUCT_COMMENTS[hk2]) });
  });
  return out;
}

function generateMessages(rng: Rng, list: SeedStudent[], gds: SeedGuardian[], viols: SeedViolation[], cls: SeedClass, o: ResolvedSeedOptions): SeedMessage[] {
  const template = DEFAULT_MESSAGE_TEMPLATES.find((t) => t.key === 'vi_pham');
  if (!template) return [];
  const candidates = viols
    .map((v, i) => ({ v, i }))
    .filter(({ v }) => v.parentNotifiedAt !== null)
    .sort((a, b) => b.v.date.localeCompare(a.v.date));
  const usedStudents = new Set<number>();
  const out: SeedMessage[] = [];
  for (const { v, i } of candidates) {
    if (out.length >= 6) break;
    if (usedStudents.has(v.studentIndex) && out.length < 4) continue;
    const gi = gds.findIndex((g) => g.studentIndex === v.studentIndex && g.isPrimary);
    if (gi < 0) continue;
    const g = gds[gi] as SeedGuardian;
    const s = list[v.studentIndex] as SeedStudent;
    usedStudents.add(v.studentIndex);
    const body = renderTemplate(template.body, {
      ten_ph: g.name,
      ten_hs: s.fullName,
      lop: cls.name,
      truong: cls.schoolName,
      nam_hoc: cls.schoolYear,
      ngay: formatDateVN(v.date),
      noi_dung: v.description ? `${v.title} (${v.description})` : v.title,
      bien_phap: v.measure ? MEASURE_LABELS[v.measure] : 'Nhắc nhở',
      gvcn: cls.teacherName,
      sdt_gvcn: cls.teacherPhone,
    });
    const sent = out.length < 4;
    out.push({
      studentIndex: v.studentIndex,
      guardianIndex: gi,
      violationIndex: i,
      channel: 'manual',
      templateKey: template.key,
      body,
      status: sent ? 'sent' : 'manual_pending',
      deepLink: `https://zalo.me/${g.phone}`,
      createdAt: v.parentNotifiedAt ?? atTime(v.date, 10, rng.int(0, 59)),
      sentAt: sent ? v.parentNotifiedAt : null,
    });
  }
  void o;
  return out;
}

/** Sinh toàn bộ dữ liệu mẫu (hàm thuần). */
export function buildSeedData(seed: number, overrides: Omit<SeedOptions, 'seed'> = {}): SeedData {
  const o = resolveSeedOptions({ ...overrides, seed });
  const rng = new Rng(o.seed);
  const dates = defaultSemesterDates(o.schoolYear);

  const classInfo: SeedClass = {
    name: o.className,
    grade: o.grade,
    schoolYear: o.schoolYear,
    schoolName: o.schoolName,
    teacherName: o.teacherName,
    teacherPhone: o.teacherPhone,
    ...dates,
    isCurrent: true,
    note: 'Dữ liệu mẫu (sinh tự động bằng npm run db:seed).',
  };

  const studentList = generateStudents(rng, o, dates.hk1Start);
  const roles = assignRoles(rng, studentList, o, dates.hk1Start);
  const guardianList = generateGuardians(rng, studentList);
  const subjectList = generateSubjects(o);
  const profiles = buildProfiles(rng, studentList, subjectList, roles);
  const scores = generateScores(rng, studentList, subjectList, profiles, o);

  // Ngày học từ thứ Hai đầu tiên sau khai giảng đến "hôm nay" (không vượt quá cuối năm học)
  const eventsTo = minDate(o.today, dates.hk2End);
  let firstMonday = addDays(dates.hk1Start, 1);
  while (dayOfWeek(firstMonday) !== 1) firstMonday = addDays(firstMonday, 1);
  const violationDays = schoolDays(firstMonday, eventsTo);
  const attendanceDays = schoolDays(dates.hk1Start, eventsTo);

  const violationList = generateViolations(rng, studentList, roles, violationDays, o);
  const attendanceList = generateAttendance(rng, studentList, roles, attendanceDays, o);
  const commendationList = generateCommendations(rng, studentList, roles, violationDays);
  const conducts = generateConducts(rng, studentList, violationList, attendanceList, o);
  const messageList = generateMessages(rng, studentList, guardianList, violationList, classInfo, o);

  return {
    options: o,
    classInfo,
    students: studentList,
    guardians: guardianList,
    subjects: subjectList,
    scores,
    conducts,
    violationTypes: DEFAULT_VIOLATION_TYPES.map((t, i) => ({ ...t, sortOrder: i + 1 })),
    violations: violationList,
    attendance: attendanceList,
    commendations: commendationList,
    templates: DEFAULT_MESSAGE_TEMPLATES.map((t) => ({ ...t, isSystem: true })),
    messages: messageList,
    settings: [{ key: 'zalo.provider', value: JSON.stringify('manual') }],
  };
}

// ====================================================================================
// Chèn vào DB
// ====================================================================================

export interface SeedCounts {
  students: number;
  guardians: number;
  subjects: number;
  scores: number;
  conducts: number;
  violationTypes: number;
  violations: number;
  attendance: number;
  commendations: number;
  templates: number;
  messages: number;
  settings: number;
}

export type SeedResult =
  | { skipped: true; classId: number; className: string; schoolYear: string }
  | { skipped: false; classId: number; className: string; schoolYear: string; counts: SeedCounts; fillSemester2: boolean };

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const CHUNK = 300;

/** Id tự tăng được cấp theo thứ tự VALUES → sắp xếp tăng dần để ánh xạ về thứ tự đầu vào */
function sortedIds(rows: Array<{ id: number }>): number[] {
  return rows.map((r) => r.id).sort((a, b) => a - b);
}

function findClass(db: Db | Tx, className: string, schoolYear: string): { id: number } | undefined {
  return db
    .select({ id: classes.id })
    .from(classes)
    .where(and(eq(classes.name, className), eq(classes.schoolYear, schoolYear)))
    .get();
}

/**
 * Chèn dữ liệu mẫu. Idempotent: nếu đã có lớp cùng tên + năm học → bỏ qua, trả về { skipped: true }.
 */
export function seedDatabase(db: Db, opts: SeedOptions = {}): SeedResult {
  const o = resolveSeedOptions(opts);
  const existing = findClass(db, o.className, o.schoolYear);
  if (existing) return { skipped: true, classId: existing.id, className: o.className, schoolYear: o.schoolYear };

  const data = buildSeedData(o.seed, o);

  return db.transaction((tx): SeedResult => {
    // Chỉ một lớp "hiện tại"
    if (data.classInfo.isCurrent) tx.update(classes).set({ isCurrent: false }).where(eq(classes.isCurrent, true)).run();

    const cls = tx.insert(classes).values(data.classInfo).returning({ id: classes.id }).get();
    if (!cls) throw new Error('Không chèn được lớp');
    const classId = cls.id;

    // Học sinh
    const studentIds: number[] = [];
    for (const part of chunks(data.students, CHUNK)) {
      const rows = tx
        .insert(students)
        .values(
          part.map((s) => ({
            classId,
            code: s.code,
            fullName: s.fullName,
            dob: s.dob,
            gender: s.gender,
            ethnicity: s.ethnicity,
            address: s.address,
            status: s.status,
            joinedAt: s.joinedAt,
            leftAt: s.leftAt,
            exemptSubjectCodes: JSON.stringify(s.exemptSubjectCodes),
            note: s.note,
            sortOrder: s.sortOrder,
          })),
        )
        .returning({ id: students.id })
        .all();
      studentIds.push(...sortedIds(rows));
    }
    const sid = (i: number): number => {
      const id = studentIds[i];
      if (id === undefined) throw new Error(`Thiếu id học sinh #${i}`);
      return id;
    };

    // Phụ huynh
    const guardianIds: number[] = [];
    for (const part of chunks(data.guardians, CHUNK)) {
      const rows = tx
        .insert(guardians)
        .values(
          part.map((g) => ({
            studentId: sid(g.studentIndex),
            name: g.name,
            relation: g.relation,
            phone: g.phone,
            zaloPhone: g.zaloPhone,
            zaloUserId: g.zaloUserId,
            isPrimary: g.isPrimary,
            notify: g.notify,
            note: g.note,
          })),
        )
        .returning({ id: guardians.id })
        .all();
      guardianIds.push(...sortedIds(rows));
    }

    // Môn học
    const subjectIds: number[] = [];
    if (data.subjects.length) {
      const rows = tx
        .insert(subjects)
        .values(data.subjects.map((s) => ({ classId, ...s })))
        .returning({ id: subjects.id })
        .all();
      subjectIds.push(...sortedIds(rows));
    }
    const subId = (j: number): number => {
      const id = subjectIds[j];
      if (id === undefined) throw new Error(`Thiếu id môn #${j}`);
      return id;
    };

    // Điểm
    for (const part of chunks(data.scores, CHUNK)) {
      tx.insert(scoreRecords)
        .values(
          part.map((r) => ({
            studentId: sid(r.studentIndex),
            subjectId: subId(r.subjectIndex),
            semester: r.semester,
            kind: r.kind,
            seq: r.seq,
            value: r.value,
            level: r.level,
            note: '',
          })),
        )
        .run();
    }

    // Rèn luyện
    for (const part of chunks(data.conducts, CHUNK)) {
      tx.insert(conductAssessments)
        .values(part.map((c) => ({ studentId: sid(c.studentIndex), semester: c.semester, level: c.level, comment: c.comment })))
        .run();
    }

    // Danh mục lỗi
    const typeIdByCode = new Map<string, number>();
    if (data.violationTypes.length) {
      const rows = tx
        .insert(violationTypes)
        .values(data.violationTypes.map((t) => ({ classId, code: t.code, name: t.name, points: t.points, severity: t.severity, sortOrder: t.sortOrder, isActive: true })))
        .returning({ id: violationTypes.id, code: violationTypes.code })
        .all();
      for (const r of rows) typeIdByCode.set(r.code, r.id);
    }

    // Vi phạm
    const violationIds: number[] = [];
    for (const part of chunks(data.violations, CHUNK)) {
      const rows = tx
        .insert(violations)
        .values(
          part.map((v) => ({
            studentId: sid(v.studentIndex),
            typeId: typeIdByCode.get(v.typeCode) ?? null,
            date: v.date,
            title: v.title,
            description: v.description,
            points: v.points,
            severity: v.severity,
            measure: v.measure,
            measureBy: v.measureBy,
            measureNote: v.measureNote,
            supportActivities: v.supportActivities,
            reporter: v.reporter,
            parentNotifiedAt: v.parentNotifiedAt,
            familyConfirmedAt: v.familyConfirmedAt,
            completedAt: v.completedAt,
            createdAt: v.createdAt,
            updatedAt: v.createdAt,
          })),
        )
        .returning({ id: violations.id })
        .all();
      violationIds.push(...sortedIds(rows));
    }

    // Chuyên cần
    for (const part of chunks(data.attendance, CHUNK)) {
      tx.insert(attendance)
        .values(part.map((a) => ({ studentId: sid(a.studentIndex), date: a.date, session: a.session, kind: a.kind, reason: a.reason, createdAt: a.createdAt })))
        .run();
    }

    // Khen thưởng
    for (const part of chunks(data.commendations, CHUNK)) {
      tx.insert(commendations)
        .values(part.map((c) => ({ studentId: sid(c.studentIndex), date: c.date, kind: c.kind, title: c.title, points: c.points, note: c.note })))
        .run();
    }

    // Mẫu tin nhắn (upsert theo key)
    for (const t of data.templates) {
      tx.insert(messageTemplates)
        .values({ key: t.key, name: t.name, body: t.body, isSystem: t.isSystem })
        .onConflictDoUpdate({ target: messageTemplates.key, set: { name: t.name, body: t.body, isSystem: t.isSystem } })
        .run();
    }

    // Tin nhắn
    for (const part of chunks(data.messages, CHUNK)) {
      tx.insert(messages)
        .values(
          part.map((m) => {
            const g = data.guardians[m.guardianIndex];
            return {
              studentId: sid(m.studentIndex),
              guardianId: guardianIds[m.guardianIndex] ?? null,
              recipientName: g?.name ?? '',
              recipientPhone: g?.phone ?? '',
              recipientZaloUserId: g?.zaloUserId ?? null,
              channel: m.channel,
              templateKey: m.templateKey,
              body: m.body,
              status: m.status,
              deepLink: m.deepLink,
              relatedType: 'violation',
              relatedId: violationIds[m.violationIndex] ?? null,
              createdAt: m.createdAt,
              sentAt: m.sentAt,
            };
          }),
        )
        .run();
    }

    // Cài đặt
    const nowIso = new Date().toISOString();
    for (const s of data.settings) {
      tx.insert(settings)
        .values({ key: s.key, value: s.value, updatedAt: nowIso })
        .onConflictDoUpdate({ target: settings.key, set: { value: s.value, updatedAt: nowIso } })
        .run();
    }

    // Các module mở rộng (sơ đồ lớp, thiết bị, quỹ lớp, nhật ký...) – mỗi module một file trong seed-ext/
    runSeedExtensions(tx, { classId, today: o.today, seed: o.seed, teacherName: o.teacherName });

    return {
      skipped: false,
      classId,
      className: o.className,
      schoolYear: o.schoolYear,
      fillSemester2: o.fillSemester2,
      counts: {
        students: data.students.length,
        guardians: data.guardians.length,
        subjects: data.subjects.length,
        scores: data.scores.length,
        conducts: data.conducts.length,
        violationTypes: data.violationTypes.length,
        violations: data.violations.length,
        attendance: data.attendance.length,
        commendations: data.commendations.length,
        templates: data.templates.length,
        messages: data.messages.length,
        settings: data.settings.length,
      },
    };
  });
}

/**
 * Xoá lớp (cascade: học sinh, phụ huynh, môn, điểm, vi phạm, chuyên cần, ...) và các tin nhắn gửi cho học sinh của lớp.
 * Trả về true nếu có lớp để xoá.
 */
export function removeClassData(db: Db, className: string, schoolYear: string): boolean {
  const cls = findClass(db, className, schoolYear);
  if (!cls) return false;
  db.transaction((tx) => {
    const studentIdsQuery = tx.select({ id: students.id }).from(students).where(eq(students.classId, cls.id));
    tx.delete(messages).where(inArray(messages.studentId, studentIdsQuery)).run();
    tx.delete(classes).where(eq(classes.id, cls.id)).run();
  });
  return true;
}

/** Chuỗi tóm tắt kết quả seed để in ra console */
export function describeSeedResult(result: SeedResult): string {
  if (result.skipped) {
    return `Lớp ${result.className} năm học ${result.schoolYear} đã tồn tại (id ${result.classId}) → bỏ qua. Dùng --force để xoá và tạo lại.`;
  }
  const c = result.counts;
  const lines = [
    `Đã tạo lớp ${result.className} năm học ${result.schoolYear} (id ${result.classId})${result.fillSemester2 ? ' – có điểm HK2 + rèn luyện' : ''}:`,
    `  Học sinh:        ${c.students}`,
    `  Phụ huynh:       ${c.guardians}`,
    `  Môn học:         ${c.subjects}`,
    `  Bản ghi điểm:    ${c.scores}`,
    `  Rèn luyện:       ${c.conducts}`,
    `  Danh mục lỗi:    ${c.violationTypes}`,
    `  Vi phạm:         ${c.violations}`,
    `  Buổi nghỉ:       ${c.attendance}`,
    `  Khen thưởng:     ${c.commendations}`,
    `  Mẫu tin nhắn:    ${c.templates}`,
    `  Tin nhắn:        ${c.messages}`,
    `  Cài đặt:         ${c.settings}`,
  ];
  return lines.join('\n');
}

// ====================================================================================
// Tham số dòng lệnh (dùng chung cho seed.ts và reset.ts)
// ====================================================================================

export interface CliArgs {
  flags: Set<string>;
  values: Map<string, string>;
}

export function parseCliArgs(argv: string[]): CliArgs {
  const flags = new Set<string>();
  const values = new Map<string, string>();
  for (const a of argv) {
    const m = /^--([^=]+)=(.*)$/.exec(a);
    if (m) values.set(m[1] as string, m[2] as string);
    else flags.add(a);
  }
  return { flags, values };
}

/** --hk2, --seed=N, --today=YYYY-MM-DD, --students=N → SeedOptions */
export function seedOptionsFromArgs(args: CliArgs): SeedOptions {
  const opts: SeedOptions = { fillSemester2: args.flags.has('--hk2') };
  const seed = args.values.get('seed');
  if (seed !== undefined && seed !== '' && Number.isFinite(Number(seed))) opts.seed = Number(seed);
  const today = args.values.get('today');
  if (today && /^\d{4}-\d{2}-\d{2}$/.test(today)) opts.today = today;
  const students = args.values.get('students');
  if (students !== undefined && Number.isInteger(Number(students)) && Number(students) > 0) opts.studentCount = Number(students);
  return opts;
}
