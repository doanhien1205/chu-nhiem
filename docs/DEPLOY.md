# Triển khai Sổ chủ nhiệm lên máy chủ của trường

Ứng dụng là **một tiến trình Node.js** phục vụ cả API và giao diện trên cổng 3000, dữ liệu nằm trong **một file SQLite**.
Máy chủ tối thiểu: 1 vCPU, 1 GB RAM, 5 GB ổ đĩa, Ubuntu 22.04/24.04 (hoặc bất kỳ máy có Docker).

## Cách nhanh nhất – một lệnh

Trên VPS Ubuntu/Debian mới (đã trỏ tên miền về IP của VPS, mở cổng 80 và 443):

```bash
curl -fsSL https://raw.githubusercontent.com/doanhien1205/chu-nhiem/main/deploy/install.sh \
  | sudo bash -s -- --domain sochunhiem.truong.edu.vn
```

Script tự cài Docker, tải mã nguồn vào `/opt/chu-nhiem`, sinh mật khẩu và khoá phiên, bật HTTPS (Let's Encrypt),
mở cổng trên ufw và đặt lịch sao lưu hằng ngày vào `/var/backups/chu-nhiem` (giữ 30 bản). Cuối quá trình, mật khẩu đăng nhập
được in ra **một lần** – hãy ghi lại. Không có tên miền: bỏ `--domain`, ứng dụng chạy ở `http://<IP>:3000` (chỉ nên dùng để thử).

Chạy lại đúng lệnh trên để **cập nhật** lên bản mới nhất; dữ liệu, mật khẩu và cấu hình được giữ nguyên.
Tuỳ chọn khác: `--password`, `--dir`, `--no-backup`, `--help`.

## Cách 1 – Docker (thủ công)

```bash
git clone https://github.com/doanhien1205/chu-nhiem.git && cd chu-nhiem
cp .env.example .env
nano .env   # bắt buộc: APP_PASSWORD, SESSION_SECRET (chuỗi ngẫu nhiên dài), PUBLIC_BASE_URL=https://ten-mien-cua-truong
docker compose up -d --build              # chỉ mở ở 127.0.0.1:3000
```

Có tên miền (ví dụ `sochunhiem.thcs-nguyendu.edu.vn`) đã trỏ DNS về máy chủ → bật HTTPS tự động bằng Caddy:

```bash
echo "DOMAIN=sochunhiem.thcs-nguyendu.edu.vn" >> .env
docker compose --profile https up -d
```

Tạo `SESSION_SECRET`: `openssl rand -hex 32`. Lần đầu mở trang, ứng dụng yêu cầu tạo lớp; hoặc nạp dữ liệu mẫu để thử:
`docker compose exec app node_modules/.bin/tsx src/server/db/seed.ts` (không làm trên dữ liệu thật).

Cập nhật phiên bản: `git pull && docker compose up -d --build` (migration CSDL tự chạy khi khởi động).

## Cách 2 – Chạy trực tiếp bằng Node 22 (không Docker)

```bash
npm ci && npm run build
cp .env.example .env && nano .env
NODE_ENV=production npm start            # nên chạy dưới systemd hoặc pm2 để tự khởi động lại
```

Đặt Nginx/Caddy phía trước để có HTTPS, chuyển tiếp tới `127.0.0.1:3000`.

## Sao lưu

Dữ liệu nằm trong volume `chu-nhiem-data` (file `/data/chu-nhiem.db`). Sao lưu an toàn khi đang chạy:

```bash
./deploy/backup.sh /duong-dan/sao-luu      # nên chạy hằng ngày bằng cron, giữ bản sao ở máy khác
```

## Bảo mật – bắt buộc trước khi cho phụ huynh dùng

- Luôn đặt `APP_PASSWORD` và chỉ mở ra Internet qua **HTTPS** (cookie đăng nhập dùng cờ `secure` khi `PUBLIC_BASE_URL` là https).
- Cổng phụ huynh (`/phu-huynh`) tắt mặc định; GVCN bật trong Cài đặt → Cổng phụ huynh.
- Dữ liệu có SĐT phụ huynh và kết quả học tập của trẻ em (Luật Bảo vệ dữ liệu cá nhân 2025): máy chủ nên đặt tại Việt Nam,
  giới hạn người có quyền truy cập máy chủ, mã hoá bản sao lưu.
- Zalo OA: webhook `https://<tên-miền>/api/zalo/webhook`, OAuth redirect `https://<tên-miền>/api/zalo/oauth/callback`.
- Thiết bị IoT gửi dữ liệu tới `https://<tên-miền>/api/iot/*` bằng mã thiết bị; xoá các thiết bị demo nếu đã nạp dữ liệu mẫu.

## Lưu ý

Ứng dụng hiện dành cho **một GVCN** (một mật khẩu, nhiều lớp). Nhiều giáo viên trong trường nên chạy mỗi người một bản
(mỗi bản một thư mục/cổng/tên miền con), hoặc chờ bản hỗ trợ nhiều tài khoản.
