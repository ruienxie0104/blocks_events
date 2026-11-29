/* =========================================================
 * 共用介面元件：提示訊息、彈窗、玩法說明、隱私權宣告、
 *               快速登入表單、積木收集盤
 * ========================================================= */
(function (MLB) {
  const { config: cfg, esc, isoSVG, towers } = MLB;
  const NEED = cfg.requiredPoints;

  const COUNTIES = ['臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣',
    '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣', '海外'];
  const AGES = ['12 歲以下', '13 – 18 歲', '19 – 29 歲', '30 – 39 歲', '40 – 49 歲', '50 – 64 歲', '65 歲以上'];

  /* ---------------- 提示訊息 ---------------- */
  function toast(msg, type = 'info') {
    let box = document.getElementById('toast-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toast-box';
      box.className = 'fixed inset-x-0 top-4 z-[70] flex flex-col items-center gap-2 pointer-events-none px-4';
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.setAttribute('role', 'status');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('toast-out'); setTimeout(() => el.remove(), 300); }, 2400);
  }

  /* ---------------- 彈窗 ---------------- */
  function modal({ title = '', html = '', onClose } = {}) {
    const prev = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <div class="modal brick" role="dialog" aria-modal="true" aria-label="${esc(title || '訊息')}">
        <button type="button" class="modal-x" data-close aria-label="關閉">✕</button>
        ${title ? `<h2 class="text-xl font-black mb-4 pr-9">${esc(title)}</h2>` : ''}
        <div class="modal-body">${html}</div>
      </div>`;
    document.body.appendChild(wrap);
    document.body.classList.add('modal-open');
    let closed = false;
    const onKey = e => { if (e.key === 'Escape') close(); };
    function close() {
      if (closed) return;
      closed = true;
      wrap.remove();
      document.removeEventListener('keydown', onKey);
      if (!document.querySelector('.modal-backdrop')) document.body.classList.remove('modal-open');
      prev?.focus?.();
      onClose?.();
    }
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
    (wrap.querySelector('[data-autofocus]') || wrap.querySelector('.modal-x')).focus();
    return { el: wrap, close };
  }

  /* ---------------- 四步驟玩法說明彈窗 ---------------- */
  function howToPlay() {
    const steps = [
      ['掃碼登入', '#E5483B', `掃描活動 QR Code 或點選網站連結進入活動網頁，輸入手機號碼或 Email 與基本資料，就能開始。`],
      ['找線索', '#2F7BE0', `依五大國家語言關卡的提示前往指定地點，觀察現場的文字、圖像、顏色、數字或環境線索。`],
      ['答題集點', '#F2A516', `在網頁上選出正確答案，每答對一關獲得 1 點。集滿 ${NEED} 點，系統自動產生專屬兌換 QR Code。`],
      ['現場換獎', '#12A38A', `${cfg.redeem.date} 至${cfg.redeem.place}出示 QR Code，由工作人員核銷後兌換專屬紀念品乙份（限量 ${cfg.prizeTotal} 份）。`],
    ];
    return modal({
      title: '玩法說明',
      html: `
        <ol class="space-y-3">
          ${steps.map(([t, c, d], i) => `
            <li class="flex gap-3 items-start">
              <span class="font-pixel text-sm text-white grid place-items-center size-10 shrink-0 rounded-lg border-[2.5px] border-ink" style="background:${c};box-shadow:inset 0 -4px 0 rgba(0,0,0,.2)">${i + 1}</span>
              <div>
                <p class="font-black text-lg leading-tight">${t}</p>
                <p class="text-sm leading-relaxed mt-1">${esc(d)}</p>
              </div>
            </li>`).join('')}
        </ol>
        <p class="mt-4 text-center font-black text-sm bg-paper border-2 border-ink rounded-lg py-2">掃碼登入 ➔ 找線索 ➔ 答題集點 ➔ 現場換獎</p>
        <button type="button" class="btn btn-red w-full mt-4" data-close data-autofocus>我知道了</button>`,
    });
  }

  /* ---------------- 隱私權宣告 ---------------- */
  function contactLines() {
    const c = cfg.contact;
    const v = s => s ? esc(s) : '<span class="opacity-60">待提供</span>';
    return `客服電話：${v(c.phone)}　Email：${v(c.email)}${c.hours ? `　服務時間：${esc(c.hours)}` : ''}`;
  }

  function privacy() {
    return modal({
      title: '隱私權宣告',
      html: `
        <div class="text-sm leading-relaxed space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          <p>${esc(cfg.organizer)}（以下稱主辦單位）為辦理「${esc(cfg.eventName)}」活動，依個人資料保護法規定，向您告知下列事項：</p>
          <p><b>一、蒐集目的</b><br>活動參與紀錄、紀念品兌換資格確認與核銷、活動成效統計分析。</p>
          <p><b>二、蒐集之個人資料類別</b><br>姓名或暱稱、手機號碼或電子郵件、性別、年齡層、居住縣市，以及您在活動中的闖關與兌換紀錄。</p>
          <p><b>三、利用期間、地區、對象及方式</b><br>自您填寫資料起至活動結束後六個月止，由主辦單位及受其委託辦理本活動之單位，於中華民國境內以前述目的之必要範圍內利用；統計結果僅以去識別化方式呈現。</p>
          <p><b>四、您的權利</b><br>您可向主辦單位請求查詢、閱覽、製給複製本、補充或更正、停止蒐集處理利用，或刪除您的個人資料。</p>
          <p><b>五、不提供資料之影響</b><br>您可自由選擇是否提供資料；若不提供，將無法參加本活動之集點與兌換。</p>
          <p><b>六、聯絡方式</b><br>${contactLines()}</p>
        </div>
        <button type="button" class="btn btn-white w-full mt-4" data-close data-autofocus>關閉</button>`,
    });
  }

  /* ---------------- 快速登入／進度查詢表單 ----------------
   * 先輸入手機或 Email：查得到就直接登入；查不到就展開基本資料欄位完成報名。
   * onDone(player, { existing })
   */
  function joinWidget(container, { onDone }) {
    const choice = v => `<label class="choice"><input type="radio" name="gender" value="${v}"><span>${v}</span></label>`;
    container.innerHTML = `
      <form class="space-y-4" novalidate>
        <div>
          <label class="font-bold text-sm" for="j-contact">手機號碼或 Email <b class="text-brick">*</b></label>
          <input id="j-contact" name="contact" class="field mt-1" autocomplete="email" inputmode="email" placeholder="0912345678 或 name@example.com">
          <p class="text-xs text-ink/60 mt-1" data-tip>已參加過的朋友，輸入後即可查詢進度、繼續遊戲。</p>
        </div>
        <div data-more hidden class="space-y-4">
          <p class="text-sm font-bold bg-paper border-2 border-ink rounded-lg px-3 py-2">👋 第一次參加！再填寫基本資料就能開始。</p>
          <div>
            <label class="font-bold text-sm" for="j-name">姓名或暱稱 <b class="text-brick">*</b></label>
            <input id="j-name" name="name" class="field mt-1" maxlength="20" autocomplete="nickname" placeholder="兌換時將核對此名稱">
          </div>
          <fieldset>
            <legend class="font-bold text-sm">性別 <b class="text-brick">*</b></legend>
            <div class="grid grid-cols-3 gap-2 mt-1">${['男', '女', '不透露'].map(choice).join('')}</div>
          </fieldset>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="font-bold text-sm" for="j-age">年齡 <b class="text-brick">*</b></label>
              <select id="j-age" name="age" class="field mt-1"><option value="">請選擇</option>${AGES.map(a => `<option>${a}</option>`).join('')}</select>
            </div>
            <div>
              <label class="font-bold text-sm" for="j-city">居住縣市 <b class="text-brick">*</b></label>
              <select id="j-city" name="city" class="field mt-1"><option value="">請選擇</option>${COUNTIES.map(a => `<option>${a}</option>`).join('')}</select>
            </div>
          </div>
          <label class="flex gap-3 items-start bg-paper border-2 border-ink rounded-lg p-3 text-sm leading-relaxed cursor-pointer">
            <input type="checkbox" name="agree" class="mt-1 size-5 accent-[#E5483B] shrink-0">
            <span>我已閱讀並同意<button type="button" class="underline font-bold" data-open="privacy">隱私權宣告</button>，同意主辦單位於本活動範圍內使用上述資料。<b class="text-brick">*</b></span>
          </label>
        </div>
        <button class="btn btn-red w-full text-lg" data-submit>登入／查詢進度</button>
      </form>`;

    const form = container.querySelector('form');
    const more = form.querySelector('[data-more]');
    const btn = form.querySelector('[data-submit]');
    let busy = false;

    const fail = msg => {
      toast(msg, 'err');
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
    };
    form.addEventListener('input', e => e.target.classList?.remove('invalid'));

    form.onsubmit = async e => {
      e.preventDefault();
      if (busy) return;
      const fd = Object.fromEntries(new FormData(form));
      const contact = MLB.normalizeContact(fd.contact);
      form.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
      const mark = name => form.querySelector(`[name=${name}]`)?.classList.add('invalid');
      if (!MLB.isValidContact(contact)) { mark('contact'); return fail('請填寫正確的手機號碼（09 開頭共 10 碼）或 Email'); }

      busy = true;
      try {
        // 第一步：只有手機／Email → 查詢是否已參加
        if (more.hidden) {
          const p = await MLB.api.login(contact);
          if (p) return onDone(p, { existing: true });
          more.hidden = false;
          btn.textContent = '開始闖關 ▶';
          form.querySelector('[data-tip]').textContent = '下次回來只要輸入這個，就能繼續遊戲。';
          form.querySelector('#j-name').focus();
          return;
        }
        // 第二步：基本資料 → 報名
        if (!fd.name?.trim()) { mark('name'); return fail('請填寫姓名或暱稱'); }
        if (!fd.gender) return fail('請選擇性別');
        if (!fd.age) { mark('age'); return fail('請選擇年齡'); }
        if (!fd.city) { mark('city'); return fail('請選擇居住縣市'); }
        if (!fd.agree) return fail('請勾選同意隱私權宣告');
        const existed = await MLB.api.findPlayer(contact);
        const p = await MLB.api.register({ name: fd.name.trim(), contact, gender: fd.gender, age: fd.age, city: fd.city });
        onDone(p, { existing: !!existed });
      } catch (err) {
        console.error(err);
        fail('系統忙碌中，請稍後再試');
      } finally {
        busy = false;
      }
    };
  }

  /* ---------------- 集點進度條：積木收集盤 ---------------- */
  function trayHTML(player) {
    const ids = Object.entries(player?.done || {}).sort((a, b) => a[1] - b[1]).map(([id]) => id);
    const pts = ids.length;
    const slots = Array.from({ length: NEED }, (_, i) => {
      const t = ids[i] && MLB.task(ids[i]);
      if (!t) return `<span class="slot"><span class="font-pixel text-[10px] opacity-40">${i + 1}</span></span>`;
      return `<span class="slot on" title="${esc(MLB.lang(t.lang).name)}">${isoSVG([{ x: 0, y: 0, z: 0, c: MLB.lang(t.lang).color }], { size: 20, strokeWidth: 1.6 })}</span>`;
    }).join('');
    return `<div class="tray" role="img" aria-label="積木收集盤：已蒐集 ${Math.min(pts, NEED)} / ${NEED} 點">${slots}</div>`;
  }

  function logoSVG() {
    return isoSVG(towers([{ x: 0, y: 0, h: 1, c: '#E5483B' }, { x: 1, y: 0, h: 2, c: '#FFD23F' }, { x: 0, y: 1, h: 2, c: '#2F7BE0' }]), { size: 14, strokeWidth: 1 });
  }

  /* 全站共用：任何帶 data-open="howto" / "privacy" 的元素，點了就開對應彈窗 */
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-open]');
    if (!el) return;
    e.preventDefault();
    if (el.dataset.open === 'howto') howToPlay();
    if (el.dataset.open === 'privacy') privacy();
  });

  Object.assign(MLB, { toast, modal, howToPlay, privacy, joinWidget, trayHTML, logoSVG, contactLines });
})(window.MLB);
