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

// Свой период: from/to — 'YYYY-MM-DD' включительно; перепутанные даты меняются местами.
function customRange(from, to, today) {
  if (from > to) { var x = from; from = to; to = x; }
  var year = today.slice(0, 4);
  function d(iso) { return dayMonth(iso) + (iso.slice(0, 4) !== year ? ' ' + iso.slice(0, 4) : ''); }
  var label = from === to ? d(from) : d(from) + ' – ' + d(to);
  return { from: from, to: to, label: label, sub: label };
}

function currentRange(today) {
  return pnlView.mode === 'custom' ? customRange(pnlView.from, pnlView.to, today) : periodRange(pnlView.mode, pnlView.offset, today);
}

function sumPnl(pnlDays, from, to) {
  var r = { sales: 0, income: 0, expense: 0, qty: 0, checks: 0, items: {} };
  (pnlDays || []).forEach(function (d) {
    if (d.date < from || d.date > to) return;
    r.sales += d.sales; r.income += d.income; r.expense += d.expense; r.qty += d.qty; r.checks += d.checks || 0;
    Object.keys(d.items || {}).forEach(function (k) { r.items[k] = (r.items[k] || 0) + d.items[k]; });
  });
  r.revenue = r.sales + r.income;
  r.profit = r.revenue - r.expense;
  return r;
}

function dashPnlHtml(data) {
  var today = data.today.date;
  var range = currentRange(today);
  var t = data.pnlDays ? sumPnl(data.pnlDays, range.from, range.to)
    : { sales: data.today.sales, income: data.today.income, revenue: data.today.revenue, expense: data.today.expense, profit: data.today.profit, qty: data.today.salesQty };
  var earliest = data.pnlDays && data.pnlDays.length ? data.pnlDays[0].date : today;
  var canBack = !!data.pnlDays && range.from > earliest;
  var canFwd = pnlView.offset > 0;
  var seg = [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц'], ['custom', 'Период']].map(function (m) {
    var on = pnlView.mode === m[0];
    return '<button type="button" data-pnl-mode="' + m[0] + '" style="flex:1;border:none;padding:7px 0;border-radius:8px;font-size:13px;font-weight:' + (on ? 800 : 600) + ';' +
      'background:' + (on ? '#fff' : 'transparent') + ';color:' + (on ? 'oklch(0.2 0.01 250)' : MUTED) + ';' + (on ? 'box-shadow:0 0 0 1px oklch(0.9 0.005 250);' : '') + '">' + m[1] + '</button>';
  }).join('');
  function arrow(dir, enabled) {
    return '<button type="button" data-pnl-step="' + dir + '" aria-label="' + (dir < 0 ? 'Раньше' : 'Позже') + '"' + (enabled ? '' : ' disabled') +
      ' style="width:36px;height:36px;border-radius:9px;border:1px solid oklch(0.9 0.005 250);background:#fff;font-size:18px;line-height:1;color:' + (enabled ? 'oklch(0.2 0.01 250)' : 'oklch(0.85 0.005 250)') + ';">' + (dir < 0 ? '‹' : '›') + '</button>';
  }
  var dateCss = 'flex:1;min-width:0;height:38px;border-radius:9px;border:1px solid oklch(0.9 0.005 250);background:#fff;padding:0 8px;font-size:14px;font-family:inherit;color:oklch(0.2 0.01 250);';
  var nav = pnlView.mode === 'custom'
    ? '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:13px;color:' + MUTED + ';">с' +
        '<input type="date" data-pnl-date="from" value="' + range.from + '" min="' + earliest + '" max="' + today + '" style="' + dateCss + '">по' +
        '<input type="date" data-pnl-date="to" value="' + range.to + '" min="' + earliest + '" max="' + today + '" style="' + dateCss + '"></div>' +
      '<div style="font-size:12.5px;color:' + MUTED + ';text-align:center;margin-bottom:12px;">' + dashEsc(range.label) + '</div>'
    : '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">' + arrow(-1, canBack) +
      '<div style="flex:1;text-align:center;"><div style="font-size:15px;font-weight:800;">' + dashEsc(range.label) + '</div>' +
      (range.sub !== range.label ? '<div style="font-size:12px;color:' + MUTED + ';">' + dashEsc(range.sub) + '</div>' : '') + '</div>' +
      arrow(1, canFwd) + '</div>';
  return dashCard(
    '<div style="display:flex;gap:4px;padding:3px;border-radius:10px;background:oklch(0.96 0.003 250);margin-bottom:12px;">' + seg + '</div>' + nav +
    dashTodayBody(t));
}

function bindPnl(el, data) {
  el.querySelectorAll('[data-pnl-mode]').forEach(function (b) {
    b.onclick = function () {
      var mode = b.getAttribute('data-pnl-mode');
      if (mode === 'custom') {
        // Начало — текущий выбор (если это не «сегодня»), иначе с 1-го числа месяца.
        var cur = currentRange(data.today.date);
        var from = cur.from === cur.to ? data.today.date.slice(0, 8) + '01' : cur.from;
        pnlView = { mode: 'custom', offset: 0, from: from, to: cur.to };
      } else pnlView = { mode: mode, offset: 0 };
      renderDashboardInto(el, data, '');
    };
  });
  el.querySelectorAll('[data-pnl-date]').forEach(function (inp) {
    inp.onchange = function () {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(inp.value)) return;
      pnlView[inp.getAttribute('data-pnl-date')] = inp.value;
      if (pnlView.from > pnlView.to) { var x = pnlView.from; pnlView.from = pnlView.to; pnlView.to = x; }
      renderDashboardInto(el, data, '');
    };
  });
  el.querySelectorAll('[data-pnl-step]').forEach(function (b) {
    b.onclick = function () {
      if (b.disabled) return;
      pnlView.offset = Math.max(0, pnlView.offset - Number(b.getAttribute('data-pnl-step')));
      renderDashboardInto(el, data, '');
    };
  });
}

// Доходы / Расходы / Прибыль — нажимаются: открывают список операций за период.
function dashTodayBody(t) {
  var profitColor = t.profit < 0 ? 'oklch(0.55 0.18 25)' : 'oklch(0.5 0.14 150)';
  function tile(kind, label, value, color) {
    return '<button type="button" data-ops="' + kind + '" style="flex:1;min-width:0;border:none;background:oklch(0.965 0.004 250);border-radius:12px;padding:10px 9px;text-align:left;font-family:inherit;color:inherit;">' +
      '<div style="display:flex;justify-content:space-between;font-size:11.5px;color:' + MUTED + ';"><span>' + label + '</span><span>›</span></div>' +
      '<div style="font-size:15px;font-weight:800;margin-top:3px;white-space:nowrap;' + (color ? 'color:' + color + ';' : '') + '">' + dashMoney(value) + '</div></button>';
  }
  var parts = [];
  if (t.checks) parts.push(t.checks + ' ' + plural(t.checks, 'чек', 'чека', 'чеков') + (t.qty ? ' · ' + t.qty + ' шт' : ''));
  if (t.sales) parts.push('продажи ' + dashMoney(t.sales));
  if (t.income) parts.push('прочие доходы ' + dashMoney(t.income));
  return '<div style="display:flex;gap:6px;">' + tile('inc', 'Доходы', t.revenue) + tile('exp', 'Расходы', t.expense) + tile('all', 'Прибыль', t.profit, profitColor) + '</div>' +
    (parts.length ? '<div style="font-size:12.5px;color:' + MUTED + ';margin-top:10px;">' + dashEsc(parts.join(' · ')) + '</div>' : '');
}

function plural(n, one, few, many) {
  var a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

// Карточка открытого выезда (на «Маркет» есть товар): продажи за дни выезда и кнопки.
function dashTripHtml(trip) {
  if (!trip) return '';
  var accs = Object.keys(trip.byAccount || {}).filter(function (k) { return trip.byAccount[k] > 0; })
    .sort(function (a, b) { return trip.byAccount[b] - trip.byAccount[a]; });
  var shades = ['#fff', 'oklch(0.8 0.08 220)', 'oklch(0.65 0.1 220)', 'oklch(0.55 0.08 220)'];
  var accName = function (k) { return /расч/i.test(k) ? 'Payme/Click' : k; };
  var bar = trip.sales > 0 ? '<div style="display:flex;height:10px;border-radius:6px;overflow:hidden;margin:12px 0 6px;">' + accs.map(function (k, i) {
    return '<i style="width:' + (trip.byAccount[k] / trip.sales * 100) + '%;background:' + shades[i % shades.length] + ';"></i>';
  }).join('') + '</div><div style="display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;">' + accs.map(function (k, i) {
    return '<span><i style="display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:5px;vertical-align:-1px;background:' + shades[i % shades.length] + ';"></i>' + dashEsc(accName(k)) + ' ' + dashMoney(trip.byAccount[k]) + '</span>';
  }).join('') + '</div>' : '';
  var v = typeof APP_VERSION !== 'undefined' ? APP_VERSION : 1;
  var light = 'oklch(0.9 0.03 220)';
  return '<div style="background:' + ACCENT + ';color:#fff;border-radius:16px;padding:16px;">' +
    '<div style="font-size:11.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:oklch(0.88 0.04 220);margin-bottom:6px;">Выезд открыт' + (trip.days ? ' · день ' + trip.days : '') + '</div>' +
    '<div style="font-size:16px;font-weight:800;">' + dashEsc(trip.name || 'Маркет') + '</div>' +
    '<div style="font-size:26px;font-weight:800;margin-top:6px;">' + dashMoney(trip.sales) + '</div>' +
    '<div style="font-size:12.5px;color:' + light + ';margin-top:2px;">' + trip.checks + ' ' + plural(trip.checks, 'чек', 'чека', 'чеков') + ' за выезд · на маркете осталось ' + trip.left + ' шт</div>' +
    bar +
    '<div style="display:flex;gap:8px;margin-top:12px;">' +
      '<a href="inventory.html?v=' + v + '#tripcount" style="flex:1;text-align:center;border-radius:11px;padding:11px 6px;font-weight:800;font-size:13px;background:#fff;color:' + ACCENT + ';text-decoration:none;">Сверка дня</a>' +
      '<a href="inventory.html?v=' + v + '#closetrip" style="flex:1;text-align:center;border-radius:11px;padding:11px 6px;font-weight:800;font-size:13px;background:oklch(0.38 0.12 220);color:#fff;text-decoration:none;">Закрыть выезд</a></div>' +
    '<div style="font-size:11px;color:' + light + ';margin-top:8px;">Касса выезда и оплаты Payme/Click в дни выезда</div></div>';
}

// «Что продаётся» за выбранный период — из позиций кассы.
function dashTopHtml(items, label) {
  var list = Object.keys(items || {}).map(function (k) { return [k, items[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
  if (!list.length) return '';
  var max = list[0][1];
  return dashCard(dashLabel('Что продаётся · ' + dashEsc(label.toLowerCase())) + list.map(function (r) {
    return '<div style="display:flex;align-items:center;gap:8px;font-size:13.5px;padding:3px 0;"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + dashEsc(r[0]) + '</span>' +
      '<i style="height:6px;border-radius:3px;background:oklch(0.9 0.04 220);width:' + Math.max(6, Math.round(r[1] / max * 90)) + 'px;"></i><b style="width:30px;text-align:right;">' + r[1] + '</b></div>';
  }).join(''));
}

var accountsOpen = false;

function dashAccountsHtml(a) {
  var head = '<button type="button" data-acc-toggle style="display:flex;justify-content:space-between;align-items:center;width:100%;border:none;background:none;padding:0;font-family:inherit;color:inherit;text-align:left;">' +
    '<span><span style="font-size:12px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:' + MUTED + ';">Счета</span><br><b style="font-size:19px;">' + dashMoney(a.total) + '</b></span>' +
    '<span style="color:' + MUTED + ';font-size:13px;">' + (accountsOpen ? 'скрыть' : a.list.length + ' ' + plural(a.list.length, 'счёт', 'счёта', 'счетов') + ' ›') + '</span></button>';
  if (!accountsOpen) return dashCard(head);
  var rows = a.list.map(function (acc) {
    return '<div style="display:flex;justify-content:space-between;padding:7px 0;font-size:14px;border-top:1px solid oklch(0.95 0.004 250);"><span>' + dashEsc(acc.name) + '</span>' +
      '<span style="font-weight:700;">' + dashMoney(acc.balance) + '</span></div>';
  }).join('');
  return dashCard(head + '<div style="margin-top:10px;">' + rows +
    '<div style="padding-top:9px;border-top:1px solid oklch(0.95 0.004 250);"><a href="recon.html?v=' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : 1) + '" style="font-size:13.5px;font-weight:700;color:' + ACCENT + ';text-decoration:none;">Сверить счета ›</a></div></div>');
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
  var range = currentRange(data.today.date);
  var top = data.pnlDays ? dashTopHtml(sumPnl(data.pnlDays, range.from, range.to).items, range.label) : '';
  el.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;">' +
    (note ? '<div style="font-size:12px;color:' + MUTED + ';">' + note + '</div>' : '') +
    dashPnlHtml(data) + dashTripHtml(data.trip) + top + dashAccountsHtml(data.accounts) +
    (data.pnlDays ? dashFlowHtml(data, 14) : dashSalesHtml(data.daily, data.period)) + '</div>';
  bindPnl(el, data);
  if (data.pnlDays) bindFlow(el, data, 14);
  el.querySelectorAll('[data-acc-toggle]').forEach(function (b) { b.onclick = function () { accountsOpen = !accountsOpen; renderDashboardInto(el, data, note); }; });
  el.querySelectorAll('[data-ops]').forEach(function (b) {
    b.onclick = function () { if (typeof openOperations === 'function') openOperations(b.getAttribute('data-ops'), range); };
  });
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
  module.exports = { periodRange: periodRange, customRange: customRange, sumPnl: sumPnl };
}
