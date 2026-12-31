// Comprueba la regla de los años 6 a 10 en los dos escenarios de crisis (31 dic 2026): ningún activo gana poder de compra y ningún resultado mejora frente a los supuestos anteriores.
// `escenarios-antes.json` guarda los supuestos de antes de la regla: no se cambia al tocar los de ahora. Si un día se recalibra todo, se hace una copia nueva y se dice en el README.
import {readFile} from 'node:fs/promises';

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
fallos.forEach((t) => console.error('FALLO  ' + t));
console.log(fallos.length ? fallos.length + ' fallos.' : 'Escenarios: ' + n + ' casos correctos.');
process.exit(fallos.length ? 1 : 0);
