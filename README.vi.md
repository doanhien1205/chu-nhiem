<div align="center">

<img src="docs/media/icon.png" width="104" alt="Biểu tượng Sổ chủ nhiệm" />

# Sổ chủ nhiệm

[English](README.md) · **Tiếng Việt**

</div>

![Lớp học 3D: mỗi học sinh một nhân vật ngồi đúng chỗ](docs/media/demo.gif)

Ứng dụng web chạy cục bộ (trên máy giáo viên hoặc một máy chủ nhỏ của trường) giúp **giáo viên chủ nhiệm (GVCN) cấp THCS** quản lý lớp theo
**Thông tư 22/2021/TT-BGDĐT** (đánh giá học sinh THCS, THPT) và **Thông tư 19/2025/TT-BGDĐT** (khen thưởng, kỷ luật học sinh):

| Tính năng | Mô tả |
|---|---|
| **Học sinh & phụ huynh** | Hồ sơ học sinh, nhiều phụ huynh/học sinh (SĐT, Zalo), nhập/xuất Excel, miễn môn (GDTC…) |
| **Bảng điểm** | Nhập ĐĐGtx / ĐĐGgk / ĐĐGck theo môn và học kì (số ĐĐGtx tự suy theo số tiết), ĐTBmhk, ĐTBmcn, xếp mức **Tốt/Khá/Đạt/Chưa đạt** (kể cả quy tắc điều chỉnh mức), kiểm tra lại trong hè, nhập/xuất Excel |
| **Vi phạm & kỷ luật** | Danh mục lỗi (cấu hình), mức độ 1/2/3 theo TT19/2025, biện pháp Nhắc nhở / Phê bình / Yêu cầu viết bản tự kiểm điểm (có gợi ý leo thang), hoạt động hỗ trợ, điểm thi đua tuần, khen thưởng |
| **Chuyên cần** | Điểm danh theo ngày (sáng/chiều), có phép/không phép, theo dõi mốc **45 buổi/năm** |
| **Rèn luyện** | Xếp mức rèn luyện từng học kì (có gợi ý từ vi phạm/khen thưởng), tự xét cả năm theo bảng của TT22, rèn luyện lại trong hè |
| **Tổng hợp** | Bảng tổng hợp học kì/cả năm, thống kê, danh hiệu **Học sinh Giỏi / Xuất sắc**, danh sách lên lớp / kiểm tra lại / rèn luyện hè / ở lại, xuất Excel, **in phiếu liên lạc** |
| **Cảnh báo** | Điểm dưới 5 (ngưỡng sửa được), ĐTB môn < 5 hoặc < 3,5, môn nhận xét Chưa đạt, nguy cơ Chưa đạt, nghỉ nhiều (10/20/30/45 buổi), nghỉ không phép, vi phạm lặp lại, vi phạm nặng |
| **Lớp học 3D** | Mô phỏng lớp học bằng Three.js: bàn ghế, bảng, cửa, cửa sổ, mỗi học sinh một nhân vật có tên; phủ trạng thái vắng/cảnh báo/check-in/sinh nhật; xoay, phóng to, 4 góc nhìn. Chế độ 2D kéo-thả để xếp chỗ, 5 cách tự xếp (theo tên, xen kẽ nam nữ, theo tổ, ngẫu nhiên, giữ chỗ khoá), in sơ đồ |
| **Thiết bị IoT & camera** | Khai báo camera (HLS, MJPEG, iframe), cảm biến (nhiệt độ, độ ẩm, tiếng ồn, CO2), đầu đọc thẻ RFID; thiết bị gửi dữ liệu qua `/api/iot/*` bằng mã thiết bị; check-in tự động hoặc thủ công |
| **Quỹ lớp & chi phí** | Khoản thu (quỹ lớp, bảo hiểm, đồng phục…), ghi nhận nộp tiền từng em hoặc hàng loạt, miễn giảm, sổ quỹ thu/chi có số dư luỹ kế, biểu đồ, xuất Excel, văn bản công khai quỹ gửi Zalo |
| **Sổ chủ nhiệm điện tử** | Nhật ký tuần (gợi ý từ số liệu), sinh hoạt lớp, biên bản họp phụ huynh (in được), thông báo lớp (gửi Zalo), duyệt đơn xin phép (tự tạo chuyên cần có phép), sổ đầu bài, ban cán sự và các tổ, nhật ký liên lạc phụ huynh |
| **Dấu vết số** | Mọi thay đổi đều ghi vào nhật ký hoạt động (ai, lúc nào, làm gì); hồ sơ học sinh có dòng thời gian gộp tin nhắn, liên lạc, vi phạm, nghỉ học, nộp tiền, check-in, đổi chỗ |
| **Cổng phụ huynh** | `/phu-huynh`: phụ huynh đăng nhập bằng mã học sinh + SĐT, xem chỗ ngồi 3D của con (bạn khác chỉ hiện chữ cái đầu), điểm, chuyên cần, quỹ, thông báo; gửi đơn xin phép và góp ý. GVCN chọn nội dung chia sẻ trong Cài đặt |
| **Nhắn tin Zalo** | Mẫu tin (điểm thấp, vi phạm, nghỉ học, phiếu liên lạc, khen thưởng…), gửi cho từng phụ huynh qua **Zalo OA**, **ZNS/ZBS** hoặc **thủ công** (sao chép + mở Zalo), nhật ký gửi |

Toàn bộ quy tắc tính điểm/xếp mức được đối chiếu với toàn văn Thông tư – xem `docs/TT22-RULES.md` và thư mục `docs/research/`.

## Cài đặt và chạy

Yêu cầu: Node.js ≥ 20.11 (khuyến nghị 22), npm.

```bash
npm install
cp .env.example .env          # sửa nếu cần (mật khẩu, cổng, Zalo)
npm run db:seed               # (tuỳ chọn) tạo lớp 7A mẫu với 36 học sinh, điểm, vi phạm, nghỉ học
npm run dev                   # API http://localhost:3000 + giao diện http://localhost:5173
```

Triển khai lên VPS của trường bằng **một lệnh** (tự cài Docker, HTTPS, sao lưu hằng ngày; chạy lại để cập nhật):

```bash
curl -fsSL https://raw.githubusercontent.com/doanhien1205/chu-nhiem/main/deploy/install.sh | sudo bash -s -- --domain sochunhiem.truong.edu.vn
```

Chi tiết: `docs/DEPLOY.md`.

Chạy production (một tiến trình phục vụ cả API lẫn giao diện):

```bash
npm run build
npm start                     # http://localhost:3000
```

Dữ liệu nằm trong file SQLite `data/chu-nhiem.db` (sao lưu file này là đủ). Lệnh khác: `npm run db:reset -- --yes` (xoá và seed lại),
`npm run db:seed -- --hk2` (seed đủ cả năm để xem tổng kết), `npm test`, `npm run typecheck`, `npm run e2e` (Playwright).

### Bảo mật
Dữ liệu chứa số điện thoại phụ huynh và kết quả học tập của trẻ em. Hãy đặt `APP_PASSWORD` trong `.env` (hoặc trong Cài đặt → Bảo mật) để yêu cầu đăng nhập,
và chỉ mở ứng dụng ra Internet qua HTTPS. Thông tư 22 (Điều 20) yêu cầu GVCN **thông báo riêng** cho cha mẹ học sinh – ứng dụng luôn gửi tin cá nhân, không gửi nhóm.

## Gửi tin Zalo cho phụ huynh – chọn kênh

| Kênh | Dành cho | Điều kiện |
|---|---|---|
| **Gửi thủ công** (mặc định) | Giáo viên cá nhân | Không cần đăng ký. Ứng dụng soạn tin, sao chép nội dung và mở `https://zalo.me/<SĐT>`; giáo viên bấm "Đã gửi" |
| **Zalo Official Account** | Nhà trường có OA đã xác thực | Ứng dụng tại developers.zalo.me liên kết với OA (gói Tăng trưởng/Toàn diện), phụ huynh đã quan tâm OA và tương tác trong 7 ngày (miễn phí trong 48 giờ). Kết nối bằng OAuth trong Cài đặt → Zalo; webhook `/api/zalo/webhook` để tự ghép phụ huynh |
| **ZNS / ZBS Template** | Nhà trường có tài khoản ZBS | Mẫu tin được Zalo duyệt, gửi theo số điện thoại, có phí mỗi tin |
| **Giả lập** | Dùng thử | Luôn "gửi thành công", không gửi thật |

Zalo cá nhân không có API chính thức; ứng dụng **không** dùng thư viện không chính thức (nguy cơ khoá tài khoản).

## Thiết bị IoT (tuỳ chọn)

Khai báo thiết bị ở trang Sơ đồ lớp → Thiết bị & IoT. Mã thiết bị chỉ hiện một lần khi tạo. Dữ liệu mẫu có sẵn mã demo
`demo-camera-token`, `demo-sensor-token`, `demo-rfid-token`.

```bash
curl -X POST http://localhost:3000/api/iot/telemetry -H "X-Device-Token: demo-sensor-token" \
  -H "Content-Type: application/json" -d '{"metrics":{"temperature":28.5,"humidity":70,"co2":800}}'
curl -X POST http://localhost:3000/api/iot/checkin -H "X-Device-Token: demo-rfid-token" \
  -H "Content-Type: application/json" -d '{"studentCode":"HS001"}'
```

Camera trong lớp cần phát luồng HLS (`.m3u8`) hoặc MJPEG qua HTTP; luồng RTSP phải chuyển đổi trước (ví dụ bằng MediaMTX). Trước khi lắp camera,
nhà trường cần thông báo và có sự đồng ý của phụ huynh theo Luật Bảo vệ dữ liệu cá nhân 2025; ứng dụng không ghi hình, chỉ hiển thị luồng.

## Cấu trúc mã nguồn

```
src/shared/   kiểu dữ liệu, zod schema, hằng số (môn học, danh mục lỗi, mẫu tin) dùng chung client/server
src/domain/   engine TT22: ĐTB, xếp mức, điều chỉnh, rèn luyện, khen thưởng, lên lớp, cảnh báo, thi đua, kỷ luật (có test)
src/server/   Hono API (/api), Drizzle + SQLite, dịch vụ Zalo, Excel, seed
src/client/   React + Vite + Tailwind (SPA tiếng Việt)
tests/        test API (vitest, SQLite in-memory) và e2e (Playwright)
docs/         DESIGN.md, TT22-RULES.md, research/ (đặc tả văn bản pháp quy có nguồn)
```

## Giới hạn và lưu ý
- Thông tư 89/2026/TT-BGDĐT (hiệu lực 01/12/2026) không đổi công thức tính điểm; các nội dung mới (Học bạ số, đề chung của Sở cho lớp 9, kiểm tra trên máy) nằm ngoài phạm vi ứng dụng.
- Điểm thi đua, danh mục lỗi, điểm trừ/cộng là quy ước của từng trường – đều cấu hình được; gợi ý mức rèn luyện chỉ để tham khảo, GVCN quyết định.
- Ứng dụng dành cho một GVCN (một người dùng); không thay thế phần mềm quản lý của Sở/trường (VnEdu, SMAS) – có thể nhập điểm từ Excel xuất ra từ các hệ thống đó.
