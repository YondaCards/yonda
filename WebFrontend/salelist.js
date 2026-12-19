// Касса: список товаров «Категория → Серия» без сворачивания + фильтры чипами.
// Чистые функции (без DOM) — проверяются в node.
var SALE_CAT_SHORT = { 'Подарки и прочее': 'Прочее' };

function saleCategoryOrder(cat) {
  var order = typeof CATEGORY_ORDER !== 'undefined' ? CATEGORY_ORDER : [];
  var i = order.indexOf(cat);
  return i === -1 ? 99 : i;
}

// Серии, которые стоит показывать: у категории, где все товары в одной серии
// (у стикеров — «Стикерпаки»), подзаголовок ничего не добавляет — прячем.
function saleVisibleSeries(items) {
  var byCat = {};
  (items || []).forEach(function (it) {
    var c = it.category || 'Подарки и прочее';
    var b = byCat[c] || (byCat[c] = { series: [], blank: false });
    var s = it.series || '';
    if (!s) b.blank = true;
    else if (b.series.indexOf(s) === -1) b.series.push(s);
  });
  var out = {};
  Object.keys(byCat).forEach(function (c) {
    var b = byCat[c];
    out[c] = (b.series.length === 1 && !b.blank) ? [] : b.series;
  });
  return out;
}

function saleCategories(items) {
  var cats = [];
  (items || []).forEach(function (it) { var c = it.category || 'Подарки и прочее'; if (cats.indexOf(c) === -1) cats.push(c); });
  return cats.sort(function (a, b) { return saleCategoryOrder(a) - saleCategoryOrder(b); });
}

// filter: {q, cat ('' = все), ser ('' = все серии)}.
// Возвращает строки списка: {kind:'cat', name} | {kind:'ser', name, count} | {kind:'item', item, label}.
function buildSaleRows(items, filter) {
  var f = filter || {};
  var q = String(f.q || '').trim().toLowerCase();
  var visible = saleVisibleSeries(items);
  var stockRank = function (it) { var n = Number(it.current) || 0; return n > 0 ? 0 : n < 0 ? 1 : 2; };
  var seriesOf = function (it) {
    var c = it.category || 'Подарки и прочее';
    var s = it.series || '';
    return visible[c] && visible[c].indexOf(s) !== -1 ? s : '';
  };
  var list = (items || []).filter(function (it) {
    if (q) return String(it.name).toLowerCase().indexOf(q) !== -1;
    var c = it.category || 'Подарки и прочее';
    if (f.cat && c !== f.cat) return false;
    if (f.ser && seriesOf(it) !== f.ser) return false;
    return true;
  });
  var rank = function (it) { return Number(it.current) || 0; };
  if (q) {
    return list.slice().sort(function (a, b) { return stockRank(a) - stockRank(b) || rank(b) - rank(a); })
      .map(function (it) { return { kind: 'item', item: it, label: it.name }; });
  }
  var cats = saleCategories(list);
  var rows = [];
  cats.forEach(function (c) {
    var inCat = list.filter(function (it) { return (it.category || 'Подарки и прочее') === c; });
    var series = [''].concat(visible[c] || []);
    rows.push({ kind: 'cat', name: c });
    series.forEach(function (s) {
      var group = inCat.filter(function (it) { return seriesOf(it) === s; })
        .sort(function (a, b) { return stockRank(a) - stockRank(b) || rank(b) - rank(a); });
      if (!group.length) return;
      if (s) rows.push({ kind: 'ser', name: s, count: group.length });
      group.forEach(function (it) { rows.push({ kind: 'item', item: it, label: it.displayName || it.name }); });
    });
  });
  return rows;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildSaleRows: buildSaleRows, saleVisibleSeries: saleVisibleSeries, saleCategories: saleCategories };
}
