'use strict';

const { getDb } = require('./database');

/* ---------- پلن‌های اشتراک ---------- */
function listPlans(activeOnly = false) {
  const db = getDb();
  const clause = activeOnly ? 'WHERE is_active = 1' : '';
  return db.prepare(`SELECT * FROM plans ${clause} ORDER BY id DESC`).all();
}

function createPlan(d) {
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO plans(name, duration_days, sessions_count, price, description, is_active)
    VALUES(@name, @duration_days, @sessions_count, @price, @description, @is_active)
  `).run({
    name: d.name,
    duration_days: parseInt(d.duration_days, 10) || 30,
    sessions_count: d.sessions_count ? parseInt(d.sessions_count, 10) : null,
    price: parseInt(d.price, 10) || 0,
    description: d.description || null,
    is_active: d.is_active === 0 ? 0 : 1
  });
  return db.prepare('SELECT * FROM plans WHERE id = ?').get(info.lastInsertRowid);
}

function updatePlan(id, d) {
  const db = getDb();
  db.prepare(`
    UPDATE plans SET name=@name, duration_days=@duration_days, sessions_count=@sessions_count,
      price=@price, description=@description, is_active=@is_active WHERE id=@id
  `).run({
    id,
    name: d.name,
    duration_days: parseInt(d.duration_days, 10) || 30,
    sessions_count: d.sessions_count ? parseInt(d.sessions_count, 10) : null,
    price: parseInt(d.price, 10) || 0,
    description: d.description || null,
    is_active: d.is_active === 0 ? 0 : 1
  });
  return db.prepare('SELECT * FROM plans WHERE id = ?').get(id);
}

function removePlan(id) {
  getDb().prepare('DELETE FROM plans WHERE id = ?').run(id);
  return { ok: true };
}

/* ---------- اشتراک‌ها ---------- */
function addDays(iso, days) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + (parseInt(days, 10) || 0));
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * صدور اشتراک برای عضو. در صورت ارائه paymentAmount یک پرداخت هم ثبت می‌شود.
 */
function createSubscription(d) {
  const db = getDb();
  const tx = db.transaction((data) => {
    let plan = null;
    if (data.plan_id) plan = db.prepare('SELECT * FROM plans WHERE id = ?').get(data.plan_id);
    const startDate = data.start_date || db.prepare("SELECT date('now','localtime') AS d").get().d;
    const durationDays = data.duration_days != null ? parseInt(data.duration_days, 10)
      : (plan ? plan.duration_days : 30);
    const endDate = data.end_date || addDays(startDate, durationDays);
    const sessionsTotal = data.sessions_total != null ? data.sessions_total
      : (plan ? plan.sessions_count : null);
    const price = data.price != null ? parseInt(data.price, 10) : (plan ? plan.price : 0);
    const discount = parseInt(data.discount, 10) || 0;
    const finalPrice = Math.max(0, price - discount);

    // اشتراک‌های فعال قبلی این عضو منقضی شوند
    db.prepare("UPDATE subscriptions SET status='expired' WHERE member_id=? AND status='active'").run(data.member_id);

    const info = db.prepare(`
      INSERT INTO subscriptions
        (member_id, plan_id, start_date, end_date, sessions_total, sessions_used, price, discount, final_price, status)
      VALUES(@member_id, @plan_id, @start_date, @end_date, @sessions_total, 0, @price, @discount, @final_price, 'active')
    `).run({
      member_id: data.member_id,
      plan_id: data.plan_id || null,
      start_date: startDate,
      end_date: endDate,
      sessions_total: sessionsTotal,
      price,
      discount,
      final_price: finalPrice
    });
    const subId = info.lastInsertRowid;

    const payAmount = data.payment_amount != null ? parseInt(data.payment_amount, 10) : finalPrice;
    if (payAmount > 0) {
      db.prepare(`
        INSERT INTO payments(member_id, subscription_id, amount, method, type, description)
        VALUES(?,?,?,?,'subscription',?)
      `).run(data.member_id, subId, payAmount, data.payment_method || 'cash', 'بابت اشتراک');
    }
    return subId;
  });
  const id = tx(d);
  return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id);
}

function listSubscriptions(opts = {}) {
  const db = getDb();
  const { status = '', memberId = null } = opts;
  const where = [];
  const params = {};
  if (status) { where.push('s.status = @status'); params.status = status; }
  if (memberId) { where.push('s.member_id = @memberId'); params.memberId = memberId; }
  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return db.prepare(`
    SELECT s.*, m.first_name, m.last_name, m.code, p.name AS plan_name
    FROM subscriptions s
    JOIN members m ON m.id = s.member_id
    LEFT JOIN plans p ON p.id = s.plan_id
    ${clause}
    ORDER BY s.id DESC LIMIT 1000
  `).all(params);
}

function setSubscriptionStatus(id, status) {
  getDb().prepare('UPDATE subscriptions SET status = ? WHERE id = ?').run(status, id);
  return { ok: true };
}

// اشتراک‌هایی که تا n روز آینده منقضی می‌شوند
function expiringSubscriptions(days = 7) {
  const db = getDb();
  return db.prepare(`
    SELECT s.*, m.first_name, m.last_name, m.code, m.phone
    FROM subscriptions s JOIN members m ON m.id = s.member_id
    WHERE s.status = 'active'
      AND s.end_date BETWEEN date('now','localtime') AND date('now','localtime', '+' || @days || ' days')
    ORDER BY s.end_date ASC
  `).all({ days });
}

// به‌روزرسانی وضعیت اشتراک‌های منقضی (اجرا در شروع برنامه)
function refreshExpired() {
  return getDb().prepare(
    "UPDATE subscriptions SET status='expired' WHERE status='active' AND end_date < date('now','localtime')"
  ).run().changes;
}

/* ---------- پرداخت‌ها ---------- */
function createPayment(d) {
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO payments(member_id, subscription_id, amount, method, type, date, description)
    VALUES(@member_id, @subscription_id, @amount, @method, @type, COALESCE(@date, date('now','localtime')), @description)
  `).run({
    member_id: d.member_id || null,
    subscription_id: d.subscription_id || null,
    amount: parseInt(d.amount, 10) || 0,
    method: d.method || 'cash',
    type: d.type || 'other',
    date: d.date || null,
    description: d.description || null
  });
  return db.prepare('SELECT * FROM payments WHERE id = ?').get(info.lastInsertRowid);
}

function listPayments(opts = {}) {
  const db = getDb();
  const { from = null, to = null } = opts;
  const where = [];
  const params = {};
  if (from) { where.push('p.date >= @from'); params.from = from; }
  if (to) { where.push('p.date <= @to'); params.to = to; }
  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return db.prepare(`
    SELECT p.*, m.first_name, m.last_name, m.code
    FROM payments p LEFT JOIN members m ON m.id = p.member_id
    ${clause}
    ORDER BY p.id DESC LIMIT 1000
  `).all(params);
}

function removePayment(id) {
  getDb().prepare('DELETE FROM payments WHERE id = ?').run(id);
  return { ok: true };
}

/* ---------- هزینه‌ها ---------- */
function createExpense(d) {
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO expenses(title, amount, category, date, description)
    VALUES(@title, @amount, @category, COALESCE(@date, date('now','localtime')), @description)
  `).run({
    title: d.title,
    amount: parseInt(d.amount, 10) || 0,
    category: d.category || null,
    date: d.date || null,
    description: d.description || null
  });
  return db.prepare('SELECT * FROM expenses WHERE id = ?').get(info.lastInsertRowid);
}

function listExpenses(opts = {}) {
  const db = getDb();
  const { from = null, to = null } = opts;
  const where = [];
  const params = {};
  if (from) { where.push('date >= @from'); params.from = from; }
  if (to) { where.push('date <= @to'); params.to = to; }
  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return db.prepare(`SELECT * FROM expenses ${clause} ORDER BY id DESC LIMIT 1000`).all(params);
}

function removeExpense(id) {
  getDb().prepare('DELETE FROM expenses WHERE id = ?').run(id);
  return { ok: true };
}

/* ---------- گزارش مالی ---------- */
function financialSummary(from, to) {
  const db = getDb();
  const income = db.prepare('SELECT COALESCE(SUM(amount),0) AS t FROM payments WHERE date BETWEEN ? AND ?').get(from, to).t;
  const expense = db.prepare('SELECT COALESCE(SUM(amount),0) AS t FROM expenses WHERE date BETWEEN ? AND ?').get(from, to).t;
  const byMethod = db.prepare(`
    SELECT method, COALESCE(SUM(amount),0) AS total, COUNT(*) AS cnt
    FROM payments WHERE date BETWEEN ? AND ? GROUP BY method
  `).all(from, to);
  return { income, expense, profit: income - expense, byMethod };
}

module.exports = {
  listPlans, createPlan, updatePlan, removePlan,
  createSubscription, listSubscriptions, setSubscriptionStatus,
  expiringSubscriptions, refreshExpired,
  createPayment, listPayments, removePayment,
  createExpense, listExpenses, removeExpense,
  financialSummary
};
