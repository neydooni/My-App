'use strict';

const fs = require('fs');
const path = require('path');
const { getDb } = require('./database');

// پشتیبان‌گیری از فایل دیتابیس به مسیر مقصد
function backup(destPath) {
  const db = getDb();
  // checkpoint برای اطمینان از نوشته‌شدن WAL در فایل اصلی
  db.pragma('wal_checkpoint(TRUNCATE)');
  const src = db.name;
  fs.copyFileSync(src, destPath);
  return { ok: true, path: destPath };
}

// بازگردانی: فایل پشتیبان جایگزین دیتابیس فعلی می‌شود (نیاز به ری‌استارت برنامه دارد)
function restorePrepare(srcPath, currentDbPath) {
  if (!fs.existsSync(srcPath)) return { ok: false, message: 'فایل پشتیبان یافت نشد' };
  const pending = currentDbPath + '.restore';
  fs.copyFileSync(srcPath, pending);
  return { ok: true, pending };
}

// در شروع برنامه: اگر فایل restore در انتظار بود، اعمال شود
function applyPendingRestore(currentDbPath) {
  const pending = currentDbPath + '.restore';
  if (fs.existsSync(pending)) {
    // پاک‌سازی فایل‌های WAL قدیمی
    for (const ext of ['', '-wal', '-shm']) {
      const f = currentDbPath + ext;
      if (fs.existsSync(f) && ext !== '') fs.unlinkSync(f);
    }
    fs.copyFileSync(pending, currentDbPath);
    fs.unlinkSync(pending);
    return true;
  }
  return false;
}

// خروجی CSV از یک جدول
function exportCsv(rows) {
  if (!rows || !rows.length) return '';
  const headers = Object.keys(rows[0]);
  const esc = (v) => {
    if (v == null) return '';
    const s = String(v).replace(/"/g, '""');
    return /[",\n]/.test(s) ? `"${s}"` : s;
  };
  const lines = [headers.join(',')];
  for (const r of rows) lines.push(headers.map((h) => esc(r[h])).join(','));
  return '﻿' + lines.join('\r\n'); // BOM برای پشتیبانی فارسی در اکسل
}

module.exports = { backup, restorePrepare, applyPendingRestore, exportCsv };
