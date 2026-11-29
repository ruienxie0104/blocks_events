/* =========================================================
 * 後台管理端
 *   核銷：手機掃碼／手動輸入兌換碼 → 確認發放 → 扣除庫存
 *   數據：參與人數、各關卡通過率、核銷率統計與匯出
 * 資料一律透過 MLB.api 存取。
 * ========================================================= */
(function () {
  const { config: cfg, api, esc, toast, fmtTime, lang } = MLB;
  const app = document.getElementById('app');
  const lockBtn = document.getElementById('lock');
  let scanner = null, scanning = false, handling = false, lastScan = { text: '', at: 0 };
  let tab = 'scan';

  const localNote = text => api.mode === 'local'
    ? `<p class="text-xs bg-[#FFF0CC] border-2 border-ink rounded-lg px-3 py-2 leading-relaxed">⚠ 目前為<b>本機資料</b>（尚未串接資料庫）：${text}</p>` : '';
  const pct = (a, b) => b ? Math.round((a / b) * 100) : 0;

  /* ---------------- 密碼閘門 ---------------- */
  function viewGate() {
    lockBtn.hidden = true;
    app.innerHTML = `
      <div class="brick p-6 mt-8 max-w-md mx-auto view-enter">
        <h1 class="text-xl font-black mb-1">工作人員登入</h1>
        <p class="text-sm text-ink/70 mb-5">此頁面僅供活動工作人員使用。</p>
        <form id="gate" class="space-y-4">
          <input type="password" name="pw" class="field" placeholder="請輸入後台密碼" autocomplete="current-password" required aria-label="後台密碼">
          <button class="btn btn-ink w-full">登入</button>
        </form>
      </div>`;
    const form = app.querySelector('#gate');
    form.pw.focus();
    form.onsubmit = async e => {
      e.preventDefault();
      if (await api.staffLogin(form.pw.value)) return viewShell();
      form.pw.classList.add('invalid');
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      toast('密碼錯誤', 'err');
    };
  }

  lockBtn.onclick = async () => {
    await stopScan();
    await api.staffLogout();
    viewGate();
  };

  /* ---------------- 外框與分頁 ---------------- */
  function viewShell() {
    lockBtn.hidden = false;
    const tabBtn = (id, label) => `
      <button type="button" data-tab="${id}" role="tab" aria-selected="${tab === id}"
        class="flex-1 py-3 font-black ${tab === id ? 'bg-sun' : 'bg-white text-ink/60'} ${id === 'scan' ? 'border-r-[3px] border-ink' : ''}">${label}</button>`;
    app.innerHTML = `
      <div class="brick overflow-hidden flex mb-6" role="tablist">${tabBtn('scan', '📷 現場核銷')}${tabBtn('stats', '📊 活動數據')}</div>
      <div id="pane"></div>`;
    app.querySelectorAll('[data-tab]').forEach(b => b.onclick = async () => {
      if (tab === b.dataset.tab) return;
      await stopScan();
      tab = b.dataset.tab;
      viewShell();
    });
    tab === 'scan' ? viewDesk() : viewStats();
  }
  const pane = () => app.querySelector('#pane');

  /* ======================= 現場核銷 ======================= */
  function viewDesk() {
    pane().innerHTML = `
      <div class="view-enter space-y-6">
        <section class="brick p-5" id="stats"></section>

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
          <div class="flex items-center justify-between mb-3 gap-2">
            <h2 class="text-lg font-black">核銷紀錄</h2>
            <button id="export" class="btn btn-white btn-sm">匯出 CSV</button>
          </div>
          ${localNote('核銷紀錄與庫存只存在這台裝置。請只用一台裝置核銷，否則同一張兌換券可能在不同裝置重複領取。')}
          <div id="log" class="mt-3"></div>
        </section>
      </div>`;

    pane().querySelector('#scan-toggle').onclick = () => scanning ? stopScan() : startScan();
    pane().querySelector('#manual').onsubmit = e => {
      e.preventDefault();
      const v = e.target.code.value;
      if (v.trim()) handle(v);
    };
    pane().querySelector('#export').onclick = exportRedemptions;
    refreshDesk();
  }

  async function refreshDesk() {
    const [stock, list] = await Promise.all([api.getStock(), api.listRedemptions()]);
    const used = stock.total - stock.remaining;
    const statsEl = pane()?.querySelector('#stats');
    if (!statsEl) return;
    statsEl.innerHTML = `
      <div class="grid grid-cols-2 gap-4 text-center">
        <div><p class="text-sm font-bold text-ink/70">已核銷</p><p class="font-pixel text-3xl mt-2">${used}</p></div>
        <div><p class="text-sm font-bold text-ink/70">剩餘庫存</p><p class="font-pixel text-3xl mt-2 ${stock.remaining <= 20 ? 'text-brick' : 'text-mint'}">${stock.remaining}</p></div>
      </div>
      <div class="mt-4 h-5 border-[2.5px] border-ink rounded-md bg-white overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax="${stock.total}" aria-valuenow="${used}">
        <div class="h-full bg-sun ${used ? 'border-r-[2.5px] border-ink' : ''}" style="width:${Math.min(100, pct(used, stock.total))}%"></div>
      </div>
      <p class="mt-2 text-xs text-ink/60 text-right">紀念品總數 ${stock.total} 份</p>`;
    pane().querySelector('#log').innerHTML = list.length
      ? `<ul class="divide-y-2 divide-ink/10">${list.slice(0, 100).map(r => `
          <li class="py-2 flex items-center gap-3 text-sm">
            <span class="font-pixel text-xs">${esc(r.code)}</span>
            <span class="text-ink/60 ml-auto">${fmtTime(r.at)}</span>
            <button class="text-xs underline text-brick" data-undo="${esc(r.code)}">撤銷</button>
          </li>`).join('')}</ul>
          ${list.length > 100 ? `<p class="text-xs text-ink/60 mt-2">僅顯示最近 100 筆，完整紀錄請匯出 CSV。</p>` : ''}`
      : `<p class="text-sm text-ink/60 py-4 text-center">尚無核銷紀錄</p>`;
    pane().querySelectorAll('[data-undo]').forEach(b => b.onclick = async () => {
      if (!confirm(`確定撤銷 ${b.dataset.undo} 的核銷紀錄？（誤按時使用，庫存會加回 1 份）`)) return;
      await api.undoRedeem(b.dataset.undo);
      await refreshDesk();
      toast('已撤銷', 'ok');
    });
  }

  /* ---------------- 掃描 ---------------- */
  async function startScan() {
    if (typeof Html5Qrcode === 'undefined') return toast('掃描元件載入失敗，請改用手動輸入', 'err');
    const reader = pane().querySelector('#reader');
    reader.hidden = false;
    try {
      scanner = new Html5Qrcode('reader');
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 230, height: 230 } }, onScan, () => {});
      scanning = true;
      pane().querySelector('#scan-toggle').textContent = '⏹ 停止';
    } catch (err) {
      reader.hidden = true;
      scanner = null;
      toast('無法開啟相機，請確認已允許相機權限（網址需為 https）', 'err');
      console.warn(err);
    }
  }

  async function stopScan() {
    if (scanner && scanning) { try { await scanner.stop(); scanner.clear(); } catch {} }
    scanner = null;
    scanning = false;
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
    handle(text);
  }

  /* ---------------- 驗證 & 發放 ---------------- */
  async function handle(raw) {
    handling = true;
    const box = pane().querySelector('#result');
    let chk;
    try { chk = await api.checkCode(raw); }
    catch (err) { console.error(err); handling = false; return toast('查詢失敗，請再試一次', 'err'); }
    const { status, code, at } = chk;

    const card = (bg, icon, title, body, actions = '') => `
      <div class="brick p-5 view-enter" style="background:${bg}">
        <div class="flex items-start gap-3">
          <span class="text-4xl" aria-hidden="true">${icon}</span>
          <div class="flex-1 min-w-0">
            <p class="text-xl font-black" data-title>${title}</p>
            ${code ? `<p class="font-pixel text-sm mt-2 break-all">${esc(code)}</p>` : ''}
            <p class="mt-2 text-sm">${body}</p>
          </div>
        </div>
        <div class="mt-4 grid ${actions ? 'grid-cols-2' : ''} gap-3">${actions}<button class="btn btn-white" data-dismiss>${actions ? '取消' : '繼續掃描'}</button></div>
      </div>`;

    if (status === 'invalid') {
      box.innerHTML = card('#FFE3DE', '⛔', '無效的兌換碼', '這不是本活動的兌換 QR Code，或兌換碼輸入錯誤。');
    } else if (status === 'used') {
      box.innerHTML = card('#FFE3DE', '⚠️', '已兌換過', `此兌換碼已於 <b>${fmtTime(at)}</b> 完成核銷，不可重複領取。`);
    } else if (status === 'soldout') {
      box.innerHTML = card('#FFF0CC', '📦', '紀念品已全數兌換完畢', `已達 ${cfg.prizeTotal} 份上限，無法再核銷。`);
    } else {
      box.innerHTML = card('#D6F5EE', '✅', '有效，可兌換', '請發放紀念品乙份後，按下「確認發放」完成核銷並扣除庫存。',
        `<button class="btn btn-red" data-confirm>確認發放</button>`);
      box.querySelector('[data-confirm]').onclick = async e => {
        e.target.disabled = true;
        const res = await api.redeem(code);
        if (res.ok) toast(`已核銷 ${code}`, 'ok');
        else toast(res.status === 'used' ? '此兌換碼剛剛已被核銷' : res.status === 'soldout' ? '紀念品已兌換完畢' : '核銷失敗', 'err');
        await refreshDesk();
        dismiss();
      };
    }
    box.querySelector('[data-dismiss]').onclick = dismiss;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });

    function dismiss() {
      box.innerHTML = '';
      handling = false;
      const m = pane()?.querySelector('#manual');
      if (m) m.code.value = '';
    }
  }

  /* ======================= 活動數據儀表板 ======================= */
  async function viewStats() {
    pane().innerHTML = `<p class="text-center py-10 text-ink/60">讀取中…</p>`;
    let s;
    try { s = await api.getStats(); }
    catch (err) { console.error(err); pane().innerHTML = `<p class="text-center py-10">讀取失敗</p>`; return; }

    const kpi = (label, value, sub = '') => `
      <div class="brick brick-sm p-4 text-center">
        <p class="text-xs font-bold text-ink/70">${label}</p>
        <p class="font-pixel text-2xl mt-2">${value}</p>
        <p class="text-xs text-ink/60 mt-2 min-h-4">${sub}</p>
      </div>`;

    pane().innerHTML = `
      <div class="view-enter space-y-6">
        ${localNote('以下只統計這台裝置瀏覽器裡的紀錄，不是全體玩家的數據。串接資料庫後才會顯示全站統計。')}
        <section class="grid grid-cols-2 sm:grid-cols-4 gap-4">
          ${kpi('參與人數', s.players)}
          ${kpi(`集滿 ${cfg.requiredPoints} 點`, s.qualified, `佔參與者 ${pct(s.qualified, s.players)}%`)}
          ${kpi('已核銷', s.redeemed, `共 ${s.total} 份`)}
          ${kpi('核銷率', pct(s.redeemed, s.qualified) + '%', '已核銷 ÷ 集滿人數')}
        </section>

        <section class="brick p-5">
          <div class="flex items-center justify-between mb-4 gap-2">
            <h2 class="text-lg font-black">各關卡通過率</h2>
            <div class="flex gap-2">
              <button id="reload" class="btn btn-white btn-sm">↻ 更新</button>
              <button id="export-stats" class="btn btn-white btn-sm">匯出 CSV</button>
            </div>
          </div>
          <p class="text-xs text-ink/60 mb-3">通過率 = 答對人數 ÷ 作答過該關的人數</p>
          <ul class="space-y-3">
            ${s.tasks.map(r => {
              const t = MLB.task(r.id), l = lang(t.lang), rate = pct(r.passed, r.tried);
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
      </div>`;
    pane().querySelector('#reload').onclick = viewStats;
    pane().querySelector('#export-stats').onclick = () => {
      const rows = [
        ['項目', '數值'],
        ['參與人數', s.players],
        [`集滿 ${cfg.requiredPoints} 點人數`, s.qualified],
        ['已核銷份數', s.redeemed],
        ['紀念品總數', s.total],
        ['核銷率（已核銷÷集滿人數）', pct(s.redeemed, s.qualified) + '%'],
        [],
        ['關卡', '類別', '名稱', '作答人數', '通過人數', '通過率'],
        ...s.tasks.map(r => { const t = MLB.task(r.id); return [r.id, lang(t.lang).name, t.title, r.tried, r.passed, r.tried ? pct(r.passed, r.tried) + '%' : '']; }),
      ];
      download(rows, '活動數據');
    };
  }

  /* ---------------- 匯出 ---------------- */
  function download(rows, name) {
    const csv = '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${name}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function exportRedemptions() {
    const list = await api.listRedemptions();
    if (!list.length) return toast('目前沒有紀錄');
    download([['兌換碼', '核銷時間'], ...list.map(r => [r.code, fmtTime(r.at)])], '核銷紀錄');
  }

  api.staffLoggedIn() ? viewShell() : viewGate();
})();
