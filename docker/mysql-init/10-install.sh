#!/bin/bash
# =========================================================
# Docker MySQL 第一次啟動（資料卷是空的）時自動執行。
# 呼叫和正式主機相同的 database/install.sh 建立資料庫、帳號與資料表。
# 網站容器從另一台容器連線，所以帳號主機設為 '%'。
# =========================================================
set -eo pipefail

APP_DB_PASSWORD="$DB_PASSWORD" \
MYSQL_ADMIN_PASSWORD="$MYSQL_ROOT_PASSWORD" \
bash /database/install.sh \
  --socket "${SOCKET:-/var/run/mysqld/mysqld.sock}" \
  --admin-user root \
  --db "${DB_NAME:-blocks_events}" \
  --app-user "${DB_USER:-blocks}" \
  --app-host '%' \
  --stock "${STOCK_TOTAL:-250}" \
  --yes
