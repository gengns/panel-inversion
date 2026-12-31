// Comprueba las tres zonas en un Chromium sin ventana: node scripts/zonas-prueba.mjs
// Mira que cada pestaña abra lo suyo, los enlaces antiguos, «atrás», lo guardado antes del cambio, los avisos, las explicaciones, el teclado, las zonas de toque y que nada se salga.
import {recorre, espera, acaba} from './navegador.mjs';

const ZONAS = {invertir: ['cartera', 'plazo', 'partida'], explorar: ['historico', 'cadenas', 'juntos'], actualidad: ['hoy', 'fondo', 'alarmas', 'fechas']};
const ve = (o, s) => o.js(`(() => { const e = document.querySelector(${JSON.stringify(s)}); return !!e && e.getClientRects().length > 0; })()`);
const barra = (o) => o.js('({zona: Array.from(document.querySelectorAll("[data-z][aria-pressed=true]"), (x) => x.dataset.z).join(), pestanas: Array.from(document.querySelectorAll(".p27-tab")).filter((x) => x.getClientRects().length).map((x) => x.dataset.tab).join()})');

const navega = async (o) => {
  await o.ve(); await o.en('sin nada guardado abre «Mi cartera»', 'cartera');
  o.espera('no quedan ni la portada ni el selector de vistas', await o.js('!document.querySelector("#portada, [data-vista-b], .p27-en-portada")'));
  for (const [z, ts] of Object.entries(ZONAS)) {
    await o.pulsa('[data-z="' + z + '"]'); await o.en('«' + z + '» abre su primera pestaña', ts[0]);
    for (const t of ts) {
      await o.pulsa('#tab-' + t); await o.en('se abre ' + t, t); const b = await barra(o); o.espera(t + ': su zona marcada y solo sus pestañas', b.zona === z && b.pestanas === ts.join(), b);
      o.espera(t + ': plazo e importe solo en «Invertir»', await ve(o, '#sim-importe') === (z === 'invertir' && t !== 'partida')); o.espera(t + ': inflación solo en «Invertir»', await ve(o, '#real') === (z === 'invertir'));
      o.espera(t + ': el aviso resumido y «Restablecer» están al pie', await ve(o, '#pie-aviso [data-avisos]') && await ve(o, '#pie-aviso #restablecer'));
    }
  }
  await o.pulsa('[data-z="invertir"]'); await o.en('la zona recuerda su última pestaña', 'partida');
  for (const t of ['fechas', 'alarmas', 'fondo', 'hoy']) { await o.atras(); await o.en('«atrás» vuelve a ' + t, t); }
  await o.js('history.forward()'); await espera(150); await o.en('y «adelante» avanza', 'fondo');
  await o.recarga(); await o.en('al recargar se queda en la pestaña', 'fondo');
  await o.ve(); await o.en('sin pestaña en el enlace, la última usada', 'fondo');
  await o.pulsa('#a-inicio'); await o.en('el nombre lleva a «Mi cartera»', 'cartera');
  for (const t of ['cartera', 'plazo', 'historico', 'hoy', 'cadenas', 'fondo']) { await o.ve('#' + t); await o.en('el enlace antiguo #' + t + ' sigue abriendo lo suyo', t); o.espera('#' + t + ' se ve desde arriba', await o.js('scrollY') === 0); }
  for (const [h, t] of [['termometro', 'hoy'], ['veces', 'historico'], ['calendario', 'fechas'], ['empleo', 'fondo']]) { await o.ve('#' + h); await o.en('el enlace al apartado #' + h + ' abre su pestaña', t); o.espera('#' + h + ' está a la vista', await o.js(`(() => { const e = document.getElementById("${h}"), r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && (!e.matches("details") || e.open); })()`)); }
  await o.js('location.hash = "#cadenas"'); await espera(150); await o.en('un enlace escrito a mano también', 'cadenas');
  await o.ve('#tension'); await o.js('document.querySelector("#tension .p27-llena-b").click()'); await espera(300); await o.atras(); await o.en('«atrás» a pantalla completa no sale de la pestaña', 'hoy');
  // Lo que ya estaba guardado antes de las tres zonas.
  const vieja = (tab, juego) => `localStorage.setItem("panel-inversion:sesion", JSON.stringify({real: false, plazo: 7, importe: 1234, vista: "cartas", tab: "${tab}", pesos: {oro: 40, global: 60}, candados: ["oro"], juego: ${juego}})); _lista = false`;
  const j = '{esc: "pinchazo", desde: null, fuera: [], mano: false, importe: 50000, plazo: 5, inicial: {oro: 40, global: 60}, cambios: {}, n: 2, decision: "igual", mesa: null, cartera: "", guardada: null}';
  await o.js(vieja('plazo', 'null')); await o.ve(); await o.en('se conserva la pestaña guardada', 'plazo'); o.espera('y el resto de lo guardado', await o.js('!state.real && state.plazo === 7 && state.importe === 1234 && state.pesos.oro === 40 && state.candados.has("oro")'));
  await o.js(vieja('cartera', j)); await o.ve('#cartera'); await o.en('una partida a medias se retoma en su pestaña', 'partida'); o.espera('donde estaba', await o.js('state.juego.n === 2 && state.juego.esc === "pinchazo"') && await ve(o, '#juego-tablero'));
  await o.pulsa('#tab-cartera'); await o.pulsa('#juego-abrir'); await o.en('«Jugar» la retoma', 'partida'); o.espera('sin empezar otra', await o.js('state.juego.n === 2'));
  // Avisos y restablecer.
  await o.pulsa('#pie-aviso [data-avisos]'); o.espera('«Advertencias» enseña el aviso entero', await o.js('avisos.open && document.getElementById("aviso").textContent.includes(T("aviso.titulo"))') && await ve(o, '#aviso'));
  await o.pulsa('#avisos-cerrar'); await o.pulsa('#restablecer'); o.espera('restablecer pregunta antes', await o.js('restConfirma.open && !!document.getElementById("restablece-nota").textContent && state.juego.n === 2'));
  await o.pulsa('#restablece-no'); o.espera('cancelar no cambia nada', await o.js('state.importe === 1234 && !!state.juego')); await o.pulsa('#restablecer'); await o.pulsa('#restablece-si'); await o.en('al restablecer vuelve a «Mi cartera»', 'cartera');
  o.espera('con lo del principio', await o.js('!avisos.open && state.importe === 50000 && state.plazo === 5 && state.real && !state.juego'));
  await o.ve('#fechas'); await o.pulsa('#pie-aviso [data-avisos]'); o.espera('el pie abre las advertencias', await o.js('avisos.open')); await o.pulsa('#avisos-cerrar');
};
// Las explicaciones: con ratón, con teclado y al dejar pulsado, que no elige nada.
const explica = async (o) => {
  await o.ve('#cartera'); const caja = () => o.js('(() => { const e = document.getElementById("expl"); return e.hidden ? "" : e.textContent; })()'), que = (k) => o.js('T(' + JSON.stringify(k) + ')');
  const en = (s) => o.js(`(() => { const r = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const [x, y] = await en('#tab-plazo'); await o.pide('Input.dispatchMouseEvent', {type: 'mouseMoved', x, y}); await espera(500); o.espera('con el ratón', await caja() === await que('pestana.plazo.que'), await caja());
  o.espera('la frase queda dentro de la ventana', await o.js('(() => { const r = document.getElementById("expl").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()'));
  await o.pide('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 5, y: 600}); await espera(100); o.espera('al salir se quita', await caja() === '');
  await o.js('document.getElementById("a-inicio").focus()'); for (const type of ['keyDown', 'keyUp']) await o.pide('Input.dispatchKeyEvent', {type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9}); await espera(60);
  o.espera('con el teclado', await caja() === await que('zona.invertir.que') && await o.js('document.activeElement.getAttribute("aria-describedby") === "expl"'), await caja());
  await o.pide('Emulation.setTouchEmulationEnabled', {enabled: true}); const [a, b] = await en('[data-z="explorar"]');
  const toca = async (ms) => { await o.pide('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: a, y: b}]}); await espera(ms); const t = await caja(); await o.pide('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await espera(200); return t; };
  o.espera('al dejar pulsado explica', await toca(700) === await que('zona.explorar.que')); await o.en('y no cambia de zona', 'cartera'); await espera(400); await toca(50); await o.en('un toque corto sí', 'historico');
  const mudos = await o.js('Array.from(document.querySelectorAll("[data-expl]")).filter((x) => T(x.dataset.expl) === x.dataset.expl).length'); o.espera('todas tienen su texto', mudos === 0, mudos);
};
const aspecto = async (o) => {
  for (const tema of ['claro', 'oscuro']) for (const t of Object.values(ZONAS).flat()) {
    await o.ve('#' + t); await o.js(`window.tema.pon("${tema}")`); await espera(60);
    const r = await o.js(`(() => { const $ = (s) => Array.from(document.querySelectorAll(s)).filter((e) => e.getClientRects().length), z = $('.p27-zona').map((x) => x.getBoundingClientRect());
      return {sale: document.documentElement.scrollWidth > innerWidth, bajos: $('.p27-cab button, .p27-cab a, .p27-tab, #pie-aviso button').filter((x) => x.getBoundingClientRect().height < 43.5 || x.getBoundingClientRect().width < 43.5).map((x) => x.id || x.className), fila: new Set(z.map((x) => Math.round(x.top))).size, cortan: $('.p27-zona').filter((x) => x.scrollWidth > x.clientWidth + 1).length, dentro: z.every((x) => x.right <= innerWidth),
        titulos: $('h1').length, elegida: (() => { const a = $('.p27-tab[aria-selected=true]')[0].getBoundingClientRect(), b = document.getElementById('pestanas').getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1; })(), pestanas: new Set($('.p27-tab').map((x) => Math.round(x.getBoundingClientRect().top))).size}; })()`), que = t + ', ' + tema + ': ';
    o.espera(que + 'nada se sale', !r.sale && r.dentro && !r.cortan, r); o.espera(que + 'zonas de 44 px', !r.bajos.length, r.bajos); o.espera(que + 'las tres zonas en una fila y las pestañas en otra', r.fila === 1 && r.pestanas === 1, r); o.espera(que + 'un título y la pestaña elegida a la vista', r.titulos === 1 && r.elegida, r);
  }
};
await Promise.all([recorre('recorrido', 1366, 'es', navega), recorre('explicaciones', 1366, 'en', explica), recorre('es, 375 px', 375, 'es', aspecto), recorre('en, 320 px', 320, 'en', aspecto), recorre('en, 1366 px', 1366, 'en', aspecto)]);
acaba('Zonas');
