-- =========================================================
-- 母語積木城市採集：MySQL 資料表
-- MySQL 5.7.8+ / 8.x，或 MariaDB 10.2+，字元集 utf8mb4
--
-- 建議用 database/install.sh 建立（會一併建立資料庫、網站帳號並驗證）。
-- 手動匯入：先建立資料庫，再在該資料庫執行本檔（phpMyAdmin 的「匯入」也可以）：
--   CREATE DATABASE blocks_events CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--   mysql -u 帳號 -p blocks_events < database/schema.sql
--
-- 本檔可以重複執行：已存在的資料表與資料都會保留。
-- =========================================================

SET NAMES utf8mb4;

-- ---------------------------------------------------------
-- 玩家（以手機號碼識別，同一支手機只能參加一次）
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS players (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name          VARCHAR(50)  NOT NULL                 COMMENT '姓名或暱稱',
  phone         VARCHAR(20)  NOT NULL                 COMMENT '手機號碼（09 開頭 10 碼），作為登入識別',
  email         VARCHAR(191) NULL                     COMMENT 'Email（選填，小寫）',
  gender        VARCHAR(10)  NOT NULL,
  age_range     VARCHAR(20)  NOT NULL,
  city          VARCHAR(20)  NOT NULL,
  redeem_code   CHAR(11)     NOT NULL                 COMMENT '專屬兌換碼，格式 ABCDEF-1234',
  agreed_at     DATETIME     NOT NULL                 COMMENT '同意隱私權宣告的時間',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at  DATETIME     NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_players_phone (phone),
  UNIQUE KEY uq_players_code (redeem_code),
  KEY idx_players_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- 作答紀錄（每次送出答案一筆，用來算通過率與答錯冷卻）
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS task_attempts (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  player_id   INT UNSIGNED    NOT NULL,
  task_id     SMALLINT UNSIGNED NOT NULL,
  choice      TINYINT UNSIGNED  NOT NULL COMMENT '選了第幾個選項（從 1 開始）',
  is_correct  TINYINT(1)      NOT NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_attempts_player_task (player_id, task_id, created_at),
  KEY idx_attempts_task (task_id),
  CONSTRAINT fk_attempts_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- 已完成的關卡（每人每關最多一筆 = 1 點）
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS player_tasks (
  player_id     INT UNSIGNED      NOT NULL,
  task_id       SMALLINT UNSIGNED NOT NULL,
  completed_at  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (player_id, task_id),
  KEY idx_player_tasks_task (task_id),
  CONSTRAINT fk_player_tasks_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- 後台帳號（admin：全部功能；staff：只能核銷）
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username       VARCHAR(50)  NOT NULL,
  display_name   VARCHAR(50)  NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  role           ENUM('admin','staff') NOT NULL DEFAULT 'staff',
  is_active      TINYINT(1)   NOT NULL DEFAULT 1,
  last_login_at  DATETIME     NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_staff_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- 紀念品庫存（只有一筆，id = 1）
-- 核銷時以「redeemed < total」條件原子性加 1，避免多台手機同時核銷超賣
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS stock (
  id        TINYINT UNSIGNED NOT NULL,
  total     INT UNSIGNED     NOT NULL,
  redeemed  INT UNSIGNED     NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO stock (id, total, redeemed) VALUES (1, 250, 0)
  ON DUPLICATE KEY UPDATE id = id;

-- ---------------------------------------------------------
-- 核銷紀錄（每位玩家最多一筆）
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS redemptions (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  player_id    INT UNSIGNED NOT NULL,
  staff_id     INT UNSIGNED NULL     COMMENT '執行核銷的工作人員',
  redeemed_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_redemptions_player (player_id),
  KEY idx_redemptions_time (redeemed_at),
  CONSTRAINT fk_redemptions_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE,
  CONSTRAINT fk_redemptions_staff  FOREIGN KEY (staff_id)  REFERENCES staff (id)   ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- 頻率限制（防止暴力猜密碼、大量查詢手機號碼）
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket        VARCHAR(191) NOT NULL,
  hits          INT UNSIGNED NOT NULL DEFAULT 0,
  window_start  DATETIME     NOT NULL,
  PRIMARY KEY (bucket)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
