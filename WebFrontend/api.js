var API_BASE_URL = 'https://script.google.com/macros/s/AKfycbwkdCjlR8Z7NhwXqLSC-ABv70yNDHLAjRffsfyyyVlTsyTHQBvn6Vn_qZv_qAHwZg/exec';

// Inside the Telegram Mini App the request is signed by Telegram (tgInitData),
// in a normal browser by the Google sign-in token (idToken).
function authParams() {
  var initData = getTelegramInitData();
  return initData ? { tgInitData: initData } : { idToken: getIdToken() || '' };
}

function apiGet(action, params) {
  var url = API_BASE_URL + '?action=' + encodeURIComponent(action);
  Object.keys(params || {}).forEach(function (key) {
    url += '&' + encodeURIComponent(key) + '=' + encodeURIComponent(params[key]);
  });
  var auth = authParams();
  Object.keys(auth).forEach(function (key) {
    url += '&' + key + '=' + encodeURIComponent(auth[key]);
  });
  return fetch(url).then(function (res) { return res.json(); }).then(function (data) {
    if (data && data.error) throw new Error(data.error);
    return data;
  });
}

// Reference data (locations, payment types, expense categories) is only
// ever edited by hand and rarely changes, but every apiGet still pays
// Apps Script's own web-app dispatch latency (container cold starts — this
// can run 2-60+ seconds regardless of what the call actually does, verified
// by timing a call that does zero server-side work). Caching this in the
// browser is the only layer that can hide that latency: return a cached
// copy instantly if one exists, and silently refresh it in the background
// for next time. Never use this for data that changes on its own (like
// stock counts) — only for sheets a human edits directly.
function apiGetCached(action, params, storageKey) {
  var cached = localStorage.getItem(storageKey);
  var fresh = apiGet(action, params).then(function (data) {
    try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch (e) {}
    return data;
  });
  if (cached) {
    fresh.catch(function () {});
    return Promise.resolve(JSON.parse(cached));
  }
  return fresh;
}

function apiPost(action, body) {
  var payload = Object.assign({ action: action }, authParams(), body);
  return fetch(API_BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  }).then(function (res) { return res.json(); }).then(function (data) {
    if (data && data.error) throw new Error(data.error);
    return data;
  });
}

// Нижние вкладки — только на первых экранах разделов. Внутри шага (пересчёт,
// оплата, подтверждение) их нет: там «Назад» и «Сохранить», чтобы случайное
// нажатие на вкладку не сбросило набранное.
var APP_VERSION = 16;
var TABS = [
  { id: 'home', href: 'index.html', title: 'Главная', icon: '<path d="M5 12l-2 0l9 -9l9 9l-2 0"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7"/><path d="M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6"/>' },
  { id: 'sales', href: 'sales.html', title: 'Продажа', icon: '<path d="M6 19m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M17 19m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M17 17h-11v-14h-2"/><path d="M6 5l14 1l-1 7h-13"/>' },
  { id: 'inventory', href: 'inventory.html', title: 'Товары', icon: '<path d="M12 3l8 4.5l0 9l-8 4.5l-8 -4.5l0 -9l8 -4.5"/><path d="M12 12l8 -4.5"/><path d="M12 12l0 9"/><path d="M12 12l-8 -4.5"/>' },
  { id: 'expense', href: 'expense.html', title: 'Расход', icon: '<path d="M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16l-3 -2l-2 2l-2 -2l-2 2l-2 -2l-3 2"/><path d="M14 8h-2.5a1.5 1.5 0 0 0 0 3h1a1.5 1.5 0 0 1 0 3h-2.5m2 0v1.5m0 -9v1.5"/>' },
];

function tabBarHtml(active) {
  return '<nav class="tabbar">' + TABS.map(function (t) {
    var on = t.id === active;
    return '<a class="tab' + (on ? ' on' : '') + '" href="' + (on ? '#' : t.href + '?v=' + APP_VERSION) + '"' + (on ? ' aria-current="page"' : '') + '>' +
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + t.icon + '</svg>' +
      '<span>' + t.title + '</span></a>';
  }).join('') + '</nav>';
}

// Низ первого экрана раздела: кнопки действия (если есть) и вкладки под ними.
function bottomDockHtml(active, actionsHtml) {
  return '<div class="footer dock">' + (actionsHtml ? '<div class="dock-actions">' + actionsHtml + '</div>' : '') + tabBarHtml(active) + '</div>';
}

// Кнопка «На главную» — больше не используется в шапках (её заменили вкладки).
function homeButtonHtml() {
  return '<a class="home-btn" href="index.html?v=6" aria-label="На главную"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 6l-6 6 6 6"></path></svg></a>';
}

// ── Поля с суммами: пробелы между тысячами прямо при наборе («1 250 000») ──
function moneyText(n) {
  var v = Math.round(Number(n) || 0);
  return (v < 0 ? '−' : '') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
// Число из поля с пробелами; пустое поле — NaN.
function moneyDigits(v) {
  var d = String(v == null ? '' : v).replace(/\D/g, '');
  return d === '' ? NaN : Number(d);
}
// Поле <input type="text" inputmode="numeric">: оставляет только цифры, ставит пробелы,
// курсор остаётся после той же цифры.
function bindMoneyInput(inp) {
  if (!inp || inp.__money) return;
  inp.__money = true;
  inp.addEventListener('input', function () {
    var before = inp.value.slice(0, inp.selectionStart || 0).replace(/\D/g, '').length;
    var d = inp.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);
    inp.value = d ? moneyText(Number(d)) : '';
    var pos = 0, seen = 0;
    while (pos < inp.value.length && seen < before) { if (/\d/.test(inp.value[pos])) seen++; pos++; }
    try { inp.setSelectionRange(pos, pos); } catch (e) {}
  });
}
function bindMoneyInputs(root) {
  (root || document).querySelectorAll('input[data-money]').forEach(bindMoneyInput);
}
