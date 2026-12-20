// Экраны «Доходы», «Расходы» и «Все операции» с главной (GET getOperations за период).
// Открываются нажатием на плитки Доходы / Расходы / Прибыль; «‹» возвращает на главную.
var opsCache = {};
var opsView = null; // { kind, range, filter, open: {группа: true} }

function opsMoney(n) { return typeof dashMoney === 'function' ? dashMoney(n) : String(Math.round(n)); }
function opsSigned(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + opsMoney(Math.abs(n)); }
function opsEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function opsIsIncome(o) { return o.type === 'Доход' || o.type === 'Продажа'; }
function opsIsAutoFee(o) { return /^\[авто\] Комиссия/.test(o.note); }

// Понятное название операции из примечания.
function opsTitle(o) {
  var n = String(o.note || '');
  var k = n.match(/^(?:\[касса\] )?Выезд:[^,]*?\)?, (.*)$/) || n.match(/^\[касса\] (.*)$/);
  if (k && / x\d+ = /.test(k[1])) return k[1].replace(/, Итого по позициям.*$/, '').replace(/ = \d+/g, '');
  var p = n.match(/^\[авто\] (Payme|Click) №(\S+)/); if (p) return p[1] + ' №' + p[2];
  var c = n.match(/^\[авто\] Комиссия (Payme|Click)/); if (c) return 'Комиссия ' + c[1];
  if (o.type === 'Переводы' && !n) return o.amount < 0 ? 'Перевод со счёта' : 'Перевод на счёт';
  n = n.replace(/^\[(сверка|касса|авто)\] /, '');
  return n || o.category || o.type;
}

function opsSource(o) {
  if (!o.sale) return o.category || o.type;
  return /^\[авто\] (Payme|Click)/.test(o.note) ? 'Продажи · Payme / Click' : 'Продажи · касса';
}

function opsDayText(iso) {
  var d = isoToDate(iso);
  return d.getUTCDate() + ' ' + MONTHS_GEN[d.getUTCMonth()];
}

function opsRowHtml(o, multiDay) {
  return '<div style="display:flex;gap:10px;align-items:center;padding:10px 2px;border-bottom:1px solid oklch(0.95 0.004 250);font-size:13.5px;">' +
    '<span style="flex:1;min-width:0;"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700;">' + opsEsc(opsTitle(o)) + '</b>' +
    '<small style="display:block;color:' + MUTED + ';font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
    opsEsc([o.type === 'Переводы' ? 'Перевод' : o.category, o.account, (multiDay ? opsDayText(o.date) + ' ' : '') + o.time].filter(Boolean).join(' · ')) + '</small></span>' +
    '<b style="white-space:nowrap;color:' + (o.amount < 0 ? RED : o.type === 'Переводы' ? 'oklch(0.2 0.01 250)' : GREEN) + ';">' + opsSigned(o.amount) + '</b></div>';
}

function opsGroupsHtml(list, keyFn, multiDay) {
  var g = {}, order = [];
  list.forEach(function (o) { var k = keyFn(o); if (!g[k]) { g[k] = []; order.push(k); } g[k].push(o); });
  var sumOf = function (k) { return g[k].reduce(function (s, o) { return s + o.amount; }, 0); };
  order.sort(function (a, b) { return Math.abs(sumOf(b)) - Math.abs(sumOf(a)); });
  return order.map(function (k) {
    var items = g[k], sum = sumOf(k);
    var head = '<div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:' + MUTED + ';padding:14px 2px 4px;"><span>' + opsEsc(k) + ' · ' + items.length + '</span><span>' + opsMoney(Math.abs(sum)) + '</span></div>';
    var fees = items.filter(opsIsAutoFee);
    if (fees.length > 2 && !opsView.open[k]) {
      var rest = items.filter(function (o) { return !opsIsAutoFee(o); });
      var feeSum = fees.reduce(function (s, o) { return s + o.amount; }, 0);
      return head + rest.map(function (o) { return opsRowHtml(o, multiDay); }).join('') +
        '<button type="button" data-ops-open="' + opsEsc(k) + '" style="display:flex;gap:10px;align-items:center;width:100%;padding:10px 2px;border:none;border-bottom:1px solid oklch(0.95 0.004 250);background:none;font-family:inherit;color:inherit;text-align:left;font-size:13.5px;">' +
        '<span style="flex:1;"><b style="display:block;font-weight:700;">Комиссии Payme/Click</b><small style="color:' + MUTED + ';font-size:11.5px;">' + fees.length + ' операций · показать</small></span>' +
        '<b style="color:' + RED + ';white-space:nowrap;">' + opsSigned(feeSum) + '</b></button>';
    }
    return head + items.map(function (o) { return opsRowHtml(o, multiDay); }).join('');
  }).join('');
}

function opsBodyHtml(list) {
  var v = opsView, multiDay = v.range.from !== v.range.to;
  var inc = list.filter(opsIsIncome), exp = list.filter(function (o) { return o.type === 'Расход'; });
  var sum = function (l) { return l.reduce(function (s, o) { return s + o.amount; }, 0); };
  var I = sum(inc), E = -sum(exp);
  var totalLabel, total, totalColor, body;
  if (v.kind === 'inc') {
    totalLabel = 'Итого доходов'; total = I; totalColor = GREEN;
    body = inc.length ? opsGroupsHtml(inc, opsSource, multiDay) : '';
  } else if (v.kind === 'exp') {
    totalLabel = 'Итого расходов'; total = E; totalColor = RED;
    body = exp.length ? opsGroupsHtml(exp, function (o) { return o.category || 'Без категории'; }, multiDay) : '';
  } else {
    totalLabel = 'Прибыль: доходы − расходы'; total = I - E; totalColor = total < 0 ? RED : GREEN;
    var tr = list.filter(function (o) { return o.type === 'Переводы'; });
    var f = v.filter;
    var shown = f === 'inc' ? inc : f === 'exp' ? exp : f === 'tr' ? tr : list;
    body = '<div style="display:flex;gap:6px;overflow-x:auto;padding:10px 0 2px;">' + [['all', 'Все', list.length], ['inc', 'Доходы', inc.length], ['exp', 'Расходы', exp.length], ['tr', 'Переводы', tr.length]].map(function (c) {
      var on = f === c[0];
      return '<button type="button" data-ops-filter="' + c[0] + '" style="flex-shrink:0;padding:6px 12px;border-radius:99px;border:1.5px solid ' + (on ? ACCENT : 'oklch(0.9 0.005 250)') + ';background:' + (on ? ACCENT : '#fff') + ';color:' + (on ? '#fff' : 'oklch(0.2 0.01 250)') + ';font-size:12.5px;font-weight:700;font-family:inherit;">' + c[1] + ' ' + c[2] + '</button>';
    }).join('') + '</div>' + shown.map(function (o) { return opsRowHtml(o, multiDay); }).join('');
    if (!shown.length) body += '<div style="padding:28px 0;text-align:center;color:' + MUTED + ';font-size:13.5px;">Таких операций за период нет</div>';
  }
  return '<div style="display:flex;justify-content:space-between;align-items:baseline;background:#fff;border:1.5px solid oklch(0.92 0.005 250);border-radius:14px;padding:12px 14px;margin-top:10px;">' +
    '<span style="color:' + MUTED + ';font-size:13px;">' + totalLabel + '</span><b style="font-size:22px;color:' + totalColor + ';">' + opsMoney(total) + '</b></div>' +
    (body || '<div style="padding:28px 0;text-align:center;color:' + MUTED + ';font-size:13.5px;">За этот период операций нет</div>');
}

function opsRender() {
  var v = opsView, app = document.getElementById('app');
  var titles = { inc: 'Доходы', exp: 'Расходы', all: 'Все операции' };
  var sub = v.range.sub && v.range.sub !== v.range.label ? v.range.label + ', ' + v.range.sub : v.range.label;
  var key = v.range.from + '_' + v.range.to;
  var data = opsCache[key];
  app.innerHTML = '<div class="screen">' +
    '<div class="header"><button class="back-btn" id="ops-back" aria-label="Назад"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 6l-6 6 6 6"></path></svg></button>' +
    '<div><div class="title">' + titles[v.kind] + '</div><div class="subtitle">' + opsEsc(sub) + '</div></div></div>' +
    '<div class="list" id="ops-list">' + (data ? opsBodyHtml(data) : '<div class="spinner">Загружаем операции…</div>') + '</div>' +
    bottomDockHtml('home') + '</div>';
  document.getElementById('ops-back').onclick = function () { opsView = null; renderHome(); };
  app.querySelectorAll('[data-ops-filter]').forEach(function (b) { b.onclick = function () { v.filter = b.getAttribute('data-ops-filter'); opsRender(); }; });
  app.querySelectorAll('[data-ops-open]').forEach(function (b) {
    b.onclick = function () { var l = document.getElementById('ops-list'), top = l.scrollTop; v.open[b.getAttribute('data-ops-open')] = true; opsRender(); document.getElementById('ops-list').scrollTop = top; };
  });
}

function openOperations(kind, range) {
  opsView = { kind: kind, range: range, filter: 'all', open: {} };
  window.scrollTo(0, 0);
  opsRender();
  var key = range.from + '_' + range.to;
  apiGet('getOperations', { from: range.from, to: range.to }).then(function (list) {
    opsCache[key] = list;
    if (opsView && opsView.range.from + '_' + opsView.range.to === key) opsRender();
  }).catch(function (err) {
    if (!opsView) return;
    var l = document.getElementById('ops-list');
    if (l && !opsCache[key]) l.innerHTML = '<div style="padding:24px 0;font-size:13px;color:' + RED + ';">Не удалось загрузить операции: ' + opsEsc(err && err.message ? err.message : err) + '</div>';
  });
}
