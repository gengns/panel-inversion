// Lee data/seguimiento.json: cómo ha cambiado el precio de referencia de cada activo desde diciembre de 2026. Con él, la página calcula cuánto ha cambiado una cartera desde que se creó. Lo usa mercado.mjs.
// Solo están los activos con una serie pública cuya licencia permite publicar el cálculo; de los demás, la página dice que no tienen seguimiento.
// Se guarda un índice en euros que vale 100 en el primer dato, nunca precios. Las funciones que calculan van aparte de las que piden, para probarlas sin red (seguimiento-prueba.mjs).
import {abreZip, cadenasDe, hoja} from './xlsx.mjs';

export const DESDE = '2026-12-01', DESDE_MES = '2026-11';
export const ORDEN = ['liquidez', 'bonos', 'oro', 'plata', 'cobre'];
const BCE = 'https://data-api.ecb.europa.eu/service/data/', METALES = 'https://www.worldbank.org/en/research/commodity-markets';
const DIA_PUBLICA = 2; // el Banco Mundial saca la media de un mes hacia el día 2 del siguiente
const diezmil = (v) => Math.round(v * 1e4) / 1e4;
const noFiable = (texto) => Object.assign(new Error(texto), {dato: true});
const mesAntes = (dia) => { const d = new Date(dia.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };

export const base100 = (filas) => filas.map(([f, v]) => [f, diezmil((v / filas[0][1]) * 100)]);
// Deuda a 5 años sin cupón: cada día se compra y al siguiente se vende, con ese tiempo menos por delante. El BCE da el tipo con capitalización continua.
export function deuda(filas) {
  let v = 1;
  return base100(filas.map(([f, y], i) => {
    if (i) { const [antes, y0] = filas[i - 1], dt = (Date.parse(f) - Date.parse(antes)) / 864e5 / 365; v *= Math.exp((5 * y0 - (5 - dt) * y) / 100); }
    return [f, v];
  }));
}
export const enEuros = (precios, cambio) => { const c = new Map(cambio); return base100(precios.filter(([m]) => m >= DESDE_MES && c.has(m)).map(([m, v]) => [m, v / c.get(m)])); };
// Lo leído solo vale si no va hacia atrás, no tiene saltos imposibles y no cambia lo ya guardado.
export function admite(id, r, viejo, hoy) {
  const p = r.puntos, tope = p[0]?.[0].length > 7 ? (id === 'liquidez' ? 0.003 : 0.03) : 0.5;
  if (!p.length || p.some(([f, v]) => !/^\d{4}-\d\d(-\d\d)?$/.test(f) || f > hoy || !Number.isFinite(v) || v <= 0)) throw noFiable(id + ': falta algún dato o no es un número');
  const raro = p.find(([f, v], i) => i && (f <= p[i - 1][0] || Math.abs(v / p[i - 1][1] - 1) > tope)); if (raro) throw noFiable(id + ': salto anómalo en ' + raro[0]);
  if (!viejo) return r;
  if (p.at(-1)[0] < viejo.puntos.at(-1)[0]) return null;
  const ahora = new Map(p), cambia = viejo.puntos.find(([f, v]) => !ahora.has(f) || Math.abs(ahora.get(f) / v - 1) > (tope === 0.5 ? 0.05 : 0.001)); if (cambia) throw noFiable(id + ': ha cambiado un dato ya guardado, el de ' + cambia[0]);
  return r;
}

const numero = (t) => (/^-?\d+(\.\d+)?$/.test(String(t ?? '').trim()) ? Number(t) : NaN);
async function serie(pide, clave, desde) {
  const [cab, ...filas] = (await pide(BCE + clave + '?startPeriod=' + desde + '&detail=dataonly&format=csvdata')).trim().split(/\r?\n/).map((l) => l.split(',')), f = cab.indexOf('TIME_PERIOD'), v = cab.indexOf('OBS_VALUE');
  if (f < 0 || v < 0) throw new Error('formato desconocido');
  return filas.map((x) => [x[f], numero(x[v])]).filter((x) => Number.isFinite(x[1])).sort((a, b) => a[0].localeCompare(b[0]));
}
const ficha = (puntos, fuente, url) => ({fecha: puntos.at(-1)?.[0], fuente, url, puntos});
export const FUENTES = {
  'BCE, seguimiento': async (pide, pideArchivo, hoy) => {
    const [l, b] = await Promise.all([serie(pide, 'EST/B.EU000A2QQF08.CI', DESDE), serie(pide, 'YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_5Y', DESDE)]), hasta = (x) => x.filter(([f]) => f <= hoy);
    return {liquidez: ficha(base100(hasta(l)), 'ECB, compounded €STR index', 'https://data.ecb.europa.eu/data/datasets/EST/EST.B.EU000A2QQF08.CI'), bonos: ficha(deuda(hasta(b)), 'ECB, euro area AAA government bond yield curve, 5 years', 'https://data.ecb.europa.eu/data/datasets/YC/YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_5Y')};
  },
  // Media de cada mes: solo se pide cuando puede haber una nueva.
  'Banco Mundial, seguimiento': async (pide, pideArchivo, hoy, guardado) => {
    const ultimo = mesAntes(hoy); if (['oro', 'plata', 'cobre'].every((id) => guardado[id] && (guardado[id].fecha >= ultimo || (+hoy.slice(8) < DIA_PUBLICA && guardado[id].fecha >= mesAntes(ultimo))))) return {};
    const url = ((await pide(METALES)).match(/https:\/\/thedocs\.worldbank\.org\/[^"'\s]*CMO-Historical-Data-Monthly\.xlsx/) || [])[0]; if (!url) throw new Error('no se encuentra la hoja de precios mensuales');
    const [archivo, cambio] = await Promise.all([pideArchivo(url), serie(pide, 'EXR/M.USD.EUR.SP00.A', DESDE_MES)]), zip = abreZip(archivo), cadenas = cadenasDe(zip), n = [...zip['xl/workbook.xml']().matchAll(/<sheet [^>]*name="([^"]+)"/g)].findIndex((m) => m[1] === 'Monthly Prices') + 1; if (!n) throw new Error('formato desconocido');
    const filas = hoja(zip, 'xl/worksheets/sheet' + n + '.xml', cadenas), lee = (titulo) => { let col = null; return filas.flatMap((c) => { col ||= Object.keys(c).find((k) => titulo.test(c[k])) || null; const f = String(c.A || '').match(/^(\d{4})M(\d\d)$/), v = col && f ? numero(c[col]) : NaN; return Number.isFinite(v) ? [[f[1] + '-' + f[2], v]] : []; }); };
    return Object.fromEntries([['oro', /^gold$/i], ['plata', /^silver$/i], ['cobre', /^copper$/i]].map(([id, t]) => [id, ficha(enEuros(lee(t), cambio), 'World Bank Commodity Price Data (The Pink Sheet); ECB', METALES)]));
  },
};
// Un punto por línea sería enorme: cada activo va en la suya.
export const textoSeguimiento = (g) => '[\n' + ORDEN.filter((id) => g[id]).map((id) => ' ' + JSON.stringify({id, ...g[id]})).join(',\n') + '\n]\n';
