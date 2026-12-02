#!/bin/bash
# =========================================================
# 母語積木城市採集：建立資料庫、網站帳號與資料表，並驗證結果
#
# 適用：有 SSH 的主機（VPS、雲端主機），需要 mysql 命令列工具。
# 沒有 SSH 的主機請看 README「沒有 SSH 的主機」。
#
# 常見用法：
#   # Ubuntu / Debian 的 root 通常用系統帳號登入，加 sudo、密碼直接按 Enter
#   sudo bash database/install.sh
#
#   # 需要輸入 MySQL root 密碼的主機
#   bash database/install.sh -u root
#
#   # 資料庫在另一台主機（例如雲端 RDS），網站主機的 IP 是 10.0.0.5
#   bash database/install.sh -h db.example.com -u admin --app-host 10.0.0.5
#
#   # 主機控制台已經建好資料庫和帳號，只要建資料表
#   bash database/install.sh -u 控制台建立的帳號 --db 資料庫名稱 --skip-user
#
# 可以重複執行：已存在的資料庫、帳號、資料表與資料都會保留，
# 只會補上缺少的部分（重新執行時會把網站帳號的密碼設為這次輸入的密碼）。
# =========================================================
set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCHEMA="$SCRIPT_DIR/schema.sql"
EXPECTED_TABLES="players task_attempts player_tasks staff stock redemptions rate_limits"

DB_NAME="blocks_events"
APP_USER="blocks"
APP_HOSTS="localhost,127.0.0.1"
APP_PASS="${APP_DB_PASSWORD:-}"
GENERATE_PASS=0
SKIP_USER=0
STOCK=""
ASSUME_YES=0
ADMIN_USER="root"
ADMIN_PASS="${MYSQL_ADMIN_PASSWORD-__ASK__}"
HOST=""
PORT=""
SOCKET=""
MYSQL_BIN="${MYSQL_BIN:-}"
if [ -z "$MYSQL_BIN" ]; then
  # 新版 MariaDB 只有 mariadb 指令
  if command -v mysql >/dev/null 2>&1; then MYSQL_BIN=mysql; else MYSQL_BIN=mariadb; fi
fi

usage() {
  cat <<'EOF'
用法：bash database/install.sh [選項]

連線（用有權限建立資料庫的管理帳號）：
  -u, --admin-user 帳號     管理帳號，預設 root
  -h, --host 主機           MySQL 主機，預設用本機（socket）
  -P, --port 埠號           預設 3306
  -S, --socket 路徑         指定 socket 檔
      管理帳號密碼：執行時詢問；或設定環境變數 MYSQL_ADMIN_PASSWORD

要建立的內容：
  --db 名稱                 資料庫名稱，預設 blocks_events
  --app-user 帳號           網站使用的資料庫帳號，預設 blocks
  --app-host 主機           網站帳號允許從哪裡連線，可用逗號分隔多個
                            預設 localhost,127.0.0.1（網站與資料庫在同一台）
                            資料庫在另一台時填網站主機的 IP，或 '%'（任何地方）
  --app-password 密碼       網站帳號密碼（會留在指令紀錄，建議改用下面兩種）
                            或設定環境變數 APP_DB_PASSWORD；都沒有時會詢問
  --generate-password       自動產生網站帳號密碼，結束時顯示
  --skip-user               不建立網站帳號（主機控制台已建好時使用）
  --stock 數量              設定紀念品總數（不能少於已兌換數量）
  -y, --yes                 不詢問確認

  --help                    顯示說明
EOF
}

die()  { printf '\n✗ %s\n' "$*" >&2; exit 1; }
ok()   { printf '  ✓ %s\n' "$*"; }
warn() { printf '  ! %s\n' "$*"; }
step() { printf '\n▶ %s\n' "$*"; }

need_arg() { [ -n "$2" ] || die "$1 需要一個值"; }

while [ $# -gt 0 ]; do
  case "$1" in
    -u|--admin-user)    need_arg "$1" "$2"; ADMIN_USER="$2"; shift 2 ;;
    -h|--host)          need_arg "$1" "$2"; HOST="$2"; shift 2 ;;
    -P|--port)          need_arg "$1" "$2"; PORT="$2"; shift 2 ;;
    -S|--socket)        need_arg "$1" "$2"; SOCKET="$2"; shift 2 ;;
    --db)               need_arg "$1" "$2"; DB_NAME="$2"; shift 2 ;;
    --app-user)         need_arg "$1" "$2"; APP_USER="$2"; shift 2 ;;
    --app-host)         need_arg "$1" "$2"; APP_HOSTS="$2"; shift 2 ;;
    --app-password)     need_arg "$1" "$2"; APP_PASS="$2"; shift 2 ;;
    --generate-password) GENERATE_PASS=1; shift ;;
    --skip-user)        SKIP_USER=1; shift ;;
    --stock)            need_arg "$1" "$2"; STOCK="$2"; shift 2 ;;
    -y|--yes)           ASSUME_YES=1; shift ;;
    --help)             usage; exit 0 ;;
    *) usage; die "不認得的選項：$1" ;;
  esac
done

# ---------- 檢查輸入 ----------
command -v "$MYSQL_BIN" >/dev/null 2>&1 || die "找不到 mysql 命令列工具。Ubuntu/Debian：sudo apt install mysql-client（或 mariadb-client）"
[ -f "$SCHEMA" ] || die "找不到 $SCHEMA"

[[ "$DB_NAME"  =~ ^[A-Za-z0-9_]{1,64}$ ]]   || die "資料庫名稱只能用英文、數字、底線：$DB_NAME"
[[ "$APP_USER" =~ ^[A-Za-z0-9_.-]{1,32}$ ]] || die "網站帳號只能用英文、數字、_ . -（最多 32 字）：$APP_USER"
[ -z "$PORT" ]  || [[ "$PORT" =~ ^[0-9]+$ ]]  || die "埠號必須是數字：$PORT"
[ -z "$STOCK" ] || [[ "$STOCK" =~ ^[0-9]+$ ]] || die "紀念品數量必須是數字：$STOCK"

IFS=',' read -r -a HOST_LIST <<< "$APP_HOSTS"
for h in "${HOST_LIST[@]}"; do
  [[ "$h" =~ ^[A-Za-z0-9_.%:-]+$ ]] || die "--app-host 格式不正確：$h"
done

is_tty() { [ -t 0 ]; }

ask_secret() { # $1 提示文字 → 輸出到 REPLY_SECRET
  local s
  IFS= read -r -s -p "$1" s; echo >&2
  REPLY_SECRET="$s"
}

if [ "$ADMIN_PASS" = "__ASK__" ]; then
  if is_tty; then
    ask_secret "MySQL 管理帳號「$ADMIN_USER」的密碼（不需要密碼直接按 Enter）："
    ADMIN_PASS="$REPLY_SECRET"
  else
    ADMIN_PASS=""
  fi
fi

if [ "$SKIP_USER" = 0 ] && [ -z "$APP_PASS" ]; then
  if [ "$GENERATE_PASS" = 1 ]; then
    APP_PASS="$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 24)"
  elif is_tty; then
    ask_secret "設定網站帳號「$APP_USER」的密碼（至少 12 字）："; APP_PASS="$REPLY_SECRET"
    ask_secret "再輸入一次："
    [ "$APP_PASS" = "$REPLY_SECRET" ] || die "兩次密碼不一致"
  else
    die "請用環境變數 APP_DB_PASSWORD 或 --generate-password 提供網站帳號密碼"
  fi
fi
if [ "$SKIP_USER" = 0 ] && [ "${#APP_PASS}" -lt 12 ]; then
  die "網站帳號密碼至少 12 個字"
fi

# ---------- 連線設定（密碼寫在暫存檔，不會出現在指令列） ----------
TMPDIR_MLB="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_MLB"' EXIT
chmod 700 "$TMPDIR_MLB"

cnf_escape() { local s="${1//\\/\\\\}"; printf '%s' "${s//\"/\\\"}"; }

write_cnf() { # $1 檔名 $2 帳號 $3 密碼
  {
    echo "[client]"
    echo "user=\"$(cnf_escape "$2")\""
    [ -n "$3" ]      && echo "password=\"$(cnf_escape "$3")\""
    [ -n "$HOST" ]   && echo "host=$HOST"
    [ -n "$PORT" ]   && echo "port=$PORT"
    [ -n "$SOCKET" ] && echo "socket=$SOCKET"
    echo "default-character-set=utf8mb4"
  } > "$1"
  chmod 600 "$1"
}

ADMIN_CNF="$TMPDIR_MLB/admin.cnf"
APP_CNF="$TMPDIR_MLB/app.cnf"
write_cnf "$ADMIN_CNF" "$ADMIN_USER" "$ADMIN_PASS"

# 執行 SQL；錯誤訊息直接顯示
sql_admin() { "$MYSQL_BIN" --defaults-extra-file="$ADMIN_CNF" --batch --skip-column-names "$@"; }
sql_app()   { "$MYSQL_BIN" --defaults-extra-file="$APP_CNF"   --batch --skip-column-names "$@"; }

# 字串常值（單引號），配合下面關閉 NO_BACKSLASH_ESCAPES
sql_str() { local s="${1//\\/\\\\}"; s="${s//\'/\\\'}"; printf "'%s'" "$s"; }
SAFE_MODE="SET SESSION sql_mode = REPLACE(@@SESSION.sql_mode, 'NO_BACKSLASH_ESCAPES', '');"

# ---------- 1. 連線與版本 ----------
step "連線到 MySQL（${HOST:-本機}${PORT:+:$PORT}，帳號 $ADMIN_USER）"
VERSION="$(sql_admin -e 'SELECT VERSION()')" || die "無法連線。請確認帳號密碼；Ubuntu/Debian 的 root 請用 sudo 執行並直接按 Enter。"
ok "伺服器版本 $VERSION"

ver_num="${VERSION%%-*}"
IFS='.' read -r v1 v2 v3 <<< "$ver_num"
v3="${v3%%[^0-9]*}"; v1=${v1:-0}; v2=${v2:-0}; v3=${v3:-0}
ver_int=$(( v1 * 10000 + v2 * 100 + v3 ))
if [[ "$VERSION" == *MariaDB* ]]; then
  [ "$ver_int" -ge 100200 ] || die "MariaDB 版本需 10.2 以上（目前 $ver_num）"
else
  [ "$ver_int" -ge 50708 ] || die "MySQL 版本需 5.7.8 以上（目前 $ver_num）"
fi

# ---------- 確認 ----------
echo
echo "即將執行："
echo "  • 建立資料庫 $DB_NAME（utf8mb4，已存在則保留）"
if [ "$SKIP_USER" = 0 ]; then
  for h in "${HOST_LIST[@]}"; do echo "  • 建立網站帳號 '$APP_USER'@'$h'，權限只有 SELECT / INSERT / UPDATE / DELETE"; done
fi
echo "  • 建立 7 個資料表（已存在則保留，資料不會刪除）"
[ -n "$STOCK" ] && echo "  • 紀念品總數設為 $STOCK"
if [ "$ASSUME_YES" = 0 ] && is_tty; then
  read -r -p "繼續？[y/N] " ans
  [[ "$ans" =~ ^[Yy] ]] || die "已取消"
fi

# ---------- 2. 資料庫 ----------
step "建立資料庫"
sql_admin -e "CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;" \
  || die "建立資料庫失敗。管理帳號可能沒有 CREATE 權限；若主機控制台已建好資料庫，請加 --skip-user 並用控制台的帳號執行。"
DB_CHARSET="$(sql_admin -e "SELECT DEFAULT_CHARACTER_SET_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = $(sql_str "$DB_NAME")")"
[ -n "$DB_CHARSET" ] || die "找不到資料庫 $DB_NAME"
if [ "$DB_CHARSET" = "utf8mb4" ]; then ok "資料庫 $DB_NAME（utf8mb4）"
else
  warn "資料庫 $DB_NAME 的預設字元集是 $DB_CHARSET，正在改為 utf8mb4"
  sql_admin -e "ALTER DATABASE \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
  ok "已改為 utf8mb4（資料表本身都指定 utf8mb4，不受影響）"
fi

# ---------- 3. 網站帳號 ----------
if [ "$SKIP_USER" = 0 ]; then
  step "建立網站帳號"
  for h in "${HOST_LIST[@]}"; do
    acct="$(sql_str "$APP_USER")@$(sql_str "$h")"
    sql_admin -e "$SAFE_MODE
      CREATE USER IF NOT EXISTS $acct IDENTIFIED BY $(sql_str "$APP_PASS");
      ALTER USER $acct IDENTIFIED BY $(sql_str "$APP_PASS");
      GRANT SELECT, INSERT, UPDATE, DELETE ON \`$DB_NAME\`.* TO $acct;" \
      || die "建立帳號 '$APP_USER'@'$h' 失敗（可能密碼不符合主機的密碼強度規則，或管理帳號沒有 CREATE USER / GRANT 權限）"
    ok "'$APP_USER'@'$h'"
  done
else
  step "略過建立網站帳號（--skip-user）"
fi

# ---------- 4. 資料表 ----------
step "建立資料表"
sql_admin "$DB_NAME" < "$SCHEMA" || die "匯入 schema.sql 失敗"
ok "已執行 database/schema.sql"

if [ -n "$STOCK" ]; then
  REDEEMED="$(sql_admin "$DB_NAME" -e 'SELECT redeemed FROM stock WHERE id = 1')"
  [ "$STOCK" -ge "${REDEEMED:-0}" ] || die "紀念品總數 $STOCK 不能少於已兌換的 $REDEEMED 份"
  sql_admin "$DB_NAME" -e "UPDATE stock SET total = $STOCK WHERE id = 1"
  ok "紀念品總數 $STOCK"
fi

# ---------- 5. 驗證 ----------
step "驗證"
FAILED=0
TABLE_INFO="$(sql_admin -e "SELECT TABLE_NAME, ENGINE, TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA = $(sql_str "$DB_NAME")")"
for t in $EXPECTED_TABLES; do
  line="$(printf '%s\n' "$TABLE_INFO" | awk -v t="$t" '$1 == t')"
  if [ -z "$line" ]; then
    printf '  ✗ 缺少資料表 %s\n' "$t"; FAILED=1; continue
  fi
  engine="$(echo "$line" | awk '{print $2}')"; coll="$(echo "$line" | awk '{print $3}')"
  if [ "$engine" != "InnoDB" ] || [[ "$coll" != utf8mb4_* ]]; then
    printf '  ✗ 資料表 %s 的格式不對（%s / %s，應為 InnoDB / utf8mb4）\n' "$t" "$engine" "$coll"; FAILED=1
  else
    ok "資料表 $t"
  fi
done

FK_COUNT="$(sql_admin -e "SELECT COUNT(*) FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = $(sql_str "$DB_NAME")")"
if [ "$FK_COUNT" -ge 4 ]; then ok "外鍵 $FK_COUNT 個"; else printf '  ✗ 外鍵只有 %s 個（應為 4 個）\n' "$FK_COUNT"; FAILED=1; fi

STOCK_ROW="$(sql_admin "$DB_NAME" -e 'SELECT total, redeemed FROM stock WHERE id = 1')"
if [ -n "$STOCK_ROW" ]; then
  ok "紀念品庫存：總數 $(echo "$STOCK_ROW" | awk '{print $1}')、已兌換 $(echo "$STOCK_ROW" | awk '{print $2}')"
else
  echo "  ✗ stock 資料表沒有 id = 1 的資料"; FAILED=1
fi

ADMIN_COUNT="$(sql_admin "$DB_NAME" -e "SELECT COUNT(*) FROM staff WHERE role = 'admin' AND is_active = 1")"

# 用網站帳號實際登入，在交易中測試讀寫後復原，確認權限足夠
APP_TESTED=0
if [ "$SKIP_USER" = 0 ]; then
  # 這台機器連到 MySQL 時，MySQL 看到的來源是否符合網站帳號允許的主機
  can_test=0
  for h in "${HOST_LIST[@]}"; do
    case "$h" in
      %) can_test=1 ;;
      localhost) case "$HOST" in ""|localhost|127.0.0.1|::1) can_test=1 ;; esac ;;
      127.0.0.1|::1) case "$HOST" in 127.0.0.1|::1) can_test=1 ;; esac ;;
    esac
  done
  if [ "$can_test" = 1 ]; then
    write_cnf "$APP_CNF" "$APP_USER" "$APP_PASS"
    if sql_app "$DB_NAME" -e "
        SET time_zone = '+08:00';
        START TRANSACTION;
        SELECT id FROM stock WHERE id = 1 FOR UPDATE;
        INSERT INTO rate_limits (bucket, hits, window_start) VALUES ('__install_check__', 1, NOW());
        UPDATE rate_limits SET hits = hits + 1 WHERE bucket = '__install_check__';
        DELETE FROM rate_limits WHERE bucket = '__install_check__';
        ROLLBACK;" >/dev/null; then
      ok "網站帳號 $APP_USER 可以登入並讀寫資料"
      APP_TESTED=1
    else
      echo "  ✗ 網站帳號 $APP_USER 無法登入或權限不足"; FAILED=1
    fi
  else
    warn "網站帳號只允許從 $APP_HOSTS 連線，無法從這台測試登入；請到網站主機執行 php api/tools/check_db.php"
  fi
fi

[ "$FAILED" = 0 ] || die "驗證未通過，請依上面的 ✗ 項目處理後重新執行（可以重複執行）"

# ---------- 完成 ----------
echo
echo "✓ 資料庫建立完成"
echo
echo "接下來在 api/config.php 填入："
cfg_host="${HOST:-localhost}"
[ "$cfg_host" = "localhost" ] && [ -z "$SOCKET" ] && cfg_host="localhost   （或 127.0.0.1，兩種帳號都已建立）"
[ "$SKIP_USER" = 1 ] && cfg_host="${HOST:-localhost}"
echo "  'host' => $cfg_host"
echo "  'port' => ${PORT:-3306}"
echo "  'name' => $DB_NAME"
if [ "$SKIP_USER" = 0 ]; then
  echo "  'user' => $APP_USER"
  if [ "$GENERATE_PASS" = 1 ]; then
    echo "  'pass' => $APP_PASS      ← 自動產生的密碼，只顯示這一次"
  else
    echo "  'pass' => （剛才設定的網站帳號密碼）"
  fi
fi
echo
echo "然後執行 php api/tools/check_db.php 確認網站可以連上資料庫。"
if [ "${ADMIN_COUNT:-0}" = 0 ]; then
  echo "最後建立第一個管理員：php api/tools/create_admin.php admin \"管理員\"（或用 setup_key 從 /admin/ 頁面建立）"
fi
