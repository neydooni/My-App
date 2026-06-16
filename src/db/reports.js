'use strict';

const { getDb } = require('./database');

// آمار کلی برای داشبورد
function dashboard() {
  const db = getDb();
  const totalMembers = db.prepare('SELECT COUNT(*) AS c FROM members').get().c;
  const activeMembers = db.prepare("SELECT COUNT(*) AS c FROM members WHERE status='active'").get().c;
  const activeSubs = db.prepare("SELECT COUNT(*) AS c FROM subscriptions WHERE status='active' AND end_date >= date('now','localtime')").get().c;
  const todayAttendance = db.prepare("SELECT COUNT(*) AS c FROM attendance WHERE date = date('now','localtime')").get().c;
  const insideNow = db.prepare("SELECT COUNT(*) AS c FROM attendance WHERE date = date('now','localtime') AND check_out IS NULL").get().c;

  const firstOfMonth = db.prepare("SELECT date('now','localtime','start of month') AS d").get().d;
  const monthIncome = db.prepare("SELECT COALESCE(SUM(amount),0) AS t FROM payments WHERE date >= ?").get(firstOfMonth).t;
  const monthExpense = db.prepare("SELECT COALESCE(SUM(amount),0) AS t FROM expenses WHERE date >= ?").get(firstOfMonth).t;
  const todayIncome = db.prepare("SELECT COALESCE(SUM(amount),0) AS t FROM payments WHERE date = date('now','localtime')").get().t;

  const expiringSoon = db.prepare(`
    SELECT COUNT(*) AS c FROM subscriptions
    WHERE status='active' AND end_date BETWEEN date('now','localtime') AND date('now','localtime','+7 days')
  `).get().c;

  const newMembersMonth = db.prepare("SELECT COUNT(*) AS c FROM members WHERE join_date >= ?").get(firstOfMonth).c;

  // حضور ۷ روز اخیر برای نمودار
  const attendanceTrend = db.prepare(`
    SELECT date, COUNT(*) AS c FROM attendance
    WHERE date >= date('now','localtime','-6 days')
    GROUP BY date ORDER BY date
  `).all();

  // درآمد ۶ ماه اخیر
  const incomeTrend = db.prepare(`
    SELECT substr(date,1,7) AS ym, COALESCE(SUM(amount),0) AS total
    FROM payments WHERE date >= date('now','localtime','-6 months')
    GROUP BY ym ORDER BY ym
  `).all();

  return {
    totalMembers, activeMembers, activeSubs, todayAttendance, insideNow,
    monthIncome, monthExpense, monthProfit: monthIncome - monthExpense,
    todayIncome, expiringSoon, newMembersMonth, attendanceTrend, incomeTrend
  };
}

// اعضایی که تولدشان امروز است (بر اساس ماه/روز میلادی ذخیره‌شده)
function birthdaysToday() {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM members
    WHERE birth_date IS NOT NULL
      AND strftime('%m-%d', birth_date) = strftime('%m-%d','now','localtime')
  `).all();
}

module.exports = { dashboard, birthdaysToday };
