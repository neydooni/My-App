'use strict';

const NAV = [
  { key: 'dashboard', label: 'داشبورد', ic: '📊' },
  { key: 'members', label: 'اعضا', ic: '👥' },
  { key: 'attendance', label: 'حضور و غیاب', ic: '✅' },
  { key: 'finance', label: 'مالی و اشتراک', ic: '💰' },
  { key: 'classes', label: 'کلاس‌ها و مربیان', ic: '🏃' },
  { key: 'sms', label: 'پیامک', ic: '📱' },
  { key: 'settings', label: 'تنظیمات', ic: '⚙️' }
];

const Router = {
  current: null,
  contentEl: null,
  titleEl: null,

  async go(key) {
    const page = Pages[key];
    if (!page) return;
    // پاک‌سازی صفحه قبلی
    if (this.contentEl && this.contentEl._cleanup) { try { this.contentEl._cleanup(); } catch (e) {} }
    this.current = key;
    $$('.nav button').forEach((b) => b.classList.toggle('active', b.dataset.key === key));
    this.titleEl.textContent = page.title;
    this.contentEl.innerHTML = '';
    this.contentEl._cleanup = null;
    try { await page.render(this.contentEl); }
    catch (e) { showError(e); this.contentEl.innerHTML = '<div class="empty">خطا در بارگذاری صفحه</div>'; }
  }
};

function renderLayout() {
  const app = $('#app');
  app.innerHTML = `
    <div class="layout">
      <aside class="sidebar">
        <div class="brand">
          <div class="logo">🏋️</div>
          <div class="name">${esc(App.settings.club_name || 'مدیریت باشگاه')}<small>سیستم جامع باشگاه</small></div>
        </div>
        <nav class="nav">
          ${NAV.map((n) => `<button data-key="${n.key}"><span class="ic">${n.ic}</span><span>${n.label}</span></button>`).join('')}
        </nav>
        <div class="sidebar-footer">
          <div class="user-chip"><div class="av">👤</div><div>${esc(App.user.full_name || App.user.username)}<br><small>${App.user.role === 'admin' ? 'مدیر' : 'کارمند'}</small></div></div>
          <button class="btn ghost" id="logout-btn" style="width:100%;margin-top:8px">🚪 خروج</button>
        </div>
      </aside>
      <main class="main">
        <div class="topbar"><h2 id="page-title">داشبورد</h2><div class="date fa-num">${jLong(new Date())}</div></div>
        <div class="content" id="content"></div>
      </main>
    </div>`;

  Router.contentEl = $('#content');
  Router.titleEl = $('#page-title');
  $$('.nav button').forEach((b) => b.onclick = () => Router.go(b.dataset.key));
  $('#logout-btn').onclick = () => { App.user = null; renderLogin(); };
  Router.go('dashboard');
}

function renderLogin() {
  const app = $('#app');
  app.innerHTML = `
    <div class="login-wrap">
      <div class="login-card">
        <div class="login-logo">🏋️</div>
        <h1>سیستم مدیریت باشگاه</h1>
        <div class="sub">برای ورود، نام کاربری و رمز عبور را وارد کنید</div>
        <form id="login-form">
          <div class="field"><label>نام کاربری</label><input name="username" value="admin" autofocus /></div>
          <div class="field"><label>رمز عبور</label><input name="password" type="password" value="" /></div>
          <button class="btn primary" type="submit" style="width:100%;justify-content:center;padding:12px">ورود</button>
        </form>
        <div class="hint" style="text-align:center;margin-top:16px">نام کاربری و رمز پیش‌فرض: <span class="fa-num">admin / admin</span></div>
      </div>
    </div>`;
  $('#login-form').onsubmit = async (e) => {
    e.preventDefault();
    const v = formValues(e.target);
    try {
      const r = await callApi('auth:login', v.username, v.password);
      if (r.ok === false) { toast(r.message, 'error'); return; }
      App.user = r.user;
      renderLayout();
    } catch (err) { showError(err); }
  };
}

async function boot() {
  try {
    App.settings = await callApi('settings:getAll');
    App.currency = App.settings.currency || 'تومان';
  } catch (e) { console.error(e); }
  renderLogin();
}

document.addEventListener('DOMContentLoaded', boot);
