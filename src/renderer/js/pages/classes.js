'use strict';
window.Pages = window.Pages || {};

Pages.classes = {
  title: 'کلاس‌ها و مربیان',
  tab: 'classes',

  async render(root) {
    root.innerHTML = `
      <div class="tabs">
        <button data-tab="classes">🏃 کلاس‌ها</button>
        <button data-tab="coaches">👨‍🏫 مربیان</button>
      </div>
      <div id="ctab-body"></div>`;
    const bodyEl = $('#ctab-body', root);
    const tabs = $$('[data-tab]', root);
    const activate = (name) => { this.tab = name; tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === name)); this[name](bodyEl); };
    tabs.forEach((t) => t.onclick = () => activate(t.dataset.tab));
    activate(this.tab);
  },

  async classes(root) {
    root.innerHTML = `
      <div class="toolbar"><button class="btn primary" id="new-class">➕ کلاس جدید</button><div class="spacer"></div></div>
      <div class="panel" style="margin-top:0"><div id="class-list"></div></div>`;
    const load = async () => {
      const listEl = $('#class-list', root);
      listEl.innerHTML = '<div class="spinner"></div>';
      try {
        const rows = await callApi('classes:list', false);
        if (!rows.length) { listEl.innerHTML = '<div class="empty"><span class="ic">🏃</span>کلاسی تعریف نشده</div>'; return; }
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>نام کلاس</th><th>مربی</th><th>روزها</th><th>ساعت</th><th>ظرفیت</th><th>ثبت‌نام</th><th>شهریه</th><th>عملیات</th></tr></thead>
          <tbody>${rows.map((c) => `<tr><td><b>${esc(c.name)}</b></td>
            <td>${esc(c.coach_name || '-')}</td><td>${esc(c.schedule_days || '-')}</td>
            <td class="fa-num">${c.start_time ? fa(c.start_time) + (c.end_time ? '-' + fa(c.end_time) : '') : '-'}</td>
            <td class="fa-num">${fa(c.capacity || '∞')}</td>
            <td class="fa-num">${fa(c.enrolled)}${c.capacity ? '/' + fa(c.capacity) : ''}</td>
            <td class="fa-num">${money(c.price)}</td>
            <td class="actions"><button class="btn sm" data-enroll="${c.id}">👥 ثبت‌نام‌ها</button>
              <button class="btn sm icon" data-edit="${c.id}">✏️</button>
              <button class="btn sm icon red" data-del="${c.id}">🗑️</button></td></tr>`).join('')}
          </tbody></table></div>`;
        $$('[data-edit]', listEl).forEach((b) => b.onclick = () => this.openClassForm(rows.find((x) => x.id === +b.dataset.edit), load));
        $$('[data-del]', listEl).forEach((b) => b.onclick = async () => { if (await confirmDialog('حذف این کلاس؟', { danger: true, okText: 'حذف' })) { await callApi('classes:remove', +b.dataset.del); toast('حذف شد'); load(); } });
        $$('[data-enroll]', listEl).forEach((b) => b.onclick = () => this.openEnrollments(+b.dataset.enroll, rows.find((x) => x.id === +b.dataset.enroll)));
      } catch (e) { showError(e); }
    };
    $('#new-class', root).onclick = () => this.openClassForm(null, load);
    await load();
  },

  async openClassForm(cls, reload) {
    const coaches = await callApi('coaches:list', true);
    const fields = [
      { name: 'name', label: 'نام کلاس', required: true, full: true },
      { name: 'coach_id', label: 'مربی', type: 'select', options: [{ value: '', label: '—' }, ...coaches.map((c) => ({ value: c.id, label: `${c.first_name} ${c.last_name}` }))] },
      { name: 'capacity', label: 'ظرفیت', type: 'number', default: 20 },
      { name: 'schedule_days', label: 'روزهای برگزاری', placeholder: 'شنبه، دوشنبه، چهارشنبه' },
      { name: 'start_time', label: 'ساعت شروع', placeholder: '18:00' },
      { name: 'end_time', label: 'ساعت پایان', placeholder: '19:30' },
      { name: 'price', label: 'شهریه', type: 'number', default: 0 },
      { name: 'is_active', label: 'وضعیت', type: 'select', options: [{ value: 1, label: 'فعال' }, { value: 0, label: 'غیرفعال' }] },
      { name: 'description', label: 'توضیح', type: 'textarea', full: true }
    ];
    const form = buildForm(fields, cls || {});
    const foot = el('<div></div>');
    const save = el('<button class="btn primary">💾 ذخیره</button>');
    const cancel = el('<button class="btn ghost">انصراف</button>');
    foot.append(save, cancel);
    const modal = openModal({ title: cls ? 'ویرایش کلاس' : 'کلاس جدید', body: form, footer: foot });
    cancel.onclick = modal.close;
    save.onclick = async () => {
      const v = formValues(form);
      if (!v.name.trim()) { toast('نام کلاس الزامی است', 'error'); return; }
      v.is_active = +v.is_active; v.coach_id = v.coach_id ? +v.coach_id : null;
      try { if (cls) await callApi('classes:update', cls.id, v); else await callApi('classes:create', v); toast('ذخیره شد'); modal.close(); reload(); }
      catch (e) { showError(e); }
    };
  },

  async openEnrollments(classId, cls) {
    const body = el('<div></div>');
    const modal = openModal({ title: `ثبت‌نام‌های کلاس: ${cls ? cls.name : ''}`, body, size: 'lg' });
    const load = async () => {
      const rows = await callApi('classes:enrollments', classId);
      body.innerHTML = `
        <div class="toolbar"><button class="btn primary" id="add-enroll">➕ افزودن عضو</button><div class="spacer"></div>
        <span class="text-muted">${fa(rows.length)} نفر</span></div>
        ${rows.length ? `<div class="table-wrap"><table>
          <thead><tr><th>عضو</th><th>کد</th><th>تلفن</th><th>تاریخ ثبت‌نام</th><th></th></tr></thead>
          <tbody>${rows.map((e2) => `<tr><td>${esc(e2.first_name)} ${esc(e2.last_name)}</td>
            <td class="fa-num">${fa(e2.code)}</td><td class="fa-num">${fa(e2.phone || '-')}</td>
            <td class="fa-num">${jDate(e2.enroll_date)}</td>
            <td><button class="btn sm icon red" data-un="${e2.id}">🗑️</button></td></tr>`).join('')}</tbody></table></div>`
          : '<div class="empty">عضوی ثبت‌نام نکرده</div>'}`;
      $('#add-enroll', body).onclick = () => memberPicker(async (m) => {
        const r = await callApi('classes:enroll', classId, m.id);
        if (r.ok === false) toast(r.message, 'error'); else { toast('ثبت‌نام شد'); load(); }
      });
      $$('[data-un]', body).forEach((b) => b.onclick = async () => { await callApi('classes:unenroll', +b.dataset.un); toast('حذف شد'); load(); });
    };
    await load();
  },

  async coaches(root) {
    root.innerHTML = `
      <div class="toolbar"><button class="btn primary" id="new-coach">➕ مربی جدید</button><div class="spacer"></div></div>
      <div class="panel" style="margin-top:0"><div id="coach-list"></div></div>`;
    const load = async () => {
      const listEl = $('#coach-list', root);
      listEl.innerHTML = '<div class="spinner"></div>';
      try {
        const rows = await callApi('coaches:list', false);
        if (!rows.length) { listEl.innerHTML = '<div class="empty"><span class="ic">👨‍🏫</span>مربی‌ای ثبت نشده</div>'; return; }
        listEl.innerHTML = `<div class="table-wrap"><table>
          <thead><tr><th>نام</th><th>تخصص</th><th>تلفن</th><th>حقوق</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>${rows.map((c) => `<tr><td><b>${esc(c.first_name)} ${esc(c.last_name)}</b></td>
            <td>${esc(c.specialty || '-')}</td><td class="fa-num">${fa(c.phone || '-')}</td>
            <td class="fa-num">${money(c.salary)}</td><td>${c.is_active ? statusBadge('active') : statusBadge('inactive')}</td>
            <td class="actions"><button class="btn sm icon" data-edit="${c.id}">✏️</button>
            <button class="btn sm icon red" data-del="${c.id}">🗑️</button></td></tr>`).join('')}
          </tbody></table></div>`;
        $$('[data-edit]', listEl).forEach((b) => b.onclick = () => this.openCoachForm(rows.find((x) => x.id === +b.dataset.edit), load));
        $$('[data-del]', listEl).forEach((b) => b.onclick = async () => { if (await confirmDialog('حذف این مربی؟', { danger: true, okText: 'حذف' })) { await callApi('coaches:remove', +b.dataset.del); toast('حذف شد'); load(); } });
      } catch (e) { showError(e); }
    };
    $('#new-coach', root).onclick = () => this.openCoachForm(null, load);
    await load();
  },

  openCoachForm(coach, reload) {
    const fields = [
      { name: 'first_name', label: 'نام', required: true },
      { name: 'last_name', label: 'نام خانوادگی', required: true },
      { name: 'specialty', label: 'تخصص', placeholder: 'بدنسازی، یوگا، ...' },
      { name: 'phone', label: 'تلفن' },
      { name: 'national_id', label: 'کد ملی' },
      { name: 'salary', label: 'حقوق', type: 'number', default: 0 },
      { name: 'hire_date_j', label: 'تاریخ استخدام (شمسی)', default: coach && coach.hire_date ? Jalali.formatDate(coach.hire_date) : Jalali.todayJalali() },
      { name: 'is_active', label: 'وضعیت', type: 'select', options: [{ value: 1, label: 'فعال' }, { value: 0, label: 'غیرفعال' }] }
    ];
    const form = buildForm(fields, coach || {});
    const foot = el('<div></div>');
    const save = el('<button class="btn primary">💾 ذخیره</button>');
    const cancel = el('<button class="btn ghost">انصراف</button>');
    foot.append(save, cancel);
    const modal = openModal({ title: coach ? 'ویرایش مربی' : 'مربی جدید', body: form, footer: foot });
    cancel.onclick = modal.close;
    save.onclick = async () => {
      const v = formValues(form);
      if (!v.first_name.trim() || !v.last_name.trim()) { toast('نام و نام خانوادگی الزامی است', 'error'); return; }
      v.is_active = +v.is_active; v.hire_date = parseJalaliInput(v.hire_date_j); delete v.hire_date_j;
      try { if (coach) await callApi('coaches:update', coach.id, v); else await callApi('coaches:create', v); toast('ذخیره شد'); modal.close(); reload(); }
      catch (e) { showError(e); }
    };
  }
};
