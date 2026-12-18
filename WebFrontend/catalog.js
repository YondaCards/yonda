// Список товаров группами «Категория → Серия» со сворачиванием.
// Порядок категорий — как в «Справочники»; неизвестные — в конце.
var CATEGORY_ORDER = ['Альбомы', 'Открытки', 'Блокноты', 'Конверты', 'Стикеры', 'Прочее'];

function catalogEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// items: [{name, category, series, displayName, ...}]. rowHtml(item) — строка товара,
// isFilled(item) — введено ли что-то; open — {ключ группы → раскрыта}.
function renderGroupedItems(items, rowHtml, isFilled, open) {
  if (!items.some(function (it) { return it.category; })) return items.map(rowHtml).join('');
  var cats = [];
  var byCat = {};
  items.forEach(function (it) {
    var c = it.category || 'Прочее';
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
      (filled ? '<span style="color:oklch(0.45 0.14 220);">заполнено ' + filled + '</span> · ' : '') + list.length + '</span>';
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

function bindGroupToggles(open, rerender) {
  document.querySelectorAll('[data-toggle-group]').forEach(function (btn) {
    btn.onclick = function () {
      var key = btn.getAttribute('data-toggle-group');
      open[key] = !open[key];
      rerender();
    };
  });
}
