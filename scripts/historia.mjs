// data/termo-historia.json: el valor de cada mes de las lecturas del termómetro, para su gráfico y para compararlas con su pasado.
// Lo alarga la lectura diaria (mercado.mjs) con lo que ya pide para el termómetro. A mano, para rehacerlo entero: node scripts/historia.mjs
// Las dos curvas no están aquí: su historia es data/curva.json. Solo entran meses terminados, y un mes sin dato es null: no se rellena.
import {rename, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export const SERIES = ['m1', 'm3', 'tipo_bce', 'tipo_fed', 'ipc_euro', 'ipc_usa'], DESDE_USA = '1950-01';
const LIMITES = {m1: [-30, 40], m3: [-30, 40], tipo_bce: [-2, 20], tipo_fed: [-1, 25], ipc_euro: [-5, 25], ipc_usa: [-5, 25]}, CAMBIO = 0.1;
const n = (mes) => +mes.slice(0, 4) * 12 + +mes.slice(5, 7) - 1, mesDe = (k) => Math.floor(k / 12) + '-' + String((k % 12) + 1).padStart(2, '0'), red = (v, d = 2) => Number(v.toFixed(d)) + 0;
const FICHAS = {
  m1: ['European Central Bank (M1); Eurostat (HICP)', 'https://data.ecb.europa.eu/data/datasets/BSI/BSI.M.U2.Y.V.M10.X.I.U2.2300.Z01.A'],
  m3: ['European Central Bank (M3); Eurostat (HICP)', 'https://data.ecb.europa.eu/data/datasets/BSI/BSI.M.U2.Y.V.M30.X.I.U2.2300.Z01.A'],
  tipo_bce: ['European Central Bank, deposit facility rate', 'https://data.ecb.europa.eu/data/datasets/FM/FM.D.U2.EUR.4F.KR.DFR.LEV'],
  tipo_fed: ['Board of Governors of the Federal Reserve System (US), target range, lower limit', 'https://www.federalreserve.gov/monetarypolicy/openmarket.htm'],
  ipc_euro: ['Eurostat (HICP)', 'https://ec.europa.eu/eurostat/databrowser/product/view/prc_hicp_minr'],
  ipc_usa: ['U.S. Bureau of Labor Statistics (CPI-U)', 'https://data.bls.gov/timeseries/CUUR0000SA0'],
};
// Un tipo oficial vale hasta el siguiente cambio: el del mes es el que había su último día. La primera observación solo sirve desde el mes en que aparece.
export function finDeMes(obs, hoy) {
  const o = obs.filter((x) => Number.isFinite(x.valor)).sort((a, b) => a.fecha.localeCompare(b.fecha)), salida = [];
  if (!o.length) return salida;
  for (let k = n(o[0].fecha), i = 0; k < n(hoy); k++) { while (i + 1 < o.length && n(o[i + 1].fecha) <= k) i++; salida.push({fecha: mesDe(k), valor: o[i].valor}); }
  return salida;
}
// Crecimiento del dinero menos la inflación del mismo mes, como en termometro.mjs.
export function real(obs, precios) { const p = new Map(precios.filter((x) => Number.isFinite(x.valor)).map((x) => [x.fecha, x.valor])); return obs.filter((x) => Number.isFinite(x.valor) && p.has(x.fecha)).map((x) => ({fecha: x.fecha, valor: red(x.valor - p.get(x.fecha))})); }
// Inflación en 12 meses de cada mes que tenga el índice de ese mes y el de un año antes.
export function anual(indice) { const m = new Map(indice.filter((x) => Number.isFinite(x.valor)).map((x) => [x.fecha, x.valor])); return [...m].filter(([f]) => m.has(f.slice(0, 4) - 1 + f.slice(4))).map(([f, v]) => ({fecha: f, valor: red((v / m.get(f.slice(0, 4) - 1 + f.slice(4)) - 1) * 100, 1)})); }
// Junta lo guardado con lo nuevo, que manda. Si el pasado cambia mucho, puede haber un método nuevo: eso lo mira una persona.
export function junta(id, antes, obs, hoy) {
  const v = new Map(antes ? antes.valores.map((x, i) => [n(antes.desde) + i, x]) : []), nuevos = obs.filter((x) => /^\d{4}-\d\d$/.test(x.fecha) && x.fecha < hoy.slice(0, 7) && Number.isFinite(x.valor)), [min, max] = LIMITES[id];
  const raro = nuevos.find((x) => x.valor < min || x.valor > max); if (raro) throw new Error('valor imposible: ' + raro.valor + ' (' + raro.fecha + ')');
  const comunes = nuevos.filter((x) => v.get(n(x.fecha)) != null), cambian = comunes.filter((x) => Math.abs(x.valor - v.get(n(x.fecha))) > 0.5);
  if (cambian.length > comunes.length * CAMBIO && cambian.length > 3) throw new Error('el pasado de la serie ha cambiado en ' + cambian.length + ' meses');
  nuevos.forEach((x) => v.set(n(x.fecha), x.valor)); if (!v.size) throw new Error('sin ningún mes');
  const con = [...v].filter(([, x]) => x != null).map(([k]) => k), a = Math.min(...con), b = Math.max(...con);
  return {id, desde: mesDe(a), hasta: mesDe(b), fuente: FICHAS[id][0], url: FICHAS[id][1], valores: Array.from({length: b - a + 1}, (_, i) => v.get(a + i) ?? null)};
}
export const texto = (h) => '[\n' + SERIES.filter((id) => h[id]).map((id) => ' ' + JSON.stringify(h[id])).join(',\n') + '\n]\n';

// Sin esperar arriba: termometro.mjs importa este archivo, y los dos se quedarían esperándose.
async function rehace() {
  const {FUENTES} = await import('./termometro.mjs'), hoy = new Date().toISOString().slice(0, 10), RUTA = new URL('../data/termo-historia.json', import.meta.url);
  const pide = async (url) => { const r = await fetch(url, {headers: {'User-Agent': 'Mozilla/5.0 (lector de datos)'}, signal: AbortSignal.timeout(60000)}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); };
  const mensual = {hasta: {}, dias: {}, meses: {}}; for (const f of Object.keys(FUENTES)) if (f !== 'Tesoro de EE. UU., curva') await FUENTES[f](pide, hoy, {}, mensual);
  // La API del BLS sin clave solo da los últimos años; el resto del índice, que es del BLS, se lee en FRED.
  const cpi = (await pide('https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCNS')).trim().split(/\r?\n/).slice(1).map((l) => l.split(',')).map(([f, v]) => ({fecha: f.slice(0, 7), valor: v && v !== '.' ? +v : NaN}));
  const usa = anual(cpi).filter((x) => x.fecha >= DESDE_USA), h = {};
  for (const id of SERIES) h[id] = junta(id, id === 'ipc_usa' ? junta(id, null, usa, hoy) : null, mensual.meses[id], hoy);
  await writeFile(new URL(RUTA + '.tmp'), texto(h)); await rename(new URL(RUTA + '.tmp'), RUTA);
  for (const id of SERIES) console.log(id, h[id].desde, h[id].hasta, h[id].valores.length, 'meses, sin dato: ' + h[id].valores.filter((x) => x == null).length);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) rehace();
