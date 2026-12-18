// Склад продажи и выезд на маркет — настройка этого телефона (localStorage).
// Касса читает её при каждой продаже, поэтому склад выбирается один раз,
// а не в каждой продаже.
var MAIN_LOCATION = 'Основной склад';
var MARKET_LOCATION = 'Маркет';
var SALE_LOCATION_KEY = 'yonda_sale_location';
var TRIP_NAME_KEY = 'yonda_trip_name';
var TRIP_NAMES_KEY = 'yonda_trip_names';
var LOCATIONS_CACHE_KEY = 'yonda_ref_locations_v2';

function tripStorageGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}

function tripStorageSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* приватный режим — работаем без памяти */ }
}

function getSaleLocation() {
  return tripStorageGet(SALE_LOCATION_KEY) || MAIN_LOCATION;
}

function getTripName() {
  return tripStorageGet(TRIP_NAME_KEY) || '';
}

function getTripNames() {
  try { return JSON.parse(tripStorageGet(TRIP_NAMES_KEY) || '[]'); } catch (e) { return []; }
}

function rememberTripName(name) {
  name = String(name || '').trim();
  if (!name) return;
  var list = getTripNames().filter(function (n) { return n !== name; });
  list.unshift(name);
  tripStorageSet(TRIP_NAMES_KEY, JSON.stringify(list.slice(0, 10)));
}

function setSaleLocation(location, tripName) {
  var trip = location === MARKET_LOCATION ? String(tripName || '').trim() : '';
  tripStorageSet(SALE_LOCATION_KEY, location);
  tripStorageSet(TRIP_NAME_KEY, trip);
  rememberTripName(trip);
}

// <datalist> с последними названиями выездов на этом телефоне.
function tripNamesDatalist(id) {
  return '<datalist id="' + id + '">' + getTripNames().map(function (n) {
    return '<option value="' + String(n).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') + '">';
  }).join('') + '</datalist>';
}

// Названия выездов: с сервера (со всех телефонов, свежие первыми) + этого телефона.
function loadTripNames() {
  return apiGet('getTripNames', {}).catch(function () { return []; }).then(function (serverNames) {
    var all = [];
    (serverNames || []).concat(getTripNames()).forEach(function (n) {
      n = String(n || '').trim();
      if (n && all.indexOf(n) === -1) all.push(n);
    });
    return all;
  });
}

// Кнопки с известными названиями: нажал — выбрал, без ввода текста.
function tripNameChips(names, selected) {
  return '<div class="chip-row">' + (names || []).map(function (n) {
    var safe = String(n).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return '<button type="button" class="chip' + (n === selected ? ' selected' : '') + '" data-trip="' + safe + '">' + safe + '</button>';
  }).join('') + '</div>';
}
