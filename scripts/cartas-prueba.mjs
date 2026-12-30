// Comprueba las cartas de activo en un Chromium sin ventana: node scripts/cartas-prueba.mjs
// Mira que cartas y lista den las mismas cifras a todos los plazos, que el reparto no cambie con la vista, y el tamaño, el contraste y las zonas de toque.
import {recorre, espera, acaba} from './navegador.mjs';

// Se ejecuta dentro de la página.
const cifras = `(() => { const mal = [], $ = (s, e) => Array.from((e || document).querySelectorAll(s)), num = (t) => t.replace(/[^\\d.,€▲▼]/g, '').replace(/[.,]$/, ''); let n = 0;
  const abierto = document.getElementById('catalogo'); state.pesos = Object.fromEntries(catalogo().map((a, i) => [a.id, i ? 5 : 100 - 5 * (catalogo().length - 1)])); abierto.showModal();
  for (const real of [true, false]) for (let plazo = 1; plazo <= MAX_ANOS; plazo++) {
    state.real = real; state.plazo = plazo; state.filtro = '';
    state.vista = 'lista'; redibuja(); const lista = new Map($('#catalogo .p27-activo').map((c) => [c.dataset.b, c.querySelector('.p27-activo-r').textContent.replace(/\\s/g, '').match(/[\\d.,]*\\d€|€[\\d.,]*\\d/g).slice(-2).join()])); const mandos = $('#constructor .p27-blk-v').map((x) => x.dataset.b + x.textContent).join();
    const fichas = new Map($('#c-rango .p27-ficha').map((f) => [f.dataset.b, $('.p27-ficha-v', f).map((v) => Array.from(v.children, (x) => num(x.textContent)))]));
    state.vista = 'cartas'; redibuja(); if ($('#constructor .p27-blk-v').map((x) => x.dataset.b + x.textContent).join() !== mandos) mal.push(plazo + ': cambian los porcentajes');
    for (const donde of ['#catalogo', '#constructor']) { const cs = $(donde + ' .p27-carta'); if (cs.length !== catalogo().length) mal.push(donde + ': faltan cartas');
      for (const c of cs) { const de = (x) => c.querySelector('[data-c="' + x + '"]').textContent, [esc, hist] = fichas.get(c.dataset.b), que = [donde, c.dataset.b, plazo, real].join(' '); n++;
        if (num(de('peor')) !== esc[0] || num(de('mejor')) !== esc[1]) mal.push(que + ': ' + de('peor') + ' ' + de('mejor') + ' frente a ' + esc);
        if (lista.get(c.dataset.b) !== num(de('peor')).slice(1) + ',' + num(de('mejor')).slice(1)) mal.push(que + ': no cuadra con la lista del catálogo');
        if (hist ? num(de('historia').split(':')[1]) !== hist[1] : /\\d/.test(de('historia'))) mal.push(que + ': histórico, ' + de('historia')); } }
    if ($('[data-draw="carta-base"]').some((x) => x.hidden || !x.textContent.includes(anosTxt(plazo)) || !x.textContent.includes(moneda()))) mal.push(plazo + ': no dice a qué plazo ni en qué euros');
  }
  abierto.close(); return {n: n, mal: mal.slice(0, 6)}; })()`;
const aspecto = `(() => { const $ = (s) => Array.from(document.querySelectorAll(s)), x2 = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
  const luz = (c) => { x2.fillStyle = c; x2.fillRect(0, 0, 1, 1); const [r, g, b] = Array.from(x2.getImageData(0, 0, 1, 1).data, (x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const con = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, st = (e) => getComputedStyle(e), cs = $('DONDE .p27-carta'), todos = (f) => cs.filter((c) => !f(c)).map((c) => c.dataset.b);
  return {n: cs.length, columnas: new Set(cs.map((c) => Math.round(c.getBoundingClientRect().left))).size, sale: document.documentElement.scrollWidth > innerWidth || cs.some((c) => c.scrollWidth > c.clientWidth), alto: Math.max(...cs.map((c) => c.getBoundingClientRect().height)) + document.getElementById('plazo-bar').getBoundingClientRect().height,
    trazo: todos((c) => con(st(c.querySelector('svg')).stroke, st(c.querySelector('.p27-carta-i')).backgroundColor) >= 3), borde: todos((c) => con(st(c).borderTopColor, st(c).backgroundColor) >= 3), dibujo: todos((c) => { const s = c.querySelector('svg'); return s.getAttribute('aria-hidden') === 'true' && st(s).fill === 'none' && st(s).strokeLinecap === 'round'; }),
    altos: new Set(cs.map((c) => Math.round(c.getBoundingClientRect().height))).size, que: todos((c) => { const q = c.querySelector('[data-c="que"]'); return 'DONDE' === '#catalogo' ? q.textContent === activo(c.dataset.b).que_es && q.scrollHeight <= q.clientHeight + 1 : q.hidden; }),
    marca: todos((c) => st(c.querySelector('[data-c="marca"]')).borderTopStyle === 'dashed'), color: todos((c) => c.style.getPropertyValue('--activo') === colorActivo(activo(c.dataset.b))),
    bajos: $('DONDE :is(.p27-carta, .p27-vista) :is(button, input)').filter((b) => b.getClientRects().length).filter((b) => b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5).map((b) => b.className + b.textContent)}; })()`;

const barra = `Array.from(document.querySelectorAll('#cartas-res, #plazo-bar')).find((e) => e.getClientRects().length && getComputedStyle(e).position === 'sticky')`;
const fija = `(() => { window.scrollTo({top: 1e6, behavior: 'instant'}); const b = ${barra}; return {y: scrollY, arriba: !!b && scrollY > 1000 && Math.abs(b.getBoundingClientRect().top) < 1, texto: !!b && b.querySelector('[data-draw="mini-rango"]').textContent === Array.from(document.querySelectorAll('[data-draw="mini-rango"]'))[0].textContent && /▲|▼/.test(b.textContent)}; })()`;
const tapado = `(() => { const b = ${barra}, a = document.activeElement; return a !== document.body && !b.contains(a) && a.getBoundingClientRect().top < b.getBoundingClientRect().bottom && b.getBoundingClientRect().top < 1 ? (a.id || a.className) + ' ' + a.getBoundingClientRect().top : ''; })()`;

const uso = async (o) => {
  await o.ve('#cartera'); const pesos = () => o.js('JSON.stringify([state.pesos, Array.from(state.candados)])');
  o.espera('sin nada guardado, «Mi cartera» sale en cartas', await o.js('document.querySelectorAll("#constructor .p27-carta").length === Object.keys(state.pesos).length'));
  await o.pulsa('#constructor .p27-carta[data-b="oro"] [data-candado]'); await o.pulsa('#constructor .p27-carta[data-b="global"] [data-paso="5"]'); const antes = await pesos();
  o.espera('el botón «+» y el candado de la carta funcionan', await o.js('state.candados.has("oro") && state.pesos.global === 30'), antes);
  // El deslizador no rehace las cartas: si no, se cortaría el arrastre.
  o.espera('mover el deslizador no rehace la carta', await o.js('(() => { const c = document.querySelector("#constructor .p27-carta[data-b=ia]"), r = c.querySelector("input"); r.value = 20; r.dispatchEvent(new Event("input", {bubbles: true})); return c.isConnected && state.pesos.ia === 20; })()'));
  const ahora = await pesos(), y = 'document.querySelector("#constructor .p27-vista").getBoundingClientRect().top'; await o.js('window.scrollTo(0, 500)'); const alto = await o.js(y);
  await o.pulsa('#constructor [data-vista-b="lista"]'); o.espera('cambiar a lista no toca el reparto', await pesos() === ahora && await o.js('!document.querySelector("#constructor .p27-carta") && document.querySelectorAll("#constructor .p27-blk").length > 0')); o.espera('ni mueve la página', Math.abs(await o.js(y) - alto) < 2, [alto, await o.js(y)]);
  await o.pulsa('#constructor [data-vista-b="cartas"]'); o.espera('ni volver a cartas', await pesos() === ahora);
  await o.recarga(); o.espera('al recargar siguen la vista y el reparto', await o.js('state.vista === "cartas" && state.pesos.ia === 20'));
  // El catálogo: añadir, quitar, foco, posición y cadenas.
  await o.pulsa('#catalogo-abrir'); await o.js('document.querySelector("#catalogo [data-b=bitcoin] [data-anade]").focus()'); await o.pulsa('#catalogo [data-b="bitcoin"] [data-anade]');
  o.espera('añadir desde una carta', await o.js('state.pesos.bitcoin === 5 && document.activeElement.matches("#catalogo [data-b=bitcoin] [data-quitar]")')); await o.pulsa('#catalogo [data-b="bitcoin"] [data-quitar]'); o.espera('quitar desde una carta', await o.js('!("bitcoin" in state.pesos)'));
  await o.js('document.querySelector("#catalogo [data-b=ia]").scrollIntoView({block: "center"})'); const ve = 'document.querySelector("#catalogo [data-b=ia]").getBoundingClientRect()';
  await o.pulsa('#catalogo [data-vista-b="lista"]'); o.espera('el catálogo sigue por donde iba', await o.js(`${ve}.top < innerHeight && ${ve}.bottom > 0`)); await o.pulsa('#catalogo [data-vista-b="cartas"]');
  const cad = await o.js('Object.fromEntries(Array.from(document.querySelectorAll("#catalogo .p27-carta"), (c) => [c.dataset.b, Array.from(c.querySelectorAll("[data-cad-a]"), (b) => b.dataset.cadA.split("/")[0]).join()]))'), datos = await o.js('Object.fromEntries(catalogo().map((a) => [a.id, cadenas().filter((c) => c.activos.includes(a.id)).map((c) => c.id).join()]))');
  o.espera('cada carta enlaza sus cadenas', JSON.stringify(cad) === JSON.stringify(datos), cad); await o.pulsa('#catalogo [data-b="nuclear"] [data-cad-a]'); await o.en('el enlace abre la cadena', 'cadenas'); o.espera('la suya, sin tocar la cartera', await o.js('state.cad.cadena === "nuclear" && !dialogo.open && state.pesos.ia === 20'));
  await o.pulsa('#tab-cartera'); await o.pulsa('#constructor [data-b="ia"] [data-cad-a]'); await o.en('también desde «Mi cartera»', 'cadenas'); o.espera('sin quitar el activo', await o.js('state.pesos.ia === 20'));
  // Un activo propio lleva su marca y el dibujo de su grupo.
  await o.js('guarda("propios", "propio_1", {nombre: "Mi piso", bien: 5, normal: 2, mal: -3}).then(() => { anadeActivo("propio_1"); })'); await o.pulsa('#tab-cartera');
  o.espera('el activo propio dice que es una estimación', await o.js('(() => { const c = document.querySelector("#constructor [data-b=propio_1]"); return c.querySelector("[data-c=marca]").textContent === T("propio.marca") && c.querySelector("path").getAttribute("d") === dash.data("ilustraciones").data.find((x) => x.id === "propio").trazo; })()'));
  const c = await o.js(cifras); o.espera('cartas y lista dan las mismas cifras', !c.mal.length && c.n >= 480, c);
  o.espera('con la cartera vacía no quedan cartas ni la línea de los 100 €', await o.js('(() => { state.pesos = {}; redibuja(); return !document.querySelector("#constructor .p27-carta") && document.querySelector("#constructor [data-draw=carta-base]").hidden && !document.getElementById("cartera-vacia").hidden; })()'));
  const cambia = async () => { await o.pulsa('#juego-avanzar'); await espera(900); await o.pulsa('[data-decide="cambiar"]'); await o.pulsa('#juego-catalogo'); };
  // En una partida, el catálogo es el de la partida: a su plazo y, con un periodo real, con la serie de cada activo.
  await o.js('plantilla("equilibrado"); state.plazo = 7; redibuja(); document.getElementById("juego-abrir").click(); juegoEmpieza("pinchazo")'); await cambia(); await o.js('state.plazo = 3; dialogo.close(); abreCatalogo(true)');
  o.espera('en la partida, las cartas van a su plazo', await o.js('document.querySelector("#catalogo [data-draw=carta-base]").textContent.includes(anosTxt(7)) && document.querySelector("#catalogo [data-b=oro] [data-c=peor]").textContent.includes(F.eur(rangos(7).find((r) => r.a.id === "oro").min))'));
  await o.js('dialogo.close(); state.juego = null; juegoEmpieza(null, true)'); await cambia();
  o.espera('con un periodo real dicen la serie y no hay escenarios', await o.js('Array.from(document.querySelectorAll("#catalogo .p27-carta")).every((c) => c.querySelector("dl").hidden && !/▲|▼/.test(c.textContent) && c.textContent.includes(jugable(c.dataset.b) ? T("real.serie." + c.dataset.b) : T("real.no")))'));
};
const mira = (columnas) => async (o) => {
  for (const tema of ['claro', 'oscuro']) for (const donde of ['#constructor', '#catalogo']) {
    await o.ve('#cartera'); await o.js(`window.tema.pon("${tema}"); state.vista = "cartas"; ponReparto(Object.fromEntries(catalogo().map((a) => [a.id, 1])), true); redibuja()`); if (donde === '#catalogo') await o.js('abreCatalogo(false)');
    const r = await o.js(aspecto.replaceAll('DONDE', donde)), que = tema + ', ' + donde + ': '; o.espera(que + columnas + ' por fila', r.columnas === columnas && r.n >= 12, r.columnas); o.espera(que + 'nada se sale', !r.sale);
    o.espera(que + 'zonas de 44 px', !r.bajos.length, r.bajos); for (const x of ['trazo', 'borde', 'dibujo', 'marca', 'color', 'que']) o.espera(que + x, !r[x].length, r[x]);
    if (donde === '#catalogo') o.espera(que + 'todas las cartas miden lo mismo', r.altos === 1, r.altos);
    if (donde === '#constructor') { // la cifra de la cartera se queda arriba en toda la pestaña y no tapa lo que lleva el foco
      const f = await o.js(fija); o.espera(que + 'la cifra de la cartera se queda arriba', f.arriba && f.texto, f); let tapa = []; await o.js('document.querySelector("#partidas button, #comparar button, #alarmas-card button").focus()');
      for (let i = 0; i < 25; i++) { for (const type of ['keyDown', 'keyUp']) await o.pide('Input.dispatchKeyEvent', {type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8}); await espera(20); const t = await o.js(tapado); if (t) tapa.push(t); }
      o.espera(que + 'el foco no queda debajo', !tapa.length, tapa);
    }
    if (columnas === 1 && donde === '#constructor') o.espera(que + 'la carta cabe en la pantalla, con la barra del plazo', r.alto <= await o.js('innerHeight'), r.alto);
  }
};
await Promise.all([recorre('uso', 1366, 'es', uso), recorre('es, 375 px', 375, 'es', mira(1), 553), recorre('en, 320 px', 320, 'en', mira(1), 568), recorre('en, 800 px', 800, 'en', mira(2)), recorre('es, 1366 px', 1366, 'es', mira(4))]);
acaba('Cartas');
