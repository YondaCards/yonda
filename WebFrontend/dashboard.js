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
  var head = '<div style="display:flex;justify-content:space-between;align-items:flex-start;">' + dashLabel('Счета') +
    '<a href="recon.html?v=' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : 1) + '" style="font-size:13px;font-weight:700;color:' + ACCENT + ';text-decoration:none;margin-top:-2px;">Сверить ›</a></div>';
  return dashCard(head + rows +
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

var flowSelected = null;

function dashFlowRows(data, days) {
  var rows = [];
  for (var i = days - 1; i >= 0; i--) {
    var date = isoShift(data.today.date, -i);
    var t = sumPnl(data.pnlDays, date, date);
    rows.push({ date: date, income: t.revenue, expense: t.expense, profit: t.profit });
  }
  return rows;
}

function dashFlowDetail(r) {
  var wd = WEEKDAYS[isoToDate(r.date).getUTCDay()];
  return '<b style="color:oklch(0.2 0.01 250);">' + wd.charAt(0).toUpperCase() + wd.slice(1) + ', ' + dayMonth(r.date) + '</b>: доход ' + dashMoney(r.income) +
    ' · расход ' + dashMoney(r.expense) + ' · прибыль <b style="color:' + (r.profit < 0 ? RED : GREEN) + ';">' + dashMoney(r.profit) + '</b>';
}

// Один столбик на день — прибыль дня: зелёный вверх от нуля, красный вниз.
// Нажатие на день показывает доход и расход строкой под графиком.
function dashFlowHtml(data, days) {
  var rows = dashFlowRows(data, days);
  var maxUp = 0, maxDown = 0;
  rows.forEach(function (r) { maxUp = Math.max(maxUp, r.profit); maxDown = Math.max(maxDown, -r.profit); });
  var CHART = 140;
  var range = Math.max(maxUp + maxDown, 1);
  var upH = maxDown === 0 ? CHART : Math.round(CHART * maxUp / range);
  var downH = CHART - upH;
  if (flowSelected === null || flowSelected >= rows.length) flowSelected = rows.length - 1;
  var bars = rows.map(function (r, i) {
    var isToday = i === rows.length - 1;
    var sel = i === flowSelected;
    var h = r.profit ? Math.max(3, Math.round(CHART * Math.abs(r.profit) / range)) : 0;
    var color = r.profit < 0 ? RED : GREEN;
    return '<button type="button" data-flow-day="' + i + '" aria-label="' + r.date + '" style="flex:1;min-width:0;border:none;padding:4px 0 2px;border-radius:6px;background:' + (sel ? 'oklch(0.95 0.01 220)' : 'transparent') + ';display:flex;flex-direction:column;align-items:center;">' +
      '<div style="height:' + upH + 'px;width:100%;display:flex;align-items:flex-end;justify-content:center;">' + (r.profit > 0 ? '<div style="width:62%;max-width:14px;height:' + h + 'px;background:' + color + ';border-radius:3px 3px 0 0;"></div>' : '') + '</div>' +
      '<div style="height:1px;width:100%;background:oklch(0.82 0.005 250);"></div>' +
      '<div style="height:' + downH + 'px;width:100%;display:flex;align-items:flex-start;justify-content:center;">' + (r.profit < 0 ? '<div style="width:62%;max-width:14px;height:' + h + 'px;background:' + color + ';border-radius:0 0 3px 3px;"></div>' : '') + '</div>' +
      '<div style="font-size:10px;margin-top:4px;color:' + (sel || isToday ? ACCENT : MUTED) + ';font-weight:' + (sel || isToday ? 800 : 500) + ';">' + Number(r.date.slice(8, 10)) + '</div></button>';
  }).join('');
  var total = sumPnl(data.pnlDays, rows[0].date, data.today.date);
  return dashCard(dashLabel('Прибыль по дням · ' + days + ' дней') +
    '<div style="display:flex;gap:1px;">' + bars + '</div>' +
    '<div id="flow-detail" style="font-size:12.5px;color:' + MUTED + ';margin-top:8px;min-height:36px;line-height:1.45;">' + dashFlowDetail(rows[flowSelected]) + '</div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px;color:' + MUTED + ';margin-top:8px;padding-top:8px;border-top:1px solid oklch(0.93 0.005 250);">' +
      '<span>За ' + days + ' дней: доход ' + dashMoney(total.revenue) + '</span><span>расход ' + dashMoney(total.expense) + '</span>' +
      '<span>прибыль <b style="color:' + (total.profit < 0 ? RED : GREEN) + ';">' + dashMoney(total.profit) + '</b></span></div>');
}

function bindFlow(el, data, days) {
  var rows = dashFlowRows(data, days);
  el.querySelectorAll('[data-flow-day]').forEach(function (b) {
    b.onclick = function () {
      flowSelected = Number(b.getAttribute('data-flow-day'));
      el.querySelectorAll('[data-flow-day]').forEach(function (o) {
        var on = o === b, isToday = Number(o.getAttribute('data-flow-day')) === rows.length - 1;
        o.style.background = on ? 'oklch(0.95 0.01 220)' : 'transparent';
        var lbl = o.lastElementChild;
        lbl.style.color = on || isToday ? ACCENT : MUTED;
        lbl.style.fontWeight = on || isToday ? 800 : 500;
      });
      el.querySelector('#flow-detail').innerHTML = dashFlowDetail(rows[flowSelected]);
    };
  });
}

function renderDashboardInto(el, data, note) {
  el.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;">' +
    (note ? '<div style="font-size:12px;color:' + MUTED + ';">' + note + '</div>' : '') +
    dashPnlHtml(data) + dashAccountsHtml(data.accounts) +
    (data.pnlDays ? dashFlowHtml(data, 14) : dashSalesHtml(data.daily, data.period)) + '</div>';
  bindPnl(el, data);
  if (data.pnlDays) bindFlow(el, data, 14);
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
