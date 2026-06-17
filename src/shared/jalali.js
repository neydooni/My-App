/**
 * تبدیل تاریخ میلادی/شمسی - الگوریتم jalaali (قابل استفاده در Node و مرورگر).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Jalali = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function div(a, b) { return ~~(a / b); }

  function jalCal(jy) {
    const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210,
      1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
    let bl = breaks.length, gy = jy + 621, leapJ = -14, jp = breaks[0], jm, jump, leap, n, i;
    for (i = 1; i < bl; i += 1) {
      jm = breaks[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div((jump % 33), 4);
      jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div((n % 33) + 3, 4);
    if ((jump % 33) === 4 && jump - n === 4) leapJ += 1;
    const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    const march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = (((n + 1) % 33) - 1) % 4;
    if (leap === -1) leap = 4;
    return { leap, gy, march };
  }

  function g2d(gy, gm, gd) {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
      div(153 * ((gm + 9) % 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }

  function d2g(jdn) {
    let j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div((j % 1461), 4) * 5 + 308;
    const gd = div((i % 153), 5) + 1;
    const gm = ((div(i, 153) % 12) + 1);
    const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy, gm, gd };
  }

  function toJalali(gy, gm, gd) {
    return d2j(g2d(gy, gm, gd));
  }

  function d2j(jdn) {
    const gy = d2g(jdn).gy;
    let jy = gy - 621;
    const r = jalCal(jy);
    const jdn1f = g2d(gy, 3, r.march);
    let jd, jm, k;
    k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) {
        jm = 1 + div(k, 31);
        jd = (k % 31) + 1;
        return { jy, jm, jd };
      } else {
        k -= 186;
      }
    } else {
      jy -= 1;
      k += 179;
      if (r.leap === 1) k += 1;
    }
    jm = 7 + div(k, 30);
    jd = (k % 30) + 1;
    return { jy, jm, jd };
  }

  function j2d(jy, jm, jd) {
    const r = jalCal(jy);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }

  function toGregorian(jy, jm, jd) {
    return d2g(j2d(jy, jm, jd));
  }

  const WEEKDAYS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  // ورودی: رشته ISO یا شیء Date میلادی. خروجی: 1403/01/05
  function formatDate(input) {
    if (!input) return '';
    const d = (input instanceof Date) ? input : new Date(input);
    if (isNaN(d.getTime())) return String(input);
    const j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return `${j.jy}/${pad(j.jm)}/${pad(j.jd)}`;
  }

  function formatDateTime(input) {
    if (!input) return '';
    const d = (input instanceof Date) ? input : new Date(input.replace(' ', 'T'));
    if (isNaN(d.getTime())) return String(input);
    const j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return `${j.jy}/${pad(j.jm)}/${pad(j.jd)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatTime(input) {
    if (!input) return '';
    const d = (input instanceof Date) ? input : new Date(input.replace(' ', 'T'));
    if (isNaN(d.getTime())) return String(input);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function longDate(input) {
    if (!input) return '';
    const d = (input instanceof Date) ? input : new Date(input);
    if (isNaN(d.getTime())) return String(input);
    const j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return `${WEEKDAYS[d.getDay()]} ${j.jd} ${MONTHS[j.jm - 1]} ${j.jy}`;
  }

  // رشته شمسی 1403/01/05 -> رشته میلادی ISO YYYY-MM-DD
  function jalaliToISO(str) {
    if (!str) return null;
    const m = String(str).trim().replace(/-/g, '/').match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
    if (!m) return null;
    const g = toGregorian(+m[1], +m[2], +m[3]);
    return `${g.gy}-${pad(g.gm)}-${pad(g.gd)}`;
  }

  // امروز به شمسی
  function todayJalali() {
    return formatDate(new Date());
  }

  return {
    toJalali, toGregorian, formatDate, formatDateTime, formatTime,
    longDate, jalaliToISO, todayJalali, MONTHS, WEEKDAYS
  };
});
