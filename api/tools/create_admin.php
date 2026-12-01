<?php
/* =========================================================
 * 命令列建立後台帳號（有 SSH 的主機適用）
 *   php api/tools/create_admin.php 帳號 "顯示名稱" [admin|staff]
 * 會要求輸入密碼（不會顯示在畫面上）。
 * 沒有 SSH 的主機，請改用 config.php 的 setup_key + /admin/ 頁面建立第一個管理員。
 * ========================================================= */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$_SERVER['REQUEST_METHOD'] = 'CLI';
require dirname(__DIR__) . '/lib/bootstrap.php';
set_exception_handler(null);

[$self, $username, $display, $role] = array_pad($argv, 4, null);
if (!$username || !$display) {
    fwrite(STDERR, "用法：php api/tools/create_admin.php 帳號 \"顯示名稱\" [admin|staff]\n");
    exit(1);
}
$role = $role === 'staff' ? 'staff' : 'admin';
if (!preg_match('/^[A-Za-z0-9_.\-]{3,30}$/', $username)) { fwrite(STDERR, "帳號需為 3–30 個英文、數字或 _ . -\n"); exit(1); }

function ask(string $prompt): string
{
    fwrite(STDOUT, $prompt);
    $tty = stream_isatty(STDIN);
    if ($tty) shell_exec('stty -echo');
    $line = trim((string)fgets(STDIN));
    if ($tty) { shell_exec('stty echo'); fwrite(STDOUT, "\n"); }
    return $line;
}

$pw = ask('密碼（至少 8 個字）：');
if (mb_strlen($pw) < 8) { fwrite(STDERR, "密碼太短\n"); exit(1); }
if (stream_isatty(STDIN) && ask('再輸入一次：') !== $pw) { fwrite(STDERR, "兩次密碼不一致\n"); exit(1); }

try {
    q("INSERT INTO staff (username, display_name, password_hash, role) VALUES (?, ?, ?, ?)",
      [$username, $display, password_hash($pw, PASSWORD_DEFAULT), $role]);
} catch (PDOException $e) {
    fwrite(STDERR, $e->getCode() === '23000' ? "這個帳號已經存在\n" : $e->getMessage() . "\n");
    exit(1);
}
echo "已建立 {$role} 帳號：{$username}（{$display}）\n";
