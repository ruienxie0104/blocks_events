<?php
/* =========================================================
 * 後端設定檔範本
 * 複製一份並改名為 config.php（放在同一個 api/ 資料夾），再填入正式資料。
 * config.php 含有密碼，已列入 .gitignore，不會上傳到 GitHub。
 * ========================================================= */
return [
    /* MySQL 連線
       host：網站與資料庫同一台時用 'localhost'（socket 連線）或 '127.0.0.1'（TCP 連線），
             database/install.sh 會把兩種帳號都建立；資料庫在另一台時填該主機位址。 */
    'db' => [
        'host' => 'localhost',
        'port' => 3306,
        'name' => 'blocks_events',
        'user' => 'blocks',
        'pass' => 'CHANGE-ME',
    ],

    /* 登入 Cookie 簽章用的密鑰：請換成 32 字以上的隨機字串，上線後不要再改（改了所有人都會被登出）
       產生方式：php -r "echo bin2hex(random_bytes(32)), PHP_EOL;" */
    'app_secret' => '',

    /* 第一次建立管理員用的金鑰：填入任意字串後，到 /admin/ 頁面即可建立第一個管理員。
       建立完成後此金鑰自動失效，建議改回空字串 ''。 */
    'setup_key' => '',

    /* 遊戲規則 */
    'required_points'    => 5,   // 集滿幾點可兌換
    'wrong_cooldown_sec' => 30,  // 選擇題答錯後要等幾秒才能再作答（0 = 不限制）

    /* 工作人員撤銷自己核銷的紀錄，限幾分鐘內（管理員不受限） */
    'staff_undo_minutes' => 10,

    /* 時區（資料庫與畫面時間） */
    'timezone'  => 'Asia/Taipei',
    'db_offset' => '+08:00',

    /* 網站放在 Cloudflare、負載平衡等反向代理後面時設為 true，才會正確判斷 https 與來源 IP */
    'trust_proxy' => false,

    /* 開發時設為 true 會在錯誤訊息中顯示細節；正式環境務必為 false */
    'debug' => false,
];
