'use strict';
window.Pages = window.Pages || {};

Pages.attendance = {
  title: 'حضور و غیاب',

  async render(root) {
    root.innerHTML = `
      <div class="grid2" style="margin-top:0">
        <div class="scan-hero">
          <div style="font-size:40px">📷</div>
          <h3 style="justify-content:center;margin-top:8px">اسکن بارکد عضو</h3>
          <p class="text-muted" style="font-size:13px">بارکد کارت عضویت را اسکن کنید یا کد را وارد و Enter بزنید</p>
          <input id="scan-input" class="scan-input" placeholder="منتظر اسکن..." autocomplete="off" />
          <div id="scan-result" class="scan-result"></div>
          <div class="row-flex" style="justify-content:center;margin-top:10px">
            <button class="btn" id="manual-btn">🔎 ثبت دستی با جستجو</button>
          </div>
        </div>
        <div class="panel" style="margin-top:0">
          <h3>📋 حضور امروز <span class="text-muted" id="today-stat" style="font-size:13px;font-weight:400"></span></h3>
          <div id="today-list"></div>
        </div>
      </div>

      <div class="panel">
        <h3>🗓️ گزارش حضور بازه‌ای</h3>
        <div class="toolbar">
          <div class="row-flex"><label class="text-muted">از:</label>
            <input id="from-date" class="field" style="padding:8px;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:var(--text)" placeholder="۱۴۰۳/۰۱/۰۱" /></div>
          <div class="row-flex"><label class="text-muted">تا:</label>
            <input id="to-date" class="field" style="padding:8px;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:var(--text)" placeholder="۱۴۰۳/۰۱/۳۱" /></div>
          <button class="btn primary" id="range-btn">نمایش</button>
          <button class="btn" id="export-att">📥 خروجی CSV</button>
        </div>
        <div id="range-list"></div>
      </div>`;

    const input = $('#scan-input', root);
    const resultBox = $('#scan-result', root);
    input.focus();
    // نگه داشتن فوکوس روی فیلد اسکن
    const refocus = () => { if (document.activeElement !== input && !$('.modal-overlay')) input.focus(); };
    const focusTimer = setInterval(refocus, 800);
    root._cleanup = () => clearInterval(focusTimer);

    const loadToday = async () => {
      const [list, stats] = await Promise.all([callApi('attendance:today'), callApi('attendance:stats')]);
      $('#today-stat', root).textContent = `(${fa(stats.total)} ورود — ${fa(stats.inside)} داخل باشگاه)`;
      const listEl = $('#today-list', root);
      if (!list.length) { listEl.innerHTML = '<div class="empty"><span class="ic">📭</span>هنوز حضوری ثبت نشده</div>'; return; }
      listEl.innerHTML = `<div class="table-wrap" style="max-height:420px"><table>
        <thead><tr><th>عضو</th><th>کد</th><th>ورود</th><th>خروج</th><th></th></tr></thead>
        <tbody>${list.map((a) => `<tr>
          <td>${esc(a.first_name)} ${esc(a.last_name)}</td>
          <td class="fa-num">${fa(a.code)}</td>
          <td class="fa-num">${jTime(a.check_in)}</td>
          <td class="fa-num">${a.check_out ? jTime(a.check_out) : '<span class="badge active">داخل</span>'}</td>
          <td><button class="btn sm icon red" data-del="${a.id}">🗑️</button></td></tr>`).join('')}
        </tbody></table></div>`;
      $$('[data-del]', listEl).forEach((b) => b.onclick = async () => {
        try { await callApi('attendance:remove', +b.dataset.del); loadToday(); } catch (e) { showError(e); }
      });
    };

    const showResult = (r) => {
      resultBox.className = 'scan-result show ' + (!r.ok ? 'fail' : (r.action === 'checkout' ? 'checkout' : 'checkin'));
      if (!r.ok) {
        resultBox.innerHTML = `<div style="font-size:16px">❌ ${esc(r.message || 'خطا')}</div>`;
      } else {
        const m = r.member;
        const actionTxt = r.action === 'checkout' ? '🚪 خروج ثبت شد' : '✅ ورود ثبت شد';
        const warns = (r.warnings || []).length ? `<div class="scan-warn">⚠️ ${r.warnings.map(esc).join(' • ')}</div>` : '';
        let subInfo = '';
        if (r.subscription) {
          const s = r.subscription;
          subInfo = `<div class="text-muted" style="font-size:12px;margin-top:4px">اعتبار تا ${jDate(s.end_date)}${s.sessions_total != null ? ` — جلسات: ${fa(s.sessions_used)}/${fa(s.sessions_total)}` : ''}</div>`;
        }
        resultBox.innerHTML = `
          <div class="scan-member">
            <div class="scan-photo">${m.photo ? '' : '👤'}</div>
            <div style="text-align:right">
              <div style="font-size:18px;font-weight:700">${esc(m.first_name)} ${esc(m.last_name)}</div>
              <div class="text-muted fa-num">کد: ${fa(m.code)}</div>
              <div style="font-size:15px;margin-top:4px">${actionTxt} — ${jTime(r.attendance.check_in)}</div>
              ${subInfo}
            </div>
          </div>${warns}`;
        if (m.photo) $('.scan-photo', resultBox).style.background = `center/cover url("file://${m.photo.replace(/\\/g, '/')}")`;
      }
      clearTimeout(showResult._t);
      showResult._t = setTimeout(() => resultBox.classList.remove('show'), 6000);
    };

    const doScan = async (code) => {
      if (!code || !code.trim()) return;
      try { const r = await callApi('attendance:scan', code.trim()); showResult(r); if (r.ok) loadToday(); }
      catch (e) { showResult({ ok: false, message: e.message }); }
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const v = input.value; input.value = ''; doScan(v); }
    });

    $('#manual-btn', root).onclick = () => memberPicker(async (m) => {
      try { const r = await callApi('attendance:manual', m.id); showResult(r); if (r.ok) loadToday(); } catch (e) { showError(e); }
    });

    // گزارش بازه‌ای
    $('#range-btn', root).onclick = async () => {
      const from = parseJalaliInput($('#from-date', root).value) || todayISO();
      const to = parseJalaliInput($('#to-date', root).value) || todayISO();
      const listEl = $('#range-list', root);
      listEl.innerHTML = '<div class="spinner"></div>';
      try {
        const rows = await callApi('attendance:range', from, to, null);
        if (!rows.length) { listEl.innerHTML = '<div class="empty">حضوری در این بازه نیست</div>'; return; }
        listEl.innerHTML = `<div class="table-wrap" style="max-height:360px"><table>
          <thead><tr><th>تاریخ</th><th>عضو</th><th>کد</th><th>ورود</th><th>خروج</th></tr></thead>
          <tbody>${rows.map((a) => `<tr><td class="fa-num">${jDate(a.date)}</td>
            <td>${esc(a.first_name)} ${esc(a.last_name)}</td><td class="fa-num">${fa(a.code)}</td>
            <td class="fa-num">${jTime(a.check_in)}</td><td class="fa-num">${a.check_out ? jTime(a.check_out) : '—'}</td></tr>`).join('')}
          </tbody></table></div><div class="hint" style="margin-top:8px">مجموع: ${fa(rows.length)} رکورد</div>`;
        listEl._rows = rows;
      } catch (e) { showError(e); }
    };
    $('#export-att', root).onclick = async () => {
      const rows = $('#range-list', root)._rows;
      if (!rows || !rows.length) { toast('ابتدا گزارش بازه‌ای را نمایش دهید', 'error'); return; }
      try {
        const data = rows.map((a) => ({
          تاریخ: jDate(a.date), نام: `${a.first_name} ${a.last_name}`, کد: a.code,
          ورود: jTime(a.check_in), خروج: a.check_out ? jTime(a.check_out) : ''
        }));
        const res = await callApi('export:csv', data, 'attendance.csv');
        if (res.ok) toast('خروجی ذخیره شد');
      } catch (e) { showError(e); }
    };

    await loadToday();
  }
};
