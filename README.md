# 母語積木城市採集 活動網頁

依〈母語積木城市採集－架構〉說明書實作的集點活動網站，含玩家前台與後台管理。

- 前台：HTML + JavaScript + CSS + Tailwind CSS
- 後端：PHP 8.0 以上（不需框架、不需 Composer）
- 資料庫：MySQL 5.7.8 以上 / 8.x，或 MariaDB 10.2 以上

前台、API 與後台放在**同一台主機、同一個網域**（例如 `event.example.com`）。客戶的 Wix 官網用連結導過來即可，不需要嵌入。

## 網站結構

| 網址 | 內容 | 使用者 |
|---|---|---|
| `/` | 首頁：主視覺、活動期間、玩法說明彈窗、快速登入／進度查詢、導流卡、頁尾 | 民眾 |
| `/play.html` | 集章主控台、10 個選擇題關卡、答題回饋、兌換 QR Code 與核銷狀態 | 民眾 |
| `/staff/` | 現場核銷頁（手機用）：掃碼或輸入兌換碼核銷、即時庫存 | 工作人員 |
| `/admin/` | 後台：活動數據、玩家資料（查看與下載）、核銷紀錄、帳號管理 | 主辦單位管理員 |
| `/api/index.php` | 後端 API（前台與後台都透過它存取資料庫） | — |

帳號分兩種權限，各自使用不同的頁面：

- **工作人員**：只能登入核銷頁 `/staff/`，負責掃碼核銷與查看庫存，可在 10 分鐘內撤銷自己按錯的核銷。看不到玩家資料與統計，也無法登入後台。
- **管理員**（主辦單位）：登入後台 `/admin/`，即時查看與下載玩家資料、核銷紀錄、統計，以及新增或停用帳號。需要時也可以登入核銷頁幫忙核銷。

玩家以**手機號碼**登入，一支手機只能參加一次；Email 是報名時的選填欄位。

## 檔案

| 路徑 | 內容 |
|---|---|
| `database/schema.sql` | MySQL 資料表（可重複執行，不會刪資料） |
| `database/install.sh` | 一鍵建立資料庫、網站帳號、資料表並驗證（有 SSH 的主機） |
| `database/manual_setup.sql` | 沒有 SSH 時，在 phpMyAdmin 手動建立資料庫與帳號用 |
| `api/config.sample.php` | 後端設定範本，複製成 `api/config.php` 後填入資料庫帳密 |
| `api/content.php` | **語言類別與關卡內容、正確答案與解說**（只在伺服器上，玩家答對後才拿到解說） |
| `api/index.php` | API 主程式 |
| `api/lib/bootstrap.php` | 共用：資料庫、登入、頻率限制 |
| `api/tools/create_admin.php` | 命令列建立後台帳號 |
| `api/tools/check_db.php` | 檢查網站能不能正確使用資料庫 |
| `docker-compose.yml`、`docker/`、`.env.example` | 本機 Docker 開發環境（正式主機不需要） |
| `js/config.js` | 前台顯示文字：活動名稱、期間、兌換日期地點、主辦單位、官網網址、客服 |
| `js/api.js` | 前台呼叫 API 的程式 |
| `staff/` | 現場核銷頁 |
| `admin/` | 後台頁面 |
| `js/backoffice.js` | 核銷頁與後台共用的登入、改密碼 |

## 部署步驟

### 1. 建立資料庫

需要 MySQL 5.7.8 以上／8.x，或 MariaDB 10.2 以上。以下三種方式擇一，建出來的結果相同。

**A. 有 SSH 的主機（建議）**：上傳專案後在主機上執行：

```bash
sudo bash database/install.sh
```

腳本會詢問 MySQL 管理帳號密碼（Ubuntu／Debian 的 root 通常不需要，直接按 Enter），並請你設定網站帳號 `blocks` 的密碼，接著會：

- 建立資料庫 `blocks_events`（utf8mb4）；
- 建立網站帳號 `blocks`，只給讀寫資料的權限（SELECT、INSERT、UPDATE、DELETE），`localhost` 和 `127.0.0.1` 兩種連線方式都建立；
- 建立 7 個資料表與紀念品庫存；
- 用網站帳號實際登入並測試讀寫，最後列出要填進 `config.php` 的值。

可以重複執行，已有的資料不會被刪除。常用選項：

| 情況 | 指令 |
|---|---|
| 要輸入 root 密碼 | `bash database/install.sh -u root` |
| 讓腳本產生網站帳號密碼 | `bash database/install.sh --generate-password` |
| 改紀念品總數 | `bash database/install.sh --stock 300` |
| 資料庫在另一台主機 | `bash database/install.sh -h 資料庫主機 -u 管理帳號 --app-host 網站主機IP` |
| 主機控制台已建好資料庫與帳號 | `bash database/install.sh -u 控制台的帳號 --db 資料庫名稱 --skip-user` |

完整選項：`bash database/install.sh --help`

**B. 虛擬主機（cPanel、Plesk 等控制台）**：

1. 在控制台的「MySQL 資料庫」建立資料庫與使用者，把該使用者加入資料庫。權限只需勾選 SELECT、INSERT、UPDATE、DELETE；控制台若只有「全部權限」也可以。
2. 開啟 phpMyAdmin，選擇該資料庫，用「匯入」上傳 `database/schema.sql`。
3. 控制台建立的名稱通常會加前綴（例如 `abc_blocks`），`config.php` 要填完整名稱。

**C. 有 root 權限的 SQL 介面但沒有 SSH**：打開 `database/manual_setup.sql`，換掉密碼後執行，再匯入 `database/schema.sql`。

紀念品總數預設 250 份，存在 `stock` 資料表的 `total` 欄位。

### 2. 上傳檔案並設定

1. 把整個專案上傳到網站根目錄。
2. 複製 `api/config.sample.php` 為 `api/config.php`，填入：
   - `db`：資料庫主機、名稱、帳號、密碼（`install.sh` 結束時會列出）
   - `app_secret`：32 字以上的隨機字串，產生方式：`php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"`
   - `setup_key`：任意字串，下一步建立管理員用
3. 有 SSH 的話，執行 `php api/tools/check_db.php` 確認網站連得上資料庫，結果全部是 ✓ 才算完成。
   沒有 SSH 的話，開啟 `/admin/` 能看到登入或「建立第一個管理員」畫面，就表示連線成功。
4. **網站必須使用 https**，手機相機掃碼和登入 Cookie 都需要。
5. 不需要上傳 `docker/`、`docker-compose.yml`、`.env*`、`.git/`（就算上傳了，`.htaccess` 也會擋住，不能從網址讀取）。

### 3. 建立第一個管理員

擇一：

- **沒有 SSH**：開啟 `https://你的網域/admin/`，畫面會出現「建立第一個管理員」，輸入 `setup_key` 和帳號密碼。建立完成後，請把 `config.php` 的 `setup_key` 改回 `''`。
- **有 SSH**：

```bash
php api/tools/create_admin.php admin "管理員名稱"
```

之後的工作人員帳號，由管理員在後台「帳號管理」新增，工作人員再用該帳號登入 `/staff/`。

### 4. 主機設定注意事項

- **Apache**：已附 `.htaccess`，只開放 `api/index.php`，其他 PHP 檔、資料庫腳本、說明文件與隱藏檔都無法從網址存取。主機需允許 `.htaccess`（`AllowOverride All`）。
- **Nginx**：`.htaccess` 不會生效，請在站台設定加上：

```nginx
location ~ ^/api/(?!index\.php$).*\.php$ { deny all; }
location ^~ /database/ { deny all; }
location ^~ /docker/ { deny all; }
location ~ /\.(?!well-known/) { deny all; }
location ~ \.(md|yml|yaml|sh|sql|example)$ { deny all; }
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

- 關卡內容已換成正式題目（共 11 關）；第 9、10 題的手語示範圖片待提供，放進 `images/tasks/` 後在 `api/content.php` 填入路徑即可。
- 主活動官網網址、客服電話與 Email（`js/config.js`）。
- 隱私權宣告是草稿，請主辦單位或法務確認。
- 視覺設計：客戶提供主視覺後，替換配色與插圖（`css/style.css`、各頁面）。

### 範例關卡的正確答案（換成正式內容後請刪除此段）

| 關 | 答案 | 關 | 答案 |
|---|---|---|---|
| 1 | B 三個 | 6 | C masalu |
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
- 玩家以手機號碼登入（不設密碼），同一支手機只能報名一次。知道某人手機號碼的人可以看到他的進度與兌換碼；兌換時工作人員會看到玩家姓名與遮蔽後的手機號碼以供核對。
- 工作人員帳號無法登入後台，也無法透過 API 讀取玩家資料或下載檔案。
- 網頁、程式與樣式設定為每次向伺服器確認新版（`.htaccess`），改版後玩家不會卡在舊版。

## 本機開發（Docker）

需要 [Docker Desktop](https://www.docker.com/products/docker-desktop/)。會啟動 MySQL 8.0 與 PHP 8.2 + Apache 兩個容器。

```bash
bash docker/make-env.sh
```

```bash
docker compose up -d --build
```

- 網站：http://localhost:8090
- 後台：http://localhost:8090/admin/ ，第一次開啟會出現「建立第一個管理員」，設定金鑰是 `.env` 裡的 `SETUP_KEY`。
- 核銷頁：http://localhost:8090/staff/ ，用管理員在後台建立的工作人員帳號登入。
- 資料庫：`127.0.0.1:3307`，帳號 `blocks`，密碼是 `.env` 的 `DB_PASSWORD`（可用 TablePlus、MySQL Workbench 連線）。
- phpMyAdmin（選用）：`docker compose --profile tools up -d` 後開 http://localhost:8091 。

資料庫第一次啟動時，會自動執行 `database/install.sh` 建立資料庫、帳號與資料表，和正式主機用的是同一支腳本。

| 要做什麼 | 指令 |
|---|---|
| 檢查資料庫 | `docker compose exec web php api/tools/check_db.php` |
| 命令列建立帳號 | `docker compose exec web php api/tools/create_admin.php admin "管理員"`（工作人員帳號在最後加 `staff`） |
| 看記錄 | `docker compose logs -f` |
| 停止（資料保留） | `docker compose down` |
| 清空資料庫重新建立 | `docker compose down -v` 之後再 `docker compose up -d` |

埠號、密碼都在 `.env`，8090 被佔用時改 `WEB_PORT`。要用同網段的手機連線，把 `WEB_BIND` 改成 `0.0.0.0`（手機相機掃碼仍需 https）。

不用 Docker 也可以：自備 PHP 8 與 MySQL，`api/config.php` 指向你的資料庫，再執行 `php -S 127.0.0.1:8650 -t .`。
