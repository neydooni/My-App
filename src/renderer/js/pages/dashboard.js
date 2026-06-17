'use strict';
window.Pages = window.Pages || {};

Pages.dashboard = {
  title: 'داشبورد',
  async render(root) {
    root.innerHTML = '<div class="spinner"></div>';
    const [d, expiring, birthdays] = await Promise.all([
      callApi('reports:dashboard'),
      callApi('subs:expiring', 7),
      callApi('reports:birthdays')
    ]);

    const card = (label, value, ic, cls = '') => `
      <div class="stat ${cls}">
        <span class="ic">${ic}</span>
        <span class="label">${label}</span>
        <span class="value fa-num">${value}</span>
      </div>`;

    const maxAtt = Math.max(1, ...d.attendanceTrend.map((x) => x.c));
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(); dt.setDate(dt.getDate() - i);
      const iso = dt.toISOString().slice(0, 10);
      const found = d.attendanceTrend.find((x) => x.date === iso);
      days.push({ iso, c: found ? found.c : 0, label: Jalali.WEEKDAYS[dt.getDay()].slice(0, 3) });
    }
    const attBars = days.map((x) => `
      <div class="bar" style="height:${(x.c / maxAtt) * 100}%">
        <span class="fa-num">${fa(x.c)}</span><small>${x.label}</small>
      </div>`).join('');

    const maxInc = Math.max(1, ...d.incomeTrend.map((x) => x.total));
    const incBars = d.incomeTrend.map((x) => `
      <div class="bar" style="height:${(x.total / maxInc) * 100}%" title="${money(x.total)}">
        <small>${fa(x.ym.replace('-', '/'))}</small>
      </div>`).join('') || '<div class="text-muted">داده‌ای نیست</div>';

    root.innerHTML = `
      <div class="cards">
        ${card('اعضای فعال', fa(d.activeMembers), '👥')}
        ${card('کل اعضا', fa(d.totalMembers), '🪪')}
        ${card('اشتراک‌های فعال', fa(d.activeSubs), '🎫', 'cyan')}
        ${card('حضور امروز', fa(d.todayAttendance), '✅', 'green')}
        ${card('حاضران در باشگاه', fa(d.insideNow), '🏋️', 'amber')}
        ${card('عضو جدید این ماه', fa(d.newMembersMonth), '➕')}
        ${card('درآمد امروز', money(d.todayIncome), '💵', 'green')}
        ${card('درآمد این ماه', money(d.monthIncome), '📈', 'green')}
        ${card('هزینه این ماه', money(d.monthExpense), '📉', 'red')}
        ${card('سود خالص ماه', money(d.monthProfit), '💰', d.monthProfit >= 0 ? 'green' : 'red')}
        ${card('اشتراک‌های رو به انقضا', fa(d.expiringSoon), '⏰', 'amber')}
      </div>

      <div class="grid2">
        <div class="panel">
          <h3>📊 روند حضور (۷ روز اخیر)</h3>
          <div class="mini-chart">${attBars}</div>
        </div>
        <div class="panel">
          <h3>📈 روند درآمد (۶ ماه اخیر)</h3>
          <div class="mini-chart">${incBars}</div>
        </div>
      </div>

      <div class="grid2">
        <div class="panel">
          <h3>⏰ اشتراک‌های رو به انقضا (۷ روز آینده)</h3>
          <div id="exp-list"></div>
        </div>
        <div class="panel">
          <h3>🎂 تولدهای امروز</h3>
          <div id="bday-list"></div>
        </div>
      </div>`;

    const expList = $('#exp-list', root);
    if (!expiring.length) {
      expList.innerHTML = '<div class="empty"><span class="ic">🎉</span>اشتراکی در حال انقضا نیست</div>';
    } else {
      expList.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>عضو</th><th>کد</th><th>تاریخ انقضا</th><th>تلفن</th><th></th></tr></thead>
        <tbody>${expiring.map((s) => `
          <tr><td>${esc(s.first_name)} ${esc(s.last_name)}</td>
          <td class="fa-num">${fa(s.code)}</td>
          <td class="fa-num">${jDate(s.end_date)}</td>
          <td class="fa-num">${fa(s.phone || '-')}</td>
          <td><button class="btn sm" data-sms="${s.member_id}" data-name="${esc(s.first_name)}" data-phone="${esc(s.phone || '')}" data-end="${esc(s.end_date)}">📱 یادآوری</button></td></tr>`).join('')}
        </tbody></table></div>`;
      $$('[data-sms]', expList).forEach((b) => {
        b.onclick = async () => {
          try {
            const tpls = await callApi('sms:templates');
            const tpl = tpls.find((t) => t.name.includes('انقضا')) || tpls[0];
            const body = await callApi('sms:render', tpl.body, {
              'نام': b.dataset.name, 'باشگاه': App.settings.club_name || 'باشگاه',
              'انقضا': jDate(b.dataset.end)
            });
            await callApi('sms:queue', { member_id: +b.dataset.sms, phone: b.dataset.phone, body, type: 'expiry' });
            toast('پیامک یادآوری در صف ارسال قرار گرفت');
          } catch (e) { showError(e); }
        };
      });
    }

    const bdayList = $('#bday-list', root);
    if (!birthdays.length) {
      bdayList.innerHTML = '<div class="empty"><span class="ic">🎈</span>امروز تولدی نیست</div>';
    } else {
      bdayList.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>عضو</th><th>کد</th><th>تلفن</th></tr></thead>
        <tbody>${birthdays.map((m) => `<tr><td>🎂 ${esc(m.first_name)} ${esc(m.last_name)}</td>
          <td class="fa-num">${fa(m.code)}</td><td class="fa-num">${fa(m.phone || '-')}</td></tr>`).join('')}</tbody>
      </table></div>`;
    }
  }
};
