'use strict';

const { getDb, getSetting } = require('./database');

function listTemplates() {
  return getDb().prepare('SELECT * FROM sms_templates ORDER BY id').all();
}

function createTemplate(d) {
  const db = getDb();
  const info = db.prepare('INSERT INTO sms_templates(name, body) VALUES(?,?)').run(d.name, d.body);
  return db.prepare('SELECT * FROM sms_templates WHERE id = ?').get(info.lastInsertRowid);
}

function updateTemplate(id, d) {
  getDb().prepare('UPDATE sms_templates SET name=?, body=? WHERE id=?').run(d.name, d.body, id);
  return getDb().prepare('SELECT * FROM sms_templates WHERE id = ?').get(id);
}

function removeTemplate(id) {
  getDb().prepare('DELETE FROM sms_templates WHERE id = ?').run(id);
  return { ok: true };
}

// جایگذاری متغیرها در متن پیامک
function render(body, vars) {
  let out = body || '';
  for (const [k, v] of Object.entries(vars || {})) {
    out = out.split(`{${k}}`).join(v == null ? '' : String(v));
  }
  return out;
}

/**
 * ثبت پیامک در صف. ارسال واقعی به پنل پیامک نیاز به اتصال اینترنت و تنظیمات دارد؛
 * در حالت آفلاین پیام در صف می‌ماند تا هنگام اتصال ارسال شود.
 */
function queue(d) {
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO sms_messages(member_id, phone, body, status, type)
    VALUES(@member_id, @phone, @body, 'queued', @type)
  `).run({
    member_id: d.member_id || null,
    phone: d.phone,
    body: d.body,
    type: d.type || 'manual'
  });
  return db.prepare('SELECT * FROM sms_messages WHERE id = ?').get(info.lastInsertRowid);
}

function listMessages(opts = {}) {
  const db = getDb();
  const { status = '' } = opts;
  const clause = status ? 'WHERE s.status = @status' : '';
  return db.prepare(`
    SELECT s.*, m.first_name, m.last_name
    FROM sms_messages s LEFT JOIN members m ON m.id = s.member_id
    ${clause}
    ORDER BY s.id DESC LIMIT 500
  `).all({ status });
}

// علامت‌گذاری به‌عنوان ارسال‌شده (وقتی واقعاً از طریق پنل ارسال شد)
function markSent(id) {
  getDb().prepare("UPDATE sms_messages SET status='sent', sent_at=datetime('now','localtime') WHERE id=?").run(id);
  return { ok: true };
}

function markAllSent() {
  return getDb().prepare("UPDATE sms_messages SET status='sent', sent_at=datetime('now','localtime') WHERE status='queued'").run().changes;
}

function removeMessage(id) {
  getDb().prepare('DELETE FROM sms_messages WHERE id = ?').run(id);
  return { ok: true };
}

function isEnabled() {
  return getSetting('sms_enabled', '0') === '1';
}

module.exports = {
  listTemplates, createTemplate, updateTemplate, removeTemplate,
  render, queue, listMessages, markSent, markAllSent, removeMessage, isEnabled
};
