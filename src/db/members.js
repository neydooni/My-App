'use strict';

const { getDb, getSetting } = require('./database');

/**
 * تولید کد بارکد یکتا برای عضو جدید.
 * ساختار: پیشوند تنظیمات + شناسه ۶ رقمی + رقم کنترلی.
 */
function generateBarcode() {
  const db = getDb();
  const prefix = getSetting('barcode_prefix', '20') || '20';
  for (let attempt = 0; attempt < 1000; attempt++) {
    const row = db.prepare('SELECT COALESCE(MAX(id),0) AS m FROM members').get();
    const seq = String(row.m + 1 + attempt).padStart(6, '0');
    const base = `${prefix}${seq}`;
    const code = base + checkDigit(base);
    const exists = db.prepare('SELECT 1 FROM members WHERE code = ?').get(code);
    if (!exists) return code;
  }
  throw new Error('تولید بارکد یکتا ناموفق بود');
}

// رقم کنترلی ساده به روش وزن‌دهی متناوب
function checkDigit(num) {
  let sum = 0;
  for (let i = 0; i < num.length; i++) {
    const d = parseInt(num[i], 10);
    sum += (i % 2 === 0) ? d * 3 : d;
  }
  return String((10 - (sum % 10)) % 10);
}

function list(opts = {}) {
  const db = getDb();
  const { search = '', status = '', limit = 500, offset = 0 } = opts;
  const where = [];
  const params = {};
  if (search) {
    where.push('(first_name LIKE @s OR last_name LIKE @s OR code LIKE @s OR phone LIKE @s OR national_id LIKE @s)');
    params.s = `%${search}%`;
  }
  if (status) {
    where.push('status = @status');
    params.status = status;
  }
  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const rows = db.prepare(`
    SELECT m.*,
      (SELECT end_date FROM subscriptions s WHERE s.member_id = m.id ORDER BY end_date DESC LIMIT 1) AS last_end_date,
      (SELECT status FROM subscriptions s WHERE s.member_id = m.id ORDER BY id DESC LIMIT 1) AS sub_status
    FROM members m
    ${clause}
    ORDER BY m.id DESC
    LIMIT @limit OFFSET @offset
  `).all({ ...params, limit, offset });
  return rows;
}

function count(opts = {}) {
  const db = getDb();
  const { search = '', status = '' } = opts;
  const where = [];
  const params = {};
  if (search) {
    where.push('(first_name LIKE @s OR last_name LIKE @s OR code LIKE @s OR phone LIKE @s)');
    params.s = `%${search}%`;
  }
  if (status) { where.push('status = @status'); params.status = status; }
  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return db.prepare(`SELECT COUNT(*) AS c FROM members m ${clause}`).get(params).c;
}

function get(id) {
  return getDb().prepare('SELECT * FROM members WHERE id = ?').get(id);
}

function getByCode(code) {
  return getDb().prepare('SELECT * FROM members WHERE code = ?').get(String(code).trim());
}

function create(data) {
  const db = getDb();
  const code = (data.code && String(data.code).trim()) || generateBarcode();
  const info = db.prepare(`
    INSERT INTO members
      (code, first_name, last_name, national_id, phone, gender, birth_date,
       address, emergency_phone, photo, notes, join_date, status)
    VALUES
      (@code, @first_name, @last_name, @national_id, @phone, @gender, @birth_date,
       @address, @emergency_phone, @photo, @notes, COALESCE(@join_date, date('now','localtime')), @status)
  `).run({
    code,
    first_name: data.first_name,
    last_name: data.last_name,
    national_id: data.national_id || null,
    phone: data.phone || null,
    gender: data.gender || null,
    birth_date: data.birth_date || null,
    address: data.address || null,
    emergency_phone: data.emergency_phone || null,
    photo: data.photo || null,
    notes: data.notes || null,
    join_date: data.join_date || null,
    status: data.status || 'active'
  });
  return get(info.lastInsertRowid);
}

function update(id, data) {
  const db = getDb();
  db.prepare(`
    UPDATE members SET
      first_name=@first_name, last_name=@last_name, national_id=@national_id,
      phone=@phone, gender=@gender, birth_date=@birth_date, address=@address,
      emergency_phone=@emergency_phone, photo=@photo, notes=@notes,
      status=@status, updated_at=datetime('now','localtime')
    WHERE id=@id
  `).run({
    id,
    first_name: data.first_name,
    last_name: data.last_name,
    national_id: data.national_id || null,
    phone: data.phone || null,
    gender: data.gender || null,
    birth_date: data.birth_date || null,
    address: data.address || null,
    emergency_phone: data.emergency_phone || null,
    photo: data.photo || null,
    notes: data.notes || null,
    status: data.status || 'active'
  });
  return get(id);
}

function remove(id) {
  getDb().prepare('DELETE FROM members WHERE id = ?').run(id);
  return { ok: true };
}

// پروفایل کامل عضو شامل اشتراک‌ها، پرداخت‌ها و حضورها
function profile(id) {
  const db = getDb();
  const member = get(id);
  if (!member) return null;
  const subscriptions = db.prepare(`
    SELECT s.*, p.name AS plan_name
    FROM subscriptions s LEFT JOIN plans p ON p.id = s.plan_id
    WHERE s.member_id = ? ORDER BY s.id DESC
  `).all(id);
  const payments = db.prepare('SELECT * FROM payments WHERE member_id = ? ORDER BY id DESC LIMIT 100').all(id);
  const attendance = db.prepare('SELECT * FROM attendance WHERE member_id = ? ORDER BY id DESC LIMIT 100').all(id);
  const totalPaid = db.prepare('SELECT COALESCE(SUM(amount),0) AS t FROM payments WHERE member_id = ?').get(id).t;
  return { member, subscriptions, payments, attendance, totalPaid };
}

module.exports = {
  generateBarcode, checkDigit, list, count, get, getByCode,
  create, update, remove, profile
};
