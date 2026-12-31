// Prepara los datos históricos de la página:
// - data/historico.json: lo peor, lo típico y lo mejor que ha pasado con 100 € en cada activo, a 1-10 años.
// - data/series.json: series mensuales para el gráfico, en euros y a base 100. Solo fuentes que permiten publicarlas.
// - data/jst.json: bolsa y deuda por países, anuales. Aparte porque lleva su propia licencia, CC BY-NC-SA 4.0 (uso no comercial).
// Uso, a mano y una vez al año (pasos en el README): node scripts/historico.mjs
// Las series de Kenneth French se leen en memoria y no se guardan nunca: no permite redistribuirlas.
import {cambia, cumplen, episodios, resumen, umbralAlto} from './veces.mjs';
import {readFile, writeFile} from 'node:fs/promises';
import {inflateRawSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';

const ruta = (n) => fileURLToPath(new URL('../data/' + n + '.json', import.meta.url)), SALIDA = ruta('historico');
// Países del gráfico. Para añadir otro de JST: su código aquí (GBR, FRA, ITA, JPN…) y su nombre en `pais.` de i18n/.
const PAISES = ['USA', 'DEU', 'ESP'];
const GRAFICO_DESDE = 1950;
const DESDE = 1991; // base común a todos los activos
const PLAZOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MARCOS_POR_EURO = 1.95583; // tipo fijo oficial

const BBK = 'https://api.statistiken.bundesbank.de/rest/data/', BCE = 'https://data-api.ecb.europa.eu/service/data/';
const FRENCH = 'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/', METALES = 'https://www.worldbank.org/en/research/commodity-markets';
const FUENTES = {
  bundesbank: {fuente: 'Deutsche Bundesbank', url: 'https://www.bundesbank.de/en/statistics/time-series-databases'},
  bce: {fuente: 'Deutsche Bundesbank, ECB', url: 'https://data.ecb.europa.eu/'},
  mundial: {fuente: 'World Bank Commodity Price Data (The Pink Sheet)', url: METALES},
  french: {fuente: 'Kenneth R. French Data Library', url: FRENCH + 'data_library.html'},
};

// Los meses se cuentan seguidos: año × 12 + mes (enero = 0).
const mes = (a, m) => a * 12 + m - 1;
const texto = (n) => Math.floor(n / 12) + '-' + String((n % 12) + 1).padStart(2, '0');

async function baja(url) {
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(url, {headers: {'User-Agent': 'historico/1.0'}, signal: AbortSignal.timeout(60000)});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (intento === 3) throw new Error(url + ': ' + e.message); }
  }
}
// Archivos de un .zip o un .xlsx.
function abreZip(b) {
  let p = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (p < 0) throw new Error('no es un zip');
  const n = b.readUInt16LE(p + 10), out = {};
  p = b.readUInt32LE(p + 16);
  for (let i = 0; i < n; i++) {
    const metodo = b.readUInt16LE(p + 10), largo = b.readUInt32LE(p + 20), ln = b.readUInt16LE(p + 28), le = b.readUInt16LE(p + 30), lc = b.readUInt16LE(p + 32), o = b.readUInt32LE(p + 42);
    const ini = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28), trozo = b.subarray(ini, ini + largo);
    out[b.toString('utf8', p + 46, p + 46 + ln)] = () => (metodo ? inflateRawSync(trozo) : trozo).toString('utf8');
    p += 46 + ln + le + lc;
  }
  return out;
}

// Bundesbank: líneas «1972-09,7.58,» o «1972-09-29,7.58,». Con datos diarios queda el último del mes.
async function bundesbank(serie) {
  const s = new Map();
  for (const l of (await baja(BBK + serie + '?format=csv&lang=en')).toString().split('\n')) {
    const m = l.match(/^(\d{4})-(\d\d)(?:-\d\d)?,(-?[\d.]*\d)/);
    if (m) s.set(mes(+m[1], +m[2]), +m[3]);
  }
  return s;
}
async function bce(serie) {
  const s = new Map(), [cab, ...filas] = (await baja(BCE + serie + '?format=csvdata&detail=dataonly')).toString().trim().split(/\r?\n/).map((l) => l.split(','));
  const t = cab.indexOf('TIME_PERIOD'), v = cab.indexOf('OBS_VALUE');
  for (const f of filas) s.set(mes(+f[t].slice(0, 4), +f[t].slice(5, 7)), +f[v]);
  return s;
}
async function ipca() {
  const [cab, fila] = (await baja('https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/data/prc_hicp_minr/M.I25.TOTAL.EA?format=TSV')).toString().trim().split('\n').map((l) => l.split('\t'));
  const s = new Map();
  cab.forEach((c, i) => { const m = c.trim().match(/^(\d{4})-(\d\d)$/), v = parseFloat(fila[i]); if (m && Number.isFinite(v)) s.set(mes(+m[1], +m[2]), v); });
  return s;
}
// French: rentabilidad mensual del mercado en dólares y con dividendos = (Mkt-RF) + RF. Detrás viene la tabla anual, que no se lee.
async function french(archivo) {
  const zip = abreZip(await baja(FRENCH + 'ftp/' + archivo)), s = new Map();
  let cab = null;
  for (const l of Object.values(zip)[0]().split('\n')) {
    const c = l.split(',').map((x) => x.trim());
    if (!cab) { if (c.includes('Mkt-RF')) cab = c; continue; }
    const m = c[0].match(/^(\d{4})(\d\d)$/);
    if (!m) break;
    const a = +c[cab.indexOf('Mkt-RF')], b = +c[cab.indexOf('RF')];
    if (a < -99 || b < -99) throw new Error(archivo + ': falta el dato de ' + c[0]);
    s.set(mes(+m[1], +m[2]), a + b);
  }
  return s;
}
// Banco Mundial: precios mensuales en dólares. La dirección del archivo cambia cada año y se busca en su página.
// Lee una hoja de un .xlsx: una lista de filas {columna: valor}.
function hoja(zip, archivo, cadenas) {
  return [...zip[archivo]().matchAll(/<row [\s\S]*?<\/row>/g)].map((fila) => {
    const c = {};
    for (const m of fila[0].matchAll(/<c r="([A-Z]+)\d+"([^>]*[^>\/])?>(?:(?!<\/c>)[\s\S])*?<v>([^<]*)<\/v>/g)) c[m[1]] = /t="s"/.test(m[2] || '') ? cadenas[+m[3]].trim() : m[3];
    return c;
  });
}
const textoPlano = (x) => x.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
const cadenasDe = (zip) => [...zip['xl/sharedStrings.xml']().matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textoPlano(m[1]));
// JST (macrohistory.net): rentabilidad total anual de bolsa y deuda, en la moneda de cada país, y cambio con el dólar a fin de año.
async function jst() {
  const zip = abreZip(await baja('https://www.macrohistory.net/app/download/9834512569/JSTdatasetR6.xlsx'));
  const [cab, ...filas] = hoja(zip, 'xl/worksheets/sheet1.xml', cadenasDe(zip)), col = Object.fromEntries(Object.entries(cab).map(([k, v]) => [v, k]));
  const s = {};
  for (const f of filas) {
    const n = (c) => (f[col[c]] == null ? null : +f[col[c]]);
    if (f[col.iso]) (s[f[col.iso]] ||= new Map()).set(n('year'), {bolsa: n('eq_tr'), deuda: n('bond_tr'), cambio: n('xrusd')});
  }
  return s;
}
async function metales() {
  const url = ((await baja(METALES)).toString().match(/https:[^"'\s]*CMO-Historical-Data-Monthly\.xlsx/) || [])[0];
  if (!url) throw new Error('no encuentro CMO-Historical-Data-Monthly.xlsx en ' + METALES);
  const zip = abreZip(await baja(url));
  const cadenas = cadenasDe(zip);
  const hojas = [...zip['xl/workbook.xml']().matchAll(/<sheet [^>]*name="([^"]+)"/g)].map((m) => m[1]);
  const lee = (nombre, titulo) => {
    const n = hojas.indexOf(nombre) + 1, s = new Map();
    if (!n) throw new Error('Banco Mundial: no está la hoja ' + nombre);
    let col = null;
    for (const c of hoja(zip, 'xl/worksheets/sheet' + n + '.xml', cadenas)) {
      if (!col) col = Object.keys(c).find((k) => titulo.test(c[k])) || null;
      const f = String(c.A || '').match(/^(\d{4})M(\d\d)$/);
      if (col && f && Number.isFinite(parseFloat(c[col]))) s.set(mes(+f[1], +f[2]), +c[col]);
    }
    if (!s.size) throw new Error('Banco Mundial: no encuentro ' + titulo);
    return s;
  };
  return {oro: lee('Monthly Prices', /^gold$/i), plata: lee('Monthly Prices', /^silver$/i), cobre: lee('Monthly Prices', /^copper$/i), preciosos: lee('Monthly Indices', /^precious metals$/i), basicos: lee('Monthly Indices', /^base metals/i)};
}

const [fr3, bono5, dolarDia, dolarMedia, ipcLargo, ipc, deposito, eurFin, eurMedia, hicp, mundo, europa, emergentes, metal, paises] = await Promise.all([
  bundesbank('BBIG1/M.D0.EUR.MMKT.GMFFM.M03.AVE.MA'), // dinero a 3 meses en Fráncfort, 1959-2012
  bundesbank('BBSIS/M.I.ZST.ZI.EUR.S1311.B.A604.R05XX.R.A.A._Z._Z.A'), // deuda federal a 5 años, cupón cero, fin de mes
  bundesbank('BBEX3/D.USD.DEM.AA.AC.000'), // marcos por dólar, diario
  bundesbank('BBEX3/M.USD.DEM.AA.AC.A02'), // marcos por dólar, media mensual
  bundesbank('BBDP1/M.DE.N.VPI.C.A00000.I20.L'), // IPC alemán enlazado, desde 1948
  bundesbank('BBDP1/M.DE.N.VPI.C.A00000.I20.A'), // IPC de la Alemania unificada, desde 1991
  bce('FM/B.U2.EUR.4F.KR.DFR.LEV'), // facilidad de depósito: solo trae los días en que cambia
  bce('EXR/M.USD.EUR.SP00.E'), bce('EXR/M.USD.EUR.SP00.A'), // dólares por euro, fin de mes y media
  ipca(),
  french('Developed_3_Factors_CSV.zip'), french('Europe_3_Factors_CSV.zip'), french('Emerging_5_Factors_CSV.zip'),
  metales(), jst(),
]);

// Precios: IPC alemán hasta 1990 (oeste), el de la Alemania unificada de 1991 a 1995 e IPCA de la zona euro desde 1996.
const precios = new Map(hicp), E96 = mes(1996, 1), E91 = mes(1991, 1);
for (const [m, v] of ipc) if (m < E96) precios.set(m, (v * hicp.get(E96)) / ipc.get(E96));
for (const [m, v] of ipcLargo) if (m < E91) precios.set(m, (v * precios.get(E91)) / ipcLargo.get(E91));
// Dólares por euro; antes de 1999, el marco convertido al cambio fijo.
const euro = (marcos, desde99) => new Map([...[...marcos].filter(([m]) => m < mes(1999, 1)).map(([m, v]) => [m, MARCOS_POR_EURO / v]), ...desde99]);
const cambioFin = euro(dolarDia, eurFin), cambioMedia = euro(dolarMedia, eurMedia);

const fin = Math.min(...[bono5, eurFin, eurMedia, hicp, mundo, europa, emergentes, ...Object.values(metal)].map((s) => Math.max(...s.keys())));
// La facilidad de depósito se mantiene hasta el siguiente cambio.
for (let m = mes(1999, 2); m <= fin; m++) if (!deposito.has(m)) deposito.set(m, deposito.get(m - 1));

// Valor de cada activo en euros, mes a mes, a partir de lo que rinde cada mes.
function acumula(ini, factor) {
  const s = new Map([[ini, 1]]);
  for (let m = ini + 1; m <= fin; m++) s.set(m, s.get(m - 1) * factor(m));
  return s;
}
const primero = (s) => Math.min(...s.keys());
const enEuros = (s) => new Map([...s].map(([m, v]) => [m, v / cambioMedia.get(m)]));
const bolsa = (r) => acumula(primero(r) - 1, (m) => (1 + r.get(m) / 100) * (cambioFin.get(m - 1) / cambioFin.get(m)));
const ACTIVOS = [
  // El tipo de un mes se cobra en el siguiente: Fráncfort a 3 meses hasta 1998 y depósito en el BCE después.
  {id: 'liquidez', fuente: 'bce', largo: true, serie: acumula(primero(fr3), (m) => 1 + (m - 1 < mes(1999, 1) ? fr3 : deposito).get(m - 1) / 1200)},
  // Un bono a 5 años se compra cada mes y se vende al siguiente, al tipo nuevo.
  {id: 'bonos', fuente: 'bundesbank', largo: true, serie: acumula(primero(bono5), (m) => (1 + bono5.get(m - 1) / 100) ** 5 / (1 + bono5.get(m) / 100) ** (5 - 1 / 12))},
  {id: 'oro', fuente: 'mundial', largo: true, serie: enEuros(metal.oro)},
  {id: 'plata', fuente: 'mundial', largo: true, serie: enEuros(metal.plata)},
  {id: 'global', fuente: 'french', serie: bolsa(mundo)},
  {id: 'europa', fuente: 'french', serie: bolsa(europa)},
  {id: 'emergentes', fuente: 'french', serie: bolsa(emergentes)},
  {id: 'cobre', fuente: 'mundial', largo: true, serie: enEuros(metal.basicos)},
];

// --- «Qué hizo cada activo otras veces» (veces.mjs), con las reglas del README. Con --veces se escribe solo data/veces.json y se acaba aquí.
if (process.argv.includes('--veces')) {
  const curvas = JSON.parse(await readFile(ruta('curva'), 'utf8')), cu = curvas.find((z) => z.zona === 'usa'), c0 = mes(+cu.desde.slice(0, 4), +cu.desde.slice(5));
  const fondos = new Map((await baja('https://fred.stlouisfed.org/graph/fredgraph.csv?id=FEDFUNDS')).toString().trim().split(/\r?\n/).slice(1).map((l) => l.split(',')).filter((f) => f[1] && f[1] !== '.').map((f) => [mes(+f[0].slice(0, 4), +f[0].slice(5, 7)), +f[1]]));
  const descuento = new Map([...await bundesbank('BBIN1/M.DE.BBK.BBKDIS.DEM.ME')].filter(([m]) => m < mes(1999, 1))), actual = new Date(), esteMes = mes(actual.getUTCFullYear(), actual.getUTCMonth() + 1), bceMes = new Map();
  for (let m = mes(1999, 1), v = null; m < esteMes; m++) { v = deposito.get(m) ?? v; if (v != null) bceMes.set(m, v); } // hasta el último mes completo, aunque los activos acaben antes
  const cissDias = (await baja(BCE + 'CISS/D.U2.Z0Z.4F.EC.SS_CIN.IDX?format=csvdata&detail=dataonly')).toString().trim().split(/\r?\n/).map((l) => l.split(',')), kt = cissDias[0].indexOf('TIME_PERIOD'), kv = cissDias[0].indexOf('OBS_VALUE'), grupos = new Map();
  for (const f of cissDias.slice(1)) { const m = mes(+f[kt].slice(0, 4), +f[kt].slice(5, 7)); if (!Number.isFinite(+f[kv])) continue; if (!grupos.has(m)) grupos.set(m, []); grupos.get(m).push(+f[kv]); }
  const ciss = new Map([...grupos].filter(([m]) => m < esteMes).map(([m, v]) => [m, v.reduce((a, b) => a + b, 0) / v.length])), umbral = umbralAlto([...ciss.values()]);
  const inflacion = new Map([...precios].filter(([m]) => precios.has(m - 12)).map(([m, v]) => [m, (v / precios.get(m - 12) - 1) * 100])), curva = new Map(cu.valores.map((v, i) => [c0 + i, v]));
  const fed = {fuente: 'Board of Governors of the Federal Reserve System (US), via FRED (FEDFUNDS)', url: 'https://fred.stlouisfed.org/series/FEDFUNDS'}, oficial = [{fuente: 'Deutsche Bundesbank', url: 'https://www.bundesbank.de/en/statistics/money-and-capital-markets/interest-rates-and-yields/discount-rate-lombard-rate-and-base-rate-651504'}, {fuente: 'European Central Bank', url: 'https://data.ecb.europa.eu/data/datasets/FM/FM.B.U2.EUR.4F.KR.DFR.LEV'}], ipcs = [FUENTES.bundesbank, {fuente: 'Eurostat', url: 'https://ec.europa.eu/eurostat/databrowser/product/view/prc_hicp_minr'}];
  const CASOS = [
    ['curva', [curva], (s) => cumplen(s, (v) => v < 0), cu.fuentes.map(({fuente, url}) => ({fuente, url}))],
    ['ciss', [ciss], (s) => cumplen(s, (v) => v > umbral), [{fuente: 'European Central Bank', url: 'https://data.ecb.europa.eu/data/datasets/CISS/CISS.D.U2.Z0Z.4F.EC.SS_CIN.IDX'}]],
    ['euro_baja', [descuento, bceMes], (s) => cambia(s, -1, 0.25), oficial], ['euro_sube', [descuento, bceMes], (s) => cambia(s, 1, 0.25), oficial],
    ['usa_baja', [fondos], (s) => cambia(s, -1, 0.25), [fed]], ['usa_sube', [fondos], (s) => cambia(s, 1, 0.25), [fed]],
    ['ipc3', [inflacion], (s) => cumplen(s, (v) => v > 3), ipcs], ['ipc4', [inflacion], (s) => cumplen(s, (v) => v > 4), ipcs],
  ];
  const LARGO = mes(1972, 10), CORTO = mes(DESDE, 1), desdeDe = (a) => (a.largo ? LARGO : CORTO), fecha = new Date().toISOString().slice(0, 10);
  const conFechas = (r) => (r.lista ? {n: r.n, lista: r.lista.map((x) => ({de: texto(x.de), v: x.v}))} : r.n ? {...r, peor_de: texto(r.peor_de), mejor_de: texto(r.mejor_de)} : r), dosVeces = (a, ms, inicio) => ({hoy: conFechas(resumen(a.serie, precios, ms, false, inicio)), sin: conFechas(resumen(a.serie, precios, ms, true, inicio))});
  const todos = (a) => { const l = []; for (let m = desdeDe(a); m + 12 <= fin; m++) l.push(m); return l; };
  const veces = {
    fecha, hasta: texto(fin), umbral_ciss: Math.round(umbral * 1000) / 1000,
    activos: ACTIVOS.map((a) => ({id: a.id, desde: texto(desdeDe(a)), ...FUENTES[a.fuente], siempre: dosVeces(a, todos(a))})),
    casos: CASOS.map(([id, ss, regla, fuentes]) => {
      const eps = episodios(new Set(ss.flatMap(regla))), ultimo = Math.max(...ss.flatMap((s) => [...s.keys()])), cuentan = eps.filter((e) => e[0] + 2 >= LARGO);
      return {id, hasta: texto(ultimo), fuentes, episodios: cuentan.map(([a, b]) => ({de: texto(a), a: texto(b), tercero: texto(a + 2), sigue: b === ultimo})), activos: Object.fromEntries(ACTIVOS.map((x) => [x.id, dosVeces(x, eps.map((e) => e[0] + 2).filter((m) => m >= desdeDe(x)), new Map(eps.map((e) => [e[0] + 2, e[0]])))]))};
    }),
  };
  await writeFile(ruta('veces'), JSON.stringify(veces, null, 1).replace(/\{\s*("(?:n|de)"[^{}]*?)\s*\}/g, (_, x) => '{' + x.replace(/\s*\n\s*/g, ' ') + '}') + '\n');
  console.log('veces.json, hasta ' + veces.hasta + '; CISS alto desde ' + veces.umbral_ciss);
  for (const c of veces.casos) console.log(c.id.padEnd(10) + c.episodios.length + ': ' + c.episodios.map((e) => e.de + '/' + e.a + (e.sigue ? '…' : '')).join(' '));
  process.exit();
}
const red = (v) => Math.round(v * 10) / 10;
// Lo que quedaría de 100 € en cada periodo de n años que empieza en `ini` o después, descontada la inflación o sin descontar.
function periodos(s, n, ini, sin) {
  const out = [];
  for (let m = ini; m + n * 12 <= fin; m++) {
    const v = 100 * (s.get(m + n * 12) / s.get(m)) * (sin ? 1 : precios.get(m) / precios.get(m + n * 12));
    if (!Number.isFinite(v)) throw new Error('falta algún dato entre ' + texto(m) + ' y ' + texto(m + n * 12));
    out.push({v, m});
  }
  return out.sort((a, b) => a.v - b.v);
}
const mediana = (p) => (p[(p.length - 1) >> 1].v + p[p.length >> 1].v) / 2;
const peor = (p, n) => ({peor: red(p[0].v), peor_de: texto(p[0].m), peor_a: texto(p[0].m + n * 12)});

// Lo mismo sin descontar la inflación, en campos `sin_`: el peor periodo puede ser otro, así que no se deduce de los de arriba.
const conSin = (f) => ({...f(false), ...Object.fromEntries(Object.entries(f(true)).map(([k, v]) => ['sin_' + k, v]))});
const hoy = new Date().toISOString().slice(0, 10);
const nuevo = ACTIVOS.map((a) => ({
  id: a.id, ...FUENTES[a.fuente], fecha: hoy, desde: DESDE + '-01', hasta: texto(fin),
  plazos: PLAZOS.map((n) => ({anos: n, periodos: periodos(a.serie, n, mes(DESDE, 1)).length, ...conSin((sin) => { const p = periodos(a.serie, n, mes(DESDE, 1), sin); return {...peor(p, n), tipico: red(mediana(p)), mejor: red(p[p.length - 1].v)}; })})),
  // Toda la serie, para los activos con más años que la base común.
  largo: a.largo ? {desde: texto(primero(a.serie)), plazos: PLAZOS.map((n) => ({anos: n, ...conSin((sin) => peor(periodos(a.serie, n, primero(a.serie), sin), n))}))} : null,
}));
for (const a of nuevo) for (const p of a.plazos) if (![p, {peor: p.sin_peor, tipico: p.sin_tipico, mejor: p.sin_mejor}].every((x) => x.peor > 0 && x.peor <= x.tipico && x.tipico <= x.mejor && x.mejor < 5000)) throw new Error(a.id + ' a ' + p.anos + ' años: resultado imposible, no se guarda nada');

// Enseña lo que cambia respecto a lo publicado, para revisarlo antes de subirlo.
let antes = []; try { antes = JSON.parse(await readFile(SALIDA, 'utf8')); } catch { /* primera vez */ }
console.log('100 € descontada la inflación: peor / típico / mejor (entre paréntesis, lo publicado). Datos hasta ' + texto(fin));
for (const a of nuevo) for (const n of [1, 5, 10]) {
  const f = (x) => [x.peor, x.tipico, x.mejor].join(' / '), p = a.plazos[n - 1], v = antes.find((x) => x.id === a.id)?.plazos[n - 1];
  const l = a.largo?.plazos[n - 1];
  console.log(a.id.padEnd(11) + String(n).padStart(2) + ' años  ' + f(p) + (v ? '  (' + f(v) + ')' : '') + '  peor de ' + p.peor_de + ' a ' + p.peor_a + (l ? '; desde ' + a.largo.desde + ': ' + l.peor + ', de ' + l.peor_de + ' a ' + l.peor_a : ''));
}
// Una línea por plazo: así el diff de cada año se puede leer.

// --- Series del gráfico: en euros, con la inflación sin descontar y a base 100 en su primer dato.
const cinco = (v) => +v.toPrecision(5), G0 = mes(GRAFICO_DESDE - 1, 12); // el primer punto es el cierre del año anterior
function publica(id, familia, s, f) {
  const ini = Math.max(primero(s), G0), base = s.get(ini), valores = [];
  for (let m = ini; m <= fin; m++) { if (!Number.isFinite(s.get(m))) throw new Error(id + ': falta ' + texto(m)); valores.push(cinco((100 * s.get(m)) / base)); }
  return {id, familia, ...f, fecha: hoy, desde: texto(ini), valores};
}
const MUNDIAL = {...FUENTES.mundial, licencia: 'CC BY 4.0', licencia_url: 'https://creativecommons.org/licenses/by/4.0/'};
const serieDe = (id) => ACTIVOS.find((a) => a.id === id).serie;
const series = [
  ...['oro', 'plata', 'cobre', 'preciosos', 'basicos'].map((id) => publica(id, 'metales', enEuros(metal[id]), MUNDIAL)),
  publica('liquidez', 'dinero', serieDe('liquidez'), FUENTES.bce),
  publica('bund', 'dinero', serieDe('bonos'), FUENTES.bundesbank),
  publica('ipc_de', 'precios', ipcLargo, FUENTES.bundesbank),
  publica('ipca', 'precios', hicp, {fuente: 'Eurostat', url: 'https://ec.europa.eu/eurostat/databrowser/product/view/prc_hicp_minr'}),
  publica('inflacion', 'ajuste', precios, {fuente: 'Deutsche Bundesbank, Eurostat', url: FUENTES.bundesbank.url}), // la que se descuenta; no se dibuja
];

// --- JST: 100 al cierre del año anterior al primero. A euros: su cambio con el dólar y el del dólar con el marco (Bundesbank) o el euro (BCE).
// El marco de JST no se usa: a finales de 1949 da 6,05 por dólar, cuando el cambio oficial ya era 4,20.
function pais(iso, campo) {
  const s = paises[iso], valores = [100];
  if (!s) throw new Error('JST: no está ' + iso);
  const porEuro = (a) => (iso === 'DEU' ? 1 : s.get(a)?.cambio * cambioFin.get(mes(a, 12)));
  const ultimo = Math.max(...[...s].filter(([, x]) => x[campo] != null).map(([a]) => a));
  let v = 100, roto = false;
  for (let a = GRAFICO_DESDE; a <= ultimo; a++) {
    v *= (1 + s.get(a)[campo]) * (porEuro(a - 1) / porEuro(a));
    // Si falta un año no se sabe a qué nivel sigue la serie: se corta ahí, sin inventar el hueco.
    if (s.get(a)[campo] == null || !Number.isFinite(v)) roto = true;
    valores.push(roto ? null : cinco(v));
  }
  return {desde: GRAFICO_DESDE - 1, ...REVISADO[iso]?.[campo], valores};
}
// Comprobado a mano el 28 dic 2026, año a año, contra Shiller y los índices y tipos mensuales de la OCDE: la documentación de JST no lo dice.
// medias: años en que el dato sale de precios (o tipos) medios del año y no de los de diciembre. comprobado: años que encajan con diciembre.
// La deuda alemana de 1968 y 1969 no queda clara. La española de 1981 a 1990 apenas recoge los cambios de precio, y antes de 1981 no hay con qué comparar.
const REVISADO = {
  USA: {bolsa: {medias: [[2016, 2020]], comprobado: [1950, 2015]}, deuda: {comprobado: [1950, 2020]}},
  DEU: {bolsa: {comprobado: [1961, 2020]}, deuda: {medias: [[1958, 1967]], comprobado: [1970, 2020]}},
  ESP: {bolsa: {medias: [[1987, 1992]], comprobado: [1993, 2020]}, deuda: {comprobado: [1991, 2020]}},
};
const salidaJst = {
  fuente: 'Jordà-Schularick-Taylor Macrohistory Database (R6)', url: 'https://www.macrohistory.net/database/', fecha: hoy,
  licencia: 'CC BY-NC-SA 4.0', licencia_url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  cita: 'Òscar Jordà, Katharina Knoll, Dmitry Kuvshinov, Moritz Schularick, and Alan M. Taylor. 2019. “The Rate of Return on Everything, 1870–2015.” Quarterly Journal of Economics, 134(3), 1225-1298.',
  cita_url: 'https://doi.org/10.1093/qje/qjz012',
  cambios: 'Rentabilidades anuales encadenadas, convertidas a euros con los cambios de JST, el Bundesbank y el BCE, y a base 100. / Annual returns chained, converted to euros with exchange rates from JST, the Bundesbank and the ECB, and rebased to 100.',
  paises: PAISES.map((iso) => ({pais: iso, bolsa: pais(iso, 'bolsa'), deuda: pais(iso, 'deuda')})),
};
// --- Correlaciones entre rentabilidades en euros, sin descontar la inflación. Solo se guardan los resultados: aquí sí entra French.
// Mensuales desde 1991; anuales para los países de JST, que no tienen otra cosa. De los tipos se usa cuánto suben o bajan, no su nivel.
const MIN_ANUAL = 15; // con cinco datos anuales la correlación móvil sería puro azar: se usan ventanas de 15 años
function correlacion(x, y) {
  const n = x.length, mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let xy = 0, xx = 0, yy = 0;
  x.forEach((v, i) => { xy += (v - mx) * (y[i] - my); xx += (v - mx) ** 2; yy += (y[i] - my) ** 2; });
  return xy / Math.sqrt(xx * yy);
}
const dos = (v) => { const r = Math.round(v * 100) / 100; if (!(Math.abs(r) <= 1)) throw new Error('correlación imposible: ' + v); return r || 0; };
// `cambios`: lista de [id, Map periodo → cambio]. Cada par usa solo los periodos seguidos en que hay dato de los dos.
function pares(cambios, ventana, paso, fecha) {
  return cambios.flatMap(([b, sb], i) => cambios.slice(0, i).map(([a, sa]) => {
    const ts = [...sa.keys()].filter((t) => sb.has(t)).sort((x, y) => x - y);
    if (ts[ts.length - 1] - ts[0] !== ts.length - 1) throw new Error(a + ' y ' + b + ': hay huecos');
    const r = (l) => dos(correlacion(l.map((t) => sa.get(t)), l.map((t) => sb.get(t)))), movil = [];
    for (let f = ts.length; f >= ventana; f -= paso) movil.unshift(r(ts.slice(f - ventana, f)));
    return {a, b, n: ts.length, r: r(ts), desde: fecha(ts[0]), movil_hasta: fecha(ts[ts.length - 1]), movil};
  }));
}
const deMes = (f) => { const s = new Map(); for (let m = mes(DESDE, 1); m <= fin; m++) s.set(m, f(m)); return s; };
const rendimiento = (s) => (m) => s.get(m) / s.get(m - 1) - 1;
const mensuales = [['tipos', deMes((m) => bono5.get(m) - bono5.get(m - 1))], ...['liquidez', 'bonos', 'oro', 'plata', 'cobre', 'global', 'europa', 'emergentes'].map((id) => [id, deMes(rendimiento(serieDe(id)))])];
// La bolsa y la deuda entran solo en los años comprobados: en los demás el dato no es de cierre, no recoge los cambios de precio o no se sabe.
const comprobado = (iso, campo) => REVISADO[iso]?.[campo]?.comprobado, ANUAL_DESDE = 1973;
const deAno = (f, a0, a1) => { const s = new Map(); for (let a = Math.max(ANUAL_DESDE, a0); a <= a1; a++) s.set(a, f(a)); return s; };
const finJst = 2020;
const deDiciembre = (s) => deAno((a) => s.get(mes(a, 12)) / s.get(mes(a - 1, 12)) - 1, 0, finJst);
const anuales = [
  ['tipos', deAno((a) => bono5.get(mes(a, 12)) - bono5.get(mes(a - 1, 12)), 0, finJst)],
  ...['bonos', 'oro', 'cobre'].map((id) => [id, deDiciembre(serieDe(id))]),
  ...['bolsa', 'deuda'].flatMap((campo) => salidaJst.paises.filter((p) => comprobado(p.pais, campo)).map((p) => {
    const {desde, valores} = p[campo], [a0, a1] = comprobado(p.pais, campo);
    return [campo + '_' + p.pais, deAno((a) => valores[a - desde] / valores[a - desde - 1] - 1, a0, Math.min(a1, desde + valores.length - 1))];
  })),
];
const correlaciones = {
  fecha: hoy, fuentes: [FUENTES.bundesbank, FUENTES.bce, FUENTES.mundial, FUENTES.french, {fuente: salidaJst.fuente, url: salidaJst.url}],
  mensual: {ventana: 60, paso: 3, activos: mensuales.map(([id]) => id), pares: pares(mensuales, 60, 3, texto)},
  anual: {ventana: MIN_ANUAL, paso: 1, activos: anuales.map(([id]) => id), pares: pares(anuales, MIN_ANUAL, 1, String)},
};
const enLineas = (x) => JSON.stringify(x, null, 1).replace(/\[\s*((?:-?[\d.e+-]+|null)(?:,\s*(?:-?[\d.e+-]+|null))*)\s*\]/g, (_, v) => '[' + v.replace(/\s+/g, '') + ']') + '\n';
// Se guarda todo al final: si algo falla antes, no cambia ningún archivo.
await writeFile(SALIDA, JSON.stringify(nuevo, null, 1).replace(/\{\s*("anos"[^}]*?)\s*\}/g, (_, x) => '{' + x.replace(/\s*\n\s*/g, ' ') + '}') + '\n');
await writeFile(ruta('series'), enLineas(series));
await writeFile(ruta('jst'), enLineas(salidaJst));
await writeFile(ruta('correlaciones'), enLineas(correlaciones));
console.log('\nGráfico: ' + series.map((s) => s.id + ' ' + s.desde).join(', ') + '; JST: ' + salidaJst.paises.map((p) => p.pais + ' bolsa ×' + (p.bolsa.valores.at(-1) / 100).toFixed(1) + ', deuda ×' + (p.deuda.valores.at(-1) / 100).toFixed(1)).join('; ') + ' desde ' + GRAFICO_DESDE);
