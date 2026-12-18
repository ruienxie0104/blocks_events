/* =========================================================
 * 玩家遊戲頁
 *   #/board    數位集章主控台（積木收集盤 + 國家語言關卡列表）
 *   #/task/3   關卡任務與答題頁（選擇題 + 答題回饋彈窗）
 *   #/redeem   獎勵兌換頁（兌換 QR Code + 兌換規則 + 核銷狀態）
 * 資料一律透過 MLB.api 存取。
 * ========================================================= */
(async function () {
  const { config: cfg, api, esc, toast, lang, task, points, trayHTML } = MLB;
  const app = document.getElementById('app');
  const KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];
  let timer = null;

  document.getElementById('logo').innerHTML = MLB.logoSVG();
  document.getElementById('brand').textContent = cfg.eventName;
  document.getElementById('organizer').textContent = cfg.organizer;

  // 先向後端載入關卡內容與遊戲規則
  try {
    await api.boot();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<div class="brick p-6 text-center mt-6"><p class="text-4xl mb-2" aria-hidden="true">🧱</p>
      <p class="font-black text-lg">暫時連不上伺服器</p><p class="text-sm mt-1">${esc(err.message)}</p>
      <button class="btn btn-red mt-5" onclick="location.reload()">重新整理</button></div>`;
    return;
  }
  const { languages, tasks } = MLB;
  const NEED = cfg.requiredPoints;

  /* ---------------- 路由 ---------------- */
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

  async function render() {
    clearInterval(timer);
    let me;
    try { me = await api.currentPlayer(); }
    catch (err) { toast(err.message, 'err'); return; }
    renderUserBox(me);
    if (!me) return viewLogin();
    const [, view, arg] = (location.hash || '#/').split('/');
    window.scrollTo(0, 0);
    if (view === 'task' && task(arg)) return viewTask(me, task(arg));
    if (view === 'redeem') return viewRedeem(me);
    return viewBoard(me);
  }
  window.addEventListener('hashchange', render);

  const mount = html => { app.innerHTML = `<div class="view-enter">${html}</div>`; };
  const backLink = `<a href="#/board" class="inline-flex items-center gap-1 font-bold mb-4 hover:underline">◀ 回關卡列表</a>`;

  function renderUserBox(me) {
    const box = document.getElementById('user-box');
    if (!me) { box.innerHTML = ''; return; }
    box.innerHTML = `
      <span class="truncate max-w-[6.5rem]">👤 ${esc(me.name)}</span>
      <button class="btn btn-white btn-sm" id="logout">登出</button>`;
    box.querySelector('#logout').onclick = async () => {
      if (!confirm('確定要登出嗎？\n之後輸入相同的手機號碼即可繼續。')) return;
      await api.logout();
      go('#/');
    };
  }

  /* ---------------- 尚未登入 ---------------- */
  function viewLogin() {
    mount(`
      <div class="text-center mb-6">
        <h1 class="title-block text-4xl leading-tight"><span class="text-brick">${esc(cfg.titleLines[0])}</span><br><span class="text-sun">${esc(cfg.titleLines[1])}</span></h1>
      </div>
      <div class="brick studs p-5 sm:p-6">
        <h2 class="text-lg font-black mb-4">快速登入／進度查詢</h2>
        <div id="join"></div>
      </div>
      <p class="mt-5 text-center text-sm"><button type="button" data-open="howto" class="underline underline-offset-4 font-bold">第一次來？看玩法說明</button></p>`);
    MLB.joinWidget(app.querySelector('#join'), {
      onDone(p, { existing }) {
        toast(existing ? `歡迎回來，${p.name}！` : '報名成功，開始闖關吧！', 'ok');
        go('#/board');
      },
    });
  }

  /* ---------------- 2. 數位集章主控台 ---------------- */
  function viewBoard(me) {
    const pts = points(me);
    const ready = pts >= NEED;
    mount(`
      <section class="brick studs p-5" style="--stud:#E5483B">
        <div class="flex items-end justify-between mb-3 gap-3">
          <div>
            <p class="text-sm font-bold text-ink/70">積木收集盤</p>
            <p class="text-2xl font-black">已蒐集 <span class="font-pixel text-xl">${Math.min(pts, NEED)}</span> / ${NEED} 點</p>
          </div>
          <p class="text-xs font-bold text-ink/60 shrink-0">完成 ${pts} / ${tasks.length} 關</p>
        </div>
        ${trayHTML(me)}
        ${ready
          ? `<a href="#/redeem" class="btn btn-red w-full mt-5 text-lg">🎁 兌換紀念品</a>`
          : `<p class="mt-4 text-sm">再答對 <b>${NEED - pts}</b> 關，就會解鎖專屬兌換 QR Code！</p>`}
      </section>

      <h2 class="mt-9 mb-4 text-xl font-black">國家語言關卡</h2>
      <div class="space-y-6">
        ${languages.map((l, i) => {
          const list = tasks.filter(t => t.lang === l.id);
          return `
            <section aria-label="${esc(l.name)}">
              <div class="flex items-center gap-2 mb-3">
                <span class="lang-chip" style="background:${l.color}">${l.short}</span>
                <h3 class="font-black text-lg"><span class="text-xs font-bold text-ink/60 mr-1">類別 ${i + 1}</span>${esc(l.name)}</h3>
                <span class="text-xs font-bold text-ink/60 ml-auto">${list.filter(t => me.done[t.id]).length} / ${list.length}</span>
              </div>
              <div class="grid grid-cols-2 gap-4">
                ${list.map(t => {
                  const done = !!me.done[t.id];
                  return `
                    <a href="#/task/${t.id}" class="task-card ${done ? 'done' : ''}" style="--c:${l.color};--l:${l.light}">
                      <div class="flex items-center justify-between gap-2">
                        <span class="no">${t.id}</span>
                        ${done ? `<span class="chip chip-done">✓ 已完成</span>` : `<span class="chip chip-lock">🔒 未解鎖</span>`}
                      </div>
                      <p class="font-black leading-snug">📍 ${esc(t.title)}</p>
                      ${t.sub ? `<p class="text-xs text-ink/70 leading-snug">${esc(t.sub)}</p>` : ''}
                    </a>`;
                }).join('')}
              </div>
            </section>`;
        }).join('')}
      </div>`);
  }

  /* ---------------- 3. 關卡任務與答題頁 ---------------- */
  /** 答對後才由伺服器提供的解說（me.solved） */
  function learnHTML(t, me) {
    const lines = me?.solved?.[t.id]?.explain || [];
    if (!lines.length) return '';
    const l = lang(t.lang);
    return `
      <div class="brick-sm brick p-4 text-left" style="background:${l.light}">
        <p class="text-sm font-black mb-2">📚 母語詞彙小知識</p>
        <ul class="space-y-1.5 text-sm leading-relaxed">${lines.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>`;
  }

  const imgPending = label => `<div class="rounded-lg border-2 border-dashed border-ink/40 bg-white p-4 text-center text-sm text-ink/60">🖼️ ${label}（圖片待提供）</div>`;

  function viewTask(me, t) {
    const l = lang(t.lang);
    const done = !!me.done[t.id];
    const navUrl = t.place.map || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.place.name)}`;
    const sub = t.sub ? `・${esc(t.sub)}` : '';
    mount(`
      ${backLink}
      <article class="brick overflow-hidden">
        <header class="p-5 border-b-[3px] border-ink" style="background:${l.color}">
          <div class="flex items-center gap-3 text-white">
            <span class="lang-chip bg-white !text-ink">${l.short}</span>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-bold opacity-90">${esc(l.name)}${sub}・第 ${t.id} 關</p>
              <h1 class="text-2xl font-black">${esc(t.title)}</h1>
            </div>
            <span id="status-chip">${done ? `<span class="chip chip-done !text-ink">✓ 已完成</span>` : ''}</span>
          </div>
        </header>
        <div class="p-5 space-y-5">
          <div class="flex items-center gap-3">
            <span class="text-2xl" aria-hidden="true">📍</span>
            <div class="flex-1 min-w-0">
              <p class="font-black">${esc(t.place.name)}</p>
              ${t.place.address ? `<p class="text-sm text-ink/70">${esc(t.place.address)}</p>` : ''}
            </div>
            <a href="${navUrl}" target="_blank" rel="noopener" class="btn btn-blue btn-sm shrink-0" aria-label="用 Google Maps 導航到 ${esc(t.place.name)}">🧭 導航</a>
          </div>
          ${t.hint ? `<div class="rounded-lg border-2 border-ink p-4" style="background:${l.light}">
            <p class="text-sm font-black mb-1">💡 輔助提示</p>
            <p class="leading-relaxed">${esc(t.hint)}</p>
          </div>` : ''}
          <div>
            <p class="text-sm font-black mb-1">🔍 現場觀察題目</p>
            <p class="text-lg font-bold leading-relaxed" id="q-text">${esc(t.question)}</p>
            ${'image' in t ? `<div class="mt-3">${t.image
              ? `<img src="${esc(t.image)}" alt="題目圖片" class="w-full rounded-lg border-2 border-ink bg-white">`
              : imgPending('手語示範圖片')}</div>` : ''}
          </div>
          <div id="answer-area"></div>
        </div>
      </article>`);
    done ? renderSolved(t, me) : renderQuiz(me, t);
  }

  function optionsHTML(t, { disabled = false, correct = null } = {}) {
    return `
      <div class="space-y-3" role="radiogroup" aria-labelledby="q-text">
        ${t.options.map((o, i) => {
          // 選項圖片全部提供時只顯示圖片（例如手語題），否則顯示文字
          const img = t.optionImages?.[i];
          const body = img
            ? `<img src="${esc(img)}" alt="圖片 ${KEYS[i]}" class="w-full max-w-[14rem] rounded-md border-2 border-ink bg-white">`
            : `<span>${esc(o)}</span>`;
          return `
          <button type="button" class="opt ${correct === i + 1 ? 'correct' : ''}" role="radio" aria-checked="false" data-choice="${i + 1}" ${disabled ? 'disabled' : ''}>
            <span class="key">${correct === i + 1 ? '✓' : KEYS[i]}</span>${body}
          </button>`;
        }).join('')}
      </div>`;
  }

  function renderSolved(t, me) {
    app.querySelector('#status-chip').innerHTML = `<span class="chip chip-done !text-ink">✓ 已完成</span>`;
    app.querySelector('#answer-area').innerHTML = `
      ${optionsHTML(t, { disabled: true, correct: Number(me?.solved?.[t.id]?.answer) || null })}
      ${learnHTML(t, me) ? `<div class="mt-5">${learnHTML(t, me)}</div>` : ''}
      <a href="#/board" class="btn btn-white w-full mt-5">回關卡列表</a>`;
  }

  function renderQuiz(me, t) {
    const area = app.querySelector('#answer-area');
    area.innerHTML = `
      ${optionsHTML(t)}
      <button type="button" class="btn btn-red w-full text-lg mt-5" id="submit" disabled>請先選擇答案</button>
      <p class="mt-2 text-xs text-center text-ink/60" id="quiz-note">${cfg.wrongCooldownSec > 0 ? `答錯後需等待 ${cfg.wrongCooldownSec} 秒才能再作答，看清楚現場線索再選喔！` : ''}</p>`;
    const opts = [...area.querySelectorAll('.opt')];
    const submit = area.querySelector('#submit');
    let chosen = null, busy = false, locked = false;

    function select(btn) {
      if (locked) return;
      chosen = Number(btn.dataset.choice);
      opts.forEach(o => { o.setAttribute('aria-checked', String(o === btn)); o.classList.remove('wrong'); });
      submit.disabled = false;
      submit.textContent = '送出答案';
    }
    opts.forEach(o => o.onclick = () => select(o));

    function startCooldown(until) {
      locked = true;
      opts.forEach(o => { o.disabled = true; });
      submit.disabled = true;
      const tick = () => {
        const left = Math.ceil((until - Date.now()) / 1000);
        if (left > 0) { submit.textContent = `${left} 秒後可再作答`; return; }
        clearInterval(timer);
        locked = false; chosen = null;
        opts.forEach(o => { o.disabled = false; o.setAttribute('aria-checked', 'false'); o.classList.remove('wrong'); });
        submit.textContent = '請先選擇答案';
      };
      clearInterval(timer);
      tick();
      if (locked) timer = setInterval(tick, 250);
    }

    submit.onclick = async () => {
      if (busy || locked || !chosen) return;
      busy = true;
      try {
        const res = await api.submitAnswer(t.id, chosen);
        if (res.correct) {
          renderSolved(t, res.player);
          renderUserBox(res.player);
          if (!res.already) feedbackModal(res.player, t);
          return;
        }
        const picked = opts.find(o => Number(o.dataset.choice) === chosen);
        picked?.classList.add('wrong');
        area.classList.remove('shake'); void area.offsetWidth; area.classList.add('shake');
        toast('答案不對喔，再回現場觀察看看！', 'err');
        if (res.retryAt > Date.now()) startCooldown(res.retryAt);
        else { chosen = null; picked?.setAttribute('aria-checked', 'false'); submit.disabled = true; submit.textContent = '請先選擇答案'; }
      } catch (err) {
        console.error(err);
        toast(err.message || '系統忙碌中，請稍後再試', 'err');
      } finally {
        busy = false;
      }
    };

    const until = me.cooldown?.[t.id] || 0;
    if (until > Date.now()) startCooldown(until);
  }

  /* 答題回饋彈窗：獲得 1 點 + 母語詞彙小知識 */
  function feedbackModal(me, t) {
    const pts = points(me);
    const reached = pts === NEED;
    const next = tasks.find(x => !me.done[x.id] && x.id > t.id) || tasks.find(x => !me.done[x.id]);
    const m = MLB.modal({
      title: '',
      html: `
        <div class="text-center">
          <div class="stamp mx-auto">答對了<br>+1 點</div>
          <p class="mt-4 text-xl font-black">${reached ? `🎉 集滿 ${NEED} 點，兌換 QR Code 已解鎖！` : `獲得 1 點！目前 ${Math.min(pts, NEED)} / ${NEED} 點`}</p>
        </div>
        <div class="mt-4">${trayHTML(me)}</div>
        ${learnHTML(t, me) ? `<div class="mt-4">${learnHTML(t, me)}</div>` : ''}
        <div class="mt-5 grid gap-3">
          ${pts >= NEED
            ? `<a href="#/redeem" class="btn btn-red text-lg" data-close data-autofocus>🎁 去兌換紀念品</a>`
            : next ? `<a href="#/task/${next.id}" class="btn btn-red text-lg" data-close data-autofocus>下一關 ▶</a>` : ''}
          <a href="#/board" class="btn btn-white" data-close>回關卡列表</a>
        </div>`,
    });
    return m;
  }

  /* ---------------- 4. 獎勵兌換頁 ---------------- */
  async function viewRedeem(me) {
    const pts = points(me);
    if (pts < NEED) {
      mount(`
        ${backLink}
        <div class="brick p-6 text-center">
          <p class="text-5xl mb-3" aria-hidden="true">🔒</p>
          <h1 class="text-2xl font-black">兌換 QR Code 尚未解鎖</h1>
          <p class="mt-2">再答對 <b>${NEED - pts}</b> 關，集滿 ${NEED} 點就會自動產生。</p>
          <div class="mt-5">${trayHTML(me)}</div>
          <a href="#/board" class="btn btn-red w-full mt-6">繼續闖關</a>
        </div>`);
      return;
    }

    let ticket, stock;
    try {
      [ticket, stock] = await Promise.all([api.getRedeemTicket(), api.getStock()]);
      if (!ticket) throw new Error('兌換資格尚未生效，請重新整理');
    } catch (err) {
      console.error(err);
      mount(`${backLink}<div class="brick p-6 text-center"><p class="font-black">暫時無法取得兌換資料</p><button class="btn mt-4" id="retry">重試</button></div>`);
      app.querySelector('#retry').onclick = render;
      return;
    }

    let qrSvg;
    try {
      const qr = qrcode(0, 'M');
      qr.addData(cfg.qrPrefix + ticket.code);
      qr.make();
      qrSvg = qr.createSvgTag(8, 2);
    } catch {
      qrSvg = `<p class="p-6 text-sm">QR Code 載入失敗，請出示下方兌換碼給工作人員。</p>`;
    }

    const used = ticket.redeemed;
    const soldOut = stock.live && stock.remaining <= 0 && !used;
    const stockLine = !stock.live
      ? `限量 ${stock.total} 份，送完為止`
      : soldOut ? `<b class="text-brick">紀念品已全數兌換完畢</b>`
      : `限量 ${stock.total} 份，目前剩餘 <b class="${stock.remaining <= 20 ? 'text-brick' : ''}">${stock.remaining}</b> 份`;

    mount(`
      ${backLink}
      <article class="brick studs p-6 text-center" style="--stud:#12A38A">
        <div class="flex items-center justify-between gap-2 mb-2">
          <p class="font-pixel text-[10px] text-ink/60">REDEEM TICKET</p>
          ${used ? `<span class="chip chip-done">✓ 已核銷</span>` : `<span class="chip chip-ok">未兌換</span>`}
        </div>
        <h1 class="text-2xl font-black">🎁 紀念品兌換券</h1>
        <p class="mt-1 text-sm">${esc(me.name)}・已集滿 ${NEED} 點</p>

        <div class="relative mx-auto mt-5 w-64 max-w-full">
          <div class="qr-box bg-white border-[3px] border-ink rounded-lg p-2 [&_svg]:w-full [&_svg]:h-auto ${used ? 'opacity-25' : ''}">${qrSvg}</div>
          ${used ? `<div class="stamp-used">已核銷完成<small>${esc(MLB.fmtTime(ticket.redeemedAt))}</small></div>` : ''}
        </div>
        <p class="mt-3 text-xs font-bold text-ink/60">兌換碼</p>
        <p class="font-pixel text-lg tracking-wider select-all" id="code">${esc(ticket.code)}</p>

        <div class="mt-6 text-left bg-paper border-2 border-ink rounded-lg p-4 text-sm">
          <p class="font-black mb-2">兌換規則</p>
          <dl class="grid grid-cols-[4.5rem_1fr] gap-y-2">
            <dt class="font-bold">日期</dt><dd>${esc(cfg.redeem.date)}${cfg.redeem.time ? `　${esc(cfg.redeem.time)}` : ''}</dd>
            <dt class="font-bold">地點</dt><dd>${esc(cfg.redeem.place)}</dd>
            <dt class="font-bold">庫存</dt><dd id="stock-line">${stockLine}</dd>
          </dl>
          <ul class="mt-3 list-disc pl-5 text-xs leading-relaxed text-ink/80 space-y-1">
            <li>請於兌換期間至現場出示此畫面，由工作人員掃描核銷。</li>
            <li>每人限兌換一次，核銷後此 QR Code 即失效。</li>
            <li>掃描時請將螢幕亮度調高。</li>
          </ul>
        </div>
        ${used
          ? `<p class="mt-4 text-sm font-bold">感謝參與！歡迎繼續挑戰其他關卡。</p>`
          : `<button type="button" class="btn btn-white btn-sm mt-4" id="refresh">↻ 更新核銷狀態</button>`}
      </article>`);
    const r = app.querySelector('#refresh');
    if (r) r.onclick = async () => { await render(); toast('已更新', 'ok'); };
  }

  render();
})();
