// Экран «Точки»: прибыль точек продаж за месяц (доход − комиссия − аренда),
// стрелки листают месяцы, плитка открывает разбивку, «Настройки» — комиссия и аренда.
var PT_CACHE_KEY = 'yonda_points_v1';
var PT_MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
var PT = null;

function ptEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function ptMonthName(m) { var p = m.split('-'); return PT_MONTHS[+p[1] - 1] + (p[0] !== PT.data.today.slice(0, 4) ? ' ' + p[0] : ''); }
function ptShort(v) {
  if (v === null || v === undefined) return '—';
  var a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a >= 1e6) return s + (a / 1e6).toFixed(1).replace('.', ',') + ' млн';
  if (a >= 1000) return s + Math.round(a / 1000) + ' тыс';
  return s + Math.round(a);
}

function openPoints() {
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(PT_CACHE_KEY) || 'null'); } catch (e) {}
  PT = { data: cached, month: '', sheet: null, view: 'main', saving: false };
  ptDefaults();
  ptRender();
  ptLoad();
}

function ptLoad() {
  apiGet('getPointsSummary', {}).then(function (d) {
    if (!PT) return;
    PT.data = d;
    try { localStorage.setItem(PT_CACHE_KEY, JSON.stringify(d)); } catch (e) {}
    ptDefaults();
    ptRender();
  }).catch(onError);
}

function ptDefaults() {
  var d = PT.data;
  if (!d || !d.months.length) return;
  if (PT.month && d.months.indexOf(PT.month) !== -1) return;
  // Точки платят за прошлый месяц — по умолчанию прошлый.
  var i = d.months.indexOf(d.today.slice(0, 7));
  PT.month = d.months[Math.max(0, (i === -1 ? d.months.length : i) - 1)];
}

// Плитки — точки с записями за последние 6 месяцев.
function ptVisiblePoints() {
  var d = PT.data, recent = d.months.slice(-6);
  var first = ['Teplo Store (TAS)', 'Teplo Store (SKD)']; // Ташкент, Самарканд — первыми, остальные как есть
  var rank = function (p) { var i = first.indexOf(p.name); return i === -1 ? first.length : i; };
  return d.points
    .filter(function (p) { return recent.some(function (m) { return p.byMonth[m]; }); })
    .map(function (p, i) { return { p: p, i: i }; })
    .sort(function (a, b) { return rank(a.p) - rank(b.p) || a.i - b.i; })
    .map(function (x) { return x.p; });
}

function ptHeader(title, sub, right) {
  return '<div class="header"><button class="back-btn" id="pt-back">' + backIcon() + '</button><div style="flex:1;"><div class="title">' + title + '</div>' +
    (sub ? '<div class="subtitle">' + sub + '</div>' : '') + '</div>' + (right || '') + '</div>';
}

function ptRender() {
  var app = document.getElementById('app');
  if (PT.view === 'settings') { ptRenderSettings(); return; }
  var gear = '<button id="pt-settings" style="border:none;background:none;font-size:13.5px;font-weight:700;color:oklch(0.45 0.14 220);">Настройки</button>';
  if (!PT.data) { app.innerHTML = '<div class="screen">' + ptHeader('Точки', '', gear) + '<div class="spinner" style="flex:1;">Загрузка…</div></div>'; ptBind(); return; }
  var d = PT.data;
  if (!d.months.length) {
    app.innerHTML = '<div class="screen">' + ptHeader('Точки', '', gear) + '<div style="flex:1;padding:40px 20px;text-align:center;color:oklch(0.55 0.01 250);">Доходов от точек пока нет.</div>' +
      '<div class="footer"><button class="primary-btn" id="pt-income">Внести доход</button></div></div>';
    ptBind(); return;
  }
  var i = d.months.indexOf(PT.month), m = PT.month, total = d.total[m];
  var arrow = function (id, on, path) {
    return '<button id="' + id + '" aria-label="' + (id === 'pt-prev' ? 'Предыдущий месяц' : 'Следующий месяц') + '"' + (on ? '' : ' disabled') +
      ' style="width:40px;height:40px;border-radius:50%;border:1.5px solid oklch(0.88 0.005 250);background:white;display:flex;align-items:center;justify-content:center;' + (on ? '' : 'opacity:.3;') + '">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="' + path + '"></path></svg></button>';
  };
  var isCurrent = m === d.today.slice(0, 7);
  var tiles = ptVisiblePoints().map(function (p) {
    var c = p.byMonth[m], v = c ? c.profit : null;
    return '<button data-pt-point="' + ptEsc(p.name) + '" style="text-align:left;border:1px solid oklch(0.91 0.005 250);border-radius:14px;background:white;padding:12px;">' +
      '<div style="font-size:12.5px;color:oklch(0.5 0.01 250);font-weight:600;">' + ptEsc(p.name) + '</div>' +
      '<div style="font-size:20px;font-weight:800;margin-top:4px;color:' + (v === null ? 'oklch(0.7 0.005 250)' : v < 0 ? 'oklch(0.55 0.19 25)' : 'oklch(0.2 0.01 250)') + ';">' + ptShort(v) + '</div></button>';
  }).join('');
  app.innerHTML = '<div class="screen">' + ptHeader('Точки', '', gear) +
    '<div style="flex:1;padding:16px 20px;display:flex;flex-direction:column;gap:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
        arrow('pt-prev', i > 0, 'M15 6l-6 6 6 6') +
        '<div style="text-align:center;">' +
          '<div style="font-size:12.5px;color:oklch(0.5 0.01 250);font-weight:600;">Прибыль за ' + ptMonthName(m) + '</div>' +
          '<div style="font-size:28px;font-weight:800;color:' + (total !== null && total < 0 ? 'oklch(0.55 0.19 25)' : 'oklch(0.2 0.01 250)') + ';">' + ptShort(total) + '</div>' +
          '<div style="font-size:11.5px;color:oklch(0.55 0.01 250);">' + (isCurrent ? 'месяц ещё идёт' : 'после комиссии и аренды') + '</div>' +
        '</div>' +
        arrow('pt-next', i < d.months.length - 1, 'M9 6l6 6-6 6') +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' + tiles + '</div>' +
    '</div>' +
    '<div class="footer"><button class="primary-btn" id="pt-income">Внести доход</button></div></div>' +
    (PT.sheet ? ptSheetHtml(PT.sheet) : '');
  ptBind();
}

function ptSheetHtml(name) {
  var d = PT.data, p = d.points.filter(function (x) { return x.name === name; })[0];
  var c = p && p.byMonth[PT.month];
  var set = (d.settings || []).filter(function (x) { return x.name === name; })[0] || {};
  var row = function (a, b, strong) {
    return '<div style="display:flex;justify-content:space-between;padding:5px 0;font-size:14px;' + (strong ? 'font-weight:800;border-top:1px solid oklch(0.92 0.005 250);margin-top:4px;padding-top:9px;' : '') + '">' +
      '<span style="' + (strong ? '' : 'color:oklch(0.5 0.01 250);') + '">' + a + '</span><span>' + b + '</span></div>';
  };
  var body = !c ? '<div style="padding:10px 0;color:oklch(0.55 0.01 250);font-size:14px;">За ' + ptMonthName(PT.month) + ' записей нет.</div>' :
    row('Выручка', moneyText(c.income)) +
    (c.commission ? row('Комиссия' + (set.commission ? ' ' + set.commission + '%' : ''), '−' + moneyText(c.commission)) : '') +
    (c.rent ? row('Аренда', '−' + moneyText(c.rent)) : '') +
    (c.other ? row('Прочие расходы', '−' + moneyText(c.other)) : '') +
    row('Прибыль', (c.profit < 0 ? '−' : '') + moneyText(Math.abs(c.profit)), true);
  return '<div id="pt-dim" style="position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:20;"></div>' +
    '<div style="position:fixed;left:0;right:0;bottom:0;z-index:21;background:white;border-radius:18px 18px 0 0;padding:10px 20px calc(20px + env(safe-area-inset-bottom, 0px));max-width:560px;margin:0 auto;">' +
      '<div style="width:40px;height:4px;border-radius:2px;background:oklch(0.88 0.005 250);margin:0 auto 12px;"></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:baseline;"><div style="font-size:16px;font-weight:800;">' + ptEsc(name) + '</div>' +
      '<div style="font-size:13px;color:oklch(0.5 0.01 250);">' + ptMonthName(PT.month) + '</div></div>' +
      '<div style="margin-top:8px;">' + body + '</div>' +
      '<button class="primary-btn" id="pt-sheet-income" style="margin-top:14px;">Внести доход</button>' +
      '<button id="pt-sheet-settings" style="width:100%;margin-top:8px;padding:13px;border-radius:13px;border:1.5px solid oklch(0.88 0.005 250);background:white;font-size:14px;font-weight:700;">Настройки точки</button>' +
    '</div>';
}

function ptRenderSettings() {
  var app = document.getElementById('app');
  var list = (PT.data && PT.data.settings) || [];
  var rows = list.map(function (p) {
    return '<div style="padding:12px 0;border-bottom:1px solid oklch(0.94 0.004 250);">' +
      '<div style="font-size:14px;font-weight:700;margin-bottom:8px;">' + ptEsc(p.name) + '</div>' +
      '<div style="display:flex;gap:10px;">' +
        '<label style="flex:0 0 96px;font-size:12px;color:oklch(0.5 0.01 250);">Комиссия, %<input class="name-input" data-pt-c="' + ptEsc(p.name) + '" type="text" inputmode="decimal" value="' + (p.commission || '') + '" placeholder="0" style="width:100%;margin-top:4px;"></label>' +
        '<label style="flex:1;font-size:12px;color:oklch(0.5 0.01 250);">Аренда в месяц<input class="name-input" data-pt-r="' + ptEsc(p.name) + '" data-money type="text" inputmode="numeric" value="' + (p.rent ? moneyText(p.rent) : '') + '" placeholder="0" style="width:100%;margin-top:4px;"></label>' +
      '</div></div>';
  }).join('');
  app.innerHTML = '<div class="screen">' + ptHeader('Настройки точек', 'Комиссия считается при внесении дохода', '') +
    '<div style="flex:1;padding:4px 20px 16px;">' + (rows || '<div class="spinner">Загрузка…</div>') + '</div>' +
    '<div class="footer"><button class="primary-btn" id="pt-save"' + (PT.saving ? ' disabled' : '') + '>' + (PT.saving ? 'Сохраняем…' : 'Сохранить') + '</button></div></div>';
  ptBind();
}

function ptBind() {
  var on = function (id, fn) { var el = document.getElementById(id); if (el) el.onclick = fn; };
  on('pt-back', function () {
    if (PT.view === 'settings') { PT.view = 'main'; ptRender(); return; }
    location.href = 'index.html?v=' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : 1);
  });
  on('pt-settings', function () { PT.view = 'settings'; PT.sheet = null; ptRender(); });
  on('pt-prev', function () { var i = PT.data.months.indexOf(PT.month); if (i > 0) { PT.month = PT.data.months[i - 1]; ptRender(); } });
  on('pt-next', function () { var i = PT.data.months.indexOf(PT.month); if (i < PT.data.months.length - 1) { PT.month = PT.data.months[i + 1]; ptRender(); } });
  on('pt-income', function () { ptOpenIncome(''); });
  on('pt-dim', function () { PT.sheet = null; ptRender(); });
  on('pt-sheet-income', function () { ptOpenIncome(PT.sheet); });
  on('pt-sheet-settings', function () { PT.view = 'settings'; PT.sheet = null; ptRender(); });
  on('pt-save', ptSave);
  document.querySelectorAll('[data-pt-point]').forEach(function (b) { b.onclick = function () { PT.sheet = b.getAttribute('data-pt-point'); ptRender(); }; });
  document.querySelectorAll('[data-pt-r]').forEach(function (el) { bindMoneyInput(el); });
}

function ptOpenIncome(point) {
  PT.sheet = null;
  openPointIncome(function () { PT.view = 'main'; ptRender(); ptLoad(); }, point);
}

function ptSave() {
  var settings = {};
  (PT.data.settings || []).forEach(function (p) {
    var c = document.querySelector('[data-pt-c="' + p.name.replace(/"/g, '\\"') + '"]');
    var r = document.querySelector('[data-pt-r="' + p.name.replace(/"/g, '\\"') + '"]');
    settings[p.name] = { commission: Number(String(c.value).replace(',', '.')) || 0, rent: moneyDigits(r.value) || 0 };
  });
  var bad = Object.keys(settings).filter(function (n) { return settings[n].commission < 0 || settings[n].commission > 90; });
  if (bad.length) { alert('Комиссия должна быть от 0 до 90%: ' + bad.join(', ')); return; }
  PT.saving = true; ptRenderSettings();
  apiPost('savePointSettings', { settings: settings }).then(function (res) {
    PT.saving = false;
    PT.data.settings = res.points;
    ['yonda_pointSettings', 'yonda_pointIncome_v1'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    PT.view = 'main'; ptRender(); ptLoad();
  }).catch(function (err) { PT.saving = false; ptRenderSettings(); onError(err); });
}
