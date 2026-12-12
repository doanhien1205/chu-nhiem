#!/usr/bin/env bash
# Sao lưu CSDL (an toàn khi app đang chạy): ./deploy/backup.sh [thư-mục-đích]
set -euo pipefail
DEST="${1:-./backups}"
mkdir -p "$DEST"
FILE="chu-nhiem-$(date +%Y%m%d-%H%M%S).db"
docker compose exec -T app node -e "
const D=require('better-sqlite3');const db=new D(process.env.DATABASE_PATH,{readonly:true});
db.backup('/data/$FILE').then(()=>{db.close();console.log('ok')});"
docker compose cp "app:/data/$FILE" "$DEST/$FILE"
docker compose exec -T app rm -f "/data/$FILE"
echo "Đã sao lưu: $DEST/$FILE"
