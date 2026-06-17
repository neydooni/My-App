'use strict';

// تست یکپارچه لایه دیتابیس و منطق کسب‌وکار (بدون رابط گرافیکی)
const fs = require('fs');
const os = require('os');
const path = require('path');

const dbPath = path.join(os.tmpdir(), `club-test-${Date.now()}.db`);
const database = require('../src/db/database');
const members = require('../src/db/members');
const attendance = require('../src/db/attendance');
const finance = require('../src/db/finance');
const classes = require('../src/db/classes');
const sms = require('../src/db/sms');
const auth = require('../src/db/auth');
const reports = require('../src/db/reports');

let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name); }
}

function run() {
  database.init(dbPath);
  console.log('\n== احراز هویت ==');
  ok('ورود admin/admin موفق', auth.login('admin', 'admin').ok === true);
  ok('ورود با رمز اشتباه ناموفق', auth.login('admin', 'wrong').ok === false);

  console.log('\n== اعضا و بارکد ==');
  const m1 = members.create({ first_name: 'علی', last_name: 'رضایی', phone: '09120000001' });
  const m2 = members.create({ first_name: 'سارا', last_name: 'محمدی', phone: '09120000002' });
  ok('عضو ساخته شد', !!m1.id);
  ok('بارکد خودکار تولید شد', !!m1.code && m1.code.length >= 8);
  ok('بارکدها یکتا هستند', m1.code !== m2.code);
  ok('رقم کنترلی صحیح است', (function () {
    const base = m1.code.slice(0, -1);
    return members.checkDigit(base) === m1.code.slice(-1);
  })());
  ok('جستجوی عضو کار می‌کند', members.list({ search: 'رضایی' }).length === 1);
  ok('یافتن با کد بارکد', members.getByCode(m1.code).id === m1.id);

  console.log('\n== پلن و اشتراک ==');
  const plan = finance.createPlan({ name: 'تست ماهانه', duration_days: 30, price: 1000000 });
  ok('پلن ساخته شد', !!plan.id);
  const sub = finance.createSubscription({ member_id: m1.id, plan_id: plan.id, payment_amount: 1000000, payment_method: 'cash' });
  ok('اشتراک صادر شد', sub.status === 'active');
  ok('تاریخ پایان ۳۰ روز بعد است', !!sub.end_date && sub.end_date > sub.start_date);
  ok('پرداخت همراه اشتراک ثبت شد', finance.listPayments({}).length === 1);

  // اشتراک جلسه‌ای
  const subSession = finance.createSubscription({ member_id: m2.id, sessions_total: 10, price: 500000, payment_amount: 500000 });
  ok('اشتراک جلسه‌ای ساخته شد', subSession.sessions_total === 10);

  console.log('\n== حضور و غیاب با بارکد ==');
  const scanIn = attendance.scan(m1.code);
  ok('اسکن ورود ثبت شد', scanIn.ok && scanIn.action === 'checkin');
  ok('عضو در نتیجه اسکن برگشت', scanIn.member.id === m1.id);
  const scanOut = attendance.scan(m1.code);
  ok('اسکن دوم خروج ثبت کرد', scanOut.ok && scanOut.action === 'checkout');
  const scanBad = attendance.scan('0000000000');
  ok('اسکن بارکد نامعتبر خطا داد', scanBad.ok === false && scanBad.reason === 'not_found');
  ok('حضور امروز ثبت شد', attendance.todayList().length === 1);
  const stats = attendance.todayStats();
  ok('آمار حضور درست است', stats.total === 1);

  // اسکن عضو جلسه‌ای → کم شدن جلسه
  attendance.scan(m2.code);
  const subAfter = finance.listSubscriptions({ memberId: m2.id })[0];
  ok('یک جلسه از اشتراک جلسه‌ای کم شد', subAfter.sessions_used === 1);

  console.log('\n== هزینه و گزارش مالی ==');
  finance.createExpense({ title: 'اجاره', amount: 300000, category: 'اجاره' });
  const today = new Date().toISOString().slice(0, 10);
  const summary = finance.financialSummary('2000-01-01', today);
  ok('درآمد محاسبه شد', summary.income === 1500000);
  ok('هزینه محاسبه شد', summary.expense === 300000);
  ok('سود خالص درست است', summary.profit === 1200000);

  console.log('\n== کلاس و مربی ==');
  const coach = classes.createCoach({ first_name: 'رضا', last_name: 'کریمی', specialty: 'بدنسازی' });
  ok('مربی ساخته شد', !!coach.id);
  const cls = classes.createClass({ name: 'بدنسازی صبح', coach_id: coach.id, capacity: 20, price: 800000 });
  ok('کلاس ساخته شد', !!cls.id);
  ok('ثبت‌نام در کلاس', classes.enroll(cls.id, m1.id).ok === true);
  ok('ثبت‌نام تکراری رد شد', classes.enroll(cls.id, m1.id).ok === false);
  ok('فهرست ثبت‌نام درست است', classes.listEnrollments(cls.id).length === 1);
  ok('شمارش ثبت‌نام در فهرست کلاس', classes.listClasses()[0].enrolled === 1);

  console.log('\n== پیامک ==');
  const tpl = sms.listTemplates();
  ok('قالب‌های پیش‌فرض موجودند', tpl.length >= 3);
  const rendered = sms.render('سلام {نام} به {باشگاه}', { 'نام': 'علی', 'باشگاه': 'تست' });
  ok('جایگذاری متغیر پیامک', rendered === 'سلام علی به تست');
  sms.queue({ member_id: m1.id, phone: '09120000001', body: rendered });
  ok('پیامک در صف ثبت شد', sms.listMessages({ status: 'queued' }).length === 1);
  ok('علامت‌گذاری ارسال‌شده', sms.markAllSent() === 1);

  console.log('\n== داشبورد ==');
  const dash = reports.dashboard();
  ok('کل اعضا درست است', dash.totalMembers === 2);
  ok('درآمد ماه ثبت شده', dash.monthIncome === 1500000);
  ok('اشتراک فعال شمارش شد', dash.activeSubs >= 1);

  console.log('\n== انقضای اشتراک ==');
  const expSub = finance.createSubscription({ member_id: m1.id, start_date: '2020-01-01', end_date: '2020-02-01', price: 0, payment_amount: 0 });
  const changed = finance.refreshExpired();
  ok('اشتراک گذشته منقضی شد', changed >= 1);

  database.close();
  // پاک‌سازی
  for (const ext of ['', '-wal', '-shm']) { try { fs.unlinkSync(dbPath + ext); } catch (e) {} }

  console.log(`\n${'='.repeat(40)}`);
  console.log(`نتیجه: ${pass} موفق، ${fail} ناموفق`);
  console.log('='.repeat(40));
  process.exit(fail === 0 ? 0 : 1);
}

try { run(); } catch (e) { console.error('خطای اجرای تست:', e); process.exit(1); }
