'use strict';
window.Pages = window.Pages || {};

Pages.finance = {
  title: 'مالی و اشتراک',
  tab: 'subs',

  async render(root) {
    root.innerHTML = `
      <div class="tabs">
        <button data-tab="subs">🎫 اشتراک‌ها</button>
        <button data-tab="payments">💵 پرداخت‌ها</button>
        <button data-tab="expenses">📉 هزینه‌ها</button>
        <button data-tab="plans">📦 پلن‌ها</button>
        <button data-tab="report">📊 گزارش مالی</button>
      </div>
      <div id="tab-body"></div>`;
    const bodyEl = $('#tab-body', root);
    const tabs = $$('[data-tab]', root);
    const activate = (name) => {
      this.tab = name;
      tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
      this[name](bodyEl);
    };
    tabs.forEach((t) => t.onclick = () => activate(t.dataset.tab));
    activate(this.tab);
  },

  /* ---------- اشتراک‌ها ---------- */
  async subs(root) {
    root.innerHTML = `
      <div class="toolbar">
        <button class="btn primary" id="new-sub">➕ صدور اشتراک</button>
        <select id="sub-status" style="padding:9px 12px;border-radius:9px;background:var(--bg);border:1px solid var(--border);color:var(--text)">
          <option value="">همه</option><option value="active">فعال</option>
          <option value="expired">منقضی</option><option value="frozen">مسدود</option>
        </select>
        <div class="spacer"></div>
      </div>
      <div class="panel" style="margin-top:0"><div id="sub-list"></div></div>`;
    const load = async () => {
      const listEl = $('#sub-list', root);
      listEl.innerHTML = '<div class="spinner"></div>';
      try {
        const rows = await callApi('subs:list', { status: $('#sub-status', root).value });
        if (!rows.length) { listEl.innerHTML = '<div class="empty"><span class="ic">🎫</span>اشتراکی ثبت نشده</div>'; return; }
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>عضو</th><th>کد</th><th>پلن</th><th>شروع</th><th>پایان</th><th>جلسات</th><th>مبلغ</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>${rows.map((s) => `<tr>
            <td>${esc(s.first_name)} ${esc(s.last_name)}</td>
            <td class="fa-num">${fa(s.code)}</td>
            <td>${esc(s.plan_name || 'سفارشی')}</td>
            <td class="fa-num">${jDate(s.start_date)}</td>
            <td class="fa-num">${jDate(s.end_date)}</td>
            <td class="fa-num">${s.sessions_total != null ? fa(s.sessions_used) + '/' + fa(s.sessions_total) : '∞'}</td>
            <td class="fa-num">${money(s.final_price)}</td>
            <td>${statusBadge(s.status)}</td>
            <td class="actions">
              ${s.status === 'active' ? `<button class="btn sm" data-freeze="${s.id}">⏸️ مسدود</button>` : ''}
              ${s.status === 'frozen' ? `<button class="btn sm" data-activate="${s.id}">▶️ فعال</button>` : ''}
            </td></tr>`).join('')}
          </tbody></table></div>`;
        $$('[data-freeze]', listEl).forEach((b) => b.onclick = async () => { await callApi('subs:setStatus', +b.dataset.freeze, 'frozen'); toast('اشتراک مسدود شد'); load(); });
        $$('[data-activate]', listEl).forEach((b) => b.onclick = async () => { await callApi('subs:setStatus', +b.dataset.activate, 'active'); toast('اشتراک فعال شد'); load(); });
      } catch (e) { showError(e); }
    };
    $('#sub-status', root).onchange = load;
    $('#new-sub', root).onclick = () => memberPicker((m) => this.openSubForm(m, load));
    await load();
  },

  async openSubForm(member, reload) {
    const plans = await callApi('plans:list', true);
    const body = el('<div></div>');
    body.innerHTML = `
      <div class="row-flex" style="margin-bottom:14px;padding:10px;background:var(--bg);border-radius:10px">
        <div class="scan-photo" style="width:48px;height:48px;font-size:20px">👤</div>
        <div><b>${esc(member.first_name)} ${esc(member.last_name)}</b><div class="text-muted fa-num">کد: ${fa(member.code)}</div></div>
      </div>`;
    const fields = [
      { name: 'plan_id', label: 'پلن اشتراک', type: 'select', full: true,
        options: [{ value: '', label: 'سفارشی (دستی)' }, ...plans.map((p) => ({ value: p.id, label: `${p.name} — ${money(p.price)}` }))] },
      { name: 'start_date_j', label: 'تاریخ شروع (شمسی)', default: Jalali.todayJalali() },
      { name: 'duration_days', label: 'مدت (روز)', type: 'number', default: 30 },
      { name: 'sessions_total', label: 'تعداد جلسات (اختیاری)', type: 'number', placeholder: 'نامحدود' },
      { name: 'price', label: 'مبلغ کل', type: 'number', default: 0 },
      { name: 'discount', label: 'تخفیف', type: 'number', default: 0 },
      { name: 'payment_amount', label: 'مبلغ دریافتی', type: 'number', default: 0 },
      { name: 'payment_method', label: 'روش پرداخت', type: 'select', options: [
        { value: 'cash', label: 'نقدی' }, { value: 'card', label: 'کارت‌خوان' }, { value: 'online', label: 'آنلاین' }] }
    ];
    const form = buildForm(fields, {});
    body.appendChild(form);

    // وقتی پلن انتخاب شد، فیلدها را پر کن
    const planSel = form.elements['plan_id'];
    planSel.onchange = () => {
      const p = plans.find((x) => String(x.id) === planSel.value);
      if (p) {
        form.elements['duration_days'].value = p.duration_days;
        form.elements['sessions_total'].value = p.sessions_count || '';
        form.elements['price'].value = p.price;
        form.elements['payment_amount'].value = p.price;
      }
    };

    const foot = el('<div></div>');
    const save = el('<button class="btn primary">✅ صدور اشتراک</button>');
    const cancel = el('<button class="btn ghost">انصراف</button>');
    foot.append(save, cancel);
    const modal = openModal({ title: 'صدور اشتراک جدید', body, footer: foot });
    cancel.onclick = modal.close;
    save.onclick = async () => {
      const v = formValues(form);
      const payload = {
        member_id: member.id,
        plan_id: v.plan_id ? +v.plan_id : null,
        start_date: parseJalaliInput(v.start_date_j) || todayISO(),
        duration_days: +v.duration_days || 30,
        sessions_total: v.sessions_total ? +v.sessions_total : null,
        price: +v.price || 0,
        discount: +v.discount || 0,
        payment_amount: +v.payment_amount || 0,
        payment_method: v.payment_method
      };
      save.disabled = true;
      try { await callApi('subs:create', payload); toast('اشتراک صادر شد'); modal.close(); if (reload) reload(); }
      catch (e) { showError(e); save.disabled = false; }
    };
  },

  /* ---------- پرداخت‌ها ---------- */
  async payments(root) {
    root.innerHTML = `
      <div class="toolbar">
        <button class="btn primary" id="new-pay">➕ ثبت پرداخت</button>
        <div class="spacer"></div>
        <button class="btn" id="export-pay">📥 خروجی CSV</button>
      </div>
      <div class="panel" style="margin-top:0"><div id="pay-list"></div></div>`;
    const load = async () => {
      const listEl = $('#pay-list', root);
      listEl.innerHTML = '<div class="spinner"></div>';
      try {
        const rows = await callApi('payments:list', {});
        if (!rows.length) { listEl.innerHTML = '<div class="empty"><span class="ic">💵</span>پرداختی ثبت نشده</div>'; return; }
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>تاریخ</th><th>عضو</th><th>مبلغ</th><th>روش</th><th>بابت</th><th>توضیح</th><th></th></tr></thead>
          <tbody>${rows.map((p) => `<tr>
            <td class="fa-num">${jDate(p.date)}</td>
            <td>${p.first_name ? esc(p.first_name) + ' ' + esc(p.last_name) : '<span class="text-muted">—</span>'}</td>
            <td class="text-green fa-num">${money(p.amount)}</td>
            <td>${({ cash: 'نقدی', card: 'کارت‌خوان', online: 'آنلاین' }[p.method] || p.method)}</td>
            <td>${({ subscription: 'اشتراک', product: 'فروشگاه', other: 'سایر' }[p.type] || p.type)}</td>
            <td class="text-muted">${esc(p.description || '')}</td>
            <td><button class="btn sm icon red" data-del="${p.id}">🗑️</button></td></tr>`).join('')}
          </tbody></table></div>`;
        $$('[data-del]', listEl).forEach((b) => b.onclick = async () => {
          if (await confirmDialog('حذف این پرداخت؟', { danger: true, okText: 'حذف' })) { await callApi('payments:remove', +b.dataset.del); toast('حذف شد'); load(); }
        });
        listEl._rows = rows;
      } catch (e) { showError(e); }
    };
    $('#new-pay', root).onclick = () => this.openPaymentForm(load);
    $('#export-pay', root).onclick = async () => {
      const rows = $('#pay-list', root)._rows || [];
      const data = rows.map((p) => ({ تاریخ: jDate(p.date), عضو: p.first_name ? `${p.first_name} ${p.last_name}` : '', مبلغ: p.amount, روش: p.method, بابت: p.type, توضیح: p.description || '' }));
      const res = await callApi('export:csv', data, 'payments.csv'); if (res.ok) toast('خروجی ذخیره شد');
    };
    await load();
  },

  openPaymentForm(reload) {
    let selectedMember = null;
    const fields = [
      { name: 'amount', label: 'مبلغ', type: 'number', required: true },
      { name: 'method', label: 'روش پرداخت', type: 'select', options: [
        { value: 'cash', label: 'نقدی' }, { value: 'card', label: 'کارت‌خوان' }, { value: 'online', label: 'آنلاین' }] },
      { name: 'type', label: 'بابت', type: 'select', options: [
        { value: 'subscription', label: 'اشتراک' }, { value: 'product', label: 'فروشگاه' }, { value: 'other', label: 'سایر' }] },
      { name: 'date_j', label: 'تاریخ (شمسی)', default: Jalali.todayJalali() },
      { name: 'description', label: 'توضیح', full: true }
    ];
    const form = buildForm(fields, {});
    const memberRow = el(`<div class="field full"><label>عضو (اختیاری)</label>
      <button type="button" class="btn" id="pick-m" style="justify-content:flex-start">🔎 انتخاب عضو...</button></div>`);
    form.insertBefore(memberRow, form.firstChild);
    $('#pick-m', form).onclick = () => memberPicker((m) => { selectedMember = m; $('#pick-m', form).textContent = `${m.first_name} ${m.last_name} (${m.code})`; });

    const foot = el('<div></div>');
    const save = el('<button class="btn primary">💾 ثبت</button>');
    const cancel = el('<button class="btn ghost">انصراف</button>');
    foot.append(save, cancel);
    const modal = openModal({ title: 'ثبت پرداخت', body: form, footer: foot });
    cancel.onclick = modal.close;
    save.onclick = async () => {
      const v = formValues(form);
      if (!(+v.amount > 0)) { toast('مبلغ معتبر وارد کنید', 'error'); return; }
      try {
        await callApi('payments:create', { member_id: selectedMember ? selectedMember.id : null, amount: +v.amount, method: v.method, type: v.type, date: parseJalaliInput(v.date_j) || todayISO(), description: v.description });
        toast('پرداخت ثبت شد'); modal.close(); reload();
      } catch (e) { showError(e); }
    };
  },

  /* ---------- هزینه‌ها ---------- */
  async expenses(root) {
    root.innerHTML = `
      <div class="toolbar"><button class="btn primary" id="new-exp">➕ ثبت هزینه</button><div class="spacer"></div></div>
      <div class="panel" style="margin-top:0"><div id="exp-list"></div></div>`;
    const load = async () => {
      const listEl = $('#exp-list', root);
      listEl.innerHTML = '<div class="spinner"></div>';
      try {
        const rows = await callApi('expenses:list', {});
        if (!rows.length) { listEl.innerHTML = '<div class="empty"><span class="ic">📉</span>هزینه‌ای ثبت نشده</div>'; return; }
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>تاریخ</th><th>عنوان</th><th>دسته</th><th>مبلغ</th><th>توضیح</th><th></th></tr></thead>
          <tbody>${rows.map((p) => `<tr><td class="fa-num">${jDate(p.date)}</td><td>${esc(p.title)}</td>
            <td>${esc(p.category || '-')}</td><td class="text-red fa-num">${money(p.amount)}</td>
            <td class="text-muted">${esc(p.description || '')}</td>
            <td><button class="btn sm icon red" data-del="${p.id}">🗑️</button></td></tr>`).join('')}
          </tbody></table></div>`;
        $$('[data-del]', listEl).forEach((b) => b.onclick = async () => { await callApi('expenses:remove', +b.dataset.del); toast('حذف شد'); load(); });
      } catch (e) { showError(e); }
    };
    $('#new-exp', root).onclick = () => {
      const fields = [
        { name: 'title', label: 'عنوان', required: true, full: true },
        { name: 'amount', label: 'مبلغ', type: 'number', required: true },
        { name: 'category', label: 'دسته', type: 'select', options: [
          { value: 'حقوق', label: 'حقوق پرسنل' }, { value: 'اجاره', label: 'اجاره' }, { value: 'تجهیزات', label: 'تجهیزات' },
          { value: 'قبوض', label: 'قبوض' }, { value: 'تعمیرات', label: 'تعمیرات' }, { value: 'سایر', label: 'سایر' }] },
        { name: 'date_j', label: 'تاریخ (شمسی)', default: Jalali.todayJalali() },
        { name: 'description', label: 'توضیح', type: 'textarea', full: true }
      ];
      const form = buildForm(fields, {});
      const foot = el('<div></div>');
      const save = el('<button class="btn primary">💾 ثبت</button>');
      const cancel = el('<button class="btn ghost">انصراف</button>');
      foot.append(save, cancel);
      const modal = openModal({ title: 'ثبت هزینه', body: form, footer: foot });
      cancel.onclick = modal.close;
      save.onclick = async () => {
        const v = formValues(form);
        if (!v.title.trim() || !(+v.amount > 0)) { toast('عنوان و مبلغ الزامی است', 'error'); return; }
        try { await callApi('expenses:create', { ...v, amount: +v.amount, date: parseJalaliInput(v.date_j) || todayISO() }); toast('هزینه ثبت شد'); modal.close(); load(); }
        catch (e) { showError(e); }
      };
    };
    await load();
  },

  /* ---------- پلن‌ها ---------- */
  async plans(root) {
    root.innerHTML = `
      <div class="toolbar"><button class="btn primary" id="new-plan">➕ پلن جدید</button><div class="spacer"></div></div>
      <div class="panel" style="margin-top:0"><div id="plan-list"></div></div>`;
    const load = async () => {
      const listEl = $('#plan-list', root);
      listEl.innerHTML = '<div class="spinner"></div>';
      try {
        const rows = await callApi('plans:list', false);
        if (!rows.length) { listEl.innerHTML = '<div class="empty"><span class="ic">📦</span>پلنی تعریف نشده</div>'; return; }
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>نام پلن</th><th>مدت (روز)</th><th>جلسات</th><th>قیمت</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>${rows.map((p) => `<tr><td><b>${esc(p.name)}</b></td>
            <td class="fa-num">${fa(p.duration_days)}</td><td class="fa-num">${p.sessions_count != null ? fa(p.sessions_count) : '∞'}</td>
            <td class="fa-num">${money(p.price)}</td><td>${p.is_active ? statusBadge('active') : statusBadge('inactive')}</td>
            <td class="actions"><button class="btn sm icon" data-edit="${p.id}">✏️</button>
            <button class="btn sm icon red" data-del="${p.id}">🗑️</button></td></tr>`).join('')}
          </tbody></table></div>`;
        $$('[data-edit]', listEl).forEach((b) => b.onclick = () => this.openPlanForm(rows.find((x) => x.id === +b.dataset.edit), load));
        $$('[data-del]', listEl).forEach((b) => b.onclick = async () => { if (await confirmDialog('حذف این پلن؟', { danger: true, okText: 'حذف' })) { await callApi('plans:remove', +b.dataset.del); toast('حذف شد'); load(); } });
      } catch (e) { showError(e); }
    };
    $('#new-plan', root).onclick = () => this.openPlanForm(null, load);
    await load();
  },

  openPlanForm(plan, reload) {
    const fields = [
      { name: 'name', label: 'نام پلن', required: true, full: true },
      { name: 'duration_days', label: 'مدت (روز)', type: 'number', default: 30 },
      { name: 'sessions_count', label: 'تعداد جلسات (خالی = نامحدود)', type: 'number' },
      { name: 'price', label: 'قیمت', type: 'number', default: 0 },
      { name: 'is_active', label: 'وضعیت', type: 'select', options: [{ value: 1, label: 'فعال' }, { value: 0, label: 'غیرفعال' }] },
      { name: 'description', label: 'توضیح', type: 'textarea', full: true }
    ];
    const form = buildForm(fields, plan || {});
    const foot = el('<div></div>');
    const save = el('<button class="btn primary">💾 ذخیره</button>');
    const cancel = el('<button class="btn ghost">انصراف</button>');
    foot.append(save, cancel);
    const modal = openModal({ title: plan ? 'ویرایش پلن' : 'پلن جدید', body: form, footer: foot });
    cancel.onclick = modal.close;
    save.onclick = async () => {
      const v = formValues(form);
      if (!v.name.trim()) { toast('نام پلن الزامی است', 'error'); return; }
      v.is_active = +v.is_active;
      try { if (plan) await callApi('plans:update', plan.id, v); else await callApi('plans:create', v); toast('ذخیره شد'); modal.close(); reload(); }
      catch (e) { showError(e); }
    };
  },

  /* ---------- گزارش مالی ---------- */
  async report(root) {
    root.innerHTML = `
      <div class="toolbar">
        <div class="row-flex"><label class="text-muted">از:</label>
          <input id="r-from" class="field" style="padding:8px;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:var(--text)" /></div>
        <div class="row-flex"><label class="text-muted">تا:</label>
          <input id="r-to" class="field" style="padding:8px;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:var(--text)" /></div>
        <button class="btn primary" id="r-go">📊 محاسبه</button>
        <span class="text-muted">پیش‌فرض: ماه جاری</span>
      </div>
      <div id="report-body"></div>`;
    const load = async (from, to) => {
      const bodyEl = $('#report-body', root);
      bodyEl.innerHTML = '<div class="spinner"></div>';
      try {
        const s = await callApi('finance:summary', from, to);
        const methodNames = { cash: 'نقدی', card: 'کارت‌خوان', online: 'آنلاین' };
        bodyEl.innerHTML = `
          <div class="cards">
            <div class="stat green"><span class="label">مجموع درآمد</span><span class="value fa-num">${money(s.income)}</span></div>
            <div class="stat red"><span class="label">مجموع هزینه</span><span class="value fa-num">${money(s.expense)}</span></div>
            <div class="stat ${s.profit >= 0 ? 'green' : 'red'}"><span class="label">سود خالص</span><span class="value fa-num">${money(s.profit)}</span></div>
          </div>
          <div class="panel"><h3>💳 درآمد به تفکیک روش پرداخت</h3>
          ${s.byMethod.length ? `<div class="table-wrap"><table>
            <thead><tr><th>روش</th><th>تعداد</th><th>مبلغ</th></tr></thead>
            <tbody>${s.byMethod.map((m) => `<tr><td>${methodNames[m.method] || m.method}</td>
              <td class="fa-num">${fa(m.cnt)}</td><td class="fa-num text-green">${money(m.total)}</td></tr>`).join('')}</tbody>
          </table></div>` : '<div class="text-muted">داده‌ای نیست</div>'}</div>`;
      } catch (e) { showError(e); }
    };
    const firstOfMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };
    $('#r-from', root).value = jDate(firstOfMonth());
    $('#r-to', root).value = Jalali.todayJalali();
    $('#r-go', root).onclick = () => load(parseJalaliInput($('#r-from', root).value) || firstOfMonth(), parseJalaliInput($('#r-to', root).value) || todayISO());
    await load(firstOfMonth(), todayISO());
  }
};
