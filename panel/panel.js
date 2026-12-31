/* Panel Bross Carwash Yopal (PWA) – tickets, patio, caja, pago a operarios y Mini CRM. DEMO ZASCA. */
(function () {
  'use strict';
  var CFG = window.CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ESTADOS = ['Recibido', 'En proceso', 'Listo', 'Entregado'], COL_EST = { 'Recibido': '#7E8592', 'En proceso': '#3B82F6', 'Listo': '#2BB673', 'Entregado': '#F2642B' };
  var MEDIOS = ['QR/Llave', 'Nequi', 'Efectivo'], TIPOS_GASTO = ['Compra de insumos', 'Gasto operativo menor'];
  var CATEGORIAS = ['Shampoo/Químicos', 'Cera/Nanoxech', 'Microfibras/Paños', 'Agua/Servicios', 'Mantenimiento equipos', 'Café/Sala CoWork', 'Otros'];
  var ADVERTENCIA = 'ADVERTENCIA: Bross Carwash Yopal no se hace responsable por la pérdida, hurto o extravío de objetos de valor, dinero o pertenencias dejadas dentro del vehículo. Revise su vehículo al momento de la entrega.';
  var G = { pin: sessionStorage.getItem('bross_pin') || '', cat: null, est: null, clientes: [], crm: null, filtro: 'todos', vista: 'ticket' };
  var T = { veh: 'auto', paq: 'wash-amarillo', sel: [], medio: 'Efectivo', manual: '' };
  var OP = { cant: 0 }, GA = { tipo: TIPOS_GASTO[0], medio: 'Efectivo' };

  // ---------- utilidades ----------
  function pesos(n) { n = Math.round(Number(n) || 0); return (n < 0 ? '-' : '') + '$ ' + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function aplica(n) { return Number(n) > 0; }
  function tarifa(n) { return aplica(n) ? pesos(n) : 'No aplica'; }
  function num(v) { return Number(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t, err) { var e = $('#toast'); e.textContent = t; e.classList.toggle('err', !!err); e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, err ? 3800 : 2400); }
  function cargando(on) { $('#cargando').classList.toggle('oculto', !on); }
  function hora12(h) { if (!h) return ''; var p = String(h).split(':'), x = Number(p[0]); return ((x % 12) || 12) + ':' + p[1] + (x < 12 ? ' a. m.' : ' p. m.'); }
  function fechaLarga(f) { var p = String(f).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : f; }
  function telWa(t) {
    t = String(t || '').replace(/\D/g, '');
    if (t.indexOf('0057') === 0) t = t.slice(2);
    if (t.length === 10 && t.charAt(0) === '3') t = '57' + t;
    return t;
  }
  function wa(tel, texto) { return 'https://wa.me/' + telWa(tel) + '?text=' + encodeURIComponent(texto); }
  function veh(id) { return (G.cat ? G.cat.vehiculos : []).filter(function (v) { return v.id === id || v.nombre === id; })[0]; }
  function paq(id) { return (G.cat ? G.cat.paquetes : []).filter(function (p) { return p.id === id; })[0] || null; }
  function car(id) { return G.cat.caracteristicas.filter(function (c) { return c.id === id; })[0]; }
  function seg(cont, items, actual, attr, onClick) {
    cont.innerHTML = items.map(function (it) { return '<button type="button" ' + attr + '="' + esc(it.v) + '" aria-pressed="' + (it.v === actual) + '"' + (it.c ? ' style="--c:' + it.c + '"' : '') + '>' + esc(it.t) + '</button>'; }).join('');
    cont.onclick = function (e) { var b = e.target.closest('[' + attr + ']'); if (b) onClick(b.getAttribute(attr)); };
  }
  function cargarImg(src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }

  // ---------- API ----------
  function api(accion, datos) {
    if (!CFG.API_URL) return Promise.reject(new Error('Falta configurar la API (API_URL)'));
    var body = Object.assign({ accion: accion, pin: G.pin }, datos || {});
    return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d || !d.ok) { var e = new Error((d && d.error) || 'Error del servidor'); e.pin = d && /PIN/.test(d.error || ''); e.datos = d; throw e; } return d; });
  }
  function fallo(e) { cargando(false); if (e && e.pin) return salir('PIN incorrecto o vencido'); toast((e && e.message) || 'No se pudo conectar', true); }

  // ---------- PIN ----------
  var tecleo = '';
  function pintarTeclado() {
    var k = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'borrar', '0', 'ok'];
    $('#teclado').innerHTML = k.map(function (x) { return '<button type="button" data-k="' + x + '"' + (x.length > 1 ? ' class="sin"' : '') + '>' + (x === 'borrar' ? '⌫' : x === 'ok' ? 'Entrar' : x) + '</button>'; }).join('');
    $('#teclado').onclick = function (e) { var b = e.target.closest('[data-k]'); if (b) tecla(b.getAttribute('data-k')); };
    document.addEventListener('keydown', function (e) { if ($('#pin').classList.contains('oculto')) return; if (/^\d$/.test(e.key)) tecla(e.key); else if (e.key === 'Backspace') tecla('borrar'); else if (e.key === 'Enter') tecla('ok'); });
  }
  function puntos() { $$('#pin-dots i').forEach(function (i, n) { i.classList.toggle('on', n < tecleo.length); }); }
  function tecla(k) {
    if (k === 'borrar') tecleo = tecleo.slice(0, -1); else if (k === 'ok') { if (tecleo.length >= 4) entrar(tecleo); return; } else if (tecleo.length < 8) tecleo += k;
    puntos(); if (tecleo.length === 4) setTimeout(function () { entrar(tecleo); }, 120);
  }
  function entrar(pin) {
    G.pin = pin; $('#pin-msg').textContent = 'Verificando…'; $('#pin-msg').classList.remove('err');
    Promise.all([api('estado'), fetch(CFG.API_URL + '?accion=catalogo').then(function (r) { return r.json(); }), api('listarClientes')]).then(function (r) {
      sessionStorage.setItem('bross_pin', pin); G.est = r[0]; G.cat = r[1]; G.crm = r[2]; G.clientes = r[2].clientes || [];
      $('#pin').classList.add('oculto'); $('#app').classList.remove('oculto'); iniciar();
    }).catch(function (e) {
      G.pin = ''; tecleo = ''; puntos(); $('#pin-dots').classList.add('mal'); setTimeout(function () { $('#pin-dots').classList.remove('mal'); }, 400);
      $('#pin-msg').textContent = e.pin ? 'PIN incorrecto' : (e.message || 'Sin conexión'); $('#pin-msg').classList.add('err');
    });
  }
  function salir(msg) { sessionStorage.removeItem('bross_pin'); G.pin = ''; tecleo = ''; puntos(); $('#app').classList.add('oculto'); $('#pin').classList.remove('oculto'); $('#pin-msg').textContent = msg || 'Escribe el PIN'; }

  // ---------- navegación ----------
  function ir(v) {
    G.vista = v; $$('.vista').forEach(function (s) { s.classList.toggle('oculto', s.id !== 'v-' + v); });
    $$('#tabs button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === v); });
    window.scrollTo(0, 0);
    if (v === 'patio') pintarPatio(); if (v === 'caja') pintarCaja(); if (v === 'crm') pintarCrm(); if (v === 'ajustes') pintarAjustes();
  }
  function recargar(silencio) {
    if (!silencio) cargando(true);
    return Promise.all([api('estado'), api('listarClientes')]).then(function (r) {
      G.est = r[0]; G.crm = r[1]; G.clientes = r[1].clientes || []; cargando(false); cabecera(); ir(G.vista);
    }).catch(fallo);
  }
  function cabecera() { $('#top-fecha').textContent = 'Hoy ' + fechaLarga(G.est.fecha) + ' · ' + G.est.patio.filter(function (s) { return s.estado !== 'Entregado'; }).length + ' en patio'; }
  function iniciar() {
    $('#tabs').onclick = function (e) { var b = e.target.closest('[data-v]'); if (b) ir(b.getAttribute('data-v')); };
    $('#btn-recargar').onclick = function () { recargar(); };
    ['#ver-sheet', '#a-sheet'].forEach(function (s) { if (CFG.SHEET_URL) $(s).href = CFG.SHEET_URL; else $(s).classList.add('oculto'); });
    cabecera(); formTicket(); formCaja(); iniciarCajaDirecta(); formCrm(); ir('ticket');
    setInterval(function () { if (G.vista === 'patio') pintarPatio(); }, 60000);
  }

  // ---------- NUEVO TICKET ----------
  function formTicket() {
    T.veh = 'auto'; T.paq = G.cat.paquetes[0].id; T.sel = G.cat.paquetes[0].caracteristicas.slice(); T.medio = 'Efectivo'; T.manual = '';
    pintarTicket();
    $('#t-placa').oninput = function () { this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); autollenar(); };
    $('#t-extra').oninput = function () { pintarCar(); pintarPrecio(); };
    $('#f-ticket').onsubmit = function (e) { e.preventDefault(); registrar(); };
  }
  function pintarTicket() {
    seg($('#t-veh'), G.cat.vehiculos.map(function (v) { return { v: v.id, t: v.nombre }; }), T.veh, 'data-veh', function (v) { T.veh = v; pintarTicket(); });
    seg($('#t-paq'), G.cat.paquetes.map(function (p) { return { v: p.id, t: p.nombre + ' · ' + tarifa(p.precios[T.veh]), c: p.color }; }).concat([{ v: '', t: 'Personalizado' }]), T.paq || '', 'data-paq', function (v) {
      T.paq = v || null; if (T.paq) T.sel = paq(T.paq).caracteristicas.slice(); T.manual = ''; pintarTicket();
    });
    $$('#t-paq [data-paq]').forEach(function (b) {
      var p = paq(b.getAttribute('data-paq'));
      if (p && !aplica(p.precios[T.veh])) { b.disabled = true; b.title = p.nombre + ' no aplica para ' + veh(T.veh).nombre.toLowerCase(); }
    });
    seg($('#t-medio'), MEDIOS.map(function (m) { return { v: m, t: m }; }), T.medio, 'data-medio', function (v) { T.medio = v; pintarTicket(); });
    pintarCar(); pintarPrecio();
  }
  function calc() {
    var p = T.paq ? paq(T.paq) : null, base = p ? p.caracteristicas : [], extra = $('#t-extra').value.trim();
    var mas = T.sel.filter(function (x) { return base.indexOf(x) < 0; }), menos = base.filter(function (x) { return T.sel.indexOf(x) < 0; });
    return { p: p, mas: mas, menos: menos, extra: extra, pers: !p || mas.length > 0 || menos.length > 0 || !!extra, sugerido: p ? p.precios[T.veh] : 0 };
  }
  var masCarAbierto = false;
  function pintarCar() {
    var k = calc(), col = k.p ? k.p.color : '#F2642B';
    $('#t-car').style.setProperty('--c', col);
    var boton = function (c) {
      var m = k.mas.indexOf(c.id) >= 0 ? '<span class="marca mas">+ AGREGADO</span>' : k.menos.indexOf(c.id) >= 0 ? '<span class="marca menos">− QUITADO</span>' : '';
      return '<button type="button" class="tog" data-car="' + c.id + '" aria-pressed="' + (T.sel.indexOf(c.id) >= 0) + '"><i></i><span>' + esc(nombreCar(k.p, c.id)) + '</span>' + (k.p ? m : '') + '</button>';
    };
    if (k.p) {
      var propias = k.p.caracteristicas.map(car).filter(Boolean);
      var otras = G.cat.caracteristicas.filter(function (c) { return k.p.caracteristicas.indexOf(c.id) < 0; });
      $('#t-car').innerHTML = propias.map(boton).join('') +
        '<details class="mas-car" id="t-mas-car"' + (masCarAbierto ? ' open' : '') + '><summary>Agregar características de otros servicios</summary><div class="togs" style="--c:' + esc(col) + '">' + otras.map(boton).join('') + '</div></details>';
      $('#t-mas-car').ontoggle = function () { masCarAbierto = this.open; };
    } else $('#t-car').innerHTML = G.cat.caracteristicas.map(boton).join('');
    $('#t-car').onclick = function (e) {
      var b = e.target.closest('[data-car]'); if (!b) return; var id = b.getAttribute('data-car'), i = T.sel.indexOf(id);
      if (i >= 0) T.sel.splice(i, 1); else T.sel.push(id);
      T.sel.sort(function (a, b2) { return G.cat.caracteristicas.indexOf(car(a)) - G.cat.caracteristicas.indexOf(car(b2)); });
      pintarCar(); pintarPrecio();
    };
  }
  function pintarPrecio() {
    var k = calc(), box = $('#t-precio');
    var noAplica = !!(k.p && !aplica(k.sugerido));
    $('#t-enviar').disabled = noAplica;
    if (noAplica) {
      box.innerHTML = '<div class="fila"><div><small>' + esc(k.p.nombre) + ' · ' + esc(veh(T.veh).nombre) + '</small></div><strong>No aplica</strong></div>' +
        '<p class="ayuda" id="t-no-aplica" role="alert">' + esc(k.p.nombre) + ' no aplica para ' + esc(veh(T.veh).nombre.toLowerCase()) + '. Elige otro servicio o cambia el tipo de vehículo.</p>';
      return;
    }
    if (!k.pers) { box.innerHTML = '<div class="fila"><div><small>' + esc(k.p.nombre) + ' · ' + esc(veh(T.veh).nombre) + '</small><br><small>Precio de lista</small></div><strong>' + pesos(k.sugerido) + '</strong></div>'; return; }
    var cambios = k.mas.map(function (x) { return '+ ' + nombreCar(k.p, x); }).concat(k.menos.map(function (x) { return '− ' + nombreCar(k.p, x); })).concat(k.extra ? ['+ ' + k.extra] : []);
    var prev = $('#t-manual') ? $('#t-manual').value : (T.manual || (k.sugerido ? pesos(k.sugerido) : ''));
    box.innerHTML = '<div class="fila"><small><b style="color:#F2642B">SERVICIO PERSONALIZADO</b>' + (k.p ? ' · lista ' + pesos(k.sugerido) : '') + '</small></div>' +
      (cambios.length ? '<small>' + esc(cambios.join(' · ')) + '</small>' : '') +
      '<label class="lbl" for="t-manual">Precio manual</label><input class="campo" id="t-manual" inputmode="numeric" placeholder="$ 0" value="' + esc(prev) + '">';
    var inp = $('#t-manual'); inp.oninput = function () { T.manual = this.value; }; inp.onblur = function () { if (num(this.value)) this.value = pesos(num(this.value)); T.manual = this.value; };
  }
  function autollenar() {
    var pl = $('#t-placa').value, c = pl.length >= 5 ? G.clientes.filter(function (x) { return x.placa === pl; })[0] : null, hit = $('#t-hit');
    if (!c) { hit.classList.add('oculto'); return; }
    if (c.nombre) $('#t-cliente').value = c.nombre; if (c.telefono) $('#t-tel').value = c.telefono; if (c.correo) $('#t-correo').value = c.correo;
    var v = veh(c.tipo); if (v && v.id !== T.veh) { T.veh = v.id; pintarTicket(); }
    hit.innerHTML = '✔ Cliente registrado: <b>' + esc(c.nombre || 'sin nombre') + '</b> · ' + c.visitas + ' visita(s)' + (c.ultimoServicio ? ' · último: ' + esc(c.ultimoServicio) + (c.diasSinVolver != null ? ' (hace ' + c.diasSinVolver + ' días)' : '') : '') + (c.cumpleHoy ? ' · 🎂 ¡Cumple hoy!' : '');
    hit.classList.remove('oculto');
  }
  function registrar() {
    var k = calc(), placa = $('#t-placa').value;
    if (k.p && !aplica(k.sugerido)) { toast(k.p.nombre + ' no aplica para ' + veh(T.veh).nombre.toLowerCase() + '. Elige otro servicio o vehículo.', true); return; }
    if (placa.length < 5) { toast('Escribe la placa (ej. ABC123)', true); $('#t-placa').focus(); return; }
    if (!T.sel.length && !k.extra) { toast('Elige al menos una característica', true); return; }
    var manual = k.pers ? num($('#t-manual') && $('#t-manual').value) : 0;
    if (k.pers && !manual) { toast('Servicio personalizado: escribe el precio manual', true); $('#t-manual').focus(); return; }
    cargando(true);
    api('registrarServicio', { placa: placa, tipo: T.veh, paquete: T.paq || '', caracteristicas: T.sel, extra: k.extra, valorManual: manual, cliente: $('#t-cliente').value, telefono: $('#t-tel').value, correo: $('#t-correo').value, observaciones: $('#t-obs').value, medio: T.medio })
      .then(function (d) {
        cargando(false); toast('Ticket ' + d.servicio.id + ' registrado');
        ['#t-placa', '#t-cliente', '#t-tel', '#t-correo', '#t-obs', '#t-extra'].forEach(function (s) { $(s).value = ''; }); $('#t-hit').classList.add('oculto');
        formTicket(); verTicket(d.servicio); recargar(true);
      }).catch(fallo);
  }

  // ---------- Ticket como imagen (canvas) ----------
  function detalle(s) {
    var mas = [], menos = [];
    if (s.agregadas || s.quitadas) { mas = (s.agregadas || []).slice(); menos = (s.quitadas || []).slice(); if (s.extra) mas.push(s.extra); }
    else String(s.cambios || '').split(' · ').forEach(function (c) { if (c.indexOf('+ ') === 0) mas.push(c.slice(2)); else if (c.indexOf('− ') === 0) menos.push(c.slice(2)); });
    var incl = String(s.caracteristicas || '').split(' · ').filter(Boolean);
    return { incl: incl, mas: mas, menos: menos };
  }
  function lineas(ctx, texto, ancho) {
    var out = [], pal = String(texto == null ? '' : texto).split(/\s+/).filter(Boolean), l = '';
    pal.forEach(function (p) {
      var t = l ? l + ' ' + p : p;
      if (ctx.measureText(t).width <= ancho) { l = t; return; }
      if (l) { out.push(l); l = ''; }
      // Palabras o códigos más anchos que el ticket: se parten por caracteres.
      if (ctx.measureText(p).width > ancho) {
        Array.from(p).forEach(function (ch) {
          if (l && ctx.measureText(l + ch).width > ancho) { out.push(l); l = ch; }
          else l += ch;
        });
      } else l = p;
    });
    if (l) out.push(l);
    return out;
  }
  function guiones(ctx, y, W, M) { ctx.save(); ctx.strokeStyle = '#C9CDD3'; ctx.setLineDash([10, 8]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke(); ctx.restore(); }
  function lienzoTicket(s) {
    return Promise.all([cargarImg('../img/logo_ticket.png'), cargarImg('../img/qr_resenas.png'), document.fonts ? document.fonts.ready : null]).then(function (im) {
      var W = 760, M = 46, cv = document.createElement('canvas');
      function dibujar(ctx, real) {
        var y = 40, d = detalle(s), p = (G.cat.paquetes.filter(function (x) { return String(s.paquete).indexOf(x.nombre) === 0; })[0]) || null, col = p ? p.color : '#F2642B';
        var CN = "'Barlow Condensed','Arial Narrow',sans-serif", BA = "'Barlow',Arial,sans-serif", AN = "'Anton',Impact,sans-serif";
        if (real) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, cv.height); ctx.fillStyle = '#F2642B'; ctx.fillRect(0, 0, W, 14); }
        if (im[0]) { var lw = 400, lh = lw * im[0].height / im[0].width; if (real) ctx.drawImage(im[0], (W - lw) / 2, y, lw, lh); y += lh + 18; }
        ctx.textAlign = 'center'; ctx.fillStyle = '#3A3F47'; ctx.font = '500 21px ' + BA;
        if (real) { ctx.fillText('Calle 13 N° 18-32, Yopal, Casanare', W / 2, y + 4); ctx.fillText('WhatsApp +57 318 9558789 · @brosscardetailling_yopal', W / 2, y + 32); }
        y += 56; if (real) guiones(ctx, y, W, M); y += 44;
        ctx.textAlign = 'left'; ctx.fillStyle = '#14161A'; ctx.font = '700 30px ' + CN; if (real) ctx.fillText('TICKET DE SERVICIO', M, y);
        ctx.textAlign = 'right'; ctx.fillStyle = '#F2642B'; ctx.font = '44px ' + AN; if (real) ctx.fillText('N° ' + s.id, W - M, y + 4);
        y += 40; ctx.textAlign = 'left'; ctx.fillStyle = '#3A3F47'; ctx.font = '500 23px ' + BA;
        if (real) ctx.fillText('Fecha: ' + fechaLarga(s.fecha) + '     Hora de entrada: ' + hora12(s.horaEntrada), M, y);
        y += 28;
        if (s.horaSalida) { if (real) ctx.fillText('Hora de salida: ' + hora12(s.horaSalida), M, y); y += 28; }
        y += 12;
        // placa
        ctx.font = '58px ' + AN; var pw = Math.max(250, ctx.measureText(s.placa).width + 56);
        if (real) { ctx.fillStyle = '#F5C518'; ctx.fillRect(M, y, pw, 86); ctx.strokeStyle = '#111'; ctx.lineWidth = 5; ctx.strokeRect(M + 2.5, y + 2.5, pw - 5, 81); ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.fillText(s.placa, M + pw / 2, y + 67); }
        ctx.textAlign = 'left'; ctx.fillStyle = '#14161A'; ctx.font = '700 30px ' + CN;
        var cx = M + pw + 24, cw = W - M - cx;
        var tipos = lineas(ctx, String(s.tipo || '').toUpperCase(), cw);
        if (real) tipos.forEach(function (l, i) { ctx.fillText(l, cx, y + 34 + i * 32); });
        var cy = y + 34 + (tipos.length - 1) * 32 + 34;
        ctx.font = '500 23px ' + BA; ctx.fillStyle = '#3A3F47';
        var clientes = lineas(ctx, (s.cliente || 'Cliente') + (s.telefono ? ' · ' + s.telefono : ''), cw);
        if (real) clientes.forEach(function (l, i) { ctx.fillText(l, cx, cy + i * 28); });
        y = Math.max(y + 118, cy + (clientes.length - 1) * 28 + 50);
        // paquete
        ctx.font = '38px ' + AN;
        var nombres = lineas(ctx, String(s.paquete || '').toUpperCase(), W - 2 * M - 26);
        if (real) { ctx.fillStyle = col; ctx.fillRect(M, y - 30, 12, 40 + (nombres.length - 1) * 46); }
        ctx.fillStyle = '#14161A';
        if (real) nombres.forEach(function (l, i) { ctx.fillText(l, M + 26, y + 8 + i * 46); });
        y += 50 + (nombres.length - 1) * 46; ctx.font = '500 25px ' + BA;
        function caracteristica(texto, prefijo, color) {
          var sangria = Math.max(30, ctx.measureText(prefijo).width);
          var ls = lineas(ctx, texto, W - 2 * M - 6 - sangria);
          if (!ls.length) ls = [''];
          if (real) {
            ctx.fillStyle = color; ctx.fillText(prefijo.trim(), M + 6, y);
            ls.forEach(function (l, i) { ctx.fillText(l, M + 6 + sangria, y + i * 32); });
          }
          y += 36 + (ls.length - 1) * 32;
        }
        d.incl.forEach(function (c) {
          var nuevo = d.mas.indexOf(c) >= 0;
          caracteristica(c + (nuevo ? '  (agregado)' : ''), nuevo ? '+ ' : '✓ ', nuevo ? '#15803D' : '#14161A');
        });
        d.menos.forEach(function (c) { caracteristica('Sin ' + c + '  (quitado)', '✕ ', '#B91C1C'); });
        if (s.observaciones) {
          y += 8; ctx.font = '700 22px ' + CN; ctx.fillStyle = '#14161A'; if (real) ctx.fillText('OBSERVACIONES AL RECIBIR', M, y); y += 30;
          ctx.font = 'italic 500 22px ' + BA; ctx.fillStyle = '#3A3F47';
          lineas(ctx, s.observaciones, W - 2 * M).forEach(function (l) { if (real) ctx.fillText(l, M, y); y += 29; });
        }
        y += 10; if (real) guiones(ctx, y, W, M); y += 58;
        ctx.font = '700 30px ' + CN; ctx.fillStyle = '#14161A'; if (real) ctx.fillText('TOTAL', M, y);
        ctx.textAlign = 'right'; ctx.font = '56px ' + AN; ctx.fillStyle = '#F2642B'; if (real) ctx.fillText(pesos(s.valor), W - M, y + 6);
        y += 38; ctx.textAlign = 'left'; ctx.font = '500 22px ' + BA; ctx.fillStyle = '#3A3F47';
        if (real) ctx.fillText('Medio de pago: ' + s.medio + (s.personalizado ? '   ·   Servicio personalizado (precio acordado)' : ''), M, y);
        y += 26; if (real) guiones(ctx, y, W, M); y += 26;
        // QR reseñas
        var q = 190;
        if (im[1] && real) ctx.drawImage(im[1], M, y, q, q);
        ctx.fillStyle = '#14161A'; ctx.font = '700 30px ' + CN;
        if (real) { ctx.fillText('¿TE GUSTÓ EL SERVICIO?', M + q + 26, y + 56); ctx.font = '500 23px ' + BA; ctx.fillStyle = '#3A3F47'; ctx.fillText('Escanea y califícanos', M + q + 26, y + 94); ctx.fillText('en Google ★★★★★', M + q + 26, y + 124); ctx.fillStyle = '#F2642B'; ctx.font = '600 21px ' + BA; ctx.fillText('TikTok @brossyopal_detailing', M + q + 26, y + 162); }
        y += q + 26; if (real) guiones(ctx, y, W, M); y += 32;
        ctx.font = '500 16px ' + BA; ctx.fillStyle = '#6B7280';
        lineas(ctx, ADVERTENCIA, W - 2 * M).forEach(function (l) { if (real) ctx.fillText(l, M, y); y += 21; });
        y += 12; ctx.font = '500 14px ' + BA; ctx.fillStyle = '#9CA3AF'; ctx.textAlign = 'center';
        if (real) ctx.fillText('Ticket generado con el panel · ZASCA Tecnologías – Cámara de Comercio de Casanare', W / 2, y);
        return y + 30;
      }
      cv.width = W; cv.height = 3000; var ctx = cv.getContext('2d'); var h = dibujar(ctx, false);
      cv.height = Math.ceil(h); ctx = cv.getContext('2d'); dibujar(ctx, true);
      return cv;
    });
  }
  function aBlob(cv) { return new Promise(function (ok) { cv.toBlob(ok, 'image/png'); }); }
  function compartirImagen(cv, nombre, texto, tel) {
    return aBlob(cv).then(function (b) {
      var f = new File([b], nombre, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], text: texto }).catch(function () { });
      descargar(cv, nombre); window.open(tel ? wa(tel, texto) : 'https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
    });
  }
  function descargar(cv, nombre) { var a = document.createElement('a'); a.download = nombre; a.href = cv.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove(); }
  function modal(html) { $('#modal-cuerpo').innerHTML = html; $('#modal').classList.remove('oculto'); }
  var ticketVista = 0;
  function cerrarModal() { ticketVista++; $('#modal').classList.add('oculto'); $('#modal-cuerpo').innerHTML = ''; }
  $('#modal-cerrar').onclick = cerrarModal; $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') cerrarModal(); });
  function verTicket(s) {
    var vista = ++ticketVista;
    lienzoTicket(s).then(function (cv) {
      return aBlob(cv).then(function (blob) {
        if (vista !== ticketVista) return;
        if (!blob) throw new Error('No se pudo generar la imagen del ticket');
        var url = cv.toDataURL('image/png'), nombre = 'ticket-' + s.id + '.png';
        // El archivo queda listo antes del toque para compartir dentro del mismo gesto (iOS/Safari).
        var ticketFile = new File([blob], nombre, { type: 'image/png' });
        var tel = telWa(s.telefono), chat = 'https://wa.me/' + tel;
        var puedeImg = false;
        try { puedeImg = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [ticketFile] })); } catch (x) { }
        modal('<h2>Ticket ' + esc(s.id) + '</h2><img class="ticket-img" id="ticket-img" alt="Ticket ' + esc(s.id) + '" src="' + url + '">' +
          '<p class="ayuda" id="tk-destino">' + (puedeImg ?
            'Se comparte únicamente la imagen del ticket. Elige WhatsApp' + (s.cliente || tel ? ' y selecciona a ' + esc(s.cliente || 'el cliente') + (tel ? ' (+' + esc(tel) + ')' : '') : ' y selecciona el contacto') + '.' :
            'Se prepara únicamente la imagen del ticket para pegarla o adjuntarla' + (tel ? ' en el chat de ' + esc(s.cliente || 'el cliente') + ' (+' + esc(tel) + ')' : ' en WhatsApp') + '.') + '</p>' +
          '<div class="acciones"><button class="btn btn-wa" type="button" id="tk-wa">Enviar ticket por WhatsApp</button>' +
          '<button class="btn btn-sec" type="button" id="tk-desc">Descargar imagen</button></div>' +
          '<div id="tk-respaldo" class="oculto" role="status"><p id="tk-aviso"></p><a class="btn btn-sec btn-full" id="tk-chat" target="_blank" rel="noopener" href="' + esc(chat) + '">' + (tel ? 'Abrir chat de WhatsApp' : 'Abrir WhatsApp') + '</a></div>');
        $('#tk-desc').onclick = function () { descargar(cv, nombre); };

        function mostrarRespaldo(copiada) {
          var aviso = copiada ? 'Imagen del ticket lista — pégala o adjúntala en el chat' : 'Imagen del ticket lista — pégala o adjúntala en el chat (se descargó la imagen)';
          if (vista === ticketVista && $('#tk-respaldo')) {
            $('#tk-aviso').textContent = aviso;
            $('#tk-respaldo').classList.remove('oculto');
          }
          toast(aviso);
        }
        function respaldo() {
          function bajar() { descargar(cv, nombre); mostrarRespaldo(false); }
          try {
            if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem) {
              var item = new ClipboardItem({ 'image/png': blob });
              Promise.resolve(navigator.clipboard.write([item])).then(function () { mostrarRespaldo(true); }, bajar);
            } else bajar();
          } catch (x) { bajar(); }
        }
        $('#tk-wa').onclick = function () {
          var compartir = false;
          try { compartir = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [ticketFile] })); } catch (x) { }
          if (compartir) {
            try {
              // Literalmente solo la imagen: sin texto, título ni enlace.
              Promise.resolve(navigator.share({ files: [ticketFile] })).catch(function (e) {
                if (e && e.name === 'AbortError') return;
                respaldo();
              });
            } catch (e) { if (!e || e.name !== 'AbortError') respaldo(); }
          } else respaldo();
        };
        window.__ultimoTicketWa = { href: chat, tel: tel, archivo: nombre, tipo: ticketFile.type };
        window.__ultimoTicket = { id: s.id, ancho: cv.width, alto: cv.height };
      });
    }).catch(function (e) { toast((e && e.message) || 'No se pudo generar el ticket', true); });
  }

  // ---------- PATIO ----------
  function minutos(s) {
    var ini = Date.parse(s.fecha + 'T' + (s.horaEntrada || '00:00') + ':00-05:00'), fin = s.horaSalida ? Date.parse(s.fecha + 'T' + s.horaSalida + ':00-05:00') : Date.now();
    return Math.max(0, Math.round((fin - ini) / 60000));
  }
  function dur(m) { return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + ('0' + (m % 60)).slice(-2) + ' min'; }
  function pintarPatio() {
    var l = G.est.patio.slice().sort(function (a, b) { return (a.fecha + a.horaEntrada).localeCompare(b.fecha + b.horaEntrada); });
    $('#patio-cuenta').textContent = l.filter(function (s) { return s.estado !== 'Entregado'; }).length + ' vehículo(s) en patio';
    $('#tablero').innerHTML = ESTADOS.map(function (e) {
      var items = l.filter(function (s) { return s.estado === e; });
      return '<div class="col" data-col="' + e + '" style="--ce:' + COL_EST[e] + '"><h2><i></i>' + e + ' <em>' + items.length + '</em></h2>' +
        (items.length ? items.map(tarjetaAuto).join('') : '<p class="vacio">Sin vehículos</p>') + '</div>';
    }).join('');
  }
  var MSG_LISTO_DEF = 'Hola {nombre} 👋 ¡Tu {vehiculo} placa {placa} ya está listo en Bross Carwash Yopal! 🦍✨ Total {total}. Te esperamos en la Calle 13 N° 18-32.';
  function plantillaListo(c) {
    var v = c && c.mensaje_vehiculo_listo != null ? String(c.mensaje_vehiculo_listo) : '';
    return v.trim() ? v : MSG_LISTO_DEF;
  }
  function mensajeListo(s) {
    var nombre = String(s.cliente || '').trim().split(/\s+/)[0] || '';
    var vars = { nombre: nombre, vehiculo: String(s.tipo || '').toLowerCase(), placa: String(s.placa || ''), total: pesos(s.valor) };
    var texto = plantillaListo(G.est && G.est.config).replace(/[{](nombre|vehiculo|placa|total)[}]/g, function (_, k) { return vars[k]; });
    if (!nombre) texto = texto.replace(/ {2,}/g, ' ').trim();
    return texto;
  }
  function tarjetaAuto(s) {
    var p = G.cat.paquetes.filter(function (x) { return String(s.paquete).indexOf(x.nombre) === 0; })[0], m = minutos(s), i = ESTADOS.indexOf(s.estado);
    var sig = { 'Recibido': 'Iniciar lavado', 'En proceso': 'Marcar listo', 'Listo': 'Entregar' }[s.estado];
    var t = s.estado === 'Entregado' ? 'Salió ' + hora12(s.horaSalida) + ' · ' + dur(m) : (s.fecha !== G.est.fecha ? 'Desde ' + fechaLarga(s.fecha) : dur(m));
    return '<div class="auto" data-id="' + esc(s.id) + '" style="--c:' + (p ? p.color : '#F2642B') + '"><div class="l1"><span class="pl">' + esc(s.placa) + '</span><b>' + esc(s.tipo) + '</b><span class="t' + (m > 90 && i < 2 ? ' alerta' : '') + '">' + t + '</span></div>' +
      '<div class="l2">' + esc(s.id) + ' · ' + esc(s.paquete) + ' · ' + pesos(s.valor) + ' · ' + esc(s.medio) + (s.cliente ? '<br>' + esc(s.cliente) : '') + '</div><div class="acc">' +
      (sig ? '<button class="btn btn-nar btn-mini" type="button" data-acc="avanzar">' + sig + ' →</button>' : '') +
      (s.estado === 'Listo' && s.telefono ? '<a class="btn btn-wa btn-mini" target="_blank" rel="noopener" data-acc="listo" href="' + esc(wa(s.telefono, mensajeListo(s))) + '">Vehículo listo</a>' : '') +
      '<button class="btn btn-sec btn-mini" type="button" data-acc="ticket">Ver ticket</button>' +
      '<button class="btn btn-sec btn-mini" type="button" data-acc="editar">✎ Editar</button>' +
      '<button class="btn btn-peligro btn-mini" type="button" data-acc="borrar">Borrar</button>' +
      (i > 0 ? '<button class="btn btn-sec btn-mini" type="button" data-acc="atras" title="Devolver al estado anterior">↩ ' + ESTADOS[i - 1] + '</button>' : '') + '</div></div>';
  }
  $('#tablero').addEventListener('click', function (e) {
    var b = e.target.closest('[data-acc]'); if (!b) return; var id = b.closest('.auto').getAttribute('data-id'), s = G.est.patio.filter(function (x) { return x.id === id; })[0], a = b.getAttribute('data-acc');
    if (a === 'listo') return;
    if (a === 'ticket') return verTicket(s);
    if (a === 'editar') return editarTicket(s);
    if (a === 'borrar') return borrarPatio(s);
    var nuevo = a === 'avanzar' ? ESTADOS[ESTADOS.indexOf(s.estado) + 1] : ESTADOS[ESTADOS.indexOf(s.estado) - 1];
    cargando(true);
    api('actualizarEstadoServicio', { id: id, estado: nuevo }).then(function (d) {
      Object.assign(s, d.servicio); cargando(false); toast(s.placa + ': ' + nuevo); pintarPatio(); cabecera(); recargar(true);
    }).catch(fallo);
  });

  // ---------- CAJA ----------
  function formCaja() {
    var cfg = G.est.config || {};
    $('#op-tarifa').value = pesos(cfg.tarifa_operario_dia || 70000);
    $('#op-medio').innerHTML = MEDIOS.map(function (m) { return '<option' + (m === 'Efectivo' ? ' selected' : '') + '>' + m + '</option>'; }).join('');
    $('#op-menos').onclick = function () { OP.cant = Math.max(0, OP.cant - 1); totalOp(); };
    $('#op-mas').onclick = function () { OP.cant = Math.min(20, OP.cant + 1); totalOp(); };
    $('#op-tarifa').oninput = totalOp; $('#op-tarifa').onblur = function () { this.value = pesos(num(this.value) || 70000); totalOp(); };
    $('#op-generar').onclick = generarPago;
    $('#g-cat').innerHTML = CATEGORIAS.map(function (c) { return '<option>' + c + '</option>'; }).join('');
    $('#g-valor').onblur = function () { if (num(this.value)) this.value = pesos(num(this.value)); };
    $('#g-guardar').onclick = guardarGasto;
    iniciarFechasSalidas();
    pintarSegGasto(); totalOp();
  }
  function pintarSegGasto() {
    seg($('#g-tipo'), TIPOS_GASTO.map(function (t) { return { v: t, t: t }; }), GA.tipo, 'data-gt', function (v) { GA.tipo = v; pintarSegGasto(); });
    seg($('#g-medio'), MEDIOS.map(function (m) { return { v: m, t: m }; }), GA.medio, 'data-gm', function (v) { GA.medio = v; pintarSegGasto(); });
  }
  function totalOp() {
    $('#op-cant').textContent = OP.cant; var t = OP.cant * (num($('#op-tarifa').value) || 0), box = $('#op-total');
    box.classList.toggle('cero', OP.cant === 0);
    box.innerHTML = OP.cant === 0 ? (($('#op-fecha').value && $('#op-fecha').value !== hoyApp()) ? 'Ese día solo trabajó Fabio<b>' : 'Hoy solo trabajó Fabio<b>') + 'No se paga operario</b>' : OP.cant + ' operario(s) × ' + pesos(num($('#op-tarifa').value)) + '<b>' + pesos(t) + '</b>';
    $('#op-generar').textContent = OP.cant === 0 ? 'Registrar día sin operarios' : 'Generar pago al operario';
  }
  function pintarCaja() {
    var f = $('#cq-fecha-sel').value || G.est.fecha;
    if (f > G.est.fecha) f = G.est.fecha;
    $('#cq-fecha-sel').max = G.est.fecha; $('#cd-fecha').max = G.est.fecha;
    cargarCuadre(f);
    marcarFechaCaja();
    mostrarSalidas('gastos'); mostrarSalidas('turnos');
    api('resumen', { dias: 10 }).then(function (r) {
      $('#t-dias').innerHTML = '<tr><th>Día</th><th>Serv.</th><th>Ingresos</th><th>Gastos</th><th>Operarios</th><th>Neto</th></tr>' + r.dias.map(function (d) {
        return '<tr><td>' + fechaLarga(d.clave).slice(0, 5) + '</td><td>' + d.servicios + '</td><td>' + pesos(d.ingresos) + '</td><td>' + pesos(d.gastos) + '</td><td>' + pesos(d.operarios) + '</td><td' + (d.neto < 0 ? ' class="neg"' : '') + '>' + pesos(d.neto) + '</td></tr>';
      }).join('');
    }).catch(function () { });
  }
  var SALIDAS = {
    gastos: { fecha: '#g-fecha', aviso: '#g-fecha-aviso', lista: '#gastos', dia: '#gastos-dia', titulo: 'Gastos', seq: 0 },
    turnos: { fecha: '#op-fecha', aviso: '#op-fecha-aviso', lista: '#turnos', dia: '#turnos-dia', titulo: 'Pagos a operarios', seq: 0 }
  };
  function iniciarFechasSalidas() {
    Object.keys(SALIDAS).forEach(function (k) {
      var el = $(SALIDAS[k].fecha);
      el.value = hoyApp(); el.max = hoyApp();
      el.oninput = function () { marcarFechaSalida(k); };
      el.onchange = function () { mostrarSalidas(k); };
    });
  }
  function marcarFechaSalida(k) {
    var c = SALIDAS[k], el = $(c.fecha), aviso = $(c.aviso), hoy = hoyApp();
    el.max = hoy;
    var otro = !!el.value && el.value !== hoy;
    el.classList.toggle('fecha-otra', otro);
    aviso.classList.toggle('oculto', !otro);
    aviso.textContent = !otro ? '' : el.value > hoy ? 'No se pueden registrar días futuros' :
      'Se guardará en el día ' + fechaLarga(el.value) + '. Puedes registrar varios seguidos sin volver a escoger la fecha.';
    if (k === 'turnos') totalOp();
  }
  function marcarFechaCaja() {
    var el = $('#cd-fecha'); if (el) el.classList.toggle('fecha-otra', !!el.value && el.value !== hoyApp());
  }
  function leerFechaSalida(id) {
    var el = $(id), v = el.value;
    if (!v || (el.validity && el.validity.badInput)) return { error: 'Elige el día' };
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return { error: 'Fecha inválida' };
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return { error: 'Fecha inválida' };
    if (v > hoyApp()) return { error: 'No se pueden registrar días futuros' };
    return { fecha: v };
  }
  var LISTAS_SALIDAS = {};
  function conceptoSalida(k, x) {
    if (k === 'turnos') return x.cantidad === 0 ? 'Solo Fabio (sin pago)' : x.cantidad + ' operario(s)';
    return x.categoria || 'Gasto';
  }
  function htmlSalidas(contenedor, k, datos, anulados, f) {
    var lista = (datos && datos[anulados ? k + 'Anulados' : k]) || [];
    LISTAS_SALIDAS[contenedor] = (LISTAS_SALIDAS[contenedor] || {});
    LISTAS_SALIDAS[contenedor][k] = { lista: lista, fecha: f };
    return lista.map(function (x, i) {
      var texto;
      if (k === 'turnos') texto = x.cantidad === 0 ? 'Solo Fabio (sin pago)' : x.cantidad + ' operario(s) · ' + esc(x.nota || '') + (x.recibo ? ' · ' + esc(x.recibo) : '');
      else texto = esc(x.categoria) + (x.nota ? ' · ' + esc(x.nota) : '') + ' · ' + esc(x.medio);
      if (anulados) texto = '<b>ANULADO</b> · ' + (k === 'turnos' ? 'Pago a operarios: ' : 'Gasto: ') + texto;
      return '<li><span>' + texto + (anulados && x.historial ? '<br><small>' + esc(x.historial) + '</small>' : '') + '</span><b>' + pesos(k === 'turnos' ? x.total : x.valor) + '</b>' +
        (!anulados && x.clave ? '<button type="button" class="btn btn-sec btn-mini" data-anular-salida="' + k + '" data-n="' + i + '">Anular</button>' : '') + '</li>';
    }).join('');
  }
  function pintarListaSalidas(k, datos, f) {
    var c = SALIDAS[k];
    $(c.dia).textContent = c.titulo + ' del ' + fechaLarga(f) + (f === hoyApp() ? ' (hoy)' : '');
    $(c.lista).innerHTML = htmlSalidas(c.lista, k, datos, false, f) || '<li><span>' + (k === 'turnos' ? 'Sin pagos a operarios este día' : 'Sin gastos este día') + '</span></li>';
    var an = htmlSalidas(c.lista + '-anulados', k, datos, true, f);
    $(c.lista + '-anulados').innerHTML = an;
    $(c.lista + '-anulados-box').classList.toggle('oculto', !an);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-anular-salida]'); if (!b) return;
    var ul = b.closest('ul'), k = b.getAttribute('data-anular-salida');
    var grupo = ul && LISTAS_SALIDAS['#' + ul.id] && LISTAS_SALIDAS['#' + ul.id][k];
    var x = grupo && grupo.lista[Number(b.getAttribute('data-n'))]; if (!x) return;
    var gasto = k === 'gastos', fecha = x.fecha || grupo.fecha;
    var concepto = conceptoSalida(k, x) + (x.nota ? ' · ' + x.nota : '');
    modal('<h2>' + (gasto ? 'Anular gasto' : 'Anular pago a operarios') + '</h2>' +
      '<p><b>Concepto:</b> ' + esc(concepto) + '<br><b>Valor:</b> ' + pesos(gasto ? x.valor : x.total) + '<br><b>Fecha:</b> ' + esc(fechaLarga(fecha)) + '</p>' +
      '<p>El registro queda marcado como <b>ANULADO</b> y deja de sumar en la caja. No se borra el historial.</p>' +
      '<label class="lbl" for="as-motivo">Motivo <small>(opcional)</small></label><input class="campo" id="as-motivo" maxlength="150">' +
      '<div class="acciones"><button class="btn btn-peligro" type="button" id="as-si">Sí, anular</button><button class="btn btn-sec" type="button" id="as-no">Cancelar</button></div>');
    $('#as-no').onclick = cerrarModal;
    $('#as-si').onclick = function () {
      var datos = { fecha: fecha, clave: x.clave, motivo: $('#as-motivo').value };
      if (gasto) datos.id = x.id; else datos.fila = x.fila;
      cerrarModal(); cargando(true);
      api(gasto ? 'anularGasto' : 'anularPagoOperario', datos).then(function () {
        cargando(false); toast(gasto ? 'Gasto anulado' : 'Pago a operarios anulado'); recargar(true);
      }).catch(function (err) { fallo(err); if (!(err && err.pin)) recargar(true); });
    };
  });
  function mostrarSalidas(k) {
    var c = SALIDAS[k], seq = ++c.seq;
    marcarFechaSalida(k);
    var fc = leerFechaSalida(c.fecha);
    if (fc.error) { $(c.lista).innerHTML = ''; $(c.dia).textContent = ''; $(c.lista + '-anulados').innerHTML = ''; $(c.lista + '-anulados-box').classList.add('oculto'); return; }
    if (fc.fecha === hoyApp()) { pintarListaSalidas(k, G.est, fc.fecha); return; }
    $(c.lista).innerHTML = ''; $(c.lista + '-anulados').innerHTML = ''; $(c.lista + '-anulados-box').classList.add('oculto'); $(c.dia).textContent = 'Cargando ' + c.titulo.toLowerCase() + ' del ' + fechaLarga(fc.fecha) + '…';
    api('cajaDia', { fecha: fc.fecha }).then(function (d) {
      if (seq === c.seq) pintarListaSalidas(k, d, fc.fecha);
    }).catch(function (e) {
      if (seq !== c.seq) return;
      $(c.dia).textContent = 'No se pudo cargar la lista del ' + fechaLarga(fc.fecha);
      if (e && e.pin) fallo(e);
    });
  }
  var guardandoSalida = { gastos: false, turnos: false };
  function guardarGasto() {
    if (guardandoSalida.gastos) return;
    var fc = leerFechaSalida('#g-fecha'); if (fc.error) { toast(fc.error, true); return; }
    var v = num($('#g-valor').value); if (!v) { toast('Escribe el valor del gasto', true); return; }
    guardandoSalida.gastos = true; cargando(true);
    api('registrarGasto', { fecha: fc.fecha, tipo: GA.tipo, categoria: $('#g-cat').value, valor: v, medio: GA.medio, nota: $('#g-nota').value }).then(function (d) {
      guardandoSalida.gastos = false;
      cargando(false); toast('Gasto ' + d.gasto.id + ' guardado' + (fc.fecha !== hoyApp() ? ' en el ' + fechaLarga(fc.fecha) : ''));
      $('#g-valor').value = ''; $('#g-nota').value = '';
      $('#cq-fecha-sel').value = fc.fecha; recargar(true);
    }).catch(function (e) { guardandoSalida.gastos = false; fallo(e); });
  }
  function generarPago() {
    if (guardandoSalida.turnos) return;
    var fc = leerFechaSalida('#op-fecha'); if (fc.error) { toast(fc.error, true); return; }
    var tarifa = num($('#op-tarifa').value) || 70000;
    guardandoSalida.turnos = true; cargando(true);
    api('generarPagoOperario', { fecha: fc.fecha, cantidad: OP.cant, tarifa: tarifa, medio: $('#op-medio').value, nota: $('#op-nota').value }).then(function (d) {
      guardandoSalida.turnos = false;
      cargando(false); $('#op-nota').value = '';
      if (d.pago.total > 0) verRecibo(d.pago); else toast('Registrado: ' + (fc.fecha === hoyApp() ? 'hoy' : 'el ' + fechaLarga(fc.fecha)) + ' solo trabajó Fabio, no se paga operario');
      OP.cant = 0; totalOp(); $('#cq-fecha-sel').value = fc.fecha; recargar(true);
    }).catch(function (e) { guardandoSalida.turnos = false; fallo(e); });
  }
  function lienzoRecibo(pg) {
    return Promise.all([cargarImg('../img/logo_ticket.png'), document.fonts ? document.fonts.ready : null]).then(function (im) {
      var W = 760, H = 900, M = 50, cv = document.createElement('canvas'); cv.width = W; cv.height = H; var ctx = cv.getContext('2d');
      var CN = "'Barlow Condensed','Arial Narrow',sans-serif", BA = "'Barlow',Arial,sans-serif", AN = "'Anton',Impact,sans-serif";
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#F2642B'; ctx.fillRect(0, 0, W, 14);
      var y = 40; if (im[0]) { var lw = 340, lh = lw * im[0].height / im[0].width; ctx.drawImage(im[0], (W - lw) / 2, y, lw, lh); y += lh + 46; }
      ctx.textAlign = 'center'; ctx.fillStyle = '#14161A'; ctx.font = '36px ' + AN; ctx.fillText('COMPROBANTE DE PAGO A OPERARIOS', W / 2, y);
      y += 40; ctx.font = '600 26px ' + CN; ctx.fillStyle = '#F2642B'; ctx.fillText('Recibo N° ' + pg.recibo, W / 2, y);
      y += 36; ctx.font = '500 22px ' + BA; ctx.fillStyle = '#3A3F47'; ctx.fillText('Fecha: ' + fechaLarga(pg.fecha) + '   ·   Hora: ' + hora12(pg.hora), W / 2, y);
      y += 30; guiones(ctx, y, W, M); y += 56; ctx.textAlign = 'left';
      [['Operarios del día', String(pg.cantidad)], ['Pago por día (c/u)', pesos(pg.tarifa)], ['Medio de pago', pg.medio], ['Nombres / nota', pg.nota || '—']].forEach(function (r) {
        ctx.font = '600 26px ' + CN; ctx.fillStyle = '#6B7280'; ctx.fillText(r[0].toUpperCase(), M, y); ctx.textAlign = 'right'; ctx.font = '600 26px ' + BA; ctx.fillStyle = '#14161A';
        var v = r[1]; while (ctx.measureText(v).width > 380 && v.length > 4) v = v.slice(0, -2); if (v !== r[1]) v += '…'; ctx.fillText(v, W - M, y); ctx.textAlign = 'left'; y += 48;
      });
      guiones(ctx, y - 14, W, M); y += 46;
      ctx.font = '700 32px ' + CN; ctx.fillStyle = '#14161A'; ctx.fillText('TOTAL PAGADO', M, y); ctx.textAlign = 'right'; ctx.font = '58px ' + AN; ctx.fillStyle = '#F2642B'; ctx.fillText(pesos(pg.total), W - M, y + 6);
      y += 120; ctx.strokeStyle = '#14161A'; ctx.lineWidth = 2; ctx.textAlign = 'center'; ctx.font = '500 20px ' + BA; ctx.fillStyle = '#3A3F47';
      [[M, 'Recibí conforme (operario)'], [W / 2 + 20, 'Entregó: Fabio Andrés Espitia']].forEach(function (f) { ctx.beginPath(); ctx.moveTo(f[0], y); ctx.lineTo(f[0] + W / 2 - M - 20, y); ctx.stroke(); ctx.fillText(f[1], f[0] + (W / 2 - M - 20) / 2, y + 30); });
      ctx.font = '500 14px ' + BA; ctx.fillStyle = '#9CA3AF'; ctx.fillText('Bross Carwash Yopal · Calle 13 N° 18-32 · Generado con el panel · ZASCA Tecnologías', W / 2, H - 28);
      return cv;
    });
  }
  function verRecibo(pg) {
    lienzoRecibo(pg).then(function (cv) {
      var nombre = 'recibo-' + pg.recibo + '.png', texto = 'Comprobante ' + pg.recibo + ' – pago a operarios Bross Carwash Yopal: ' + pg.cantidad + ' × ' + pesos(pg.tarifa) + ' = ' + pesos(pg.total) + ' (' + pg.medio + ').';
      modal('<h2>Pago generado · ' + esc(pg.recibo) + '</h2><img class="ticket-img" id="recibo-img" alt="Recibo ' + esc(pg.recibo) + '" src="' + cv.toDataURL('image/png') + '">' +
        '<div class="acciones"><button class="btn btn-wa" type="button" id="rc-wa">Compartir por WhatsApp</button><button class="btn btn-sec" type="button" id="rc-desc">Descargar comprobante</button></div>');
      $('#rc-desc').onclick = function () { descargar(cv, nombre); }; $('#rc-wa').onclick = function () { compartirImagen(cv, nombre, texto, ''); };
    });
  }

  // ---------- MINI CRM ----------
  var PLANTILLAS_DEF = {
    cumple: { t: 'Cumpleaños', asunto: '¡Feliz cumpleaños de parte de Bross Carwash Yopal!', txt: '¡Feliz cumpleaños, {nombre}! 🎉 En Bross Carwash Yopal queremos celebrarlo contigo: esta semana tu {vehiculo} placa {placa} tiene un detalle especial en su lavado. ¡Te esperamos en la Calle 13 N° 18-32! 🦍🧡' },
    mantenimiento: { t: 'Mantenimiento / lavado / cerámico', asunto: 'Es hora de consentir tu {vehiculo}', txt: 'Hola {nombre} 👋 Ya pasaron {dias} días desde el último servicio de tu {vehiculo} placa {placa} ({ultimo}). Es buen momento para un lavado o para renovar la protección con Nanoxech. ¿Te separamos turno? 🚗✨' },
    promo: { t: 'Promo del mes', asunto: 'Promo del mes en Bross Carwash Yopal', txt: 'Hola {nombre} 🧡 Promo del mes en Bross Carwash Yopal: Wash Rosa con encerado Nanoxech Extreme Wax + para tu {vehiculo}. Escríbenos y separa tu turno. Mientras esperas, disfruta nuestro Coffee CoWork ☕🦍' },
    resena: { t: 'Descuento por reseña', asunto: 'Gracias por visitarnos – {descuento}% de descuento', txt: 'Hola {nombre}, gracias por confiar en Bross Carwash Yopal 🙌 Si nos dejas tu reseña en Google te damos {descuento}% de descuento en tu próximo servicio: {resenas}' }
  };
  function plantillas() { var g = {}; try { g = JSON.parse(localStorage.getItem('bross_plantillas') || '{}'); } catch (e) { } var o = {}; Object.keys(PLANTILLAS_DEF).forEach(function (k) { o[k] = Object.assign({}, PLANTILLAS_DEF[k], g[k] || {}); }); return o; }
  function rellenar(t, c) {
    var m = { nombre: (c.nombre || '').split(' ')[0] || 'cliente', placa: c.placa, vehiculo: String(c.tipo || 'vehículo').toLowerCase(), ultimo: c.ultimoServicio || 'último servicio', dias: c.diasSinVolver == null ? '' : c.diasSinVolver,
      descuento: (G.crm && G.crm.descuentoResena) || 10, resenas: CFG.RESENAS_URL || 'https://search.google.com/local/writereview?placeid=ChIJy2V2UQANa44RD5iJW9A1oHs' };
    return String(t).replace(/\{(\w+)\}/g, function (a, k) { return k in m ? m[k] : a; });
  }
  function formCrm() {
    $('#crm-buscar').oninput = pintarCrm;
    $('#crm-filtros').onclick = function (e) { var b = e.target.closest('[data-f]'); if (!b) return; G.filtro = b.getAttribute('data-f'); $$('#crm-filtros button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); pintarCrm(); };
    $('#crm-nuevo').onclick = function () { editarCliente(null); };
    $('#crm-lista').onclick = function (e) {
      var b = e.target.closest('[data-c]'); if (!b) return; var c = G.clientes.filter(function (x) { return x.placa === b.closest('.cli').getAttribute('data-placa'); })[0], a = b.getAttribute('data-c');
      if (!c) return; if (a === 'editar') editarCliente(c); else if (a === 'borrar') confirmarBorrarCliente(c); else mensajeCliente(c, a);
    };
  }
  function pintarCrm() {
    var di = (G.crm && G.crm.diasInactivo) || 20, q = $('#crm-buscar').value.trim().toLowerCase();
    $('[data-f=inactivos]').textContent = 'Inactivos +' + di + ' días';
    var l = G.clientes.filter(function (c) {
      if (G.filtro === 'cumple' && !c.cumpleMes) return false; if (G.filtro === 'inactivos' && !c.inactivo) return false;
      return !q || (c.nombre + ' ' + c.placa + ' ' + c.telefono + ' ' + c.correo).toLowerCase().indexOf(q) >= 0;
    });
    if (G.filtro === 'cumple') l.sort(function (a, b) { return String(a.cumpleanos).slice(5).localeCompare(String(b.cumpleanos).slice(5)); });
    if (G.filtro === 'inactivos') l.sort(function (a, b) { return (b.diasSinVolver || 0) - (a.diasSinVolver || 0); });
    $('#crm-cuenta').textContent = l.length + ' de ' + G.clientes.length;
    $('#crm-lista').innerHTML = l.length ? l.map(function (c) {
      return '<div class="cli" data-placa="' + esc(c.placa) + '"><div class="l1"><b>' + esc(c.nombre || 'Sin nombre') + '</b><span class="pl">' + esc(c.placa) + '</span>' +
        (c.cumpleMes ? '<span class="tag cum">🎂 ' + (c.cumpleHoy ? 'Hoy' : esc(String(c.cumpleanos).slice(-5).split('-').reverse().join('/'))) + '</span>' : '') +
        (c.inactivo ? '<span class="tag ina">Inactivo ' + c.diasSinVolver + ' d</span>' : '') + '</div>' +
        '<div class="l2">' + esc(c.tipo) + (c.telefono ? ' · ' + esc(c.telefono) : '') + '<br>Último: ' + esc(c.ultimoServicio || '—') + (c.fechaUltimo ? ' (' + fechaLarga(c.fechaUltimo) + ', hace ' + c.diasSinVolver + ' d)' : '') + ' · ' + c.visitas + ' visita(s) · ' + pesos(c.gastado) + '</div>' +
        '<div class="acc">' + (c.telefono ? '<button class="btn btn-wa btn-mini" type="button" data-c="wa">WhatsApp</button>' : '') + (c.correo ? '<button class="btn btn-sec btn-mini" type="button" data-c="mail">Correo</button>' : '') +
        '<button class="btn btn-sec btn-mini" type="button" data-c="editar">Editar</button>' +
        '<button class="btn btn-peligro btn-mini" type="button" data-c="borrar">Borrar</button></div></div>';
    }).join('') : '<p class="ayuda">No hay clientes con ese filtro.</p>';
  }
  function confirmarBorrarCliente(c) {
    modal('<h2>Borrar cliente</h2><p>¿Borrar este cliente del CRM?</p><p><b>Placa:</b> ' + esc(c.placa) + '<br><b>Nombre:</b> ' + esc(c.nombre || 'Sin nombre') + '</p>' +
      '<p class="ayuda">Solo se borra del CRM. El historial de servicios y sus placas se conservan. Esta acción no se puede deshacer desde el panel.</p>' +
      '<div class="acciones"><button class="btn btn-peligro" type="button" id="crm-borrar-si">Sí, borrar</button><button class="btn btn-sec" type="button" id="crm-borrar-no">Cancelar</button></div>');
    $('#crm-borrar-no').onclick = cerrarModal;
    $('#crm-borrar-si').onclick = function () {
      cerrarModal(); cargando(true);
      api('borrarCliente', { placa: c.placa }).then(function () {
        cargando(false); toast('Cliente ' + c.placa + ' borrado del CRM');
        G.clientes = G.clientes.filter(function (x) { return x.placa !== c.placa; });
        if (G.crm) G.crm.clientes = G.clientes;
        pintarCrm(); recargar(true);
      }).catch(fallo);
    };
  }
  function mensajeCliente(c, canal) {
    var P = plantillas(), def = c.cumpleMes ? 'cumple' : c.inactivo ? 'mantenimiento' : 'resena';
    modal('<h2>' + (canal === 'wa' ? 'WhatsApp' : 'Correo') + ' a ' + esc(c.nombre || c.placa) + '</h2><span class="lbl">Plantilla</span><select class="campo" id="m-pl">' +
      Object.keys(P).map(function (k) { return '<option value="' + k + '"' + (k === def ? ' selected' : '') + '>' + esc(P[k].t) + '</option>'; }).join('') + '</select>' +
      (canal === 'mail' ? '<label class="lbl" for="m-as">Asunto</label><input class="campo" id="m-as">' : '') +
      '<label class="lbl" for="m-tx">Mensaje (puedes editarlo)</label><textarea class="campo" id="m-tx" rows="6"></textarea>' +
      '<p class="ayuda">Variables: {nombre} {placa} {vehiculo} {ultimo} {dias} {descuento} {resenas}</p>' +
      '<div class="acciones"><a class="btn ' + (canal === 'wa' ? 'btn-wa' : 'btn-nar') + '" id="m-env" target="_blank" rel="noopener">Abrir ' + (canal === 'wa' ? 'WhatsApp' : 'correo') + '</a><button class="btn btn-sec" type="button" id="m-gu">Guardar como plantilla</button></div>');
    var sel = $('#m-pl'), tx = $('#m-tx'), as = $('#m-as');
    function cargar() { var p = plantillas()[sel.value]; tx.value = rellenar(p.txt, c); if (as) as.value = rellenar(p.asunto, c); enlace(); }
    function enlace() { $('#m-env').href = canal === 'wa' ? wa(c.telefono, tx.value) : 'mailto:' + c.correo + '?subject=' + encodeURIComponent(as.value) + '&body=' + encodeURIComponent(tx.value); }
    sel.onchange = cargar; tx.oninput = enlace; if (as) as.oninput = enlace; cargar();
    $('#m-gu').onclick = function () {
      var g = {}; try { g = JSON.parse(localStorage.getItem('bross_plantillas') || '{}'); } catch (e) { }
      var nom = (c.nombre || '').split(' ')[0], t = tx.value; if (nom) t = t.split(nom).join('{nombre}'); t = t.split(c.placa).join('{placa}');
      g[sel.value] = Object.assign({}, g[sel.value] || {}, { txt: t }); if (as) { g[sel.value].asunto = as.value; }
      localStorage.setItem('bross_plantillas', JSON.stringify(g)); toast('Plantilla guardada en este celular');
    };
  }
  function editarCliente(c) {
    c = c || { placa: '', tipo: 'Auto', nombre: '', telefono: '', correo: '', cumpleanos: '', notas: '' };
    var v = veh(c.tipo) || G.cat.vehiculos[0];
    modal('<h2>' + (c.placa ? 'Editar cliente' : 'Nuevo cliente') + '</h2>' +
      '<label class="lbl" for="c-placa">Placa</label><input class="campo placa" id="c-placa" maxlength="7" value="' + esc(c.placa) + '"' + (c.placa ? ' readonly' : '') + '>' +
      '<span class="lbl">Vehículo</span><select class="campo" id="c-tipo">' + G.cat.vehiculos.map(function (x) { return '<option value="' + x.id + '"' + (x.id === v.id ? ' selected' : '') + '>' + esc(x.nombre) + '</option>'; }).join('') + '</select>' +
      '<label class="lbl" for="c-nombre">Nombre</label><input class="campo" id="c-nombre" maxlength="80" value="' + esc(c.nombre) + '">' +
      '<div class="fila2"><div><label class="lbl" for="c-tel">Teléfono</label><input class="campo" id="c-tel" inputmode="tel" maxlength="15" value="' + esc(c.telefono) + '"></div>' +
      '<div><label class="lbl" for="c-cum">Cumpleaños</label><input class="campo" id="c-cum" type="date" value="' + esc(String(c.cumpleanos).length === 10 ? c.cumpleanos : '') + '"></div></div>' +
      '<label class="lbl" for="c-correo">Correo</label><input class="campo" id="c-correo" type="email" maxlength="80" value="' + esc(c.correo) + '">' +
      '<label class="lbl" for="c-notas">Notas</label><textarea class="campo" id="c-notas" rows="2" maxlength="300">' + esc(c.notas) + '</textarea>' +
      '<div class="acciones"><button class="btn btn-nar" type="button" id="c-guardar">Guardar cliente</button></div>');
    $('#c-placa').oninput = function () { this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
    $('#c-guardar').onclick = function () {
      var placa = $('#c-placa').value; if (placa.length < 5) { toast('Placa no válida', true); return; }
      cargando(true);
      api('guardarCliente', { placa: placa, tipo: $('#c-tipo').value, nombre: $('#c-nombre').value, telefono: $('#c-tel').value, correo: $('#c-correo').value, cumpleanos: $('#c-cum').value, notas: $('#c-notas').value }).then(function (d) {
        cargando(false); cerrarModal(); toast('Cliente ' + d.cliente.placa + ' guardado');
        var i = G.clientes.map(function (x) { return x.placa; }).indexOf(d.cliente.placa); if (i >= 0) G.clientes[i] = d.cliente; else G.clientes.unshift(d.cliente); pintarCrm();
      }).catch(fallo);
    };
  }

  // ---------- AJUSTES ----------
  function pintarAjustes() {
    var c = G.est.config || {};
    $('#a-tarifa').value = pesos(c.tarifa_operario_dia); $('#a-desc').value = c.descuento_resena_pct; $('#a-inact').value = c.dias_inactivo;
    $('#a-msg-listo').value = plantillaListo(c);
    $('#a-precios').innerHTML = '<tr><th>Paquete</th>' + G.cat.vehiculos.map(function (v) { return '<th>' + esc(v.nombre) + '</th>'; }).join('') + '</tr>' + G.cat.paquetes.map(function (p) {
      return '<tr><td style="color:' + p.color + ';font-weight:700">' + esc(p.nombre) + '</td>' + G.cat.vehiculos.map(function (v) { return aplica(p.precios[v.id]) ? '<td><input data-p="' + p.id + '" data-v="' + v.id + '" inputmode="numeric" aria-label="' + esc(p.nombre + ' · ' + v.nombre) + '" value="' + p.precios[v.id] + '"></td>' : '<td><span class="no-aplica" data-p="' + p.id + '" data-v="' + v.id + '">No aplica</span></td>'; }).join('') + '</tr>';
    }).join('');
    $('#a-guardar').onclick = function () {
      var precios = {}; $$('#a-precios input').forEach(function (i) { var p = i.getAttribute('data-p'); precios[p] = precios[p] || {}; precios[p][i.getAttribute('data-v')] = num(i.value); });
      $$('#a-precios .no-aplica').forEach(function (i) { var p = i.getAttribute('data-p'); precios[p] = precios[p] || {}; precios[p][i.getAttribute('data-v')] = null; });
      cargando(true);
      api('guardarConfig', { tarifa_operario_dia: num($('#a-tarifa').value), descuento_resena_pct: num($('#a-desc').value), dias_inactivo: num($('#a-inact').value), mensaje_vehiculo_listo: $('#a-msg-listo').value.slice(0, 500), precios: precios }).then(function (d) {
        cargando(false); G.est.config = d.config; G.cat.paquetes = d.paquetes; $('#op-tarifa').value = pesos(d.config.tarifa_operario_dia); totalOp(); pintarTicket(); pintarPatio(); $('#a-msg-listo').value = plantillaListo(d.config);
        if (d.config.mensaje_vehiculo_listo === undefined) { toast('Se guardaron los demás ajustes, pero falta actualizar el servidor para guardar el mensaje de vehículo listo.', true); return; }
        toast('Ajustes guardados en la hoja');
      }).catch(fallo);
    };
    $('#a-salir').onclick = function () { salir(); };
  }


  // ---------- CAJA DIRECTA, CUADRE POR FECHA Y EXCEL (31/12/2026) ----------
  var CD = { filas: [], previa: null };
  function hoyLocal() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function hoyApp() { return (G.est && G.est.fecha) || hoyLocal(); }
  function nuevaFila() { return { servicio: G.cat.paquetes[0].id, tipo: 'auto', valor: '', valorTocado: false, medio: 'Efectivo', placa: '', cliente: '', telefono: '' }; }
  function precioLista(serv, tipo) { var p = paq(serv); if (!p) return 0; return aplica(p.precios[tipo]) ? Number(p.precios[tipo]) : 0; }
  function opcionesServ(actual) {
    return G.cat.paquetes.map(function (p) { return '<option value="' + p.id + '"' + (p.id === actual ? ' selected' : '') + '>' + esc(p.nombre) + '</option>'; }).join('') +
      '<option value=""' + (!actual ? ' selected' : '') + '>Servicio personalizado</option>';
  }
  function opcionesTipo(actual) { return G.cat.vehiculos.map(function (v) { return '<option value="' + v.id + '"' + (v.id === actual ? ' selected' : '') + '>' + esc(v.nombre) + '</option>'; }).join(''); }
  function opcionesMedio(actual) { return MEDIOS.map(function (m) { return '<option' + (m === actual ? ' selected' : '') + '>' + m + '</option>'; }).join(''); }
  function pintarFilas() {
    $('#cd-filas').innerHTML = CD.filas.map(function (f, i) {
      var pl = precioLista(f.servicio, f.tipo), val = f.valorTocado ? f.valor : (pl ? pesos(pl) : f.valor);
      return '<div class="cd-fila" data-i="' + i + '"><div class="cd-cab"><b>Fila ' + (i + 1) + '</b>' + (CD.filas.length > 1 ? '<button type="button" class="quitar" data-quitar="' + i + '" aria-label="Quitar fila ' + (i + 1) + '">Quitar</button>' : '') + '</div>' +
        '<div class="fila2"><div><span class="lbl">Servicio</span><select class="campo" data-c="servicio">' + opcionesServ(f.servicio) + '</select></div>' +
        '<div><span class="lbl">Vehículo</span><select class="campo" data-c="tipo">' + opcionesTipo(f.tipo) + '</select></div></div>' +
        '<div class="fila2"><div><label class="lbl">Valor</label><input class="campo" data-c="valor" inputmode="numeric" value="' + esc(val) + '" placeholder="$ 0"></div>' +
        '<div><span class="lbl">Medio de pago</span><select class="campo" data-c="medio">' + opcionesMedio(f.medio) + '</select></div></div>' +
        '<div class="fila3"><div><label class="lbl">Placa <small>(opcional)</small></label><input class="campo placa-mini" data-c="placa" maxlength="7" autocapitalize="characters" value="' + esc(f.placa) + '" placeholder="Sin placa"></div>' +
        '<div><label class="lbl">Cliente <small>(opcional)</small></label><input class="campo" data-c="cliente" maxlength="80" value="' + esc(f.cliente) + '" placeholder="Cliente de paso"></div>' +
        '<div><label class="lbl">Teléfono <small>(opcional)</small></label><input class="campo" data-c="telefono" inputmode="tel" maxlength="15" value="' + esc(f.telefono) + '"></div></div>' +
        '<p class="cd-nota">' + (f.placa.length >= 5 ? '✔ Con placa: se actualiza el CRM de ' + esc(f.placa) : 'Sin placa: no entra al CRM' + (f.cliente ? '' : ' · quedará como «Cliente de paso»')) + '</p></div>';
    }).join('');
    totalFilas();
  }
  function totalFilas() {
    var t = 0; CD.filas.forEach(function (f) { t += f.valorTocado ? num(f.valor) : precioLista(f.servicio, f.tipo); });
    $('#cd-total').innerHTML = CD.filas.length + ' fila(s) · Total <b>' + pesos(t) + '</b>';
    $('#cd-guardar').textContent = 'Guardar ' + CD.filas.length + ' registro(s) en caja';
  }
  function iniciarCajaDirecta() {
    var hoy = hoyApp();
    $('#cd-fecha').value = hoy; $('#cd-fecha').max = hoy; $('#cq-fecha-sel').value = hoy; $('#cq-fecha-sel').max = hoy;
    CD.filas = [nuevaFila()]; pintarFilas();
    var cont = $('#cd-filas');
    cont.oninput = cont.onchange = function (e) {
      var el = e.target, c = el.getAttribute('data-c'); if (!c) return;
      var f = CD.filas[Number(el.closest('.cd-fila').getAttribute('data-i'))];
      if (c === 'placa') { el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); }
      f[c] = el.value;
      if (c === 'valor') f.valorTocado = true;
      if (c === 'servicio' || c === 'tipo') { f.valorTocado = false; pintarFilas(); }
      if (c === 'placa' || c === 'cliente') { var n = el.closest('.cd-fila').querySelector('.cd-nota'); n.innerHTML = f.placa.length >= 5 ? '✔ Con placa: se actualiza el CRM de ' + esc(f.placa) : 'Sin placa: no entra al CRM' + (f.cliente ? '' : ' · quedará como «Cliente de paso»'); }
      totalFilas();
    };
    cont.onclick = function (e) { var b = e.target.closest('[data-quitar]'); if (!b) return; CD.filas.splice(Number(b.getAttribute('data-quitar')), 1); pintarFilas(); };
    $('#cd-agregar').onclick = function () { var ult = CD.filas[CD.filas.length - 1], n = nuevaFila(); if (ult) { n.servicio = ult.servicio; n.tipo = ult.tipo; n.medio = ult.medio; } CD.filas.push(n); pintarFilas(); };
    $('#cd-guardar').onclick = guardarFilas;
    $('#cq-fecha-sel').onchange = function () { cargarCuadre(this.value || hoyApp()); };
    $('#cd-fecha').oninput = marcarFechaCaja;
    $('#cd-fecha').onchange = function () { marcarFechaCaja(); if (this.value) { $('#cq-fecha-sel').value = this.value; cargarCuadre(this.value); } };
    var zona = $('#cd-soltar'), inp = $('#cd-archivo');
    zona.onclick = function () { inp.click(); };
    zona.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } };
    inp.onchange = function () { if (this.files && this.files[0]) leerExcel(this.files[0]); this.value = ''; };
    ['dragenter', 'dragover'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.add('encima'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.remove('encima'); }); });
    zona.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) leerExcel(f); });
  }
  function fechaCampo(id) {
    var v = $(id).value, hoy = hoyApp();
    if (!v) return { error: 'Elige el día' };
    if (v > hoy) return { error: 'No se pueden registrar días futuros' };
    return { fecha: v };
  }
  function guardarFilas() {
    var fc = fechaCampo('#cd-fecha'); if (fc.error) { toast(fc.error, true); return; }
    var filas = [], err = '';
    CD.filas.forEach(function (f, i) {
      var valor = f.valorTocado ? num(f.valor) : precioLista(f.servicio, f.tipo);
      if (!valor) err = err || 'Fila ' + (i + 1) + ': escribe el valor';
      if (f.placa && f.placa.length < 5) err = err || 'Fila ' + (i + 1) + ': placa incompleta';
      filas.push({ fecha: fc.fecha, servicio: f.servicio || 'Servicio personalizado', tipo: f.tipo, valor: valor, medio: f.medio, placa: f.placa, cliente: f.cliente, telefono: f.telefono });
    });
    if (err) { toast(err, true); return; }
    enviarCaja(filas, 'manual', function () { CD.filas = [nuevaFila()]; pintarFilas(); }, '');
  }
  function enviarCaja(filas, fuente, alTerminar, duplicados) {
    cargando(true);
    api('registrarCaja', { filas: filas, fuente: fuente, duplicados: duplicados || '' }).then(function (d) {
      cargando(false);
      toast(d.guardados.length + ' registro(s) guardados en caja · ' + pesos(d.total) + (d.omitidos ? ' · ' + d.omitidos + ' repetido(s) omitido(s)' : ''));
      if (alTerminar) alTerminar();
      var fechas = {}; filas.forEach(function (f) { fechas[fechaISO(f.fecha)] = 1; });
      var ks = Object.keys(fechas); if (ks.length === 1 && ks[0]) $('#cq-fecha-sel').value = ks[0];
      recargar(true);
    }).catch(function (e) {
      cargando(false);
      if (e.datos && e.datos.duplicados) return preguntarDuplicados(filas, fuente, alTerminar, e.datos.duplicados);
      if (e.datos && e.datos.filas) { toast(e.message, true); return; }
      fallo(e);
    });
  }
  function preguntarDuplicados(filas, fuente, alTerminar, dups) {
    modal('<h2>Posibles registros repetidos</h2><p class="ayuda">Hay <b>' + dups.length + '</b> registro(s) iguales a otros ya guardados o repetidos dentro de este envío (misma fecha, servicio, vehículo, valor, medio y cliente). ¿Qué quieres hacer?</p>' +
      '<ul class="lista-mini registros">' + dups.slice(0, 30).map(function (d) { return '<li><span>Fila ' + d.n + ' · ' + fechaLarga(d.fecha) + ' · ' + esc(d.servicio) + ' · ' + esc(d.tipo) + ' · ' + esc(d.placa || d.cliente || 'Cliente de paso') + ' <small>(' + esc(d.motivo) + ')</small></span><b>' + pesos(d.valor) + '</b></li>'; }).join('') + '</ul>' +
      '<div class="acciones"><button class="btn btn-nar" type="button" id="dup-omitir">Guardar solo los nuevos</button><button class="btn btn-sec" type="button" id="dup-todos">Guardar todos (no son repetidos)</button><button class="btn btn-sec" type="button" id="dup-cancelar">Cancelar</button></div>');
    $('#dup-omitir').onclick = function () { cerrarModal(); enviarCaja(filas, fuente, alTerminar, 'omitir'); };
    $('#dup-todos').onclick = function () { cerrarModal(); enviarCaja(filas, fuente, alTerminar, 'todos'); };
    $('#dup-cancelar').onclick = cerrarModal;
  }

  // ----- Excel / CSV -----
  function normTxt(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function fechaISO(v) {
    if (v == null) return '';
    var s = String(v).trim(), m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/))) { var y = +m[3]; if (y < 100) y += 2000; return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }
    if (/^\d{4,6}(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) { var t = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5); return t.toISOString().slice(0, 10); }
    return s;
  }
  function fechaValida(iso) { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false; var d = new Date(iso + 'T12:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === iso; }
  function valorNum(v) {
    var s = String(v == null ? '' : v).trim().replace(/\$|\s|cop/gi, '');
    if (!s) return NaN;
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, ''); else if (/^\d+([.,]\d{1,2})$/.test(s)) s = s.replace(',', '.'); else if (!/^\d+$/.test(s)) return NaN;
    return Number(s);
  }
  function buscarServ(v) { var s = normTxt(v).replace(/^mi /, ''); return G.cat.paquetes.filter(function (p) { return normTxt(p.nombre) === s || p.id === s; })[0] || (/^(servicio personalizado|personalizado|otro)$/.test(s) ? { id: '', nombre: 'Servicio personalizado', precios: {} } : null); }
  function buscarTipo(v) {
    var s = normTxt(v).replace(/-/g, ' ');
    if (/^(carro|automovil|sedan)$/.test(s)) s = 'auto'; if (/^camioneta g(ran)?de$/.test(s)) s = 'camioneta grande'; if (/^(campero|suv)$/.test(s)) s = 'camioneta'; if (s === 'motocicleta') s = 'moto';
    return G.cat.vehiculos.filter(function (x) { return normTxt(x.nombre) === s; })[0] || null;
  }
  function buscarMedio(v) { var s = normTxt(v); if (!s) return 'Efectivo'; if (/qr|llave|transfer|bancolombia/.test(s)) return 'QR/Llave'; if (/nequi|daviplata/.test(s)) return 'Nequi'; if (/efectivo|cash/.test(s)) return 'Efectivo'; return null; }
  function mapearColumnas(celdas) {
    var m = {};
    celdas.forEach(function (c, i) {
      var s = normTxt(c); if (!s) return;
      if (m.fecha == null && /^fecha/.test(s)) m.fecha = i;
      else if (m.servicio == null && /^(servicio|paquete|plan)/.test(s)) m.servicio = i;
      else if (m.tipo == null && /(vehiculo|tipo)/.test(s)) m.tipo = i;
      else if (m.valor == null && /^(valor|precio|total)/.test(s)) m.valor = i;
      else if (m.medio == null && /(medio|pago|forma)/.test(s)) m.medio = i;
      else if (m.placa == null && /^placa/.test(s)) m.placa = i;
      else if (m.cliente == null && /(nombre|cliente)/.test(s)) m.cliente = i;
      else if (m.telefono == null && /(telefono|celular|whatsapp)/.test(s)) m.telefono = i;
    });
    return m;
  }
  function leerExcel(file) {
    if (!window.LeerTabla) { toast('No se cargó el lector de Excel. Recarga la página.', true); return; }
    cargando(true);
    window.LeerTabla.leerArchivo(file).then(function (t) {
      cargando(false);
      var filas = t.filas.filter(function (f) { return f.celdas.some(function (c) { return String(c).trim() !== ''; }); });
      var iEnc = -1, cols = null;
      for (var i = 0; i < Math.min(filas.length, 10); i++) { var m = mapearColumnas(filas[i].celdas); if (m.fecha != null && m.servicio != null) { iEnc = i; cols = m; break; } }
      if (iEnc < 0) { toast('No encontré los encabezados (Fecha, Servicio, Tipo de vehículo, Valor, Medio de pago…). Usa la plantilla.', true); return; }
      var faltan = ['tipo', 'valor', 'medio'].filter(function (k) { return cols[k] == null; });
      if (faltan.length) { toast('Faltan columnas en el archivo: ' + faltan.join(', '), true); return; }
      var hoy = hoyApp(), out = [];
      filas.slice(iEnc + 1).forEach(function (f) {
        var g = function (k) { return cols[k] == null ? '' : String(f.celdas[cols[k]] == null ? '' : f.celdas[cols[k]]).trim(); };
        if (normTxt(f.celdas.join(' ')).indexOf('ejemplo') >= 0 && !g('fecha')) return;
        var errores = [], fechaRaw = g('fecha'), fecha = fechaISO(fechaRaw);
        if (!fechaRaw) errores.push('Falta la fecha'); else if (!fechaValida(fecha)) errores.push('Fecha inválida «' + fechaRaw + '»'); else if (fecha > hoy) errores.push('Fecha futura ' + fechaLarga(fecha));
        var p = buscarServ(g('servicio')); if (!g('servicio')) errores.push('Falta el servicio'); else if (!p) errores.push('Servicio desconocido «' + g('servicio') + '»');
        var v = buscarTipo(g('tipo')); if (!g('tipo')) errores.push('Falta el tipo de vehículo'); else if (!v) errores.push('Tipo de vehículo desconocido «' + g('tipo') + '»');
        var valor = valorNum(g('valor'));
        if (!g('valor') && p && v && p.id && aplica(p.precios[v.id])) valor = Number(p.precios[v.id]);
        if (!(valor > 0)) errores.push('Valor inválido «' + g('valor') + '»');
        var medio = buscarMedio(g('medio')); if (!medio) errores.push('Medio de pago desconocido «' + g('medio') + '»');
        var placa = g('placa').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (placa && placa.length < 5) errores.push('Placa incompleta «' + placa + '»');
        var ejemplo = /ejemplo/i.test(f.celdas.join(' '));
        out.push({ n: f.n, fecha: fecha, fechaTxt: fechaRaw, servicio: p ? (p.id || 'Servicio personalizado') : g('servicio'), servicioNombre: p ? p.nombre : g('servicio'), tipo: v ? v.id : g('tipo'), tipoNombre: v ? v.nombre : g('tipo'),
          valor: valor > 0 ? Math.round(valor) : 0, medio: medio || g('medio'), placa: placa, cliente: g('cliente'), telefono: g('telefono'), errores: errores, ejemplo: ejemplo, incluir: !errores.length && !ejemplo });
      });
      if (!out.length) { toast('El archivo no tiene filas de registros debajo de los encabezados.', true); return; }
      CD.previa = { nombre: file.name, filas: out };
      pintarPrevia();
    }).catch(function (e) { cargando(false); toast((e && e.message) || 'No se pudo leer el archivo', true); });
  }
  function pintarPrevia() {
    var pv = CD.previa, box = $('#cd-previa'); if (!pv) { box.classList.add('oculto'); return; }
    var malas = pv.filas.filter(function (f) { return f.errores.length; }).length, ej = pv.filas.filter(function (f) { return f.ejemplo; }).length;
    var buenas = pv.filas.filter(function (f) { return f.incluir; }), total = buenas.reduce(function (a, f) { return a + f.valor; }, 0);
    box.innerHTML = '<h2 style="margin-top:14px">Vista previa: ' + esc(pv.nombre) + '</h2>' +
      '<p class="ayuda" id="prev-resumen">' + pv.filas.length + ' fila(s) · <b>' + buenas.length + '</b> lista(s) para guardar (' + pesos(total) + ')' + (malas ? ' · <b class="mal">' + malas + ' con errores</b>' : '') + (ej ? ' · ' + ej + ' de EJEMPLO (desmarcadas)' : '') + '</p>' +
      '<div class="prev-lista" id="prev-tabla">' +
      pv.filas.map(function (f, i) {
        var quien = f.placa ? f.placa + (f.cliente ? ' · ' + f.cliente : '') : (f.cliente || 'Cliente de paso');
        return '<div class="prev-fila ' + (f.errores.length ? 'fila-mal' : f.ejemplo ? 'fila-ej' : '') + '"><label class="prev-chk"><input type="checkbox" data-inc="' + i + '"' + (f.incluir ? ' checked' : '') + (f.errores.length ? ' disabled' : '') + ' aria-label="Incluir fila ' + f.n + '"><span>Fila ' + f.n + '</span></label>' +
          '<div class="prev-datos"><b>' + esc(f.servicioNombre) + '</b> · ' + esc(f.tipoNombre) + '<br><small>' + esc(fechaValida(f.fecha) ? fechaLarga(f.fecha) : f.fechaTxt) + ' · ' + esc(f.medio) + ' · ' + esc(quien) + '</small>' +
          '<div class="prev-estado">' + (f.errores.length ? '<span class="mal">✘ ' + esc(f.errores.join('; ')) + '</span>' : f.ejemplo ? '<span class="ej">Fila de EJEMPLO (no se guarda)</span>' : '<span class="bien">✔ Lista</span>') + '</div></div>' +
          '<b class="prev-valor">' + (f.valor ? pesos(f.valor) : '—') + '</b></div>';
      }).join('') + '</div>' +
      (malas ? '<p class="ayuda">Las filas con errores no se guardan. Corrígelas en el Excel y vuelve a subirlo, o guarda solo las filas marcadas.</p>' : '') +
      '<div class="acciones"><button class="btn btn-nar" type="button" id="prev-guardar">Confirmar y guardar</button><button class="btn btn-sec" type="button" id="prev-cancelar">Cancelar</button></div>';
    box.classList.remove('oculto');
    box.onchange = function (e) { var c = e.target.getAttribute('data-inc'); if (c == null) return; pv.filas[Number(c)].incluir = e.target.checked; pintarPrevia(); };
    $('#prev-cancelar').onclick = function () { CD.previa = null; pintarPrevia(); };
    $('#prev-guardar').onclick = function () {
      var sel = pv.filas.filter(function (f) { return f.incluir && !f.errores.length; });
      if (!sel.length) { toast('No hay filas marcadas para guardar', true); return; }
      modal('<h2>Confirmar cargue</h2><p class="ayuda">Se guardarán <b>' + sel.length + '</b> registro(s) en caja por <b>' + pesos(sel.reduce(function (a, f) { return a + f.valor; }, 0)) + '</b>, cada uno en la fecha indicada en su fila.</p>' +
        '<div class="acciones"><button class="btn btn-nar" type="button" id="conf-si">Sí, guardar</button><button class="btn btn-sec" type="button" id="conf-no">Volver</button></div>');
      $('#conf-no').onclick = cerrarModal;
      $('#conf-si').onclick = function () {
        cerrarModal();
        enviarCaja(sel.map(function (f) { return { fecha: f.fecha, servicio: f.servicio, tipo: f.tipo, valor: f.valor, medio: f.medio, placa: f.placa, cliente: f.cliente, telefono: f.telefono }; }), 'excel', function () { CD.previa = null; pintarPrevia(); }, '');
      };
    };
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ----- Cuadre por fecha -----
  var cuadreSeq = 0;
  function cargarCuadre(fecha) {
    var seq = ++cuadreSeq;
    return api('cajaDia', { fecha: fecha }).then(function (d) { if (seq !== cuadreSeq) return; G.cuadre = d; pintarCuadre(); }).catch(function (e) {
      if (seq !== cuadreSeq) return;
      if (/desconocida/.test(e.message || '')) { G.cuadre = null; return; }
      fallo(e);
    });
  }
  function liRegistro(s, conAnular) {
    var quien = s.placa ? s.placa + (s.cliente && s.cliente !== 'Cliente de paso' ? ' · ' + s.cliente : '') : (s.cliente || 'Cliente de paso');
    return '<li data-id="' + esc(s.id) + '"><span><b class="rid">' + esc(s.id) + '</b> · ' + esc(quien) + '<br><small>' + esc(s.tipo) + ' · ' + esc(s.paquete) + ' · ' + esc(s.medio) + (s.canal === 'PATIO' ? ' · ' + esc(s.estado) : '') + (s.historial && /editado/.test(s.historial) ? ' · ✎ editado' : '') + '</small></span>' +
      '<b>' + pesos(s.valor) + '</b>' + (conAnular ? '<button type="button" class="btn btn-sec btn-mini" data-anular="' + esc(s.id) + '">Anular</button>' : '') + '</li>';
  }
  function pintarCuadre() {
    var d = G.cuadre; if (!d) return;
    var c = d.caja; $('#cq-fecha').textContent = fechaLarga(d.fecha) + (d.fecha === d.hoy ? ' (hoy)' : '');
    $('#kpis').innerHTML = '<div class="kpi"><small>Servicios</small><b>' + c.servicios + '</b></div><div class="kpi"><small>Ingresos</small><b>' + pesos(c.ingresos) + '</b></div>' +
      '<div class="kpi"><small>Gastos e insumos</small><b>' + pesos(c.gastos) + '</b></div><div class="kpi"><small>Pagos operarios</small><b>' + pesos(c.operarios) + '</b></div>' +
      '<div class="kpi neto"><small>Flujo neto del día</small><b>' + pesos(c.neto) + '</b></div>';
    $('#medios').innerHTML = MEDIOS.map(function (m) { return '<div class="medio" data-medio="' + m + '"><small>' + m + '</small><b>' + pesos(c.medios[m] || 0) + '</b></div>'; }).join('');
    $('#cq-origen').textContent = 'Patio: ' + c.serviciosPatio + ' servicio(s) · ' + pesos(c.ingresosPatio) + '  |  Caja directa: ' + c.serviciosCaja + ' registro(s) · ' + pesos(c.ingresosCaja) + (c.anulados ? '  |  Anulados: ' + c.anulados : '');
    $('#cq-caja').innerHTML = d.registrosCaja.length ? d.registrosCaja.map(function (s) { return liRegistro(s, true); }).join('') : '<li><span>Sin registros de caja este día</span></li>';
    $('#cq-patio').innerHTML = d.patio.length ? d.patio.map(function (s) { return liRegistro(s, false); }).join('') : '<li><span>Sin servicios del Patio este día</span></li>';
    $('#cq-gastos').innerHTML = htmlSalidas('#cq-gastos', 'gastos', d, false, d.fecha) || '<li><span>Sin gastos este día</span></li>';
    $('#cq-turnos').innerHTML = htmlSalidas('#cq-turnos', 'turnos', d, false, d.fecha) || '<li><span>Sin pagos a operarios este día</span></li>';
    var anuladas = htmlSalidas('#cq-salidas-anuladas', 'gastos', d, true, d.fecha) + htmlSalidas('#cq-salidas-anuladas', 'turnos', d, true, d.fecha);
    $('#cq-salidas-anuladas').innerHTML = anuladas;
    $('#cq-anulados-box').classList.toggle('oculto', !d.anulados.length && !anuladas);
    $('#cq-anulados').innerHTML = d.anulados.map(function (s) { return liRegistro(s, false); }).join('');
  }
  $('#cq-caja') && ($('#cq-caja').onclick = function (e) {
    var b = e.target.closest('[data-anular]'); if (!b) return; var id = b.getAttribute('data-anular');
    var s = (G.cuadre.registrosCaja || []).filter(function (x) { return x.id === id; })[0];
    modal('<h2>Anular registro ' + esc(id) + '</h2><p class="ayuda">' + esc(s ? (s.placa || s.cliente || 'Cliente de paso') + ' · ' + s.paquete + ' · ' + pesos(s.valor) : '') + '</p><p>El registro queda marcado como <b>ANULADO</b> y deja de sumar en la caja. No se borra el historial.</p>' +
      '<div class="acciones"><button class="btn btn-peligro" type="button" id="an-si">Sí, anular</button><button class="btn btn-sec" type="button" id="an-no">Cancelar</button></div>');
    $('#an-no').onclick = cerrarModal;
    $('#an-si').onclick = function () { cerrarModal(); cargando(true); api('anularServicio', { id: id, motivo: 'Registro de caja' }).then(function () { cargando(false); toast('Registro ' + id + ' anulado'); recargar(true); }).catch(fallo); };
  });

  // ---------- PATIO: BORRAR Y EDITAR TICKET ----------
  function borrarPatio(s) {
    modal('<h2>Borrar ' + esc(s.placa) + '</h2><p class="ayuda">Ticket ' + esc(s.id) + ' · ' + esc(s.paquete) + ' · ' + pesos(s.valor) + ' · ' + esc(s.estado) + '</p>' +
      '<p>El vehículo sale del Patio. ' + 'Queda como <b>ANULADO</b> en la hoja: deja de sumar en la caja y en el CRM, pero se conserva el historial.</p>' +
      '<div class="acciones"><button class="btn btn-peligro" type="button" id="bp-si">Sí, borrar</button><button class="btn btn-sec" type="button" id="bp-no">Cancelar</button></div>');
    $('#bp-no').onclick = cerrarModal;
    $('#bp-si').onclick = function () { cerrarModal(); cargando(true); api('anularServicio', { id: s.id, motivo: 'Borrado del Patio' }).then(function () { cargando(false); toast(s.placa + ' borrado del Patio'); recargar(true); }).catch(fallo); };
  }
  var E = null;
  function nombreCar(p, id) { var c = car(id); if (!c) return ''; return (p && p.etiquetas && p.etiquetas[id]) || c.nombre; }
  function idsDesdeTexto(s) {
    var nombres = String(s.caracteristicas || '').split(' · ').map(function (x) { return x.trim(); }).filter(Boolean), ids = [], extra = [];
    nombres.forEach(function (n) {
      var c = G.cat.caracteristicas.filter(function (x) { return x.nombre === n; })[0];
      if (!c) { var pk = G.cat.paquetes.filter(function (p) { return p.etiquetas && Object.keys(p.etiquetas).some(function (k) { return p.etiquetas[k] === n; }); })[0]; if (pk) c = car(Object.keys(pk.etiquetas).filter(function (k) { return pk.etiquetas[k] === n; })[0]); }
      if (c) ids.push(c.id); else extra.push(n);
    });
    return { ids: ids, extra: extra.join(', ') };
  }
  function editarTicket(s) {
    var p = G.cat.paquetes.filter(function (x) { return String(s.paquete).indexOf(x.nombre) === 0; })[0] || null;
    var v = veh(s.tipo), d = idsDesdeTexto(s);
    E = { id: s.id, orig: s, veh: v ? v.id : 'auto', paq: p ? p.id : '', sel: d.ids, extra: d.extra, medio: s.medio, manual: s.personalizado ? pesos(s.valor) : '' };
    pintarEditor();
  }
  function calcE() {
    var p = E.paq ? paq(E.paq) : null, base = p ? p.caracteristicas : [];
    var mas = E.sel.filter(function (x) { return base.indexOf(x) < 0; }), menos = base.filter(function (x) { return E.sel.indexOf(x) < 0; });
    return { p: p, mas: mas, menos: menos, pers: !p || mas.length > 0 || menos.length > 0 || !!E.extra, sugerido: p ? p.precios[E.veh] : 0 };
  }
  function pintarEditor() {
    var s = E.orig, k = calcE();
    var html = '<h2>Editar ticket ' + esc(s.id) + ' · ' + esc(s.placa) + '</h2><p class="ayuda">Cambia el servicio, los extras o el valor. Al guardar se regenera el ticket con los datos nuevos y queda la traza del cambio.</p>' +
      '<span class="lbl">Tipo de vehículo</span><div class="seg cuatro" id="e-veh"></div><span class="lbl">Paquete</span><div class="seg dos" id="e-paq"></div>' +
      '<span class="lbl">Características <small>(toca para quitar o agregar)</small></span><div class="togs" id="e-car"></div>' +
      '<label class="lbl" for="e-extra">Otra característica / servicio extra</label><input class="campo" id="e-extra" maxlength="120" value="' + esc(E.extra) + '">' +
      '<div class="precio-box" id="e-precio"></div><span class="lbl">Medio de pago</span><div class="seg tres" id="e-medio"></div>' +
      '<div class="fila2"><div><label class="lbl" for="e-cliente">Cliente</label><input class="campo" id="e-cliente" maxlength="80" value="' + esc(s.cliente) + '"></div><div><label class="lbl" for="e-tel">Teléfono</label><input class="campo" id="e-tel" inputmode="tel" maxlength="15" value="' + esc(s.telefono) + '"></div></div>' +
      (s.historial ? '<p class="ayuda">Historial: ' + esc(s.historial) + '</p>' : '') +
      '<div class="acciones"><button class="btn btn-nar" type="button" id="e-guardar">Guardar y regenerar ticket</button><button class="btn btn-sec" type="button" id="e-cancelar">Cancelar</button></div>';
    modal(html);
    seg($('#e-veh'), G.cat.vehiculos.map(function (v) { return { v: v.id, t: v.nombre }; }), E.veh, 'data-veh', function (v) { leerEditor(); E.veh = v; pintarEditor(); });
    seg($('#e-paq'), G.cat.paquetes.map(function (p) { return { v: p.id, t: p.nombre + ' · ' + tarifa(p.precios[E.veh]), c: p.color }; }).concat([{ v: '', t: 'Personalizado' }]), E.paq || '', 'data-paq', function (v) { leerEditor(); E.paq = v || ''; if (E.paq) E.sel = paq(E.paq).caracteristicas.slice(); E.manual = ''; pintarEditor(); });
    $$('#e-paq [data-paq]').forEach(function (b) { var p = paq(b.getAttribute('data-paq')); if (p && !aplica(p.precios[E.veh])) b.disabled = true; });
    seg($('#e-medio'), MEDIOS.map(function (m) { return { v: m, t: m }; }), E.medio, 'data-medio', function (v) { leerEditor(); E.medio = v; pintarEditor(); });
    var col = k.p ? k.p.color : '#F2642B'; $('#e-car').style.setProperty('--c', col);
    $('#e-car').innerHTML = G.cat.caracteristicas.map(function (c) {
      var m = k.mas.indexOf(c.id) >= 0 ? '<span class="marca mas">+ AGREGADO</span>' : k.menos.indexOf(c.id) >= 0 ? '<span class="marca menos">− QUITADO</span>' : '';
      return '<button type="button" class="tog" data-car="' + c.id + '" aria-pressed="' + (E.sel.indexOf(c.id) >= 0) + '"><i></i><span>' + esc(nombreCar(k.p, c.id)) + '</span>' + (k.p ? m : '') + '</button>';
    }).join('');
    $('#e-car').onclick = function (e) { var b = e.target.closest('[data-car]'); if (!b) return; leerEditor(); var id = b.getAttribute('data-car'), i = E.sel.indexOf(id); if (i >= 0) E.sel.splice(i, 1); else E.sel.push(id); pintarEditor(); };
    pintarPrecioE();
    $('#e-cancelar').onclick = cerrarModal;
    $('#e-guardar').onclick = guardarEdicion;
  }
  function leerEditor() { if ($('#e-extra')) E.extra = $('#e-extra').value.trim(); if ($('#e-manual')) E.manual = $('#e-manual').value; if ($('#e-cliente')) { E.cliente = $('#e-cliente').value; E.tel = $('#e-tel').value; } }
  function pintarPrecioE() {
    var k = calcE(), box = $('#e-precio');
    if (k.p && !aplica(k.sugerido)) { box.innerHTML = '<p class="ayuda" role="alert">' + esc(k.p.nombre) + ' no aplica para ' + esc(veh(E.veh).nombre.toLowerCase()) + '.</p>'; $('#e-guardar').disabled = true; return; }
    if (!k.pers) { box.innerHTML = '<div class="fila"><div><small>' + esc(k.p.nombre) + ' · ' + esc(veh(E.veh).nombre) + '</small><br><small>Precio de lista</small></div><strong>' + pesos(k.sugerido) + '</strong></div>'; return; }
    var cambios = k.mas.map(function (x) { return '+ ' + nombreCar(k.p, x); }).concat(k.menos.map(function (x) { return '− ' + nombreCar(k.p, x); })).concat(E.extra ? ['+ ' + E.extra] : []);
    box.innerHTML = '<div class="fila"><small><b style="color:#F2642B">SERVICIO PERSONALIZADO</b>' + (k.p ? ' · lista ' + pesos(k.sugerido) : '') + '</small></div>' + (cambios.length ? '<small>' + esc(cambios.join(' · ')) + '</small>' : '') +
      '<label class="lbl" for="e-manual">Precio</label><input class="campo" id="e-manual" inputmode="numeric" placeholder="$ 0" value="' + esc(E.manual || (k.sugerido ? pesos(k.sugerido) : '')) + '">';
  }
  function guardarEdicion() {
    leerEditor(); var k = calcE();
    if (k.p && !aplica(k.sugerido)) { toast('Ese servicio no aplica para este vehículo', true); return; }
    if (!E.sel.length && !E.extra) { toast('Elige al menos una característica', true); return; }
    var manual = k.pers ? num($('#e-manual') ? $('#e-manual').value : E.manual) : 0;
    if (k.pers && !manual) { toast('Servicio personalizado: escribe el precio', true); return; }
    cargando(true);
    api('editarServicio', { id: E.id, tipo: E.veh, paquete: E.paq || '', caracteristicas: E.sel, extra: E.extra, valorManual: manual, medio: E.medio, cliente: E.cliente != null ? E.cliente : E.orig.cliente, telefono: E.tel != null ? E.tel : E.orig.telefono })
      .then(function (d) { cargando(false); toast('Ticket ' + d.servicio.id + ' actualizado · ' + pesos(d.servicio.valor)); verTicket(d.servicio); recargar(true); }).catch(fallo);
  }

  // ---------- arranque ----------
  pintarTeclado();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { });
  if (!CFG.API_URL) { $('#pin-msg').textContent = 'Falta configurar la API: ejecuta build_site.py --api URL'; $('#pin-msg').classList.add('err'); }
  else if (G.pin) entrar(G.pin);
})();
