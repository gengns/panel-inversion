// Comprueba el termómetro. Sin red: node scripts/termometro-prueba.mjs mira los cálculos (termometro.mjs).
// Con --navegador, abre la página y mira cada frase con datos de ejemplo, en los dos idiomas y a tres anchos.
import {admite, cambiosFed, curva, dinero, haceSeis, interanual, reunionesBce, reunionesFed, sinCambio, tipo} from './termometro.mjs';
import {anual, finDeMes, junta, real} from './historia.mjs';

const fallos = []; let hechas = 0;
const igual = (que, visto, debe) => { hechas++; if (JSON.stringify(visto) !== JSON.stringify(debe)) fallos.push(que + ': ' + JSON.stringify(visto) + ', y debe ser ' + JSON.stringify(debe)); };
const falla = (que, f) => { hechas++; try { f(); fallos.push(que + ': no falla'); } catch { /* es lo que debe pasar */ } };
const dia = (fecha, largo, corto) => ({fecha, largo, corto}), v = (fecha, valor) => ({fecha, valor});

igual('curva sin invertir', curva([dia('2026-01-02', 4, 4.1), dia('2026-01-05', 4.2, 4.1)]), {valor: 0.1, fecha: '2026-01-05', invertida: '2026-01-02', positiva: '2026-01-05'});
igual('curva invertida', curva([dia('2026-01-05', 4, 4.1), dia('2026-01-02', 4.2, 4.1)]), {valor: -0.1, fecha: '2026-01-05', invertida: '2026-01-05', positiva: '2026-01-02'});
igual('la curva a cero no está invertida', curva([dia('2026-01-02', 4.1, 4.1)]), {valor: 0, fecha: '2026-01-02', invertida: null, positiva: '2026-01-02'});
igual('si no se ve en los últimos meses, vale el día guardado', curva([dia('2026-01-02', 4.2, 4.1)], {invertida: '2025-01-09'}).invertida, '2025-01-09');
igual('un hueco no es un cero', curva([dia('2026-01-02', 4.2, 4.1), dia('2026-01-05', NaN, 4)]).fecha, '2026-01-02');
falla('curva sin datos', () => curva([dia('2026-01-05', NaN, 4)]));
igual('tres subidas sin bajadas entre medias', tipo([v('2025-06-11', 2), v('2025-01-01', 2.25), v('2026-06-17', 2.25), v('2026-07-01', 2.25), v('2026-09-16', 2.5), v('2026-12-23', 2.75), v('2026-12-31', 2.75)]), {valor: 2.75, fecha: '2026-12-31', desde: '2026-12-23', sentido: 1, cambios: 3, primero: '2026-06-17'});
igual('una bajada tras una subida', tipo([v('2026-01-01', 2), v('2026-02-01', 3), v('2026-03-01', 2.5)]), {valor: 2.5, fecha: '2026-03-01', desde: '2026-03-01', sentido: -1, cambios: 1, primero: '2026-03-01'});
const fed = [v('2025-12-11', 3.5), v('2026-09-17', 3.75), v('2026-12-10', 4)], actas = ['2026-07-29', '2026-09-16', '2026-10-28', '2026-12-09'];
igual('el tipo de hace seis meses', [haceSeis([v('2026-06-17', 2.25), v('2026-06-01', 2), v('2026-09-16', 2.5)], '2026-12-31'), haceSeis([v('2026-02-01', 2), v('2026-03-01', 3)], '2026-08-31'), haceSeis([v('2026-10-01', 2)], '2026-12-31')], [2.25, 2, null]);
igual('última reunión sin cambio, entre dos subidas', sinCambio(actas, fed, 2, '2026-12-31'), '2026-10-28');
igual('una reunión futura no cuenta', sinCambio([...actas, '2027-01-27'], fed, 2, '2026-12-31'), '2026-10-28');
igual('una reunión posterior sin cambio', sinCambio([...actas, '2027-01-27'], fed, 2, '2027-02-10'), '2027-01-27');
igual('si el cambio puede no haber entrado aún, no se dice', sinCambio([...actas, '2027-01-27'], fed, 2, '2027-01-28'), null);
igual('sin reuniones no se inventa', sinCambio([], fed, 2, '2026-12-31'), null);
igual('notas del BCE', reunionesBce('<dt isoDate="2026-12-17"><div>17</div></dt><dd><a href="/press/pr/date/2026/html/ecb.mp261217~97b834c192.en.html"  >Monetary policy decisions</a></dd><dt isoDate="2026-11-26"><div>26</div></dt><dd><a href="/press/accounts/2026/html/ecb.mg261126~5c.en.html">Meeting of 28-29 October 2026</a></dd>'), ['2026-12-17']);
igual('comunicados de la Fed', reunionesFed('<a href="/newsevents/pressreleases/monetary20261028a.htm">HTML</a> <a href="/newsevents/pressreleases/monetary20261028a1.htm">Note</a>'), ['2026-10-28']);
falla('un tipo sin ningún cambio', () => tipo([v('2026-01-01', 2), v('2026-01-02', 2)]));
igual('dinero menos precios, en el último mes de los dos', dinero([v('2026-10', 3), v('2026-11', 2.06), v('2026-12', 9)], [v('2026-10', 4), v('2026-11', 3.7)]), {valor: -1.64, fecha: '2026-11', nominal: 2.06, inflacion: 3.7});
igual('inflación desde el índice', interanual([v('2025-11', 324.122), v('2026-10', 337.511), v('2026-11', 336.04)]), {valor: 3.7, fecha: '2026-11', indice: 336.04, indice_antes: 324.122});
igual('si falta el mes del año anterior, vale el último calculable', interanual([v('2025-09', 100), v('2025-10', NaN), v('2026-09', 103), v('2026-10', 104)]).fecha, '2026-09');
falla('valor imposible', () => admite('ipc_usa', v('2026-11', 60)));
igual('no se cambia por uno más antiguo', admite('ipc_usa', v('2026-10', 3), v('2026-11', 3)), null);
const fila = (d, x) => '<tr>\n<td class="stub">' + d + '</td>\n<td>25</td>\n<td>0</td>\n<td nowrap="nowrap">' + x + '</td></tr>', viejos = Array.from({length: 50}, (x, i) => '<h4>' + (1950 + i) + '</h4><table>' + fila('June 1', String(1 + (i % 2))) + '</table>').reverse().join('');
const {obs: _, ...pagina} = cambiosFed('<h4>2026</h4><table>' + fila('December 10', '4.00-4.25') + fila('September 17 *', '3.75-4.00') + '</table><h4>2025</h4><table>' + fila('December 11', '3.50-3.75') + fila('June 19<a href="#fn2" id="fnr2">*</a>', '3.25-3.50') + '</table><h4>2008</h4><table>' + fila('December 16', '0-0.25') + '</table>' + viejos, '2026-12-31');
igual('página de la Fed', pagina, {valor: 4, fecha: '2026-12-31', desde: '2026-12-10', sentido: 1, cambios: 4, primero: '2025-06-19', alto: 4.25});
falla('página de la Fed con otro formato', () => cambiosFed('<h4>2026</h4><p>December 10: 4.00-4.25</p>', '2026-12-31'));

// La historia de cada mes (historia.mjs).
igual('el tipo de un mes es el de su último día, sin el mes en curso', finDeMes([v('2026-09-16', 2.5), v('2026-06-17', 2.25), v('2026-06-01', 2)], '2026-10-05'), [v('2026-06', 2.25), v('2026-07', 2.25), v('2026-08', 2.25), v('2026-09', 2.5)]);
igual('dinero menos precios, solo con los dos', real([v('2026-10', 3), v('2026-11', 2.06)], [v('2026-11', 3.7)]), [v('2026-11', -1.64)]);
igual('inflación de cada mes que se puede calcular', anual([v('2024-10', 100), v('2025-10', NaN), v('2025-11', 324.122), v('2026-10', 330), v('2026-11', 336.04)]), [v('2026-11', 3.7)]);
const guardada = {desde: '2026-08', valores: [2, null, 3]}, larga = {desde: '2025-01', valores: Array.from({length: 20}, () => 2)};
igual('un mes nuevo se añade, el hueco sigue vacío y el mes en curso no entra', (({desde, hasta, valores}) => ({desde, hasta, valores}))(junta('ipc_usa', guardada, [v('2026-10', 3.1), v('2026-11', 3.7), v('2026-12', 9)], '2026-12-31')), {desde: '2026-08', hasta: '2026-11', valores: [2, null, 3.1, 3.7]});
falla('un valor mensual imposible', () => junta('ipc_usa', guardada, [v('2026-11', 60)], '2026-12-31'));
falla('si cambia el pasado, no se guarda', () => junta('ipc_usa', larga, larga.valores.map((x, i) => v('2025-' + String(i + 1).padStart(2, '0'), 5)).slice(0, 12), '2026-12-31'));

if (!process.argv.includes('--navegador') || fallos.length) {
  fallos.forEach((t) => console.error('FALLO  ' + t));
  console.log(fallos.length ? fallos.length + ' fallos.' : 'Termómetro, cálculos: ' + hechas + ' casos correctos.');
  process.exit(fallos.length ? 1 : 0);
}

const {recorre, acaba} = await import('./navegador.mjs');
const FRASES = {
  es: [[{id: 'curva_usa', valor: 0.6, fecha: '2026-12-30', invertida: '2025-10-16'}, 'Sin invertir. El último día invertida fue el 16 oct 2025, hace 14 meses.'], [{id: 'curva_usa', valor: 0, fecha: '2026-12-30', invertida: null}, 'Sin invertir.'], [{id: 'curva_euro', valor: -0.2, fecha: '2026-12-30', positiva: '2026-12-01'}, 'Invertida. El último día sin invertir fue el 1 dic 2026, hace menos de 1 mes.'],
    [{id: 'm1', valor: -1.64, nominal: 2.06, inflacion: 3.7}, 'Crece menos que los precios: el dinero, +2,1 %; los precios, +3,7 %.'], [{id: 'm3', valor: 0.04, nominal: 2.04, inflacion: 2}, 'Crece igual que los precios: el dinero, +2,0 %; los precios, +2,0 %.'],
    [{id: 'tipo_bce', valor: 2.75, fecha: '2026-12-31', desde: '2026-12-23', sentido: 1, cambios: 3, primero: '2026-06-17', sin_cambio: '2026-10-29'}, 'Tres subidas desde el 17 jun 2026, sin ninguna bajada entre medias. La última reunión sin cambio fue la del 29 oct 2026.'], [{id: 'tipo_fed', valor: 4, fecha: '2026-12-31', desde: '2026-12-10', sentido: 1, cambios: 2, primero: '2026-09-17', sin_cambio: null}, 'Dos subidas desde el 17 sep 2026, sin ninguna bajada entre medias.'], [{id: 'tipo_fed', valor: 4, fecha: '2026-12-31', desde: '2026-12-10', sentido: -1, cambios: 1, primero: '2026-12-10'}, 'Una bajada, el 10 dic 2026.'], [{id: 'tipo_bce', valor: 2, fecha: '2026-06-01', desde: '2025-06-11', sentido: -1, cambios: 8, primero: '2024-06-12'}, 'Sin cambios desde hace 11 meses. El último fue una bajada, el 11 jun 2025.'],
    [{id: 'ipc_euro', valor: 2, fecha: '2026-11'}, 'En el 2 % que busca el BCE.'], [{id: 'ipc_usa', valor: 1.9, fecha: '2026-11'}, 'Por debajo del 2 %. La Fed también busca el 2 %, pero con otro índice de precios (PCE).']],
  en: [[{id: 'curva_usa', valor: 0.6, fecha: '2026-12-30', invertida: '2025-10-16'}, 'Not inverted. The last day it was inverted was Oct 16, 2025, 14 months ago.'], [{id: 'tipo_bce', valor: 2.75, fecha: '2026-12-31', desde: '2026-12-23', sentido: 1, cambios: 3, primero: '2026-06-17', sin_cambio: '2026-10-29'}, 'Three increases since Jun 17, 2026, with no cuts in between. The last meeting with no change was on Oct 29, 2026.'], [{id: 'tipo_fed', valor: 4, fecha: '2026-12-31', desde: '2026-12-10', sentido: -1, cambios: 2, primero: '2026-09-17'}, 'Two cuts since Sep 17, 2026, with no increases in between.'], [{id: 'ipc_euro', valor: 3.7, fecha: '2026-11'}, 'Above the 2% the ECB aims for.']],
};
const mira = (lang) => async (o) => {
  await o.ve('#hoy'); const llano = (t) => t.replace(/[\u00a0\u202f]/g, ' ');
  for (const [r, debe] of FRASES[lang]) { const t = llano(await o.js('termoEstado(' + JSON.stringify(r) + ')')); o.espera(r.id + ' ' + r.valor, t === debe, t); }
  o.espera('nunca dice «seguidas»', !/seguid|in a row/.test(await o.js('TERMO.flatMap(([, f]) => f.map(([, id]) => termoEstado(termoDe(id)))).join()')));
  o.espera('un dato diario es antiguo a los 8 días; uno mensual, no', await o.js('(() => { const f = (n) => new Date(Date.parse(hoyISO()) - n * 864e5).toISOString(); return termoViejo({fecha: f(8).slice(0, 10)}) && !termoViejo({fecha: f(6).slice(0, 10)}) && !termoViejo({fecha: f(40).slice(0, 7)}) && termoViejo({fecha: f(140).slice(0, 7)}); })()'));
  const c = await o.js(`(() => { const t = document.getElementById('termometro'), f = [...t.querySelectorAll('[data-lectura]')], b = t.getBoundingClientRect(); return {n: f.length, grupos: t.querySelectorAll('section').length, fuera: [...t.querySelectorAll('*')].filter((x) => !x.closest('details') && x.getBoundingClientRect().right > b.right + 1).length, ancho: document.documentElement.scrollWidth - innerWidth, alarma: !!t.querySelector('.p27-bad, .p27-ok, .p27-up, .p27-down'), aviso: t.textContent.includes(T('termo.aviso')) && t.querySelector('[data-i18n="termo.aviso"]').checkVisibility(), sin: f.filter((x) => !/\\d/.test(x.querySelector('.p27-lec-v').textContent) || !/(19|20)\\d\\d/.test(x.querySelector('.p27-lec-d').textContent) || !/\\d\\s?%|(Ningún|No) m/.test(x.querySelector('.p27-lec-q').textContent)).map((x) => x.textContent), bajas: f.filter((x) => x.getBoundingClientRect().height < 44).length, abierta: ['lectura', 'tension'].filter((x) => document.getElementById(x).checkVisibility())}; })()`);
  o.espera('nueve lecturas en cinco grupos, cada una con valor, fecha y comparación', c.n === 9 && c.grupos === 5 && !c.sin.length, c); o.espera('ninguna abierta al entrar', !c.abierta.length, c.abierta);
  o.espera('nada se sale y se pulsan bien', !c.fuera && c.ancho <= 0 && !c.bajas, c); o.espera('sin colores de alarma', !c.alarma); o.espera('el aviso se ve', c.aviso);
  // Cada lectura abre su gráfico, qué mide y su fuente. La comparación se cuenta aquí otra vez, con el archivo.
  for (const id of ['curva_usa', 'curva_euro', 'm1', 'm3', 'tipo_bce', 'tipo_fed', 'ipc_euro', 'ipc_usa']) {
    const x = await o.js(`(() => { document.querySelector('[data-lectura="${id}"]').click(); const t = document.getElementById('lectura'), h = termoHistoria('${id}'), r = termoDe('${id}'), vs = h.valores.filter((v) => v != null), pc = Math.round(100 * vs.filter((v) => v < r.valor).length / vs.length); return {ve: t.checkVisibility(), linea: (t.querySelector('.p27-serie path')?.getAttribute('d') || '').length, que: t.textContent.includes(T('termo.' + termoGrupo('${id}')[0] + '.que')), enlaces: t.querySelectorAll('[data-draw="lectura-pie"] a[href^="https://"]').length, marca: document.querySelectorAll('[data-lectura][aria-pressed="true"]').length, texto: t.textContent, pc, cumple: pc <= 0 || pc >= 100 || termoPuesto(r).includes(String(pc)), raro: /[{}]|undefined|NaN/.test(t.textContent), ancho: document.documentElement.scrollWidth <= innerWidth}; })()`);
    o.espera(id + ': abre su gráfico, qué mide y su fuente', x.ve && x.linea > 200 && x.que && x.enlaces >= 2 && x.marca === 1 && !x.raro && x.ancho, x); o.espera(id + ': la comparación con su historia', x.cumple, x.pc);
  }
  await o.js("document.querySelector('[data-lectura=\"ciss\"]').click()"); o.espera('la tensión abre la suya, con su aviso, y cierra la otra', await o.js("(() => { const t = document.getElementById('tension'); return t.checkVisibility() && !document.getElementById('lectura').checkVisibility() && !!t.querySelector('.p27-serie path') && t.querySelector('[data-i18n=\"tension.que\"]').checkVisibility(); })()"));
  await o.js("document.querySelector('[data-lectura=\"ciss\"]').click()"); o.espera('pulsar otra vez la cierra', await o.js("!document.getElementById('tension').checkVisibility() && !document.querySelector('[data-lectura][aria-pressed=\"true\"]')"));
  await o.ve('#tension'); o.espera('el enlace antiguo #tension la abre', await o.js("document.getElementById('tension').checkVisibility()"));
};
await Promise.all([recorre('es 380 px', 380, 'es', mira('es')), recorre('en 1366 px', 1366, 'en', mira('en')), recorre('es 1920 px', 1920, 'es', mira('es'))]);
acaba('Termómetro en la página');
