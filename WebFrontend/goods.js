// Раздел «Товары»: сначала остатки, внизу действия Приход / Переместить / Пересчёт / Списать.
// Каждое действие: склад → товары → проверка → сохранить. Закрытие выезда и экран
// «Сохранено» — в inventory.html (openCloseTrip, renderConfirm).
var STOCK_CACHE_KEY = 'yonda_stockOverview_v1';
var GD_TITLES = { in: 'Приход', move: 'Перемещение', count: 'Пересчёт', out: 'Списание' };
var GD_REASONS = ['Брак', 'Подарок', 'Образец'];
var GD_SHORT = { 'Основной склад': 'Основной', 'Teplo Store (TAS)': 'TAS', 'Teplo Store (SKD)': 'SKD', 'Human House': 'HH', 'Ethno Gallery': 'Ethno' };

var G = { data: null, loading: false, kind: 'goods', loc: 'all', q: '', open: {}, item: null, flow: null, hist: null, toast: '', dirty: true };

function gdEsc(s) { return escapeHtml(s == null ? '' : s); }
function gdAttr(s) { return escapeAttr(s == null ? '' : s); }
function gdPos(n) { return n > 0 ? n : 0; }
function gdShort(l) { return GD_SHORT[l] || l; }
function gdMatch(name, q) {
  q = String(q || '').trim().toLowerCase().replace(/ё/g, 'е');
  return !q || String(name).toLowerCase().replace(/ё/g, 'е').indexOf(q) !== -1;
}
function gdPlural(n, a, b, c) { var x = Math.abs(n) % 100, y = x % 10; if (x > 10 && x < 20) return c; if (y === 1) return a; if (y >= 2 && y <= 4) return b; return c; }
function gdItem(name) { return (G.data.items || []).filter(function (x) { return x.name === name; })[0]; }
function gdStockOf(loc) { return (G.data.items || []).reduce(function (s, it) { return s + gdPos(it.by[loc] || 0); }, 0); }
function gdInStock(it) { return G.data.locations.reduce(function (s, l) { return s + gdPos(it.by[l] || 0); }, 0); }
function gdHasNeg(it) { return G.data.locations.some(function (l) { return (it.by[l] || 0) < 0; }); }
function gdVisibleItems() { return (G.data.items || []).filter(function (it) { return !it.archived || G.data.locations.some(function (l) { return it.by[l]; }); }); }

// ── загрузка ──
function gdLoad() {
  if (!G.data) { try { G.data = JSON.parse(localStorage.getItem(STOCK_CACHE_KEY) || 'null'); } catch (e) {} }
  G.loading = true; G.dirty = false;
  apiGet('getStockOverview', {}).then(function (d) {
    G.data = d; G.loading = false;
    try { localStorage.setItem(STOCK_CACHE_KEY, JSON.stringify(d)); } catch (e) {}
    if (state.screen === 'stock') goodsRender();
  }).catch(function (err) { G.loading = false; onError(err); });
}

// Группы по категориям «Справочники» со свёрткой; valFn — число в шапке группы.
function gdGrouped(items, open, q, valFn, rowFn) {
  var byCat = {}, cats = [];
  items.forEach(function (it) {
    var c = it.category || 'Подарки и прочее';
    if (!byCat[c]) { byCat[c] = []; cats.push(c); }
    byCat[c].push(it);
  });
  cats.sort(function (a, b) { var ia = CATEGORY_ORDER.indexOf(a), ib = CATEGORY_ORDER.indexOf(b); return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib); });
  if (!cats.length) return '<div class="gd-note">Ничего не найдено</div>';
  return cats.map(function (c) {
    var list = byCat[c], isOpen = q || open[c] !== false;
    var sum = list.reduce(function (s, it) { return s + valFn(it); }, 0);
    return '<button type="button" class="gd-grp" data-g="' + gdAttr(c) + '"><span>' + (isOpen ? '▾ ' : '▸ ') + gdEsc(c) + ' · ' + list.length + '</span><span>' + sum + ' шт</span></button>' +
      (isOpen ? list.map(rowFn).join('') : '');
  }).join('');
}

// ── главный экран: остатки ──
function gdStockHtml() {
  var head = '<div class="gd-hd"><div class="gd-hrow"><div class="gd-seg"><button class="' + (G.kind === 'goods' ? 'on' : '') + '" data-kind="goods">Товары</button>' +
    '<button class="' + (G.kind === 'mat' ? 'on' : '') + '" data-kind="mat">Материалы</button></div><button type="button" class="gd-link" data-hist>История</button></div>' +
    '<input class="gd-search" placeholder="Найти" value="' + gdAttr(G.q) + '" data-q>';
  if (!G.data) return '<div class="screen gd-screen">' + head + '</div><div class="spinner" style="flex:1;">Загружаем остатки…</div>' + bottomDockHtml('inventory') + '</div>';

  if (G.kind === 'mat') {
    var mats = G.data.materials || [];
    var low = mats.filter(function (m) { return m.min && m.current < m.min; }).length;
    var rows = mats.filter(function (m) { return gdMatch(m.name, G.q); }).map(function (m) {
      var isLow = m.min && m.current < m.min;
      return '<div class="gd-row"><span class="gd-nm"><b>' + gdEsc(m.name) + (isLow ? '<span class="gd-badge">мало</span>' : '') + '</b><small>' + (m.min ? 'минимум ' + m.min + ' ' + gdEsc(m.unit) : 'минимум не задан') + '</small></span>' +
        '<span class="gd-q">' + m.current + '</span><span class="gd-unit">' + gdEsc(m.unit) + '</span></div>';
    }).join('');
    return '<div class="screen gd-screen">' + head + '</div><div class="gd-list">' + (rows || '<div class="gd-note">Ничего не найдено</div>') +
      '<div class="gd-note">Меньше минимального запаса: ' + low + '.</div></div>' +
      bottomDockHtml('inventory', '<div class="gd-acts" style="grid-template-columns:1fr 1fr;"><button class="main" data-mflow="in">＋ Приход</button><button data-mflow="count">✓ Пересчёт</button></div>') + '</div>';
  }

  var locs = G.data.locations.filter(function (l) { return gdStockOf(l) > 0 || l === G.loc; });
  var neg = (G.data.items || []).filter(gdHasNeg);
  var chips = '<div class="gd-chips">' + [['all', 'Все', G.data.locations.reduce(function (s, l) { return s + gdStockOf(l); }, 0)]]
    .concat(locs.map(function (l) { return [l, gdShort(l), gdStockOf(l)]; }))
    .map(function (c) { return '<button class="' + (G.loc === c[0] ? 'on' : '') + '" data-l="' + gdAttr(c[0]) + '">' + gdEsc(c[1]) + '<b>' + c[2] + '</b></button>'; }).join('') +
    (neg.length ? '<button class="negc' + (G.loc === 'neg' ? ' on' : '') + '" data-l="neg">В минусе<b>' + neg.length + '</b></button>' : '') + '</div>';
  var isNeg = G.loc === 'neg', all = G.loc === 'all';
  var val = function (it) {
    if (all) return gdInStock(it);
    if (isNeg) return G.data.locations.reduce(function (s, l) { return s + Math.min(0, it.by[l] || 0); }, 0);
    return it.by[G.loc] || 0;
  };
  var items = gdVisibleItems().filter(function (it) {
    return gdMatch(it.name, G.q) && (isNeg ? gdHasNeg(it) : all ? gdInStock(it) > 0 : (it.by[G.loc] || 0) !== 0);
  });
  var row = function (it) {
    var where = G.data.locations.filter(function (l) { return isNeg ? (it.by[l] || 0) < 0 : (it.by[l] || 0) > 0; })
      .map(function (l) { return gdShort(l) + ' ' + it.by[l]; }).join(' · ');
    var v = val(it);
    return '<button type="button" class="gd-row" data-it="' + gdAttr(it.name) + '"><span class="gd-nm"><b>' + gdEsc(it.name) + '</b>' + (all || isNeg ? '<small>' + gdEsc(where) + '</small>' : '') + '</span>' +
      '<span class="gd-q' + (v < 0 ? ' neg' : '') + '">' + v + '</span></button>';
  };
  var hidden = gdVisibleItems().filter(function (it) { return gdInStock(it) === 0 && !gdHasNeg(it); }).length;
  var tripLeft = gdStockOf(MARKET_LOCATION);
  var trip = tripLeft > 0 && (all || G.loc === MARKET_LOCATION) && !G.q ? '<div class="gd-trip"><div class="l">Выезд открыт</div>' +
    '<div class="t">' + gdEsc(G.data.tripName || 'Маркет') + ' · на маркете ' + tripLeft + ' шт</div>' +
    '<div class="gd-btn2"><button data-trip="interim" class="w">Сверка дня</button><button data-trip="final" class="d">Закрыть выезд</button></div></div>' : '';
  var sheet = '';
  if (G.item) {
    var it = gdItem(G.item);
    if (it) sheet = '<div class="gd-sheet-bg" data-close><div class="gd-sheet"><h3>' + gdEsc(it.name) + '</h3><div class="gd-sub">В наличии ' + gdInStock(it) + ' шт' + (it.category ? ' · ' + gdEsc(it.category) : '') + '</div>' +
      G.data.locations.filter(function (l) { return it.by[l]; }).map(function (l) { return '<div class="gd-locrow"><span>' + gdEsc(l) + '</span><b class="' + (it.by[l] < 0 ? 'neg' : '') + '">' + it.by[l] + '</b></div>'; }).join('') +
      (gdHasNeg(it) ? '<div class="gd-note">Минус обычно значит, что продали раньше, чем записали приход или перемещение. Поправит пересчёт.</div>' : '') +
      '<div class="gd-btn2"><button data-sh="count">Пересчитать</button><button class="p" data-sh="move">Переместить</button></div></div></div>';
  }
  return '<div class="screen gd-screen">' + head + chips + '</div>' +
    '<div class="gd-list">' + trip + gdGrouped(items, G.open, G.q, val, row) +
    (isNeg ? '<div class="gd-note">Пересчитайте эти позиции на складе, и минус исчезнет.</div>' : (hidden ? '<div class="gd-note">Не показаны ' + hidden + ' ' + gdPlural(hidden, 'позиция', 'позиции', 'позиций') + ' с нулём на всех складах. Их можно найти поиском в приходе и пересчёте.</div>' : '')) +
    (G.loading ? '<div class="gd-note">Обновляем…</div>' : '') + '</div>' +
    bottomDockHtml('inventory', '<div class="gd-acts"><button data-go="in">＋ Приход</button><button class="main" data-go="move">⇄ Переместить</button><button data-go="count">✓ Пересчёт</button><button data-go="out">− Списать</button></div>') +
    sheet + '</div>';
}

// ── действие ──
function gdStartFlow(mode, preset) {
  var loc = G.loc === 'all' || G.loc === 'neg' ? null : G.loc;
  var f = { mode: mode, q: '', open: {}, qty: {}, fact: {}, review: false, src: 'Производство', reason: 'Брак', rest: 'keep', customItems: [], saleRecon: false, saleDate: todayIso(), tripName: G.data.tripName || getTripName() || '' };
  f.from = mode === 'in' ? MAIN_LOCATION : (loc || MAIN_LOCATION);
  if (mode === 'move') f.to = f.from === MARKET_LOCATION ? MAIN_LOCATION : MARKET_LOCATION;
  if (preset) {
    var it = gdItem(preset);
    if (!loc && it) {
      f.from = G.data.locations.slice().sort(function (a, b) { return (it.by[b] || 0) - (it.by[a] || 0); })[0];
      if (mode === 'move') f.to = f.from === MARKET_LOCATION ? MAIN_LOCATION : MARKET_LOCATION;
    }
    f.q = preset;
    if (mode === 'move' && it && (it.by[f.from] || 0) > 0) f.qty[preset] = 1;
  }
  G.flow = f; G.item = null; goodsRender(); window.scrollTo(0, 0);
}
function gdStartMatFlow(mode) {
  G.flow = { mode: mode, mat: true, q: '', open: {}, qty: {}, fact: {}, review: false, rest: 'keep', src: 'Закупка', customItems: [] };
  goodsRender();
}
function gdHave(f, name) {
  if (f.mat) { var m = G.data.materials.filter(function (x) { return x.name === name; })[0]; return m ? m.current : 0; }
  var it = gdItem(name); return it ? (it.by[f.from] || 0) : 0;
}
function gdCountPool(f) { return f.mat ? G.data.materials : gdVisibleItems().filter(function (it) { return (it.by[f.from] || 0) !== 0; }); }
function gdUntouched(f) { return gdCountPool(f).filter(function (it) { return f.fact[it.name] === undefined || f.fact[it.name] === ''; }); }
function gdChanges(f) {
  if (f.mode === 'count') {
    var list = Object.keys(f.fact).filter(function (k) { return f.fact[k] !== '' && !isNaN(Number(f.fact[k])) && Number(f.fact[k]) !== gdHave(f, k); })
      .map(function (k) { var h = gdHave(f, k), d = Number(f.fact[k]) - h; return { name: k, label: (d > 0 ? '+' : '−') + Math.abs(d), sub: 'в учёте ' + h + ' → ' + Number(f.fact[k]), fact: Number(f.fact[k]) }; });
    if (f.rest === 'zero') gdUntouched(f).forEach(function (it) { var h = gdHave(f, it.name); if (h > 0) list.push({ name: it.name, label: '−' + h, sub: 'в учёте ' + h + ' → 0', fact: 0 }); });
    return list;
  }
  return Object.keys(f.qty).filter(function (k) { return f.qty[k] > 0; }).map(function (k) { return { name: k, label: (f.mode === 'out' ? '−' : f.mode === 'in' ? '+' : '') + f.qty[k], qty: f.qty[k] }; });
}
function gdNewItems(f) {
  return f.customItems.filter(function (c) { return String(c.name || '').trim() && Number(c.fact) > 0; });
}
function gdLocOpts(sel, skip) {
  return G.data.locations.filter(function (l) { return l !== skip; }).map(function (l) { return '<option value="' + gdAttr(l) + '"' + (l === sel ? ' selected' : '') + '>' + gdEsc(l) + '</option>'; }).join('');
}
function gdStepper(name, n) {
  return '<span class="gd-step' + (n ? ' on' : '') + '"><button type="button" data-m="' + gdAttr(name) + '">−</button><input inputmode="numeric" data-sv="' + gdAttr(name) + '" value="' + (n || '') + '" placeholder="0"><button type="button" data-p="' + gdAttr(name) + '">+</button></span>';
}
function gdFactCell(name, have, v) {
  var d = v === '' || v === undefined ? '' : Number(v) - have;
  return '<span class="gd-dd" style="color:' + (d < 0 ? 'oklch(0.55 0.18 25)' : 'oklch(0.5 0.14 150)') + '" data-dd="' + gdAttr(name) + '">' + (d === '' || isNaN(d) ? '' : d === 0 ? '✓' : (d > 0 ? '+' : '−') + Math.abs(d)) + '</span>' +
    '<input class="gd-fact' + (v !== '' && v !== undefined ? ' on' : '') + '" inputmode="numeric" placeholder="—" data-fact="' + gdAttr(name) + '" value="' + gdAttr(v === undefined ? '' : v) + '">';
}
function gdSub(f) {
  if (f.mat) return 'Материалы';
  if (f.mode === 'move') return f.from + ' → ' + f.to;
  if (f.mode === 'in') return f.src + ' → ' + MAIN_LOCATION;
  return f.from;
}
function gdTripNeeded(f) { return !f.mat && ((f.mode === 'move' && (f.from === MARKET_LOCATION || f.to === MARKET_LOCATION)) || (f.mode === 'out' && f.from === MARKET_LOCATION)); }

function gdFlowHtml() {
  var f = G.flow, ch = gdChanges(f), nw = f.mode === 'in' || f.mode === 'count' ? gdNewItems(f) : [];
  var units = ch.reduce(function (s, c) { return s + (c.qty || 0); }, 0) + nw.reduce(function (s, c) { return s + Number(c.fact); }, 0);
  if (f.review) return gdReviewHtml(f, ch, nw, units);
  var title = GD_TITLES[f.mode] + (f.mat ? ' материалов' : '');
  var head = '<div class="header"><button class="back-btn" data-fb>' + backIcon() + '</button><div><div class="title">' + title + '</div><div class="subtitle">' + gdEsc(gdSub(f)) + '</div></div></div><div class="gd-hd" style="padding-top:0;">';
  if (!f.mat && f.mode === 'move') head += '<div class="gd-route"><select data-sel="from">' + gdLocOpts(f.from) + '</select><button type="button" data-swap>⇄</button><select data-sel="to">' + gdLocOpts(f.to, f.from) + '</select></div>';
  else if (f.mode === 'in') head += '<div class="gd-seg" style="margin-top:4px;">' + (f.mat ? ['Закупка', 'Подарок'] : ['Производство', 'Закупка']).map(function (x) { return '<button class="' + (f.src === x ? 'on' : '') + '" data-src="' + x + '">' + x + '</button>'; }).join('') + '</div>' +
    (f.mat ? '' : '<div class="gd-note" style="padding:6px 2px 0;">Приход всегда на «' + MAIN_LOCATION + '».</div>');
  else if (!f.mat) head += '<div class="gd-route"><span>Склад</span><select data-sel="from">' + gdLocOpts(f.from) + '</select></div>' +
    (f.mode === 'out' ? '<div class="gd-chips">' + GD_REASONS.map(function (r) { return '<button class="' + (f.reason === r ? 'on' : '') + '" data-rs="' + r + '">' + r + '</button>'; }).join('') + '</div>' : '') +
    (f.mode === 'count' && f.from === MAIN_LOCATION ? '<label class="gd-toggle">Это сверка продаж открыток <input type="checkbox" data-salerecon' + (f.saleRecon ? ' checked' : '') + '></label>' +
      (f.saleRecon ? '<label class="gd-toggle">Дата продаж <input type="date" data-saledate value="' + gdAttr(f.saleDate) + '"></label>' : '') : '');
  head += '<input class="gd-search" placeholder="' + (f.mode === 'count' && !f.mat ? 'Найти в каталоге' : 'Найти') + '" data-fq value="' + gdAttr(f.q) + '"></div>';

  var body;
  if (f.mat) {
    body = G.data.materials.filter(function (m) { return gdMatch(m.name, f.q); }).map(function (m) {
      if (f.mode === 'count') return '<div class="gd-row"><span class="gd-nm"><b>' + gdEsc(m.name) + '</b><small>в учёте ' + m.current + ' ' + gdEsc(m.unit) + '</small></span>' + gdFactCell(m.name, m.current, f.fact[m.name]) + '</div>';
      return '<div class="gd-row"><span class="gd-nm"><b>' + gdEsc(m.name) + '</b><small>сейчас ' + m.current + ' ' + gdEsc(m.unit) + '</small></span>' + gdStepper(m.name, f.qty[m.name] || 0) + '</div>';
    }).join('') || '<div class="gd-note">Ничего не найдено</div>';
  } else {
    var row = function (it) {
      var have = it.by[f.from] || 0;
      if (f.mode === 'count') return '<div class="gd-row"><span class="gd-nm"><b>' + gdEsc(it.name) + '</b><small>в учёте ' + have + '</small></span>' + gdFactCell(it.name, have, f.fact[it.name]) + '</div>';
      var info = f.mode === 'in' ? 'сейчас ' + have : 'есть ' + have + (f.mode === 'move' && it.by[f.to] ? ' · там ' + it.by[f.to] : '');
      return '<div class="gd-row"><span class="gd-nm"><b>' + gdEsc(it.name) + '</b><small>' + info + '</small></span>' + gdStepper(it.name, f.qty[it.name] || 0) + '</div>';
    };
    var pool = f.mode === 'in' ? gdVisibleItems().filter(function (it) { return !it.archived; })
      : f.mode === 'count' ? (f.q ? gdVisibleItems() : gdVisibleItems().filter(function (it) { return (it.by[f.from] || 0) !== 0 || f.fact[it.name] !== undefined; }))
      : gdVisibleItems().filter(function (it) { return (it.by[f.from] || 0) > 0; });
    body = gdGrouped(pool.filter(function (it) { return gdMatch(it.name, f.q); }), f.open, f.q, function (it) { return gdPos(it.by[f.from] || 0); }, row);
  }
  var extra = '';
  if (!f.mat && (f.mode === 'in' || f.mode === 'count')) {
    extra = f.customItems.map(function (ci) {
      return '<div class="row"><input class="name-input" type="text" placeholder="Название новой позиции" data-custom-name="' + ci.id + '" value="' + gdAttr(ci.name) + '">' +
        '<input class="fact-input" style="width:64px;" inputmode="numeric" placeholder="шт" data-custom-fact="' + ci.id + '" value="' + gdAttr(ci.fact) + '">' +
        '<button class="remove-btn" data-remove-custom="' + ci.id + '">' + removeIcon() + '</button></div>' + newProductExtraHtml(ci, G.data.items);
    }).join('') + '<button type="button" class="gd-newbtn" data-add-custom>＋ Новая позиция</button>';
  }
  var hint = f.mode === 'move' && f.from === MARKET_LOCATION ? '<div class="gd-hint">Возвращаете с маркета всё? Лучше <a href="#" data-trip="final">закройте выезд</a>: он сам вернёт остаток на склад и спишет проданное.</div>' : '';
  var note = f.mode === 'count' && !f.mat && !f.q ? '<div class="gd-note">Есть товар, которого нет в списке? Найдите его поиском: он ищет по всему каталогу.</div>'
    : (f.mode === 'move' || f.mode === 'out') ? '<div class="gd-note">Показаны только товары, которые есть на «' + gdEsc(f.from) + '».</div>' : '';
  var n = ch.length + nw.length;
  var label = f.mode === 'count' ? (n ? 'Дальше · расхождений: ' + n : 'Дальше') : (n ? 'Дальше · ' + n + ' поз. · ' + units + ' шт' : 'Выберите ' + (f.mat ? 'материалы' : 'товары'));
  var can = n || f.mode === 'count';
  return '<div class="screen gd-screen">' + head + '<div class="gd-list">' + hint + body + extra + note + '</div>' +
    '<div class="footer"><button class="primary-btn" data-next' + (can ? '' : ' disabled') + '>' + label + '</button></div></div>';
}

function gdReviewHtml(f, ch, nw, units) {
  var rest = '';
  if (f.mode === 'count') {
    var u = gdUntouched(f).filter(function (it) { return gdHave(f, it.name) > 0; });
    if (u.length) rest = '<div class="gd-hint"><b>Не посчитано: ' + u.length + ' ' + gdPlural(u.length, 'позиция', 'позиции', 'позиций') + '</b> (в учёте ' + u.reduce(function (s, it) { return s + gdHave(f, it.name); }, 0) + '). Что с ними?' +
      '<div class="gd-seg" style="background:#fff;margin-top:8px;"><button class="' + (f.rest === 'keep' ? 'on' : '') + '" data-rest="keep">Оставить как в учёте</button><button class="' + (f.rest === 'zero' ? 'on' : '') + '" data-rest="zero">Их нет — поставить 0</button></div></div>';
  }
  var rows = ch.map(function (c) { return '<div class="gd-row"><span class="gd-nm"><b>' + gdEsc(c.name) + '</b>' + (c.sub ? '<small>' + gdEsc(c.sub) + '</small>' : '') + '</span><span class="gd-q' + (/^−/.test(c.label) ? ' neg' : '') + '">' + c.label + '</span></div>'; }).join('') +
    nw.map(function (c) { return '<div class="gd-row"><span class="gd-nm"><b>' + gdEsc(c.name) + '</b><small>новая позиция · ' + gdEsc(c.category || 'без категории') + '</small></span><span class="gd-q">+' + Number(c.fact) + '</span></div>'; }).join('');
  var trip = gdTripNeeded(f) ? '<div class="gd-label">Название выезда</div><input class="gd-search" data-tripname value="' + gdAttr(f.tripName) + '">' +
    (f.mode === 'move' && f.to === MARKET_LOCATION ? '<div class="gd-note">После сохранения касса этого телефона будет продавать с «Маркет».</div>' : '') : '';
  var n = ch.length + nw.length;
  var btn = f.mode === 'count' ? 'Сохранить пересчёт · ' + n + ' поз.' : GD_TITLES[f.mode] + ' · ' + units + ' шт';
  return '<div class="screen gd-screen"><div class="header"><button class="back-btn" data-rb>' + backIcon() + '</button><div><div class="title">Проверьте</div><div class="subtitle">' +
    gdEsc(GD_TITLES[f.mode] + ' · ' + gdSub(f) + (f.mode === 'out' ? ' · ' + f.reason : '')) + '</div></div></div>' +
    '<div class="gd-list">' + rest + (rows || '<div class="gd-note">Изменений нет.</div>') + trip +
    (f.mode === 'out' ? '<div class="gd-note">В примечание запишется причина: «' + gdEsc(f.reason.toLowerCase()) + '».</div>' : '') + '</div>' +
    '<div class="footer"><button class="primary-btn" data-save' + (n ? '' : ' disabled') + '>' + btn + '</button></div></div>';
}

function gdSave(btn) {
  var f = G.flow, ch = gdChanges(f), nw = gdNewItems(f);
  if (f.mode === 'in' && !f.mat) {
    var noCat = newProductsMissingCategory(nw);
    if (noCat.length) { alert('Выберите категорию для новой позиции: ' + noCat.join(', ')); return; }
  }
  var tripName = gdTripNeeded(f) ? String(f.tripName || '').trim() : '';
  if (gdTripNeeded(f) && !tripName) { alert('Введите название выезда'); return; }
  var p;
  if (f.mat && f.mode === 'in') p = apiPost('submitMaterialsIncome', { items: ch.map(function (c) { return { name: c.name, quantity: c.qty }; }), source: f.src });
  else if (f.mode === 'count') p = apiPost('submitInventory', {
    kind: f.mat ? 'materials' : 'products', location: f.mat ? '' : f.from,
    counts: ch.map(function (c) { return { name: c.name, fact: String(c.fact) }; }),
    newItems: nw.map(function (c) { return { name: String(c.name).trim(), fact: c.fact, category: c.category || '', series: c.series || '', price: c.price || '' }; }),
    isSaleReconciliation: !f.mat && f.from === MAIN_LOCATION && f.saleRecon, saleDate: f.saleDate,
  });
  else p = apiPost('submitStockMovement', {
    movement: f.mode === 'in' ? 'production' : f.mode === 'move' ? 'transfer' : 'writeoff',
    location: f.mode === 'in' ? MAIN_LOCATION : f.mode === 'out' ? f.from : '', from: f.mode === 'move' ? f.from : '', to: f.mode === 'move' ? f.to : '',
    items: ch.map(function (c) { return { name: c.name, quantity: c.qty }; }),
    newItems: f.mode === 'in' ? nw.map(function (c) { return { name: String(c.name).trim(), quantity: c.fact, category: c.category || '', series: c.series || '', price: c.price || '' }; }) : [],
    tripName: tripName, opType: f.mode === 'in' ? (f.src === 'Закупка' ? 'Заказ у поставщиков' : 'Производство') : '', reason: f.mode === 'out' ? f.reason : '',
  });
  btn.setAttribute('disabled', 'true'); btn.textContent = 'Сохраняем…';
  p.then(function () {
    if (f.mode === 'move' && f.to === MARKET_LOCATION) setSaleLocation(MARKET_LOCATION, tripName);
    else if (tripName) rememberTripName(tripName);
    G.toast = { text: '✓ Сохранено: ' + (GD_TITLES[f.mode] + (f.mat ? ' материалов' : '')).toLowerCase(), undo: !f.mat };
    G.flow = null; G.dirty = true; goodsRender();
    setTimeout(function () { if (G.toast) { G.toast = ''; if (state.screen === 'stock') goodsRender(); } }, 6000);
  }).catch(function (err) { btn.removeAttribute('disabled'); btn.textContent = 'Сохранить'; onError(err); });
}

// ── история ──
function gdOpenHistory() {
  G.hist = { list: null }; goodsRender();
  apiGet('getGoodsHistory', {}).then(function (list) { if (G.hist) { G.hist.list = list; goodsRender(); } }).catch(function (err) { G.hist = null; goodsRender(); onError(err); });
}
function gdTimeText(t) {
  var p = String(t).split(' '), d = p[0].split('-');
  return (p[0] === todayIso() ? 'Сегодня' : Number(d[2]) + '.' + d[1]) + ', ' + p[1];
}
function gdHistHtml() {
  var h = G.hist;
  var body = h.list === null ? '<div class="spinner">Загружаем историю…</div>' : !h.list.length ? '<div class="gd-note">Пока пусто.</div>' : h.list.map(function (g) {
    return '<div class="gd-hist' + (g.undone ? ' off' : '') + '"><small>' + gdEsc(gdTimeText(g.time)) + '</small><b>' + gdEsc(g.title) + '</b>' +
      '<small>' + g.positions + ' ' + gdPlural(g.positions, 'позиция', 'позиции', 'позиций') + ' · ' + g.units + ' шт</small>' +
      '<details><summary>Состав</summary>' + g.items.map(function (r) { return '<div class="gd-hi"><span>' + gdEsc(r.name) + '</span><b>' + r.qty + '</b></div>'; }).join('') + '</details>' +
      (g.undone ? '<div class="gd-off">Отменено</div>' : g.canUndo ? '<button type="button" data-undo="' + gdAttr(g.id) + '">Отменить</button>' : '') + '</div>';
  }).join('');
  return '<div class="screen gd-screen"><div class="header"><button class="back-btn" data-hb>' + backIcon() + '</button><div><div class="title">История</div><div class="subtitle">Движения товаров, кроме продаж кассы</div></div></div>' +
    '<div class="gd-list">' + body + '<div class="gd-note">Отменить можно только последнее действие: приложение запишет обратное движение, исходные строки останутся в таблице.</div></div></div>';
}

// ── отрисовка и события ──
function goodsRender() {
  if (G.dirty && !G.flow && !G.hist) gdLoad();
  var app = document.getElementById('app');
  var list = app.querySelector('.gd-list'), top = list ? list.scrollTop : 0;
  var keep = function () { var n = app.querySelector('.gd-list'); if (n) n.scrollTop = top; };
  app.innerHTML = (G.hist ? gdHistHtml() : G.flow && G.data ? gdFlowHtml() : gdStockHtml()) +
    (G.toast && !G.flow && !G.hist ? '<div class="gd-toast"><span>' + gdEsc(G.toast.text) + '</span>' + (G.toast.undo ? '<button type="button" data-tundo>Отменить</button>' : '') + '</div>' : '');
  var f = G.flow, $ = function (q) { return app.querySelectorAll(q); };
  var on = function (sel, fn) { $(sel).forEach(function (el) { el.onclick = function (e) { fn(el, e); }; }); };
  on('[data-kind]', function (b) { G.kind = b.dataset.kind; G.q = ''; goodsRender(); });
  on('[data-l]', function (b) { G.loc = b.dataset.l; goodsRender(); });
  on('[data-hist]', function () { gdOpenHistory(); });
  on('[data-hb]', function () { G.hist = null; goodsRender(); });
  on('[data-tundo]', function () { G.toast = ''; gdOpenHistory(); });
  on('[data-undo]', function (b) {
    if (!confirm('Отменить это действие? Приложение запишет обратное движение.')) return;
    b.disabled = true; b.textContent = 'Отменяем…';
    apiPost('undoGoodsAction', { id: b.dataset.undo }).then(function () { G.dirty = true; gdOpenHistory(); })
      .catch(function (err) { b.disabled = false; b.textContent = 'Отменить'; onError(err); });
  });
  on('[data-g]', function (b) { var st = f ? f.open : G.open, k = b.dataset.g; st[k] = st[k] === false; goodsRender(); keep(); });
  on('[data-it]', function (b) { G.item = b.dataset.it; goodsRender(); keep(); });
  on('[data-close]', function (b, e) { if (e.target === b) { G.item = null; goodsRender(); keep(); } });
  on('[data-sh]', function (b) { gdStartFlow(b.dataset.sh, G.item); });
  on('[data-go]', function (b) { gdStartFlow(b.dataset.go); });
  on('[data-mflow]', function (b) { gdStartMatFlow(b.dataset.mflow); });
  on('[data-trip]', function (b, e) { e.preventDefault(); G.flow = null; state = initialState(); state.action = 'closetrip'; state.tripMode = b.dataset.trip; openCloseTrip(); });
  on('[data-fb]', function () { G.flow = null; goodsRender(); });
  on('[data-rb]', function () { f.review = false; goodsRender(); });
  on('[data-rest]', function (b) { f.rest = b.dataset.rest; goodsRender(); });
  on('[data-next]', function (b) { if (!b.disabled) { f.review = true; goodsRender(); window.scrollTo(0, 0); } });
  on('[data-save]', function (b) { if (!b.disabled) gdSave(b); });
  on('[data-swap]', function () { var t = f.from; f.from = f.to; f.to = t; f.qty = {}; goodsRender(); });
  on('[data-src]', function (b) { f.src = b.dataset.src; goodsRender(); });
  on('[data-rs]', function (b) { f.reason = b.dataset.rs; goodsRender(); });
  on('[data-add-custom]', function () { f.customItems.push({ id: 'c' + Date.now(), name: '', fact: '' }); goodsRender(); keep(); });
  on('[data-remove-custom]', function (b) { var id = b.getAttribute('data-remove-custom'); f.customItems = f.customItems.filter(function (c) { return c.id !== id; }); goodsRender(); keep(); });
  $('[data-sel]').forEach(function (s) { s.onchange = function () {
    f[s.dataset.sel] = s.value;
    if (s.dataset.sel === 'from') { f.qty = {}; f.fact = {}; if (f.to === f.from) f.to = f.from === MARKET_LOCATION ? MAIN_LOCATION : MARKET_LOCATION; }
    goodsRender();
  }; });
  var maxOf = function (k) { return f.mode === 'in' ? 1e6 : gdHave(f, k); };
  on('[data-p]', function (b) { var k = b.dataset.p; f.qty[k] = Math.min(maxOf(k), (f.qty[k] || 0) + 1); goodsRender(); keep(); });
  on('[data-m]', function (b) { var k = b.dataset.m; f.qty[k] = Math.max(0, (f.qty[k] || 0) - 1); goodsRender(); keep(); });
  $('[data-sv]').forEach(function (inp) {
    inp.onfocus = function () { inp.select(); };
    inp.onchange = function () { var k = inp.dataset.sv, n = Math.max(0, parseInt(inp.value, 10) || 0); var mx = maxOf(k); if (n > mx) alert('На складе только ' + mx + ' шт'); f.qty[k] = Math.min(mx, n); goodsRender(); keep(); };
  });
  $('[data-fact]').forEach(function (inp) {
    inp.oninput = function () {
      var k = inp.dataset.fact; f.fact[k] = inp.value.replace(/[^\d]/g, '');
      var dd = app.querySelector('[data-dd="' + k.replace(/"/g, '\\"') + '"]'), d = f.fact[k] === '' ? '' : Number(f.fact[k]) - gdHave(f, k);
      if (dd) { dd.textContent = d === '' ? '' : d === 0 ? '✓' : (d > 0 ? '+' : '−') + Math.abs(d); dd.style.color = d < 0 ? 'oklch(0.55 0.18 25)' : 'oklch(0.5 0.14 150)'; }
      inp.classList.toggle('on', f.fact[k] !== '');
    };
    inp.onchange = function () { goodsRender(); keep(); };
  });
  $('[data-custom-name]').forEach(function (el) { el.onchange = function () { var id = el.getAttribute('data-custom-name'); f.customItems.forEach(function (c) { if (c.id === id) c.name = el.value; }); }; });
  $('[data-custom-fact]').forEach(function (el) { el.onchange = function () { var id = el.getAttribute('data-custom-fact'); f.customItems.forEach(function (c) { if (c.id === id) c.fact = el.value.replace(/[^\d]/g, ''); }); goodsRender(); keep(); }; });
  if (f) bindNewProductExtras(f);
  var sr = app.querySelector('[data-salerecon]'); if (sr) sr.onchange = function () { f.saleRecon = sr.checked; goodsRender(); };
  var sd = app.querySelector('[data-saledate]'); if (sd) sd.onchange = function () { f.saleDate = sd.value; };
  var tn = app.querySelector('[data-tripname]'); if (tn) tn.oninput = function () { f.tripName = tn.value; };
  var q = app.querySelector('[data-q],[data-fq]');
  if (q) q.oninput = function () {
    if (q.hasAttribute('data-fq')) f.q = q.value; else G.q = q.value;
    var p = q.selectionStart; goodsRender(); var n = app.querySelector('[data-q],[data-fq]'); n.focus(); n.setSelectionRange(p, p);
  };
}
