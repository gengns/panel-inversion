// Lee data/bolsa.json: el índice mensual de bolsa del Banco Mundial (Global Economic Monitor), para «Histórico» y para «Desde que la creaste». Lo usa mercado.mjs.
// Solo dos agregados: países de renta alta y países en desarrollo. No hay uno de Europa ni del mundo, y no se componen aquí con países sueltos.
// La fuente no dice qué índice usa en cada país, qué países entran en cada grupo ni si son cierres o medias del mes: la página lo avisa. Se guarda en euros y a base 100, nunca como lo da la fuente.
// A mano, para rehacerlo entero: node scripts/bolsa.mjs. Las funciones que calculan van aparte de las que piden, para probarlas sin red (bolsa-prueba.mjs).
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

export const GRUPOS = {gem_alta: 'HIY', gem_desarrollo: 'DEV'};
const DESDE = '1990-01', MARCOS_POR_EURO = 1.95583, SALTO = 0.4, CAMBIO = 0.05;
const API = 'https://api.worldbank.org/v2/sources/15/country/' + Object.values(GRUPOS).join(';') + '/series/DSTKMKTXD/time/all?format=json&per_page=5000';
const BBK = 'https://api.statistiken.bundesbank.de/rest/data/BBEX3/M.USD.DEM.AA.AC.A02?format=csv&lang=en', BCE = 'https://data-api.ecb.europa.eu/service/data/EXR/M.USD.EUR.SP00.A?startPeriod=1999-01&detail=dataonly&format=csvdata';
const FICHA = {fuente: 'World Bank, Global Economic Monitor', url: 'https://datacatalog.worldbank.org/search/dataset/0037798/global-economic-monitor', licencia: 'CC BY 4.0', licencia_url: 'https://creativecommons.org/licenses/by/4.0/'};
const noFiable = (texto) => Object.assign(new Error(texto), {dato: true});
const n = (t) => +t.slice(0, 4) * 12 + +t.slice(5, 7) - 1, mes = (m) => Math.floor(m / 12) + '-' + String((m % 12) + 1).padStart(2, '0');

// Índice en dólares y dólares por euro, los dos mensuales, a un índice en euros que vale 100 en el primer mes. Un mes que falta es null: no se rellena.
export function aEuros(indice, cambio, hoy) {
  const v = new Map(indice.filter(([m, x]) => m >= DESDE && m < hoy.slice(0, 7) && Number.isFinite(x) && x > 0)), c = new Map(cambio), meses = [...v.keys()].filter((m) => c.has(m)).sort();
  if (meses[0] !== DESDE) throw noFiable('no empieza en ' + DESDE);
  const base = v.get(DESDE) / c.get(DESDE), valores = [];
  for (let m = n(DESDE); m <= n(meses.at(-1)); m++) { const t = mes(m); valores.push(v.has(t) && c.has(t) ? +((100 * v.get(t)) / c.get(t) / base).toPrecision(5) : null); }
  return {desde: DESDE, hasta: meses.at(-1), valores};
}
// Solo vale si no tiene saltos imposibles, no acaba antes que lo guardado ni cambia mucho lo que ya se publicó.
export function admite(id, r, viejo) {
  const con = r.valores.map((v, i) => [i, v]).filter(([, v]) => v !== null), raro = con.find(([, v], i) => i && Math.abs(v / con[i - 1][1] - 1) > SALTO);
  if (raro) throw noFiable(id + ': salto anómalo en ' + mes(n(r.desde) + raro[0]));
  if (r.valores.length - con.length > 6) throw noFiable(id + ': faltan demasiados meses');
  if (!viejo) return r;
  if (r.hasta < viejo.hasta) return null;
  const cambia = viejo.valores.findIndex((v, i) => v !== null && !(r.valores[i] !== null && Math.abs(r.valores[i] / v - 1) <= CAMBIO)); if (cambia >= 0) throw noFiable(id + ': ha cambiado un dato ya guardado, el de ' + mes(n(viejo.desde) + cambia));
  return r;
}
// La respuesta trae los dos grupos juntos y mezcla meses («2026M08»), trimestres y años: solo valen los meses.
export function deApi(respuesta) {
  const d = JSON.parse(respuesta), g = Object.fromEntries(Object.values(GRUPOS).map((p) => [p, []])); if (d.pages !== 1 || !Array.isArray(d.source?.data)) throw new Error('formato desconocido');
  for (const x of d.source.data) { const de = (c) => x.variable.find((v) => v.concept === c)?.id, t = de('Time'); if (x.value !== null && de('Series') === 'DSTKMKTXD' && g[de('Country')] && /^\d{4}M\d\d$/.test(t)) g[de('Country')].push([t.replace('M', '-'), +x.value]); }
  return g;
}
async function cambioMensual(pide) {
  const [marcos, euros] = await Promise.all([pide(BBK), pide(BCE)]), [cab, ...filas] = euros.trim().split(/\r?\n/).map((l) => l.split(',')), f = cab.indexOf('TIME_PERIOD'), v = cab.indexOf('OBS_VALUE');
  if (f < 0 || v < 0) throw new Error('formato desconocido');
  const antes = [...marcos.matchAll(/^"?(\d{4}-\d\d)"?,"?([\d.]+)"?/gm)].map((m) => [m[1], MARCOS_POR_EURO / +m[2]]).filter(([m]) => m < '1999-01'); // antes del euro, el marco al cambio fijo
  return [...antes, ...filas.map((x) => [x[f], +x[v]])].filter(([, x]) => x > 0);
}
export async function lee(pide, hoy) {
  const [cambio, api] = await Promise.all([cambioMensual(pide), pide(API)]), g = deApi(api);
  return Object.fromEntries(Object.entries(GRUPOS).map(([id, p]) => [id, {...FICHA, leido: hoy, ...aEuros(g[p], cambio, hoy)}]));
}
// Si no hay ningún dato distinto, se queda la fecha de lectura anterior: así no hay un cambio diario sin contenido.
export const junta = (viejo, nuevo) => (viejo && JSON.stringify(viejo.valores) === JSON.stringify(nuevo.valores) ? viejo : nuevo);
export const texto = (g) => '[\n' + Object.keys(GRUPOS).filter((id) => g[id]).map((id) => ' ' + JSON.stringify({id, ...g[id]})).join(',\n') + '\n]\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pide = async (url) => { const r = await fetch(url, {signal: AbortSignal.timeout(30000), headers: {'User-Agent': 'lector-datos/1.0'}}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); };
  const archivo = fileURLToPath(new URL('../data/bolsa.json', import.meta.url)), g = await lee(pide, new Date().toISOString().slice(0, 10));
  for (const [id, r] of Object.entries(g)) { admite(id, r); console.log(id + ', de ' + r.desde + ' a ' + r.hasta + ': ' + r.valores.filter((v) => v !== null).length + ' meses, sin dato ' + r.valores.filter((v) => v === null).length + ', último valor ' + r.valores.at(-1)); }
  await writeFile(archivo, texto(g));
}
