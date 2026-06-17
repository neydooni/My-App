'use strict';

/* ============ ابزارهای پایه ============ */
const App = {
  user: null,
  currency: 'تومان',
  settings: {}
};

// فراخوانی امن IPC با مدیریت خطا
async function callApi(channel, ...args) {
  const res = await window.api.invoke(channel, ...args);
  if (!res || res.ok === false) {
    throw new Error((res && res.error) || 'خطا در ارتباط با سیستم');
  }
  return res.data;
}

/* انتخابگرها */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/* امن‌سازی متن برای جلوگیری از تزریق HTML */
function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

/* اعداد فارسی */
const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
function fa(n) {
  return String(n == null ? '' : n).replace(/\d/g, (d) => FA_DIGITS[+d]);
}

/* قالب‌بندی پول */
function money(n) {
  const v = Math.round(Number(n) || 0);
  return fa(v.toLocaleString('en-US')) + ' ' + App.currency;
}
function num(n) { return fa((Number(n) || 0).toLocaleString('en-US')); }

/* تاریخ شمسی (از vendor/jalali.js) */
const jDate = (v) => fa(Jalali.formatDate(v));
const jDateTime = (v) => fa(Jalali.formatDateTime(v));
const jTime = (v) => fa(Jalali.formatTime(v));
const jLong = (v) => fa(Jalali.longDate(v));
function todayISO() {
  const d = new Date();
  const p = (x) => (x < 10 ? '0' + x : '' + x);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// تبدیل ورودی شمسی کاربر (1403/01/05) به ISO؛ اگر خالی بود null
function parseJalaliInput(v) {
  if (!v || !v.trim()) return null;
  return Jalali.jalaliToISO(v.trim());
}

/* ============ توست ============ */
function toast(message, type = 'success', timeout = 3200) {
  let box = $('#toasts');
  if (!box) { box = el('<div id="toasts"></div>'); document.body.appendChild(box); }
  const t = el(`<div class="toast ${type}">${esc(message)}</div>`);
  box.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 250); }, timeout);
}

/* ============ مودال ============ */
function openModal({ title, body, footer, size = '', onClose }) {
  const overlay = el(`
    <div class="modal-overlay">
      <div class="modal ${size}">
        <div class="modal-head"><h3>${esc(title)}</h3><button class="x">×</button></div>
        <div class="modal-body"></div>
        ${footer ? '<div class="modal-foot"></div>' : ''}
      </div>
    </div>`);
  const bodyEl = $('.modal-body', overlay);
  if (typeof body === 'string') bodyEl.innerHTML = body; else bodyEl.appendChild(body);
  if (footer) {
    const footEl = $('.modal-foot', overlay);
    if (typeof footer === 'string') footEl.innerHTML = footer; else footEl.appendChild(footer);
  }
  function close() { overlay.remove(); if (onClose) onClose(); }
  $('.x', overlay).onclick = close;
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', function esckey(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esckey); }
  });
  document.body.appendChild(overlay);
  return { overlay, close, bodyEl };
}

function confirmDialog(message, { danger = false, okText = 'تأیید' } = {}) {
  return new Promise((resolve) => {
    const foot = el('<div></div>');
    const cancel = el('<button class="btn ghost">انصراف</button>');
    const ok = el(`<button class="btn ${danger ? 'red' : 'primary'}">${esc(okText)}</button>`);
    foot.append(ok, cancel);
    const m = openModal({ title: 'تأیید عملیات', body: `<p style="line-height:1.9">${esc(message)}</p>`, footer: foot, onClose: () => resolve(false) });
    cancel.onclick = () => { m.close(); resolve(false); };
    ok.onclick = () => { m.overlay.remove(); resolve(true); };
  });
}

/* ساخت فرم از روی توضیحات فیلدها */
function buildForm(fields, values = {}) {
  const form = el('<form class="form-grid"></form>');
  for (const f of fields) {
    const v = values[f.name] != null ? values[f.name] : (f.default != null ? f.default : '');
    const wrap = el(`<div class="field ${f.full ? 'full' : ''}"></div>`);
    wrap.appendChild(el(`<label>${esc(f.label)}${f.required ? ' *' : ''}</label>`));
    let input;
    if (f.type === 'select') {
      input = el(`<select name="${f.name}"></select>`);
      for (const opt of f.options) {
        const o = el(`<option value="${esc(opt.value)}">${esc(opt.label)}</option>`);
        if (String(opt.value) === String(v)) o.selected = true;
        input.appendChild(o);
      }
    } else if (f.type === 'textarea') {
      input = el(`<textarea name="${f.name}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`);
    } else {
      input = el(`<input name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''} />`);
    }
    wrap.appendChild(input);
    if (f.hint) wrap.appendChild(el(`<div class="hint">${esc(f.hint)}</div>`));
    form.appendChild(wrap);
  }
  return form;
}

function formValues(form) {
  const out = {};
  for (const elx of form.elements) {
    if (elx.name) out[elx.name] = elx.value;
  }
  return out;
}

/* وضعیت‌ها به فارسی */
const STATUS_FA = {
  active: 'فعال', expired: 'منقضی', inactive: 'غیرفعال', frozen: 'مسدود',
  cancelled: 'لغو شده', queued: 'در صف', sent: 'ارسال شده', failed: 'ناموفق'
};
function statusBadge(s) {
  const cls = ['active', 'expired', 'inactive', 'frozen', 'queued', 'sent'].includes(s) ? s : 'inactive';
  return `<span class="badge ${cls}">${esc(STATUS_FA[s] || s)}</span>`;
}

/* نمایش خطا */
function showError(e) {
  console.error(e);
  toast(e.message || 'خطایی رخ داد', 'error');
}

/* انتخابگر عضو با جستجو (برای فرم‌ها) */
async function memberPicker(onSelect) {
  const box = el(`
    <div>
      <div class="field"><input id="mp-search" placeholder="جستجوی نام، کد عضویت یا تلفن..." autofocus /></div>
      <div class="table-wrap" style="max-height:340px"><table><tbody id="mp-rows"></tbody></table></div>
    </div>`);
  const m = openModal({ title: 'انتخاب عضو', body: box });
  const search = $('#mp-search', box);
  const rows = $('#mp-rows', box);
  async function load() {
    const list = await callApi('members:list', { search: search.value, limit: 30 });
    rows.innerHTML = '';
    if (!list.length) { rows.innerHTML = '<tr><td class="text-muted">عضوی یافت نشد</td></tr>'; return; }
    for (const mm of list) {
      const tr = el(`<tr style="cursor:pointer"><td>${esc(mm.first_name)} ${esc(mm.last_name)}</td><td class="fa-num">${fa(mm.code)}</td><td class="fa-num">${fa(mm.phone || '')}</td></tr>`);
      tr.onclick = () => { m.close(); onSelect(mm); };
      rows.appendChild(tr);
    }
  }
  let tmr; search.oninput = () => { clearTimeout(tmr); tmr = setTimeout(load, 200); };
  load();
}

window.App = App;
