/* =========================================================
 * 玩家頁（index.html）：依「城市採集說明」設計稿
 *   #/            首頁：主視覺、如何加入、登入表單（已登入顯示進度）
 *   #/list/<語言>  國家語言關卡列表 + 題目卡
 *   #/tray        我的母語積木收集盤
 *   #/redeem      兌換 QR Code（核銷後蓋上「已核銷」印章）
 * 底部固定選單：未登入時，收集盤與關卡列表會引導到登入表單
 * ========================================================= */
(async function () {
  const { config: cfg, api, esc, toast, lang, task, points } = MLB;
  const app = document.getElementById('app');
  const IMG = 'images/ui/';
  let timer = null;   // 答錯冷卻倒數
  let poll = null;    // 兌換頁自動更新核銷狀態

  /* 頁尾與底部選單 */
  document.getElementById('contact-lines').innerHTML = MLB.contactLines();
  const mainSite = document.getElementById('main-site');
  if (cfg.mainSite.url) mainSite.href = cfg.mainSite.url;

  try {
    await api.boot();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<div class="panel p-6 text-center mt-8"><p class="round text-xl">暫時連不上伺服器</p>
      <p class="text-sm mt-1">${esc(err.message)}</p>
      <button class="pill-btn mt-5" onclick="location.reload()">重新整理</button></div>`;
    return;
  }
  const { languages, tasks } = MLB;
  const NEED = cfg.requiredPoints;

  /* ======================= 路由 ======================= */
  let me = null;
  let lastView = '';

  async function render() {
    clearInterval(timer); clearInterval(poll);
    try { me = await api.currentPlayer(); }
    catch (err) { toast(err.message, 'err'); return; }
    const [, view = '', arg] = (location.hash || '#/').split('/');
    const needLogin = ['list', 'tray', 'redeem'].includes(view);
    setDock(view || 'home');

    if (needLogin && !me) {
      viewHome({ focusForm: true });
      toast('請先登入，才能開始採集喔！', 'err');
      return;
    }
    const keepScroll = view === 'list' && lastView === 'list';
    lastView = view;
    if (view === 'list') viewList(arg);
    else if (view === 'tray') viewTray();
    else if (view === 'redeem') await viewRedeem();
    else viewHome();
    if (!keepScroll) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', render);

  function setDock(view) {
    // 登入後，「立即登入」換成「已登入」（點了一樣到首頁，可看進度或登出）
    const login = document.querySelector('.dock [data-nav="home"] img');
    const src = `${IMG}${me ? 'nav-loggedin' : 'nav-login'}.webp`;
    if (login.getAttribute('src') !== src) { login.src = src; login.alt = me ? '已登入' : '立即登入'; }
    document.querySelectorAll('.dock [data-nav]').forEach(a => {
      const on = a.dataset.nav === view || (a.dataset.nav === 'tray' && view === 'redeem');
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  const mount = html => { app.innerHTML = `<div class="view-enter pt-4">${html}</div>`; };
  const langName = t => t.sub || lang(t.lang).name;

  /* ======================= 首頁 ======================= */
  function viewHome({ focusForm = false } = {}) {
    const hero = `
      <div class="hero"><img src="${IMG}hero.webp" alt="1/30–1/31 2027 世界母語日 國家語言生活節 母語積木王國｜2027 世界母語日｜母語積木城市採集，1/30（六）、1/31（日）國立臺灣美術館" width="1400" height="933"></div>
      <section class="panel" aria-label="如何加入母語積木城市採集">
        <img src="${IMG}howto.webp" alt="如何加入母語積木城市採集？選擇語言 → 前往指定地點找線索 → 答題集點 → 活動現場換獎" class="block w-full h-auto">
      </section>`;

    if (!me) {
      mount(`${hero}<section class="mt-6" id="join-box" aria-label="登入"></section>`);
      MLB.joinWidget(app.querySelector('#join-box'), {
        onDone(p, { existing }) {
          toast(existing ? `歡迎回來，${p.name}！` : '登入成功，開始採集吧！', 'ok');
          location.hash = '#/list';
        },
      });
      if (focusForm) {
        const box = app.querySelector('#join-box');
        requestAnimationFrame(() => {
          box.scrollIntoView({ behavior: 'smooth', block: 'start' });
          box.querySelector('#j-phone').focus({ preventScroll: true });
        });
      }
      return;
    }

    const pts = points(me);
    const ready = pts >= NEED;
    mount(`${hero}
      <section class="panel mt-6 p-5 text-center text-ink">
        <p class="round text-lg text-navy">歡迎回來</p>
        <p class="round text-3xl mt-1">${esc(me.name)}</p>
        <p class="mt-3 font-bold">已蒐集 <span class="round text-2xl text-navy">${pts}</span> 個母語積木${ready ? '，可以兌換好禮了！' : `，再 ${NEED - pts} 個就能兌換好禮`}</p>
        <div class="mt-5 grid gap-3">
          ${ready ? `<a href="#/redeem" class="pill-btn grid place-items-center !bg-[#EFD73D]">🎁 查看兌換 QR Code</a>` : ''}
          <a href="#/list" class="pill-btn grid place-items-center">${pts ? '繼續採集' : '開始採集'}</a>
          <a href="#/tray" class="pill-btn grid place-items-center">母語積木收集盤</a>
        </div>
        <p class="mt-4 text-sm"><button type="button" id="logout" class="underline underline-offset-4 text-ink/70">不是你？登出</button></p>
      </section>`);
    app.querySelector('#logout').onclick = async () => {
      if (!confirm('確定要登出嗎？\n之後輸入相同的電話即可繼續。')) return;
      await api.logout();
      location.hash = '#/';
      render();
    };
  }

  /* ======================= 關卡列表 ======================= */
  function viewList(arg) {
    const pick = languages.find(l => l.id === arg)
      || languages.find(l => tasks.some(t => t.lang === l.id && !me.done[t.id]))
      || languages[0];
    const list = tasks.filter(t => t.lang === pick.id);

    mount(`
      <section class="panel" aria-label="國家語言關卡列表">
        <h1><img src="${IMG}list-header.webp" alt="國家語言關卡列表" class="panel-head"></h1>
        <div class="lang-grid" role="tablist" aria-label="選擇語言">
          ${languages.map(l => {
            const all = tasks.filter(t => t.lang === l.id);
            const done = all.filter(t => me.done[t.id]).length;
            return `
              <a href="#/list/${l.id}" class="lang-btn" role="tab" aria-current="${l.id === pick.id}" aria-selected="${l.id === pick.id}"
                 aria-label="${esc(l.name)}，已完成 ${done} / ${all.length} 關">
                <img src="${IMG}brick-${l.id}.webp" alt="" width="272" height="536">
                <span class="count ${done === all.length ? 'full' : ''}">${done}/${all.length}</span>
              </a>`;
          }).join('')}
        </div>
      </section>
      <div class="stack" id="tasks">
        ${list.map(cardHTML).join('')}
      </div>`);

    list.forEach(t => (me.done[t.id] ? renderSolved(t) : renderQuiz(t)));
    if (arg) requestAnimationFrame(() => app.querySelector('#tasks').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  function cardHTML(t) {
    const pending = '<div class="img-pending">🖼️ 手語示範圖片（圖片待提供）</div>';
    const image = 'image' in t ? (t.image ? `<img src="${esc(t.image)}" alt="題目圖片">` : pending) : '';
    const c = lang(t.lang);
    return `
      <article class="panel qcard" style="--qc:${esc(c.color)};--qd:${esc(c.dark)};--ql:${esc(c.light)}" id="t-${t.id}" aria-labelledby="t-${t.id}-h">
        <h2 class="qhead outline-text" id="t-${t.id}-h"><span>${esc(langName(t))}：</span><span>${esc(t.place.name)}</span></h2>
        <div class="qbody">
          <a class="img-btn w-[72%]" href="${esc(t.place.map || '#')}" target="_blank" rel="noopener">
            <img src="${IMG}btn-map.webp" alt="立即前往現場（開啟 Google 地圖）" width="800" height="156">
          </a>
          <div class="bubble" id="t-${t.id}-q"><p>${esc(t.question)}</p>${image}</div>
          <div data-area></div>
        </div>
      </article>`;
  }

  function optionsHTML(t, { disabled = false, correct = null } = {}) {
    return `
      <div role="radiogroup" aria-labelledby="t-${t.id}-q">
        ${t.options.map((o, i) => {
          const img = t.optionImages?.[i];
          const body = img ? `<img src="${esc(img)}" alt="${esc(o)}">` : esc(o);
          return `<button type="button" class="qopt ${correct === i + 1 ? 'correct' : ''}" role="radio" aria-checked="false"
                    data-choice="${i + 1}" ${disabled ? 'disabled' : ''}>${body}</button>`;
        }).join('')}
      </div>`;
  }

  function explainHTML(t, player) {
    const lines = player?.solved?.[t.id]?.explain || [];
    return lines.length ? `<ul class="explain">${lines.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  }

  function renderSolved(t) {
    const area = app.querySelector(`#t-${t.id} [data-area]`);
    if (!area) return;
    area.innerHTML = `
      ${optionsHTML(t, { disabled: true, correct: Number(me.solved?.[t.id]?.answer) || null })}
      ${explainHTML(t, me)}
      <p class="solved-badge"><img src="${IMG}brick.webp" alt="">已答對，獲得 1 個母語積木</p>`;
  }

  function renderQuiz(t) {
    const area = app.querySelector(`#t-${t.id} [data-area]`);
    area.innerHTML = `
      ${optionsHTML(t)}
      <div class="submit-wrap">
        <button type="button" class="img-btn w-[86%]" data-submit>
          <img src="${IMG}btn-submit.webp" alt="提交答案，領取母語積木" width="1000" height="162">
        </button>
        <p class="submit-note" aria-live="polite" data-note></p>
      </div>`;
    const opts = [...area.querySelectorAll('.qopt')];
    const submit = area.querySelector('[data-submit]');
    const note = area.querySelector('[data-note]');
    let chosen = null, busy = false, locked = false, cd = null;

    opts.forEach(o => (o.onclick = () => {
      if (locked) return;
      chosen = Number(o.dataset.choice);
      opts.forEach(x => { x.setAttribute('aria-checked', String(x === o)); x.classList.remove('wrong'); });
    }));

    function startCooldown(until) {
      locked = true;
      opts.forEach(o => { o.disabled = true; });
      submit.disabled = true;
      const tick = () => {
        const left = Math.ceil((until - Date.now()) / 1000);
        if (left > 0) { note.textContent = `${left} 秒後可以再作答，先回現場看看線索吧！`; return; }
        clearInterval(cd);
        locked = false; chosen = null;
        opts.forEach(o => { o.disabled = false; o.setAttribute('aria-checked', 'false'); o.classList.remove('wrong'); });
        submit.disabled = false;
        note.textContent = '';
      };
      clearInterval(cd);
      tick();
      if (locked) cd = setInterval(tick, 250);
    }

    submit.onclick = async () => {
      if (busy || locked) return;
      if (!chosen) { note.textContent = '請先選擇一個答案'; return; }
      busy = true;
      try {
        const res = await api.submitAnswer(t.id, chosen);
        me = res.player;
        if (res.correct) {
          renderSolved(t);
          refreshCounts();
          if (!res.already) correctModal(t);
          return;
        }
        const picked = opts.find(o => Number(o.dataset.choice) === chosen);
        picked?.classList.add('wrong');
        wrongPop();
        if (res.retryAt > Date.now()) startCooldown(res.retryAt);
        else { chosen = null; picked?.setAttribute('aria-checked', 'false'); }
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

  function refreshCounts() {
    app.querySelectorAll('.lang-btn').forEach(a => {
      const id = a.getAttribute('href').split('/').pop();
      const all = tasks.filter(t => t.lang === id);
      const done = all.filter(t => me.done[t.id]).length;
      const c = a.querySelector('.count');
      c.textContent = `${done}/${all.length}`;
      c.classList.toggle('full', done === all.length);
    });
  }

  /* 答對：恭喜你答對了！獲得 1 點 + 該題解釋 */
  function correctModal(t) {
    const pts = points(me);
    const reached = pts === NEED;
    const answer = t.options[(me.solved?.[t.id]?.answer || 1) - 1];
    const prev = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'fb-modal';
    wrap.innerHTML = `
      <div class="panel fb-card" role="dialog" aria-modal="true" aria-label="恭喜你答對了！獲得 1 點">
        <img src="${IMG}correct-header.webp" alt="恭喜你答對了！獲得 1 點" class="panel-head">
        <div class="fb-body">
          ${explainHTML(t, me).replace('class="explain"', 'class="space-y-1.5"') || `<p>答案是「${esc(answer)}」。</p>`}
          <p class="mt-4 text-center font-bold text-navy">${reached
            ? `🎉 集滿 ${NEED} 個母語積木，兌換 QR Code 已解鎖！`
            : `目前已蒐集 <span class="round text-xl">${pts}</span> 個母語積木`}</p>
          <div class="mt-4 grid gap-3">
            ${pts >= NEED ? `<a href="#/redeem" class="pill-btn grid place-items-center !bg-[#EFD73D]" data-close>🎁 前往兌換好禮</a>` : ''}
            <a href="#/tray" class="pill-btn grid place-items-center" data-close>看我的收集盤</a>
            <button type="button" class="pill-btn" data-close data-autofocus>繼續採集</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    document.body.classList.add('modal-open');
    const close = () => {
      wrap.remove();
      document.body.classList.remove('modal-open');
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
    wrap.querySelector('[data-autofocus]').focus();
  }

  /* 答錯：哎呀…不小心答錯了，請再仔細找找現場的線索！ */
  function wrongPop() {
    document.querySelector('.wrong-pop')?.remove();
    const el = document.createElement('div');
    el.className = 'wrong-pop';
    el.setAttribute('role', 'alert');
    el.innerHTML = `<img src="${IMG}wrong.webp" alt="哎呀…不小心答錯了，請再仔細找找現場的線索！" class="w-full h-auto">`;
    document.body.appendChild(el);
    navigator.vibrate?.(120);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 2200);
  }

  /* ======================= 收集盤 ======================= */
  const HEX = `<svg viewBox="0 0 100 110" aria-hidden="true"><polygon points="50,3 96,29 96,81 50,107 4,81 4,29"
    fill="#fff" stroke="currentColor" stroke-width="2.2" stroke-dasharray="6 4"/></svg>`;

  function viewTray() {
    const pts = points(me);
    const ready = pts >= NEED;
    // 積木依答對的先後順序放：第 1 個答對的放 1 號格，與題號無關
    const got = Object.entries(me.done).sort((a, b) => a[1] - b[1]).map(([id]) => task(id));
    const seen = Number(sessionStorage.getItem('mlb_tray_count')) || 0;
    mount(`
      <section class="panel" aria-label="我的母語積木收集盤">
        <h1><img src="${IMG}tray-header.webp" alt="我的母語積木收集盤：集滿 ${NEED} 點即可兌換好禮（數量有限，換完為止）" class="panel-head"></h1>
        <p class="sr-only">已蒐集 ${pts} 個母語積木，共 ${tasks.length} 關。</p>
        <div class="tray-grid">
          ${tasks.map((_, i) => {
            const n = i + 1;
            const on = n <= pts;
            const t = got[i];
            return `
              <a href="#/list${t ? `/${t.lang}` : ''}" class="hex ${on ? 'on' : ''} ${on && n > seen ? 'pop' : ''} ${n === NEED ? 'goal' : ''}"
                 aria-label="第 ${n} 個積木，${on ? `已獲得${t ? `（${esc(langName(t))}：${esc(t.place.name)}）` : ''}` : '尚未獲得'}">
                ${HEX}<span class="num">${n}</span>
                ${on ? `<img src="${IMG}brick.webp" alt="" class="got">` : ''}
              </a>`;
          }).join('')}
        </div>
        <div class="tray-foot">
          <p class="font-bold text-ink">已蒐集 <span class="round text-2xl text-navy">${pts}</span> / ${tasks.length} 個母語積木</p>
          ${ready
            ? `<a href="#/redeem" class="pill-btn grid place-items-center mt-4 !bg-[#EFD73D]">🎁 兌換好禮</a>`
            : `<p class="mt-1 text-sm text-ink/70">再答對 ${NEED - pts} 關，就能兌換限量好禮！</p>
               <a href="#/list" class="pill-btn grid place-items-center mt-4">前往關卡列表</a>`}
        </div>
      </section>`);
    sessionStorage.setItem('mlb_tray_count', String(pts));
  }

  /* ======================= 兌換 QR Code ======================= */
  async function viewRedeem() {
    if (points(me) < NEED) { location.replace('#/tray'); return; }
    let ticket;
    try {
      ticket = await api.getRedeemTicket();
      if (!ticket) throw new Error('兌換資格尚未生效，請重新整理');
    } catch (err) {
      console.error(err);
      mount(`<div class="panel p-6 text-center"><p class="round text-lg">暫時無法取得兌換資料</p><button class="pill-btn mt-4" id="retry">重試</button></div>`);
      app.querySelector('#retry').onclick = render;
      return;
    }

    let qrSvg;
    try {
      const qr = qrcode(0, 'M');
      qr.addData(cfg.qrPrefix + ticket.code);
      qr.make();
      qrSvg = qr.createSvgTag(8, 0);
    } catch {
      qrSvg = `<p class="text-xs text-center text-ink">QR Code 載入失敗，請出示下方兌換碼</p>`;
    }
    const used = ticket.redeemed;

    mount(`
      <section class="ticket" aria-label="兌換 QR Code">
        <img src="${IMG}qr-bg.webp" class="bg" width="1200" height="2104"
             alt="恭喜你集滿五點！請使用以下 QR Code，至服務台領取限量好禮（數量有限，每人一份，送完為止）。限量提醒：本活動紀念品將依現場服務台核銷順序發放，換完為止。核銷須知：請於 116/01/30（六）至 01/31（日）至活動服務台，出示本網頁即時畫面由工作人員掃描核銷。領取限制：每組登入帳號限兌換乙份，核銷後條碼即失效。">
        <div class="qr ${used ? 'used' : ''}" role="img" aria-label="兌換 QR Code${used ? '（已核銷）' : ''}">${qrSvg}${used ? `<img src="${IMG}stamp.webp" alt="" class="redeemed-mark">` : ''}</div>
      </section>
      <section class="panel mt-4 p-4 text-center text-ink">
        <p class="text-sm font-bold">${esc(me.name)}　兌換碼</p>
        <p class="round text-2xl tracking-wider text-navy select-all">${esc(ticket.code)}</p>
        <p class="mt-2 text-sm ${used ? 'font-bold text-wine' : 'text-ink/70'}">${used
          ? `已於 ${esc(MLB.fmtTime(ticket.redeemedAt))} 完成核銷，感謝參與！`
          : '掃描時請將螢幕亮度調高。工作人員核銷後，此頁會自動蓋上「已核銷」印章。'}</p>
      </section>`);

    // 未核銷：每 10 秒自動確認一次，核銷後立刻蓋章
    if (!used) {
      poll = setInterval(async () => {
        if (document.hidden) return;
        const t = await api.getRedeemTicket().catch(() => null);
        if (t?.redeemed) { clearInterval(poll); render(); }
      }, 10000);
    }
  }

  render();
})();
