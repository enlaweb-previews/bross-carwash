/* Service worker mínimo: guarda el cascarón del panel para abrirlo rápido; los datos siempre van a la red. */
var CACHE = 'bross-panel-202612311200';
var BASE = ['./', 'panel.css?v=202612311200', 'panel.js?v=202612311200', '../config.js?v=202612311200', 'leer_excel.js?v=202612311200', '../img/logo.png', '../img/logo_ticket.png', '../img/qr_resenas.png', '../img/ic/icon-192.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(BASE); }).catch(function () { })); self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== CACHE; }).map(function (x) { return caches.delete(x); })); })); self.clients.claim(); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) { var c = r.clone(); caches.open(CACHE).then(function (k) { k.put(e.request, c); }); return r; }).catch(function () { return caches.match(e.request); }));
});
