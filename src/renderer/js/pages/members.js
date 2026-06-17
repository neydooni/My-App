'use strict';
window.Pages = window.Pages || {};

Pages.members = {
  title: 'اعضا',
  state: { search: '', status: '' },

  async render(root) {
    root.innerHTML = `
      <div class="toolbar">
        <button class="btn primary" id="add-member">➕ عضو جدید</button>
        <input id="search" class="field" style="padding:9px 12px;border-radius:9px;background:var(--bg);border:1px solid var(--border);color:var(--text);min-width:280px" placeholder="🔍 جستجوی نام، کد عضویت، تلفن..." />
        <select id="status-filter" style="padding:9px 12px;border-radius:9px;background:var(--bg);border:1px solid var(--border);color:var(--text)">
          <option value="">همه وضعیت‌ها</option>
          <option value="active">فعال</option>
          <option value="inactive">غیرفعال</option>
        </select>
        <div class="spacer"></div>
        <button class="btn" id="export-members">📥 خروجی CSV</button>
        <span class="text-muted" id="count"></span>
      </div>
      <div class="panel" style="margin-top:0"><div id="list"></div></div>`;

    const search = $('#search', root);
    const statusFilter = $('#status-filter', root);
    search.value = this.state.search;
    statusFilter.value = this.state.status;

    const load = async () => {
      const listEl = $('#list', root);
      listEl.innerHTML = '<div class="spinner"></div>';
      try {
        const opts = { search: this.state.search, status: this.state.status, limit: 500 };
        const [rows, total] = await Promise.all([callApi('members:list', opts), callApi('members:count', opts)]);
        $('#count', root).textContent = `${fa(total)} عضو`;
        if (!rows.length) {
          listEl.innerHTML = '<div class="empty"><span class="ic">👤</span>عضوی یافت نشد. با دکمه «عضو جدید» شروع کنید.</div>';
          return;
        }
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>نام و نام خانوادگی</th><th>کد عضویت</th><th>تلفن</th><th>اشتراک</th><th>وضعیت</th><th>عضویت از</th><th>عملیات</th></tr></thead>
          <tbody>${rows.map((m) => this.row(m)).join('')}</tbody></table></div>`;
        this.bindRows(listEl, load);
      } catch (e) { showError(e); listEl.innerHTML = ''; }
    };

    let tmr;
    search.oninput = () => { clearTimeout(tmr); tmr = setTimeout(() => { this.state.search = search.value; load(); }, 250); };
    statusFilter.onchange = () => { this.state.status = statusFilter.value; load(); };
    $('#add-member', root).onclick = () => this.openForm(null, load);
    $('#export-members', root).onclick = async () => {
      try {
        const rows = await callApi('members:list', { search: this.state.search, status: this.state.status, limit: 5000 });
        const data = rows.map((m) => ({
          کد_عضویت: m.code, نام: m.first_name, نام_خانوادگی: m.last_name,
          کدملی: m.national_id || '', تلفن: m.phone || '', جنسیت: m.gender || '',
          وضعیت: STATUS_FA[m.status] || m.status, تاریخ_عضویت: jDate(m.join_date)
        }));
        const res = await callApi('export:csv', data, 'members.csv');
        if (res.ok) toast('خروجی ذخیره شد');
      } catch (e) { showError(e); }
    };

    await load();
  },

  row(m) {
    const subBadge = m.last_end_date
      ? `<span class="fa-num text-muted">${jDate(m.last_end_date)}</span>`
      : '<span class="text-muted">—</span>';
    return `<tr>
      <td><b>${esc(m.first_name)} ${esc(m.last_name)}</b></td>
      <td class="fa-num">${fa(m.code)}</td>
      <td class="fa-num">${fa(m.phone || '-')}</td>
      <td>${subBadge}</td>
      <td>${statusBadge(m.status)}</td>
      <td class="fa-num">${jDate(m.join_date)}</td>
      <td class="actions">
        <button class="btn sm" data-profile="${m.id}">👁️ پروفایل</button>
        <button class="btn sm" data-card="${m.id}">🪪 کارت</button>
        <button class="btn sm icon" data-edit="${m.id}" title="ویرایش">✏️</button>
        <button class="btn sm icon red" data-del="${m.id}" title="حذف">🗑️</button>
      </td></tr>`;
  },

  bindRows(root, reload) {
    $$('[data-profile]', root).forEach((b) => b.onclick = () => this.openProfile(+b.dataset.profile, reload));
    $$('[data-card]', root).forEach((b) => b.onclick = () => this.openCard(+b.dataset.card));
    $$('[data-edit]', root).forEach((b) => b.onclick = async () => {
      const m = await callApi('members:get', +b.dataset.edit);
      this.openForm(m, reload);
    });
    $$('[data-del]', root).forEach((b) => b.onclick = async () => {
      if (await confirmDialog('حذف این عضو همه اشتراک‌ها و حضورهای او را نیز حذف می‌کند. مطمئن هستید؟', { danger: true, okText: 'حذف' })) {
        try { await callApi('members:remove', +b.dataset.del); toast('عضو حذف شد'); reload(); } catch (e) { showError(e); }
      }
    });
  },

  async openForm(member, reload) {
    const isEdit = !!member;
    const fields = [
      { name: 'first_name', label: 'نام', required: true },
      { name: 'last_name', label: 'نام خانوادگی', required: true },
      { name: 'national_id', label: 'کد ملی' },
      { name: 'phone', label: 'تلفن همراه' },
      { name: 'gender', label: 'جنسیت', type: 'select', options: [
        { value: '', label: '—' }, { value: 'male', label: 'مرد' }, { value: 'female', label: 'زن' }] },
      { name: 'birth_date_j', label: 'تاریخ تولد (شمسی)', placeholder: '۱۳۷۵/۰۵/۱۲', hint: 'مثال: 1375/05/12' },
      { name: 'emergency_phone', label: 'تلفن اضطراری' },
      { name: 'status', label: 'وضعیت', type: 'select', options: [
        { value: 'active', label: 'فعال' }, { value: 'inactive', label: 'غیرفعال' }] },
      { name: 'address', label: 'آدرس', type: 'textarea', full: true },
      { name: 'notes', label: 'یادداشت', type: 'textarea', full: true }
    ];
    const values = member ? { ...member, birth_date_j: member.birth_date ? Jalali.formatDate(member.birth_date) : '' } : { status: 'active' };
    const form = buildForm(fields, values);

    // بخش بارکد و عکس
    const top = el(`<div class="full" style="display:flex;gap:18px;margin-bottom:16px;align-items:center"></div>`);
    const photoBox = el(`<div style="text-align:center">
      <div class="scan-photo" id="photo-prev" style="width:90px;height:90px;cursor:pointer">${member && member.photo ? '' : '📷'}</div>
      <input type="file" id="photo-input" accept="image/*" style="display:none" />
      <div class="hint" style="margin-top:6px">عکس عضو</div></div>`);
    let barcodeText = member ? member.code : '';
    if (!isEdit) { try { barcodeText = await callApi('members:nextBarcode'); } catch (e) {} }
    const barcodeBox = el(`<div style="flex:1">
      <div class="hint">کد عضویت (بارکد) — به‌صورت خودکار ساخته می‌شود</div>
      <div style="background:#fff;border-radius:10px;padding:8px;margin-top:6px;text-align:center"><svg id="form-barcode"></svg></div>
    </div>`);
    top.append(photoBox, barcodeBox);
    form.insertBefore(top, form.firstChild);

    let photoData = member ? member.photo : null;
    const prev = $('#photo-prev', photoBox);
    if (member && member.photo) prev.style.background = `center/cover url("file://${member.photo.replace(/\\/g, '/')}")`;
    prev.onclick = () => $('#photo-input', photoBox).click();
    $('#photo-input', photoBox).onchange = (e) => {
      const file = e.target.files[0]; if (!file) return;
      const r = new FileReader();
      r.onload = () => { photoData = r.result; prev.textContent = ''; prev.style.background = `center/cover url("${r.result}")`; };
      r.readAsDataURL(file);
    };

    const renderBarcode = (text) => {
      try { JsBarcode('#form-barcode', String(text), { format: 'CODE128', width: 2, height: 56, fontSize: 16, margin: 4 }); } catch (e) {}
    };
    setTimeout(() => renderBarcode(barcodeText), 30);

    const foot = el('<div></div>');
    const saveBtn = el(`<button class="btn primary">${isEdit ? '💾 ذخیره تغییرات' : '✅ ثبت عضو و ساخت بارکد'}</button>`);
    const cancelBtn = el('<button class="btn ghost">انصراف</button>');
    foot.append(saveBtn, cancelBtn);

    const modal = openModal({ title: isEdit ? 'ویرایش عضو' : 'ثبت عضو جدید', body: form, footer: foot, size: 'lg' });
    cancelBtn.onclick = modal.close;

    saveBtn.onclick = async () => {
      const v = formValues(form);
      if (!v.first_name.trim() || !v.last_name.trim()) { toast('نام و نام خانوادگی الزامی است', 'error'); return; }
      v.birth_date = parseJalaliInput(v.birth_date_j);
      delete v.birth_date_j;
      saveBtn.disabled = true;
      try {
        let saved;
        if (isEdit) {
          // عکس جدید را اگر data URL است ذخیره کن
          if (photoData && photoData.startsWith('data:')) photoData = await callApi('files:saveMemberPhoto', photoData, member.code);
          v.photo = photoData;
          saved = await callApi('members:update', member.id, v);
          toast('تغییرات ذخیره شد');
        } else {
          saved = await callApi('members:create', v);
          if (photoData && photoData.startsWith('data:')) {
            const p = await callApi('files:saveMemberPhoto', photoData, saved.code);
            await callApi('members:update', saved.id, { ...saved, photo: p });
          }
          toast(`عضو ثبت شد — کد عضویت: ${fa(saved.code)}`);
          modal.close();
          reload();
          // نمایش کارت عضویت برای چاپ
          this.openCard(saved.id);
          return;
        }
        modal.close();
        reload();
      } catch (e) { showError(e); saveBtn.disabled = false; }
    };
  },

  async openCard(id) {
    const m = await callApi('members:get', id);
    const card = el(`
      <div id="print-area">
        <div class="member-card">
          <div class="mc-head">
            <div>
              <div style="font-size:12px;opacity:.85">${esc(App.settings.club_name || 'باشگاه ورزشی')}</div>
              <div class="mc-name">${esc(m.first_name)} ${esc(m.last_name)}</div>
              <div style="font-size:12px;opacity:.85;margin-top:4px">کارت عضویت</div>
            </div>
            <div class="mc-photo">${m.photo ? '' : '👤'}</div>
          </div>
          <div class="mc-barcode"><svg id="card-barcode"></svg></div>
        </div>
      </div>`);
    if (m.photo) $('.mc-photo', card).style.background = `center/cover url("file://${m.photo.replace(/\\/g, '/')}")`;

    const foot = el('<div></div>');
    const printBtn = el('<button class="btn primary">🖨️ چاپ کارت</button>');
    const closeBtn = el('<button class="btn ghost">بستن</button>');
    foot.append(printBtn, closeBtn);
    const modal = openModal({ title: 'کارت عضویت', body: card, footer: foot });
    closeBtn.onclick = modal.close;
    printBtn.onclick = () => window.print();
    setTimeout(() => {
      try { JsBarcode('#card-barcode', String(m.code), { format: 'CODE128', width: 2.4, height: 60, fontSize: 18, margin: 6 }); } catch (e) {}
    }, 40);
  },

  async openProfile(id, reload) {
    const p = await callApi('members:profile', id);
    if (!p) return;
    const m = p.member;
    const body = el('<div></div>');
    body.innerHTML = `
      <div class="grid2" style="margin:0">
        <div>
          <div class="row-flex" style="gap:16px;margin-bottom:14px">
            <div class="scan-photo" style="width:80px;height:80px">${m.photo ? '' : '👤'}</div>
            <div>
              <div style="font-size:18px;font-weight:700">${esc(m.first_name)} ${esc(m.last_name)}</div>
              <div class="text-muted fa-num">کد: ${fa(m.code)}</div>
              <div style="margin-top:6px">${statusBadge(m.status)}</div>
            </div>
          </div>
          <table style="font-size:13px">
            <tr><td class="text-muted">تلفن</td><td class="fa-num">${fa(m.phone || '-')}</td></tr>
            <tr><td class="text-muted">کد ملی</td><td class="fa-num">${fa(m.national_id || '-')}</td></tr>
            <tr><td class="text-muted">تاریخ تولد</td><td class="fa-num">${m.birth_date ? jDate(m.birth_date) : '-'}</td></tr>
            <tr><td class="text-muted">عضویت از</td><td class="fa-num">${jDate(m.join_date)}</td></tr>
            <tr><td class="text-muted">مجموع پرداختی</td><td class="text-green fa-num">${money(p.totalPaid)}</td></tr>
          </table>
          <button class="btn primary" id="p-new-sub" style="margin-top:14px;width:100%">🎫 صدور اشتراک جدید</button>
        </div>
        <div>
          <h3 style="font-size:14px;margin-bottom:8px">🎫 اشتراک‌ها</h3>
          <div class="table-wrap" style="max-height:160px;margin-bottom:14px">
            <table><thead><tr><th>پلن</th><th>پایان</th><th>وضعیت</th></tr></thead>
            <tbody>${p.subscriptions.length ? p.subscriptions.map((s) => `<tr>
              <td>${esc(s.plan_name || 'سفارشی')}</td><td class="fa-num">${jDate(s.end_date)}</td><td>${statusBadge(s.status)}</td></tr>`).join('')
              : '<tr><td colspan="3" class="text-muted">اشتراکی ثبت نشده</td></tr>'}</tbody></table>
          </div>
          <h3 style="font-size:14px;margin-bottom:8px">✅ حضورهای اخیر</h3>
          <div class="table-wrap" style="max-height:180px">
            <table><thead><tr><th>تاریخ</th><th>ورود</th><th>خروج</th></tr></thead>
            <tbody>${p.attendance.length ? p.attendance.slice(0, 15).map((a) => `<tr>
              <td class="fa-num">${jDate(a.date)}</td><td class="fa-num">${jTime(a.check_in)}</td>
              <td class="fa-num">${a.check_out ? jTime(a.check_out) : '—'}</td></tr>`).join('')
              : '<tr><td colspan="3" class="text-muted">حضوری ثبت نشده</td></tr>'}</tbody></table>
          </div>
        </div>
      </div>`;
    if (m.photo) $('.scan-photo', body).style.background = `center/cover url("file://${m.photo.replace(/\\/g, '/')}")`;
    const modal = openModal({ title: 'پروفایل عضو', body, size: 'lg' });
    $('#p-new-sub', body).onclick = () => { modal.close(); Pages.finance.openSubForm(m, reload); };
  }
};
