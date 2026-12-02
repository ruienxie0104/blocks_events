/* =========================================================
 * 後台管理（主辦單位／管理員專用）
 *   活動數據、玩家資料（查看與下載）、核銷紀錄、帳號管理
 * 工作人員帳號不能登入這裡，現場核銷請用核銷頁（/staff/）。
 * 資料一律透過 MLB.api 存取後端。
 * ========================================================= */
(async function () {
  const { api, esc, toast, fmtTime, lang, task, modal, bo } = MLB;
  const { field, shake } = bo;
  const app = document.getElementById('app');
  const tabsEl = document.getElementById('tabs');
  const whoEl = document.getElementById('who');

  const TABS = [
    { id: 'stats', label: '📊 活動數據' },
    { id: 'players', label: '👥 玩家資料' },
    { id: 'redemptions', label: '🎁 核銷紀錄' },
    { id: 'accounts', label: '🔑 帳號管理' },
  ];

  let me = null;
  const call = bo.caller(() => { me = null; viewLogin(); });
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  /* ======================= 啟動 ======================= */
  try {
    await api.boot();
  } catch (err) {
    return bo.bootError(app, err);
  }

  async function start() {
    const d = await api.staffMe().catch(err => { toast(err.message, 'err'); return null; });
    if (!d) return;
    if (d.staff) { me = d.staff; route(); }
    else if (d.needsSetup) viewSetup();
    else viewLogin();
  }

  /* ======================= 登入 / 初始設定 ======================= */
  function bare() {
    tabsEl.hidden = true;
    whoEl.innerHTML = '';
  }

  function viewLogin() {
    bare();
    bo.loginView(app, {
      title: '後台登入',
      intro: '主辦單位管理員專用。',
      area: 'admin',
      footer: '<p class="mt-5 text-sm text-center text-ink/70">現場工作人員請到 <a class="underline font-bold" href="../staff/">核銷頁</a> 登入</p>',
      onLogin(staff) { me = staff; location.hash = ''; route(); },
    });
  }

  function viewSetup() {
    bare();
    app.innerHTML = `
      <div class="brick p-6 mt-8 max-w-sm mx-auto view-enter">
        <h1 class="text-xl font-black mb-1">建立第一個管理員</h1>
        <p class="text-sm text-ink/70 mb-5">目前還沒有任何後台帳號。請輸入 <code>api/config.php</code> 裡的 <code>setup_key</code>，建立管理員帳號。建立後此頁面會自動關閉。</p>
        <form id="setup" class="space-y-4">
          ${field('設定金鑰（setup_key）', '<input name="setup_key" class="field mt-1" autocomplete="off" required>')}
          ${field('帳號（英文或數字）', '<input name="username" class="field mt-1" autocomplete="username" autocapitalize="off" required>')}
          ${field('顯示名稱', '<input name="display_name" class="field mt-1" required placeholder="例如：王小明">')}
          ${field('密碼（至少 8 個字）', '<input type="password" name="password" class="field mt-1" autocomplete="new-password" required>')}
          ${field('再輸入一次密碼', '<input type="password" name="password2" class="field mt-1" autocomplete="new-password" required>')}
          <button class="btn btn-red w-full">建立管理員</button>
        </form>
      </div>`;
    const form = app.querySelector('#setup');
    form.onsubmit = async e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(form));
      if (d.password !== d.password2) { shake(form); return toast('兩次密碼不一致', 'err'); }
      try {
        me = (await api.setup(d)).staff;
        toast('管理員已建立，建議把 config.php 的 setup_key 改回空字串', 'ok');
        route();
      } catch (err) { shake(form); toast(err.message, 'err'); }
    };
  }

  /** 在核銷頁登入過的工作人員帳號，打開後台時看到的畫面 */
  function viewNotAdmin() {
    bare();
    app.innerHTML = `
      <div class="brick p-6 mt-8 max-w-sm mx-auto text-center view-enter">
        <p class="text-4xl" aria-hidden="true">🔒</p>
        <p class="font-black text-lg mt-2">這是工作人員帳號</p>
        <p class="text-sm text-ink/70 mt-2">後台只開放主辦單位管理員使用。現場核銷請到核銷頁。</p>
        <div class="grid gap-3 mt-5">
          <a class="btn btn-red" href="../staff/">📷 前往核銷頁</a>
          <button class="btn btn-white" id="switch">登出，改用管理員帳號</button>
        </div>
      </div>`;
    app.querySelector('#switch').onclick = async () => {
      await api.staffLogout().catch(() => {});
      me = null;
      viewLogin();
    };
  }

  /* ======================= 外框、分頁 ======================= */
  function renderChrome(current) {
    bo.whoBar(whoEl, me, {
      call,
      onLogout: () => { me = null; viewLogin(); },
      extra: '<a class="btn btn-white btn-sm !text-ink" href="../staff/" title="開啟現場核銷頁">📷<span class="hidden md:inline"> 核銷頁</span></a>',
    });
    tabsEl.hidden = false;
    tabsEl.innerHTML = TABS.map(t => `
      <a href="#${t.id}" role="tab" aria-selected="${t.id === current}"
         class="shrink-0 px-4 py-2.5 font-black text-sm rounded-t-lg ${t.id === current ? 'bg-[#FFF9EC] text-ink' : 'text-white/70 hover:text-white'}">${t.label}</a>`).join('');
  }

  function route() {
    if (!me) return;
    if (me.role !== 'admin') return viewNotAdmin();
    let id = location.hash.slice(1);
    if (!TABS.some(t => t.id === id)) id = 'stats';
    renderChrome(id);
    app.innerHTML = '';
    ({ stats: viewStats, players: viewPlayers, redemptions: viewRedemptions, accounts: viewAccounts })[id]();
  }
  window.addEventListener('hashchange', route);

  async function undo(code, after) {
    if (!confirm(`確定撤銷 ${code} 的核銷？\n庫存會加回 1 份，該玩家可以再兌換一次。`)) return;
    try {
      await call(() => api.undoRedeem(code));
      toast('已撤銷', 'ok');
      after();
    } catch { /* 已提示 */ }
  }

  /* ======================= 活動數據 ======================= */
  async function viewStats() {
    app.innerHTML = `<p class="text-center py-10 text-ink/60">讀取中…</p>`;
    let s;
    try { s = await call(() => api.stats()); } catch { return; }

    const kpi = (label, value, sub = '') => `
      <div class="brick brick-sm p-4 text-center">
        <p class="text-xs font-bold text-ink/70">${label}</p>
        <p class="font-pixel text-2xl mt-2">${value}</p>
        <p class="text-xs text-ink/60 mt-2 min-h-4">${sub}</p>
      </div>`;

    app.innerHTML = `
      <div class="view-enter space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm text-ink/60">更新於 ${fmtTime(Date.now())}</p>
          <div class="flex gap-2">
            <button id="reload" class="btn btn-white btn-sm">↻ 更新</button>
            <button id="export-stats" class="btn btn-white btn-sm">匯出統計 CSV</button>
          </div>
        </div>
        <section class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          ${kpi('參與人數', s.players)}
          ${kpi(`集滿 ${s.requiredPoints} 點`, s.qualified, `佔參與者 ${pct(s.qualified, s.players)}%`)}
          ${kpi('已核銷', s.redeemed, `剩餘 ${s.total - s.redeemed} / ${s.total} 份`)}
          ${kpi('核銷率', pct(s.redeemed, s.qualified) + '%', '已核銷 ÷ 集滿人數')}
        </section>

        <div class="grid lg:grid-cols-[1.4fr_1fr] gap-6 items-start">
          <section class="brick p-5">
            <h2 class="text-lg font-black mb-1">各關卡通過率</h2>
            <p class="text-xs text-ink/60 mb-4">通過率 = 答對人數 ÷ 作答過該關的人數</p>
            <ul class="space-y-3">
              ${s.tasks.map(r => {
                const t = task(r.id), l = t && lang(t.lang);
                if (!t) return '';
                const rate = pct(r.passed, r.tried);
                return `
                  <li>
                    <div class="flex items-center gap-2 text-sm mb-1">
                      <span class="lang-chip !w-7 !h-7 text-xs shrink-0" style="background:${l.color}">${l.short}</span>
                      <span class="font-bold truncate">${r.id}. ${esc(t.title)}</span>
                      <span class="ml-auto shrink-0 text-ink/70">${r.passed} / ${r.tried} 人</span>
                      <span class="font-pixel text-xs w-12 text-right shrink-0">${r.tried ? rate + '%' : '—'}</span>
                    </div>
                    <div class="h-3 border-2 border-ink rounded bg-white overflow-hidden">
                      <div class="h-full" style="width:${rate}%;background:${l.color}"></div>
                    </div>
                  </li>`;
              }).join('')}
            </ul>
          </section>

          <section class="brick p-5">
            <h2 class="text-lg font-black mb-4">每日報名與核銷</h2>
            ${s.daily.length ? `
              <div class="max-h-[28rem] overflow-y-auto border-2 border-ink rounded-lg">
                <table class="tbl"><thead><tr><th>日期</th><th class="text-right">新報名</th><th class="text-right">核銷</th></tr></thead>
                <tbody>${s.daily.map(d => `<tr><td>${d.day}</td><td class="text-right">${d.registered}</td><td class="text-right">${d.redeemed}</td></tr>`).join('')}</tbody></table>
              </div>` : `<p class="text-sm text-ink/60 py-6 text-center">尚無資料</p>`}
          </section>
        </div>
      </div>`;

    app.querySelector('#reload').onclick = viewStats;
    app.querySelector('#export-stats').onclick = () => {
      const rows = [
        ['項目', '數值'],
        ['參與人數', s.players],
        [`集滿 ${s.requiredPoints} 點人數`, s.qualified],
        ['已核銷份數', s.redeemed],
        ['紀念品總數', s.total],
        ['核銷率（已核銷÷集滿人數）', pct(s.redeemed, s.qualified) + '%'],
        [],
        ['關卡', '類別', '名稱', '作答人數', '通過人數', '通過率'],
        ...s.tasks.map(r => { const t = task(r.id); return [r.id, t ? lang(t.lang).name : '', t ? t.title : '', r.tried, r.passed, r.tried ? pct(r.passed, r.tried) + '%' : '']; }),
        [],
        ['日期', '新報名', '核銷'],
        ...s.daily.map(d => [d.day, d.registered, d.redeemed]),
      ];
      downloadCSV(rows, '活動統計');
    };
  }

  function downloadCSV(rows, name) {
    const csv = '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${name}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ======================= 共用：列表搜尋 + 分頁 ======================= */
  function pager(total, page, size, go) {
    const pages = Math.max(1, Math.ceil(total / size));
    const wrap = document.createElement('div');
    wrap.className = 'flex items-center justify-between gap-3 mt-4 text-sm';
    wrap.innerHTML = `
      <span class="text-ink/60">共 ${total} 筆・第 ${page} / ${pages} 頁</span>
      <span class="flex gap-2">
        <button class="btn btn-white btn-sm" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>◀ 上一頁</button>
        <button class="btn btn-white btn-sm" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''}>下一頁 ▶</button>
      </span>`;
    wrap.querySelectorAll('[data-p]').forEach(b => (b.onclick = () => go(Number(b.dataset.p))));
    return wrap;
  }

  function debounce(fn, ms = 300) {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }

  /* ======================= 玩家資料 ======================= */
  function viewPlayers() {
    const state = { q: '', filter: 'all', page: 1 };
    app.innerHTML = `
      <div class="view-enter brick p-5">
        <div class="flex flex-wrap items-end gap-3 mb-4">
          <h2 class="text-lg font-black mr-auto">玩家資料</h2>
          <input id="q" class="field !w-56 !py-2" placeholder="搜尋姓名、手機、Email、兌換碼" aria-label="搜尋">
          <select id="filter" class="field !w-auto !py-2" aria-label="篩選">
            <option value="all">全部玩家</option>
            <option value="qualified">已集滿點數</option>
            <option value="unredeemed">已集滿、未兌換</option>
            <option value="redeemed">已兌換</option>
          </select>
          <a id="download" class="btn btn-sm" href="#">⬇ 下載 CSV</a>
        </div>
        <div id="list" class="overflow-x-auto border-2 border-ink rounded-lg bg-white"></div>
        <div id="pager"></div>
      </div>`;
    const need = MLB.config.requiredPoints;
    const download = app.querySelector('#download');

    async function load() {
      download.href = api.exportUrl('players', { q: state.q, filter: state.filter });
      let d;
      try { d = await call(() => api.players(state)); } catch { return; }
      app.querySelector('#list').innerHTML = d.rows.length ? `
        <table class="tbl">
          <thead><tr><th>#</th><th>姓名或暱稱</th><th>手機號碼</th><th>Email</th><th>性別／年齡／縣市</th><th>報名時間</th><th>點數</th><th>已完成關卡</th><th>兌換</th></tr></thead>
          <tbody>${d.rows.map(r => `
            <tr>
              <td class="text-ink/50">${r.id}</td>
              <td class="font-bold">${esc(r.name)}</td>
              <td class="whitespace-nowrap">${esc(r.phone)}</td>
              <td>${r.email ? esc(r.email) : '<span class="text-ink/40">—</span>'}</td>
              <td class="whitespace-nowrap">${esc(r.gender)}／${esc(r.age)}／${esc(r.city)}</td>
              <td class="whitespace-nowrap">${fmtTime(r.createdAt)}</td>
              <td><b class="${r.points >= need ? 'text-mint' : ''}">${r.points}</b></td>
              <td class="whitespace-nowrap">${r.tasks.map(id => { const t = task(id); return t ? `<span class="lang-chip !w-6 !h-6 text-[10px] mr-0.5" style="background:${lang(t.lang).color}" title="${esc(t.title)}">${id}</span>` : id; }).join('') || '—'}</td>
              <td class="whitespace-nowrap">${r.redeemedAt
                ? `<span class="chip chip-done">✓ ${fmtTime(r.redeemedAt).slice(5)}</span><br><span class="text-xs text-ink/60">${esc(r.redeemedBy || '')}</span>`
                : r.points >= need ? `<span class="chip chip-ok">未兌換</span>` : '<span class="text-ink/40">—</span>'}
                <br><span class="font-pixel text-[9px] text-ink/50">${esc(r.code)}</span></td>
            </tr>`).join('')}</tbody>
        </table>` : `<p class="text-sm text-ink/60 py-10 text-center">沒有符合的玩家</p>`;
      const p = app.querySelector('#pager');
      p.innerHTML = '';
      p.append(pager(d.total, d.page, d.pageSize, n => { state.page = n; load(); }));
    }

    app.querySelector('#q').oninput = debounce(e => { state.q = e.target.value.trim(); state.page = 1; load(); });
    app.querySelector('#filter').onchange = e => { state.filter = e.target.value; state.page = 1; load(); };
    load();
  }

  /* ======================= 核銷紀錄 ======================= */
  function viewRedemptions() {
    const state = { q: '', page: 1 };
    app.innerHTML = `
      <div class="view-enter brick p-5">
        <div class="flex flex-wrap items-end gap-3 mb-4">
          <h2 class="text-lg font-black mr-auto">核銷紀錄</h2>
          <input id="q" class="field !w-56 !py-2" placeholder="搜尋姓名、手機、兌換碼" aria-label="搜尋">
          <a class="btn btn-sm" href="${api.exportUrl('redemptions')}">⬇ 下載 CSV</a>
        </div>
        <div id="list" class="overflow-x-auto border-2 border-ink rounded-lg bg-white"></div>
        <div id="pager"></div>
      </div>`;

    async function load() {
      let d;
      try { d = await call(() => api.redemptions(state)); } catch { return; }
      app.querySelector('#list').innerHTML = d.rows.length ? `
        <table class="tbl">
          <thead><tr><th>核銷時間</th><th>兌換碼</th><th>姓名或暱稱</th><th>手機號碼</th><th>核銷人員</th><th></th></tr></thead>
          <tbody>${d.rows.map(r => `
            <tr>
              <td class="whitespace-nowrap">${fmtTime(r.at)}</td>
              <td class="font-pixel text-[10px] whitespace-nowrap">${esc(r.code)}</td>
              <td class="font-bold">${esc(r.name)}</td>
              <td class="whitespace-nowrap">${esc(r.phone)}</td>
              <td>${esc(r.staff || '（已刪除的帳號）')}</td>
              <td><button class="text-xs underline text-brick" data-undo="${esc(r.code)}">撤銷</button></td>
            </tr>`).join('')}</tbody>
        </table>` : `<p class="text-sm text-ink/60 py-10 text-center">沒有核銷紀錄</p>`;
      app.querySelectorAll('[data-undo]').forEach(b => (b.onclick = () => undo(b.dataset.undo, load)));
      const p = app.querySelector('#pager');
      p.innerHTML = '';
      p.append(pager(d.total, d.page, d.pageSize, n => { state.page = n; load(); }));
    }

    app.querySelector('#q').oninput = debounce(e => { state.q = e.target.value.trim(); state.page = 1; load(); });
    load();
  }

  /* ======================= 帳號管理 ======================= */
  async function viewAccounts() {
    let d;
    try { d = await call(() => api.staffList()); } catch { return; }
    app.innerHTML = `
      <div class="view-enter brick p-5">
        <div class="flex flex-wrap items-center gap-3 mb-4">
          <h2 class="text-lg font-black mr-auto">帳號管理</h2>
          <button class="btn btn-red btn-sm" id="add">＋ 新增帳號</button>
        </div>
        <p class="text-xs text-ink/60 mb-3">「工作人員」只能登入核銷頁（<code>/staff/</code>），負責掃碼核銷與查看庫存；「管理員」可以登入後台，查看與下載玩家資料、管理帳號。停用的帳號會立即無法登入。</p>
        <div class="overflow-x-auto border-2 border-ink rounded-lg bg-white">
          <table class="tbl">
            <thead><tr><th>帳號</th><th>顯示名稱</th><th>權限</th><th>狀態</th><th>最後登入</th><th class="text-right">核銷數</th><th></th></tr></thead>
            <tbody>${d.rows.map(r => `
              <tr class="${r.active ? '' : 'opacity-50'}">
                <td class="font-bold">${esc(r.username)}${r.id === me.id ? ' <span class="text-xs text-ink/50">（我）</span>' : ''}</td>
                <td>${esc(r.display_name)}</td>
                <td><span class="chip ${r.role === 'admin' ? 'chip-done' : 'chip-ok'}">${r.role === 'admin' ? '管理員' : '工作人員'}</span></td>
                <td>${r.active ? '啟用' : '停用'}</td>
                <td class="whitespace-nowrap">${r.lastLogin ? fmtTime(r.lastLogin) : '—'}</td>
                <td class="text-right">${r.redeemed}</td>
                <td><button class="text-xs underline" data-edit="${r.id}">編輯</button></td>
              </tr>`).join('')}</tbody>
          </table>
        </div>
      </div>`;
    app.querySelector('#add').onclick = () => accountModal(null);
    app.querySelectorAll('[data-edit]').forEach(b => (b.onclick = () => accountModal(d.rows.find(r => r.id === Number(b.dataset.edit)))));
  }

  function accountModal(acc) {
    const isNew = !acc;
    const self = acc && acc.id === me.id;
    const m = modal({
      title: isNew ? '新增帳號' : `編輯帳號：${acc.username}`,
      html: `
        <form class="space-y-4">
          ${isNew ? field('帳號（3–30 個英文、數字或 _ . -）', '<input name="username" class="field mt-1" autocapitalize="off" spellcheck="false" required data-autofocus>') : ''}
          ${field('顯示名稱', `<input name="display_name" class="field mt-1" required value="${esc(acc?.display_name || '')}" placeholder="例如：服務台 A">`)}
          ${field('權限', `<select name="role" class="field mt-1" ${self ? 'disabled' : ''}>
              <option value="staff" ${acc?.role !== 'admin' ? 'selected' : ''}>工作人員（只能核銷）</option>
              <option value="admin" ${acc?.role === 'admin' ? 'selected' : ''}>管理員（後台全部功能）</option></select>`)}
          ${isNew || self ? '' : `<label class="flex items-center gap-2 font-bold text-sm"><input type="checkbox" name="active" class="size-5" ${acc.active ? 'checked' : ''}> 啟用此帳號</label>`}
          ${self ? '' : field(isNew ? '密碼（至少 8 個字）' : '重設密碼（不改請留空）', `<input type="password" name="password" class="field mt-1" autocomplete="new-password" ${isNew ? 'required' : ''}>`)}
          ${self ? '<p class="text-xs text-ink/60">不能變更自己的權限或停用自己；改自己的密碼請用右上角「改密碼」。</p>' : ''}
          <button class="btn btn-red w-full">${isNew ? '建立' : '儲存'}</button>
        </form>`,
    });
    const form = m.el.querySelector('form');
    (form.username || form.display_name).focus();
    form.onsubmit = async e => {
      e.preventDefault();
      const data = {
        id: acc?.id,
        username: form.username?.value.trim(),
        display_name: form.display_name.value.trim(),
        role: self ? 'admin' : form.role.value,
        active: form.active ? form.active.checked : true,
        password: self ? '' : form.password.value,
      };
      try {
        await call(() => api.staffSave(data));
        toast(isNew ? '帳號已建立' : '已儲存', 'ok');
        m.close();
        viewAccounts();
      } catch { shake(form); }
    };
  }

  start();
})();
