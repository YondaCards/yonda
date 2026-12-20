var OAUTH_CLIENT_ID = '22070188465-imf7lr80pmn2jet92ddt4937nccabu24.apps.googleusercontent.com';
var STORAGE_KEY = 'yonda_id_token';
// Пропуск на 30 дней от сервера (вместо часового токена Google). В localStorage:
// переживает закрытие вкладки и перезапуск иконки на экране iPhone.
var SESSION_KEY = 'yonda_session_v1';
var SESSION_RENEW_SEC = 7 * 86400; // за неделю до конца продлеваем в фоне

function readSession_() {
  try {
    var s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    return s && s.token && s.exp > Date.now() / 1000 + 60 ? s : null;
  } catch (err) { return null; }
}

function saveSession_(data) {
  if (!data || !data.session) return;
  currentIdToken = data.session;
  try { localStorage.setItem(SESSION_KEY, JSON.stringify({ token: data.session, exp: data.exp })); } catch (err) {}
}

// Обменять текущий токен (Google или старый пропуск) на новый пропуск.
// Сервер старой версии не знает createSession — тогда остаёмся на токене Google.
function requestSession_() {
  if (typeof apiGet !== 'function') return;
  apiGet('createSession', {}).then(saveSession_).catch(function () {});
}
var currentIdToken = null;
var authStarted = false;

function getTelegramWebApp() {
  return (window.Telegram && window.Telegram.WebApp) || null;
}

// Non-empty only when the page is opened as a Telegram Mini App.
function getTelegramInitData() {
  var tg = getTelegramWebApp();
  return tg && tg.initData ? tg.initData : '';
}

function isTelegramMiniApp() {
  return !!getTelegramInitData();
}

function getIdToken() {
  return currentIdToken;
}

function isTokenAuthError(err) {
  return /токен|доступ запрещ/i.test(err && err.message || '');
}

function signOut() {
  if (isTelegramMiniApp()) {
    // No Google sign-in inside Telegram: reloading would only repeat the same
    // refusal, so say what to do instead.
    var tg = getTelegramWebApp();
    var id = tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user.id : '';
    document.getElementById('app').innerHTML =
      '<div class="signin-wrap" style="text-align:center;">' +
        '<div style="font-size:16px;font-weight:700;">Нет доступа</div>' +
        '<div style="font-size:14px;color:oklch(0.55 0.01 250);">Закройте приложение и откройте снова. ' +
        'Если не помогло, попросите добавить ваш Telegram id' + (id ? ' <b>' + id + '</b>' : '') + ' в доступ.</div>' +
      '</div>';
    return;
  }
  currentIdToken = null;
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    // Storage unavailable (e.g. private browsing) — nothing to clear, proceed anyway.
  }
  location.reload();
}

function initAuth(onSignedIn) {
  // Called from the Google script's onload and onerror; run only once.
  if (authStarted) return;
  authStarted = true;
  if (isTelegramMiniApp()) {
    var tg = getTelegramWebApp();
    try {
      tg.ready();
      tg.expand();
      if (tg.setHeaderColor) tg.setHeaderColor('#fbfcfd');
      if (tg.setBackgroundColor) tg.setBackgroundColor('#fbfcfd');
    } catch (err) {
      // Older Telegram clients lack some of these calls; the app works without them.
    }
    onSignedIn();
    return;
  }
  if (typeof google === 'undefined' || !google.accounts) {
    document.getElementById('app').innerHTML = '<div class="signin-wrap"><div style="font-size:15px;">Не удалось загрузить вход Google. Обновите страницу.</div></div>';
    return;
  }
  var session = readSession_();
  if (session) {
    currentIdToken = session.token;
    if (session.exp - Date.now() / 1000 < SESSION_RENEW_SEC) requestSession_();
    onSignedIn();
    return;
  }
  var stored = null;
  try {
    stored = sessionStorage.getItem(STORAGE_KEY);
  } catch (err) {
    stored = null;
  }
  if (stored) {
    currentIdToken = stored;
    onSignedIn();
    return;
  }
  google.accounts.id.initialize({
    client_id: OAUTH_CLIENT_ID,
    callback: function (response) {
      currentIdToken = response.credential;
      try {
        sessionStorage.setItem(STORAGE_KEY, currentIdToken);
      } catch (err) {
        // Storage unavailable (e.g. private browsing) — keep the token in
        // memory only and let sign-in proceed regardless.
      }
      requestSession_(); // в фоне: экран открывается сразу, пропуск подменит токен Google
      onSignedIn();
    }
  });
  google.accounts.id.renderButton(
    document.getElementById('signin-button'),
    { theme: 'outline', size: 'large' }
  );
}
