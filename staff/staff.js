/* =========================================================
 * 現場核銷頁（工作人員用）
 *   只做兩件事：掃碼／輸入兌換碼核銷、查看即時庫存。
 *   可在限定時間內撤銷自己按錯的核銷。
 * 玩家資料、統計、帳號管理在後台（/admin/），只有管理員能進入。
 * ========================================================= */
(async function () {
  const { api, esc, toast, fmtTime, bo } = MLB;
  const app = document.getElementById('app');
  const whoEl = document.getElementById('who');

  let me = null;
  let undoMinutes = 10;
  let scanner = null, scanning = false, handling = false, lastScan = { text: '', at: 0 };
  let timer = null;

  const call = bo.caller(async () => { await stopScan(); me = null; viewLogin(); });
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  try {
    await api.boot();
  } catch (err) {
    return bo.bootError(app, err);
  }

  async function start() {
    const d = await api.staffMe().catch(err => { toast(err.message, 'err'); return null; });
    if (!d) return;
    undoMinutes = d.undoMinutes;
    if (d.staff) { me = d.staff; viewScan(); }
    else viewLogin(d.needsSetup);
  }

  /* ======================= 登入 ======================= */
  function viewLogin(needsSetup = false) {
    clearInterval(timer);
    whoEl.innerHTML = '';
    if (needsSetup) {
      app.innerHTML = `<div class="brick p-6 mt-8 max-w-sm mx-auto text-center view-enter">
        <p class="font-black text-lg">尚未建立任何帳號</p>
        <p class="text-sm mt-2 text-ink/70">請主辦單位的管理員先到後台建立帳號。</p></div>`;
      return;
    }
    bo.loginView(app, {
      title: '現場核銷',
      intro: '工作人員請使用個人帳號登入。',
      onLogin(staff) { me = staff; viewScan(); },
    });
  }

  /* ======================= 核銷畫面 ======================= */
  function viewScan() {
    bo.whoBar(whoEl, me, { call, onLogout: async () => { await stopScan(); me = null; viewLogin(); } });
    app.innerHTML = `
      <div class="view-enter space-y-5">
        <section class="brick p-5" id="stock" aria-live="polite"><p class="text-center text-ink/60 py-4">讀取庫存中…</p></section>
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
        <section class="brick p-5">
          <div class="flex items-center justify-between mb-2">
            <h2 class="text-lg font-black">我最近的核銷</h2>
            <button class="btn btn-white btn-sm" id="reload">↻ 更新</button>
          </div>
          <p class="text-xs text-ink/60 mb-3">按錯時可在 ${undoMinutes} 分鐘內撤銷自己的核銷${me.role === 'admin' ? '（管理員不受時間限制）' : '，超過時間請找管理員處理'}。</p>
          <div id="mine"></div>
        </section>
      </div>`;
    app.querySelector('#scan-toggle').onclick = () => (scanning ? stopScan() : startScan());
    app.querySelector('#manual').onsubmit = e => {
      e.preventDefault();
      const v = e.target.code.value;
      if (v.trim()) handleCode(v);
    };
    app.querySelector('#reload').onclick = refresh;
    refresh();
    // 多個攤位同時核銷時，庫存每 20 秒自動更新
    clearInterval(timer);
    timer = setInterval(() => { if (me && !document.hidden) refreshStock(); }, 20000);
  }

  async function refresh() {
    await Promise.all([refreshStock(), refreshMine()]);
  }

  async function refreshStock() {
    let stock;
    try { stock = await call(() => api.getStock()); } catch { return; }
    const el = app.querySelector('#stock');
    if (!el) return;
    const used = stock.total - stock.remaining;
    el.innerHTML = `
      <div class="grid grid-cols-2 gap-4 text-center">
        <div><p class="text-sm font-bold text-ink/70">剩餘庫存</p><p class="font-pixel text-4xl mt-2 ${stock.remaining <= 20 ? 'text-brick' : 'text-mint'}">${stock.remaining}</p></div>
        <div><p class="text-sm font-bold text-ink/70">已核銷</p><p class="font-pixel text-4xl mt-2">${used}</p></div>
      </div>
      <div class="mt-4 h-5 border-[2.5px] border-ink rounded-md bg-white overflow-hidden" role="progressbar" aria-label="已核銷比例" aria-valuemin="0" aria-valuemax="${stock.total}" aria-valuenow="${used}">
        <div class="h-full bg-sun ${used ? 'border-r-[2.5px] border-ink' : ''}" style="width:${Math.min(100, pct(used, stock.total))}%"></div>
      </div>
      <p class="mt-2 text-xs text-ink/60 flex justify-between"><span>總數 ${stock.total} 份</span><span>更新於 ${fmtTime(Date.now()).slice(-5)}</span></p>
      ${stock.remaining <= 0 ? '<p class="mt-3 font-black text-brick text-center">紀念品已全數兌換完畢</p>' : ''}`;
  }

  async function refreshMine() {
    let mine;
    try { mine = await call(() => api.redemptions({ mine: 1 })); } catch { return; }
    const el = app.querySelector('#mine');
    if (!el) return;
    const now = Date.now();
    el.innerHTML = mine.rows.length
      ? `<ul class="divide-y-2 divide-ink/10">${mine.rows.slice(0, 30).map(r => {
          const canUndo = me.role === 'admin' || now - r.at <= undoMinutes * 60000;
          return `
            <li class="py-2.5 flex items-center gap-3 text-sm">
              <div class="min-w-0">
                <p class="font-bold truncate">${esc(r.name)} <span class="font-medium text-ink/60">${esc(r.phone)}</span></p>
                <p class="font-pixel text-[10px] mt-1">${esc(r.code)}</p>
              </div>
              <span class="text-ink/60 ml-auto shrink-0">${fmtTime(r.at).slice(5)}</span>
              ${canUndo ? `<button class="text-xs underline text-brick shrink-0" data-undo="${esc(r.code)}">撤銷</button>` : ''}
            </li>`;
        }).join('')}</ul>`
      : `<p class="text-sm text-ink/60 py-6 text-center">還沒有核銷紀錄</p>`;
    el.querySelectorAll('[data-undo]').forEach(b => (b.onclick = () => undo(b.dataset.undo)));
  }

  async function undo(code) {
    if (!confirm(`確定撤銷 ${code} 的核銷？\n庫存會加回 1 份，該玩家可以再兌換一次。`)) return;
    try {
      await call(() => api.undoRedeem(code));
      toast('已撤銷', 'ok');
      refresh();
    } catch { /* 已提示 */ }
  }

  /* ======================= 相機 ======================= */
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

  /* ======================= 查詢與確認發放 ======================= */
  async function handleCode(raw) {
    handling = true;
    const box = app.querySelector('#result');
    let res;
    try { res = await call(() => api.checkCode(raw)); }
    catch { handling = false; return; }

    const who = res.player
      ? `<p class="mt-2 text-sm">玩家：<b>${esc(res.player.name)}</b>　${esc(res.player.phone)}　<span class="text-ink/60">${res.player.points} 點</span></p>` : '';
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
      refresh();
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

  start();
})();
