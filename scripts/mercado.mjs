// Actualiza los datos automáticos de data/mercado.json y data/en/mercado.json con fuentes oficiales.
// Solo cambia valor, fecha y, en la Letra, url. Los datos con modo "manual" no se tocan.
// Uso: node scripts/mercado.mjs [carpeta de datos]
// Sin dependencias; necesita Node 20 o posterior.
import {readFile, writeFile, rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const DATOS = process.argv[2] || fileURLToPath(new URL('../data', import.meta.url));
const ARCHIVOS = [DATOS + '/mercado.json', DATOS + '/en/mercado.json'];
const ESPERA_MS = 20000;
const DIAS_BOE = 15; // el BOE publica el resultado unas dos semanas después de la subasta
const hoy = new Date().toISOString().slice(0, 10);

// Valores admisibles y salto máximo frente al dato guardado: en puntos, o en proporción si es relativo.
const LIMITES = {
  us10y: {min: -2, max: 15, salto: 0.5},
  bund10y: {min: -2, max: 15, salto: 0.5},
  letra12: {min: -2, max: 15, salto: 1},
  brent: {min: 10, max: 250, salto: 0.25, relativo: true},
  eurusd: {min: 0.6, max: 1.8, salto: 0.05, relativo: true},
  usdjpy: {min: 60, max: 300, salto: 0.05, relativo: true},
};
const CONFIRMA = 3; // un salto grande se acepta si la fuente lo mantiene estos días seguidos

async function pide(url, cabeceras) {
  const lee = () => fetch(url, {signal: AbortSignal.timeout(ESPERA_MS), headers: {'User-Agent': 'Mozilla/5.0 (compatible; lector-datos/1.0)', ...cabeceras}});
  // Un segundo intento si falla la red: hasta mañana no hay otra lectura.
  const r = await lee().catch(() => new Promise((sigue) => setTimeout(sigue, 3000)).then(lee));
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}
// Un hueco o un texto no es un cero.
const numero = (t) => (/^-?\d+(\.\d+)?$/.test(String(t ?? '').trim()) ? Number(t) : NaN);

// Cada lector devuelve [{fecha, valor}] de los últimos días.
async function bce(moneda) {
  const csv = await pide('https://data-api.ecb.europa.eu/service/data/EXR/D.' + moneda + '.EUR.SP00.A?lastNObservations=6&detail=dataonly&format=csvdata');
  const [cabecera, ...filas] = csv.trim().split(/\r?\n/).map((l) => l.split(','));
  const f = cabecera.indexOf('TIME_PERIOD'), v = cabecera.indexOf('OBS_VALUE');
  if (f < 0 || v < 0) throw new Error('formato desconocido');
  return filas.map((x) => ({fecha: x[f], valor: numero(x[v])}));
}
async function dolarYen(dolar, yen) {
  const [d, y] = await Promise.all([dolar, yen]);
  return y.map((o) => ({fecha: o.fecha, valor: Math.round((o.valor / d.find((x) => x.fecha === o.fecha)?.valor) * 100) / 100}));
}
async function tesoroEeuu() {
  const mes = (n) => { const d = new Date(hoy + 'T00:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7).replace('-', ''); };
  // También el mes anterior: los primeros días de mes el actual está casi vacío.
  const xml = await Promise.all([1, 0].map((n) => pide('https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=' + mes(n))));
  return [...xml.join('').matchAll(/<m:properties>[\s\S]*?<\/m:properties>/g)].map(([e]) => ({
    fecha: (e.match(/<d:NEW_DATE[^>]*>(\d{4}-\d\d-\d\d)/) || [])[1],
    valor: numero((e.match(/<d:BC_10YEAR[^>]*>([^<]*)</) || [])[1]),
  }));
}
async function bundesbank() {
  const csv = await pide('https://api.statistiken.bundesbank.de/rest/data/BBSSY/D.REN.EUR.A630.000000WT1010.A?lastNObservations=6&format=csv&lang=en');
  return [...csv.matchAll(/^(\d{4}-\d\d-\d\d),([^,\r\n]*)/gm)].map((m) => ({fecha: m[1], valor: numero(m[2])}));
}
// La tabla de la EIA tiene una fila por semana, con el lunes en la primera celda y cinco precios.
async function eia() {
  const html = await pide('https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=RBRTE&f=D');
  const filas = [...html.matchAll(/(\d{4}) ([A-Z][a-z]{2})- ?(\d{1,2}) to [^<]*<\/td>((?:\s*<td[^>]*>[^<]*<\/td>){5})/g)].slice(-3);
  return filas.flatMap(([, ano, mes, dia, celdas]) => [...celdas.matchAll(/>([^<]*)<\/td>/g)].map((c, i) => {
    const d = new Date(Date.UTC(+ano, 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(mes) / 3, +dia + i));
    return {fecha: d.toISOString().slice(0, 10), valor: numero(c[1])};
  }));
}
async function boe() {
  const dias = Array.from({length: DIAS_BOE}, (_, i) => new Date(Date.parse(hoy) - i * 864e5).toISOString().slice(0, 10).replaceAll('-', ''));
  // Los domingos y algunos festivos no hay BOE: responde 404.
  const sumarios = await Promise.allSettled(dias.map((d) => pide('https://www.boe.es/datosabiertos/api/boe/sumario/' + d, {Accept: 'application/json'})));
  const leidos = sumarios.filter((s) => s.status === 'fulfilled').map((s) => s.value);
  if (!leidos.length) throw new Error('no responde ningún sumario');
  const ids = new Set();
  const busca = (o) => {
    if (!o || typeof o !== 'object') return;
    if (/resultados de las subastas de Letras del Tesoro.*doce meses/i.test(o.titulo || '') && /^BOE-A-\d{4}-\d+$/.test(o.identificador || '')) ids.add(o.identificador);
    Object.values(o).forEach(busca);
  };
  leidos.forEach((t) => busca(JSON.parse(t)));
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return Promise.all([...ids].map(async (id) => {
    const t = (await pide('https://www.boe.es/diario_boe/xml.php?id=' + id)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const f = t.match(/convocadas para el día (\d{1,2}) de ([a-z]+) de (\d{4})/);
    const v = t.match(/Letras del Tesoro a doce meses\.? a\)[\s\S]*?Tipo de interés máximo aceptado: (-?\d+,\d+)/);
    if (!f || !v) throw new Error(id + ': formato desconocido');
    return {fecha: f[3] + '-' + String(MESES.indexOf(f[2]) + 1).padStart(2, '0') + '-' + f[1].padStart(2, '0'), valor: numero(v[1].replace(',', '.')), url: 'https://www.boe.es/diario_boe/txt.php?id=' + id};
  }));
}

// Devuelve la observación que hay que guardar, o null si no hay nada más reciente. Lanza un error si no es fiable.
function elige(id, obs, guardado) {
  const L = LIMITES[id];
  const validas = obs.filter((o) => Number.isFinite(o.valor) && /^\d{4}-\d\d-\d\d$/.test(o.fecha || '') && o.fecha <= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ultima = validas.at(-1);
  if (!ultima) { if (id === 'letra12' && !obs.length) return null; throw new Error('la fuente no trae ningún valor'); }
  if (ultima.valor < L.min || ultima.valor > L.max) throw new Error('valor imposible: ' + ultima.valor);
  if (ultima.fecha < guardado.fecha) return null;
  const cerca = (a, b) => Math.abs(a - b) <= L.salto * (L.relativo ? Math.abs(b) : 1);
  const confirmado = validas.length >= CONFIRMA && validas.slice(-CONFIRMA).every((o) => o.fecha > guardado.fecha && cerca(o.valor, ultima.valor));
  if (!cerca(ultima.valor, guardado.valor) && !confirmado) throw new Error('salto anómalo: de ' + guardado.valor + ' a ' + ultima.valor + ' (' + ultima.fecha + ')');
  return ultima;
}

const textos = await Promise.all(ARCHIVOS.map((a) => readFile(a, 'utf8')));
const tablas = textos.map((t) => JSON.parse(t));
const dolar = bce('USD'), yen = bce('JPY');
const lectores = {us10y: tesoroEeuu(), bund10y: bundesbank(), letra12: boe(), brent: eia(), eurusd: dolar, usdjpy: dolarYen(dolar, yen)};
yen.catch(() => {}); // su fallo ya se cuenta en usdjpy
const ids = Object.keys(lectores);
const resultados = await Promise.allSettled(Object.values(lectores));
let bien = 0;
resultados.forEach((r, i) => {
  const id = ids[i], filas = tablas.map((t) => t.find((x) => x.id === id));
  if (filas.some((f) => f?.modo !== 'auto')) { console.log('manual ' + id + ': no se toca'); return; }
  try {
    if (r.status === 'rejected') throw r.reason;
    const nueva = elige(id, r.value, filas[0]);
    bien++;
    if (!nueva) { console.log('igual  ' + id + ': no hay nada más reciente que ' + filas[0].fecha); return; }
    console.log('bien   ' + id + ': ' + filas[0].valor + ' (' + filas[0].fecha + ') -> ' + nueva.valor + ' (' + nueva.fecha + ')');
    filas.forEach((f) => Object.assign(f, nueva));
  } catch (e) {
    // «::warning::» lo destaca GitHub en el resumen de la ejecución.
    console.log((process.env.GITHUB_ACTIONS ? '::warning::' : 'FALLO  ') + id + ': ' + (e.cause?.code || e.message) + '. Se conserva ' + filas[0].valor + ' (' + filas[0].fecha + ')');
  }
});
if (!bien) { console.log('No ha servido ninguna fuente: se dejan los archivos como estaban.'); process.exit(1); }
const nuevos = tablas.map((t) => JSON.stringify(t, null, 1) + '\n');
if (nuevos.every((t, i) => t === textos[i])) console.log('Sin cambios.');
else {
  for (const [i, a] of ARCHIVOS.entries()) await writeFile(a + '.tmp', nuevos[i]);
  for (const a of ARCHIVOS) await rename(a + '.tmp', a);
  console.log('Guardado.');
}
