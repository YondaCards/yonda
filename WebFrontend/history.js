// История вкладки «Деньги» по месяцам: просмотр, правка и удаление записей.
// Общие state, render, escapeHtml/escapeAttr, showToast, onError — со страницы expense.html.
var HIST_MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
var HIST_TAG = { expense: 'расход', income: 'доход', transfer: 'перевод', point: 'доход точки' };

function hState() { return state.hist || (state.hist = { month: '', data: null, error: false }); }
function hMonthAdd(m, k) { var y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + k; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + '-' + ('0' + (mo + 1)).slice(-2); }
function hMonthLabel(m) { return HIST_MONTHS[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4); }
function hDay(d) { return d ? d.slice(8, 10) + '.' + d.slice(5, 7) : ''; }

function loadHistory(month) {
  var h = hState();
  if (month) h.month = month;
  var key = 'yonda_moneyHist_' + (h.month || 'now');
  if (!h.data || h.data.month !== h.month) {
    h.data = null;
    try { var c = localStorage.getItem(key); if (c) h.data = JSON.parse(c); } catch (e) {}
  }
  h.error = false;
  histRefresh();
  apiGet('getMoneyHistory', h.month ? { month: h.month } : {}).then(function (d) {
    if (h.month && d.month !== h.month) return; // уже листнули дальше
    h.month = d.month; h.data = d;
    try { localStorage.setItem('yonda_moneyHist_' + d.month, JSON.stringify(d)); if (!month) localStorage.setItem('yonda_moneyHist_now', JSON.stringify(d)); } catch (e) {}
    histRefresh();
  }).catch(function (err) { if (isTokenAuthError(err)) { onError(err); return; } h.error = true; histRefresh(); });
}

function histRefresh() {
  var el = document.getElementById('exp-recent');
  if (el) { el.innerHTML = histHtml(); bindHistory(); }
}

function histHtml() {
  var h = hState(), d = h.data;
  var m = h.month || (d && d.month) || '';
  var today = d ? d.today.slice(0, 7) : m;
  var nav = m ? '<div style="display:flex;align-items:center;justify-content:space-between;margin:22px 0 4px;">' +
      '<button class="btn-ghost" data-h-month="' + hMonthAdd(m, -1) + '"' + (d && m <= d.firstMonth ? ' disabled style="opacity:.3;"' : '') + ' aria-label="Предыдущий месяц">‹</button>' +
      '<div class="exp-label" style="margin:0;">История · ' + hMonthLabel(m) + '</div>' +
      '<button class="btn-ghost" data-h-month="' + hMonthAdd(m, 1) + '"' + (m >= today ? ' disabled style="opacity:.3;"' : '') + ' aria-label="Следующий месяц">›</button></div>'
    : '<div class="exp-label" style="margin-top:22px;">История</div>';
  if (h.error && !d) return nav + '<div class="spinner">Не удалось загрузить историю. <button class="btn-ghost" data-h-retry>Повторить</button></div>';
  if (!d || d.month !== m && m) return nav + '<div class="spinner">Загрузка…</div>';
  if (!d.records.length) return nav + '<div class="exp-muted" style="padding:10px 0;font-size:13.5px;">За этот месяц записей нет.</div>';
  return nav + d.records.map(function (r, i) {
    var title, sub, amount = moneyText(r.amount);
    if (r.kind === 'expense') { title = r.note || r.category; sub = r.category + ' · ' + r.payment; amount = '−' + amount; }
    else if (r.kind === 'income') { title = r.note || r.category; sub = r.category + ' · ' + r.payment; amount = '+' + amount; }
    else if (r.kind === 'point') { title = r.category; sub = 'на счёт · ' + r.payment; amount = '+' + amount; }
    else { title = r.from + ' → ' + r.to; sub = r.commission ? 'комиссия ' + moneyText(r.commission) : 'между счетами'; }
    var repeat = r.kind === 'expense' && r.amount > 0 && r.category !== 'Корректировка' && !/^\[сверка\]/i.test(r.note || '');
    return '<div class="exp-recent" data-h-open="' + i + '" style="cursor:pointer;"><div><b>' + escapeHtml(title) + '</b><small>' + HIST_TAG[r.kind] + ' · ' + escapeHtml(sub) + ' · ' + hDay(r.date) + '</small></div>' +
      '<div style="text-align:right;white-space:nowrap;"><b>' + amount + '</b>' + (repeat ? '<button data-h-repeat="' + i + '">↻ повторить</button>' : '') + '</div></div>';
  }).join('');
}

function bindHistory() {
  var app = document.getElementById('app');
  app.querySelectorAll('[data-h-month]').forEach(function (b) { b.onclick = function () { if (!b.disabled) loadHistory(b.getAttribute('data-h-month')); }; });
  app.querySelectorAll('[data-h-retry]').forEach(function (b) { b.onclick = function () { loadHistory(); }; });
  app.querySelectorAll('[data-h-open]').forEach(function (b) {
    b.onclick = function () {
      var r = hState().data.records[Number(b.getAttribute('data-h-open'))];
      state.edit = { rec: r, amount: r.amount, payment: r.payment, category: r.category, note: r.note || '', date: r.date,
        from: r.from, to: r.to, commission: r.commission || 0, saving: false };
      render();
    };
  });
  app.querySelectorAll('[data-h-repeat]').forEach(function (b) {
    b.onclick = function (e) {
      e.stopPropagation();
      var r = hState().data.records[Number(b.getAttribute('data-h-repeat'))];
      state.mode = 'expense'; state.note = r.note; state.amount = String(r.amount); state.category = r.category; state.pick = null;
      if ((state.paymentTypes || []).some(function (p) { return p.type === r.payment; })) state.paymentType = r.payment;
      state.known = hintList().filter(function (x) { return noteKey(x.note) === noteKey(r.note); })[0] || null;
      render();
      var l = document.getElementById('exp-list'); if (l) l.scrollTop = 0;
    };
  });
}

// ── Панель правки записи ──
function eChips(attr, list, cur) {
  var all = list.slice(); if (cur && all.indexOf(cur) === -1) all.push(cur);
  return '<div class="exp-chips" style="flex-wrap:wrap;">' + all.map(function (v) {
    return '<button class="sale-chip' + (v === cur ? ' on' : '') + '" ' + attr + '="' + escapeAttr(v) + '">' + escapeHtml(v) + '</button>';
  }).join('') + '</div>';
}

function editSheetHtml() {
  var e = state.edit;
  if (!e) return '';
  var r = e.rec, d = hState().data || {};
  var pays = (d.paymentTypes || []).filter(function (p) { return !/^(payme|click)$/i.test(p) || p === r.payment; });
  var accounts = ((state.money && state.money.accounts) || []).map(function (a) { return a.name; });
  var body = '<div class="exp-label">' + (r.kind === 'point' ? 'Сумма на счёт' : 'Сумма') + '</div>' +
    '<input class="exp-amount" type="text" inputmode="numeric" data-money id="e-amount" value="' + moneyText(e.amount) + '">';
  if (r.kind === 'transfer') {
    body += '<div class="exp-label">Откуда</div>' + eChips('data-e-from', accounts, e.from) +
      '<div class="exp-label">Куда</div>' + eChips('data-e-to', accounts.filter(function (a) { return a !== e.from; }), e.to) +
      '<div class="exp-label">Комиссия, сум</div><input class="name-input" style="width:100%;" type="text" inputmode="numeric" data-money id="e-comm" value="' + (e.commission ? moneyText(e.commission) : '') + '" placeholder="0">';
  } else {
    if (r.kind !== 'point') {
      var cats = r.kind === 'expense' ? (state.categories || []) : ((state.money && state.money.incomeCategories) || []);
      body += '<div class="exp-label">Категория</div>' + eChips('data-e-cat', cats, e.category);
    }
    body += '<div class="exp-label">Оплата</div>' + eChips('data-e-pay', pays, e.payment);
    if (r.kind !== 'point') body += '<div class="exp-label">Описание</div><input class="name-input" style="width:100%;" type="text" id="e-note" value="' + escapeAttr(e.note) + '">';
    else if (r.commission) body += '<div class="exp-muted" style="font-size:12px;margin-top:8px;">Выручка и комиссия пересчитаются с тем же процентом.</div>';
  }
  body += '<div class="exp-label">Дата</div><input class="name-input" style="width:100%;" type="date" id="e-date" value="' + escapeAttr(e.date) + '">';
  var title = { expense: 'Расход', income: 'Доход', transfer: 'Перевод', point: 'Доход точки · ' + r.category }[r.kind];
  return '<div id="e-dim" style="position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:30;"></div>' +
    '<div style="position:fixed;left:0;right:0;bottom:0;z-index:31;background:white;border-radius:18px 18px 0 0;padding:12px 20px calc(16px + env(safe-area-inset-bottom, 0px));max-width:560px;margin:0 auto;max-height:88vh;overflow-y:auto;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;"><div style="font-size:16px;font-weight:800;">' + escapeHtml(title) + '</div>' +
      '<button class="btn-ghost" id="e-close">Закрыть</button></div>' + body +
      '<button class="primary-btn" id="e-save" style="margin-top:16px;"' + (e.saving ? ' disabled' : '') + '>' + (e.saving ? 'Сохраняем…' : 'Сохранить') + '</button>' +
      '<button id="e-delete" style="width:100%;margin-top:8px;padding:13px;border-radius:13px;border:1.5px solid oklch(0.88 0.06 25);background:white;color:oklch(0.55 0.19 25);font-size:14px;font-weight:700;"' + (e.saving ? ' disabled' : '') + '>Удалить</button>' +
    '</div>';
}

function bindEdit() {
  var e = state.edit;
  if (!e) return;
  var app = document.getElementById('app');
  var tap = function (sel, fn) { app.querySelectorAll(sel).forEach(function (b) { b.onclick = function () { eSync(); fn(b); render(); }; }); };
  tap('[data-e-cat]', function (b) { e.category = b.getAttribute('data-e-cat'); });
  tap('[data-e-pay]', function (b) { e.payment = b.getAttribute('data-e-pay'); });
  tap('[data-e-from]', function (b) { e.from = b.getAttribute('data-e-from'); if (e.to === e.from) e.to = null; });
  tap('[data-e-to]', function (b) { e.to = b.getAttribute('data-e-to'); });
  ['e-amount', 'e-comm'].forEach(function (id) { var el = document.getElementById(id); if (el) bindMoneyInput(el); });
  var close = function () { if (e.saving) return; state.edit = null; render(); };
  document.getElementById('e-dim').onclick = close;
  document.getElementById('e-close').onclick = close;
  document.getElementById('e-save').onclick = onEditSave;
  document.getElementById('e-delete').onclick = onEditDelete;
}

// Поля ввода → state.edit (перед перерисовкой и сохранением).
function eSync() {
  var e = state.edit, v = function (id) { var el = document.getElementById(id); return el ? el.value : null; };
  if (v('e-amount') !== null) e.amount = moneyDigits(v('e-amount')) || 0;
  if (v('e-comm') !== null) e.commission = moneyDigits(v('e-comm')) || 0;
  if (v('e-note') !== null) e.note = v('e-note');
  if (v('e-date') !== null) e.date = v('e-date');
}

function eId(r) { return { row: r.row, ms: r.ms, kind: r.kind }; }

function onEditSave() {
  var e = state.edit; eSync();
  var r = e.rec, ch;
  if (r.kind === 'transfer') {
    if (!e.to) { alert('Выберите, куда перевод.'); return; }
    ch = { amount: e.amount, from: e.from, to: e.to, commission: e.commission, date: e.date };
  } else ch = { amount: e.amount, payment: e.payment, category: e.category, note: e.note.trim(), date: e.date };
  if (!(ch.amount > 0)) { alert('Сумма должна быть больше нуля.'); return; }
  e.saving = true; render();
  apiPost('editMoneyRecord', { id: eId(r), changes: ch }).then(function () {
    state.edit = null; showToast('✓ Запись изменена'); loadHints(); loadHistory(hState().month);
  }).catch(function (err) { e.saving = false; render(); onError(err); });
}

function onEditDelete() {
  var e = state.edit, r = e.rec;
  var what = r.kind === 'transfer' ? 'перевод ' + r.from + ' → ' + r.to + (r.commission ? ' вместе с комиссией' : '') :
    r.kind === 'point' && r.commission ? 'доход точки вместе с комиссией' : 'запись';
  if (!confirm('Удалить ' + what + ' на ' + moneyText(r.amount) + ' сум? Это нельзя отменить.')) return;
  e.saving = true; render();
  apiPost('deleteMoneyRecord', { id: eId(r) }).then(function () {
    state.edit = null; showToast('🗑 Запись удалена'); loadHints(); loadHistory(hState().month);
  }).catch(function (err) { e.saving = false; render(); onError(err); });
}
