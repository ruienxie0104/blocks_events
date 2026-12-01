# 母語積木城市採集 活動網頁

依〈母語積木城市採集－架構〉說明書實作的集點活動網站，含玩家前台與後台管理。

- 前台：HTML + JavaScript + CSS + Tailwind CSS
- 後端：PHP 8.0 以上（不需框架、不需 Composer）
- 資料庫：MySQL 5.7.8 以上 / 8.x

前台、API 與後台放在**同一台主機、同一個網域**（例如 `event.example.com`）。客戶的 Wix 官網用連結導過來即可，不需要嵌入。

## 網站結構

| 網址 | 內容 | 使用者 |
|---|---|---|
| `/` | 首頁：主視覺、活動期間、玩法說明彈窗、快速登入／進度查詢、導流卡、頁尾 | 民眾 |
| `/play.html` | 集章主控台、10 個選擇題關卡、答題回饋、兌換 QR Code 與核銷狀態 | 民眾 |
| `/admin/` | 後台：現場掃碼核銷、活動數據、玩家資料（查看與下載）、核銷紀錄、帳號管理 | 工作人員、管理員 |
| `/api/index.php` | 後端 API（前台與後台都透過它存取資料庫） | — |

後台帳號分兩種權限：

- **工作人員**：只能使用「現場核銷」，可在 10 分鐘內撤銷自己按錯的核銷。
- **管理員**：全部功能，包含即時查看與下載玩家資料、核銷紀錄、統計，以及新增或停用帳號。

## 檔案

| 路徑 | 內容 |
|---|---|
| `database/schema.sql` | MySQL 資料表 |
| `api/config.sample.php` | 後端設定範本，複製成 `api/config.php` 後填入資料庫帳密 |
| `api/content.php` | **五大語言與 10 個關卡內容、正確答案**（只在伺服器上，玩家看不到答案） |
| `api/index.php` | API 主程式 |
| `api/lib/bootstrap.php` | 共用：資料庫、登入、頻率限制 |
| `api/tools/create_admin.php` | 命令列建立後台帳號 |
| `js/config.js` | 前台顯示文字：活動名稱、期間、兌換日期地點、主辦單位、官網網址、客服 |
| `js/api.js` | 前台呼叫 API 的程式 |
| `admin/` | 後台頁面 |

## 部署步驟

### 1. 建立資料庫

```sql
CREATE DATABASE blocks_events CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'blocks'@'localhost' IDENTIFIED BY '請換成強密碼';
GRANT SELECT, INSERT, UPDATE, DELETE ON blocks_events.* TO 'blocks'@'localhost';
```

再匯入資料表（也可以用 phpMyAdmin 匯入 `database/schema.sql`）：

```bash
mysql -u root -p blocks_events < database/schema.sql
```

紀念品總數預設 250 份，存在 `stock` 資料表，要調整請改 `total` 欄位。

### 2. 上傳檔案並設定

1. 把整個專案上傳到網站根目錄。
2. 複製 `api/config.sample.php` 為 `api/config.php`，填入：
   - `db`：資料庫主機、名稱、帳號、密碼
   - `app_secret`：32 字以上的隨機字串，產生方式：`php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"`
   - `setup_key`：任意字串，下一步建立管理員用
3. **網站必須使用 https**，手機相機掃碼和登入 Cookie 都需要。

### 3. 建立第一個管理員

擇一：

- **沒有 SSH**：開啟 `https://你的網域/admin/`，畫面會出現「建立第一個管理員」，輸入 `setup_key` 和帳號密碼。建立完成後，請把 `config.php` 的 `setup_key` 改回 `''`。
- **有 SSH**：

```bash
php api/tools/create_admin.php admin "管理員名稱"
```

之後的工作人員帳號，由管理員在後台「帳號管理」新增。

### 4. 主機設定注意事項

- **Apache**：已附 `api/.htaccess`、`database/.htaccess`，只開放 `api/index.php`，其他 PHP 檔與資料表檔無法從網址存取。
- **Nginx**：`.htaccess` 不會生效，請在站台設定加上：

```nginx
location ~ ^/api/(?!index\.php$).*\.php$ { deny all; }
location ^~ /database/ { deny all; }
```

- 網站若在 Cloudflare 等反向代理後面，把 `config.php` 的 `trust_proxy` 設為 `true`。
- 正式環境 `debug` 一定要是 `false`。

## 修改內容

| 要改什麼 | 改哪裡 |
|---|---|
| 關卡地點、題目、選項、答案、母語小知識 | `api/content.php` |
| 集滿幾點、答錯等待秒數、工作人員可撤銷的分鐘數 | `api/config.php` |
| 紀念品總數 | 資料庫 `stock.total` |
| 活動期間、兌換日期地點、主辦單位、官網網址、客服 | `js/config.js` |
| 隱私權宣告文字 | `js/ui.js` 的 `privacy()` |

⚠ 關卡的 `id` 上線後不要更改，否則玩家已完成的紀錄會對不上。

### 待提供或確認的內容

- 10 關的正式內容目前全部是**範例**，母語用字請由語言專家確認。
- 主活動官網網址、客服電話與 Email（`js/config.js`）。
- 隱私權宣告是草稿，請主辦單位或法務確認。
- 視覺設計：客戶提供主視覺後，替換配色與插圖（`css/style.css`、各頁面）。

### 範例關卡的正確答案（換成正式內容後請刪除此段）

| 關 | 答案 | 關 | 答案 |
|---|---|---|---|
| 1 | B 三个 | 6 | C masalu |
| 2 | C 白色 | 7 | B 汝好 |
| 3 | B 承蒙你 | 8 | B 四面 |
| 4 | D 食飽吂 | 9 | C 謝謝 |
| 5 | A nga'ay ho | 10 | A 朋友 |

## 安全設計摘要

- 正確答案、兌換碼都在伺服器端產生與驗證，前台原始碼看不到。
- 每位玩家有一組獨一無二、無法猜測的兌換碼；集滿點數才會顯示。
- 核銷以資料庫交易處理：同一張兌換券不能重複領取，多台手機同時核銷也不會超過庫存。
- 選擇題答錯後須等待（預設 30 秒），伺服器端強制執行。
- 後台密碼以 bcrypt 雜湊保存；登入錯誤過多會暫時鎖定；修改密碼或停用帳號後，舊的登入立即失效。
- 玩家以手機或 Email 登入（依架構說明書，不設密碼），所以知道某人手機號碼的人可以看到他的進度與兌換碼。兌換時工作人員會看到玩家姓名以供核對。

## 本機開發

需要 PHP 8 與 MySQL。

```bash
php -S 127.0.0.1:8650 -t .
```

開啟 http://127.0.0.1:8650 。本機的 `api/config.php` 需指向你的測試資料庫。
