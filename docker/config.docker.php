<?php
/* =========================================================
 * Docker 開發環境專用設定（正式主機不使用這個檔案）
 * 以 api/config.sample.php 為基礎，連線資訊與密鑰從 .env 帶入的環境變數讀取。
 * docker-compose.yml 以 MLB_CONFIG 環境變數指定使用本檔。
 * ========================================================= */
$c = require __DIR__ . '/../api/config.sample.php';

$c['db'] = [
    'host' => getenv('DB_HOST') ?: 'db',
    'port' => (int)(getenv('DB_PORT') ?: 3306),
    'name' => getenv('DB_NAME') ?: 'blocks_events',
    'user' => getenv('DB_USER') ?: 'blocks',
    'pass' => (string)getenv('DB_PASSWORD'),
];
$c['app_secret'] = (string)getenv('APP_SECRET');
$c['setup_key']  = (string)getenv('SETUP_KEY');
$c['debug']      = getenv('APP_DEBUG') === '1';

return $c;
