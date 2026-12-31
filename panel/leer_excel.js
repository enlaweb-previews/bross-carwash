/* Lector mínimo de .xlsx y .csv en el navegador (sin CDN). Lee la primera hoja con datos o la hoja "Registros".
   Soporta ZIP almacenado o comprimido con deflate (DecompressionStream), textos compartidos, textos en línea y números. */
(function (root) {
  'use strict';
  function u16(v, o) { return v.getUint16(o, true); }
  function u32(v, o) { return v.getUint32(o, true); }
  async function inflar(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no puede leer archivos .xlsx. Guarda el archivo como .csv e inténtalo de nuevo.');
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function abrirZip(buf) {
    var v = new DataView(buf), bytes = new Uint8Array(buf), fin = -1;
    for (var i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) { if (u32(v, i) === 0x06054b50) { fin = i; break; } }
    if (fin < 0) throw new Error('El archivo no es un Excel .xlsx válido');
    var n = u16(v, fin + 10), off = u32(v, fin + 16), dir = {};
    for (var k = 0; k < n; k++) {
      if (u32(v, off) !== 0x02014b50) break;
      var metodo = u16(v, off + 10), comp = u32(v, off + 20), nl = u16(v, off + 28), xl = u16(v, off + 30), cl = u16(v, off + 32), local = u32(v, off + 42);
      var nombre = new TextDecoder().decode(bytes.subarray(off + 46, off + 46 + nl));
      dir[nombre] = { metodo: metodo, comp: comp, local: local };
      off += 46 + nl + xl + cl;
    }
    return {
      tiene: function (nombre) { return !!dir[nombre]; },
      texto: async function (nombre) {
        var e = dir[nombre]; if (!e) return null;
        var lnl = u16(v, e.local + 26), lxl = u16(v, e.local + 28), ini = e.local + 30 + lnl + lxl;
        var datos = bytes.subarray(ini, ini + e.comp);
        if (e.metodo === 8) datos = await inflar(datos); else if (e.metodo !== 0) throw new Error('Compresión ZIP no soportada');
        return new TextDecoder('utf-8').decode(datos);
      }
    };
  }
  function xml(t) { return new DOMParser().parseFromString(t, 'application/xml'); }
  function colIdx(ref) { var m = /^([A-Z]+)/.exec(ref || ''), n = 0; if (!m) return -1; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
  async function leerXlsx(buf) {
    var z = await abrirZip(buf);
    var wb = xml(await z.texto('xl/workbook.xml'));
    var rels = xml(await z.texto('xl/_rels/workbook.xml.rels'));
    var mapa = {}; Array.prototype.forEach.call(rels.getElementsByTagName('Relationship'), function (r) { mapa[r.getAttribute('Id')] = r.getAttribute('Target'); });
    var hojas = Array.prototype.map.call(wb.getElementsByTagName('sheet'), function (s) {
      var rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      var t = mapa[rid] || ''; t = t.replace(/^\//, ''); if (t.indexOf('xl/') !== 0) t = 'xl/' + t;
      return { nombre: s.getAttribute('name'), ruta: t };
    });
    var compartidos = [];
    if (z.tiene('xl/sharedStrings.xml')) {
      var ss = xml(await z.texto('xl/sharedStrings.xml'));
      Array.prototype.forEach.call(ss.getElementsByTagName('si'), function (si) {
        var t = ''; Array.prototype.forEach.call(si.getElementsByTagName('t'), function (x) { if (!x.parentNode || x.parentNode.nodeName !== 'rPh') t += x.textContent; });
        compartidos.push(t);
      });
    }
    var elegida = hojas.filter(function (h) { return /^registros$/i.test(h.nombre || ''); })[0] || hojas[0];
    if (!elegida) throw new Error('El Excel no tiene hojas');
    var sh = xml(await z.texto(elegida.ruta)), filas = [];
    Array.prototype.forEach.call(sh.getElementsByTagName('row'), function (row) {
      var nFila = Number(row.getAttribute('r')) || filas.length + 1, celdas = [];
      Array.prototype.forEach.call(row.getElementsByTagName('c'), function (c) {
        var ci = colIdx(c.getAttribute('r')); if (ci < 0) ci = celdas.length;
        var tipo = c.getAttribute('t'), val = '';
        if (tipo === 'inlineStr') { Array.prototype.forEach.call(c.getElementsByTagName('t'), function (x) { val += x.textContent; }); }
        else {
          var vv = c.getElementsByTagName('v')[0]; val = vv ? vv.textContent : '';
          if (tipo === 's') val = compartidos[Number(val)] || '';
        }
        celdas[ci] = val;
      });
      for (var j = 0; j < celdas.length; j++) if (celdas[j] == null) celdas[j] = '';
      filas.push({ n: nFila, celdas: celdas });
    });
    return { hoja: elegida.nombre, filas: filas };
  }
  function leerCsv(texto) {
    texto = texto.replace(/^\uFEFF/, '');
    var primera = texto.split(/\r?\n/)[0] || '', sep = (primera.split(';').length > primera.split(',').length) ? ';' : ((primera.split('\t').length > primera.split(',').length) ? '\t' : ',');
    var filas = [], fila = [], campo = '', q = false;
    for (var i = 0; i < texto.length; i++) {
      var ch = texto[i];
      if (q) { if (ch === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { fila.push(campo); campo = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && texto[i + 1] === '\n') i++; fila.push(campo); filas.push(fila); fila = []; campo = ''; }
      else campo += ch;
    }
    if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
    return { hoja: 'CSV', filas: filas.map(function (f, k) { return { n: k + 1, celdas: f }; }) };
  }
  async function leerArchivo(file) {
    var nombre = String(file.name || '').toLowerCase();
    if (/\.csv$|\.txt$/.test(nombre) || file.type === 'text/csv') return leerCsv(await file.text());
    if (/\.xls$/.test(nombre)) throw new Error('El formato .xls antiguo no se puede leer. En Excel usa «Guardar como» → .xlsx o .csv.');
    return leerXlsx(await file.arrayBuffer());
  }
  root.LeerTabla = { leerArchivo: leerArchivo, leerCsv: leerCsv, leerXlsx: leerXlsx };
})(window);
