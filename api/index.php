<?php
/* =========================================================
 * 母語積木城市採集 API
 * 呼叫方式：api/index.php?action=名稱
 *   GET  讀取資料；POST（JSON body + 標頭 X-Requested-With: mlb）修改資料
 *
 * 玩家端    content, me, login, register, logout, answer, ticket, stock
 * 工作人員  staff_me, setup, staff_login, staff_logout, change_password,
 *          check_code, redeem, undo_redeem, redemptions（核銷頁 /staff/ 使用）
 * 管理員    stats, players, export_players, export_redemptions, staff_list, staff_save
 * ========================================================= */
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';

const GENDERS = ['男', '女', '不透露'];
const AGES = ['12 歲以下', '13 – 18 歲', '19 – 29 歲', '30 – 39 歲', '40 – 49 歲', '50 – 64 歲', '65 歲以上'];
const CITIES = ['臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣',
    '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣', '海外'];

$action = (string)($_GET['action'] ?? '');

switch ($action) {

/* ============================ 玩家端 ============================ */

case 'content': {
    // 關卡內容（不含答案）與遊戲規則
    $c = content();
    $tasks = array_map(function ($t) { unset($t['answer'], $t['explain']); return $t; }, $c['tasks']);
    $stock = q("SELECT total FROM stock WHERE id = 1")->fetch();
    header('Cache-Control: public, max-age=60');
    send_json([
        'ok' => true,
        'rules' => [
            'requiredPoints' => (int)cfg('required_points', 5),
            'wrongCooldownSec' => (int)cfg('wrong_cooldown_sec', 30),
            'prizeTotal' => (int)($stock['total'] ?? 0),
        ],
        'form' => ['genders' => GENDERS, 'ages' => AGES, 'cities' => CITIES],
        'languages' => $c['languages'],
        'tasks' => $tasks,
    ]);
}

case 'me': {
    $id = current_player_id();
    $p = $id ? player_state($id) : null;
    if ($p) q("UPDATE players SET last_seen_at = NOW() WHERE id = ?", [$id]);
    ok(['player' => $p]);
}

case 'login': {
    // 快速登入／進度查詢：只輸入手機號碼，查得到就登入
    require_post();
    rate_limit('plogin:' . client_ip(), 30, 600);
    $phone = normalize_phone(str_in('phone', 30));
    if (!$phone) fail(400, 'invalid_phone', '請填寫正確的手機號碼（09 開頭共 10 碼）');
    $id = q("SELECT id FROM players WHERE phone = ?", [$phone])->fetchColumn();
    if (!$id) ok(['player' => null]);
    login_player((int)$id);
    ok(['player' => player_state((int)$id)]);
}

case 'register': {
    require_post();
    $in = input();
    $phone = normalize_phone(str_in('phone', 30));
    $email = normalize_email(str_in('email', 191));
    $name = str_in('name', 20);
    $gender = str_in('gender', 10);
    $age = str_in('age', 20);
    $city = str_in('city', 20);
    if (!$phone) fail(400, 'invalid_phone', '請填寫正確的手機號碼（09 開頭共 10 碼）');
    if ($email === null) fail(400, 'invalid_email', 'Email 格式不正確（不想填可以留空）');
    if ($name === '') fail(400, 'invalid_name', '請填寫姓名或暱稱');
    if (!in_array($gender, GENDERS, true)) fail(400, 'invalid_gender', '請選擇性別');
    if (!in_array($age, AGES, true)) fail(400, 'invalid_age', '請選擇年齡');
    // 居住縣市：目前報名表沒有這個欄位（依設計稿），有傳才檢查
    if ($city !== '' && !in_array($city, CITIES, true)) fail(400, 'invalid_city', '請選擇居住縣市');
    if (($in['agree'] ?? false) !== true) fail(400, 'not_agreed', '請勾選同意隱私權宣告');

    $existing = q("SELECT id FROM players WHERE phone = ?", [$phone])->fetchColumn();
    if ($existing) {
        login_player((int)$existing);
        ok(['player' => player_state((int)$existing), 'existing' => true]);
    }
    rate_limit('preg:' . client_ip(), 30, 3600, '這個網路報名次數太多，請稍後再試');

    for ($i = 0; ; $i++) {
        try {
            q("INSERT INTO players (name, phone, email, gender, age_range, city, redeem_code, agreed_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, NOW())",
              [$name, $phone, $email === '' ? null : $email, $gender, $age, $city, random_code()]);
            break;
        } catch (PDOException $e) {
            if ($e->getCode() !== '23000' || $i >= 5) throw $e;
            // 同一支手機剛好同時報名 → 直接登入；否則是兌換碼撞號 → 重產一次
            $existing = q("SELECT id FROM players WHERE phone = ?", [$phone])->fetchColumn();
            if ($existing) { login_player((int)$existing); ok(['player' => player_state((int)$existing), 'existing' => true]); }
        }
    }
    $id = (int)db()->lastInsertId();
    login_player($id);
    ok(['player' => player_state($id), 'existing' => false]);
}

case 'logout': {
    require_post();
    set_cookie(PLAYER_COOKIE, '', 0);
    ok();
}

case 'answer': {
    require_post();
    $pid = need_player();
    $tid = (int)(input()['task_id'] ?? 0);
    $choice = (int)(input()['choice'] ?? 0);
    $t = task_by_id($tid);
    if (!$t) fail(404, 'no_such_task', '找不到這個關卡');
    if ($choice < 1 || $choice > count($t['options'])) fail(400, 'invalid_choice', '請選擇一個選項');
    $cd = (int)cfg('wrong_cooldown_sec', 0);

    $pdo = db();
    $pdo->beginTransaction();
    // 鎖住這位玩家，避免同時送出多個答案繞過冷卻時間
    q("SELECT id FROM players WHERE id = ? FOR UPDATE", [$pid]);
    $done = q("SELECT 1 FROM player_tasks WHERE player_id = ? AND task_id = ?", [$pid, $tid])->fetchColumn();
    if ($done) {
        $pdo->commit();
        ok(['correct' => true, 'already' => true, 'retryAt' => 0, 'player' => player_state($pid)]);
    }
    if ($cd > 0) {
        $r = q("SELECT UNIX_TIMESTAMP(MAX(created_at)) AS last, UNIX_TIMESTAMP(NOW()) AS now
                FROM task_attempts WHERE player_id = ? AND task_id = ? AND is_correct = 0", [$pid, $tid])->fetch();
        if ($r['last'] !== null && (float)$r['last'] + $cd > (float)$r['now']) {
            $pdo->commit();
            ok(['correct' => false, 'already' => false, 'retryAt' => ms((float)$r['last'] + $cd), 'player' => player_state($pid)]);
        }
    }
    $correct = $choice === (int)$t['answer'];
    q("INSERT INTO task_attempts (player_id, task_id, choice, is_correct) VALUES (?, ?, ?, ?)", [$pid, $tid, $choice, $correct ? 1 : 0]);
    if ($correct) q("INSERT IGNORE INTO player_tasks (player_id, task_id) VALUES (?, ?)", [$pid, $tid]);
    $now = (float)q("SELECT UNIX_TIMESTAMP(NOW())")->fetchColumn();
    $pdo->commit();
    ok([
        'correct' => $correct,
        'already' => false,
        'retryAt' => (!$correct && $cd > 0) ? ms($now + $cd) : 0,
        'player' => player_state($pid),
    ]);
}

case 'ticket': {
    // 兌換 QR Code：集滿點數才給兌換碼，並附上核銷狀態
    $pid = need_player();
    $p = q("SELECT redeem_code, (SELECT COUNT(*) FROM player_tasks WHERE player_id = p.id) AS points,
                   UNIX_TIMESTAMP(r.redeemed_at) AS redeemed_at
            FROM players p LEFT JOIN redemptions r ON r.player_id = p.id WHERE p.id = ?", [$pid])->fetch();
    if (!$p || (int)$p['points'] < (int)cfg('required_points', 5)) ok(['ticket' => null]);
    ok(['ticket' => [
        'code' => $p['redeem_code'],
        'redeemed' => $p['redeemed_at'] !== null,
        'redeemedAt' => ms($p['redeemed_at']),
    ]]);
}

case 'stock': {
    $s = q("SELECT total, redeemed FROM stock WHERE id = 1")->fetch();
    ok(['total' => (int)$s['total'], 'remaining' => max(0, (int)$s['total'] - (int)$s['redeemed'])]);
}

/* ============================ 工作人員 ============================ */

case 'staff_me': {
    $s = current_staff();
    $needsSetup = !$s && (string)cfg('setup_key', '') !== ''
        && (int)q("SELECT COUNT(*) FROM staff")->fetchColumn() === 0;
    ok(['staff' => $s ? staff_public($s) : null, 'needsSetup' => $needsSetup,
        'undoMinutes' => (int)cfg('staff_undo_minutes', 10)]);
}

case 'setup': {
    // 建立第一個管理員：只有在還沒有任何帳號、且 config.php 有設定 setup_key 時可用
    require_post();
    rate_limit('setup:' . client_ip(), 10, 3600);
    $key = (string)cfg('setup_key', '');
    if ($key === '' || (int)q("SELECT COUNT(*) FROM staff")->fetchColumn() > 0) fail(403, 'setup_closed', '已完成初始設定');
    if (!hash_equals($key, str_in('setup_key', 200))) fail(403, 'bad_setup_key', '設定金鑰不正確');
    $id = create_staff(str_in('username', 50), str_in('display_name', 50), (string)(input()['password'] ?? ''), 'admin');
    $s = q("SELECT * FROM staff WHERE id = ?", [$id])->fetch();
    login_staff($s);
    ok(['staff' => staff_public($s)]);
}

case 'staff_login': {
    require_post();
    $username = str_in('username', 50);
    rate_limit('slogin:' . client_ip(), 20, 900);
    rate_limit('slogin-u:' . mb_strtolower($username), 10, 900, '這個帳號嘗試次數太多，請 15 分鐘後再試');
    $s = q("SELECT * FROM staff WHERE username = ? AND is_active = 1", [$username])->fetch();
    if (!$s || !password_verify((string)(input()['password'] ?? ''), $s['password_hash'])) {
        fail(401, 'bad_credentials', '帳號或密碼錯誤');
    }
    // 後台（/admin/）只給管理員登入；工作人員帳號請用核銷頁（/staff/）
    if (str_in('area', 10) === 'admin' && $s['role'] !== 'admin') {
        fail(403, 'staff_use_scanner', '工作人員帳號請到核銷頁登入');
    }
    if (password_needs_rehash($s['password_hash'], PASSWORD_DEFAULT)) {
        $s['password_hash'] = password_hash((string)input()['password'], PASSWORD_DEFAULT);
        q("UPDATE staff SET password_hash = ? WHERE id = ?", [$s['password_hash'], $s['id']]);
    }
    q("UPDATE staff SET last_login_at = NOW() WHERE id = ?", [$s['id']]);
    login_staff($s);
    ok(['staff' => staff_public($s)]);
}

case 'staff_logout': {
    require_post();
    set_cookie(STAFF_COOKIE, '', 0);
    ok();
}

case 'change_password': {
    require_post();
    $s = require_staff();
    rate_limit('chpw:' . $s['id'], 10, 900);
    if (!password_verify((string)(input()['old'] ?? ''), $s['password_hash'])) fail(400, 'bad_old_password', '目前的密碼不正確');
    $new = (string)(input()['new'] ?? '');
    check_password($new);
    $hash = password_hash($new, PASSWORD_DEFAULT);
    q("UPDATE staff SET password_hash = ? WHERE id = ?", [$hash, $s['id']]);
    $s['password_hash'] = $hash;
    login_staff($s); // 其他裝置上的舊登入會失效，這台保持登入
    ok();
}

case 'check_code': {
    require_post();
    require_staff();
    ok(code_status(str_in('code', 60)));
}

case 'redeem': {
    require_post();
    $staff = require_staff();
    $code = parse_code(str_in('code', 60));
    if (!$code) ok(['status' => 'invalid']);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $p = q("SELECT id, (SELECT COUNT(*) FROM player_tasks WHERE player_id = players.id) AS points
                FROM players WHERE redeem_code = ? FOR UPDATE", [$code])->fetch();
        if (!$p) { $pdo->rollBack(); ok(['status' => 'invalid', 'code' => $code]); }
        if ((int)$p['points'] < (int)cfg('required_points', 5)) { $pdo->rollBack(); ok(code_status($code)); }
        if (q("SELECT 1 FROM redemptions WHERE player_id = ?", [$p['id']])->fetchColumn()) { $pdo->rollBack(); ok(code_status($code)); }
        // 原子性扣庫存：多台手機同時核銷也不會超過總數
        if (q("UPDATE stock SET redeemed = redeemed + 1 WHERE id = 1 AND redeemed < total")->rowCount() === 0) {
            $pdo->rollBack();
            ok(['status' => 'soldout', 'code' => $code]);
        }
        q("INSERT INTO redemptions (player_id, staff_id) VALUES (?, ?)", [$p['id'], $staff['id']]);
        $pdo->commit();
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($e->getCode() === '23000') ok(code_status($code));
        throw $e;
    }
    ok(['redeemed' => true] + code_status($code));
}

case 'undo_redeem': {
    require_post();
    $staff = require_staff();
    $code = parse_code(str_in('code', 60));
    $r = $code ? q("SELECT r.id, r.staff_id, UNIX_TIMESTAMP(r.redeemed_at) AS t, UNIX_TIMESTAMP(NOW()) AS now
                    FROM redemptions r JOIN players p ON p.id = r.player_id WHERE p.redeem_code = ?", [$code])->fetch() : null;
    if (!$r) fail(404, 'not_redeemed', '找不到這筆核銷紀錄');
    if ($staff['role'] !== 'admin') {
        $mins = (int)cfg('staff_undo_minutes', 10);
        if ((int)$r['staff_id'] !== (int)$staff['id'] || (float)$r['now'] - (float)$r['t'] > $mins * 60) {
            fail(403, 'undo_not_allowed', "工作人員只能撤銷自己 {$mins} 分鐘內的核銷，其他請找管理員");
        }
    }
    $pdo = db();
    $pdo->beginTransaction();
    q("DELETE FROM redemptions WHERE id = ?", [$r['id']]);
    q("UPDATE stock SET redeemed = redeemed - 1 WHERE id = 1 AND redeemed > 0");
    $pdo->commit();
    ok();
}

case 'redemptions': {
    // 工作人員：自己最近的核銷；管理員：全部（可分頁、搜尋）
    $staff = require_staff();
    $mine = $staff['role'] !== 'admin' || ($_GET['mine'] ?? '') === '1';
    [$limit, $offset, $page] = paging(50);
    $where = [];
    $params = [];
    if ($mine) { $where[] = 'r.staff_id = ?'; $params[] = $staff['id']; }
    $kw = trim((string)($_GET['q'] ?? ''));
    if ($kw !== '') {
        $where[] = '(p.name LIKE ? OR p.phone LIKE ? OR p.redeem_code LIKE ?)';
        $like = '%' . like_escape($kw) . '%';
        array_push($params, $like, $like, $like);
    }
    $w = $where ? 'WHERE ' . implode(' AND ', $where) : '';
    $total = (int)q("SELECT COUNT(*) FROM redemptions r JOIN players p ON p.id = r.player_id $w", $params)->fetchColumn();
    $rows = q("SELECT p.redeem_code AS code, p.name, p.phone, UNIX_TIMESTAMP(r.redeemed_at) AS at,
                      s.display_name AS staff, r.staff_id
               FROM redemptions r JOIN players p ON p.id = r.player_id LEFT JOIN staff s ON s.id = r.staff_id
               $w ORDER BY r.redeemed_at DESC, r.id DESC LIMIT $limit OFFSET $offset", $params)->fetchAll();
    $isAdmin = $staff['role'] === 'admin';
    ok(['total' => $total, 'page' => $page, 'pageSize' => $limit, 'rows' => array_map(function ($r) use ($isAdmin) {
        return [
            'code' => $r['code'], 'name' => $r['name'],
            'phone' => $isAdmin ? $r['phone'] : mask_phone($r['phone']),
            'at' => ms($r['at']), 'staff' => $r['staff'], 'staffId' => $r['staff_id'] === null ? null : (int)$r['staff_id'],
        ];
    }, $rows)]);
}

/* ============================ 管理員 ============================ */

case 'stats': {
    require_staff('admin');
    $need = (int)cfg('required_points', 5);
    $stock = q("SELECT total, redeemed FROM stock WHERE id = 1")->fetch();
    $tried = [];
    foreach (q("SELECT task_id, COUNT(DISTINCT player_id) AS n FROM task_attempts GROUP BY task_id") as $r) $tried[(int)$r['task_id']] = (int)$r['n'];
    $passed = [];
    foreach (q("SELECT task_id, COUNT(*) AS n FROM player_tasks GROUP BY task_id") as $r) $passed[(int)$r['task_id']] = (int)$r['n'];
    $daily = q("SELECT DATE_FORMAT(d, '%Y-%m-%d') AS day, SUM(reg) AS registered, SUM(red) AS redeemed FROM (
                  SELECT DATE(created_at) AS d, 1 AS reg, 0 AS red FROM players
                  UNION ALL SELECT DATE(redeemed_at), 0, 1 FROM redemptions
                ) x GROUP BY d ORDER BY d DESC LIMIT 60")->fetchAll();
    ok([
        'players' => (int)q("SELECT COUNT(*) FROM players")->fetchColumn(),
        'qualified' => (int)q("SELECT COUNT(*) FROM (SELECT player_id FROM player_tasks GROUP BY player_id HAVING COUNT(*) >= ?) x", [$need])->fetchColumn(),
        'redeemed' => (int)$stock['redeemed'],
        'total' => (int)$stock['total'],
        'requiredPoints' => $need,
        'tasks' => array_map(function ($t) use ($tried, $passed) {
            $id = (int)$t['id'];
            return ['id' => $id, 'tried' => $tried[$id] ?? 0, 'passed' => $passed[$id] ?? 0];
        }, content()['tasks']),
        'daily' => array_map(function ($r) {
            return ['day' => $r['day'], 'registered' => (int)$r['registered'], 'redeemed' => (int)$r['redeemed']];
        }, $daily),
    ]);
}

case 'players': {
    require_staff('admin');
    [$limit, $offset, $page] = paging(50);
    [$w, $params] = player_filter();
    $total = (int)q("SELECT COUNT(*) FROM players p $w", $params)->fetchColumn();
    $rows = q(player_select_sql() . " $w ORDER BY p.id DESC LIMIT $limit OFFSET $offset", $params)->fetchAll();
    ok(['total' => $total, 'page' => $page, 'pageSize' => $limit, 'rows' => array_map(function ($r) {
        return [
            'id' => (int)$r['id'], 'name' => $r['name'], 'phone' => $r['phone'], 'email' => $r['email'] ?? '',
            'gender' => $r['gender'], 'age' => $r['age_range'], 'city' => $r['city'],
            'code' => $r['redeem_code'], 'createdAt' => ms($r['created']), 'points' => (int)$r['points'],
            'tasks' => $r['task_list'] === null ? [] : array_map('intval', explode(',', $r['task_list'])),
            'redeemedAt' => ms($r['redeemed_at']), 'redeemedBy' => $r['redeemed_by'],
        ];
    }, $rows)]);
}

case 'export_players': {
    require_staff('admin');
    [$w, $params] = player_filter();
    $need = (int)cfg('required_points', 5);
    $st = q(player_select_sql() . " $w ORDER BY p.id", $params);
    csv_start('玩家資料');
    csv_row(['編號', '姓名或暱稱', '手機號碼', 'Email', '性別', '年齡', '居住縣市', '報名時間', '點數', '已完成關卡', "是否集滿{$need}點", '兌換碼', '核銷時間', '核銷人員']);
    while ($r = $st->fetch()) {
        csv_row([
            $r['id'], $r['name'], csv_phone($r['phone']), $r['email'] ?? '', $r['gender'], $r['age_range'], $r['city'], fmt_time($r['created']),
            $r['points'], $r['task_list'] === null ? '' : str_replace(',', '、', $r['task_list']),
            (int)$r['points'] >= $need ? '是' : '否', $r['redeem_code'], fmt_time($r['redeemed_at']), $r['redeemed_by'] ?? '',
        ]);
    }
    exit;
}

case 'export_redemptions': {
    require_staff('admin');
    $st = q("SELECT p.redeem_code, p.name, p.phone, UNIX_TIMESTAMP(r.redeemed_at) AS at, s.display_name, s.username
             FROM redemptions r JOIN players p ON p.id = r.player_id LEFT JOIN staff s ON s.id = r.staff_id
             ORDER BY r.redeemed_at");
    csv_start('核銷紀錄');
    csv_row(['兌換碼', '姓名或暱稱', '手機號碼', '核銷時間', '核銷人員', '核銷帳號']);
    while ($r = $st->fetch()) csv_row([$r['redeem_code'], $r['name'], csv_phone($r['phone']), fmt_time($r['at']), $r['display_name'] ?? '', $r['username'] ?? '']);
    exit;
}

case 'staff_list': {
    require_staff('admin');
    $rows = q("SELECT id, username, display_name, role, is_active, UNIX_TIMESTAMP(last_login_at) AS last_login,
                      (SELECT COUNT(*) FROM redemptions WHERE staff_id = staff.id) AS redeemed
               FROM staff ORDER BY role, id")->fetchAll();
    ok(['rows' => array_map(function ($r) {
        return ['id' => (int)$r['id'], 'username' => $r['username'], 'display_name' => $r['display_name'], 'role' => $r['role'],
                'active' => (bool)$r['is_active'], 'lastLogin' => ms($r['last_login']), 'redeemed' => (int)$r['redeemed']];
    }, $rows)]);
}

case 'staff_save': {
    // 新增或修改後台帳號（含停用、重設密碼）
    require_post();
    $me = require_staff('admin');
    $in = input();
    $id = (int)($in['id'] ?? 0);
    $display = str_in('display_name', 50);
    $role = ($in['role'] ?? 'staff') === 'admin' ? 'admin' : 'staff';
    $active = ($in['active'] ?? true) !== false;
    $password = (string)($in['password'] ?? '');

    if (!$id) {
        $newId = create_staff(str_in('username', 50), $display, $password, $role);
        ok(['id' => $newId]);
    }
    $s = q("SELECT * FROM staff WHERE id = ?", [$id])->fetch();
    if (!$s) fail(404, 'not_found', '找不到這個帳號');
    if ($display === '') fail(400, 'invalid_display_name', '請填寫顯示名稱');
    if ($id === (int)$me['id'] && ($role !== 'admin' || !$active)) fail(400, 'cannot_demote_self', '不能停用自己或取消自己的管理員權限');
    if ($s['role'] === 'admin' && ($role !== 'admin' || !$active)) {
        $admins = (int)q("SELECT COUNT(*) FROM staff WHERE role = 'admin' AND is_active = 1 AND id <> ?", [$id])->fetchColumn();
        if ($admins === 0) fail(400, 'last_admin', '至少要保留一個啟用中的管理員');
    }
    q("UPDATE staff SET display_name = ?, role = ?, is_active = ? WHERE id = ?", [$display, $role, $active ? 1 : 0, $id]);
    if ($password !== '') {
        check_password($password);
        q("UPDATE staff SET password_hash = ? WHERE id = ?", [password_hash($password, PASSWORD_DEFAULT), $id]);
    }
    ok(['id' => $id]);
}

default:
    fail(404, 'unknown_action', '未知的操作');
}

/* =================================================================
 * 以下為輔助函式
 * ================================================================= */

function need_player(): int
{
    $id = current_player_id();
    if (!$id || !q("SELECT 1 FROM players WHERE id = ?", [$id])->fetchColumn()) {
        fail(401, 'player_login_required', '請先登入');
    }
    return $id;
}

/** 前端用的玩家資料：已完成關卡、答錯冷卻中的關卡 */
function player_state(int $id): ?array
{
    $p = q("SELECT id, name, phone FROM players WHERE id = ?", [$id])->fetch();
    if (!$p) return null;
    $done = [];
    foreach (q("SELECT task_id, UNIX_TIMESTAMP(completed_at) AS t FROM player_tasks WHERE player_id = ? ORDER BY completed_at, task_id", [$id]) as $r) {
        $done[(string)$r['task_id']] = ms($r['t']);
    }
    $cooldown = [];
    $cd = (int)cfg('wrong_cooldown_sec', 0);
    if ($cd > 0) {
        foreach (q("SELECT task_id, UNIX_TIMESTAMP(MAX(created_at)) AS t FROM task_attempts
                    WHERE player_id = ? AND is_correct = 0 AND created_at > NOW() - INTERVAL ? SECOND
                    GROUP BY task_id", [$id, $cd]) as $r) {
            if (!isset($done[(string)$r['task_id']])) $cooldown[(string)$r['task_id']] = ms((float)$r['t'] + $cd);
        }
    }
    // 已答對的關卡才給正確答案與解說
    $solved = [];
    foreach (array_keys($done) as $tid) {
        $t = task_by_id((int)$tid);
        if ($t) $solved[(string)$tid] = ['answer' => (int)$t['answer'], 'explain' => $t['explain'] ?? []];
    }
    return [
        'name' => $p['name'],
        'phone' => mask_phone($p['phone']),
        'points' => count($done),
        'done' => (object)$done,
        'solved' => (object)$solved,
        'cooldown' => (object)$cooldown,
    ];
}

/** 核銷前查詢：status = valid | used | invalid | not_qualified | soldout */
function code_status(string $raw): array
{
    $code = parse_code($raw);
    if (!$code) return ['status' => 'invalid', 'code' => mb_substr(trim($raw), 0, 40)];
    $p = q("SELECT p.name, p.phone, (SELECT COUNT(*) FROM player_tasks WHERE player_id = p.id) AS points,
                   UNIX_TIMESTAMP(r.redeemed_at) AS at, s.display_name AS staff
            FROM players p LEFT JOIN redemptions r ON r.player_id = p.id LEFT JOIN staff s ON s.id = r.staff_id
            WHERE p.redeem_code = ?", [$code])->fetch();
    if (!$p) return ['status' => 'invalid', 'code' => $code];
    $need = (int)cfg('required_points', 5);
    $base = ['code' => $code, 'player' => ['name' => $p['name'], 'phone' => mask_phone($p['phone']), 'points' => (int)$p['points']]];
    if ($p['at'] !== null) return ['status' => 'used', 'at' => ms($p['at']), 'by' => $p['staff']] + $base;
    if ((int)$p['points'] < $need) return ['status' => 'not_qualified', 'need' => $need] + $base;
    $s = q("SELECT total, redeemed FROM stock WHERE id = 1")->fetch();
    if ((int)$s['redeemed'] >= (int)$s['total']) return ['status' => 'soldout'] + $base;
    return ['status' => 'valid'] + $base;
}

function check_password(string $pw): void
{
    if (mb_strlen($pw) < 8) fail(400, 'weak_password', '密碼至少要 8 個字');
}

function create_staff(string $username, string $display, string $password, string $role): int
{
    if (!preg_match('/^[A-Za-z0-9_.\-]{3,30}$/', $username)) fail(400, 'invalid_username', '帳號需為 3–30 個英文、數字或 _ . -');
    if ($display === '') fail(400, 'invalid_display_name', '請填寫顯示名稱');
    check_password($password);
    try {
        q("INSERT INTO staff (username, display_name, password_hash, role) VALUES (?, ?, ?, ?)",
          [$username, $display, password_hash($password, PASSWORD_DEFAULT), $role]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') fail(400, 'username_taken', '這個帳號已經有人使用');
        throw $e;
    }
    return (int)db()->lastInsertId();
}

function paging(int $size): array
{
    $page = max(1, (int)($_GET['page'] ?? 1));
    return [$size, ($page - 1) * $size, $page];
}

function like_escape(string $s): string
{
    return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $s);
}

/** 玩家列表的搜尋條件：q = 姓名／手機／Email／兌換碼，filter = all | qualified | redeemed | unredeemed */
function player_filter(): array
{
    $where = [];
    $params = [];
    $kw = trim((string)($_GET['q'] ?? ''));
    if ($kw !== '') {
        $where[] = '(p.name LIKE ? OR p.phone LIKE ? OR p.email LIKE ? OR p.redeem_code LIKE ?)';
        $like = '%' . like_escape($kw) . '%';
        array_push($params, $like, $like, $like, $like);
    }
    $need = (int)cfg('required_points', 5);
    $count = '(SELECT COUNT(*) FROM player_tasks WHERE player_id = p.id)';
    switch ($_GET['filter'] ?? 'all') {
        case 'qualified':  $where[] = "$count >= $need"; break;
        case 'redeemed':   $where[] = 'EXISTS (SELECT 1 FROM redemptions WHERE player_id = p.id)'; break;
        case 'unredeemed': $where[] = "$count >= $need AND NOT EXISTS (SELECT 1 FROM redemptions WHERE player_id = p.id)"; break;
    }
    return [$where ? 'WHERE ' . implode(' AND ', $where) : '', $params];
}

function player_select_sql(): string
{
    return "SELECT p.id, p.name, p.phone, p.email, p.gender, p.age_range, p.city, p.redeem_code,
                   UNIX_TIMESTAMP(p.created_at) AS created,
                   (SELECT COUNT(*) FROM player_tasks WHERE player_id = p.id) AS points,
                   (SELECT GROUP_CONCAT(task_id ORDER BY task_id) FROM player_tasks WHERE player_id = p.id) AS task_list,
                   UNIX_TIMESTAMP(r.redeemed_at) AS redeemed_at, s.display_name AS redeemed_by
            FROM players p LEFT JOIN redemptions r ON r.player_id = p.id LEFT JOIN staff s ON s.id = r.staff_id";
}

function fmt_time($unix): string
{
    return $unix === null ? '' : date('Y/m/d H:i', (int)$unix);
}

/* ---------------- CSV 匯出（Excel 可直接開啟） ---------------- */
function csv_start(string $name): void
{
    $file = $name . '_' . date('Ymd_Hi') . '.csv';
    header('Content-Type: text/csv; charset=utf-8');
    header("Content-Disposition: attachment; filename=\"export.csv\"; filename*=UTF-8''" . rawurlencode($file));
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo "\xEF\xBB\xBF"; // BOM，讓 Excel 正確顯示中文
}

/** 手機號碼加上橫線，避免 Excel 把開頭的 0 吃掉 */
function csv_phone(string $p): string
{
    return preg_match('/^09\d{8}$/', $p) ? substr($p, 0, 4) . '-' . substr($p, 4, 3) . '-' . substr($p, 7) : $p;
}

function csv_row(array $cells): void
{
    static $out = null;
    if ($out === null) $out = fopen('php://output', 'w');
    // 防止 CSV 公式注入：使用者輸入的內容若以 = + - @ 開頭，前面加上單引號
    $cells = array_map(function ($v) {
        $v = (string)($v ?? '');
        return ($v !== '' && strpos('=+-@', $v[0]) !== false && !is_numeric($v)) ? "'" . $v : $v;
    }, $cells);
    fputcsv($out, $cells, ',', '"', '');
}
