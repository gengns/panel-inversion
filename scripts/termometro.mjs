// Lee data/termometro.json: curva de tipos, dinero (M1 y M3), tipos oficiales e inflación, de EE. UU. y de la zona euro. Lo usa mercado.mjs.
// Solo fuentes públicas y sin clave. Aquí no hay textos: la página calcula lo que dice cada lectura a partir de estos números.
// Las funciones que calculan van aparte de las que piden, para probarlas sin red (termometro-prueba.mjs).
import {anual, finDeMes, real} from './historia.mjs';
export const mal = (texto) => Object.assign(new Error(texto), {dato: true});
const num = (t) => (/^-?\d+(\.\d+)?(E-?\d+)?$/i.test(String(t ?? '').trim()) ? Number(t) : NaN);
const red = (v, n = 2) => Number(v.toFixed(n)) + 0; // + 0: sin «-0»
const BCE = 'https://data-api.ecb.europa.eu/service/data/', FICHA = 'https://data.ecb.europa.eu/data/datasets/';
const ordena = (obs) => obs.filter((o) => Number.isFinite(o.valor)).sort((a, b) => a.fecha.localeCompare(b.fecha));

// Límites de cada valor: fuera de ellos, no se publica.
export const LIMITES = {curva_usa: [-6, 8], curva_euro: [-6, 8], m1: [-30, 40], m3: [-30, 40], tipo_bce: [-2, 20], tipo_fed: [-1, 25], ipc_euro: [-5, 25], ipc_usa: [-5, 25]};

// Curva: tipo a 10 años menos tipo a 3 meses, redondeado como lo publica la fuente. Guarda el último día invertida (menos de 0) y el último sin invertir.
export function curva(obs, antes) {
  const o = ordena(obs.map((x) => ({fecha: x.fecha, valor: red(x.largo - x.corto)}))), u = o.at(-1);
  if (!u) throw mal('la fuente no trae ningún valor');
  const ultima = (si) => o.filter((x) => si === x.valor < 0).at(-1)?.fecha;
  return {valor: u.valor, fecha: u.fecha, invertida: ultima(true) || antes?.invertida || null, positiva: ultima(false) || antes?.positiva || null};
}
// Tipo oficial: el último, desde cuándo, y cuántos cambios lleva en el mismo sentido desde el último contrario, con la fecha del primero. Entre medias puede haber reuniones sin cambio.
export function tipo(obs) {
  const o = ordena(obs), u = o.at(-1), cambios = [];
  if (!u) throw mal('la fuente no trae ningún valor');
  o.forEach((x, i) => { if (i && x.valor !== o[i - 1].valor) cambios.push({fecha: x.fecha, sentido: Math.sign(x.valor - o[i - 1].valor)}); });
  const c = cambios.at(-1); if (!c) throw mal('la serie no trae ningún cambio');
  let n = 1; while (cambios.at(-1 - n)?.sentido === c.sentido) n++;
  return {valor: u.valor, fecha: u.fecha, desde: c.fecha, sentido: c.sentido, cambios: n, primero: cambios.at(-n).fecha};
}
// El tipo que estaba en vigor seis meses antes: con él, la página dice si hoy están «subiendo» o «bajando» según las reglas de la tabla por activo.
export function haceSeis(obs, hoy) {
  const d = new Date(hoy + 'T00:00:00Z'), dia = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 6); d.setUTCDate(Math.min(dia, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return ordena(obs).filter((x) => x.fecha <= d.toISOString().slice(0, 10)).at(-1)?.valor ?? null;
}
// Fecha de la última reunión que dejó el tipo como estaba. Un cambio entra en vigor pocos días después de decidirse (`plazo`).
// Si la última reunión es tan reciente que el cambio podría no haber entrado aún, no se sabe: null.
export function sinCambio(reuniones, obs, plazo, hoy) {
  const o = ordena(obs), dias = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5, cambios = o.filter((x, i) => i && x.valor !== o[i - 1].valor).map((x) => x.fecha);
  const r = [...new Set(reuniones)].filter((f) => f <= hoy).sort(), cambia = (f) => cambios.some((c) => dias(f, c) >= 0 && dias(f, c) <= plazo);
  if (!r.length || (!cambia(r.at(-1)) && dias(r.at(-1), hoy) <= plazo)) return null;
  return r.filter((f) => !cambia(f)).at(-1) || null;
}
// Dinero: crecimiento en 12 meses menos inflación del mismo mes. El mes es el último que tienen los dos.
export function dinero(obs, precios) {
  const p = new Map(ordena(precios).map((x) => [x.fecha, x.valor])), u = ordena(obs).filter((x) => p.has(x.fecha)).at(-1);
  if (!u) throw mal('no hay ningún mes con dinero y precios');
  return {valor: red(u.valor - p.get(u.fecha)), fecha: u.fecha, nominal: red(u.valor), inflacion: p.get(u.fecha)};
}
// Inflación en 12 meses a partir de un índice. Si falta el mes o el mismo mes del año anterior, no se rellena: vale el último que se pueda calcular.
export function interanual(indice) {
  const m = new Map(ordena(indice).map((x) => [x.fecha, x.valor])), hace = (f) => f.slice(0, 4) - 1 + f.slice(4);
  const u = [...m.keys()].filter((f) => m.has(hace(f))).at(-1);
  if (!u) throw mal('no hay dos años seguidos del índice');
  return {valor: red((m.get(u) / m.get(hace(u)) - 1) * 100, 1), fecha: u, indice: m.get(u), indice_antes: m.get(hace(u))};
}

// Una lectura nueva solo entra si es posible y no es más antigua que la guardada.
export function admite(id, nueva, antes) {
  const [min, max] = LIMITES[id];
  if (!(nueva.valor >= min && nueva.valor <= max)) throw mal(id + ', valor imposible: ' + nueva.valor);
  return antes && nueva.fecha < antes.fecha ? null : nueva;
}

const csv = (texto) => {
  const [cab, ...filas] = texto.trim().split(/\r?\n/).map((l) => l.split(',')), f = cab.indexOf('TIME_PERIOD'), v = cab.indexOf('OBS_VALUE');
  if (f < 0 || v < 0) throw new Error('formato desconocido');
  return filas.map((x) => ({serie: x[0], fecha: x[f], valor: num(x[v])}));
};
const SERIES = {largo: 'YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y', corto: 'YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_3M', m1: 'BSI.M.U2.Y.V.M10.X.I.U2.2300.Z01.A', m3: 'BSI.M.U2.Y.V.M30.X.I.U2.2300.Z01.A', tipo: 'FM.D.U2.EUR.4F.KR.DFR.LEV'};
const pideBce = async (pide, serie, resto) => csv(await pide(BCE + serie.replace('.', '/') + '?detail=dataonly&format=csvdata' + resto));

// Desde el mes anterior o, si a la curva de «Histórico» le faltan meses, desde el último que tiene (`desde`).
async function tesoro(pide, hoy, desde) {
  const atras = desde ? (+hoy.slice(0, 4) - desde.slice(0, 4)) * 12 + +hoy.slice(5, 7) - +desde.slice(5, 7) : 1, meses = Array.from({length: Math.min(12, Math.max(1, atras)) + 1}, (_, i) => i).reverse();
  const mes = (n) => { const d = new Date(hoy + 'T00:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7).replace('-', ''); };
  const xml = await Promise.all(meses.map((n) => pide('https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=' + mes(n))));
  return [...xml.join('').matchAll(/<m:properties>[\s\S]*?<\/m:properties>/g)].map(([e]) => { const c = (k) => (e.match('<d:' + k + '[^>]*>([^<]*)<') || [])[1]; return {fecha: (c('NEW_DATE') || '').slice(0, 10), largo: num(c('BC_10YEAR')), corto: num(c('BC_3MONTH'))}; });
}
async function curvaEuro(pide) {
  const [l, c] = await Promise.all([SERIES.largo, SERIES.corto].map((s) => pideBce(pide, s, '&startPeriod=2004-09-06'))), corto = new Map(c.map((x) => [x.fecha, x.valor]));
  return l.map((x) => ({fecha: x.fecha, largo: x.valor, corto: corto.get(x.fecha)}));
}
async function eurostat(pide) {
  const [cab, fila] = (await pide('https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/data/prc_hicp_minr/M.RCH_A.TOTAL.EA?format=TSV')).trim().split(/\r?\n/).map((l) => l.split('\t'));
  if (!fila || fila.length !== cab.length) throw new Error('formato desconocido');
  // Una letra detrás del número es una marca: «e» y «p» son una estimación o un dato provisional.
  return cab.slice(1).map((f, i) => { const [v, marca = ''] = fila[i + 1].trim().split(' '); return {fecha: f.trim(), valor: num(v), provisional: /[ep]/.test(marca)}; });
}
// Página de la Reserva Federal con todos los cambios desde 2003: un título por año y una fila por cambio. Es el tipo vigente el día en que se lee.
const MESES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function cambiosFed(html, hoy) {
  const obs = html.split(/<h4>(?=\d{4}<\/h4>)/).slice(1).flatMap((t) => [...t.matchAll(/<tr>\s*<td[^>]*>([A-Z][a-z]+) (\d{1,2})[^<]*(?:<a[^>]*>[^<]*<\/a>)?\s*<\/td>\s*<td[^>]*>[^<]*<\/td>\s*<td[^>]*>[^<]*<\/td>\s*<td[^>]*>\s*(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*<\/td>/g)].map((m) => ({fecha: t.slice(0, 4) + '-' + String(MESES.indexOf(m[1]) + 1).padStart(2, '0') + '-' + m[2].padStart(2, '0'), valor: num(m[3]), alto: num(m[4] ?? m[3])}))).filter((x) => x.fecha <= hoy);
  if (obs.length < 45) throw new Error('formato desconocido: ' + obs.length + ' cambios');
  const u = ordena(obs).at(-1);
  if (!(u.alto >= u.valor && u.alto - u.valor <= 1)) throw mal('banda imposible: ' + u.valor + '-' + u.alto);
  return {...tipo(obs), fecha: hoy, alto: u.alto, obs: obs};
}
// Las reuniones: del BCE, sus notas «Monetary policy decisions» de este año y el anterior; de la Fed, los comunicados de su calendario.
export const reunionesBce = (html) => [...html.matchAll(/<dt isoDate="(\d{4}-\d\d-\d\d)">(?:(?!<dt)[\s\S])*?\/ecb\.mp\d{6}~[^>]*>\s*Monetary policy decisions\s*</g)].map((m) => m[1]);
export const reunionesFed = (html) => [...html.matchAll(/\/newsevents\/pressreleases\/monetary(\d{4})(\d\d)(\d\d)a\.htm/g)].map((m) => m.slice(1).join('-'));
// Son un añadido: si no se pueden leer, la tarjeta no da esa fecha y el tipo se publica igual.
async function ultimaSinCambio(quien, lee, obs, plazo, hoy) {
  try { const r = await lee(); if (!r.length) throw new Error('formato desconocido'); return sinCambio(r, obs, plazo, hoy); }
  catch (e) { console.log('termometro.json: sin las reuniones de ' + quien + ' (' + e.message + ')'); return null; }
}
const decisionesBce = async (pide, hoy) => {
  const ano = +hoy.slice(0, 4), una = (a) => pide('https://www.ecb.europa.eu/press/govcdec/mopo/' + a + '/html/index_include.en.html');
  // En enero, la lista del año nuevo puede no existir todavía.
  return (await Promise.all([una(ano - 1), una(ano).catch((e) => { if (e.message === 'HTTP 404') return ''; throw e; })])).flatMap(reunionesBce);
};
async function bls(pide) {
  const r = JSON.parse(await pide('https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0'));
  if (r.status !== 'REQUEST_SUCCEEDED') throw new Error('sin respuesta válida: ' + (r.message || []).join(' ').slice(0, 80));
  return r.Results.series[0].data.filter((x) => /^M(0\d|1[0-2])$/.test(x.period)).map((x) => ({fecha: x.year + '-' + x.period.slice(1), valor: num(x.value)}));
}

// De cada fuente, qué lecturas da: {id: datos}. `antes` son las guardadas, por id.
// En `mensual.dias` deja los datos diarios de cada curva, para la de «Histórico» (curva.mjs); `mensual.hasta` es el último mes que tiene.
const apunta = (mensual, zona, dias) => { mensual.dias[zona] = dias.map((d) => ({fecha: d.fecha, valor: d.largo - d.corto})); return dias; };
// Lo mismo en `mensual.meses`, con el valor de cada mes, para data/termo-historia.json (historia.mjs).
const meses = (mensual, series) => { if (mensual) mensual.meses = {...mensual.meses, ...series}; };
export const FUENTES = {
  'Tesoro de EE. UU., curva': async (pide, hoy, antes, mensual = {hasta: {}, dias: {}}) => ({curva_usa: {...curva(apunta(mensual, 'usa', await tesoro(pide, hoy, mensual.hasta.usa)), antes.curva_usa), modo: 'auto', calculo: true, fuente: 'tesoro', url: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve&field_tdr_date_value=' + hoy.slice(0, 4)}}),
  'BCE, termómetro': async (pide, hoy, antes, mensual = {hasta: {}, dias: {}}) => {
    const [c, t, m1, m3, p] = await Promise.all([curvaEuro(pide), pideBce(pide, SERIES.tipo, ''), pideBce(pide, SERIES.m1, '&startPeriod=1997-01'), pideBce(pide, SERIES.m3, '&startPeriod=1997-01'), eurostat(pide)]);
    const tipos = t.filter((x) => x.fecha <= hoy);
    meses(mensual, {m1: real(m1, p), m3: real(m3, p), tipo_bce: finDeMes(tipos, hoy)});
    const m = (id, o) => ({...dinero(o, p), modo: 'auto', calculo: true, fuente: 'bce_eurostat', url: FICHA + 'BSI/' + SERIES[id]});
    return {
      curva_euro: {...curva(apunta(mensual, 'euro', c), antes.curva_euro), modo: 'auto', calculo: true, fuente: 'bce', url: FICHA + 'YC/' + SERIES.largo},
      m1: m('m1', m1), m3: m('m3', m3),
      tipo_bce: {...tipo(tipos), hace6: haceSeis(tipos, hoy), sin_cambio: await ultimaSinCambio('el BCE', () => decisionesBce(pide, hoy), tipos, 7, hoy), modo: 'auto', fuente: 'bce', url: FICHA + 'FM/' + SERIES.tipo},
    };
  },
  'Reserva Federal': async (pide, hoy, antes, mensual) => { const url = 'https://www.federalreserve.gov/monetarypolicy/openmarket.htm'; const {obs, ...t} = cambiosFed(await pide(url), hoy); meses(mensual, {tipo_fed: finDeMes(obs, hoy)}); return {tipo_fed: {...t, hace6: haceSeis(obs, hoy), sin_cambio: await ultimaSinCambio('la Fed', async () => reunionesFed(await pide('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm')), obs, 2, hoy), modo: 'auto', fuente: 'fed', url: url}}; },
  'Eurostat, inflación': async (pide, hoy, antes, mensual) => { const o = ordena(await eurostat(pide)), u = o.at(-1); meses(mensual, {ipc_euro: o}); if (!u) throw mal('la fuente no trae ningún valor'); return {ipc_euro: {valor: u.valor, fecha: u.fecha, provisional: u.provisional, modo: 'auto', fuente: 'eurostat', url: 'https://ec.europa.eu/eurostat/databrowser/product/view/prc_hicp_minr'}}; },
  // Las condiciones del BLS piden decir qué día se leyó el dato: es el de la primera lectura de cada mes nuevo.
  'BLS, inflación': async (pide, hoy, antes, mensual) => { const o = await bls(pide); meses(mensual, {ipc_usa: anual(o)}); const i = interanual(o), a = antes.ipc_usa; return {ipc_usa: {...i, leido: a && a.fecha === i.fecha && a.indice === i.indice ? a.leido : hoy, modo: 'auto', calculo: true, fuente: 'bls', url: 'https://data.bls.gov/timeseries/CUUR0000SA0'}}; },
};
export const ORDEN = Object.keys(LIMITES);
