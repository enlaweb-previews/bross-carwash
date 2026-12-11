/* Bross Carwash Yopal – catálogo, constructor de pedido/cotización y envío por WhatsApp o correo (DEMO ZASCA). */
(function () {
  'use strict';
  var B = window.BROSS, CFG = window.CONFIG || {}, $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var PAQ = B.paquetes, VEH = B.vehiculos, CAR = B.caracteristicas;
  var ICON = {
    auto: '<svg viewBox="0 0 40 24" fill="currentColor"><path d="M8 9l4-5h14l6 5h3a3 3 0 0 1 3 3v5h-3a4 4 0 0 1-8 0H13a4 4 0 0 1-8 0H2v-5a3 3 0 0 1 3-3h3zm5-3l-2.6 3H18V6h-5zm7 0v3h9l-3.6-3H20zM9 15.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm22 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
    camioneta: '<svg viewBox="0 0 40 24" fill="currentColor"><path d="M6 8l3-5h20l5 5h2a3 3 0 0 1 3 3v6h-3a4 4 0 0 1-8 0H14a4 4 0 0 1-8 0H2v-6a3 3 0 0 1 3-3h1zm4-3L8.6 8H18V5h-8zm10 0v3h11l-3-3h-8zM10 15.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm20 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
    'camioneta-grande': '<svg viewBox="0 0 40 24" fill="currentColor"><path d="M2 9h16V3h9l5 6h4a3 3 0 0 1 3 3v5h-3a4 4 0 0 1-8 0H14a4 4 0 0 1-8 0H1V10zm19-4v4h8l-3.4-4H21zM10 15.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm21 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
    moto: '<svg viewBox="0 0 40 24" fill="currentColor"><path d="M24 4h5l2 5 1 .1a6 6 0 1 1-2.6 1.3l-.7-1.6-6.7 8.2h-5.2a6 6 0 1 1-1.3-4.5l2.5-2.5H12V7h8.6l2.2 1.8L26 6h-2V4zM8 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm24 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>'
  };
  var WA_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8 0-1.3.7-2 1-2.3.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.2.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.2Z"/></svg>';
  var MAIL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
  var st = { veh: localStorage.getItem('bross_veh') || 'auto', paq: null, sel: [], extra: '', nombre: '', placa: '', cuando: 'Hoy', modo: 'Pedir' };
  function pesos(n) { return '$ ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function paq(id) { return PAQ.filter(function (p) { return p.id === id; })[0] || null; }
  function car(id) { return CAR.filter(function (c) { return c.id === id; })[0]; }
  function veh(id) { return VEH.filter(function (v) { return v.id === id; })[0]; }
  function toast(t) { var e = $('#toast'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 2200); }
  function waNum() { return String(CFG.WHATSAPP || (B.negocio && B.negocio.whatsapp) || '').replace(/\D/g, ''); }

  // ---------- selector de vehículo ----------
  function pintarVehiculos() {
    var cont = $('#veh'); if (!cont) return;
    cont.innerHTML = VEH.map(function (v) { return '<button type="button" data-veh="' + v.id + '" aria-pressed="' + (v.id === st.veh) + '">' + (ICON[v.id] || '') + '<span>' + esc(v.nombre) + '</span></button>'; }).join('');
  }
  function aplicarVehiculo() {
    $$('[data-veh]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-veh') === st.veh); });
    $$('.paq[data-id]').forEach(function (el) {
      var p = paq(el.getAttribute('data-id')); if (!p) return;
      $$('.precios div', el).forEach(function (d) { d.classList.toggle('sel', d.getAttribute('data-v') === st.veh); });
      $$('.precios div', el).forEach(function (d) { var b = $('b', d); if (b) b.textContent = pesos(p.precios[d.getAttribute('data-v')]); });
      var t = $('.total-paq strong', el); if (t) t.textContent = pesos(p.precios[st.veh]);
      var s = $('.total-paq small', el); if (s) s.textContent = 'Precio para ' + veh(st.veh).nombre.toLowerCase();
    });
    var fp = $('#ficha-precio'); if (fp && B.id) { fp.textContent = pesos(paq(B.id).precios[st.veh]); }
    localStorage.setItem('bross_veh', st.veh);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-veh]'); if (b && !b.closest('#hoja')) { st.veh = b.getAttribute('data-veh'); aplicarVehiculo(); return; }
    var a = e.target.closest('[data-pedir]'); if (a) { e.preventDefault(); abrir(a.getAttribute('data-pedir') || null, 'Pedir'); return; }
    var c = e.target.closest('[data-personalizar]'); if (c) { e.preventDefault(); abrir(c.getAttribute('data-personalizar') || null, 'Cotizar'); return; }
    if (e.target.id === 'velo') cerrar();
  });

  // ---------- hoja de pedido / cotización ----------
  function abrir(idPaq, modo) {
    st.paq = idPaq; st.modo = modo || 'Pedir';
    st.sel = idPaq ? paq(idPaq).caracteristicas.slice() : [];
    st.extra = '';
    pintarHoja(); $('#velo').classList.add('on'); $('#hoja').classList.add('on'); document.body.style.overflow = 'hidden';
  }
  function cerrar() { $('#velo').classList.remove('on'); $('#hoja').classList.remove('on'); document.body.style.overflow = ''; }
  function calculo() {
    var p = st.paq ? paq(st.paq) : null, base = p ? p.caracteristicas : [];
    var mas = st.sel.filter(function (x) { return base.indexOf(x) < 0; }), menos = base.filter(function (x) { return st.sel.indexOf(x) < 0; });
    var pers = !p || mas.length > 0 || menos.length > 0 || !!st.extra.trim();
    return { p: p, mas: mas, menos: menos, pers: pers, precio: p ? p.precios[st.veh] : 0 };
  }
  function pintarHoja() {
    var k = calculo(), p = k.p, col = p ? p.color : '#F2642B';
    var h = '<div class="asa"></div><h2>' + (st.modo === 'Cotizar' ? 'Cotiza tu servicio' : 'Pide tu servicio') + '</h2>' +
      '<p class="sub">Arma tu lavado y envíalo por WhatsApp o correo. El pago y la entrega son en el local.</p>' +
      '<span class="lbl">Tu vehículo</span><div class="seg" id="h-veh">' + VEH.map(function (v) { return '<button type="button" data-hveh="' + v.id + '" aria-pressed="' + (v.id === st.veh) + '">' + esc(v.nombre) + '</button>'; }).join('') + '</div>' +
      '<span class="lbl">Paquete</span><div class="seg" id="h-paq" style="grid-template-columns:repeat(2,1fr)">' + PAQ.map(function (q) { return '<button type="button" style="--c:' + q.color + '" data-hpaq="' + q.id + '" aria-pressed="' + (q.id === st.paq) + '">' + esc(q.nombre) + '</button>'; }).join('') +
      '<button type="button" data-hpaq="" aria-pressed="' + (!st.paq) + '">Personalizado</button></div>' +
      '<span class="lbl">Características (toca para quitar o agregar)</span><div class="togs">' + CAR.map(function (c) {
        var on = st.sel.indexOf(c.id) >= 0, m = k.mas.indexOf(c.id) >= 0 ? '<span class="marca mas">AGREGADO</span>' : (k.menos.indexOf(c.id) >= 0 ? '<span class="marca menos">QUITADO</span>' : '');
        return '<button type="button" class="tog" data-hcar="' + c.id + '" aria-pressed="' + on + '"><i></i><span>' + esc(c.nombre) + '</span>' + (st.paq ? m : '') + '</button>';
      }).join('') + '</div>' +
      '<span class="lbl">Otra característica o nota (opcional)</span><input class="campo" id="h-extra" maxlength="120" placeholder="Ej.: lavado de motor, tapicería, olor a cigarrillo…" value="' + esc(st.extra) + '">' +
      '<div class="fila2" style="margin-top:8px"><div><span class="lbl">Tu nombre</span><input class="campo" id="h-nombre" maxlength="60" autocomplete="name" value="' + esc(st.nombre) + '"></div>' +
      '<div><span class="lbl">Placa</span><input class="campo" id="h-placa" maxlength="7" autocapitalize="characters" placeholder="ABC123" value="' + esc(st.placa) + '"></div></div>' +
      '<span class="lbl">¿Cuándo?</span><div class="seg" id="h-cuando">' + ['Hoy', 'Mañana', 'Esta semana', 'Solo cotizar'].map(function (c) { return '<button type="button" data-hcuando="' + c + '" aria-pressed="' + (c === st.cuando) + '">' + c + '</button>'; }).join('') + '</div>' +
      '<div class="resumen" id="h-res"></div>' +
      '<div class="acciones"><a class="btn btn-wa" id="h-wa" href="#" target="_blank" rel="noopener">' + WA_SVG + 'Enviar por WhatsApp</a>' +
      '<a class="btn btn-sec" id="h-mail" href="#">' + MAIL_SVG + 'Enviar por correo</a><button class="btn btn-sec" type="button" id="h-cerrar">Seguir viendo</button></div>';
    $('#hoja-cuerpo').innerHTML = h; $('#hoja').style.setProperty('--c', col);
    resumen();
  }
  function resumen() {
    var k = calculo(), r = $('#h-res'); if (!r) return;
    var t = k.pers ? (k.p ? '<small>Precio de lista ' + pesos(k.precio) + '</small><strong>Por cotizar</strong>' : '<strong>Por cotizar</strong>') : '<small>' + esc(k.p.nombre) + ' · ' + esc(veh(st.veh).nombre) + '</small><strong>' + pesos(k.precio) + '</strong>';
    r.innerHTML = '<div class="t">' + t + '</div><p class="nota">' + (k.pers ? 'Servicio personalizado: Bross Carwash te confirma el valor por WhatsApp.' : 'Precio de lista del paquete. Se paga en el local (QR/Llave, Nequi o efectivo).') + '</p>';
    var msg = mensaje(k);
    $('#h-wa').href = 'https://wa.me/' + (CFG.WHATSAPP_DEMO ? '' : waNum()) + '?text=' + encodeURIComponent(msg);
    $('#h-mail').href = 'mailto:' + (CFG.CORREO || B.negocio.correo) + '?subject=' + encodeURIComponent((k.pers ? 'Cotización' : 'Pedido') + ' de lavado – ' + veh(st.veh).nombre) + '&body=' + encodeURIComponent(msg);
  }
  function mensaje(k) {
    var L = ['Hola Bross Carwash Yopal 👋', (st.cuando === 'Solo cotizar' || k.pers ? 'Quiero cotizar este servicio:' : 'Quiero pedir este servicio:'), '',
      '🚗 Vehículo: ' + veh(st.veh).nombre, '🧽 Paquete: ' + (k.p ? k.p.nombre + (k.pers ? ' (personalizado)' : '') : 'Servicio personalizado')];
    st.sel.forEach(function (id) { L.push('✅ ' + car(id).nombre + (k.mas.indexOf(id) >= 0 ? ' (agregado)' : '')); });
    k.menos.forEach(function (id) { L.push('➖ Sin: ' + car(id).nombre); });
    if (st.extra.trim()) L.push('📝 Nota: ' + st.extra.trim());
    L.push('💲 ' + (k.pers ? 'Precio: por cotizar' + (k.p ? ' (lista ' + pesos(k.precio) + ')' : '') : 'Precio: ' + pesos(k.precio)));
    if (st.placa) L.push('🔖 Placa: ' + st.placa.toUpperCase());
    if (st.nombre) L.push('🙋 Nombre: ' + st.nombre);
    L.push('🗓️ Cuándo: ' + st.cuando, '', '(Enviado desde el catálogo digital)');
    return L.join('\n');
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-hveh],[data-hpaq],[data-hcar],[data-hcuando],#h-cerrar'); if (!t) return;
    if (t.id === 'h-cerrar') return cerrar();
    if (t.hasAttribute('data-hveh')) { st.veh = t.getAttribute('data-hveh'); aplicarVehiculo(); }
    if (t.hasAttribute('data-hpaq')) { st.paq = t.getAttribute('data-hpaq') || null; st.sel = st.paq ? paq(st.paq).caracteristicas.slice() : st.sel; }
    if (t.hasAttribute('data-hcar')) { var id = t.getAttribute('data-hcar'), i = st.sel.indexOf(id); if (i >= 0) st.sel.splice(i, 1); else st.sel.push(id); st.sel.sort(function (a, b) { return CAR.indexOf(car(a)) - CAR.indexOf(car(b)); }); }
    if (t.hasAttribute('data-hcuando')) st.cuando = t.getAttribute('data-hcuando');
    var y = $('#hoja').scrollTop; pintarHoja(); $('#hoja').scrollTop = y;
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'h-extra') st.extra = e.target.value; else if (e.target.id === 'h-nombre') st.nombre = e.target.value; else if (e.target.id === 'h-placa') st.placa = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    else return;
    if (e.target.id === 'h-extra') { var y = $('#hoja').scrollTop, pos = e.target.selectionStart; pintarHoja(); var x = $('#h-extra'); x.focus(); x.setSelectionRange(pos, pos); $('#hoja').scrollTop = y; } else resumen();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrar(); });

  // ---------- compartir ficha ----------
  var sh = $('#compartir');
  if (sh) sh.addEventListener('click', function () {
    var u = location.href.split('#')[0];
    if (navigator.share) navigator.share({ title: document.title, url: u }).catch(function () { });
    else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { toast('Enlace copiado'); });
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
  if (location.hash === '#personalizar') abrir(null, 'Cotizar');
})();
