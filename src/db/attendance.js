'use strict';

const { getDb } = require('./database');
const members = require('./members');

/**
 * ثبت حضور با اسکن بارکد. منطق هوشمند:
 * - اگر عضو امروز ورود فعال (بدون خروج) دارد، خروج ثبت می‌شود.
 * - در غیر این صورت ورود جدید ثبت می‌شود و یک جلسه از اشتراک جلسه‌ای کم می‌شود.
 * هشدارها: عضو غیرفعال، اشتراک منقضی، اتمام جلسات.
 */
function scan(code) {
  const db = getDb();
  const member = members.getByCode(code);
  if (!member) {
    return { ok: false, reason: 'not_found', message: 'عضوی با این بارکد یافت نشد' };
  }

  const warnings = [];
  if (member.status !== 'active') warnings.push('این عضو غیرفعال است');

  // اشتراک فعال
  const sub = db.prepare(`
    SELECT * FROM subscriptions
    WHERE member_id = ? AND status = 'active'
    ORDER BY end_date DESC LIMIT 1
  `).get(member.id);

  const today = db.prepare("SELECT date('now','localtime') AS d").get().d;
  if (sub) {
    if (sub.end_date < today) warnings.push('اشتراک منقضی شده است');
    if (sub.sessions_total != null && sub.sessions_used >= sub.sessions_total) {
      warnings.push('جلسات اشتراک به پایان رسیده است');
    }
  } else {
    warnings.push('اشتراک فعالی ندارد');
  }

  // ورود باز امروز؟
  const openRow = db.prepare(`
    SELECT * FROM attendance
    WHERE member_id = ? AND date = ? AND check_out IS NULL
    ORDER BY id DESC LIMIT 1
  `).get(member.id, today);

  if (openRow) {
    db.prepare("UPDATE attendance SET check_out = datetime('now','localtime') WHERE id = ?").run(openRow.id);
    const updated = db.prepare('SELECT * FROM attendance WHERE id = ?').get(openRow.id);
    return { ok: true, action: 'checkout', member, attendance: updated, subscription: sub, warnings };
  }

  const info = db.prepare(`
    INSERT INTO attendance(member_id, subscription_id, method) VALUES(?,?,?)
  `).run(member.id, sub ? sub.id : null, 'barcode');

  // کم کردن یک جلسه از اشتراک جلسه‌ای
  if (sub && sub.sessions_total != null) {
    db.prepare('UPDATE subscriptions SET sessions_used = sessions_used + 1 WHERE id = ?').run(sub.id);
  }

  const record = db.prepare('SELECT * FROM attendance WHERE id = ?').get(info.lastInsertRowid);
  return { ok: true, action: 'checkin', member, attendance: record, subscription: sub, warnings };
}

// ثبت دستی ورود/خروج برای یک عضو
function manualCheckin(memberId) {
  const member = members.get(memberId);
  if (!member) return { ok: false, message: 'عضو یافت نشد' };
  return scan(member.code);
}

function todayList() {
  const db = getDb();
  return db.prepare(`
    SELECT a.*, m.first_name, m.last_name, m.code
    FROM attendance a JOIN members m ON m.id = a.member_id
    WHERE a.date = date('now','localtime')
    ORDER BY a.id DESC
  `).all();
}

function listByRange(fromISO, toISO, memberId = null) {
  const db = getDb();
  const params = { from: fromISO, to: toISO };
  let clause = 'WHERE a.date BETWEEN @from AND @to';
  if (memberId) { clause += ' AND a.member_id = @member'; params.member = memberId; }
  return db.prepare(`
    SELECT a.*, m.first_name, m.last_name, m.code
    FROM attendance a JOIN members m ON m.id = a.member_id
    ${clause}
    ORDER BY a.id DESC
    LIMIT 2000
  `).all(params);
}

function todayStats() {
  const db = getDb();
  const total = db.prepare("SELECT COUNT(*) AS c FROM attendance WHERE date = date('now','localtime')").get().c;
  const inside = db.prepare("SELECT COUNT(*) AS c FROM attendance WHERE date = date('now','localtime') AND check_out IS NULL").get().c;
  return { total, inside };
}

function remove(id) {
  getDb().prepare('DELETE FROM attendance WHERE id = ?').run(id);
  return { ok: true };
}

module.exports = { scan, manualCheckin, todayList, listByRange, todayStats, remove };
