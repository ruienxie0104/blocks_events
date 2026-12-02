/* =========================================================
 * 資料存取層（MLB.api）：所有頁面都透過這裡呼叫後端 PHP API
 * 後端位置：與網站同一台主機的 api/index.php
 * 每個方法都是 async；失敗時丟出 MLB.ApiError（含 .code 與中文 .message）
 * ========================================================= */
window.MLB = window.MLB || {};

(function (MLB) {
  // 依本檔位置推算 API 網址，首頁（/）與後台（/admin/）都能正確找到
  const API_URL = new URL('../api/index.php', document.currentScript.src).href;

  class ApiError extends Error {
    constructor(status, code, message) {
      super(message || '系統忙碌中，請稍後再試');
      this.status = status;
      this.code = code;
    }
  }

  function url(action, params = {}) {
    const u = new URL(API_URL);
    u.searchParams.set('action', action);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, v);
    return u.href;
  }

  async function request(action, { body, params } = {}) {
    let res;
    try {
      res = await fetch(url(action, params), body === undefined
        ? { credentials: 'same-origin' }
        : {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'mlb' },
            body: JSON.stringify(body),
          });
    } catch {
      throw new ApiError(0, 'network', '網路連線不穩，請稍後再試');
    }
    let data = null;
    try { data = await res.json(); } catch { /* 非 JSON 回應 */ }
    if (!res.ok || !data || data.ok === false) {
      throw new ApiError(res.status, data?.error || 'server_error', data?.message);
    }
    return data;
  }

  const get = (action, params) => request(action, { params });
  const post = (action, body = {}) => request(action, { body });

  let booted = null;

  MLB.ApiError = ApiError;
  MLB.api = {
    /** 載入關卡內容與遊戲規則（每頁開始時呼叫一次） */
    boot() {
      if (!booted) {
        booted = get('content').then(d => {
          MLB.languages = d.languages;
          MLB.tasks = d.tasks;
          MLB.form = d.form;
          Object.assign(MLB.config, d.rules);
          return d;
        }).catch(err => { booted = null; throw err; });
      }
      return booted;
    },

    /* ======================= 玩家端 ======================= */
    async currentPlayer() { return (await get('me')).player; },
    /** 快速登入／進度查詢：查得到回傳玩家，查不到回傳 null */
    async login(phone) { return (await post('login', { phone })).player; },
    /** 回傳 { player, existing } */
    async register(data) {
      const d = await post('register', { ...data, agree: true });
      return { player: d.player, existing: d.existing };
    },
    async logout() { await post('logout'); },
    /** choice 為第幾個選項（從 1 開始）；回傳 { correct, already, retryAt, player } */
    async submitAnswer(taskId, choice) { return post('answer', { task_id: taskId, choice }); },
    /** 集滿點數才有：{ code, redeemed, redeemedAt }，否則 null */
    async getRedeemTicket() { return (await get('ticket')).ticket; },
    async getStock() { const d = await get('stock'); return { total: d.total, remaining: d.remaining, live: true }; },

    /* ==================== 工作人員 / 後台 ==================== */
    staffMe: () => get('staff_me'),
    setup: data => post('setup', data),
    /** area = 'admin' 時只允許管理員帳號（後台）；核銷頁不帶 */
    async staffLogin(username, password, area = '') { return (await post('staff_login', { username, password, area })).staff; },
    staffLogout: () => post('staff_logout'),
    changePassword: (oldPw, newPw) => post('change_password', { old: oldPw, new: newPw }),
    checkCode: code => post('check_code', { code }),
    redeem: code => post('redeem', { code }),
    undoRedeem: code => post('undo_redeem', { code }),
    redemptions: params => get('redemptions', params),
    stats: () => get('stats'),
    players: params => get('players', params),
    staffList: () => get('staff_list'),
    staffSave: data => post('staff_save', data),
    /** 匯出 CSV 的下載網址（kind = players | redemptions） */
    exportUrl: (kind, params) => url('export_' + kind, params),
  };
})(window.MLB);
