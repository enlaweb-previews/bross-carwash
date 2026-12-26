/* Bross Carwash Yopal – catálogo VITRINA: selector de vehículo, precios, compartir plan y contacto por WhatsApp/llamada (DEMO ZASCA).
   El catálogo público no toma pedidos: los pedidos los registra don Fabio / el administrador desde /panel/. */
(function () {
  'use strict';
  var B = window.BROSS, CFG = window.CONFIG || {}, $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var PAQ = B.paquetes, VEH = B.vehiculos;
  var ICON = {
    auto: '<svg viewBox="0 0 40 24" fill="currentColor"><path d="M8 9l4-5h14l6 5h3a3 3 0 0 1 3 3v5h-3a4 4 0 0 1-8 0H13a4 4 0 0 1-8 0H2v-5a3 3 0 0 1 3-3h3zm5-3l-2.6 3H18V6h-5zm7 0v3h9l-3.6-3H20zM9 15.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm22 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
    camioneta: '<svg viewBox="0 0 40 24" fill="currentColor"><path d="M6 8l3-5h20l5 5h2a3 3 0 0 1 3 3v6h-3a4 4 0 0 1-8 0H14a4 4 0 0 1-8 0H2v-6a3 3 0 0 1 3-3h1zm4-3L8.6 8H18V5h-8zm10 0v3h11l-3-3h-8zM10 15.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm20 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
    'camioneta-grande': '<svg viewBox="0 0 40 24" fill="currentColor"><path d="M2 9h16V3h9l5 6h4a3 3 0 0 1 3 3v5h-3a4 4 0 0 1-8 0H14a4 4 0 0 1-8 0H1V10zm19-4v4h8l-3.4-4H21zM10 15.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm21 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
    moto: '<svg viewBox="0 0 40 24" fill="currentColor"><path d="M24 4h5l2 5 1 .1a6 6 0 1 1-2.6 1.3l-.7-1.6-6.7 8.2h-5.2a6 6 0 1 1-1.3-4.5l2.5-2.5H12V7h8.6l2.2 1.8L26 6h-2V4zM8 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm24 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>'
  };
  var guardado = null; try { guardado = localStorage.getItem('bross_veh'); } catch (x) { }
  var st = { veh: VEH.some(function (v) { return v.id === guardado; }) ? guardado : 'auto' };
  function pesos(n) { n = Number(n); return n > 0 ? '$ ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') : 'No aplica'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function paq(id) { return PAQ.filter(function (p) { return p.id === id; })[0] || null; }
  function veh(id) { return VEH.filter(function (v) { return v.id === id; })[0]; }
  function toast(t) { var e = $('#toast'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 2200); }

  // ---------- selector de vehículo ----------
  function pintarVehiculos() {
    var cont = $('#veh'); if (!cont) return;
    cont.innerHTML = VEH.map(function (v) { return '<button type="button" data-veh="' + v.id + '" aria-pressed="' + (v.id === st.veh) + '">' + (ICON[v.id] || '') + '<span>' + esc(v.nombre) + '</span></button>'; }).join('');
  }
  function aplicarVehiculo() {
    $$('[data-veh]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-veh') === st.veh); });
    $$('.paq[data-id]').forEach(function (el) {
      var p = paq(el.getAttribute('data-id')); if (!p) return;
      $$('.precios div', el).forEach(function (d) { d.classList.toggle('sel', d.getAttribute('data-v') === st.veh); var b = $('b', d); if (b) b.textContent = pesos(p.precios[d.getAttribute('data-v')]); });
      var t = $('.total-paq strong', el); if (t) t.textContent = pesos(p.precios[st.veh]);
      var s = $('.total-paq small', el); if (s) s.textContent = 'Precio para ' + veh(st.veh).nombre.toLowerCase();
    });
    try { localStorage.setItem('bross_veh', st.veh); } catch (x) { }
  }

  // ---------- compartir ----------
  function compartir(url, titulo) {
    if (navigator.share) { navigator.share({ title: titulo, text: titulo, url: url }).catch(function () { }); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(url).then(function () { toast('Enlace copiado'); }, function () { window.prompt('Copia el enlace:', url); }); return; }
    window.prompt('Copia el enlace:', url);
  }
  function urlPlan(id) {
    if (B.pagina === 'ficha' && B.id === id) return location.href.split('#')[0].split('?')[0];
    var a = document.createElement('a'); a.href = (B.base || './') + 'p/' + id + '/'; return a.href;
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-veh]'); if (b) { st.veh = b.getAttribute('data-veh'); aplicarVehiculo(); return; }
    var c = e.target.closest('[data-compartir]');
    if (c) { e.preventDefault(); var id = c.getAttribute('data-compartir'), p = id ? paq(id) : null; compartir(id ? urlPlan(id) : location.href.split('#')[0], p ? p.nombre + ' – Bross Carwash Yopal' : document.title); return; }
    var sh = e.target.closest('#compartir'); if (sh) compartir(location.href.split('#')[0], document.title);
  });

  // ---------- precios en vivo desde la hoja (si hay API) ----------
  function enVivo() {
    if (!CFG.API_URL || CFG.CATALOGO_EN_VIVO === false) return;
    fetch(CFG.API_URL + '?accion=catalogo').then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok || !d.paquetes) return;
      d.paquetes.forEach(function (n) { var p = paq(n.id); if (p) p.precios = n.precios; });
      aplicarVehiculo();
    }).catch(function () { });
  }
  pintarVehiculos(); aplicarVehiculo(); enVivo();
})();
