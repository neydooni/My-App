'use strict';
window.Pages = window.Pages || {};

Pages.settings = {
  title: 'تنظیمات',
  tab: 'club',

  async render(root) {
    root.innerHTML = `
      <div class="tabs">
        <button data-tab="club">🏢 اطلاعات باشگاه</button>
        <button data-tab="sms">📱 پنل پیامک</button>
        <button data-tab="users">👤 کاربران</button>
        <button data-tab="backup">💾 پشتیبان‌گیری</button>
      </div>
      <div id="settab-body"></div>`;
    const bodyEl = $('#settab-body', root);
    const tabs = $$('[data-tab]', root);
    const activate = (name) => { this.tab = name; tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === name)); this[name](bodyEl); };
    tabs.forEach((t) => t.onclick = () => activate(t.dataset.tab));
    activate(this.tab);
  },

  async club(root) {
    const s = await callApi('settings:getAll');
    const fields = [
      { name: 'club_name', label: 'نام باشگاه', full: true },
      { name: 'club_phone', label: 'تلفن باشگاه' },
      { name: 'currency', label: 'واحد پول', default: 'تومان' },
      { name: 'barcode_prefix', label: 'پیشوند بارکد', hint: 'در ابتدای کد عضویت قرار می‌گیرد' },
      { name: 'club_address', label: 'آدرس', type: 'textarea', full: true }
    ];
    const form = buildForm(fields, s);
    root.innerHTML = '';
    const panel = el('<div class="panel" style="margin-top:0;max-width:720px"><h3>🏢 اطلاعات باشگاه</h3></div>');
    panel.appendChild(form);
    const save = el('<button class="btn primary">💾 ذخیره تنظیمات</button>');
    panel.appendChild(save);
    root.appendChild(panel);
    save.onclick = async () => {
      try { await callApi('settings:set', formValues(form)); App.settings = await callApi('settings:getAll'); App.currency = App.settings.currency || 'تومان'; toast('تنظیمات ذخیره شد'); }
      catch (e) { showError(e); }
    };
  },

  async sms(root) {
    const s = await callApi('settings:getAll');
    const fields = [
      { name: 'sms_enabled', label: 'وضعیت پنل پیامک', type: 'select', full: true, options: [{ value: '0', label: 'غیرفعال' }, { value: '1', label: 'فعال' }] },
      { name: 'sms_provider', label: 'سرویس‌دهنده', placeholder: 'kavenegar، melipayamak، ...' },
      { name: 'sms_sender', label: 'شماره فرستنده' },
      { name: 'sms_api_key', label: 'کلید API', full: true }
    ];
    const form = buildForm(fields, s);
    root.innerHTML = '';
    const panel = el(`<div class="panel" style="margin-top:0;max-width:720px"><h3>📱 پنل پیامک</h3>
      <div class="hint" style="margin-bottom:14px">برای ارسال واقعی پیامک، اطلاعات پنل پیامکی خود را وارد و وضعیت را «فعال» کنید. در حالت آفلاین یا غیرفعال، پیام‌ها در صندوق خروج صف می‌شوند.</div></div>`);
    panel.appendChild(form);
    const save = el('<button class="btn primary">💾 ذخیره</button>');
    panel.appendChild(save);
    root.appendChild(panel);
    save.onclick = async () => {
      try { await callApi('settings:set', formValues(form)); App.settings = await callApi('settings:getAll'); toast('تنظیمات پیامک ذخیره شد'); }
      catch (e) { showError(e); }
    };
  },

  async users(root) {
    root.innerHTML = `
      <div class="toolbar"><button class="btn primary" id="new-user">➕ کاربر جدید</button><div class="spacer"></div></div>
      <div class="panel" style="margin-top:0"><div id="user-list"></div></div>`;
    const load = async () => {
      const listEl = $('#user-list', root);
      try {
        const rows = await callApi('users:list');
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>نام کاربری</th><th>نام</th><th>نقش</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>${rows.map((u) => `<tr><td class="fa-num">${esc(u.username)}</td>
            <td>${esc(u.full_name || '-')}</td><td>${u.role === 'admin' ? 'مدیر' : 'کارمند'}</td>
            <td>${u.is_active ? statusBadge('active') : statusBadge('inactive')}</td>
            <td class="actions">
              <button class="btn sm" data-pass="${u.id}">🔑 رمز</button>
              <button class="btn sm" data-toggle="${u.id}" data-active="${u.is_active}">${u.is_active ? '🚫 غیرفعال' : '✅ فعال'}</button>
              <button class="btn sm icon red" data-del="${u.id}">🗑️</button></td></tr>`).join('')}
          </tbody></table></div>`;
        $$('[data-pass]', listEl).forEach((b) => b.onclick = () => this.openPassForm(+b.dataset.pass));
        $$('[data-toggle]', listEl).forEach((b) => b.onclick = async () => { await callApi('users:setActive', +b.dataset.toggle, b.dataset.active !== '1'); load(); });
        $$('[data-del]', listEl).forEach((b) => b.onclick = async () => {
          if (await confirmDialog('حذف این کاربر؟', { danger: true, okText: 'حذف' })) {
            const r = await callApi('users:remove', +b.dataset.del);
            if (r.ok === false) toast(r.message, 'error'); else { toast('حذف شد'); load(); }
          }
        });
      } catch (e) { showError(e); }
    };
    $('#new-user', root).onclick = () => {
      const fields = [
        { name: 'username', label: 'نام کاربری', required: true },
        { name: 'full_name', label: 'نام کامل' },
        { name: 'password', label: 'رمز عبور', type: 'password', required: true },
        { name: 'role', label: 'نقش', type: 'select', options: [{ value: 'staff', label: 'کارمند' }, { value: 'admin', label: 'مدیر' }] }
      ];
      const form = buildForm(fields, {});
      const foot = el('<div></div>');
      const save = el('<button class="btn primary">💾 ایجاد</button>');
      const cancel = el('<button class="btn ghost">انصراف</button>');
      foot.append(save, cancel);
      const modal = openModal({ title: 'کاربر جدید', body: form, footer: foot });
      cancel.onclick = modal.close;
      save.onclick = async () => {
        const v = formValues(form);
        if (!v.username.trim() || !v.password) { toast('نام کاربری و رمز الزامی است', 'error'); return; }
        const r = await callApi('users:create', v);
        if (r.ok === false) toast(r.message, 'error'); else { toast('کاربر ایجاد شد'); modal.close(); load(); }
      };
    };
    await load();
  },

  openPassForm(id) {
    const form = buildForm([{ name: 'password', label: 'رمز عبور جدید', type: 'password', required: true, full: true }], {});
    const foot = el('<div></div>');
    const save = el('<button class="btn primary">💾 تغییر رمز</button>');
    const cancel = el('<button class="btn ghost">انصراف</button>');
    foot.append(save, cancel);
    const modal = openModal({ title: 'تغییر رمز عبور', body: form, footer: foot });
    cancel.onclick = modal.close;
    save.onclick = async () => {
      const v = formValues(form);
      if (!v.password) { toast('رمز را وارد کنید', 'error'); return; }
      await callApi('users:changePassword', id, v.password); toast('رمز تغییر کرد'); modal.close();
    };
  },

  async backup(root) {
    root.innerHTML = `
      <div class="panel" style="margin-top:0;max-width:720px">
        <h3>💾 پشتیبان‌گیری و بازگردانی</h3>
        <p class="hint" style="line-height:2;margin-bottom:16px">از داده‌های باشگاه به‌صورت منظم پشتیبان بگیرید. فایل پشتیبان شامل تمام اعضا، اشتراک‌ها، حضورها و اطلاعات مالی است.</p>
        <div class="row-flex">
          <button class="btn green" id="do-backup">📥 تهیه فایل پشتیبان</button>
          <button class="btn" id="do-restore">📤 بازگردانی از فایل</button>
        </div>
        <div class="hint" style="margin-top:14px;color:var(--amber)">⚠️ بازگردانی، داده‌های فعلی را با فایل پشتیبان جایگزین می‌کند و پس از آن برنامه بسته می‌شود تا تغییرات اعمال شود.</div>
      </div>`;
    $('#do-backup', root).onclick = async () => {
      try { const r = await callApi('backup:create'); if (r.ok) toast('پشتیبان با موفقیت ذخیره شد'); else if (!r.canceled) toast('خطا در پشتیبان‌گیری', 'error'); }
      catch (e) { showError(e); }
    };
    $('#do-restore', root).onclick = async () => {
      if (!await confirmDialog('با بازگردانی، تمام داده‌های فعلی جایگزین می‌شوند. ادامه می‌دهید؟', { danger: true, okText: 'بازگردانی' })) return;
      try {
        const r = await callApi('backup:restore');
        if (r.ok) { toast('فایل بازگردانی آماده شد. برنامه را ببندید و دوباره باز کنید.'); }
        else if (!r.canceled) toast(r.message || 'خطا', 'error');
      } catch (e) { showError(e); }
    };
  }
};
