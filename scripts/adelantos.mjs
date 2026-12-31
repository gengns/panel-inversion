// Escribe data/adelantos.json: si el dinero y las condiciones financieras van por delante del crecimiento. A mano, una vez al año: node scripts/adelantos.mjs.
// Correlación entre la lectura (media de tres meses, 0, 3, 6 y 12 meses antes) y el crecimiento interanual del PIB de cada trimestre.
// El margen del 95 % sale de repetir el cálculo 2.000 veces con bloques de 8 trimestres cogidos al azar (con semilla fija: siempre da lo mismo).
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const ADELANTOS = [0, 3, 6, 12];
export function correlacion(p) {
  const n = p.length, a = p.reduce((s, x) => s + x[0], 0) / n, b = p.reduce((s, x) => s + x[1], 0) / n; let xy = 0, xx = 0, yy = 0;
  for (const [x, y] of p) { xy += (x - a) * (y - b); xx += (x - a) ** 2; yy += (y - b) ** 2; }
  return xy / Math.sqrt(xx * yy);
}
const azar = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function margen(p, bloque = 8, veces = 2000) {
  const n = p.length, r = azar(1), out = [];
  for (let i = 0; i < veces; i++) { const s = []; while (s.length < n) { const k = Math.floor(r() * n); for (let j = 0; j < bloque && s.length < n; j++) s.push(p[(k + j) % n]); } out.push(correlacion(s)); }
  out.sort((a, b) => a - b); return [out[Math.floor(0.025 * veces)], out[Math.floor(0.975 * veces)]];
}
const mes = (t) => +t.slice(0, 4) * 12 + +t.slice(5, 7) - 1, centro = (t) => +t.slice(0, 4) * 12 + +t.at(-1) * 3 - 2; // el mes central del trimestre
const texto = (m) => Math.floor(m / 12) + '-T' + (Math.floor((m % 12) / 3) + 1);
async function baja(url) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, {headers: {'User-Agent': 'adelantos/1.0'}, signal: AbortSignal.timeout(40000)}); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); }
    catch (e) { if (i === 3) throw new Error(url + ': ' + e.message); }
  }
}
const fred = async (id) => new Map((await baja('https://fred.stlouisfed.org/graph/fredgraph.csv?id=' + id)).trim().split(/\r?\n/).slice(1).map((l) => l.split(',')).filter((f) => f[1] && f[1] !== '.').map((f) => [mes(f[0]), +f[1]]));
async function bce(serie) { // media de cada mes
  const [cab, ...f] = (await baja('https://data-api.ecb.europa.eu/service/data/' + serie + '?format=csvdata&detail=dataonly')).trim().split(/\r?\n/).map((l) => l.split(',')), t = cab.indexOf('TIME_PERIOD'), v = cab.indexOf('OBS_VALUE'), g = new Map();
  for (const x of f) if (x[v] !== '' && Number.isFinite(+x[v])) { const m = mes(x[t]); if (!g.has(m)) g.set(m, []); g.get(m).push(+x[v]); }
  return new Map([...g].map(([m, l]) => [m, l.reduce((a, b) => a + b, 0) / l.length]));
}
async function eurostat(serie, fecha) {
  const [cab, fila] = (await baja('https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/data/' + serie + '?format=TSV')).trim().split(/\r?\n/).map((l) => l.split('\t'));
  return new Map(cab.slice(1).map((c, i) => [c.trim(), parseFloat(fila[i + 1])]).filter(([, v]) => Number.isFinite(v)).map(([c, v]) => [fecha(c), v]));
}
const interanual = (s) => new Map([...s].filter(([m]) => s.has(m - 12)).map(([m, v]) => [m, (v / s.get(m - 12) - 1) * 100])), menos = (a, b) => new Map([...a].filter(([m]) => b.has(m)).map(([m, v]) => [m, v - b.get(m)]));
const trimestre = (s, c) => { const v = [c - 1, c, c + 1].map((m) => s.get(m)); return v.some((x) => x === undefined) ? null : (v[0] + v[1] + v[2]) / 3; };

async function escribe() {
  const YCB = 'BSI/M.U2.Y.V.', COLA = '.X.I.U2.2300.Z01.A';
  const [m3, m1, ciss, ipca, pibEuro, pib, m2, ipc] = await Promise.all([bce(YCB + 'M30' + COLA), bce(YCB + 'M10' + COLA), bce('CISS/D.U2.Z0Z.4F.EC.SS_CIN.IDX'), eurostat('prc_hicp_minr/M.RCH_A.TOTAL.EA', mes), eurostat('namq_10_gdp/Q.CLV_PCH_SM.SCA.B1GQ.EA20', centro), fred('GDPC1'), fred('M2SL'), fred('CPIAUCNS')]);
  const pibUsa = new Map([...interanual(pib)].map(([m, v]) => [m + 1, v])); // FRED fecha el trimestre en su primer mes
  const FILAS = [['m3', m3, pibEuro, 'euro'], ['m3_real', menos(m3, ipca), pibEuro, 'euro'], ['m1_real', menos(m1, ipca), pibEuro, 'euro'], ['ciss', ciss, pibEuro, 'euro'], ['m2_real', menos(interanual(m2), interanual(ipc)), pibUsa, 'usa']];
  const dos = (v) => Math.round(v * 100) / 100 || 0, covid = (m) => m >= 2020 * 12 && m < 2022 * 12;
  const filas = FILAS.map(([id, s, g, zona]) => {
    const calc = (sin) => ADELANTOS.map((a) => { const q = [...g].sort((x, y) => x[0] - y[0]).filter(([m]) => trimestre(s, m - a) != null && !(sin && covid(m))), p = q.map(([m, v]) => [trimestre(s, m - a), v]), [lo, hi] = margen(p); return {a, r: dos(correlacion(p)), lo: dos(lo), hi: dos(hi), n: p.length, desde: texto(q[0][0]), hasta: texto(q.at(-1)[0])}; });
    return {id, zona, todo: calc(false), sin_covid: calc(true)};
  });
  const f = (fuente, url) => ({fuente, url}), salida = {fecha: new Date().toISOString().slice(0, 10), fuentes: [f('European Central Bank (M1, M3)', 'https://data.ecb.europa.eu/data/datasets/BSI/BSI.M.U2.Y.V.M30.X.I.U2.2300.Z01.A'), f('European Central Bank (CISS)', 'https://data.ecb.europa.eu/data/datasets/CISS/CISS.D.U2.Z0Z.4F.EC.SS_CIN.IDX'), f('Eurostat (HICP)', 'https://ec.europa.eu/eurostat/databrowser/product/view/prc_hicp_minr'), f('Eurostat (GDP, EA20)', 'https://ec.europa.eu/eurostat/databrowser/product/view/namq_10_gdp'), f('U.S. Bureau of Economic Analysis, via FRED (GDPC1)', 'https://fred.stlouisfed.org/series/GDPC1'), f('Board of Governors of the Federal Reserve System (US), via FRED (M2SL)', 'https://fred.stlouisfed.org/series/M2SL'), f('U.S. Bureau of Labor Statistics, via FRED (CPIAUCNS)', 'https://fred.stlouisfed.org/series/CPIAUCNS')], filas};
  writeFileSync(new URL('../data/adelantos.json', import.meta.url), JSON.stringify(salida, null, 1).replace(/\{\s*("a": [^{}]*?)\s*\}/g, (_, x) => '{' + x.replace(/\s*\n\s*/g, ' ') + '}') + '\n');
  for (const x of filas) for (const k of ['todo', 'sin_covid']) console.log(x.id.padEnd(8), k.padEnd(9), x[k].map((c) => [c.r, '[' + c.lo, c.hi + ']', 'n' + c.n].join(' ')).join(' | '), x[k][0].desde, x[k][0].hasta);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await escribe();
