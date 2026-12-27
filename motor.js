// Motor mínimo: carga los datos de la carpeta data/, guarda carteras y alarmas
// en este navegador y redibuja la página. No hace falta tocarlo para cambiar datos o textos.
(function () {
  var DATOS = ["analisis", "ano2026", "bancos", "cadena", "calendario", "demografia", "emergentes", "empleo", "expertos", "macro", "manada", "mercado", "noticias", "objetivos", "reparto", "sectores", "senales", "supuestos", "tendencias"];
  var datos = {}, calcs = {}, draws = {}, cache = {}, hechos = new Map();
  var CLAVE = 'panel-inversion:';
  function leeGuardado(col) {
    try { return JSON.parse(localStorage.getItem(CLAVE + col) || '[]'); } catch (e) { return []; }
  }
  function escribeGuardado(col, filas) { localStorage.setItem(CLAVE + col, JSON.stringify(filas)); }
  var dash = {
    colors: ['#3b6fd4', '#d97706', '#2e9e6b', '#b0489a', '#7a6ad8', '#c0504d', '#3aa0a8'],
    data: function (id) {
      if (id === 'carteras' || id === 'alarmas') return {status: 'ok', data: leeGuardado(id)};
      if (calcs[id]) {
        if (!(id in cache)) { var c = calcs[id]; cache[id] = c.fn.apply(null, c.inputs.map(function (i) { return dash.data(i).data; })); }
        return {status: 'ok', data: cache[id]};
      }
      if (datos[id]) return {status: 'ok', data: datos[id]};
      return {status: 'missing', data: []};
    },
    calc: function (id, o) { calcs[id] = o; },
    draw: function (nombre, fn) {
      if (fn) { draws[nombre] = fn; return; }
      var f = draws[nombre]; if (!f) return;
      document.querySelectorAll('[data-draw="' + nombre + '"]').forEach(function (el) {
        try {
          if (typeof f === 'function') f(el);
          else { if (!hechos.has(el)) { el.replaceChildren(); hechos.set(el, f.mount(el)); } f.update(el, hechos.get(el)); }
        } catch (e) { console.error('Error al dibujar ' + nombre, e); }
      });
    },
    todo: function () { Object.keys(draws).forEach(function (n) { dash.draw(n); }); },
    setLink: function (id) { try { history.replaceState(null, '', '#' + id); } catch (e) { /* sin historial */ } },
    onData: function (fn) { fn(); }
  };
  window.dash = dash;
  // Sustituto de la tienda de Claude: guarda en el navegador.
  window.claude = {use: function (nombre) {
    if (nombre === 'user') return Promise.resolve({id: function () { return Promise.resolve('local'); }});
    if (nombre === 'db') return Promise.resolve({doc: function (ruta) {
      var p = ruta.split('/'), id = p[p.length - 1], col = p[p.length - 2];
      return {
        set: function (fila) { var f = leeGuardado(col).filter(function (r) { return r.id !== id; }); f.push(Object.assign({id: id}, fila)); escribeGuardado(col, f); dash.todo(); return Promise.resolve(); },
        delete: function () { escribeGuardado(col, leeGuardado(col).filter(function (r) { return r.id !== id; })); dash.todo(); return Promise.resolve(); }
      };
    }});
    return Promise.resolve(null);
  }};
  Promise.all(DATOS.map(function (n) {
    return fetch('data/' + n + '.json').then(function (r) { if (!r.ok) throw new Error(n); return r.json(); }).then(function (j) { datos[n] = j; });
  })).then(function () {
    var s = document.createElement('script'); s.src = 'app.js';
    s.onload = function () {
      document.querySelectorAll('.p27-carga').forEach(function (e) { e.remove(); });
      dash.todo();
      var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(dash.todo, 150); });
    };
    document.body.appendChild(s);
  }).catch(function (e) {
    document.querySelectorAll('.p27-carga').forEach(function (el) { el.textContent = 'No se han podido cargar los datos (' + e.message + '). Si has abierto el archivo con doble clic, sírvelo desde un servidor web: lee el README.'; });
  });
})();
