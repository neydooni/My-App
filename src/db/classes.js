'use strict';

const { getDb } = require('./database');

/* ---------- مربیان ---------- */
function listCoaches(activeOnly = false) {
  const clause = activeOnly ? 'WHERE is_active = 1' : '';
  return getDb().prepare(`SELECT * FROM coaches ${clause} ORDER BY id DESC`).all();
}

function createCoach(d) {
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO coaches(first_name, last_name, phone, specialty, national_id, hire_date, salary, is_active)
    VALUES(@first_name, @last_name, @phone, @specialty, @national_id, @hire_date, @salary, @is_active)
  `).run({
    first_name: d.first_name,
    last_name: d.last_name,
    phone: d.phone || null,
    specialty: d.specialty || null,
    national_id: d.national_id || null,
    hire_date: d.hire_date || null,
    salary: parseInt(d.salary, 10) || 0,
    is_active: d.is_active === 0 ? 0 : 1
  });
  return db.prepare('SELECT * FROM coaches WHERE id = ?').get(info.lastInsertRowid);
}

function updateCoach(id, d) {
  const db = getDb();
  db.prepare(`
    UPDATE coaches SET first_name=@first_name, last_name=@last_name, phone=@phone,
      specialty=@specialty, national_id=@national_id, hire_date=@hire_date,
      salary=@salary, is_active=@is_active WHERE id=@id
  `).run({
    id,
    first_name: d.first_name,
    last_name: d.last_name,
    phone: d.phone || null,
    specialty: d.specialty || null,
    national_id: d.national_id || null,
    hire_date: d.hire_date || null,
    salary: parseInt(d.salary, 10) || 0,
    is_active: d.is_active === 0 ? 0 : 1
  });
  return db.prepare('SELECT * FROM coaches WHERE id = ?').get(id);
}

function removeCoach(id) {
  getDb().prepare('DELETE FROM coaches WHERE id = ?').run(id);
  return { ok: true };
}

/* ---------- کلاس‌ها ---------- */
function listClasses(activeOnly = false) {
  const clause = activeOnly ? 'WHERE c.is_active = 1' : '';
  return getDb().prepare(`
    SELECT c.*, (co.first_name || ' ' || co.last_name) AS coach_name,
      (SELECT COUNT(*) FROM class_enrollments e WHERE e.class_id = c.id AND e.status='active') AS enrolled
    FROM classes c LEFT JOIN coaches co ON co.id = c.coach_id
    ${clause}
    ORDER BY c.id DESC
  `).all();
}

function createClass(d) {
  const db = getDb();
  const info = db.prepare(`
    INSERT INTO classes(name, coach_id, capacity, schedule_days, start_time, end_time, price, description, is_active)
    VALUES(@name, @coach_id, @capacity, @schedule_days, @start_time, @end_time, @price, @description, @is_active)
  `).run({
    name: d.name,
    coach_id: d.coach_id || null,
    capacity: parseInt(d.capacity, 10) || 0,
    schedule_days: d.schedule_days || null,
    start_time: d.start_time || null,
    end_time: d.end_time || null,
    price: parseInt(d.price, 10) || 0,
    description: d.description || null,
    is_active: d.is_active === 0 ? 0 : 1
  });
  return db.prepare('SELECT * FROM classes WHERE id = ?').get(info.lastInsertRowid);
}

function updateClass(id, d) {
  const db = getDb();
  db.prepare(`
    UPDATE classes SET name=@name, coach_id=@coach_id, capacity=@capacity,
      schedule_days=@schedule_days, start_time=@start_time, end_time=@end_time,
      price=@price, description=@description, is_active=@is_active WHERE id=@id
  `).run({
    id,
    name: d.name,
    coach_id: d.coach_id || null,
    capacity: parseInt(d.capacity, 10) || 0,
    schedule_days: d.schedule_days || null,
    start_time: d.start_time || null,
    end_time: d.end_time || null,
    price: parseInt(d.price, 10) || 0,
    description: d.description || null,
    is_active: d.is_active === 0 ? 0 : 1
  });
  return db.prepare('SELECT * FROM classes WHERE id = ?').get(id);
}

function removeClass(id) {
  getDb().prepare('DELETE FROM classes WHERE id = ?').run(id);
  return { ok: true };
}

/* ---------- ثبت‌نام در کلاس ---------- */
function listEnrollments(classId) {
  return getDb().prepare(`
    SELECT e.*, m.first_name, m.last_name, m.code, m.phone
    FROM class_enrollments e JOIN members m ON m.id = e.member_id
    WHERE e.class_id = ? ORDER BY e.id DESC
  `).all(classId);
}

function enroll(classId, memberId) {
  const db = getDb();
  const exists = db.prepare(
    "SELECT 1 FROM class_enrollments WHERE class_id=? AND member_id=? AND status='active'"
  ).get(classId, memberId);
  if (exists) return { ok: false, message: 'این عضو قبلاً در این کلاس ثبت‌نام شده است' };
  db.prepare('INSERT INTO class_enrollments(class_id, member_id) VALUES(?,?)').run(classId, memberId);
  return { ok: true };
}

function unenroll(enrollmentId) {
  getDb().prepare('DELETE FROM class_enrollments WHERE id = ?').run(enrollmentId);
  return { ok: true };
}

module.exports = {
  listCoaches, createCoach, updateCoach, removeCoach,
  listClasses, createClass, updateClass, removeClass,
  listEnrollments, enroll, unenroll
};
