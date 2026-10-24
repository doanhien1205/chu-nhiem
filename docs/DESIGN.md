# Thiết kế hệ thống – Sổ chủ nhiệm (chu-nhiem)

Ứng dụng web cục bộ (chạy trên máy giáo viên hoặc một máy chủ nhỏ) giúp **giáo viên chủ nhiệm (GVCN) THCS** quản lý lớp theo
**Thông tư 22/2021/TT-BGDĐT** (đánh giá học sinh THCS/THPT) và **Thông tư 19/2025/TT-BGDĐT** (khen thưởng, kỷ luật học sinh):

- Hồ sơ học sinh, phụ huynh (SĐT/Zalo), nhập/xuất Excel.
- Bảng điểm theo môn/học kỳ (ĐĐGtx, ĐĐGgk, ĐĐGck), tự tính ĐTBmhk, ĐTBmcn, xếp mức kết quả học tập, rèn luyện, khen thưởng, lên lớp.
- Vi phạm nội quy, biện pháp kỷ luật, điểm thi đua tuần, chuyên cần (45 buổi).
- Tổng hợp cuối kỳ/cuối năm, phiếu liên lạc (in), thống kê.
- Cảnh báo (điểm dưới 5, nguy cơ Chưa đạt, nghỉ nhiều, vi phạm lặp lại).
- Nhắn tin Zalo cho phụ huynh (Zalo OA / ZNS / gửi thủ công bằng deep-link), lưu nhật ký gửi.

## 1. Kiến trúc

```
src/
  shared/    Kiểu dữ liệu + schema zod dùng chung client/server (hợp đồng API), hằng số TT22, mẫu tin nhắn mặc định
  domain/    "Engine" TT22 – hàm thuần: ĐTB, xếp mức, rèn luyện cả năm, khen thưởng, lên lớp, cảnh báo, điểm thi đua
  server/    Hono API (/api/*), Drizzle ORM + better-sqlite3, dịch vụ Zalo, import/export Excel, phục vụ static khi production
  client/    React 19 + Vite + Tailwind 4 + TanStack Query + react-router 7 (SPA, tiếng Việt)
tests/       unit (domain), api (Hono app.request), e2e (Playwright – script tests/e2e/run.ts)
drizzle/     migration SQL do drizzle-kit sinh ra, áp dụng tự động khi server khởi động
data/        file SQLite (gitignore)
```

- **Một gói npm**, chạy `npm run dev` (server tsx watch + vite dev, proxy `/api`), `npm run build && npm start` cho production
  (server Hono phục vụ `dist/client`).
- Import tương đối (không alias) để tsx/vite/vitest đều chạy không cần cấu hình thêm.
- Tất cả tính toán nghiệp vụ TT22 nằm trong `src/domain` (thuần, không phụ thuộc DB) → test đơn vị dễ, client cũng có thể dùng
  để hiển thị tức thời.

## 2. Quy tắc nghiệp vụ TT22/2021 (nguồn: toàn văn Thông tư; xem `docs/TT22-RULES.md` sau khi đối chiếu)

Ký hiệu: ĐĐGtx (đánh giá thường xuyên), ĐĐGgk (giữa kì), ĐĐGck (cuối kì), ĐTBmhk (điểm trung bình môn học kì), ĐTBmcn (cả năm).

### 2.1 Hình thức đánh giá môn học (Điều 5)
- **Nhận xét (Đ/CĐ)**: Giáo dục thể chất, Nghệ thuật (Âm nhạc, Mĩ thuật), Hoạt động trải nghiệm – hướng nghiệp, Nội dung giáo dục của địa phương.
- **Nhận xét kết hợp điểm số (thang 10)**: các môn còn lại (Ngữ văn, Toán, Ngoại ngữ 1, GDCD, Lịch sử và Địa lí, KHTN, Công nghệ, Tin học, tự chọn…).
- Điểm số là số nguyên hoặc số thập phân **làm tròn đến chữ số thập phân thứ nhất**.

### 2.2 Số lần đánh giá (Điều 6, 7) – mỗi học kì
| Môn | ĐĐGtx | ĐĐGgk | ĐĐGck |
|---|---|---|---|
| Nhận xét | 2 | 1 | 1 |
| Điểm số, ≤ 35 tiết/năm | 2 | 1 | 1 |
| Điểm số, 35 < tiết ≤ 70 | 3 | 1 | 1 |
| Điểm số, > 70 tiết | 4 | 1 | 1 |

Số ĐĐGtx của mỗi môn được suy ra từ số tiết/năm nhưng **cho phép GVCN sửa** trong cấu hình môn (một số trường bố trí khác).

### 2.3 Công thức (Điều 9)
- `ĐTBmhk = (Σ ĐĐGtx + 2·ĐĐGgk + 3·ĐĐGck) / (số ĐĐGtx + 5)` – làm tròn 1 chữ số thập phân.
- `ĐTBmcn = (ĐTBmhkI + 2·ĐTBmhkII) / 3` – làm tròn 1 chữ số thập phân.
- Môn nhận xét: học kì **Đ** khi có đủ số lần đánh giá và tất cả đều Đ; ngược lại CĐ. Cả năm: theo quy định (xem TT22-RULES).
- Làm tròn **nửa lên** (half-up) thực hiện bằng số nguyên (phần mười) để tránh sai số dấu phẩy động.

### 2.4 Mức kết quả học tập (Điều 9 khoản 2) – học kì và cả năm
| Mức | Môn nhận xét | Môn điểm số |
|---|---|---|
| **Tốt** | tất cả Đ | tất cả ≥ 6,5 **và** ≥ 6 môn ≥ 8,0 |
| **Khá** | tất cả Đ | tất cả ≥ 5,0 **và** ≥ 6 môn ≥ 6,5 |
| **Đạt** | nhiều nhất 1 môn CĐ | ≥ 6 môn ≥ 5,0 **và** không môn nào < 3,5 |
| **Chưa đạt** | các trường hợp còn lại | |

**Điều chỉnh mức (khoản 3)**: nếu mức bị thấp xuống **≥ 2 mức** so với mức lẽ ra đạt được **chỉ do duy nhất 1 môn**, thì
điều chỉnh **lên mức liền kề**. Thuật toán: tính mức thô L; với từng môn s tính mức L_s khi bỏ môn s; nếu max(L_s − L) ≥ 2 →
mức cuối = L + 1 (ghi rõ "đã điều chỉnh do môn s").

### 2.5 Kết quả rèn luyện (Điều 8) – 4 mức Tốt/Khá/Đạt/Chưa đạt
GVCN xét theo học kì (có tham khảo ý kiến GV bộ môn). **Cả năm** suy từ 2 học kì:

| HK I \ HK II | Tốt | Khá | Đạt | Chưa đạt |
|---|---|---|---|---|
| **Tốt** | Tốt | Khá | Khá | Chưa đạt |
| **Khá** | Tốt | Khá | Đạt | Chưa đạt |
| **Đạt** | Khá | Khá | Đạt | Chưa đạt |
| **Chưa đạt** | Khá | Đạt | Đạt | Chưa đạt |

### 2.6 Khen thưởng (Điều 15)
- **Học sinh Xuất sắc**: rèn luyện cả năm Tốt, học tập cả năm Tốt, **≥ 6 môn ĐTBmcn ≥ 9,0**.
- **Học sinh Giỏi**: rèn luyện cả năm Tốt, học tập cả năm Tốt.
- Khen thưởng thành tích đột xuất: ghi nhận thủ công (bảng `commendations`).

### 2.7 Lên lớp / kiểm tra lại / rèn luyện trong hè / ở lại lớp (Điều 12)
- **Lên lớp**: rèn luyện cả năm ≥ Đạt, học tập cả năm ≥ Đạt, nghỉ **≤ 45 buổi/năm** (có phép + không phép, liên tục hoặc không).
- Học tập **Chưa đạt** (và nghỉ ≤ 45) → **kiểm tra lại** các môn có ĐTBmcn < 5,0 hoặc CĐ; điểm kiểm tra lại thay ĐTBmcn môn đó rồi xét lại.
- Rèn luyện **Chưa đạt** → **rèn luyện trong hè**, GVCN xét lại.
- **Ở lại lớp**: nghỉ > 45 buổi; hoặc sau kiểm tra lại/rèn luyện lại vẫn Chưa đạt.

### 2.8 Cảnh báo (nghiệp vụ riêng của ứng dụng, ngưỡng cấu hình được)
| Mã | Điều kiện mặc định | Mức |
|---|---|---|
| `low_score` | một ĐĐG (tx/gk/ck) < 5,0 | warning (< 3,5: danger) |
| `low_avg_hk` / `low_avg_cn` | ĐTBmhk / ĐTBmcn < 5,0 | danger |
| `comment_cd` | môn nhận xét bị CĐ | warning |
| `academic_risk` | mức học tập (học kì/cả năm) hiện tại = Chưa đạt, hoặc chỉ Đạt nhờ điều chỉnh | danger/warning |
| `absence` | nghỉ ≥ 10 / 20 / 30 buổi; ≥ 45 (ở lại lớp) | info/warning/danger |
| `unexcused_absence` | nghỉ không phép ≥ 3 buổi trong 30 ngày | warning |
| `violations_repeat` | ≥ 3 vi phạm trong 30 ngày, hoặc cùng lỗi ≥ 2 lần/30 ngày | warning |
| `violation_severe` | vi phạm mức "nặng" | danger |
| `conduct_risk` | điểm thi đua cá nhân học kì giảm ≥ 30 điểm | warning |

Mỗi cảnh báo có `key` ổn định (vd `low_score:<studentId>:<subjectId>:<sem>:<kind>:<seq>`), có thể "đã xử lý" (bảng `alert_dismissals`)
và nút **Gửi Zalo** mở sẵn mẫu tin tương ứng.

### 2.9 Vi phạm – kỷ luật – thi đua (TT19/2025 + thực tiễn)
- Biện pháp kỷ luật THCS theo TT19/2025: **Nhắc nhở**, **Phê bình**, **Yêu cầu viết bản tự kiểm điểm** (không còn đình chỉ học). Ứng dụng
  cho phép ghi biện pháp áp dụng, người áp dụng, ngày, ghi chú, đã thông báo PH chưa; cùng các hoạt động giáo dục hỗ trợ.
- Khen thưởng TT19/2025: tuyên dương trước lớp/trước trường, giấy khen hiệu trưởng, thư khen, hình thức khác.
- **Danh mục lỗi** (cấu hình theo lớp/trường, có mẫu mặc định): tên, điểm trừ thi đua, mức độ (nhẹ/vừa/nặng). Điểm thi đua tuần =
  điểm gốc (mặc định 100) − Σ điểm trừ + Σ điểm cộng; xếp hạng tuần. Đây là **thực tiễn nhà trường**, không phải quy định Bộ.
- Gợi ý mức rèn luyện từ vi phạm/thi đua chỉ là **gợi ý**; GVCN quyết định.

## 3. Mô hình dữ liệu (SQLite, Drizzle) – `src/server/db/schema.ts`

Tất cả id là `integer primary key autoincrement`; thời gian ISO 8601 text; ngày `YYYY-MM-DD`.

| Bảng | Cột chính |
|---|---|
| `settings` | `key` PK, `value` (JSON text), `updated_at` |
| `classes` | `name` (7A), `grade` (6–9), `school_year` (2026-2027), `school_name`, `teacher_name`, `teacher_phone`, `hk1_start`, `hk1_end`, `hk2_start`, `hk2_end`, `is_current` (0/1), `note` |
| `students` | `class_id` FK, `code`, `full_name`, `dob`, `gender` (nam/nu/khac), `ethnicity`, `address`, `status` (active/transferred_out/dropped), `joined_at`, `left_at`, `exempt_subject_codes` (JSON), `note`, `sort_order` |
| `guardians` | `student_id` FK, `name`, `relation` (bo/me/ong/ba/nguoi_giam_ho/khac), `phone`, `zalo_phone`, `zalo_user_id`, `is_primary`, `notify` (0/1), `note` |
| `subjects` | `class_id` FK, `code` (TOAN…), `name`, `short_name`, `kind` (score/comment), `periods_per_year`, `tx_count`, `group_code` (NT cho AN/MT), `teacher_name`, `sort_order`, `is_active` |
| `score_records` | `student_id`, `subject_id`, `semester` (1/2), `kind` (tx/gk/ck), `seq` (1..4), `value` REAL null, `level` (D/CD) null, `note`, `updated_at`; UNIQUE(student_id, subject_id, semester, kind, seq) |
| `retests` | `student_id`, `subject_id`, `value` null, `level` null, `date`, `note` (kiểm tra lại trong hè) |
| `conduct_assessments` | `student_id`, `semester`, `level` (T/K/D/CD), `comment`, `updated_at`; UNIQUE(student_id, semester) + hàng `semester=0` cho "rèn luyện lại trong hè" |
| `violation_types` | `class_id` null (= dùng chung), `code`, `name`, `points`, `severity` (nhe/vua/nang), `is_active`, `sort_order` |
| `violations` | `student_id`, `type_id` null, `date`, `title`, `description`, `points`, `severity`, `measure` (nhac_nho/phe_binh/tu_kiem_diem/khac/null), `measure_by`, `measure_note`, `parent_notified_at`, `created_at` |
| `attendance` | `student_id`, `date`, `session` (sang/chieu), `kind` (co_phep/khong_phep), `reason`, `created_at`; UNIQUE(student_id, date, session) |
| `commendations` | `student_id`, `date`, `kind` (tuyen_duong_lop/tuyen_duong_truong/giay_khen/thu_khen/khac), `title`, `points`, `note` |
| `message_templates` | `key` UNIQUE, `name`, `body`, `zns_template_id`, `zns_param_map` (JSON), `is_system` |
| `messages` | `student_id` null, `guardian_id` null, `recipient_name`, `recipient_phone`, `recipient_zalo_user_id`, `channel` (mock/manual/oa/zns), `template_key`, `body`, `status` (pending/sent/failed/manual_pending), `provider_message_id`, `error`, `related_type`, `related_id`, `created_at`, `sent_at` |
| `alert_dismissals` | `alert_key` UNIQUE, `note`, `dismissed_at` |
| `zalo_followers` | `user_id` UNIQUE, `display_name`, `avatar`, `phone`, `guardian_id` null, `synced_at` |

`settings` keys: `app.alertThresholds`, `app.thidua` ({basePoints, weekStartsOn}), `zalo.provider`, `zalo.oa` ({appId, appSecret, oaId,
accessToken, refreshToken, expiresAt}), `zalo.zns` ({enabled, templateMap}), `app.security` ({passwordHash}).

## 4. Hợp đồng API (`src/shared/api.ts`) – tất cả JSON, tiền tố `/api`

Lỗi: `{ error: { code, message, details? } }`, HTTP 400/401/404/409/500. Validate bằng zod (`@hono/zod-validator`).

- **Auth**: `GET /auth/status` → `{ requiresPassword, authenticated }`; `POST /auth/login {password}`; `POST /auth/logout`.
- **Classes**: `GET /classes`; `POST /classes`; `GET /classes/current`; `GET|PUT|DELETE /classes/:id`; `POST /classes/:id/current`.
- **Students**: `GET /classes/:classId/students?status=`; `POST /classes/:classId/students`; `GET|PUT|DELETE /students/:id` (GET trả kèm `guardians`);
  `POST /classes/:classId/students/import` (multipart xlsx) → `{ created, updated, errors[] }`; `GET /classes/:classId/students/export.xlsx`;
  `GET /students/import-template.xlsx`; `PUT /classes/:classId/students/reorder {ids[]}`.
- **Guardians**: `POST /students/:id/guardians`; `PUT|DELETE /guardians/:id`.
- **Subjects**: `GET /classes/:classId/subjects`; `POST /classes/:classId/subjects`; `PUT|DELETE /subjects/:id`;
  `POST /classes/:classId/subjects/apply-defaults {grade?}` (tạo bộ môn mặc định THCS theo khối).
- **Scores**: `GET /classes/:classId/scores?subjectId=&semester=` → `ScoreSheet` (hàng theo học sinh, cột theo kind/seq, ĐTBmhk, cờ thiếu điểm);
  `PUT /classes/:classId/scores {entries: ScoreEntry[]}` (upsert hàng loạt, `value:null` để xoá); `GET /students/:id/scores` → `StudentScoreOverview`
  (mọi môn, 2 học kì, ĐTBmcn, mức học tập theo kì/cả năm, điều chỉnh); `GET /classes/:classId/scores/export.xlsx?semester=`;
  `POST /classes/:classId/scores/import` (xlsx, 1 sheet/môn hoặc sheet tổng); `GET /classes/:classId/scores/import-template.xlsx?semester=`.
- **Retests**: `GET /classes/:classId/retests`; `PUT /classes/:classId/retests {entries[]}`.
- **Conduct**: `GET /classes/:classId/conduct` → mỗi học sinh: HK1, HK2, hè, cả năm (tính), gợi ý; `PUT /classes/:classId/conduct {entries[]}`.
- **Violation types**: `GET /violation-types?classId=`; `POST`; `PUT|DELETE /violation-types/:id`; `POST /violation-types/apply-defaults`.
- **Violations**: `GET /classes/:classId/violations?from=&to=&studentId=&severity=`; `POST /classes/:classId/violations`; `PUT|DELETE /violations/:id`;
  `GET /classes/:classId/discipline/summary?from=&to=` → theo học sinh (số lỗi, điểm trừ, điểm thi đua), theo lỗi, theo tuần.
- **Attendance**: `GET /classes/:classId/attendance?from=&to=`; `PUT /classes/:classId/attendance {date, entries:[{studentId, session, kind|null, reason}]}`;
  `GET /classes/:classId/attendance/summary` (tổng buổi nghỉ/học sinh, còn bao nhiêu đến 45).
- **Commendations**: `GET /classes/:classId/commendations`; `POST`; `PUT|DELETE /commendations/:id`.
- **Summary**: `GET /classes/:classId/summary?period=hk1|hk2|year` → `ClassSummary` (mỗi học sinh: ĐTB từng môn, mức học tập thô/điều chỉnh,
  rèn luyện, danh hiệu, trạng thái lên lớp, nghỉ học, vi phạm; thống kê phân bố); `GET /classes/:classId/summary/export.xlsx?period=`;
  `GET /students/:id/report?period=` → `StudentReport` (phiếu liên lạc).
- **Alerts**: `GET /classes/:classId/alerts?includeDismissed=` → `Alert[]`; `POST /alerts/dismiss {key, note?}`; `DELETE /alerts/dismiss/:key`.
- **Messages**: `GET /classes/:classId/messages?status=&studentId=`; `POST /messages/preview {templateKey|body, studentId, params?}` → `{ body, recipients[] }`;
  `POST /messages/send {studentIds[], templateKey|body, params?, channel?, relatedType?, relatedId?}` → `{ results: SendResult[] }`;
  `POST /messages/:id/mark-sent`; `POST /messages/:id/retry`; `GET|PUT /message-templates`, `POST /message-templates/reset-defaults`.
- **Zalo**: `GET /zalo/status`; `PUT /zalo/config`; `GET /zalo/oauth/url`; `GET /zalo/oauth/callback?code=&state=`; `POST /zalo/refresh`;
  `POST /zalo/followers/sync`; `GET /zalo/followers`; `PUT /zalo/followers/:userId/match {guardianId|null}`; `POST /zalo/webhook`;
  `GET /zalo/zns/templates`; `POST /zalo/test-send {phone|userId, body}`.
- **Settings**: `GET /settings`; `PUT /settings` (một phần); `PUT /settings/password {current?, next}`.
- **Dashboard**: `GET /classes/:classId/dashboard` → số liệu nhanh (sĩ số, cảnh báo theo mức, vi phạm tuần này, nghỉ hôm nay, thi đua tuần, tin nhắn chờ gửi).

## 5. Giao diện (SPA, tiếng Việt, responsive, in được)

| Route | Trang |
|---|---|
| `/dang-nhap` | Đăng nhập (chỉ khi đặt mật khẩu) |
| `/` | Tổng quan: thẻ số liệu, cảnh báo mới, vi phạm gần đây, thi đua tuần, việc cần làm |
| `/hoc-sinh`, `/hoc-sinh/:id` | Danh sách (tìm kiếm, import/export Excel), hồ sơ (thông tin, phụ huynh, điểm, vi phạm, chuyên cần, tin nhắn) |
| `/diem` | Bảng điểm: chọn môn + học kì, lưới nhập điểm (phím mũi tên, dán từ Excel), tô đỏ < 5, ĐTBmhk tự tính; chế độ "Tổng hợp môn" |
| `/vi-pham` | Ghi vi phạm nhanh, danh sách/lọc, biện pháp kỷ luật, danh mục lỗi, bảng thi đua tuần |
| `/chuyen-can` | Điểm danh theo ngày (sáng/chiều), tổng hợp buổi nghỉ, thanh tiến độ 45 buổi |
| `/ren-luyen` | Xếp mức rèn luyện HK1/HK2 (gợi ý từ vi phạm), cả năm tự tính, nhận xét |
| `/tong-hop` | Bảng tổng hợp theo kì/cả năm, biểu đồ phân bố, danh sách khen thưởng/kiểm tra lại, xuất Excel, in phiếu liên lạc |
| `/canh-bao` | Danh sách cảnh báo theo mức/học sinh, đánh dấu đã xử lý, gửi Zalo |
| `/tin-nhan` | Soạn & gửi (chọn HS, mẫu, xem trước), hàng chờ gửi thủ công (deep-link + sao chép), lịch sử, mẫu tin |
| `/cai-dat` | Lớp/năm học, môn học, danh mục lỗi, ngưỡng cảnh báo, thi đua, Zalo (OA/ZNS/thủ công), mật khẩu |

## 6. Module Zalo (`src/server/services/zalo/`)

```ts
interface ZaloProvider {
  readonly channel: 'mock' | 'manual' | 'oa' | 'zns';
  send(input: { to: { phone?: string; zaloUserId?: string; name: string }, body: string, templateKey?: string, params?: Record<string,string> }): Promise<SendResult>;
}
type SendResult = { status: 'sent' | 'failed' | 'manual_pending'; providerMessageId?: string; error?: string; deepLink?: string };
```

- **manual** (mặc định, không cần đăng ký gì): tạo tin ở trạng thái `manual_pending`, kèm `deepLink = https://zalo.me/<sđt>` và nút sao chép nội dung;
  GVCN bấm "Đã gửi" sau khi gửi từ Zalo cá nhân.
- **oa**: Zalo Official Account – OAuth v4 (`https://oauth.zaloapp.com/v4/oa/permission`, đổi code/refresh tại `https://oauth.zaloapp.com/v4/oa/access_token`,
  header `secret_key`), gửi tin tư vấn `POST https://openapi.zalo.me/v3.0/oa/message/cs` (`{recipient:{user_id}, message:{text}}`), cần phụ huynh đã
  quan tâm OA và tương tác trong 48 giờ; tự làm mới access token khi hết hạn; đồng bộ người quan tâm (`/v3.0/oa/user/getlist`, `/v3.0/oa/user/detail`)
  để ghép `zalo_user_id` với phụ huynh theo số điện thoại (hoặc ghép tay).
- **zns**: `POST https://business.openapi.zalo.me/message/template` (`{phone:"84…", template_id, template_data, tracking_id}`) – cần mẫu ZNS đã duyệt;
  ánh xạ tham số mẫu từ `zns_param_map`.
- **mock**: luôn thành công (dùng cho demo/test).
- Mọi lần gửi đều ghi `messages`; lỗi được lưu để thử lại; không bao giờ gửi hàng loạt khi chưa xem trước.

Chi tiết endpoint/mã lỗi được đối chiếu trong `docs/ZALO.md`.

## 7. Bảo mật & dữ liệu cá nhân
- Dữ liệu lưu cục bộ (SQLite). Có thể đặt `APP_PASSWORD` để yêu cầu đăng nhập (cookie phiên ký HMAC, `SESSION_SECRET`).
- Token Zalo lưu trong `settings` (file DB cục bộ); không ghi log token.
- Số điện thoại phụ huynh chỉ dùng để liên lạc; xuất Excel có cảnh báo.

## 8. Kiểm thử
- `src/domain/**/*.test.ts`: bảng ví dụ TT22 (công thức, 4 mức, điều chỉnh, rèn luyện 16 tổ hợp, khen thưởng, lên lớp, làm tròn).
- `tests/api/*.test.ts`: Hono `app.request()` với DB SQLite trong bộ nhớ (`:memory:`), chạy migration thật.
- `tests/e2e/run.ts`: Playwright (đã cài sẵn) chạy build thật, duyệt các trang chính, chụp ảnh `tests/e2e/screenshots/`.
