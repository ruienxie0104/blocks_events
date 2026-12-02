<?php
/* =========================================================
 * 共用：設定、資料庫、JSON 回應、登入 Cookie、頻率限制
 * 支援 PHP 8.0 以上
 * ========================================================= */
declare(strict_types=1);

define('MLB_API_DIR', dirname(__DIR__));

/* ---------------- 回應 ---------------- */
function send_json($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ok($data = []): void
{
    send_json(['ok' => true] + (is_array($data) ? $data : ['data' => $data]));
}

/** 回傳錯誤並結束。$code 為給前端判斷用的英文代碼，$message 為給人看的中文訊息 */
function fail(int $status, string $code, string $message = ''): void
{
    send_json(['ok' => false, 'error' => $code, 'message' => $message], $status);
}

/* ---------------- 設定 ---------------- */
function cfg(string $key, $default = null)
{
    static $c = null;
    if ($c === null) {
        // 預設讀 api/config.php；Docker 開發環境用環境變數 MLB_CONFIG 指到 docker/config.docker.php
        $file = getenv('MLB_CONFIG') ?: MLB_API_DIR . '/config.php';
        if (!is_file($file)) fail(500, 'not_configured', '伺服器尚未設定（缺少 api/config.php）');
        $c = require $file;
    }
    return array_key_exists($key, $c) ? $c[$key] : $default;
}

function content(): array
{
    static $c = null;
    if ($c === null) $c = require MLB_API_DIR . '/content.php';
    return $c;
}

function task_by_id(int $id): ?array
{
    foreach (content()['tasks'] as $t) if ((int)$t['id'] === $id) return $t;
    return null;
}

/* ---------------- 資料庫 ---------------- */
function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $d = cfg('db');
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $d['host'], (int)($d['port'] ?? 3306), $d['name']);
    $pdo = new PDO($dsn, $d['user'], $d['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec("SET time_zone = " . $pdo->quote((string)cfg('db_offset', '+08:00')));
    return $pdo;
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

/* ---------------- 請求 ---------------- */
function input(): array
{
    static $in = null;
    if ($in === null) {
        $raw = file_get_contents('php://input') ?: '';
        $in = $raw === '' ? [] : json_decode($raw, true);
        if (!is_array($in)) fail(400, 'bad_json', '資料格式錯誤');
    }
    return $in;
}

function str_in(string $key, int $max = 200): string
{
    $v = input()[$key] ?? '';
    if (!is_string($v) && !is_int($v)) return '';
    return mb_substr(trim((string)$v), 0, $max);
}

/** 所有會改變資料的請求都必須是 POST，並帶上自訂標頭（瀏覽器跨站送不出這個標頭，用來防 CSRF） */
function require_post(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail(405, 'method_not_allowed', '請使用 POST');
    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'mlb') fail(403, 'bad_request', '請求來源不正確');
}

function is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') return true;
    return cfg('trust_proxy', false) && strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

function client_ip(): string
{
    if (cfg('trust_proxy', false)) {
        $h = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
        if ($h !== '') return trim(explode(',', $h)[0]);
    }
    return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
}

/* ---------------- 頻率限制 ---------------- */
/** 在 $windowSec 秒內同一個 bucket 超過 $max 次就回 429 */
function rate_limit(string $bucket, int $max, int $windowSec, string $message = '嘗試次數太多，請稍後再試'): void
{
    $key = substr($bucket, 0, 40) . ':' . substr(hash('sha256', $bucket), 0, 32);
    q("INSERT INTO rate_limits (bucket, hits, window_start) VALUES (?, 1, NOW())
       ON DUPLICATE KEY UPDATE
         hits = IF(window_start < NOW() - INTERVAL ? SECOND, 1, hits + 1),
         window_start = IF(window_start < NOW() - INTERVAL ? SECOND, NOW(), window_start)",
      [$key, $windowSec, $windowSec]);
    $hits = (int)q("SELECT hits FROM rate_limits WHERE bucket = ?", [$key])->fetchColumn();
    if ($hits > $max) fail(429, 'too_many_requests', $message);
}

/* ---------------- 登入 Cookie（簽章、無狀態） ----------------
 * 玩家與工作人員各用一個 Cookie。內容為 base64(JSON) + HMAC 簽章，
 * 不依賴 PHP session，避免主機定期清 session 讓玩家被登出。
 */
function secret(): string
{
    $s = (string)cfg('app_secret', '');
    if (strlen($s) < 32) fail(500, 'not_configured', '伺服器尚未設定 app_secret（需 32 字以上）');
    return $s;
}

function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_dec(string $s) { return base64_decode(strtr($s, '-_', '+/'), true); }

function token_make(array $payload): string
{
    $body = b64u(json_encode($payload));
    return $body . '.' . b64u(hash_hmac('sha256', $body, secret(), true));
}

function token_read(string $token): ?array
{
    $parts = explode('.', $token);
    if (count($parts) !== 2) return null;
    $expect = b64u(hash_hmac('sha256', $parts[0], secret(), true));
    if (!hash_equals($expect, $parts[1])) return null;
    $data = json_decode((string)b64u_dec($parts[0]), true);
    if (!is_array($data) || ($data['exp'] ?? 0) < time()) return null;
    return $data;
}

function set_cookie(string $name, string $value, int $ttl): void
{
    setcookie($name, $value, [
        'expires' => $value === '' ? time() - 3600 : time() + $ttl,
        'path' => '/',
        'secure' => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

const PLAYER_COOKIE = 'mlb_player';
const STAFF_COOKIE  = 'mlb_staff';
const PLAYER_TTL = 60 * 60 * 24 * 120; // 玩家：120 天
const STAFF_TTL  = 60 * 60 * 12;       // 工作人員：12 小時

function current_player_id(): ?int
{
    $t = token_read($_COOKIE[PLAYER_COOKIE] ?? '');
    return ($t && ($t['t'] ?? '') === 'p') ? (int)$t['id'] : null;
}

function login_player(int $id): void
{
    set_cookie(PLAYER_COOKIE, token_make(['t' => 'p', 'id' => $id, 'exp' => time() + PLAYER_TTL]), PLAYER_TTL);
}

/** 密碼一改，舊的登入就失效 */
function pw_version(string $hash): string { return substr(hash('sha256', $hash), 0, 12); }

function login_staff(array $s): void
{
    set_cookie(STAFF_COOKIE, token_make([
        't' => 's', 'id' => (int)$s['id'], 'pv' => pw_version($s['password_hash']), 'exp' => time() + STAFF_TTL,
    ]), STAFF_TTL);
}

function current_staff(): ?array
{
    static $cache = false;
    if ($cache !== false) return $cache;
    $cache = null;
    $t = token_read($_COOKIE[STAFF_COOKIE] ?? '');
    if (!$t || ($t['t'] ?? '') !== 's') return null;
    $s = q("SELECT * FROM staff WHERE id = ? AND is_active = 1", [(int)$t['id']])->fetch();
    if (!$s || !hash_equals(pw_version($s['password_hash']), (string)($t['pv'] ?? ''))) return null;
    return $cache = $s;
}

function require_staff(string $role = 'staff'): array
{
    $s = current_staff();
    if (!$s) fail(401, 'staff_login_required', '請先登入後台');
    if ($role === 'admin' && $s['role'] !== 'admin') fail(403, 'forbidden', '此功能限管理員使用');
    return $s;
}

function staff_public(array $s): array
{
    return ['id' => (int)$s['id'], 'username' => $s['username'], 'display_name' => $s['display_name'], 'role' => $s['role']];
}

/* ---------------- 其他小工具 ---------------- */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 去除 I O 0 1 避免混淆

function random_code(): string
{
    $s = '';
    for ($i = 0; $i < 10; $i++) $s .= CODE_ALPHABET[random_int(0, 31)];
    return substr($s, 0, 6) . '-' . substr($s, 6);
}

/** 把掃描或手動輸入的內容整理成 ABCDEF-1234；格式不對回傳 null */
function parse_code(string $raw): ?string
{
    $s = strtoupper(trim($raw));
    if (strpos($s, 'MLB2027:') === 0) $s = substr($s, 8);
    $s = preg_replace('/[^A-Z0-9]/', '', $s);
    return strlen($s) === 10 ? substr($s, 0, 6) . '-' . substr($s, 6) : null;
}

function normalize_contact(string $c): array
{
    $c = trim($c);
    if (strpos($c, '@') !== false) {
        $c = mb_strtolower($c);
        return [$c, filter_var($c, FILTER_VALIDATE_EMAIL) ? 'email' : null];
    }
    $digits = preg_replace('/\D/', '', $c);
    return [$digits, preg_match('/^09\d{8}$/', $digits) ? 'phone' : null];
}

function mask_contact(string $c): string
{
    if (strpos($c, '@') !== false) {
        [$u, $d] = explode('@', $c, 2);
        return mb_substr($u, 0, 1) . str_repeat('*', max(2, mb_strlen($u) - 1)) . '@' . $d;
    }
    return substr($c, 0, 4) . '***' . substr($c, -3);
}

/** 毫秒時間戳（給前端），null 保持 null */
function ms($unix): ?int { return $unix === null ? null : (int)round((float)$unix * 1000); }

/* ---------------- 錯誤處理 ---------------- */
set_exception_handler(function (Throwable $e) {
    error_log('[blocks_events] ' . $e);
    $msg = cfg('debug', false) ? $e->getMessage() : '系統忙碌中，請稍後再試';
    send_json(['ok' => false, 'error' => 'server_error', 'message' => $msg], 500);
});

date_default_timezone_set((string)cfg('timezone', 'Asia/Taipei'));
