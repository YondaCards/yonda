// Список товаров группами «Категория → Серия» со сворачиванием.
// Порядок категорий — как в «Справочники»; неизвестные — в конце.
var CATEGORY_ORDER = ['Альбомы', 'Открытки', 'Блокноты', 'Стикеры', 'Подарки и прочее'];

function catalogEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// items: [{name, category, series, displayName, ...}]. rowHtml(item) — строка товара,
// isFilled(item) — введено ли что-то; open — {ключ группы → раскрыта};
// filledLabel — подпись к счётчику отмеченных (по умолчанию «заполнено»).
function renderGroupedItems(items, rowHtml, isFilled, open, filledLabel) {
  if (!items.some(function (it) { return it.category; })) return items.map(rowHtml).join('');
  var cats = [];
  var byCat = {};
  items.forEach(function (it) {
    var c = it.category || 'Подарки и прочее';
    if (!byCat[c]) { byCat[c] = { name: c, series: [], bySeries: {} }; cats.push(byCat[c]); }
    var s = it.series || '';
    if (!byCat[c].bySeries[s]) { byCat[c].bySeries[s] = { name: s, items: [] }; byCat[c].series.push(byCat[c].bySeries[s]); }
    byCat[c].bySeries[s].items.push(it);
  });
  cats.sort(function (a, b) {
    var ia = CATEGORY_ORDER.indexOf(a.name), ib = CATEGORY_ORDER.indexOf(b.name);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  function counter(list) {
    var filled = list.filter(isFilled).length;
    return '<span style="font-size:12px;font-weight:600;color:oklch(0.55 0.01 250);">' +
      (filled ? '<span style="color:oklch(0.45 0.14 220);">' + (filledLabel || 'заполнено') + ' ' + filled + '</span> · ' : '') + list.length + '</span>';
  }
  function header(key, title, list, level) {
    var isOpen = !!open[key];
    var style = level === 0
      ? 'padding:14px 0;font-size:15px;font-weight:800;border-bottom:1px solid oklch(0.92 0.005 250);'
      : 'padding:11px 0 11px 14px;font-size:14px;font-weight:700;border-bottom:1px solid oklch(0.95 0.004 250);';
    return '<button type="button" class="cart-pick" data-toggle-group="' + catalogEscape(key) + '" style="display:flex;align-items:center;gap:8px;' + style + '">' +
      '<span style="width:14px;display:inline-block;">' + (isOpen ? '▾' : '▸') + '</span><span style="flex:1;">' + catalogEscape(title) + '</span>' + counter(list) + '</button>';
  }
  var html = '';
  cats.forEach(function (cat) {
    var catItems = [];
    cat.series.forEach(function (s) { catItems = catItems.concat(s.items); });
    var catKey = 'c:' + cat.name;
    html += header(catKey, cat.name, catItems, 0);
    if (!open[catKey]) return;
    cat.series.forEach(function (s) {
      if (!s.name) { html += s.items.map(rowHtml).join(''); return; }
      var key = catKey + '|s:' + s.name;
      html += header(key, s.name, s.items, 1);
      if (open[key]) html += '<div style="padding-left:14px;">' + s.items.map(rowHtml).join('') + '</div>';
    });
  });
  return html;
}

// Сначала то, что есть в наличии (больше остаток — выше), потом минус, нули — в самом низу.
function sortByStock(items) {
  function rank(it) { var n = Number(it.current) || 0; return n > 0 ? 0 : n < 0 ? 1 : 2; }
  return items.slice().sort(function (a, b) {
    return rank(a) - rank(b) || (Number(b.current) || 0) - (Number(a.current) || 0);
  });
}

function bindGroupToggles(open, rerender) {
  document.querySelectorAll('[data-toggle-group]').forEach(function (btn) {
    btn.onclick = function () {
      var key = btn.getAttribute('data-toggle-group');
      open[key] = !open[key];
      rerender();
    };
  });
}

// Новая позиция (товар): категория, серия и цена под строкой с названием.
function newProductExtraHtml(ci, items) {
  var opts = '<option value="">Категория…</option>' + CATEGORY_ORDER.map(function (c) {
    return '<option' + (ci.category === c ? ' selected' : '') + '>' + catalogEscape(c) + '</option>';
  }).join('');
  var series = [];
  (items || []).forEach(function (it) { if (it.series && series.indexOf(it.series) === -1) series.push(it.series); });
  var field = 'min-width:0;padding:8px;border:1px solid oklch(0.9 0.005 250);border-radius:8px;font-size:14px;background:#fff;';
  return '<div class="row" style="gap:6px;padding-top:0;">' +
    '<select data-custom-cat="' + ci.id + '" style="flex:1.2;' + field + '">' + opts + '</select>' +
    '<input type="text" list="series-list" placeholder="Серия" data-custom-series="' + ci.id + '" value="' + catalogEscape(ci.series || '') + '" style="flex:1;' + field + '">' +
    '<input type="number" inputmode="numeric" min="0" placeholder="Цена" data-custom-price="' + ci.id + '" value="' + catalogEscape(ci.price || '') + '" style="flex:0.8;' + field + '">' +
    '</div><datalist id="series-list">' + series.map(function (s) { return '<option value="' + catalogEscape(s) + '">'; }).join('') + '</datalist>';
}

function bindNewProductExtras(state) {
  [['data-custom-cat', 'category'], ['data-custom-series', 'series'], ['data-custom-price', 'price']].forEach(function (pair) {
    document.querySelectorAll('[' + pair[0] + ']').forEach(function (el) {
      el.onchange = function () {
        var id = el.getAttribute(pair[0]);
        state.customItems = state.customItems.map(function (c) {
          if (c.id !== id) return c;
          var next = Object.assign({}, c); next[pair[1]] = el.value; return next;
        });
      };
    });
  });
}

// Товар без категории не сохраняем: иначе он молча уйдёт в «Подарки и прочее».
function newProductsMissingCategory(newItems) {
  return newItems.filter(function (ni) { return !ni.category; }).map(function (ni) { return ni.name; });
}
