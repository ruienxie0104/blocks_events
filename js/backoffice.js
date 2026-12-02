/* =========================================================
 * 後台（/admin/）與核銷頁（/staff/）共用：
 * 登入畫面、右上角帳號列、改密碼、API 錯誤處理
 * ========================================================= */
(function (MLB) {
  const { api, esc, toast, modal } = MLB;

  const field = (label, html) => `<label class="block"><span class="font-bold text-sm">${label}</span>${html}</label>`;

  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

  /** 產生 call(fn)：執行 API，錯誤時顯示訊息；登入過期（401）時呼叫 onExpired */
  function caller(onExpired) {
    return async fn => {
      try {
        return await fn();
      } catch (err) {
        if (err.status === 401) {
          toast('登入已過期，請重新登入', 'err');
          await onExpired();
        } else {
          toast(err.message, 'err');
        }
        throw err;
      }
    };
  }

  function bootError(app, err) {
    app.innerHTML = `<div class="brick p-6 text-center max-w-md mx-auto mt-8"><p class="font-black text-lg">連不上伺服器</p>
      <p class="text-sm mt-1">${esc(err.message)}</p><button class="btn mt-4" onclick="location.reload()">重新整理</button></div>`;
  }

  /** 登入表單。area = 'admin' 時伺服器只接受管理員帳號 */
  function loginView(app, { title, intro, area = '', footer = '', onLogin }) {
    app.innerHTML = `
      <div class="brick p-6 mt-8 max-w-sm mx-auto view-enter">
        <h1 class="text-xl font-black mb-1">${title}</h1>
        <p class="text-sm text-ink/70 mb-5">${intro}</p>
        <form id="login" class="space-y-4">
          ${field('帳號', '<input name="username" class="field mt-1" autocomplete="username" autocapitalize="off" spellcheck="false" required>')}
          ${field('密碼', '<input type="password" name="password" class="field mt-1" autocomplete="current-password" required>')}
          <button class="btn btn-ink w-full">登入</button>
        </form>
        ${footer}
      </div>`;
    const form = app.querySelector('#login');
    form.username.focus();
    form.onsubmit = async e => {
      e.preventDefault();
      try {
        const me = await api.staffLogin(form.username.value.trim(), form.password.value, area);
        toast(`歡迎，${me.display_name}`, 'ok');
        onLogin(me);
      } catch (err) {
        form.password.value = '';
        form.password.classList.add('invalid');
        shake(form);
        toast(err.message, 'err');
      }
    };
  }

  function changePasswordModal(call) {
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

  /** 右上角：名稱、權限、改密碼、登出 */
  function whoBar(el, me, { call, onLogout, extra = '' }) {
    const admin = me.role === 'admin';
    el.innerHTML = `
      ${extra}
      <span class="hidden sm:inline font-bold">${esc(me.display_name)}</span>
      <span class="chip ${admin ? 'chip-done' : 'chip-ok'} !text-ink">${admin ? '管理員' : '工作人員'}</span>
      <button class="btn btn-white btn-sm !text-ink" data-pw>改密碼</button>
      <button class="btn btn-white btn-sm !text-ink" data-out>登出</button>`;
    el.querySelector('[data-pw]').onclick = () => changePasswordModal(call);
    el.querySelector('[data-out]').onclick = async () => {
      await api.staffLogout().catch(() => {});
      onLogout();
    };
  }

  MLB.bo = { field, shake, caller, bootError, loginView, changePasswordModal, whoBar };
})(window.MLB);
