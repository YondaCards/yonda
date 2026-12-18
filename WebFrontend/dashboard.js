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

function dashTodayHtml(t) {
  var profitColor = t.profit < 0 ? 'oklch(0.55 0.18 25)' : 'oklch(0.5 0.14 150)';
  function cell(label, value, color) {
    return '<div style="flex:1;min-width:0;"><div style="font-size:12px;color:' + MUTED + ';">' + label + '</div>' +
      '<div style="font-size:17px;font-weight:800;' + (color ? 'color:' + color + ';' : '') + 'white-space:nowrap;">' + dashMoney(value) + '</div></div>';
  }
  return dashCard(dashLabel('Сегодня') +
    '<div style="display:flex;gap:10px;">' + cell('Выручка', t.revenue) + cell('Расходы', t.expense) + cell('Прибыль', t.profit, profitColor) + '</div>' +
    '<div style="font-size:12.5px;color:' + MUTED + ';margin-top:10px;">Продано ' + dashEsc(t.salesQty) + ' шт на ' + dashMoney(t.sales) +
    (t.income ? ' · прочие доходы ' + dashMoney(t.income) : '') + '</div>');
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

function renderDashboardInto(el, data, note) {
  el.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px;">' +
    (note ? '<div style="font-size:12px;color:' + MUTED + ';">' + note + '</div>' : '') +
    dashTodayHtml(data.today) + dashAccountsHtml(data.accounts) + dashSalesHtml(data.daily, data.period) + '</div>';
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
