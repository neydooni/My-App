'use strict';

const { ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const database = require('../src/db/database');
const members = require('../src/db/members');
const attendance = require('../src/db/attendance');
const finance = require('../src/db/finance');
const classes = require('../src/db/classes');
const sms = require('../src/db/sms');
const auth = require('../src/db/auth');
const reports = require('../src/db/reports');
const backup = require('../src/db/backup');

// پوشش هر هندلر برای مدیریت خطا به صورت یکنواخت
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      console.error(`[IPC ${channel}]`, err);
      return { ok: false, error: err.message || 'خطای ناشناخته' };
    }
  });
}

function register(context) {
  const { dbPath, getWindow } = context;

  /* احراز هویت و کاربران */
  handle('auth:login', (u, p) => auth.login(u, p));
  handle('users:list', () => auth.listUsers());
  handle('users:create', (d) => auth.createUser(d));
  handle('users:changePassword', (id, p) => auth.changePassword(id, p));
  handle('users:setActive', (id, a) => auth.setActive(id, a));
  handle('users:remove', (id) => auth.removeUser(id));

  /* اعضا */
  handle('members:list', (opts) => members.list(opts));
  handle('members:count', (opts) => members.count(opts));
  handle('members:get', (id) => members.get(id));
  handle('members:getByCode', (c) => members.getByCode(c));
  handle('members:create', (d) => members.create(d));
  handle('members:update', (id, d) => members.update(id, d));
  handle('members:remove', (id) => members.remove(id));
  handle('members:profile', (id) => members.profile(id));
  handle('members:nextBarcode', () => members.generateBarcode());

  /* حضور و غیاب */
  handle('attendance:scan', (code) => attendance.scan(code));
  handle('attendance:manual', (id) => attendance.manualCheckin(id));
  handle('attendance:today', () => attendance.todayList());
  handle('attendance:range', (f, t, m) => attendance.listByRange(f, t, m));
  handle('attendance:stats', () => attendance.todayStats());
  handle('attendance:remove', (id) => attendance.remove(id));

  /* پلن‌ها و اشتراک‌ها و مالی */
  handle('plans:list', (a) => finance.listPlans(a));
  handle('plans:create', (d) => finance.createPlan(d));
  handle('plans:update', (id, d) => finance.updatePlan(id, d));
  handle('plans:remove', (id) => finance.removePlan(id));

  handle('subs:create', (d) => finance.createSubscription(d));
  handle('subs:list', (opts) => finance.listSubscriptions(opts));
  handle('subs:setStatus', (id, s) => finance.setSubscriptionStatus(id, s));
  handle('subs:expiring', (days) => finance.expiringSubscriptions(days));

  handle('payments:create', (d) => finance.createPayment(d));
  handle('payments:list', (opts) => finance.listPayments(opts));
  handle('payments:remove', (id) => finance.removePayment(id));

  handle('expenses:create', (d) => finance.createExpense(d));
  handle('expenses:list', (opts) => finance.listExpenses(opts));
  handle('expenses:remove', (id) => finance.removeExpense(id));

  handle('finance:summary', (f, t) => finance.financialSummary(f, t));

  /* کلاس‌ها و مربیان */
  handle('coaches:list', (a) => classes.listCoaches(a));
  handle('coaches:create', (d) => classes.createCoach(d));
  handle('coaches:update', (id, d) => classes.updateCoach(id, d));
  handle('coaches:remove', (id) => classes.removeCoach(id));

  handle('classes:list', (a) => classes.listClasses(a));
  handle('classes:create', (d) => classes.createClass(d));
  handle('classes:update', (id, d) => classes.updateClass(id, d));
  handle('classes:remove', (id) => classes.removeClass(id));
  handle('classes:enrollments', (id) => classes.listEnrollments(id));
  handle('classes:enroll', (c, m) => classes.enroll(c, m));
  handle('classes:unenroll', (id) => classes.unenroll(id));

  /* پیامک */
  handle('sms:templates', () => sms.listTemplates());
  handle('sms:createTemplate', (d) => sms.createTemplate(d));
  handle('sms:updateTemplate', (id, d) => sms.updateTemplate(id, d));
  handle('sms:removeTemplate', (id) => sms.removeTemplate(id));
  handle('sms:queue', (d) => sms.queue(d));
  handle('sms:render', (body, vars) => sms.render(body, vars));
  handle('sms:messages', (opts) => sms.listMessages(opts));
  handle('sms:markSent', (id) => sms.markSent(id));
  handle('sms:markAllSent', () => sms.markAllSent());
  handle('sms:removeMessage', (id) => sms.removeMessage(id));

  /* گزارش‌ها */
  handle('reports:dashboard', () => reports.dashboard());
  handle('reports:birthdays', () => reports.birthdaysToday());

  /* تنظیمات */
  handle('settings:getAll', () => {
    const db = database.getDb();
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const out = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  });
  handle('settings:set', (kv) => {
    for (const [k, v] of Object.entries(kv || {})) database.setSetting(k, v);
    return { ok: true };
  });

  /* پشتیبان‌گیری و خروجی */
  handle('backup:create', async () => {
    const win = getWindow();
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const res = await dialog.showSaveDialog(win, {
      title: 'ذخیره پشتیبان',
      defaultPath: `club-backup-${stamp}.db`,
      filters: [{ name: 'Database', extensions: ['db'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    return backup.backup(res.filePath);
  });
  handle('backup:restore', async () => {
    const win = getWindow();
    const res = await dialog.showOpenDialog(win, {
      title: 'انتخاب فایل پشتیبان',
      properties: ['openFile'],
      filters: [{ name: 'Database', extensions: ['db'] }]
    });
    if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
    return backup.restorePrepare(res.filePaths[0], dbPath);
  });
  handle('export:csv', async (rows, suggestedName) => {
    const win = getWindow();
    const res = await dialog.showSaveDialog(win, {
      title: 'خروجی CSV',
      defaultPath: suggestedName || 'export.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(res.filePath, backup.exportCsv(rows), 'utf8');
    return { ok: true, path: res.filePath };
  });

  // ذخیره عکس عضو در پوشه داده و بازگرداندن مسیر نسبی
  handle('files:saveMemberPhoto', (dataUrl, code) => {
    const m = /^data:(image\/\w+);base64,(.+)$/.exec(dataUrl || '');
    if (!m) return null;
    const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
    const dir = path.join(path.dirname(dbPath), 'photos');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${code}.${ext}`);
    fs.writeFileSync(file, Buffer.from(m[2], 'base64'));
    return file;
  });
}

module.exports = { register };
