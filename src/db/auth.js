'use strict';

const { getDb, hashPassword, verifyPassword } = require('./database');

function login(username, password) {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1').get(String(username).trim());
  if (!user) return { ok: false, message: 'نام کاربری یا رمز عبور اشتباه است' };
  if (!verifyPassword(password, user.salt, user.password_hash)) {
    return { ok: false, message: 'نام کاربری یا رمز عبور اشتباه است' };
  }
  return { ok: true, user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role } };
}

function listUsers() {
  return getDb().prepare('SELECT id, username, full_name, role, is_active, created_at FROM users ORDER BY id').all();
}

function createUser(d) {
  const db = getDb();
  const { hash, salt } = hashPassword(d.password);
  try {
    const info = db.prepare(
      'INSERT INTO users(username, password_hash, salt, full_name, role) VALUES(?,?,?,?,?)'
    ).run(String(d.username).trim(), hash, salt, d.full_name || null, d.role || 'staff');
    return { ok: true, id: info.lastInsertRowid };
  } catch (e) {
    return { ok: false, message: 'این نام کاربری قبلاً وجود دارد' };
  }
}

function changePassword(id, newPassword) {
  const { hash, salt } = hashPassword(newPassword);
  getDb().prepare('UPDATE users SET password_hash=?, salt=? WHERE id=?').run(hash, salt, id);
  return { ok: true };
}

function setActive(id, active) {
  getDb().prepare('UPDATE users SET is_active=? WHERE id=?').run(active ? 1 : 0, id);
  return { ok: true };
}

function removeUser(id) {
  const db = getDb();
  const count = db.prepare('SELECT COUNT(*) AS c FROM users WHERE is_active = 1').get().c;
  if (count <= 1) return { ok: false, message: 'حداقل یک کاربر فعال باید باقی بماند' };
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  return { ok: true };
}

module.exports = { login, listUsers, createUser, changePassword, setActive, removeUser };
