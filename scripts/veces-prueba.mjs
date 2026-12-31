// Comprueba «Qué hizo cada activo otras veces» y la tabla de adelantos. Sin red: node scripts/veces-prueba.mjs mira los cálculos y los datos guardados.
// Con --navegador, abre la página en los dos idiomas y a tres anchos.
import {readFileSync} from 'node:fs';
import {correlacion, margen} from './adelantos.mjs';
import {cambia, cumplen, episodios, resumen, tras, umbralAlto} from './veces.mjs';

const fallos = []; let hechas = 0;
const igual = (que, visto, debe) => { hechas++; if (JSON.stringify(visto) !== JSON.stringify(debe)) fallos.push(que + ': ' + JSON.stringify(visto) + ', y debe ser ' + JSON.stringify(debe)); };
const lee = (n) => JSON.parse(readFileSync(new URL('../data/' + n + '.json', import.meta.url), 'utf8')), de = (a, n) => Array.from({length: n}, (_, i) => a + i);
igual('dos meses no son un episodio', episodios([1, 2]), []); igual('tres, sí', episodios([3, 1, 2]), [[1, 3]]);
igual('separados por 11 meses, uno', episodios([...de(0, 3), ...de(14, 3)]), [[0, 16]]); igual('por 12, dos', episodios([...de(0, 3), ...de(15, 3)]), [[0, 2], [15, 17]]);
igual('dos meses sueltos entre medias no unen nada', episodios([...de(0, 3), 10, 11, ...de(18, 3)]), [[0, 2], [18, 20]]);
const tipos = new Map([[0, 2], [5, 2], [6, 2.25], [7, 2.24], [11, 1.75], [12, 2]]);
igual('subir 0,25 cuenta y 0,24 no', cambia(tipos, 1, 0.25), [6]); igual('y bajar', [cambia(tipos, -1, 0.25), cambia(new Map([[0, 1], [1, 3]]), 1, 0.25)], [[11, 12], []]);
igual('la regla es estricta', cumplen(new Map([[1, 3], [2, 3.01]]), (v) => v > 3), [2]); igual('el 20 % más alto', umbralAlto([5, 1, 4, 2, 3]), 5);
const serie = new Map([[0, 100], [12, 121], [24, 60.5]]), precios = new Map([[0, 100], [12, 110], [24, 110]]);
igual('12 meses, descontada la inflación y sin descontar', [Math.round(tras(serie, precios, 0, false)), Math.round(tras(serie, precios, 0, true)), tras(serie, precios, 20, true)], [10, 21, null]);
igual('mediana, peor y mejor', resumen(serie, precios, [0, 12, 99], true), {n: 2, mediana: -14.5, peor: -50, peor_de: 12, mejor: 21, mejor_de: 0, suben: 1}); { const s = new Map(de(0, 40).map((i) => [i, 100 + i])), ini = new Map(de(0, 20).map((i) => [i, i - 2])), r4 = resumen(s, s, [9, 3, 5, 7], true, ini), r5 = resumen(s, s, [9, 3, 5, 7, 11], true, ini);
  igual('con cuatro, cada episodio por orden de fecha y sin mediana', [Object.keys(r4), r4.lista.map((x) => x.de), r4.lista[0].v], [['n', 'lista'], [1, 3, 5, 7], 11.7]); igual('con cinco, mediana y sin lista', [r5.n, 'mediana' in r5, 'lista' in r5], [5, true, false]); }
igual('sin episodios', resumen(serie, precios, [], true), {n: 0});
igual('correlación', [correlacion([[1, 2], [2, 4], [3, 6]]), correlacion([[1, 3], [2, 2], [3, 1]])].map((x) => Math.round(x)), [1, -1]);
{ const p = de(0, 40).map((i) => [Math.sin(i), Math.sin(i) + Math.cos(3 * i)]), m = margen(p, 8, 200); igual('el margen es siempre el mismo y contiene la cifra', [margen(p, 8, 200), m[0] < correlacion(p) && correlacion(p) < m[1]], [m, true]); }
// Los datos guardados.
const v = lee('veces'), h = lee('historico'), a = lee('adelantos'), CASOS = ['curva', 'ciss', 'euro_baja', 'euro_sube', 'usa_baja', 'usa_sube', 'ipc3', 'ipc4'];
igual('los ocho casos, en el orden de las reglas', v.casos.map((c) => c.id), CASOS); igual('los activos con serie', v.activos.map((x) => x.id), h.map((x) => x.id));
for (const x of v.activos.filter((q) => q.desde === '1991-01')) { const q = h.find((y) => y.id === x.id), p = q.plazos[0]; if (q.hasta === v.hasta) igual(x.id + ': la referencia es la de historico.json', ['hoy', 'sin'].map((k) => [x.siempre[k].n, ...['mediana', 'peor', 'mejor'].map((c) => Math.round(10 * (100 + x.siempre[k][c])) / 10)]), [[p.periodos, p.tipico, p.peor, p.mejor], [p.periodos, p.sin_tipico, p.sin_peor, p.sin_mejor]]); }
for (const c of v.casos) for (const x of v.activos) for (const k of ['hoy', 'sin']) {
  const r = c.activos[x.id][k], m = (t) => +t.slice(0, 4) * 12 + +t.slice(5) - 1, caben = c.episodios.filter((e) => e.tercero >= x.desde && m(e.tercero) + 12 <= m(v.hasta)).length;
  hechas++; if (r.n !== caben || (r.n >= 5 && !(r.peor <= r.mediana && r.mediana <= r.mejor && c.episodios.some((e) => e.tercero === r.peor_de))) || (r.n >= 5) === !!r.lista || (r.n && r.n < 5 && (r.lista.length !== r.n || 'mediana' in r || r.lista.some((q) => !Number.isFinite(q.v) || !c.episodios.some((e) => e.de === q.de))))) fallos.push(c.id + ', ' + x.id + ': ' + JSON.stringify(r) + ', y caben ' + caben);
}
// Lo que dice `veces.aviso.tarde`: tras la tensión alta, las bolsas aparecen subiendo la mayoría de las veces, aunque no todas. Si deja de ser verdad, hay que cambiar la frase.
const serieLarga = v.casos.find((c) => c.id === 'ciss').activos; for (const id of ['global', 'europa', 'emergentes']) for (const k of ['hoy', 'sin']) igual('tras la tensión alta, sube la mayoría de las veces: ' + id + ', ' + k, serieLarga[id][k].suben > serieLarga[id][k].n / 2 && serieLarga[id][k].suben < serieLarga[id][k].n, true);
for (const f of a.filas) for (const c of f.todo.concat(f.sin_covid)) { hechas++; if (!(c.lo <= c.r && c.r <= c.hi && c.lo >= -1 && c.hi <= 1 && c.n > 80)) fallos.push('adelantos, ' + f.id + ': ' + JSON.stringify(c)); }
if (fallos.length) { fallos.forEach((t) => console.error('FALLO  ' + t)); process.exit(1); }
console.log('Otras veces, cálculos: ' + hechas + ' casos correctos.');
if (!process.argv.includes('--navegador')) process.exit(0);

const {recorre, acaba} = await import('./navegador.mjs');
const mira = (lang) => async (o) => {
  await o.ve('#historico');
  const x = await o.js(`(() => { const t = document.getElementById('t-veces'), f = [...t.tBodies[0].rows], ve = (e) => !!e.getClientRects().length, w = t.closest('.p27-tablewrap').getBoundingClientRect(); const cas = f.flatMap((r) => [...r.cells].slice(2));
    return {filas: f.length, activos: dash.data('activos').data.length, columnas: [...new Set(f.map((r) => r.cells.length))], sin: f.filter((r) => r.cells[1].textContent === T('sin_dato')).length, pocos: cas.filter((c) => c.querySelector('.p27-veces-pocos')).length, menos: dash.data('veces').data.casos.flatMap((c) => Object.values(c.activos)).filter((r) => r.hoy.n && r.hoy.n < 5).length, ancho: document.documentElement.scrollWidth - innerWidth, avisos: [...document.querySelectorAll('#veces-aviso strong, #veces-aviso span, #adel-aviso strong, #adel-aviso span')].filter(ve).length, fuera: w.right > innerWidth + 1, colores: t.querySelectorAll('.p27-ok, .p27-bad, .p27-perdida').length, enlaces: document.querySelectorAll('[data-draw="veces-detalle"] a[href^="https://"]').length, puntos: [...document.querySelectorAll('[data-draw="veces-detalle"] li')].filter((l) => !l.querySelector('a')).length, adel: document.querySelectorAll('#t-adel tbody tr').length, negritas: document.querySelectorAll('#t-adel tbody b').length}; })()`);
  o.espera('todos los activos y todos los casos', x.filas === x.activos && x.columnas.join() === '10', x); o.espera('los que no tienen histórico, «sin dato»', x.sin === x.activos - 8, x); o.espera('con menos de cinco se dice en la casilla', x.pocos === x.menos && x.pocos > 0, x);
  o.espera('los avisos se ven', x.avisos === 6, x); o.espera('la tabla se desplaza dentro de su caja', x.ancho <= 0 && !x.fuera, x); o.espera('sin colores de pérdida ni ganancia', x.colores === 0); o.espera('cada caso y cada activo, con su fuente', x.enlaces >= 12 && !x.puntos, x);
  o.espera('adelantos: cinco lecturas, con y sin 2020-21', x.adel === 10, x); o.espera('la frase cuenta las negritas', (await o.js('document.querySelector(\'[data-draw="adelantos-frase"]\').textContent')).includes(' ' + x.negritas + ' '), x);
  const c0 = await o.js("document.querySelector('#t-veces tbody tr').cells[1].textContent"), c1 = await o.js("(() => { const r = document.getElementById('real'); r.click(); const t = document.querySelector('#t-veces tbody tr').cells[1].textContent; r.click(); return t; })()"); o.espera('cambia al descontar o no la inflación', c0 !== c1, [c0, c1]);
  const p = await o.js(`(() => { const t = document.getElementById('t-veces'), ids = dash.data('activos').data.map((a) => a.id), v = dash.data('veces').data; let mal = [], n = 0; [...t.tBodies[0].rows].forEach((f, i) => v.casos.forEach((c, j) => { const r = c.activos[ids[i]] && c.activos[ids[i]][state.real ? 'hoy' : 'sin'], td = f.cells[j + 2]; if (!r || !r.n || r.n >= 5) { if (td.querySelector('.p27-veces-l')) mal.push(ids[i] + ' ' + c.id); return; } n++; const li = [...td.querySelectorAll('li')].map((l) => l.textContent); if (td.querySelector('.p27-veces-m, b') || li.length !== r.n || !r.lista.every((q, k) => li[k].startsWith(mesTxt(mesN(q.de)) + ': ')) || !/${lang === 'es' ? 'solo' : 'only'} \\d/.test(td.textContent)) mal.push(ids[i] + ' ' + c.id + ': ' + td.textContent); })); return {n, mal}; })()`);
  o.espera('con menos de cinco, cada episodio con su inicio y sin mediana', p.n > 0 && !p.mal.length, p);
  // La etiqueta va solo en la cabecera: las cifras de una columna que se cumple hoy tienen el mismo aspecto que las demás.
  const e = await o.js(`(() => { const t = document.getElementById('t-veces'), ca = [...t.tHead.rows[0].cells], si = ca.map((c, i) => (c.querySelector('.p27-veces-hoy') ? i : -1)).filter((i) => i > 0), as = (c) => [c, ...c.querySelectorAll('*')].map((x) => { const s = getComputedStyle(x); return x.className + '|' + [s.color, s.fontWeight, s.backgroundColor, s.fontSize].join('|'); }), de = (f) => [...new Set([...t.tBodies[0].rows].flatMap((r) => [...r.cells].filter((c, i) => c.tagName === 'TD' && i > 1 && f(i)).flatMap(as)))].sort(); const no = de((i) => !si.includes(i)); return {si: si.length, fuera: t.tBodies[0].querySelectorAll('.p27-chip, .p27-veces-hoy').length, distintas: de((i) => si.includes(i)).filter((x) => !no.includes(x))}; })()`);
  o.espera('«Se cumple hoy» no cambia ninguna cifra', e.si > 0 && !e.fuera && !e.distintas.length, e);
  o.espera('el cero va sin signo', !/[+-]0([.,]0)?\s?%/.test(await o.js("document.getElementById('t-veces').textContent")));
  // «Se cumple hoy», con lecturas de ejemplo.
  const hoy = (cambio) => o.js(`(() => { const t = dash.data('termometro').data, g = JSON.stringify(t), s = dash.data('tension').data[0], gs = JSON.stringify(s), hoy = hoyISO(), de = (id) => t.find((r) => r.id === id); t.forEach((r) => { r.fecha = r.fecha.length > 7 ? hoy : hoy.slice(0, 7); }); s.fecha = hoy; ${cambio}; dash.draw('veces'); const m = [...document.querySelectorAll('#t-veces thead th[data-caso]')].filter((h) => h.querySelector('.p27-veces-hoy')).map((h) => h.dataset.caso + (h.querySelector('.p27-veces-hoy').textContent === T('veces.hoy') ? '' : '?')); JSON.parse(g).forEach((r, i) => Object.assign(t[i], r)); Object.assign(s, JSON.parse(gs)); dash.draw('veces'); return m.join(' '); })()`);
  const base = "de('curva_usa').valor = 0.6; de('tipo_bce').valor = 2.75; de('tipo_bce').hace6 = 2.25; de('tipo_fed').valor = 4; de('tipo_fed').hace6 = 3.5; de('ipc_euro').valor = 3.7; s.semanas = [0.1, 0.1, 0.1, 0.1]";
  const casos = [[base, 'euro_sube usa_sube ipc3'], [base + "; de('curva_usa').valor = -0.01; s.semanas = [0.1, 0.9, 0.9, 0.9, 0.9]; de('ipc_euro').valor = 4.1", 'curva ciss euro_sube usa_sube ipc3 ipc4'], [base + "; de('tipo_bce').hace6 = 3; de('tipo_fed').hace6 = 4.2; de('ipc_euro').valor = 3", 'euro_baja'], [base + "; de('ipc_euro').fecha = '2020-01'; delete de('tipo_fed').hace6", 'euro_sube usa_baja? usa_sube? ipc3? ipc4?']];
  for (const [c, debe] of casos) { const t = await hoy(c); o.espera('se cumple hoy: ' + debe, t === debe, t); }
  o.espera('sin frases de recomendación', !/conviene|es momento|deberías|you should|good time/i.test(await o.js("['h-veces', 'veces', 'veces-aviso', 'adelantos', 'adel-aviso'].map((i) => document.getElementById(i).textContent).join(' ')")));
};
await Promise.all([recorre('es 380 px', 380, 'es', mira('es')), recorre('en 1366 px', 1366, 'en', mira('en')), recorre('es 1920 px', 1920, 'es', mira('es'))]);
acaba('Otras veces en la página');
