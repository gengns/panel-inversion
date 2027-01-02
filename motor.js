// Motor mínimo: carga los datos de la carpeta data/, guarda carteras y alarmas
// en este navegador, aplica el idioma y redibuja la página. No hace falta tocarlo para cambiar datos o textos.
(function () {
  var DATOS = ["activos", "adelantos", "analisis", "ano2026", "bancos", "bolsa", "cadenas", "calendario", "cifrasia", "correlaciones", "curva", "demografia", "emergentes", "empleo", "episodios", "escenarios", "expertos", "historico", "iconos", "ilustraciones", "informes", "jst", "lectura", "macro", "manada", "mercado", "noticias", "objetivos", "recesiones", "referencias", "reparto", "sectores", "seguimiento", "senales", "series", "supuestos", "tablas", "tendencias", "tension", "termo-historia", "termometro", "veces"];
  var COMPARTIDOS = ["adelantos", "bolsa", "cadenas", "correlaciones", "cotizadas", "curva", "escenarios", "historico", "iconos", "ilustraciones", "informes", "jst", "lectura", "objetivos", "recesiones", "referencias", "seguimiento", "series", "supuestos", "tablas", "tension", "termo-historia", "termometro", "veces"]; // valen para todos los idiomas: solo números, fechas, dibujos y nombres propios; cadenas, informes y tablas llevan dentro sus textos en los dos
  var APARTE = ["archivo", "cotizadas"]; // no se cargan al abrir la página, sino cuando se piden con dash.trae
  var IDIOMAS = ["es", "en"]; // el primero lee data/; los demás, data/<idioma>/
  var datos = {}, textos = {}, piezas = new Map(), calcs = {}, draws = {}, cache = {}, hechos = new Map();
  var CLAVE = 'panel-inversion:';
  var GUARDADOS = ['carteras', 'alarmas', 'propios', 'partidas']; // lo que guarda cada persona en su navegador
  function leeGuardado(col) {
    try { return JSON.parse(localStorage.getItem(CLAVE + col) || '[]'); } catch (e) { return []; }
  }
  function escribeGuardado(col, filas) { localStorage.setItem(CLAVE + col, JSON.stringify(filas)); }
  function t(clave, valores) {
    if (!(clave in textos)) { console.error('Falta el texto ' + clave); return clave; }
    return textos[clave].replace(/\{(\w+)\}/g, function (todo, k) { return valores && k in valores ? valores[k] : todo; });
  }
  // Pone los textos de index.html. {1}, {2}… son los elementos hijos, en su orden original.
  function aplicaTextos() {
    document.documentElement.lang = dash.idioma;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      if (!piezas.has(el)) piezas.set(el, Array.from(el.children));
      var hijos = piezas.get(el);
      el.replaceChildren.apply(el, t(el.dataset.i18n).split(/\{(\d+)\}/).map(function (p, i) { return i % 2 ? hijos[p - 1] : p; }));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.dataset.i18nAria));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) { el.placeholder = t(el.dataset.i18nPlaceholder); });
    document.querySelectorAll('[data-idioma]').forEach(function (b) {
      b.textContent = b.dataset.idioma.toUpperCase(); b.lang = b.dataset.idioma;
      dash.marca(b, b.dataset.idioma === dash.idioma);
    });
  }
  function enUrl(idioma) {
    try { var u = new URL(location.href); u.searchParams.set('lang', idioma); history.replaceState(null, '', u); } catch (e) { /* sin historial */ }
  }
  // Orden: enlace (?lang=), elección guardada, idioma del navegador; inglés si no es español.
  function idiomaInicial() {
    var pedido = new URLSearchParams(location.search).get('lang'), guardado = null;
    if (IDIOMAS.indexOf(pedido) >= 0) return pedido;
    try { guardado = localStorage.getItem(CLAVE + 'idioma'); } catch (e) { /* sin almacenamiento */ }
    if (IDIOMAS.indexOf(guardado) >= 0) { enUrl(guardado); return guardado; }
    return /^es\b/i.test(navigator.language || '') ? 'es' : 'en';
  }
  function lee(ruta) {
    return fetch(ruta).then(function (r) { if (!r.ok) throw new Error(ruta); return r.json(); });
  }
  function ruta(n, idioma) { return 'data/' + (idioma !== IDIOMAS[0] && COMPARTIDOS.indexOf(n) < 0 ? idioma + '/' : '') + n + '.json'; }
  var turno = 0, aparte = {};
  function carga(idioma) {
    var mio = ++turno, nuevos = {};
    return lee('i18n/' + idioma + '.json').then(function (tx) {
      if (mio !== turno) return false;
      if (!Object.keys(textos).length) { textos = tx; dash.idioma = idioma; aplicaTextos(); }
      return Promise.all(DATOS.map(function (n) {
        return lee(ruta(n, idioma)).then(function (j) { nuevos[n] = j; });
      })).then(function () {
        if (mio !== turno) return false;
        textos = tx; datos = nuevos; cache = {}; hechos = new Map(); dash.idioma = idioma;
        aplicaTextos();
        return true;
      });
    });
  }
  var dash = {
    idioma: IDIOMAS[0],
    t: t,
    colors: ['#3b6fd4', '#d97706', '#2e9e6b', '#b0489a', '#7a6ad8', '#c0504d', '#3aa0a8'],
    data: function (id) {
      if (GUARDADOS.indexOf(id) >= 0) return {status: 'ok', data: leeGuardado(id)};
      if (calcs[id]) {
        if (!(id in cache)) { var c = calcs[id]; cache[id] = c.fn.apply(null, c.inputs.map(function (i) { return dash.data(i).data; })); }
        return {status: 'ok', data: cache[id]};
      }
      if (datos[id]) return {status: 'ok', data: datos[id]};
      return {status: 'missing', data: []};
    },
    // Promesa con un archivo de APARTE en el idioma activo; si falla, la siguiente llamada lo vuelve a pedir.
    trae: function (n) {
      if (APARTE.indexOf(n) < 0) return Promise.reject(new Error(n));
      var r = ruta(n, dash.idioma);
      return aparte[r] || (aparte[r] = lee(r).catch(function (e) { delete aparte[r]; throw e; }));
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
    // Marca o desmarca una opción elegida. Es el único sitio donde se ponen aria-pressed y aria-selected; el aspecto está en estilo.css («Estado seleccionado»).
    marca: function (b, si) { b.setAttribute(b.getAttribute('role') === 'tab' ? 'aria-selected' : 'aria-pressed', si ? 'true' : 'false'); },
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
        set: function (fila) { var f = leeGuardado(col).filter(function (r) { return r.id !== id; }); f.push(Object.assign({id: id}, fila)); escribeGuardado(col, f); cache = {}; dash.todo(); return Promise.resolve(); },
        delete: function () { escribeGuardado(col, leeGuardado(col).filter(function (r) { return r.id !== id; })); cache = {}; dash.todo(); return Promise.resolve(); }
      };
    }});
    return Promise.resolve(null);
  }};
  function fallo(e) {
    // Único texto escrito aquí: hace falta cuando ni siquiera se ha podido leer i18n/.
    var hay = Object.keys(textos).length;
    var aviso = hay ? t('error.datos', {archivo: e.message}) : 'No se ha podido cargar la página; lee el README. / The page could not be loaded; see the README.';
    document.querySelectorAll('.p27-carga').forEach(function (el) { el.textContent = aviso; el.hidden = false; });
  }
  var arrancada = false;
  function pinta() {
    document.querySelectorAll('.p27-carga').forEach(function (e) { e.hidden = true; });
    if (arrancada) { dash.todo(); return; }
    arrancada = true;
    var s = document.createElement('script'); s.src = 'app.js';
    s.onload = function () {
      dash.todo();
      var r, ancho = innerWidth;
      window.addEventListener('resize', function () {
        if (innerWidth === ancho) return; // en el móvil, la barra del navegador cambia solo el alto
        ancho = innerWidth; clearTimeout(r); r = setTimeout(dash.todo, 150);
      });
    };
    document.body.appendChild(s);
  }
  document.querySelectorAll('[data-idioma]').forEach(function (b) {
    b.addEventListener('click', function () {
      carga(b.dataset.idioma).then(function (listo) {
        if (!listo) return;
        try { localStorage.setItem(CLAVE + 'idioma', b.dataset.idioma); } catch (e) { /* sin almacenamiento */ }
        enUrl(b.dataset.idioma);
        pinta();
      }).catch(fallo);
    });
  });
  // Botón de tema; el tema se aplica en index.html, antes de pintar.
  function marcaTema() { document.querySelectorAll('[data-tema-b]').forEach(function (b) { dash.marca(b, b.dataset.temaB === window.tema.elegido()); }); }
  document.querySelectorAll('[data-tema-b]').forEach(function (b) { b.addEventListener('click', function () { window.tema.pon(b.dataset.temaB); marcaTema(); }); });
  marcaTema();
  carga(idiomaInicial()).then(function (listo) { if (listo) pinta(); }).catch(fallo);
})();
