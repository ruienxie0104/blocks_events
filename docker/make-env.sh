#!/bin/bash
# 產生 Docker 開發環境用的 .env（隨機密碼與密鑰）。已有 .env 時不會覆蓋。
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  echo ".env 已存在，不覆蓋。要重新產生請先刪除 .env（若資料庫已建立，也要 docker compose down -v 清空）。"
  exit 0
fi

rand() { LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c "$1"; }

sed \
  -e "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=$(rand 24)|" \
  -e "s|^DB_PASSWORD=.*|DB_PASSWORD=$(rand 24)|" \
  -e "s|^APP_SECRET=.*|APP_SECRET=$(rand 64)|" \
  -e "s|^SETUP_KEY=.*|SETUP_KEY=$(rand 16)|" \
  .env.example > .env
chmod 600 .env
echo "已產生 .env。後台第一次建立管理員時需要的設定金鑰（SETUP_KEY）在 .env 裡。"
