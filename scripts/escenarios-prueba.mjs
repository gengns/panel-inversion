// Comprueba la regla de los años 6 a 10 en los dos escenarios de crisis (31 dic 2026): ningún activo gana poder de compra y ningún resultado mejora frente a los supuestos anteriores.
// `escenarios-antes.json` guarda los supuestos de antes de la regla: no se cambia al tocar los de ahora. Si un día se recalibra todo, se hace una copia nueva y se dice en el README.
// Comprueba también que la fecha de cada escenario (`cambio`, en data/escenarios.json), que la página enseña, se cambia cuando cambian sus cifras: las compara con las apuntadas en `escenarios-fechas.json`.
// Después de cambiarlas: pon la fecha del día en `cambio` y ejecuta node scripts/escenarios-prueba.mjs --apunta, que se niega si la fecha no es posterior a la apuntada.
import {readFile, writeFile} from 'node:fs/promises';

const json = async (f) => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8'));
const [ahora, inflacion, antes] = await Promise.all([json('../data/supuestos.json'), json('../data/escenarios.json'), json('escenarios-antes.json')]);
const COLUMNAS = ['a2027', 'a2028', 'a2029', 'a2030', 'a2031', 'largo'], REGLA = ['estanflacion', 'pinchazo'], ANOS = 10;
const fila = (r) => COLUMNAS.map((c) => r[c]), infHoy = Object.fromEntries(inflacion.map((r) => [r.id, fila(r)])), fallos = []; let n = 0;
const es = (que, bien) => { n++; if (!bien) fallos.push(que); };
// Lo que valdrían 100 tras cada año, con y sin descontar la inflación.
const sigue = (tasas, inf) => { let v = 100, q = 1; return Array.from({length: ANOS}, (_, i) => { const k = Math.min(i, 5); v *= 1 + tasas[k] / 100; q *= 1 + inf[k] / 100; return {sin: v, hoy: v / q}; }); };
const mejora = (nuevo, viejo) => nuevo.findIndex((x, i) => x.hoy > viejo[i].hoy + 1e-9 || x.sin > viejo[i].sin + 1e-9); // el primer plazo que mejora, o -1

es('la prueba ve una mejora', mejora(sigue([0, 0, 0, 0, 0, 3], [0, 0, 0, 0, 0, 3]), sigue([0, 0, 0, 0, 0, 2.5], [0, 0, 0, 0, 0, 3])) === 5);
for (const r of ahora) {
  const e = r.escenario_id, t = fila(r), viejo = antes.activos[r.id];
  if (REGLA.includes(e)) es(r.id + ': del año 6 al 10 gana poder de compra', t[5] <= infHoy[e][5]);
  if (!viejo) continue; // un activo añadido después no tiene con qué compararse
  const m = mejora(sigue(t, infHoy[e]), sigue(viejo, antes.inflacion[e])); es(r.id + ': a ' + (m + 1) + ' años sale mejor que antes de la regla', m < 0);
  const debe = REGLA.includes(e) ? [...viejo.slice(0, 5), Math.min(viejo[5], antes.inflacion[e][5])] : viejo; es(r.id + ': no es la menor de dos, o ha cambiado algo que la regla no toca', JSON.stringify(t) === JSON.stringify(debe));
}
es('están todos los activos de antes', Object.keys(antes.activos).every((id) => ahora.some((r) => r.id === id)));
// La fecha de cada escenario. Un activo que entra o sale del catálogo no es un cambio de supuestos, pero hay que apuntarlo.
const fotoEsc = (filas, infl) => Object.fromEntries(infl.map((r) => [r.id, {cambio: r.cambio, cifras: {inflacion: fila(r).join(), ...Object.fromEntries(filas.filter((x) => x.escenario_id === r.id).map((x) => [x.bloque_id, fila(x).join()]))}}]));
const HOY = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
function fallaFecha(a, b, hoy) { // a: lo apuntado; b: lo de ahora
  const mal = []; for (const [e, x] of Object.entries(b)) {
    const y = a[e]; if (!/^\d{4}-\d\d-\d\d$/.test(x.cambio) || x.cambio > hoy) { mal.push(e + ': `cambio` no es una fecha o es futura'); continue; }
    if (!y) continue; const otras = Object.keys(x.cifras).filter((k) => k in y.cifras && x.cifras[k] !== y.cifras[k]);
    if (x.cambio < y.cambio) mal.push(e + ': `cambio` va hacia atrás, de ' + y.cambio + ' a ' + x.cambio); else if (otras.length && x.cambio === y.cambio) mal.push(e + ': cambian las cifras (' + otras.join(', ') + ') y no su fecha: pon la de hoy en `cambio`, en data/escenarios.json, y ejecuta node scripts/escenarios-prueba.mjs --apunta');
  } return mal;
}
const FECHAS = new URL('escenarios-fechas.json', import.meta.url), esta = fotoEsc(ahora, inflacion); let apuntado = await json('escenarios-fechas.json').catch((e) => { if (e.code === 'ENOENT' && process.argv.includes('--apunta')) return {}; throw e; });
const copia = () => JSON.parse(JSON.stringify(esta)), con = (f) => { const c = copia(); f(c); return fallaFecha(esta, c, '2099-01-01').length; };
es('la prueba ve una cifra cambiada sin su fecha', con((c) => { c.pinchazo.cifras.oro = '1,1,1,1,1,1'; }) === 1 && con((c) => { c.manada.cifras.inflacion = '9,9,9,9,9,9'; }) === 1);
es('con la fecha nueva, o con un activo más, pasa', con((c) => { c.pinchazo.cifras.oro = '1,1,1,1,1,1'; c.pinchazo.cambio = '2098-01-01'; }) === 0 && con((c) => { c.manada.cifras.agua = '1,1,1,1,1,1'; }) === 0);
es('y una fecha hacia atrás o futura no', con((c) => { c.manada.cambio = '2020-01-01'; }) === 1 && con((c) => { c.manada.cambio = '2100-01-01'; }) === 1);
const malFecha = fallaFecha(apuntado, esta, HOY); malFecha.forEach((t) => es(t, false));
if (process.argv.includes('--apunta') && !malFecha.length) { await writeFile(FECHAS, JSON.stringify(esta, null, 1) + '\n'); apuntado = esta; console.log('Apuntadas las cifras y las fechas de los escenarios.'); }
if (!malFecha.length) es('las cifras no están apuntadas: ejecuta node scripts/escenarios-prueba.mjs --apunta', JSON.stringify(apuntado) === JSON.stringify(esta));
fallos.forEach((t) => console.error('FALLO  ' + t));
console.log(fallos.length ? fallos.length + ' fallos.' : 'Escenarios: ' + n + ' casos correctos.');
process.exit(fallos.length ? 1 : 0);
