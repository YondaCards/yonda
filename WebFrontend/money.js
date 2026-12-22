// Вкладка «Деньги»: режимы «Доход» и «Перевод» (режим «Расход» — в expense.html).
// Пишет через форму: submitIncome / submitTransfer. Общие state, render, escapeHtml, showToast — со страницы.
var MONEY_SETUP_KEY = 'yonda_moneySetup_v1';

function mInc() { return state.inc || (state.inc = { note: '', amount: '', category: null, paymentType: null }); }
function mTr() { return state.tr || (state.tr = { amount: '', from: null, to: null, comm: '', commMode: 'pct' }); }
function mNum(v) { var d = moneyDigits(v); return isNaN(d) ? 0 : d; }
function mAccBalance(name) {
  var b = state.hints && state.hints.accountBalances;
  if (b && name in b) return b[name];
  var a = ((state.money && state.money.accounts) || []).filter(function (x) { return x.name === name; })[0];
  return a ? a.balance : null;
}
function mCommission() {
  var t = mTr(), amt = mNum(t.amount);
  var v = Number(String(t.comm).replace(',', '.').replace(/\s/g, ''));
  if (!isFinite(v) || v <= 0) return 0;
  return t.commMode === 'pct' ? Math.round(amt * v / 100) : Math.round(v);
}
function mCanSubmit() {
  if (state.submitting) return false;
  if (state.mode === 'income') { var i = mInc(); return !!(i.category && i.paymentType && mNum(i.amount) > 0); }
  var t = mTr(), c = mCommission(), a = mNum(t.amount);
  return !!(t.from && t.to && t.from !== t.to && a > 0 && c < a);
}
function mSubmitLabel() {
  if (state.submitting) return 'Записываем…';
  if (state.mode === 'income') { var i = mInc(); return mCanSubmit() ? 'Записать доход · ' + moneyText(mNum(i.amount)) : 'Записать доход'; }
  var a = mNum(mTr().amount);
  return a > 0 ? 'Перевести ' + moneyText(a) : 'Перевести';
}

function moneyBodyHtml() {
  if (state.moneyError) return '<div class="spinner">Не удалось загрузить счета и категории.</div><button class="btn-ghost" id="money-retry">Повторить</button>';
  if (!state.money) return '<div class="spinner">Загрузка…</div>';
  return state.mode === 'income' ? mIncomeHtml() : mTransferHtml();
}

function mIncomeHtml() {
  var i = mInc(), m = state.money;
  return '<div class="exp-label">Сумма</div>' +
    '<input class="exp-amount" type="text" inputmode="numeric" data-money placeholder="0" id="m-amount" value="' + (mNum(i.amount) ? moneyText(mNum(i.amount)) : '') + '">' +
    '<div class="exp-label">Категория' + (i.category ? '' : ' <span class="exp-muted">— выберите</span>') + '</div><div class="exp-cats">' +
      m.incomeCategories.map(function (c) { return '<button class="' + (i.category === c ? 'on' : '') + '" data-m-cat="' + escapeAttr(c) + '">' + escapeHtml(c) + '</button>'; }).join('') + '</div>' +
    '<div class="exp-label">Оплата</div>' + m.incomePaymentTypes.map(function (p) {
      var on = i.paymentType === p.type, bal = balanceOf(p.type);
      return '<button class="exp-row' + (on ? ' on' : '') + '" data-m-pay="' + escapeAttr(p.type) + '"><span>' + escapeHtml(p.type) + '</span><b>' + (bal === null ? '' : moneyText(bal)) + '</b><i>' + (on ? '✓' : '') + '</i></button>';
    }).join('') +
    '<div class="exp-label">Описание</div>' +
    '<input class="name-input" style="width:100%;" type="text" autocomplete="off" placeholder="Печать фото, возврат…" id="m-note" value="' + escapeAttr(i.note) + '">' +
    '<div class="exp-muted" style="font-size:12px;margin-top:8px;">Payme и Click записывает бот. Доход точек вносится в разделе «Точки».</div>';
}

function mTransferHtml() {
  var t = mTr(), accs = state.money.accounts;
  var row = function (attr, a, on, off) {
    var bal = mAccBalance(a.name);
    return '<button class="exp-row' + (on ? ' on' : '') + '"' + (off ? ' disabled style="opacity:.35;"' : '') + ' ' + attr + '="' + escapeAttr(a.name) + '"><span>' + escapeHtml(a.name) + '</span><b>' + (bal === null ? '' : moneyText(bal)) + '</b><i>' + (on ? '✓' : '') + '</i></button>';
  };
  return '<div class="exp-label">Сумма</div>' +
    '<input class="exp-amount" type="text" inputmode="numeric" data-money placeholder="0" id="m-amount" value="' + (mNum(t.amount) ? moneyText(mNum(t.amount)) : '') + '">' +
    '<div class="exp-label">Откуда</div>' + accs.map(function (a) { return row('data-m-from', a, t.from === a.name, false); }).join('') +
    '<div class="exp-label">Куда</div>' + accs.map(function (a) { return row('data-m-to', a, t.to === a.name, t.from === a.name); }).join('') +
    '<div class="exp-label">Комиссия <span class="exp-muted">— необязательно</span></div>' +
    '<div style="display:flex;gap:8px;align-items:center;"><input class="name-input" style="flex:1;" type="text" inputmode="decimal" placeholder="0" id="m-comm" value="' + escapeAttr(t.comm) + '">' +
      '<div class="gd-seg" style="width:110px;"><button class="' + (t.commMode === 'sum' ? 'on' : '') + '" data-m-cmode="sum">сум</button><button class="' + (t.commMode === 'pct' ? 'on' : '') + '" data-m-cmode="pct">%</button></div></div>' +
    '<div id="m-summary">' + mSummaryHtml() + '</div>';
}

function mSummaryHtml() {
  if (state.mode !== 'transfer') return '';
  var t = mTr(), a = mNum(t.amount), c = mCommission();
  var warn = '';
  if (a > 0 && c >= a) warn = '<div class="exp-warn">Комиссия должна быть меньше суммы перевода</div>';
  var bal = t.from ? mAccBalance(t.from) : null;
  if (!warn && bal !== null && a > 0 && a + c > bal) warn = '<div class="exp-warn">На «' + escapeHtml(t.from) + '» по учёту только ' + moneyText(bal) + ' сум — проверьте счёт</div>';
  if (!(a > 0) || !c) return warn;
  var line = function (l, v, strong) { return '<div style="display:flex;justify-content:space-between;' + (strong ? 'font-weight:800;' : '') + '"><span' + (strong ? '' : ' class="exp-muted"') + '>' + l + '</span><span>' + v + '</span></div>'; };
  return '<div style="margin-top:10px;background:oklch(0.97 0.004 250);border-radius:11px;padding:10px 12px;font-size:13.5px;display:flex;flex-direction:column;gap:4px;">' +
    line('Придёт' + (t.to ? ' на «' + escapeHtml(t.to) + '»' : ''), moneyText(a)) +
    line('Комиссия' + (t.commMode === 'pct' ? ' ' + escapeHtml(String(t.comm).replace('.', ',')) + '%' : ''), moneyText(c)) +
    line('Спишется' + (t.from ? ' с «' + escapeHtml(t.from) + '»' : ''), moneyText(a + c), true) + '</div>' + warn;
}

function mRefresh() {
  var s = document.getElementById('m-summary'); if (s) s.innerHTML = mSummaryHtml();
  var btn = document.getElementById('submit-expense'); if (btn) { btn.disabled = !mCanSubmit(); btn.innerHTML = mSubmitLabel(); }
}

function bindMoney() {
  var app = document.getElementById('app');
  var on = function (sel, fn) { app.querySelectorAll(sel).forEach(function (b) { b.onclick = function () { fn(b); render(); }; }); };
  on('[data-m-cat]', function (b) { mInc().category = b.getAttribute('data-m-cat'); });
  on('[data-m-pay]', function (b) { mInc().paymentType = b.getAttribute('data-m-pay'); });
  on('[data-m-from]', function (b) { var t = mTr(); t.from = b.getAttribute('data-m-from'); if (t.to === t.from) t.to = null; });
  on('[data-m-to]', function (b) { mTr().to = b.getAttribute('data-m-to'); });
  on('[data-m-cmode]', function (b) { mTr().commMode = b.getAttribute('data-m-cmode'); });
  var retry = document.getElementById('money-retry'); if (retry) retry.onclick = loadMoneySetup;
  var amount = document.getElementById('m-amount');
  if (amount) {
    bindMoneyInput(amount);
    amount.addEventListener('input', function () { (state.mode === 'income' ? mInc() : mTr()).amount = String(moneyDigits(amount.value) || ''); mRefresh(); });
  }
  var note = document.getElementById('m-note'); if (note) note.oninput = function () { mInc().note = note.value; };
  var comm = document.getElementById('m-comm');
  if (comm) comm.oninput = function () { comm.value = comm.value.replace(/[^\d.,]/g, ''); mTr().comm = comm.value; mRefresh(); };
  document.getElementById('submit-expense').onclick = onSubmitMoney;
}

function onSubmitMoney() {
  if (!mCanSubmit()) return;
  var income = state.mode === 'income', sent, action, item;
  if (income) {
    var i = mInc();
    sent = { category: i.category, amount: mNum(i.amount), paymentType: i.paymentType, note: i.note.trim() };
    action = 'submitIncome';
    item = { kind: 'income', ms: Date.now(), amount: sent.amount, paymentType: sent.paymentType, category: sent.category, note: sent.note };
  } else {
    var t = mTr();
    sent = { from: t.from, to: t.to, amount: mNum(t.amount), commission: mCommission() };
    action = 'submitTransfer';
    item = { kind: 'transfer', ms: Date.now(), amount: sent.amount, from: sent.from, to: sent.to };
  }
  state.submitting = true; mRefresh();
  apiPost(action, sent).then(function () {
    state.submitting = false;
    if (state.hints) state.hints.moneyRecent = [item].concat(state.hints.moneyRecent || []).slice(0, 20);
    if (income) {
      state.inc = { note: '', amount: '', category: null, paymentType: null };
      showToast('✓ Доход записан: ' + (sent.note || sent.category) + ' · ' + moneyText(sent.amount) + ' сум · ' + sent.paymentType);
    } else {
      state.tr = { amount: '', from: null, to: null, comm: '', commMode: mTr().commMode };
      showToast('✓ Перевод: ' + sent.from + ' → ' + sent.to + ' · ' + moneyText(sent.amount) + ' сум' + (sent.commission ? ', комиссия ' + moneyText(sent.commission) : ''));
    }
    loadHints(); // остатки и история — уже с этой записью
  }).catch(function (err) { state.submitting = false; mRefresh(); onError(err); });
}

function loadMoneySetup() {
  state.moneyError = null;
  apiGetCached('getMoneySetup', {}, MONEY_SETUP_KEY)
    .then(function (d) { state.money = d; if (state.mode !== 'expense') render(); })
    .catch(function (err) {
      if (isTokenAuthError(err)) { onError(err); return; }
      state.moneyError = true; if (state.mode !== 'expense') render();
    });
}
