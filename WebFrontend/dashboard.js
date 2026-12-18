// Дашборд на главной: P&L за сегодня, счета, продажи по дням (GET getDashboard).
// Последний ответ хранится в телефоне: показываем его сразу, пока грузится свежий.
var DASHBOARD_CACHE_KEY = 'yonda_dashboard_v1';
var MUTED = 'oklch(0.55 0.01 250)';
var ACCENT = 'oklch(0.45 0.14 220)';

function dashMoney(n) {
  var v = Math.round(Number(n) || 0);
  return (v < 0 ? '−' : '') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function dashShort(n) {
  var v = Number(n) || 0;
  if (v >= 1000000) return (Math.round(v / 100000) / 10) + ' млн';
  if (v >= 1000) return Math.round(v / 1000) + 'к';
  return String(Math.round(v));
}

function dashEsc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function dashCard(inner) {
  return '<div style="border:1.5px solid oklch(0.92 0.005 250);border-radius:14px;background:#fff;padding:16px;">' + inner + '</div>';
}

function dashLabel(text) {
  return '<div style="font-size:12px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:' + MUTED + ';margin-bottom:10px;">' + text + '</div>';
}

// --- Период P&L: день / неделя (пн–вс) / месяц, offset — сколько периодов назад.
var MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
var MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
var WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
var pnlView = { mode: 'day', offset: 0 };

function isoToDate(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
function dateToIso(d) { return d.toISOString().slice(0, 10); }
function isoShift(iso, days) { var d = isoToDate(iso); d.setUTCDate(d.getUTCDate() + days); return dateToIso(d); }
function dayMonth(iso) { var d = isoToDate(iso); return d.getUTCDate() + ' ' + MONTHS_GEN[d.getUTCMonth()]; }

function periodRange(mode, offset, today) {
  if (mode === 'week') {
    var dow = (isoToDate(today).getUTCDay() + 6) % 7;
    var from = isoShift(today, -dow - 7 * offset), to = isoShift(from, 6);
    var span = isoToDate(from).getUTCMonth() === isoToDate(to).getUTCMonth()
      ? isoToDate(from).getUTCDate() + '–' + dayMonth(to) : dayMonth(from) + ' – ' + dayMonth(to);
    return { from: from, to: to, label: offset === 0 ? 'Эта неделя' : offset === 1 ? 'Прошлая неделя' : span, sub: span };
  }
  if (mode === 'month') {
    var t = isoToDate(today);
    var first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - offset, 1));
    var last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    var name = MONTHS[first.getUTCMonth()];
    name = name.charAt(0).toUpperCase() + name.slice(1) + ' ' + first.getUTCFullYear();
    return { from: dateToIso(first), to: dateToIso(last), label: offset === 0 ? 'Этот месяц' : name, sub: name };
  }
  var day = isoShift(today, -offset);
  var wd = WEEKDAYS[isoToDate(day).getUTCDay()];
  var sub = wd.charAt(0).toUpperCase() + wd.slice(1) + ', ' + dayMonth(day);
  return { from: day, to: day, label: offset === 0 ? 'Сегодня' : offset === 1 ? 'Вчера' : sub, sub: sub };
}

function sumPnl(pnlDays, from, to) {
  var r = { sales: 0, income: 0, expense: 0, qty: 0 };
  (pnlDays || []).forEach(function (d) {
    if (d.date < from || d.date > to) return;
    r.sales += d.sales; r.income += d.income; r.expense += d.expense; r.qty += d.qty;
  });
  r.revenue = r.sales + r.income;
  r.profit = r.revenue - r.expense;
  return r;
}

function dashPnlHtml(data) {
  var today = data.today.date;
  var range = periodRange(pnlView.mode, pnlView.offset, today);
  var t = data.pnlDays ? sumPnl(data.pnlDays, range.from, range.to)
    : { sales: data.today.sales, income: data.today.income, revenue: data.today.revenue, expense: data.today.expense, profit: data.today.profit, qty: data.today.salesQty };
  var earliest = data.pnlDays && data.pnlDays.length ? data.pnlDays[0].date : today;
  var canBack = !!data.pnlDays && range.from > earliest;
  var canFwd = pnlView.offset > 0;
  var seg = [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц']].map(function (m) {
    var on = pnlView.mode === m[0];
    return '<button type="button" data-pnl-mode="' + m[0] + '" style="flex:1;border:none;padding:7px 0;border-radius:8px;font-size:13px;font-weight:' + (on ? 800 : 600) + ';' +
      'background:' + (on ? '#fff' : 'transparent') + ';color:' + (on ? 'oklch(0.2 0.01 250)' : MUTED) + ';' + (on ? 'box-shadow:0 0 0 1px oklch(0.9 0.005 250);' : '') + '">' + m[1] + '</button>';
  }).join('');
  function arrow(dir, enabled) {
    return '<button type="button" data-pnl-step="' + dir + '" aria-label="' + (dir < 0 ? 'Раньше' : 'Позже') + '"' + (enabled ? '' : ' disabled') +
      ' style="width:36px;height:36px;border-radius:9px;border:1px solid oklch(0.9 0.005 250);background:#fff;font-size:18px;line-height:1;color:' + (enabled ? 'oklch(0.2 0.01 250)' : 'oklch(0.85 0.005 250)') + ';">' + (dir < 0 ? '‹' : '›') + '</button>';
  }
  return dashCard(
    '<div style="display:flex;gap:4px;padding:3px;border-radius:10px;background:oklch(0.96 0.003 250);margin-bottom:12px;">' + seg + '</div>' +
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">' + arrow(-1, canBack) +
      '<div style="flex:1;text-align:center;"><div style="font-size:15px;font-weight:800;">' + dashEsc(range.label) + '</div>' +
      (range.sub !== range.label ? '<div style="font-size:12px;color:' + MUTED + ';">' + dashEsc(range.sub) + '</div>' : '') + '</div>' +
      arrow(1, canFwd) + '</div>' +
    dashTodayBody(t));
}

function bindPnl(el, data) {
  el.querySelectorAll('[data-pnl-mode]').forEach(function (b) {
    b.onclick = function () { pnlView = { mode: b.getAttribute('data-pnl-mode'), offset: 0 }; renderDashboardInto(el, data, ''); };
  });
  el.querySelectorAll('[data-pnl-step]').forEach(function (b) {
    b.onclick = function () {
      if (b.disabled) return;
      pnlView.offset = Math.max(0, pnlView.offset - Number(b.getAttribute('data-pnl-step')));
      renderDashboardInto(el, data, '');
    };
  });
}

function dashTodayBody(t) {
  var profitColor = t.profit < 0 ? 'oklch(0.55 0.18 25)' : 'oklch(0.5 0.14 150)';
  function cell(label, value, color) {
    return '<div style="flex:1;min-width:0;"><div style="font-size:12px;color:' + MUTED + ';">' + label + '</div>' +
      '<div style="font-size:17px;font-weight:800;' + (color ? 'color:' + color + ';' : '') + 'white-space:nowrap;">' + dashMoney(value) + '</div></div>';
  }
  return '<div style="display:flex;gap:10px;">' + cell('Выручка', t.revenue) + cell('Расходы', t.expense) + cell('Прибыль', t.profit, profitColor) + '</div>' +
    '<div style="font-size:12.5px;color:' + MUTED + ';margin-top:10px;">Продано ' + dashEsc(t.qty) + ' шт на ' + dashMoney(t.sales) +
    (t.income ? ' · прочие доходы ' + dashMoney(t.income) : '') + '</div>';
}

function dashAccountsHtml(a) {
  var rows = a.list.map(function (acc) {
    return '<div style="display:flex;justify-content:space-between;padding:7px 0;font-size:14px;"><span>' + dashEsc(acc.name) + '</span>' +
      '<span style="font-weight:700;">' + dashMoney(acc.balance) + '</span></div>';
  }).join('');
  return dashCard(dashLabel('Счета') + rows +
    '<div style="display:flex;justify-content:space-between;padding-top:9px;margin-top:4px;border-top:1px solid oklch(0.93 0.004 250);font-size:15px;font-weight:800;">' +
    '<span>Итого</span><span>' + dashMoney(a.total) + '</span></div>');
}

function dashSalesHtml(daily, period) {
  var max = Math.max.apply(null, daily.map(function (d) { return d.sales; }).concat([1]));
  var bars = daily.map(function (d, i) {
    var isToday = i === daily.length - 1;
    var h = d.sales > 0 ? Math.max(3, Math.round(d.sales / max * 100)) : 0;
    var day = Number(d.date.slice(8, 10));
    return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:100%;">' +
      '<div style="font-size:9px;color:' + MUTED + ';white-space:nowrap;">' + (d.sales ? dashShort(d.sales) : '') + '</div>' +
      '<div title="' + d.date + ': ' + dashMoney(d.sales) + '" style="width:100%;max-width:18px;height:' + h + '%;border-radius:4px 4px 0 0;background:' +
        (isToday ? ACCENT : 'oklch(0.82 0.05 220)') + ';"></div>' +
      '<div style="font-size:10px;color:' + (isToday ? ACCENT : MUTED) + ';font-weight:' + (isToday ? 800 : 500) + ';">' + day + '</div></div>';
  }).join('');
  var diff = '';
  if (period.prevSales > 0) {
    var pct = Math.round((period.sales - period.prevSales) / period.prevSales * 100);
    diff = ' · <span style="color:' + (pct >= 0 ? 'oklch(0.5 0.14 150)' : 'oklch(0.55 0.18 25)') + ';font-weight:700;">' + (pct >= 0 ? '+' : '−') + Math.abs(pct) + '%</span> к прошлым ' + daily.length + ' дням';
  }
  return dashCard(dashLabel('Продажи за ' + daily.length + ' дней') +
    '<div style="display:flex;gap:3px;align-items:flex-end;height:130px;">' + bars + '</div>' +
    '<div style="font-size:12.5px;color:' + MUTED + ';margin-top:10px;">' + dashMoney(period.sales) + ' · ' + dashEsc(period.qty) + ' шт' + diff + '</div>');
}

// Доходы (Продажа + Доход) и расходы по дням: зелёный и красный столбик, над ними прибыль дня.
var GREEN = 'oklch(0.62 0.15 150)';
var RED = 'oklch(0.62 0.18 25)';

function dashSigned(n) {
  if (!n) return '0';
  return (n > 0 ? '+' : '−') + dashShort(Math.abs(n));
}

function dashFlowHtml(data, days) {
  var today = data.today.date;
  var rows = [];
  for (var i = days - 1; i >= 0; i--) {
    var date = isoShift(today, -i);
    var t = sumPnl(data.pnlDays, date, date);
    rows.push({ date: date, income: t.revenue, expense: t.expense, profit: t.profit });
  }
  var maxInc = 0, maxExp = 0;
  rows.forEach(function (r) { maxInc = Math.max(maxInc, r.income); maxExp = Math.max(maxExp, r.expense); });
  var scale = Math.max(maxInc + maxExp, 1);
  var CHART = 150;
  var upH = Math.round(CHART * maxInc / scale), downH = CHART - upH;
  var total = sumPnl(data.pnlDays, rows[0].date, today);
  var bars = rows.map(function (r, i) {
    var isToday = i === rows.length - 1;
    var hi = r.income > 0 ? Math.max(2, Math.round(CHART * r.income / scale)) : 0;
    var he = r.expense > 0 ? Math.max(2, Math.round(CHART * r.expense / scale)) : 0;
    var active = r.income || r.expense;
    return '<div style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;">' +
      '<div style="height:24px;position:relative;width:100%;"><div style="position:absolute;left:50%;transform:translateX(-50%);top:' + (i % 2 ? 12 : 0) + 'px;font-size:9.5px;font-weight:700;white-space:nowrap;color:' + (r.profit < 0 ? RED : GREEN) + ';">' + (active ? dashSigned(r.profit) : '') + '</div></div>' +
      '<div title="' + r.date + ': доход ' + dashMoney(r.income) + ', расход ' + dashMoney(r.expense) + ', прибыль ' + dashMoney(r.profit) + '" style="width:100%;display:flex;flex-direction:column;align-items:center;">' +
        '<div style="height:' + upH + 'px;width:100%;display:flex;align-items:flex-end;justify-content:center;"><div style="width:70%;max-width:14px;height:' + hi + 'px;background:' + GREEN + ';border-radius:3px 3px 0 0;"></div></div>' +
        '<div style="height:1px;width:100%;background:oklch(0.85 0.005 250);"></div>' +
        '<div style="height:' + downH + 'px;width:100%;display:flex;align-items:flex-start;justify-content:center;"><div style="width:70%;max-width:14px;height:' + he + 'px;background:' + RED + ';border-radius:0 0 3px 3px;"></div></div>' +
      '</div>' +
      '<div style="font-size:10px;margin-top:4px;color:' + (isToday ? ACCENT : MUTED) + ';font-weight:' + (isToday ? 800 : 500) + ';">' + Number(r.date.slice(8, 10)) + '</div></div>';
  }).join('');
  function legend(color, label, value) {
    return '<span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:9px;height:9px;border-radius:2px;background:' + color + ';"></span>' + label + ' ' + dashMoney(value) + '</span>';
  }
  return dashCard(dashLabel('Доходы и расходы за ' + days + ' дней') +
    '<div style="display:flex;gap:2px;">' + bars + '</div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12.5px;color:' + MUTED + ';margin-top:10px;">' +
      legend(GREEN, 'Доход', total.revenue) + legend(RED, 'Расход', total.expense) +
      '<span>Прибыль <b style="color:' + (total.profit < 0 ? RED : GREEN) + ';">' + dashMoney(total.profit) + '</b></span></div>');
}

function renderDashboardInto(el, data, note) {
  el.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;">' +
    (note ? '<div style="font-size:12px;color:' + MUTED + ';">' + note + '</div>' : '') +
    dashPnlHtml(data) + dashAccountsHtml(data.accounts) +
    (data.pnlDays ? dashFlowHtml(data, 14) : dashSalesHtml(data.daily, data.period)) + '</div>';
  bindPnl(el, data);
}

function loadDashboard(el) {
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(DASHBOARD_CACHE_KEY) || 'null'); } catch (e) {}
  if (cached && cached.data) renderDashboardInto(el, cached.data, 'Обновляем… (данные на ' + cached.at + ')');
  else el.innerHTML = '<div class="spinner">Загружаем показатели…</div>';
  apiGet('getDashboard').then(function (data) {
    var at = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    try { localStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify({ at: at, data: data })); } catch (e) {}
    renderDashboardInto(el, data, '');
  }).catch(function (err) {
    var msg = 'Не удалось загрузить показатели: ' + dashEsc(err && err.message ? err.message : err);
    if (cached && cached.data) renderDashboardInto(el, cached.data, msg + ' Показаны данные на ' + cached.at + '.');
    else el.innerHTML = '<div style="font-size:13px;color:oklch(0.55 0.18 25);">' + msg + '</div>';
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { periodRange: periodRange, sumPnl: sumPnl };
}
