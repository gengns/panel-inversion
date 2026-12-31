// Comprueba las recesiones y la curva de tipos de «Histórico». Sin red: node scripts/recesiones-prueba.mjs mira los cálculos de curva.mjs.
// Con --navegador, abre la página en los dos idiomas y a tres anchos.
import {alarga, aRentabilidad, mensual, seguidos} from './curva.mjs';

const fallos = []; let hechas = 0;
const igual = (que, visto, debe) => { hechas++; if (JSON.stringify(visto) !== JSON.stringify(debe)) fallos.push(que + ': ' + JSON.stringify(visto) + ', y debe ser ' + JSON.stringify(debe)); };
igual('de descuento a rentabilidad', +aRentabilidad(5).toFixed(3), 5.134);
igual('media del mes, sin los días sin dato', [...mensual([{fecha: '2026-01-02', valor: 1}, {fecha: '2026-01-05', valor: NaN}, {fecha: '2026-01-06', valor: 2}])], [['2026-01', 1.5]]);
igual('meses seguidos', seguidos(new Map([['2025-12', 1.234], ['2026-01', -0.5]]), '2025-12', '2026-01'), [1.23, -0.5]);
hechas++; try { seguidos(new Map([['2025-12', 1]]), '2025-12', '2026-01'); fallos.push('un mes que falta no para'); } catch { /* es lo que debe pasar */ }
// Los meses que añade la lectura diaria.
const dias = (mes, n, valor) => Array.from({length: n}, (_, i) => ({fecha: mes + '-' + String(i + 1).padStart(2, '0'), valor})), zona = () => ({zona: 'x', hasta: '2026-11', leido: '2026-12-01', fuentes: [{hasta: '2026-11'}], valores: [0.5, 0.67]});
const nov = dias('2026-11', 20, 0.67), dic = dias('2026-12', 20, 0.6), ene = dias('2027-01', 2, 0.55);
let z = zona(); igual('un mes sin terminar no entra', [alarga(z, [...nov, ...dic], '2026-12-31'), z.valores.length], [[], 2]);
igual('un mes terminado, sí, con su media', [alarga(z, [...nov, ...dic, ...ene], '2027-01-05'), z.valores, z.hasta, z.fuentes[0].hasta], [['2026-12'], [0.5, 0.67, 0.6], '2026-12', '2026-12']);
igual('y una sola vez', alarga(z, [...dic, ...ene], '2027-01-06'), []);
for (const [que, d] of [['si el último mes guardado no sale igual', [...dias('2026-11', 20, 0.7), ...dic, ...ene]], ['si no se puede comprobar', [...dic, ...ene]], ['con pocos días', [...nov, ...dias('2026-12', 5, 0.6), ...ene]], ['con un hueco', [...nov, ...ene, ...dias('2027-02', 1, 0.5)]], ['con un salto imposible', [...nov, ...dias('2026-12', 20, 6), ...ene]]]) {
  hechas++; z = zona(); try { alarga(z, d, '2027-02-28'); fallos.push(que + ', se añade'); } catch { if (z.valores.length !== 2) fallos.push(que + ', cambia la serie'); }
}
if (fallos.length) { fallos.forEach((t) => console.error('FALLO  ' + t)); process.exit(1); }
console.log('Recesiones, cálculos: ' + hechas + ' casos correctos.');
if (!process.argv.includes('--navegador')) process.exit(0);

const {recorre, acaba} = await import('./navegador.mjs');
// Contraste de cada serie, y de la curva, con el fondo ya sombreado.
const CONTRASTE = `(() => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', {willReadFrequently: true}); const pinta = (capas) => { x.clearRect(0, 0, 1, 1); for (const [col, a] of capas) { x.globalAlpha = a; x.fillStyle = col; x.fillRect(0, 0, 1, 1); } return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const luz = (p) => { const [r, g, b] = p.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, r = (a, b) => { const [m, n] = [luz(a), luz(b)].sort((p, q) => q - p); return (m + 0.05) / (n + 0.05); };
  const s = document.querySelector('.p27-recesiones rect'), v = (n) => { const e = document.createElement('i'); e.style.color = n; document.querySelector('#graf').append(e); const t = getComputedStyle(e).color; e.remove(); return t; };
  const panel = v('var(--color-panel)'), franja = pinta([[panel, 1], [getComputedStyle(s).fill, +getComputedStyle(s).fillOpacity]]);
  const malas = dibujables().map((q) => [q.id, r(pinta([[v(colorSerie(q).color), 1]]), franja)]).concat([['curva', r(pinta([[v('var(--color-fg)'), 1]]), franja)], ['barra', r(pinta([[v('var(--color-fg-muted)'), 1]]), pinta([[panel, 1]]))]]).filter(([, n]) => n < 3); return malas; })()`;
const pon = (o, js) => o.js('(() => { ' + js + '; grafCambia(); })()');
const mira = (lang) => async (o) => {
  await o.ve('#historico');
  const c = () => o.js(`(() => { const g = document.getElementById('graf'), q = document.querySelector('[data-draw="graf-fondo-que"]'), s = g.querySelector('svg'); return {rec: g.querySelectorAll('.p27-rec-b').length, curva: g.querySelectorAll('.p27-curva-l').length, aviso: !q.hidden && !!q.querySelector('b').getClientRects().length && q.querySelector('b').textContent === T(state.graf.curva === 'no' ? 'graf.fondo.aviso.rec' : 'graf.fondo.aviso'), ancho: document.documentElement.scrollWidth - innerWidth, fuera: [...s.querySelectorAll('text')].filter((t) => { const a = t.getBoundingClientRect(), b = s.getBoundingClientRect(); return a.left < b.left - 1 || a.right > b.right + 1 || a.bottom > b.bottom + 1; }).map((t) => t.textContent), aria: s.getAttribute('aria-label')}; })()`);
  const alto = () => o.js("(() => { const g = document.getElementById('graf'); const l = g.querySelector('.p27-episodio line'); return +l.getAttribute('y2'); })()"), T = (k) => o.js("T('" + k + "')");
  let x = await c(); const a0 = await alto(), ejeSolo = await o.js('trazadas().fin');
  o.espera('al entrar, 7 recesiones de EE. UU. y sin curva', x.rec === 7 && x.curva === 0, x); o.espera('el aviso se ve', x.aviso, x); o.espera('nada se sale', !x.fuera.length && x.ancho <= 0, x); o.espera('el gráfico lo dice con palabras', x.aria.includes('7'), x.aria);
  await o.js("document.querySelector('#graf-curva [data-zona=\"usa\"]').click()"); x = await c(); o.espera('la curva se añade sin quitar altura al gráfico', x.rec === 7 && x.curva === 1 && !x.fuera.length && Math.abs((await alto()) - a0) < 16, [x, a0, await alto()]);
  o.espera('con la curva, el eje llega a su último mes', (await o.js('trazadas().fin === Math.max(' + ejeSolo + ', curvaDatos().m1)')));
  o.espera('el cambio de fuente, marcado y explicado', (await o.js("document.querySelectorAll('#graf .p27-curva-f').length")) === 1 && (await o.js("document.querySelector('[data-draw=\"graf-fondo-que\"]').textContent")).includes('1990'));
  await o.js("document.querySelector('#graf-rec [data-zona=\"no\"]').click()"); x = await c(); o.espera('la curva sola', !x.rec && x.curva === 1 && x.aviso, x);
  o.espera('se guardan las dos en la sesión', (await o.js("(() => { const g = JSON.parse(localStorage.getItem(CLAVE_SESION)).graf; return g.rec + ' ' + g.curva; })()")) === 'no usa');
  await o.js("state.graf.rec = 'usa'; state.graf.curva = 'no'; recupera()"); o.espera('y se recuperan las dos', (await o.js("state.graf.rec + ' ' + state.graf.curva")) === 'no usa');
  await o.js("document.querySelector('#graf-curva [data-zona=\"no\"]').click()"); x = await c(); o.espera('sin las dos, no queda nada', !x.rec && !x.curva && !x.aviso && (await o.js("document.querySelector('[data-draw=\"graf-fondo-que\"]').hidden")), x); o.espera('el gráfico y el eje vuelven a su sitio', Math.abs((await alto()) - a0) < 1 && (await o.js('trazadas().fin')) === ejeSolo);
  // Dentro de unos meses la curva irá por delante de las series: al quitarla, el tramo elegido se ajusta.
  await o.js("(() => { const c = dash.data('curva').data[0]; for (let i = 0; i < 4; i++) c.valores.push(0.5); state.graf.curva = 'usa'; state.graf.hasta = 2026; state.graf.desde = 1973; grafCambia(); })()");
  x = await c(); o.espera('con la curva en 2027, se puede acabar en 2026', x.curva === 1 && !x.fuera.length && (await o.js('anoDe(trazadas().fin)')) === 2026, x);
  await o.js("state.graf.hasta = null; grafCambia()"); x = await c(); o.espera('o llegar a 2027', x.curva === 1 && !x.fuera.length && (await o.js('anoDe(trazadas().fin)')) === 2027, x);
  await o.js("(() => { state.graf.desde = 2027; document.querySelector('#graf-curva [data-zona=\"no\"]').click(); dash.data('curva').data[0].valores.splice(-4); })()"); o.espera('y al quitarla vuelve al último año con series', (await o.js('state.graf.desde')) === 2026);
  await pon(o, "state.graf.rec = 'usa'; state.graf.desde = 1950; state.graf.antes = state.graf.series; state.graf.series = ['bolsa_USA']"); x = await c(); o.espera('desde 1950, con una serie que llega a esa fecha', x.rec > 7, x); o.espera('desde 1950, once recesiones enteras y la que ya había empezado, si toca', x.rec === (await o.js("recDatos().tramos.filter((r) => r.b > trazadas().ini).length")) && !x.fuera.length, x);
  await pon(o, "state.graf.series = state.graf.antes; delete state.graf.antes; state.graf.rec = 'euro'; state.graf.curva = 'euro'"); x = await c(); o.espera('zona euro: 6 recesiones', x.rec === 6 && x.curva === 1 && !x.fuera.length, x); o.espera('con la nota de 1970', (await o.js("document.querySelector('[data-draw=\"graf-fondo-que\"]').textContent")).includes(await T('graf.fondo.rec.antes')));
  await pon(o, "state.graf.desde = 1990; state.graf.hasta = 1995"); x = await c(); o.espera('sin curva en ese tramo, lo dice', x.curva === 0 && (await o.js("document.getElementById('graf').textContent.includes(T('graf.curva.sin'))")), x);
  await pon(o, "state.graf.hasta = null; state.graf.desde = 1973; state.graf.rec = 'usa'; state.graf.curva = 'usa'");
  const lee = (m) => o.js("(() => { _grafVista.lee(_grafVista.x(mesN('" + m + "'))); const t = [...document.querySelectorAll('#graf .p27-tip-fondo')].map((e) => e.textContent); _grafVista.calla(); return t; })()");
  const recUsa = await T('graf.fondo.rec.usa'), fed = await T('graf.curva.fuente.fed'), tesoro = await T('graf.curva.fuente.tesoro');
  let t = await lee('2008-10'); o.espera('dentro de una recesión, el recuadro lo dice', t.length === 2 && t[1] === recUsa && t[0].includes(tesoro), t);
  t = await lee('2007-12'); o.espera('el mes del pico todavía no lo es', t.length === 1, t); t = await lee('2009-06'); o.espera('el mes del valle, sí', t.length === 2, t);
  t = await lee('2024-01'); o.espera('la curva invertida se dice', t.length === 1 && t[0].includes(lang === 'es' ? 'invertida' : 'inverted'), t);
  t = await lee('1989-12'); o.espera('hasta 1989, la fuente es la Reserva Federal', t[0].includes(fed), t); t = await lee('1990-01'); o.espera('y desde 1990, el Tesoro', t[0].includes(tesoro), t);
  const f = await o.js("(() => { const u = document.querySelector('[data-draw=\"graf-recesiones\"]'); return {n: u.children.length, sin: [...u.children].filter((l) => !l.querySelector('a[href^=\"https://\"]')).length, t: u.textContent}; })()");
  o.espera('fuentes y fechas de cada zona', f.n === 4 && !f.sin && (lang === 'es' ? /CEPR no deja[^.]*2024/ : /CEPR website[^.]*2024/).test(f.t), f);
  for (const tema of ['claro', 'oscuro']) { await o.js("document.documentElement.dataset.tema = '" + tema + "'"); const m = await o.js(CONTRASTE); o.espera('contraste sobre el sombreado, ' + tema, !m.length, m); }
};
await Promise.all([recorre('es 380 px', 380, 'es', mira('es')), recorre('en 1366 px', 1366, 'en', mira('en')), recorre('es 1920 px', 1920, 'es', mira('es'))]);
acaba('Recesiones y curva en la página');
