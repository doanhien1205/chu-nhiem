#!/usr/bin/env bash
# =============================================================================
# Sổ chủ nhiệm – cài đặt / cập nhật tự động trên VPS (Ubuntu/Debian)
#
#   curl -fsSL https://raw.githubusercontent.com/doanhien1205/chu-nhiem/main/deploy/install.sh \
#     | sudo bash -s -- --domain sochunhiem.truong.edu.vn
#
# Chạy lại lệnh trên bất cứ lúc nào để CẬP NHẬT lên bản mới nhất (dữ liệu và mật khẩu được giữ nguyên).
#
# Tuỳ chọn:
#   --domain TEN_MIEN     tên miền đã trỏ về VPS → bật HTTPS tự động (Let's Encrypt). Bỏ trống: chạy HTTP ở cổng 3000.
#   --password MAT_KHAU   mật khẩu đăng nhập GVCN (mặc định: tự sinh, in ra cuối quá trình cài)
#   --dir THU_MUC         thư mục cài đặt (mặc định /opt/chu-nhiem)
#   --branch NHANH        nhánh git (mặc định main)
#   --no-backup           không tạo lịch sao lưu hằng ngày
#   --yes                 không hỏi lại
# =============================================================================
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/doanhien1205/chu-nhiem.git}"
INSTALL_DIR="/opt/chu-nhiem"
BRANCH="main"
DOMAIN=""
PASSWORD=""
BACKUP=1
ASSUME_YES=0
BACKUP_DIR="/var/backups/chu-nhiem"

c_ok=$'\033[1;32m'; c_info=$'\033[1;34m'; c_warn=$'\033[1;33m'; c_err=$'\033[1;31m'; c_off=$'\033[0m'
info() { printf '%s▶%s %s\n' "$c_info" "$c_off" "$*"; }
ok()   { printf '%s✓%s %s\n' "$c_ok" "$c_off" "$*"; }
warn() { printf '%s!%s %s\n' "$c_warn" "$c_off" "$*" >&2; }
die()  { printf '%s✗ %s%s\n' "$c_err" "$*" "$c_off" >&2; exit 1; }

usage() {
  cat <<'HELP'
Sổ chủ nhiệm – cài đặt / cập nhật tự động trên VPS (Ubuntu/Debian)
  --domain TEN_MIEN     tên miền đã trỏ về VPS → bật HTTPS tự động
  --password MAT_KHAU   mật khẩu đăng nhập GVCN (mặc định: tự sinh)
  --dir THU_MUC         thư mục cài đặt (mặc định /opt/chu-nhiem)
  --branch NHANH        nhánh git (mặc định main)
  --no-backup           không tạo lịch sao lưu hằng ngày
  --yes                 không hỏi lại
HELP
  exit 0
}

while [ $# -gt 0 ]; do
  case "$1" in
    --domain)   DOMAIN="${2:-}"; shift 2 ;;
    --password) PASSWORD="${2:-}"; shift 2 ;;
    --dir)      INSTALL_DIR="${2:-}"; shift 2 ;;
    --branch)   BRANCH="${2:-}"; shift 2 ;;
    --no-backup) BACKUP=0; shift ;;
    --yes|-y)   ASSUME_YES=1; shift ;;
    -h|--help)  usage ;;
    *) die "Tuỳ chọn không hợp lệ: $1 (xem --help)" ;;
  esac
done

# Đọc câu trả lời từ bàn phím kể cả khi script được chạy qua "curl | bash"
ask() {
  local prompt="$1" var
  if [ "$ASSUME_YES" = 1 ] || [ ! -r /dev/tty ]; then echo ""; return; fi
  read -r -p "$prompt" var < /dev/tty || true
  echo "$var"
}

# ---------- Kiểm tra môi trường ----------
[ "$(id -u)" -eq 0 ] || die "Cần chạy với quyền root: thêm 'sudo' trước lệnh."
[ -r /etc/os-release ] && . /etc/os-release
case "${ID:-}${ID_LIKE:-}" in
  *ubuntu*|*debian*) ;;
  *) warn "Script được thử trên Ubuntu/Debian; hệ điều hành '${PRETTY_NAME:-không rõ}' có thể cần cài Docker thủ công." ;;
esac

if [ -n "$DOMAIN" ]; then
  [[ "$DOMAIN" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$ ]] || die "Tên miền không hợp lệ: $DOMAIN"
fi

UPDATE=0
if [ -f "$INSTALL_DIR/.env" ]; then
  UPDATE=1
  [ -z "$DOMAIN" ] && DOMAIN="$(grep -E '^DOMAIN=' "$INSTALL_DIR/.env" | tail -1 | cut -d= -f2- || true)"
fi

if [ "$UPDATE" = 0 ] && [ -z "$DOMAIN" ]; then
  DOMAIN="$(ask "Tên miền đã trỏ về VPS này (Enter để bỏ qua, chạy HTTP cổng 3000): ")"
fi

echo
info "Thư mục cài đặt: $INSTALL_DIR"
info "Chế độ: $([ "$UPDATE" = 1 ] && echo 'CẬP NHẬT (giữ dữ liệu và cấu hình)' || echo 'CÀI MỚI')"
[ -n "$DOMAIN" ] && info "Tên miền: https://$DOMAIN" || info "Không có tên miền: http://<IP-VPS>:3000"
echo

# ---------- Docker ----------
if ! command -v docker >/dev/null 2>&1; then
  info "Cài Docker…"
  command -v curl >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq curl ca-certificates; }
  curl -fsSL https://get.docker.com | sh
fi
docker compose version >/dev/null 2>&1 || die "Không tìm thấy 'docker compose' (Docker Compose v2)."
systemctl enable --now docker >/dev/null 2>&1 || true
ok "Docker $(docker --version | awk '{print $3}' | tr -d ,)"

command -v git >/dev/null 2>&1 || { info "Cài git…"; apt-get update -qq && apt-get install -y -qq git; }
command -v openssl >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq openssl; }

# ---------- Mã nguồn ----------
if [ -d "$INSTALL_DIR/.git" ]; then
  info "Tải bản mới nhất ($BRANCH)…"
  git -C "$INSTALL_DIR" fetch -q origin "$BRANCH"
  git -C "$INSTALL_DIR" checkout -q "$BRANCH"
  git -C "$INSTALL_DIR" reset -q --hard "origin/$BRANCH"
else
  [ -e "$INSTALL_DIR" ] && [ -n "$(ls -A "$INSTALL_DIR" 2>/dev/null)" ] && die "$INSTALL_DIR đã tồn tại và không phải bản cài Sổ chủ nhiệm."
  info "Tải mã nguồn…"
  git clone -q --branch "$BRANCH" "$REPO_URL" "$INSTALL_DIR"
fi
cd "$INSTALL_DIR"
ok "Mã nguồn: $(git log -1 --format='%h – %s' | cut -c1-70)"

# ---------- Cấu hình .env (giữ giá trị cũ khi cập nhật) ----------
set_env() { # set_env KEY VALUE  – thay dòng KEY=… hoặc thêm mới
  local key="$1" val="$2" esc
  esc=$(printf '%s' "$val" | sed -e 's/[\/&|]/\\&/g')
  if grep -q "^${key}=" .env; then sed -i "s|^${key}=.*|${key}=${esc}|" .env; else printf '%s=%s\n' "$key" "$val" >> .env; fi
}
get_env() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- || true; }

GENERATED_PASSWORD=""
if [ "$UPDATE" = 0 ]; then
  cp .env.example .env
  if [ -z "$PASSWORD" ]; then PASSWORD="$(openssl rand -base64 18 | tr -dc 'A-Za-z0-9' | cut -c1-14)"; GENERATED_PASSWORD="$PASSWORD"; fi
  set_env APP_PASSWORD "$PASSWORD"
  set_env SESSION_SECRET "$(openssl rand -hex 32)"
else
  [ -n "$PASSWORD" ] && set_env APP_PASSWORD "$PASSWORD"
  [ -z "$(get_env SESSION_SECRET)" ] && set_env SESSION_SECRET "$(openssl rand -hex 32)"
fi
if [ -n "$DOMAIN" ]; then
  set_env DOMAIN "$DOMAIN"
  set_env PUBLIC_BASE_URL "https://$DOMAIN"
elif [ "$UPDATE" = 0 ]; then
  IP="$(curl -fsS -4 --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
  set_env PUBLIC_BASE_URL "http://${IP:-localhost}:3000"
fi
chmod 600 .env
ok "Cấu hình: $INSTALL_DIR/.env"

# Không có tên miền: mở cổng 3000 ra ngoài thay vì chỉ 127.0.0.1
if [ -z "$DOMAIN" ]; then
  cat > docker-compose.override.yml <<'YML'
services:
  app:
    ports: !override
      - "3000:3000"
YML
else
  rm -f docker-compose.override.yml
fi

# ---------- Tường lửa ----------
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  if [ -n "$DOMAIN" ]; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; else ufw allow 3000/tcp >/dev/null; fi
  ok "Đã mở cổng trên ufw"
fi

# ---------- Build & chạy ----------
PROFILE=()
[ -n "$DOMAIN" ] && PROFILE=(--profile https)
info "Build và khởi động (lần đầu mất 3–6 phút)…"
docker compose "${PROFILE[@]}" up -d --build --remove-orphans

info "Chờ ứng dụng sẵn sàng…"
for i in $(seq 1 60); do
  if docker compose exec -T app node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    ok "Ứng dụng đang chạy"; break
  fi
  [ "$i" = 60 ] && { docker compose logs --tail 40 app >&2; die "Ứng dụng không khởi động được (log ở trên)."; }
  sleep 2
done
docker image prune -f >/dev/null 2>&1 || true

# ---------- Sao lưu hằng ngày ----------
if [ "$BACKUP" = 1 ]; then
  mkdir -p "$BACKUP_DIR"
  cat > /etc/cron.d/chu-nhiem-backup <<CRON
# Sao lưu CSDL Sổ chủ nhiệm lúc 02:15 hằng ngày, giữ 30 bản gần nhất
15 2 * * * root cd $INSTALL_DIR && ./deploy/backup.sh $BACKUP_DIR >/dev/null 2>&1 && ls -1t $BACKUP_DIR/chu-nhiem-*.db 2>/dev/null | tail -n +31 | xargs -r rm -f
CRON
  chmod 644 /etc/cron.d/chu-nhiem-backup
  ok "Sao lưu hằng ngày → $BACKUP_DIR (giữ 30 bản)"
fi

# ---------- Kết quả ----------
URL="$(get_env PUBLIC_BASE_URL)"
echo
printf '%s══════════════════════════════════════════════════════%s\n' "$c_ok" "$c_off"
printf '%s  Sổ chủ nhiệm đã %s%s\n' "$c_ok" "$([ "$UPDATE" = 1 ] && echo 'được cập nhật' || echo 'cài xong')" "$c_off"
printf '%s══════════════════════════════════════════════════════%s\n' "$c_ok" "$c_off"
echo "  Địa chỉ:     $URL"
[ -n "$DOMAIN" ] && echo "               (chứng chỉ HTTPS được cấp tự động trong 1–2 phút đầu)"
if [ -n "$GENERATED_PASSWORD" ]; then
  echo "  Mật khẩu:    $GENERATED_PASSWORD   ← ghi lại ngay, chỉ hiện một lần"
elif [ "$UPDATE" = 0 ]; then
  echo "  Mật khẩu:    (mật khẩu bạn đã nhập)"
fi
echo "  Cổng PH:     $URL/phu-huynh   (bật trong Cài đặt → Cổng phụ huynh)"
echo "  Cấu hình:    $INSTALL_DIR/.env"
echo "  Cập nhật:    chạy lại đúng lệnh cài đặt"
echo "  Xem log:     cd $INSTALL_DIR && docker compose logs -f app"
echo
