-- =========================================================
-- 手動建立資料庫與網站帳號（沒有 SSH、但有 root 權限的 SQL 介面時使用，例如 phpMyAdmin 的 SQL 分頁）
--
-- 有 SSH 的主機請改用 database/install.sh，會自動完成並驗證。
-- 主機控制台（cPanel、Plesk 等）若有「建立資料庫 / 資料庫使用者」功能，請直接用控制台建立，
-- 再只匯入 database/schema.sql 即可，不需要本檔。
--
-- 使用方式：
--   1. 把下面所有「請換成強密碼」改成同一個密碼（至少 12 字，不要含單引號 ' 或反斜線 \）。
--   2. 若網站和資料庫不在同一台主機，把 'localhost' 與 '127.0.0.1' 改成網站主機的 IP。
--   3. 執行本檔。
--   4. 選擇 blocks_events 資料庫，匯入 database/schema.sql。
--   5. 在網站主機執行 php api/tools/check_db.php 確認（沒有 SSH 時，能開啟 /admin/ 頁面就代表連線成功）。
-- =========================================================

CREATE DATABASE IF NOT EXISTS blocks_events CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- PHP 的 host 設為 localhost 時用 socket 連線，設為 127.0.0.1 時用 TCP；兩個都建立以免連不上
CREATE USER IF NOT EXISTS 'blocks'@'localhost' IDENTIFIED BY '請換成強密碼';
CREATE USER IF NOT EXISTS 'blocks'@'127.0.0.1' IDENTIFIED BY '請換成強密碼';

-- 網站只需要讀寫資料，不給刪表、改表結構的權限
GRANT SELECT, INSERT, UPDATE, DELETE ON blocks_events.* TO 'blocks'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON blocks_events.* TO 'blocks'@'127.0.0.1';
