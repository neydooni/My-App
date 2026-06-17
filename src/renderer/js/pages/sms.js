'use strict';
window.Pages = window.Pages || {};

Pages.sms = {
  title: 'پیامک',
  tab: 'send',

  async render(root) {
    root.innerHTML = `
      <div class="tabs">
        <button data-tab="send">📤 ارسال پیامک</button>
        <button data-tab="outbox">📨 صندوق خروج</button>
        <button data-tab="templates">📝 قالب‌ها</button>
      </div>
      <div id="stab-body"></div>`;
    const bodyEl = $('#stab-body', root);
    const tabs = $$('[data-tab]', root);
    const activate = (name) => { this.tab = name; tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === name)); this[name](bodyEl); };
    tabs.forEach((t) => t.onclick = () => activate(t.dataset.tab));
    activate(this.tab);
  },

  async send(root) {
    const [templates, settings] = await Promise.all([callApi('sms:templates'), callApi('settings:getAll')]);
    const enabled = settings.sms_enabled === '1';
    root.innerHTML = `
      ${!enabled ? '<div class="panel" style="border-color:var(--amber);margin-top:0"><span class="text-muted">⚠️ پنل پیامک هنوز در «تنظیمات» فعال نشده است. پیام‌ها در صندوق خروج صف می‌شوند و پس از فعال‌سازی پنل و اتصال اینترنت ارسال می‌شوند.</span></div>' : ''}
      <div class="grid2" style="margin-top:0">
        <div class="panel" style="margin-top:0">
          <h3>📤 ارسال تکی</h3>
          <div class="field"><label>قالب آماده</label><select id="tpl-sel"><option value="">— بدون قالب —</option>
            ${templates.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div>
          <div class="field"><label>عضو گیرنده</label>
            <button class="btn" id="pick-member" style="justify-content:flex-start">🔎 انتخاب عضو...</button></div>
          <div class="field"><label>متن پیام</label><textarea id="sms-body" rows="4"></textarea>
            <div class="hint">متغیرها: {نام} {باشگاه} {کد} {انقضا}</div></div>
          <button class="btn primary" id="send-one">📤 افزودن به صف ارسال</button>
        </div>
        <div class="panel" style="margin-top:0">
          <h3>📣 ارسال گروهی</h3>
          <div class="field"><label>گروه گیرندگان</label><select id="group-sel">
            <option value="active">اعضای فعال</option>
            <option value="expiring">اشتراک‌های رو به انقضا (۷ روز)</option>
            <option value="all">همه اعضا</option></select></div>
          <div class="field"><label>قالب</label><select id="group-tpl"><option value="">— بدون قالب —</option>
            ${templates.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div>
          <div class="field"><label>متن پیام</label><textarea id="group-body" rows="4"></textarea></div>
          <button class="btn primary" id="send-group">📣 ارسال گروهی به صف</button>
        </div>
      </div>`;

    let selectedMember = null;
    const tplSel = $('#tpl-sel', root), bodyTa = $('#sms-body', root);
    tplSel.onchange = () => { const t = templates.find((x) => x.id === +tplSel.value); if (t) bodyTa.value = t.body; };
    $('#pick-member', root).onclick = () => memberPicker((m) => { selectedMember = m; $('#pick-member', root).textContent = `${m.first_name} ${m.last_name} (${m.code})`; });
    $('#send-one', root).onclick = async () => {
      if (!selectedMember) { toast('عضو گیرنده را انتخاب کنید', 'error'); return; }
      if (!selectedMember.phone) { toast('این عضو شماره تلفن ندارد', 'error'); return; }
      if (!bodyTa.value.trim()) { toast('متن پیام خالی است', 'error'); return; }
      try {
        const body = await callApi('sms:render', bodyTa.value, { 'نام': selectedMember.first_name, 'باشگاه': settings.club_name || 'باشگاه', 'کد': selectedMember.code });
        await callApi('sms:queue', { member_id: selectedMember.id, phone: selectedMember.phone, body, type: 'manual' });
        toast('پیام به صف ارسال اضافه شد');
      } catch (e) { showError(e); }
    };

    const groupTpl = $('#group-tpl', root), groupBody = $('#group-body', root);
    groupTpl.onchange = () => { const t = templates.find((x) => x.id === +groupTpl.value); if (t) groupBody.value = t.body; };
    $('#send-group', root).onclick = async () => {
      if (!groupBody.value.trim()) { toast('متن پیام خالی است', 'error'); return; }
      const group = $('#group-sel', root).value;
      try {
        let recipients = [];
        if (group === 'expiring') {
          const subs = await callApi('subs:expiring', 7);
          recipients = subs.map((s) => ({ id: s.member_id, first_name: s.first_name, code: s.code, phone: s.phone, end_date: s.end_date }));
        } else {
          const members = await callApi('members:list', { status: group === 'active' ? 'active' : '', limit: 5000 });
          recipients = members;
        }
        recipients = recipients.filter((r) => r.phone);
        if (!recipients.length) { toast('گیرنده‌ای با شماره تلفن یافت نشد', 'error'); return; }
        if (!await confirmDialog(`ارسال پیام به ${fa(recipients.length)} نفر در صف قرار گیرد؟`)) return;
        for (const r of recipients) {
          const body = await callApi('sms:render', groupBody.value, { 'نام': r.first_name, 'باشگاه': settings.club_name || 'باشگاه', 'کد': r.code || '', 'انقضا': r.end_date ? jDate(r.end_date) : '' });
          await callApi('sms:queue', { member_id: r.id, phone: r.phone, body, type: 'group' });
        }
        toast(`${fa(recipients.length)} پیام به صف اضافه شد`);
      } catch (e) { showError(e); }
    };
  },

  async outbox(root) {
    root.innerHTML = `
      <div class="toolbar">
        <button class="btn green" id="mark-all">✅ علامت‌گذاری همه به‌عنوان ارسال‌شده</button>
        <select id="sms-filter" style="padding:9px 12px;border-radius:9px;background:var(--bg);border:1px solid var(--border);color:var(--text)">
          <option value="">همه</option><option value="queued">در صف</option><option value="sent">ارسال‌شده</option></select>
        <div class="spacer"></div></div>
      <div class="panel" style="margin-top:0"><div id="msg-list"></div></div>`;
    const load = async () => {
      const listEl = $('#msg-list', root);
      listEl.innerHTML = '<div class="spinner"></div>';
      try {
        const rows = await callApi('sms:messages', { status: $('#sms-filter', root).value });
        if (!rows.length) { listEl.innerHTML = '<div class="empty"><span class="ic">📭</span>پیامی نیست</div>'; return; }
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>تاریخ</th><th>گیرنده</th><th>تلفن</th><th>متن</th><th>وضعیت</th><th></th></tr></thead>
          <tbody>${rows.map((s) => `<tr><td class="fa-num">${jDateTime(s.created_at)}</td>
            <td>${s.first_name ? esc(s.first_name) + ' ' + esc(s.last_name) : '-'}</td>
            <td class="fa-num">${fa(s.phone)}</td>
            <td style="white-space:normal;max-width:320px">${esc(s.body)}</td>
            <td>${statusBadge(s.status)}</td>
            <td class="actions">${s.status === 'queued' ? `<button class="btn sm" data-sent="${s.id}">✅</button>` : ''}
              <button class="btn sm icon red" data-del="${s.id}">🗑️</button></td></tr>`).join('')}
          </tbody></table></div>`;
        $$('[data-sent]', listEl).forEach((b) => b.onclick = async () => { await callApi('sms:markSent', +b.dataset.sent); load(); });
        $$('[data-del]', listEl).forEach((b) => b.onclick = async () => { await callApi('sms:removeMessage', +b.dataset.del); load(); });
      } catch (e) { showError(e); }
    };
    $('#sms-filter', root).onchange = load;
    $('#mark-all', root).onclick = async () => { const n = await callApi('sms:markAllSent'); toast(`${fa(n)} پیام علامت‌گذاری شد`); load(); };
    await load();
  },

  async templates(root) {
    root.innerHTML = `
      <div class="toolbar"><button class="btn primary" id="new-tpl">➕ قالب جدید</button><div class="spacer"></div></div>
      <div class="panel" style="margin-top:0"><div id="tpl-list"></div></div>`;
    const load = async () => {
      const listEl = $('#tpl-list', root);
      try {
        const rows = await callApi('sms:templates');
        if (!rows.length) { listEl.innerHTML = '<div class="empty">قالبی نیست</div>'; return; }
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>نام</th><th>متن</th><th>عملیات</th></tr></thead>
          <tbody>${rows.map((t) => `<tr><td><b>${esc(t.name)}</b></td>
            <td style="white-space:normal">${esc(t.body)}</td>
            <td class="actions"><button class="btn sm icon" data-edit="${t.id}">✏️</button>
            <button class="btn sm icon red" data-del="${t.id}">🗑️</button></td></tr>`).join('')}
          </tbody></table></div>`;
        $$('[data-edit]', listEl).forEach((b) => b.onclick = () => this.openTplForm(rows.find((x) => x.id === +b.dataset.edit), load));
        $$('[data-del]', listEl).forEach((b) => b.onclick = async () => { if (await confirmDialog('حذف این قالب؟', { danger: true, okText: 'حذف' })) { await callApi('sms:removeTemplate', +b.dataset.del); load(); } });
      } catch (e) { showError(e); }
    };
    $('#new-tpl', root).onclick = () => this.openTplForm(null, load);
    await load();
  },

  openTplForm(tpl, reload) {
    const fields = [
      { name: 'name', label: 'نام قالب', required: true, full: true },
      { name: 'body', label: 'متن پیام', type: 'textarea', full: true, hint: 'متغیرها: {نام} {باشگاه} {کد} {انقضا}' }
    ];
    const form = buildForm(fields, tpl || {});
    const foot = el('<div></div>');
    const save = el('<button class="btn primary">💾 ذخیره</button>');
    const cancel = el('<button class="btn ghost">انصراف</button>');
    foot.append(save, cancel);
    const modal = openModal({ title: tpl ? 'ویرایش قالب' : 'قالب جدید', body: form, footer: foot });
    cancel.onclick = modal.close;
    save.onclick = async () => {
      const v = formValues(form);
      if (!v.name.trim() || !v.body.trim()) { toast('نام و متن الزامی است', 'error'); return; }
      try { if (tpl) await callApi('sms:updateTemplate', tpl.id, v); else await callApi('sms:createTemplate', v); toast('ذخیره شد'); modal.close(); reload(); }
      catch (e) { showError(e); }
    };
  }
};
