/* =========================================================
 * 後台管理端（Admin & Staff Scanner）
 *   工作人員（staff）：現場核銷
 *   管理員（admin） ：現場核銷、活動數據、玩家資料、核銷紀錄、帳號管理
 * 資料一律透過 MLB.api 存取後端。
 * ========================================================= */
(async function () {
  const { api, esc, toast, fmtTime, lang, task, modal } = MLB;
  const app = document.getElementById('app');
  const tabsEl = document.getElementById('tabs');
  const whoEl = document.getElementById('who');

  const TABS = [
    { id: 'scan', label: '📷 現場核銷', admin: false },
    { id: 'stats', label: '📊 活動數據', admin: true },
    { id: 'players', label: '👥 玩家資料', admin: true },
    { id: 'redemptions', label: '🎁 核銷紀錄', admin: true },
    { id: 'accounts', label: '🔑 帳號管理', admin: true },
  ];

  let me = null;
  let undoMinutes = 10;
  let scanner = null, scanning = false, handling = false, lastScan = { text: '', at: 0 };

  const isAdmin = () => me?.role === 'admin';
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const field = (label, html) => `<label class="block"><span class="font-bold text-sm">${label}</span>${html}</label>`;

  /** 呼叫 API；登入過期時自動回到登入畫面 */
  async function call(fn) {
    try {
      return await fn();
    } catch (err) {
      if (err.status === 401) {
        await stopScan();
        me = null;
        toast('登入已過期，請重新登入', 'err');
        viewLogin();
      } else {
        toast(err.message, 'err');
      }
      throw err;
    }
  }

  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

  /* ======================= 啟動 ======================= */
  try {
    await api.boot();
  } catch (err) {
    app.innerHTML = `<div class="brick p-6 text-center max-w-md mx-auto mt-8"><p class="font-black text-lg">連不上伺服器</p>
      <p class="text-sm mt-1">${esc(err.message)}</p><button class="btn mt-4" onclick="location.reload()">重新整理</button></div>`;
    return;
  }

  async function start() {
    const d = await api.staffMe().catch(err => { toast(err.message, 'err'); return null; });
    if (!d) return;
    undoMinutes = d.undoMinutes;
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
    app.innerHTML = `
      <div class="brick p-6 mt-8 max-w-sm mx-auto view-enter">
        <h1 class="text-xl font-black mb-1">後台登入</h1>
        <p class="text-sm text-ink/70 mb-5">工作人員與管理員請使用個人帳號登入。</p>
        <form id="login" class="space-y-4">
          ${field('帳號', '<input name="username" class="field mt-1" autocomplete="username" autocapitalize="off" spellcheck="false" required>')}
          ${field('密碼', '<input type="password" name="password" class="field mt-1" autocomplete="current-password" required>')}
          <button class="btn btn-ink w-full">登入</button>
        </form>
      </div>`;
    const form = app.querySelector('#login');
    form.username.focus();
    form.onsubmit = async e => {
      e.preventDefault();
      try {
        me = await api.staffLogin(form.username.value.trim(), form.password.value);
        toast(`歡迎，${me.display_name}`, 'ok');
        location.hash = '';
        route();
      } catch (err) {
        form.password.value = '';
        form.password.classList.add('invalid');
        shake(form);
        toast(err.message, 'err');
      }
    };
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

  /* ======================= 外框、分頁 ======================= */
  function renderChrome(current) {
    whoEl.innerHTML = `
      <span class="hidden sm:inline font-bold">${esc(me.display_name)}</span>
      <span class="chip ${isAdmin() ? 'chip-done' : 'chip-ok'} !text-ink">${isAdmin() ? '管理員' : '工作人員'}</span>
      <button class="btn btn-white btn-sm !text-ink" id="pw">改密碼</button>
      <button class="btn btn-white btn-sm !text-ink" id="out">登出</button>`;
    whoEl.querySelector('#pw').onclick = changePasswordModal;
    whoEl.querySelector('#out').onclick = async () => {
      await stopScan();
      await api.staffLogout().catch(() => {});
      me = null;
      viewLogin();
    };
    const visible = TABS.filter(t => !t.admin || isAdmin());
    tabsEl.hidden = visible.length < 2;
    tabsEl.innerHTML = visible.map(t => `
      <a href="#${t.id}" role="tab" aria-selected="${t.id === current}"
         class="shrink-0 px-4 py-2.5 font-black text-sm rounded-t-lg ${t.id === current ? 'bg-[#FFF9EC] text-ink' : 'text-white/70 hover:text-white'}">${t.label}</a>`).join('');
  }

  async function route() {
    if (!me) return;
    await stopScan();
    let id = location.hash.slice(1) || 'scan';
    const t = TABS.find(x => x.id === id);
    if (!t || (t.admin && !isAdmin())) id = 'scan';
    renderChrome(id);
    app.innerHTML = '';
    ({ scan: viewScan, stats: viewStats, players: viewPlayers, redemptions: viewRedemptions, accounts: viewAccounts })[id]();
  }
  window.addEventListener('hashchange', route);

  function changePasswordModal() {
    const m = modal({
      title: '修改我的密碼',
      html: `
        <form class="space-y-4">
          ${field('目前的密碼', '<input type="password" name="old" class="field mt-1" autocomplete="current-password" required data-autofocus>')}
          ${field('新密碼（至少 8 個字）', '<input type="password" name="new" class="field mt-1" autocomplete="new-password" required>')}
          ${field('再輸入一次新密碼', '<input type="password" name="new2" class="field mt-1" autocomplete="new-password" required>')}
          <p class="text-xs text-ink/60">修改後，其他裝置上的登入會被登出。</p>
          <button class="btn btn-red w-full">儲存</button>
        </form>`,
    });
    const form = m.el.querySelector('form');
    form.old.focus();
    form.onsubmit = async e => {
      e.preventDefault();
      if (form.new.value !== form.new2.value) { shake(form); return toast('兩次新密碼不一致', 'err'); }
      try {
        await call(() => api.changePassword(form.old.value, form.new.value));
        toast('密碼已更新', 'ok');
        m.close();
      } catch { shake(form); }
    };
  }

  /* ======================= 現場核銷 ======================= */
  function viewScan() {
    app.innerHTML = `
      <div class="view-enter grid lg:grid-cols-[1fr_1fr] gap-6 items-start">
        <div class="space-y-6">
          <section class="brick p-5" id="stock"></section>
          <section class="brick p-5">
            <div class="flex items-center justify-between mb-3 gap-2">
              <h2 class="text-lg font-black">掃描兌換 QR Code</h2>
              <button id="scan-toggle" class="btn btn-blue btn-sm shrink-0">📷 開啟相機</button>
            </div>
            <div id="reader" hidden></div>
            <form id="manual" class="mt-4 flex gap-2">
              <input name="code" class="field font-pixel text-sm uppercase" placeholder="或輸入兌換碼" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="兌換碼">
              <button class="btn btn-sm shrink-0">查詢</button>
            </form>
          </section>
          <section id="result" aria-live="assertive"></section>
        </div>
        <section class="brick p-5">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-lg font-black">我最近的核銷</h2>
            <button class="btn btn-white btn-sm" id="reload-mine">↻ 更新</button>
          </div>
          <p class="text-xs text-ink/60 mb-3">按錯時可在 ${undoMinutes} 分鐘內撤銷自己的核銷${isAdmin() ? '（管理員不受時間限制）' : '，超過時間請找管理員'}。</p>
          <div id="mine"></div>
        </section>
      </div>`;
    app.querySelector('#scan-toggle').onclick = () => (scanning ? stopScan() : startScan());
    app.querySelector('#manual').onsubmit = e => {
      e.preventDefault();
      const v = e.target.code.value;
      if (v.trim()) handleCode(v);
    };
    app.querySelector('#reload-mine').onclick = refreshScan;
    refreshScan();
  }

  async function refreshScan() {
    const [stock, mine] = await Promise.all([
      call(() => api.getStock()),
      call(() => api.redemptions({ mine: 1 })),
    ]).catch(() => []);
    if (!stock) return;
    const used = stock.total - stock.remaining;
    const stockEl = app.querySelector('#stock');
    if (!stockEl) return;
    stockEl.innerHTML = `
      <div class="grid grid-cols-2 gap-4 text-center">
        <div><p class="text-sm font-bold text-ink/70">已核銷</p><p class="font-pixel text-3xl mt-2">${used}</p></div>
        <div><p class="text-sm font-bold text-ink/70">剩餘庫存</p><p class="font-pixel text-3xl mt-2 ${stock.remaining <= 20 ? 'text-brick' : 'text-mint'}">${stock.remaining}</p></div>
      </div>
      <div class="mt-4 h-5 border-[2.5px] border-ink rounded-md bg-white overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax="${stock.total}" aria-valuenow="${used}">
        <div class="h-full bg-sun ${used ? 'border-r-[2.5px] border-ink' : ''}" style="width:${Math.min(100, pct(used, stock.total))}%"></div>
      </div>
      <p class="mt-2 text-xs text-ink/60 text-right">全站即時庫存・總數 ${stock.total} 份</p>`;
    const now = Date.now();
    app.querySelector('#mine').innerHTML = mine.rows.length
      ? `<ul class="divide-y-2 divide-ink/10">${mine.rows.slice(0, 30).map(r => {
          const canUndo = isAdmin() || now - r.at <= undoMinutes * 60000;
          return `
            <li class="py-2.5 flex items-center gap-3 text-sm">
              <div class="min-w-0">
                <p class="font-bold truncate">${esc(r.name)} <span class="font-medium text-ink/60">${esc(r.contact)}</span></p>
                <p class="font-pixel text-[10px] mt-1">${esc(r.code)}</p>
              </div>
              <span class="text-ink/60 ml-auto shrink-0">${fmtTime(r.at).slice(5)}</span>
              ${canUndo ? `<button class="text-xs underline text-brick shrink-0" data-undo="${esc(r.code)}">撤銷</button>` : ''}
            </li>`;
        }).join('')}</ul>`
      : `<p class="text-sm text-ink/60 py-6 text-center">還沒有核銷紀錄</p>`;
    app.querySelectorAll('#mine [data-undo]').forEach(b => (b.onclick = () => undo(b.dataset.undo, refreshScan)));
  }

  async function undo(code, after) {
    if (!confirm(`確定撤銷 ${code} 的核銷？\n庫存會加回 1 份，該玩家可以再兌換一次。`)) return;
    try {
      await call(() => api.undoRedeem(code));
      toast('已撤銷', 'ok');
      after();
    } catch { /* 已提示 */ }
  }

  async function startScan() {
    if (typeof Html5Qrcode === 'undefined') return toast('掃描元件載入失敗，請改用手動輸入', 'err');
    const reader = app.querySelector('#reader');
    reader.hidden = false;
    try {
      scanner = new Html5Qrcode('reader');
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 230, height: 230 } }, onScan, () => {});
      scanning = true;
      app.querySelector('#scan-toggle').textContent = '⏹ 停止';
    } catch (err) {
      reader.hidden = true;
      scanner = null;
      toast('無法開啟相機，請確認已允許相機權限（網址需為 https）', 'err');
      console.warn(err);
    }
  }

  async function stopScan() {
    if (scanner && scanning) { try { await scanner.stop(); scanner.clear(); } catch { /* 忽略 */ } }
    scanner = null;
    scanning = false;
    handling = false;
    const btn = app.querySelector('#scan-toggle');
    if (btn) btn.textContent = '📷 開啟相機';
    const reader = app.querySelector('#reader');
    if (reader) reader.hidden = true;
  }

  function onScan(text) {
    const now = Date.now();
    if (handling || (text === lastScan.text && now - lastScan.at < 4000)) return;
    lastScan = { text, at: now };
    navigator.vibrate?.(80);
    handleCode(text);
  }

  async function handleCode(raw) {
    handling = true;
    const box = app.querySelector('#result');
    let res;
    try { res = await call(() => api.checkCode(raw)); }
    catch { handling = false; return; }

    const who = res.player
      ? `<p class="mt-2 text-sm">玩家：<b>${esc(res.player.name)}</b>　${esc(res.player.contact)}　<span class="text-ink/60">${res.player.points} 點</span></p>` : '';
    const card = (bg, icon, title, body, actions = '') => `
      <div class="brick p-5 view-enter" style="background:${bg}">
        <div class="flex items-start gap-3">
          <span class="text-4xl" aria-hidden="true">${icon}</span>
          <div class="flex-1 min-w-0">
            <p class="text-xl font-black">${title}</p>
            ${res.code ? `<p class="font-pixel text-sm mt-2 break-all">${esc(res.code)}</p>` : ''}
            ${who}
            <p class="mt-2 text-sm">${body}</p>
          </div>
        </div>
        <div class="mt-4 grid ${actions ? 'grid-cols-2' : ''} gap-3">${actions}<button class="btn btn-white" data-dismiss>${actions ? '取消' : '繼續掃描'}</button></div>
      </div>`;

    const views = {
      invalid: () => card('#FFE3DE', '⛔', '無效的兌換碼', '這不是本活動的兌換 QR Code，或兌換碼輸入錯誤。'),
      used: () => card('#FFE3DE', '⚠️', '已兌換過', `已於 <b>${fmtTime(res.at)}</b> 由 ${esc(res.by || '（已刪除的帳號）')} 核銷，不可重複領取。`),
      not_qualified: () => card('#FFF0CC', '🔒', '尚未集滿點數', `需集滿 ${res.need} 點才能兌換。`),
      soldout: () => card('#FFF0CC', '📦', '紀念品已全數兌換完畢', '已達庫存上限，無法再核銷。'),
      valid: () => card('#D6F5EE', '✅', '有效，可兌換', '請核對玩家姓名，發放紀念品乙份後按「確認發放」。',
        `<button class="btn btn-red" data-confirm>確認發放</button>`),
    };
    box.innerHTML = (views[res.status] || views.invalid)();

    box.querySelector('[data-confirm]')?.addEventListener('click', async e => {
      e.target.disabled = true;
      try {
        const r = await call(() => api.redeem(res.code));
        if (r.redeemed) toast(`已核銷 ${r.code}`, 'ok');
        else toast(r.status === 'used' ? '這張兌換券剛剛已被核銷' : r.status === 'soldout' ? '紀念品已兌換完畢' : '無法核銷', 'err');
      } catch { /* 已提示 */ }
      dismiss();
      refreshScan();
    });
    box.querySelector('[data-dismiss]').onclick = dismiss;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });

    function dismiss() {
      box.innerHTML = '';
      handling = false;
      const m = app.querySelector('#manual');
      if (m) m.code.value = '';
    }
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
          <thead><tr><th>#</th><th>姓名或暱稱</th><th>手機或 Email</th><th>性別／年齡／縣市</th><th>報名時間</th><th>點數</th><th>已完成關卡</th><th>兌換</th></tr></thead>
          <tbody>${d.rows.map(r => `
            <tr>
              <td class="text-ink/50">${r.id}</td>
              <td class="font-bold">${esc(r.name)}</td>
              <td>${esc(r.contact)}</td>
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
          <thead><tr><th>核銷時間</th><th>兌換碼</th><th>姓名或暱稱</th><th>手機或 Email</th><th>核銷人員</th><th></th></tr></thead>
          <tbody>${d.rows.map(r => `
            <tr>
              <td class="whitespace-nowrap">${fmtTime(r.at)}</td>
              <td class="font-pixel text-[10px] whitespace-nowrap">${esc(r.code)}</td>
              <td class="font-bold">${esc(r.name)}</td>
              <td>${esc(r.contact)}</td>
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
        <p class="text-xs text-ink/60 mb-3">「工作人員」只能使用現場核銷；「管理員」可看玩家資料、下載資料與管理帳號。停用的帳號會立即無法登入。</p>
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
              <option value="admin" ${acc?.role === 'admin' ? 'selected' : ''}>管理員（全部功能）</option></select>`)}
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
