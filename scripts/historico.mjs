// Calcula lo peor, lo típico y lo mejor que ha pasado con 100 € en cada activo, a 1-10 años, y escribe data/historico.json.
// Uso, a mano y una vez al año (pasos en el README): node scripts/historico.mjs
// Las series originales se leen en memoria y no se guardan: French no permite redistribuirlas y los metales tienen datos de terceros.
import {readFile, writeFile} from 'node:fs/promises';
import {inflateRawSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';

const SALIDA = fileURLToPath(new URL('../data/historico.json', import.meta.url));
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
async function metales() {
  const url = ((await baja(METALES)).toString().match(/https:[^"'\s]*CMO-Historical-Data-Monthly\.xlsx/) || [])[0];
  if (!url) throw new Error('no encuentro CMO-Historical-Data-Monthly.xlsx en ' + METALES);
  const zip = abreZip(await baja(url));
  const plano = (x) => x.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
  const cadenas = [...zip['xl/sharedStrings.xml']().matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => plano(m[1]));
  const hojas = [...zip['xl/workbook.xml']().matchAll(/<sheet [^>]*name="([^"]+)"/g)].map((m) => m[1]);
  const lee = (hoja, titulo) => {
    const n = hojas.indexOf(hoja) + 1, s = new Map();
    if (!n) throw new Error('Banco Mundial: no está la hoja ' + hoja);
    let col = null;
    for (const fila of zip['xl/worksheets/sheet' + n + '.xml']().matchAll(/<row [\s\S]*?<\/row>/g)) {
      const c = {};
      for (const m of fila[0].matchAll(/<c r="([A-Z]+)\d+"([^>]*[^>\/])?>(?:(?!<\/c>)[\s\S])*?<v>([^<]*)<\/v>/g)) c[m[1]] = /t="s"/.test(m[2] || '') ? cadenas[+m[3]].trim() : m[3];
      if (!col) col = Object.keys(c).find((k) => titulo.test(c[k])) || null;
      const f = String(c.A || '').match(/^(\d{4})M(\d\d)$/);
      if (col && f && Number.isFinite(parseFloat(c[col]))) s.set(mes(+f[1], +f[2]), +c[col]);
    }
    if (!s.size) throw new Error('Banco Mundial: no encuentro ' + titulo);
    return s;
  };
  return {oro: lee('Monthly Prices', /^gold$/i), plata: lee('Monthly Prices', /^silver$/i), cobre: lee('Monthly Indices', /^base metals/i)};
}

const [fr3, bono5, dolarDia, dolarMedia, ipcLargo, ipc, deposito, eurFin, eurMedia, hicp, mundo, europa, emergentes, metal] = await Promise.all([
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
  metales(),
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
  {id: 'cobre', fuente: 'mundial', largo: true, serie: enEuros(metal.cobre)},
];

const red = (v) => Math.round(v * 10) / 10;
// Lo que quedaría de 100 €, descontada la inflación, en cada periodo de n años que empieza en `ini` o después.
function periodos(s, n, ini) {
  const out = [];
  for (let m = ini; m + n * 12 <= fin; m++) {
    const v = 100 * (s.get(m + n * 12) / s.get(m)) * (precios.get(m) / precios.get(m + n * 12));
    if (!Number.isFinite(v)) throw new Error('falta algún dato entre ' + texto(m) + ' y ' + texto(m + n * 12));
    out.push({v, m});
  }
  return out.sort((a, b) => a.v - b.v);
}
const mediana = (p) => (p[(p.length - 1) >> 1].v + p[p.length >> 1].v) / 2;
const peor = (p, n) => ({peor: red(p[0].v), peor_de: texto(p[0].m), peor_a: texto(p[0].m + n * 12)});

const hoy = new Date().toISOString().slice(0, 10);
const nuevo = ACTIVOS.map((a) => ({
  id: a.id, ...FUENTES[a.fuente], fecha: hoy, desde: DESDE + '-01', hasta: texto(fin),
  plazos: PLAZOS.map((n) => { const p = periodos(a.serie, n, mes(DESDE, 1)); return {anos: n, periodos: p.length, ...peor(p, n), tipico: red(mediana(p)), mejor: red(p[p.length - 1].v)}; }),
  // Toda la serie, para los activos con más años que la base común.
  largo: a.largo ? {desde: texto(primero(a.serie)), plazos: PLAZOS.map((n) => ({anos: n, ...peor(periodos(a.serie, n, primero(a.serie)), n)}))} : null,
}));
for (const a of nuevo) for (const p of a.plazos) if (!(p.peor > 0 && p.peor <= p.tipico && p.tipico <= p.mejor && p.mejor < 5000)) throw new Error(a.id + ' a ' + p.anos + ' años: resultado imposible, no se guarda nada');

// Enseña lo que cambia respecto a lo publicado, para revisarlo antes de subirlo.
let antes = []; try { antes = JSON.parse(await readFile(SALIDA, 'utf8')); } catch { /* primera vez */ }
console.log('100 € descontada la inflación: peor / típico / mejor (entre paréntesis, lo publicado). Datos hasta ' + texto(fin));
for (const a of nuevo) for (const n of [1, 5, 10]) {
  const f = (x) => [x.peor, x.tipico, x.mejor].join(' / '), p = a.plazos[n - 1], v = antes.find((x) => x.id === a.id)?.plazos[n - 1];
  const l = a.largo?.plazos[n - 1];
  console.log(a.id.padEnd(11) + String(n).padStart(2) + ' años  ' + f(p) + (v ? '  (' + f(v) + ')' : '') + '  peor de ' + p.peor_de + ' a ' + p.peor_a + (l ? '; desde ' + a.largo.desde + ': ' + l.peor + ', de ' + l.peor_de + ' a ' + l.peor_a : ''));
}
// Una línea por plazo: así el diff de cada año se puede leer.
await writeFile(SALIDA, JSON.stringify(nuevo, null, 1).replace(/\{\s*("anos"[^}]*?)\s*\}/g, (_, x) => '{' + x.replace(/\s*\n\s*/g, ' ') + '}') + '\n');
