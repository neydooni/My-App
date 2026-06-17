'use strict';

const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let db = null;

/**
 * هش کردن رمز عبور با scrypt (بدون نیاز به ماژول بومی اضافه).
 */
function hashPassword(password, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password, salt, expectedHash) {
  const { hash } = hashPassword(password, salt);
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(expectedHash, 'hex'));
  } catch (e) {
    return false;
  }
}

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  salt          TEXT NOT NULL,
  full_name     TEXT,
  role          TEXT NOT NULL DEFAULT 'admin',
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS members (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  code           TEXT UNIQUE NOT NULL,
  first_name     TEXT NOT NULL,
  last_name      TEXT NOT NULL,
  national_id    TEXT,
  phone          TEXT,
  gender         TEXT,
  birth_date     TEXT,
  address        TEXT,
  emergency_phone TEXT,
  photo          TEXT,
  notes          TEXT,
  join_date      TEXT NOT NULL DEFAULT (date('now','localtime')),
  status         TEXT NOT NULL DEFAULT 'active',
  created_at     TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_members_code ON members(code);
CREATE INDEX IF NOT EXISTS idx_members_name ON members(last_name, first_name);

CREATE TABLE IF NOT EXISTS plans (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  duration_days INTEGER NOT NULL DEFAULT 30,
  sessions_count INTEGER,
  price         INTEGER NOT NULL DEFAULT 0,
  description   TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id      INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  plan_id        INTEGER REFERENCES plans(id),
  start_date     TEXT NOT NULL,
  end_date       TEXT NOT NULL,
  sessions_total INTEGER,
  sessions_used  INTEGER NOT NULL DEFAULT 0,
  price          INTEGER NOT NULL DEFAULT 0,
  discount       INTEGER NOT NULL DEFAULT 0,
  final_price    INTEGER NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'active',
  created_at     TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_sub_member ON subscriptions(member_id);
CREATE INDEX IF NOT EXISTS idx_sub_status ON subscriptions(status);

CREATE TABLE IF NOT EXISTS payments (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id       INTEGER REFERENCES members(id) ON DELETE SET NULL,
  subscription_id INTEGER REFERENCES subscriptions(id) ON DELETE SET NULL,
  amount          INTEGER NOT NULL DEFAULT 0,
  method          TEXT NOT NULL DEFAULT 'cash',
  type            TEXT NOT NULL DEFAULT 'subscription',
  date            TEXT NOT NULL DEFAULT (date('now','localtime')),
  description     TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_pay_member ON payments(member_id);
CREATE INDEX IF NOT EXISTS idx_pay_date ON payments(date);

CREATE TABLE IF NOT EXISTS expenses (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  amount      INTEGER NOT NULL DEFAULT 0,
  category    TEXT,
  date        TEXT NOT NULL DEFAULT (date('now','localtime')),
  description TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_exp_date ON expenses(date);

CREATE TABLE IF NOT EXISTS attendance (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id       INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  subscription_id INTEGER REFERENCES subscriptions(id) ON DELETE SET NULL,
  check_in        TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  check_out       TEXT,
  date            TEXT NOT NULL DEFAULT (date('now','localtime')),
  method          TEXT NOT NULL DEFAULT 'barcode',
  created_at      TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_att_member ON attendance(member_id);
CREATE INDEX IF NOT EXISTS idx_att_date ON attendance(date);

CREATE TABLE IF NOT EXISTS coaches (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name  TEXT NOT NULL,
  last_name   TEXT NOT NULL,
  phone       TEXT,
  specialty   TEXT,
  national_id TEXT,
  hire_date   TEXT,
  salary      INTEGER DEFAULT 0,
  is_active   INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS classes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  coach_id      INTEGER REFERENCES coaches(id) ON DELETE SET NULL,
  capacity      INTEGER DEFAULT 0,
  schedule_days TEXT,
  start_time    TEXT,
  end_time      TEXT,
  price         INTEGER DEFAULT 0,
  description   TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS class_enrollments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id    INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  member_id   INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  enroll_date TEXT NOT NULL DEFAULT (date('now','localtime')),
  status      TEXT NOT NULL DEFAULT 'active'
);
CREATE INDEX IF NOT EXISTS idx_enroll_class ON class_enrollments(class_id);

CREATE TABLE IF NOT EXISTS sms_templates (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  body TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sms_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id  INTEGER REFERENCES members(id) ON DELETE SET NULL,
  phone      TEXT NOT NULL,
  body       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'queued',
  type       TEXT DEFAULT 'manual',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  sent_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_sms_status ON sms_messages(status);
`;

function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value == null ? '' : String(value));
}

function seed() {
  // تنظیمات پیش‌فرض باشگاه
  const defaults = {
    club_name: 'باشگاه ورزشی',
    club_phone: '',
    club_address: '',
    currency: 'تومان',
    barcode_prefix: '20',
    sms_provider: '',
    sms_api_key: '',
    sms_sender: '',
    sms_enabled: '0'
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (getSetting(k) === null) setSetting(k, v);
  }

  // کاربر مدیر پیش‌فرض
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const { hash, salt } = hashPassword('admin');
    db.prepare(
      'INSERT INTO users(username, password_hash, salt, full_name, role) VALUES(?,?,?,?,?)'
    ).run('admin', hash, salt, 'مدیر سیستم', 'admin');
  }

  // پلن‌های اشتراک نمونه
  const planCount = db.prepare('SELECT COUNT(*) AS c FROM plans').get().c;
  if (planCount === 0) {
    const ins = db.prepare(
      'INSERT INTO plans(name, duration_days, sessions_count, price, description) VALUES(?,?,?,?,?)'
    );
    ins.run('اشتراک یک ماهه', 30, null, 3000000, 'دسترسی نامحدود به مدت یک ماه');
    ins.run('اشتراک سه ماهه', 90, null, 8000000, 'دسترسی نامحدود به مدت سه ماه');
    ins.run('بسته ۱۲ جلسه', 60, 12, 2500000, 'دوازده جلسه در بازه دو ماه');
  }

  // قالب‌های پیامک نمونه
  const tplCount = db.prepare('SELECT COUNT(*) AS c FROM sms_templates').get().c;
  if (tplCount === 0) {
    const ins = db.prepare('INSERT INTO sms_templates(name, body) VALUES(?,?)');
    ins.run('خوش‌آمدگویی', 'سلام {نام} عزیز، عضویت شما در {باشگاه} با موفقیت ثبت شد. کد عضویت: {کد}');
    ins.run('یادآوری انقضا', 'سلام {نام} عزیز، اشتراک شما در {باشگاه} در تاریخ {انقضا} به پایان می‌رسد.');
    ins.run('تبریک تولد', '{نام} عزیز، تولدت مبارک! مجموعه {باشگاه}');
  }
}

/**
 * مقداردهی اولیه دیتابیس. dbPath مسیر فایل دیتابیس محلی است.
 */
function init(dbPath) {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  seed();
  return db;
}

function getDb() {
  if (!db) throw new Error('دیتابیس مقداردهی نشده است');
  return db;
}

function close() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = {
  init,
  getDb,
  close,
  getSetting,
  setSetting,
  hashPassword,
  verifyPassword
};
