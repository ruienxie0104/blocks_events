<?php
/* =========================================================
 * 檢查網站能不能正確使用資料庫（在網站主機上執行）
 *   php api/tools/check_db.php
 * 使用和網站相同的 api/config.php 連線，逐項檢查後顯示 ✓ / ✗。
 * 全部通過時結束代碼為 0。
 * ========================================================= */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$_SERVER['REQUEST_METHOD'] = 'CLI';
require dirname(__DIR__) . '/lib/bootstrap.php';
set_exception_handler(null);

$failed = 0;
function okay(string $m): void { echo "  ✓ {$m}\n"; }
function bad(string $m): void { global $failed; $failed++; echo "  ✗ {$m}\n"; }
function note(string $m): void { echo "  ! {$m}\n"; }

/* 每個資料表必須有的欄位（與 database/schema.sql 一致） */
$expected = [
    'players'       => ['id', 'name', 'contact', 'contact_type', 'gender', 'age_range', 'city', 'redeem_code', 'agreed_at', 'created_at', 'last_seen_at'],
    'task_attempts' => ['id', 'player_id', 'task_id', 'choice', 'is_correct', 'created_at'],
    'player_tasks'  => ['player_id', 'task_id', 'completed_at'],
    'staff'         => ['id', 'username', 'display_name', 'password_hash', 'role', 'is_active', 'last_login_at', 'created_at'],
    'stock'         => ['id', 'total', 'redeemed'],
    'redemptions'   => ['id', 'player_id', 'staff_id', 'redeemed_at'],
    'rate_limits'   => ['bucket', 'hits', 'window_start'],
];

echo "\n▶ 設定\n";
$d = cfg('db');
if (!is_array($d) || empty($d['name'])) { bad('config.php 沒有 db 設定'); exit(1); }
okay(sprintf('設定檔 %s', getenv('MLB_CONFIG') ?: 'api/config.php'));
okay(sprintf('連線目標 %s@%s:%d / %s', $d['user'], $d['host'], (int)($d['port'] ?? 3306), $d['name']));
strlen((string)cfg('app_secret', '')) >= 32 ? okay('app_secret 已設定') : bad('app_secret 需要 32 字以上');
if (cfg('debug')) note('debug 為 true：正式環境請改為 false');
if (!class_exists('PDO') || !in_array('mysql', PDO::getAvailableDrivers(), true)) {
    bad('PHP 沒有安裝 pdo_mysql 擴充功能'); exit(1);
}

echo "\n▶ 連線\n";
try {
    $pdo = db();
} catch (PDOException $e) {
    bad('無法連線：' . $e->getMessage());
    if ((int)$e->getCode() === 1045) {
        note("帳號或密碼錯誤，或帳號不允許從這台主機連線。若 host 是 localhost，可試著改成 127.0.0.1（反之亦然）。");
    } elseif ((int)$e->getCode() === 2002) {
        note('連不到 MySQL：確認 MySQL 有啟動、host / port 正確。host 為 localhost 時 PHP 會用 socket 連線。');
    }
    exit(1);
}
$version = (string)$pdo->query('SELECT VERSION()')->fetchColumn();
okay("已連線，伺服器版本 {$version}");

$charset = (string)$pdo->query("SELECT @@character_set_connection")->fetchColumn();
$charset === 'utf8mb4' ? okay('連線字元集 utf8mb4') : bad("連線字元集是 {$charset}，應為 utf8mb4");

echo "\n▶ 資料表\n";
$tables = [];
foreach (q("SELECT TABLE_NAME AS t, ENGINE AS e, TABLE_COLLATION AS c FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()")->fetchAll() as $r) {
    $tables[$r['t']] = $r;
}
$cols = [];
foreach (q("SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()")->fetchAll() as $r) {
    $cols[$r['t']][] = $r['c'];
}
foreach ($expected as $t => $need) {
    if (!isset($tables[$t])) { bad("缺少資料表 {$t}（請執行 database/install.sh 或匯入 database/schema.sql）"); continue; }
    $missing = array_diff($need, $cols[$t] ?? []);
    if ($missing) { bad("資料表 {$t} 缺少欄位：" . implode(', ', $missing)); continue; }
    if ($tables[$t]['e'] !== 'InnoDB' || strpos((string)$tables[$t]['c'], 'utf8mb4_') !== 0) {
        bad("資料表 {$t} 應為 InnoDB / utf8mb4（目前 {$tables[$t]['e']} / {$tables[$t]['c']}）"); continue;
    }
    okay("資料表 {$t}");
}
if ($failed) { echo "\n✗ 資料表不完整，後面的檢查略過\n"; exit(1); }

$stock = q("SELECT total, redeemed FROM stock WHERE id = 1")->fetch();
$stock ? okay("紀念品庫存：總數 {$stock['total']}、已兌換 {$stock['redeemed']}")
       : bad('stock 資料表沒有 id = 1 的資料（重新匯入 schema.sql 即可補上，不會刪資料）');

echo "\n▶ 權限與時間\n";
try {
    $pdo->beginTransaction();
    q("SELECT id FROM stock WHERE id = 1 FOR UPDATE");
    q("INSERT INTO rate_limits (bucket, hits, window_start) VALUES ('__check_db__', 1, NOW())");
    q("UPDATE rate_limits SET hits = hits + 1 WHERE bucket = '__check_db__'");
    q("DELETE FROM rate_limits WHERE bucket = '__check_db__'");
    $pdo->rollBack();
    okay('可以讀取、新增、修改、刪除資料（測試後已復原）');
} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    bad('資料庫帳號權限不足：' . $e->getMessage() . '（需要 SELECT, INSERT, UPDATE, DELETE）');
}

$dbNow  = strtotime((string)$pdo->query('SELECT NOW()')->fetchColumn());
$phpNow = time();
abs($dbNow - $phpNow) <= 120
    ? okay('資料庫時間與 PHP 時間一致（' . date('Y-m-d H:i', $phpNow) . ' ' . cfg('timezone', 'Asia/Taipei') . '）')
    : bad(sprintf('資料庫時間與 PHP 相差 %d 秒，請確認 config.php 的 timezone 與 db_offset', $dbNow - $phpNow));

echo "\n▶ 後台帳號\n";
$admins = (int)q("SELECT COUNT(*) FROM staff WHERE role = 'admin' AND is_active = 1")->fetchColumn();
if ($admins > 0) {
    okay("已有 {$admins} 個管理員");
    if ((string)cfg('setup_key', '') !== '') note('已有管理員，config.php 的 setup_key 可以改回空字串');
} else {
    note('還沒有管理員：php api/tools/create_admin.php admin "管理員"，或設定 setup_key 後到 /admin/ 建立');
}

echo $failed ? "\n✗ 有 {$failed} 項未通過\n" : "\n✓ 全部通過，網站可以正常使用資料庫\n";
exit($failed ? 1 : 0);
