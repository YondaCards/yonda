// «Доход от точки» (раздел «Продажа»): точка платит в начале месяца за прошлый
// месяц, уже за вычетом комиссии. Доход ложится на последний день месяца продаж.
// openPointIncome(onBack, point) рисует экран в #app; onBack — вернуться назад, point — выбрать точку сразу.
// Если у точки в настройках есть комиссия, сервер пишет доход на выручку и расход «Комиссия точек».
var PI_MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
var PI_CACHE_KEY = 'yonda_pointIncome_v1';
var PI = null;

function piEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function piMonthLabel(m) { var p = m.split('-'); var n = PI_MONTHS[+p[1] - 1]; return n.charAt(0).toUpperCase() + n.slice(1) + ' ' + p[0]; }
function piShiftMonth(m, k) { var p = m.split('-'); var d = new Date(Date.UTC(+p[0], +p[1] - 1 + k, 1)); return d.toISOString().slice(0, 7); }
function piLastDay(m) { var p = m.split('-'); return new Date(Date.UTC(+p[0], +p[1], 0)).getUTCDate(); }

function piSplit(net, c) {
  c = Number(c) || 0;
  if (!(c > 0) || c >= 100) return { gross: net, commission: 0 };
  var gross = Math.round(net / (1 - c / 100));
  return { gross: gross, commission: gross - net };
}

function openPointIncome(onBack, presetPoint) {
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(PI_CACHE_KEY) || 'null'); } catch (e) {}
  PI = { onBack: onBack, data: cached, point: presetPoint || '', month: '', amount: '', pay: '', saving: false, done: null };
  piInitDefaults();
  piRender();
  apiGet('getPointIncome', {}).then(function (d) {
    if (!PI) return;
    PI.data = d;
    try { localStorage.setItem(PI_CACHE_KEY, JSON.stringify(d)); } catch (e) {}
    piInitDefaults();
    piRender();
  }).catch(function (err) { if (!PI || !PI.data) { PI = null; onBack(); } onError(err); });
}

function piInitDefaults() {
  var d = PI.data;
  if (!d) return;
  var points = d.points.filter(function (p) { return p.category; });
  if (!PI.point && points.length) PI.point = points[0].name;
  // В начале месяца платят за прошлый: по умолчанию — прошлый месяц.
  if (!PI.month) PI.month = piShiftMonth(d.today.slice(0, 7), -1);
  if (!PI.pay && d.paymentTypes.length) {
    var bank = d.paymentTypes.filter(function (t) { return /расч|перечисл|банк/i.test(t); })[0];
    PI.pay = bank || d.paymentTypes[0];
  }
}

function piPoint() { return (PI.data.points || []).filter(function (p) { return p.name === PI.point; })[0]; }
function piDone(point, month) { var c = point && point.category; return c && PI.data.byMonth[c] ? (PI.data.byMonth[c][month] || 0) : 0; }

function piRender() {
  var app = document.getElementById('app');
  var header = '<div class="header"><button class="back-btn" id="pi-back">' + backIcon() + '</button><div><div class="title">Доход от точки</div>' +
    '<div class="subtitle">Сумма, которая пришла на счёт</div></div></div>';
  if (!PI.data) { app.innerHTML = '<div class="screen">' + header + '<div class="spinner" style="flex:1;">Загрузка…</div></div>'; piBind(); return; }
  if (PI.done) {
    app.innerHTML = '<div class="screen">' + header + '<div style="flex:1;padding:40px 20px;text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center;">' +
      '<div style="font-size:18px;font-weight:800;">Доход записан</div>' +
      '<div style="font-size:14px;">' + piEsc(PI.done.text) + '</div>' +
      (PI.done.warn ? '<div style="font-size:13px;color:oklch(0.5 0.18 25);">' + piEsc(PI.done.warn) + '</div>' : '') +
      '</div><div class="footer"><button class="dark-btn" id="pi-finish">Готово</button></div></div>';
    piBind(); return;
  }
  var d = PI.data, today = d.today.slice(0, 7);
  var points = d.points.map(function (p) {
    return '<button class="chip' + (p.name === PI.point ? ' selected' : '') + '" data-pi-point="' + piEsc(p.name) + '"' + (p.category ? '' : ' disabled style="opacity:.45"') + '>' + piEsc(p.name) + '</button>';
  }).join('');
  var missing = d.points.filter(function (p) { return !p.category; }).map(function (p) { return p.name; });
  var months = [];
  for (var k = -1; k <= 4; k++) months.push(piShiftMonth(today, -k));
  months = months.filter(function (m) { return m <= today; });
  var monthChips = months.map(function (m) {
    return '<button class="chip' + (m === PI.month ? ' selected' : '') + '" data-pi-month="' + m + '">' + piMonthLabel(m) + '</button>';
  }).join('');
  var pays = d.paymentTypes.map(function (t) { return '<button class="chip' + (t === PI.pay ? ' selected' : '') + '" data-pi-pay="' + piEsc(t) + '">' + piEsc(t) + '</button>'; }).join('');
  var point = piPoint(), already = piDone(point, PI.month);
  var hist = '';
  if (point && d.byMonth[point.category]) {
    var ms = Object.keys(d.byMonth[point.category]).sort().reverse().slice(0, 4);
    hist = ms.map(function (m) { return '<div style="display:flex;justify-content:space-between;font-size:13px;padding:4px 0;"><span>' + piMonthLabel(m) + '</span><b>' + moneyText(d.byMonth[point.category][m]) + '</b></div>'; }).join('');
  }
  var label = 'font-size:13px;font-weight:700;margin-top:6px;';
  var amount = moneyDigits(PI.amount);
  app.innerHTML = '<div class="screen">' + header +
    '<div style="flex:1;padding:14px 20px;display:flex;flex-direction:column;gap:10px;">' +
      '<div style="' + label + '">Точка</div><div class="chip-row">' + points + '</div>' +
      (missing.length ? '<div style="font-size:12px;color:oklch(0.55 0.01 250);">Нет категории дохода в форме: ' + piEsc(missing.join(', ')) + '</div>' : '') +
      '<div style="' + label + '">За какой месяц продажи</div><div class="chip-row">' + monthChips + '</div>' +
      '<div style="font-size:12.5px;color:oklch(0.55 0.01 250);">Запишется датой ' + piLastDay(PI.month) + ' ' + piMonthLabel(PI.month).toLowerCase() + ' — попадёт в P&L этого месяца.</div>' +
      (already ? '<div style="font-size:13px;background:oklch(0.96 0.03 85);border-radius:10px;padding:10px;">За ' + piMonthLabel(PI.month).toLowerCase() + ' от этой точки уже внесено <b>' + moneyText(already) + '</b>. Новая сумма добавится к ней.</div>' : '') +
      '<div style="' + label + '">Сумма, которая пришла</div>' +
      '<input id="pi-amount" class="name-input" data-money type="text" inputmode="numeric" placeholder="0" value="' + piEsc(PI.amount) + '" style="font-size:18px;font-weight:800;">' +
      '<div id="pi-split">' + piSplitHtml(point, amount) + '</div>' +
      '<div style="' + label + '">Куда пришла</div><div class="chip-row">' + pays + '</div>' +
      (hist ? '<div style="' + label + 'margin-top:12px;">Уже внесено от точки</div><div>' + hist + '</div>' : '') +
    '</div>' +
    '<div class="footer"><button class="primary-btn" id="pi-save"' + (amount > 0 && point && point.category && PI.pay && !PI.saving ? '' : ' disabled') + '>' +
      (PI.saving ? 'Сохраняем…' : 'Записать доход' + (amount > 0 ? ' · ' + moneyText(amount) : '')) + '</button></div></div>';
  piBind();
}

function piSplitHtml(point, amount) {
  if (!point || !(point.commission > 0) || !(amount > 0)) return '';
  var sp = piSplit(amount, point.commission);
  var row = function (a, b) { return '<div style="display:flex;justify-content:space-between;padding:2px 0;"><span style="color:oklch(0.5 0.01 250);">' + a + '</span><b>' + b + '</b></div>'; };
  return '<div style="font-size:13px;background:oklch(0.97 0.005 250);border-radius:10px;padding:10px 12px;">' +
    row('Доход (выручка)', moneyText(sp.gross)) + row('Расход: комиссия ' + point.commission + '%', '−' + moneyText(sp.commission)) +
    '<div style="border-top:1px solid oklch(0.92 0.005 250);margin-top:4px;padding-top:4px;">' + row('На счёт', moneyText(amount)) + '</div></div>';
}

function piBind() {
  var back = document.getElementById('pi-back');
  if (back) back.onclick = function () { var b = PI.onBack; PI = null; b(); };
  var fin = document.getElementById('pi-finish');
  if (fin) fin.onclick = function () { var b = PI.onBack; PI = null; b(); };
  document.querySelectorAll('[data-pi-point]').forEach(function (b) { b.onclick = function () { if (!b.disabled) { PI.point = b.getAttribute('data-pi-point'); piRender(); } }; });
  document.querySelectorAll('[data-pi-month]').forEach(function (b) { b.onclick = function () { PI.month = b.getAttribute('data-pi-month'); piRender(); }; });
  document.querySelectorAll('[data-pi-pay]').forEach(function (b) { b.onclick = function () { PI.pay = b.getAttribute('data-pi-pay'); piRender(); }; });
  var amt = document.getElementById('pi-amount');
  if (amt) {
    bindMoneyInput(amt);
    amt.addEventListener('input', function () {
      PI.amount = amt.value;
      var btn = document.getElementById('pi-save'), n = moneyDigits(amt.value), p = piPoint();
      btn.disabled = !(n > 0 && p && p.category && PI.pay);
      btn.textContent = 'Записать доход' + (n > 0 ? ' · ' + moneyText(n) : '');
      document.getElementById('pi-split').innerHTML = piSplitHtml(p, n);
    });
  }
  var save = document.getElementById('pi-save');
  if (save) save.onclick = piSave;
}

function piSave() {
  var amount = moneyDigits(PI.amount), p = piPoint();
  if (!(amount > 0) || !p) return;
  var already = piDone(p, PI.month);
  var sp = piSplit(amount, p.commission);
  var what = sp.commission ? 'Доход ' + moneyText(sp.gross) + ' и комиссия ' + moneyText(sp.commission) + ' (на счёт ' + moneyText(amount) + ')' : 'Доход ' + moneyText(amount);
  if (!confirm(what + ' от «' + p.name + '» за ' + piMonthLabel(PI.month).toLowerCase() + ' → ' + PI.pay +
      (already ? '\n\nЗа этот месяц уже внесено ' + moneyText(already) + ' — это ещё один платёж?' : '') + '\n\nЗаписать?')) return;
  PI.saving = true; piRender();
  var month = PI.month;
  apiPost('submitPointIncome', { point: p.name, month: month, amount: amount, paymentType: PI.pay }).then(function (res) {
    if (!PI) return;
    PI.saving = false;
    var text = (res && res.commission ? 'Выручка ' + moneyText(res.gross) + ', комиссия ' + moneyText(res.commission) + ' · ' : moneyText(amount) + ' · ') + p.name + ' · за ' + piMonthLabel(month).toLowerCase() + ' · ' + PI.pay;
    var warn = res && res.dated === false ? 'Не удалось поставить дату ' + piLastDay(month) + '.' + month.slice(5) + ': строка формы не нашлась сразу. Поправьте время строк в «Ответы на форму (1)» вручную.' : '';
    try { localStorage.removeItem(PI_CACHE_KEY); } catch (e) {}
    PI.done = { text: text, warn: warn };
    piRender();
  }).catch(function (err) { if (PI) { PI.saving = false; piRender(); } onError(err); });
}
