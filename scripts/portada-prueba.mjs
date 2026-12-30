// Comprueba la portada en un Chromium sin ventana: node scripts/portada-prueba.mjs
// Mira los accesos, «atrás», los enlaces directos, la vista inicial, el teclado, las zonas de toque y que nada se salga, en los dos idiomas y a tres anchos.
import {recorre, espera, acaba} from './navegador.mjs';

const navega = (o) => (async () => {
  await o.ve(); await o.en('sin pestaña en el enlace se abre la portada', 'portada');
  o.espera('la primera vez no ofrece volver a ninguna parte', await o.js('document.getElementById("dejado").getClientRects().length === 0'));
  o.espera('sin nada guardado, «Cartas»', await o.js('state.vista') === 'cartas');
  await o.recarga(); await o.en('al recargar sigue la portada', 'portada');
  o.espera('la segunda vez sigue «Cartas» y sin pestaña', await o.js('state.vista === "cartas" && document.getElementById("dejado").hidden'));
  for (const [cual, tab] of [['cartera', 'cartera'], ['jugar', 'cartera'], ['hoy', 'hoy'], ['cadenas', 'cadenas'], ['historia', 'historico']]) {
    await o.pulsa('#entra-' + cual); await o.en('«' + cual + '» abre su pestaña', tab);
    if (cual === 'jugar') { o.espera('«jugar» abre la partida', await o.js('!document.getElementById("juego").hidden && document.activeElement.id === "h-juego"')); await o.js('juegoSale()'); }
    await o.atras(); await o.en('«atrás» desde ' + cual + ' vuelve a la portada', 'portada');
  }
  o.espera('ofrece la última pestaña', await o.js('document.getElementById("dejado").textContent.endsWith(T("pestana.historico"))'));
  await o.pulsa('#dejado'); await o.en('«donde lo dejé» abre la última', 'historico');
  await o.pulsa('#tab-hoy'); await o.pulsa('#a-portada'); await o.en('el título lleva a la portada', 'portada');
  await o.atras(); await o.en('y «atrás» devuelve a la pestaña', 'hoy');
  await o.recarga(); await o.en('al recargar una pestaña se queda en ella', 'hoy');
  await o.js('document.querySelector("#tension .p27-llena-b").click()'); await espera(300); await o.atras(); await o.en('«atrás» a pantalla completa no sale de la pestaña', 'hoy');
  await o.pulsa('#a-portada'); await o.pulsa('#aviso-entero'); o.espera('el aviso completo se ve y lleva el foco', await o.js('!enPortada() && document.activeElement.id === "aviso" && document.getElementById("aviso").getClientRects().length > 0'));
  await o.ve('#cadenas'); await o.en('un enlace directo abre su pestaña', 'cadenas');
  await o.js('state.juego = null'); await o.ve(); await o.pulsa('[data-vista-b="lista"]'); await o.recarga(); o.espera('se respeta la vista elegida', await o.js('state.vista') === 'lista');
  // Una partida a medias se retoma, no se empieza otra.
  await o.pulsa('#entra-jugar'); await o.js('juegoEmpieza("pinchazo"); document.getElementById("juego-avanzar").click()'); await espera(500); await o.pulsa('#a-portada'); await o.pulsa('#entra-jugar');
  o.espera('una partida a medias se retoma', await o.js('state.juego && state.juego.n === 1 && state.juego.esc === "pinchazo"'));
  await o.js('localStorage.clear(); localStorage.setItem("panel-inversion:tema", "oscuro"); _lista = false'); await o.ve(); o.espera('con algo guardado, «Lista»', await o.js('state.vista') === 'lista');
})();
const aspecto = (columnas) => async (o) => {
  for (const tema of ['claro', 'oscuro']) {
    await o.ve(); await o.js(`window.tema.pon("${tema}")`);
    const r = await o.js(`(() => { const $ = (s) => Array.from(document.querySelectorAll(s)), ve = (e) => e.getClientRects().length > 0;
      const luz = (c) => { const [r, g, b] = c.match(/\\d+/g).map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const con = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, as = $('.p27-acceso').map((a) => getComputedStyle(a)), svg = $('.p27-acceso svg').map((a) => getComputedStyle(a));
      return {columnas: new Set($('.p27-accesos > li').map((x) => Math.round(x.getBoundingClientRect().left))).size, sale: document.documentElement.scrollWidth > innerWidth, bajos: $('.p27-cab button, .p27-cab a, .p27-portada a').filter(ve).filter((x) => x.getBoundingClientRect().height < 43.5 || x.getBoundingClientRect().width < 43.5).map((x) => x.id || x.textContent),
        bordes: new Set(as.map((x) => x.borderTopColor)).size, flojos: as.filter((x) => con(x.borderTopColor, x.backgroundColor) < 3).length, dibujos: svg.every((x) => x.fill === 'none') && $('.p27-acceso svg').every((x) => x.getAttribute('aria-hidden') === 'true'),
        titulos: $('h1').filter(ve).length, miga: document.querySelector('[data-draw="migas-portada"]').textContent, vacios: $('.p27-acceso span').filter((x) => !x.textContent.trim()).length, ano: /19\\d\\d/.test(document.querySelector('[data-draw="portada-historia"]').textContent)}; })()`);
    o.espera(tema + ', ' + columnas + ' columnas', r.columnas === columnas, r.columnas); o.espera(tema + ', nada se sale', !r.sale); o.espera(tema + ', zonas de 44 px', !r.bajos.length, r.bajos);
    o.espera(tema + ', cinco bordes distintos y con contraste', r.bordes === 5 && !r.flojos, r); o.espera(tema + ', dibujos de trazo y ocultos al lector', r.dibujos); o.espera(tema + ', un título, su miga y sus textos', r.titulos === 1 && r.miga && !r.vacios && r.ano, r);
  }
  // Con el teclado se llega a todo y el foco se ve.
  await o.js('document.body.focus()'); const pasa = new Set(); let sinAro = 0;
  for (let i = 0; i < 20; i++) { for (const type of ['keyDown', 'keyUp']) await o.pide('Input.dispatchKeyEvent', {type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9}); const [id, aro] = await o.js('[document.activeElement.id, getComputedStyle(document.activeElement).outlineStyle]'); pasa.add(id); if (id && aro === 'none') sinAro++; }
  o.espera('el teclado llega a los cinco accesos y al aviso, con el foco a la vista', ['cartera', 'jugar', 'hoy', 'cadenas', 'historia'].every((x) => pasa.has('entra-' + x)) && pasa.has('aviso-entero') && !sinAro, Array.from(pasa));
};
await Promise.all([recorre('recorrido', 1366, 'es', navega), recorre('es, 380 px', 380, 'es', aspecto(1)), recorre('en, 800 px', 800, 'en', aspecto(2)), recorre('en, 1366 px', 1366, 'en', aspecto(3))]);
acaba('Portada');
