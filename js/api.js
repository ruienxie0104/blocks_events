/* =========================================================
 * 資料存取層（MLB.api）—— 之後串接資料庫時，只需要改寫這個檔案
 * ---------------------------------------------------------
 * 所有頁面都只透過 MLB.api 讀寫資料，每個方法都是 async（回傳 Promise）。
 * 目前是「本機模式」：資料存在瀏覽器的 localStorage，方便先測試流程。
 * 串接時，把每個方法的內容換成呼叫你們的 API（fetch）即可，
 * 只要「參數」與「回傳格式」維持不變，其他頁面程式都不用動。
 *
 * ── 玩家資料格式（Player） ─────────────────────────────
 * {
 *   id:        'V34Y54',          // 6 碼玩家代號
 *   name:      '小明',
 *   contact:   '0912345678',      // 手機或 Email（已正規化），作為登入識別
 *   gender:    '男' | '女' | '不透露',
 *   age:       '19 – 29 歲',
 *   city:      '臺中市',
 *   createdAt: 1700000000000,     // 毫秒時間戳
 *   done:      { '3': 1700000000000 },   // 已完成的關卡編號 → 完成時間
 *   tries:     { '3': 2 },               // 各關作答次數（用來算通過率）
 *   cooldown:  { '5': 1700000030000 },   // 答錯後，可再次作答的時間
 * }
 *
 * ── 方法一覽 ─────────────────────────────────────────
 * 玩家端
 *   currentPlayer()               → Player | null      目前登入的玩家
 *   findPlayer(contact)           → Player | null      用手機/Email 查詢（不登入）
 *   login(contact)                → Player | null      查到就登入
 *   register({name,contact,gender,age,city}) → Player  新增並登入；已存在則直接登入
 *   logout()                      → void
 *   submitAnswer(taskId, choice)  → { correct, already, retryAt, player }
 *                                    choice 為第幾個選項（從 1 開始）；
 *                                    答錯時 retryAt 為可再次作答的時間戳
 *   getRedeemTicket()             → { code } | null    集滿點數才有兌換碼
 *   getRedeemStatus()             → { redeemed, at }   是否已核銷（核銷狀態標記用）
 *   getStock()                    → { total, remaining, live }
 *                                    live=true 代表 remaining 是全站即時庫存
 * 工作人員 / 後台
 *   staffLogin(password)          → boolean
 *   staffLoggedIn()               → boolean（同步）
 *   staffLogout()                 → void
 *   checkCode(raw)                → { status, code, at }
 *                                    status: 'valid' | 'used' | 'invalid' | 'soldout'
 *   redeem(code)                  → { ok, status, at }  核銷並扣庫存
 *   undoRedeem(code)              → void                撤銷誤按的核銷
 *   listRedemptions()             → [{ code, at }]      新的在前
 *   getStats()                    → 見函式內註解（儀表板用）
 * ========================================================= */
window.MLB = window.MLB || {};

(function (MLB) {
  const cfg = MLB.config;
  const K = k => cfg.storagePrefix + k;
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(K(k))) ?? d; } catch { return d; } };
  const write = (k, v) => localStorage.setItem(K(k), JSON.stringify(v));
  const STAFF_KEY = K('staff');

  const players = () => read('players', {});
  const me = () => { const c = read('session', null); return c ? players()[c] || null : null; };
  const redemptions = () => read('redemptions', []);
  const codeOf = async p => `${p.id}-${await MLB.signId(p.id)}`;

  MLB.api = {
    /** 'local' = 本機模式；串接資料庫後改成 'remote'，頁面上的「本機資料」提示就會消失 */
    mode: 'local',

    /* ======================= 玩家端 ======================= */
    async currentPlayer() { return me(); },

    async findPlayer(contact) {
      return players()[MLB.normalizeContact(contact)] || null;
    },

    async login(contact) {
      const p = await this.findPlayer(contact);
      if (p) write('session', p.contact);
      return p;
    },

    async register(data) {
      const all = players();
      const contact = MLB.normalizeContact(data.contact);
      if (all[contact]) { write('session', contact); return all[contact]; }
      const p = {
        id: MLB.randomId(6), name: data.name, contact,
        gender: data.gender, age: data.age, city: data.city,
        createdAt: Date.now(), done: {}, tries: {}, cooldown: {},
      };
      all[contact] = p;
      write('players', all);
      write('session', contact);
      return p;
    },

    async logout() { localStorage.removeItem(K('session')); },

    async submitAnswer(taskId, choice) {
      const all = players();
      const p = all[read('session', null)];
      if (!p) throw new Error('not-logged-in');
      const t = MLB.task(taskId);
      if (!t) throw new Error('no-such-task');
      if (p.done[taskId]) return { correct: true, already: true, retryAt: 0, player: p };

      const now = Date.now();
      const until = p.cooldown?.[taskId] || 0;
      if (now < until) return { correct: false, already: false, retryAt: until, player: p };

      p.tries = p.tries || {}; p.cooldown = p.cooldown || {};
      p.tries[taskId] = (p.tries[taskId] || 0) + 1;
      const correct = Number(choice) === Number(t.answer); // ← 串接後改由後端判斷
      let retryAt = 0;
      if (correct) { p.done[taskId] = now; delete p.cooldown[taskId]; }
      else if (cfg.wrongCooldownSec > 0) { retryAt = now + cfg.wrongCooldownSec * 1000; p.cooldown[taskId] = retryAt; }
      write('players', all);
      return { correct, already: false, retryAt, player: p };
    },

    async getRedeemTicket() {
      const p = me();
      if (!p || MLB.points(p) < cfg.requiredPoints) return null;
      return { code: await codeOf(p) };
    },

    async getRedeemStatus() {
      const p = me();
      if (!p) return { redeemed: false, at: null };
      // 本機模式只查得到「同一台裝置」上的核銷紀錄；串接後改查資料庫
      const r = redemptions().find(x => x.code.startsWith(p.id + '-'));
      return { redeemed: !!r, at: r ? r.at : null };
    },

    async getStock() {
      // 本機模式沒有全站共用的庫存，所以 live=false，玩家端只會顯示「限量 N 份」
      return { total: cfg.prizeTotal, remaining: Math.max(0, cfg.prizeTotal - redemptions().length), live: false };
    },

    /* ==================== 工作人員 / 後台 ==================== */
    async staffLogin(password) {
      const ok = (await MLB.sha256Hex(password)) === cfg.staffPasswordHash;
      if (ok) sessionStorage.setItem(STAFF_KEY, '1');
      return ok;
    },
    staffLoggedIn() { return sessionStorage.getItem(STAFF_KEY) === '1'; },
    async staffLogout() { sessionStorage.removeItem(STAFF_KEY); },

    async checkCode(raw) {
      const code = MLB.parseCode(raw);
      if (!code) return { status: 'invalid', code: String(raw || '').trim().slice(0, 40), at: null };
      const [id, sig] = code.split('-');
      if ((await MLB.signId(id)) !== sig) return { status: 'invalid', code, at: null };
      const list = redemptions();
      const used = list.find(r => r.code === code);
      if (used) return { status: 'used', code, at: used.at };
      if (list.length >= cfg.prizeTotal) return { status: 'soldout', code, at: null };
      return { status: 'valid', code, at: null };
    },

    async redeem(code) {
      const chk = await this.checkCode(code);
      if (chk.status !== 'valid') return { ok: false, status: chk.status, at: chk.at };
      const list = redemptions();
      const at = Date.now();
      list.unshift({ code: chk.code, at });
      write('redemptions', list);
      return { ok: true, status: 'redeemed', at };
    },

    async undoRedeem(code) {
      write('redemptions', redemptions().filter(r => r.code !== code));
    },

    async listRedemptions() { return redemptions(); },

    /**
     * 儀表板統計。回傳：
     * {
     *   players:   參與人數,
     *   qualified: 已集滿點數的人數,
     *   redeemed:  已核銷份數,
     *   total:     紀念品總數,
     *   tasks: [{ id, tried: 挑戰人數, passed: 通過人數 }],
     * }
     */
    async getStats() {
      const list = Object.values(players());
      return {
        players: list.length,
        qualified: list.filter(p => MLB.points(p) >= cfg.requiredPoints).length,
        redeemed: redemptions().length,
        total: cfg.prizeTotal,
        tasks: MLB.tasks.map(t => ({
          id: t.id,
          tried: list.filter(p => (p.tries?.[t.id] || 0) > 0 || p.done?.[t.id]).length,
          passed: list.filter(p => p.done?.[t.id]).length,
        })),
      };
    },
  };
})(window.MLB);
