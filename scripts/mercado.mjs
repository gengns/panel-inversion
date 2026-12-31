// Actualiza los datos automáticos de data/mercado.json y data/en/mercado.json con fuentes oficiales.
// Solo cambia valor, fecha y, en la Letra, url. Los datos con modo "manual" no se tocan.
// También escribe data/tension.json, el indicador de tensión de los mercados del BCE (CISS), y data/termometro.json (termometro.mjs) y data/seguimiento.json (seguimiento.mjs) y data/bolsa.json (bolsa.mjs), y añade a data/curva.json los meses que terminan (curva.mjs).
// Cada fuente se lee bien una vez al día como mucho, en la primera ejecución a partir de las 18:00 de España
// (`diaDeMercado`, en registro.mjs). Las que fallan se reintentan en la ejecución siguiente,
// hasta INTENTOS veces al día. La cuenta se guarda en scripts/mercado-estado.json.
// Uso: node scripts/mercado.mjs [carpeta de datos] [archivo de estado]
// Sin dependencias; necesita Node 20 o posterior.
import {readFile, writeFile, rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {diaDeMercado, diaEnMadrid, HORA_MERCADO, motivo, resumen} from './registro.mjs';
import {alarga, textoCurva} from './curva.mjs';
import {junta, SERIES as DE_HISTORIA, texto as textoHistoria} from './historia.mjs';
import {admite, FUENTES, ORDEN} from './termometro.mjs';
import * as seguimiento from './seguimiento.mjs';
import * as bolsa from './bolsa.mjs';
import * as oro from './oro.mjs';

const DATOS = process.argv[2] || fileURLToPath(new URL('../data', import.meta.url));
const ARCHIVOS = [DATOS + '/mercado.json', DATOS + '/en/mercado.json'];
const TENSION = DATOS + '/tension.json';
const TERMOMETRO = DATOS + '/termometro.json', SEGUIMIENTO = DATOS + '/seguimiento.json', BOLSA = DATOS + '/bolsa.json', CURVA = DATOS + '/curva.json', HISTORIA = DATOS + '/termo-historia.json';
const ESTADO = process.argv[3] || fileURLToPath(new URL('mercado-estado.json', import.meta.url));
const INTENTOS = 3; // al día
const AVISO_BOE = 3; // días seguidos sin leer la Letra para preguntar si pasa a manual
const ESPERA_MS = 20000;
const DIAS_BOE = 15; // el BOE publica el resultado unas dos semanas después de la subasta
const PAUSA_BOE_MS = 1000;
const pausa = (ms) => new Promise((sigue) => setTimeout(sigue, ms));
const hoy = diaEnMadrid(new Date());
const jornada = diaDeMercado(new Date()); // antes de las 18:00 sigue contando la de ayer
const anterior = new Date(Date.parse(jornada) - 864e5).toISOString().slice(0, 10);

// Valores admisibles y salto máximo frente al dato guardado: en puntos, o en proporción si es relativo.
const LIMITES = {
  us10y: {min: -2, max: 15, salto: 0.5},
  bund10y: {min: -2, max: 15, salto: 0.5},
  letra12: {min: -2, max: 15, salto: 1},
  brent: {min: 10, max: 250, salto: 0.25, relativo: true},
  oro: {min: 500, max: 20000, salto: 0.15, relativo: true}, // la fuente solo da el último día: un salto mayor no se confirma solo y hay que mirarlo a mano
  eurusd: {min: 0.6, max: 1.8, salto: 0.05, relativo: true},
  usdjpy: {min: 60, max: 300, salto: 0.05, relativo: true},
};
const CONFIRMA = 3; // un salto grande se acepta si la fuente lo mantiene estos días seguidos

const pideArchivo = async (url) => Buffer.from(await (await trae(url)).arrayBuffer());
const pide = async (url, cabeceras) => (await trae(url, cabeceras)).text();
async function trae(url, cabeceras) {
  const r = await fetch(url, {signal: AbortSignal.timeout(ESPERA_MS), headers: {'User-Agent': 'Mozilla/5.0 (compatible; lector-datos/1.0)', ...cabeceras}});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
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
  // De una en una y con pausa. Sin BOE ese día (domingos y algún festivo) responde 404; cualquier otro fallo corta la lectura.
  const leidos = [];
  for (let i = 0; i < DIAS_BOE; i++) {
    if (i) await pausa(PAUSA_BOE_MS);
    const dia = new Date(Date.parse(hoy) - i * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
    try { leidos.push(await pide('https://www.boe.es/datosabiertos/api/boe/sumario/' + dia, {Accept: 'application/json'})); }
    catch (e) { if (e.message !== 'HTTP 404') throw e; }
  }
  if (!leidos.length) throw new Error('ningún sumario en ' + DIAS_BOE + ' días');
  const ids = new Set();
  const busca = (o) => {
    if (!o || typeof o !== 'object') return;
    if (/resultados de las subastas de Letras del Tesoro.*doce meses/i.test(o.titulo || '') && /^BOE-A-\d{4}-\d+$/.test(o.identificador || '')) ids.add(o.identificador);
    Object.values(o).forEach(busca);
  };
  leidos.forEach((t) => busca(JSON.parse(t)));
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const obs = [];
  for (const id of ids) {
    await pausa(PAUSA_BOE_MS);
    const t = (await pide('https://www.boe.es/diario_boe/xml.php?id=' + id)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const f = t.match(/convocadas para el día (\d{1,2}) de ([a-z]+) de (\d{4})/);
    const v = t.match(/Letras del Tesoro a doce meses\.? a\)[\s\S]*?Tipo de interés máximo aceptado: (-?\d+,\d+)/);
    if (!f || !v) throw new Error(id + ': formato desconocido');
    obs.push({fecha: f[3] + '-' + String(MESES.indexOf(f[2]) + 1).padStart(2, '0') + '-' + f[1].padStart(2, '0'), valor: numero(v[1].replace(',', '.')), url: 'https://www.boe.es/diario_boe/txt.php?id=' + id});
  }
  return obs;
}

// Indicador de tensión del BCE (CISS), de 0 a 1. Se pide entera en cada lectura, porque el puesto del último dato depende de todos los demás.
// Se guarda poco: el último dato y el más alto, qué parte de los días fue menor que el último y, para el dibujo, el último dato de cada semana.
const CISS = 'CISS.D.U2.Z0Z.4F.EC.SS_CIN.IDX', CISS_DESDE = '1999-01-01', CISS_CAMBIO = 0.05;
const milesimas = (v) => Math.round(v * 1000) / 1000;
async function tension(guardado) {
  const csv = await pide('https://data-api.ecb.europa.eu/service/data/' + CISS.replace('.', '/') + '?startPeriod=' + CISS_DESDE + '&detail=dataonly&format=csvdata');
  const [cabecera, ...filas] = csv.trim().split(/\r?\n/).map((l) => l.split(','));
  const f = cabecera.indexOf('TIME_PERIOD'), v = cabecera.indexOf('OBS_VALUE');
  if (f < 0 || v < 0) throw new Error('formato desconocido');
  // El BCE da muchos decimales y, en los valores mínimos, notación científica.
  const obs = filas.map((x) => ({fecha: x[f], valor: /^\d+(\.\d+)?(E-?\d+)?$/i.test(x[v] || '') ? Number(x[v]) : NaN})).filter((o) => /^\d{4}-\d\d-\d\d$/.test(o.fecha || '') && o.fecha <= hoy && Number.isFinite(o.valor)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ultimo = obs.at(-1), laborables = ((Date.parse(hoy) - Date.parse(CISS_DESDE)) / 864e5) * (5 / 7);
  if (!ultimo || obs.length < laborables * 0.97) throw noFiable('la serie llega incompleta: ' + obs.length + ' días');
  const raro = obs.find((o) => o.valor < 0 || o.valor > 1);
  if (raro) throw noFiable('valor imposible: ' + raro.valor + ' (' + raro.fecha + ')');
  if (guardado && ultimo.fecha < guardado.fecha) return null;
  // Semanas contadas desde el lunes 28 de diciembre de 1998; cada una lleva el último dato que tenga, o null.
  const lunes = Date.parse('1998-12-28'), semanas = [];
  for (const o of obs) semanas[Math.floor((Date.parse(o.fecha) - lunes) / 6048e5)] = milesimas(o.valor);
  const valores = Array.from(semanas, (x) => x ?? null);
  // Un cambio de método en el BCE movería el pasado entero: eso lo mira una persona antes de publicarlo.
  const cambios = guardado ? guardado.semanas.slice(0, -1).map((x, i) => Math.abs(x - valores[i])).sort((a, b) => a - b) : [];
  if (cambios.length && cambios[Math.floor(cambios.length * 0.9)] > CISS_CAMBIO) throw noFiable('el pasado de la serie ha cambiado: puede haber un método nuevo');
  const alto = obs.reduce((a, b) => (b.valor > a.valor ? b : a));
  return {id: 'ciss', valor: milesimas(ultimo.valor), fecha: ultimo.fecha, desde: obs[0].fecha, dias: obs.length, debajo: milesimas(obs.filter((o) => o.valor < ultimo.valor).length / obs.length), alto: {valor: milesimas(alto.valor), fecha: alto.fecha}, modo: 'auto', fuente: 'BCE', serie: CISS, url: 'https://data.ecb.europa.eu/data/datasets/CISS/' + CISS, lunes: '1998-12-28', semanas: valores};
}
async function leeTension() {
  const viejo = await readFile(TENSION, 'utf8').catch(() => ''), guardado = viejo ? JSON.parse(viejo)[0] : null, antes = guardado ? guardado.valor + ' (' + guardado.fecha + ')' : 'nada';
  try {
    const nuevo = await tension(guardado), texto = nuevo && JSON.stringify([nuevo]) + '\n';
    if (!nuevo || texto === viejo) return {detalle: 'tension sigue en ' + antes, fallo: false};
    await writeFile(TENSION + '.tmp', texto); await rename(TENSION + '.tmp', TENSION);
    return {detalle: 'tension pasa de ' + antes + ' a ' + nuevo.valor + ' (' + nuevo.fecha + ')', fallo: false};
  } catch (e) { return {detalle: 'tension, ' + motivo(e) + '; se conserva ' + antes, fallo: true, motivo: motivo(e)}; }
}

// Termómetro: cada fuente da una o varias lecturas. Si una falla, se conservan las suyas. El archivo se escribe al final, de una vez.
const termoTexto = await readFile(TERMOMETRO, 'utf8').catch(() => ''), termo = Object.fromEntries((termoTexto ? JSON.parse(termoTexto) : []).map((r) => [r.id, r]));
const cuenta = (r) => (r ? r.valor + ' (' + r.fecha + ')' : 'nada');
const curvaTexto = await readFile(CURVA, 'utf8').catch(() => ''), curvas = curvaTexto ? JSON.parse(curvaTexto) : [], mensual = {hasta: Object.fromEntries(curvas.map((z) => [z.zona, z.hasta])), dias: {}};
async function leeTermometro(fuente) {
  try {
    const nuevas = Object.entries(await FUENTES[fuente](pide, hoy, termo, mensual)).map(([id, r]) => [id, admite(id, r, termo[id])]);
    const detalles = nuevas.map(([id, r]) => { const antes = cuenta(termo[id]); if (r) termo[id] = {id, ...r}; return id + (cuenta(termo[id]) === antes ? ' sigue en ' + antes : ' pasa de ' + antes + ' a ' + cuenta(r)); });
    return {detalle: detalles.join(' · '), fallo: false};
  } catch (e) { return {detalle: motivo(e) + '; se conserva lo anterior', fallo: true, motivo: motivo(e)}; }
}
async function guardaTermometro() {
  const texto = JSON.stringify(ORDEN.filter((id) => termo[id]).map((id) => termo[id]), null, 1) + '\n';
  if (texto === termoTexto || !Object.keys(termo).length) return;
  await writeFile(TERMOMETRO + '.tmp', texto); await rename(TERMOMETRO + '.tmp', TERMOMETRO);
  console.log('termometro.json: guardado.');
}

// Seguimiento: igual que el termómetro, cada fuente da varios activos y se conserva lo que falle.
const segTexto = await readFile(SEGUIMIENTO, 'utf8').catch(() => ''), seg = Object.fromEntries((segTexto ? JSON.parse(segTexto) : []).map(({id, ...r}) => [id, r]));
async function leeSeguimiento(fuente) {
  try {
    const nuevas = Object.entries(await seguimiento.FUENTES[fuente](pide, pideArchivo, hoy, seg)).map(([id, r]) => [id, seguimiento.admite(id, r, seg[id], hoy)]);
    const detalles = nuevas.map(([id, r]) => { if (r) seg[id] = r; return id + ', hasta ' + seg[id].fecha; });
    return {detalle: detalles.join(' · ') || 'todavía no puede haber un mes nuevo', fallo: false};
  } catch (e) { return {detalle: motivo(e) + '; se conserva lo anterior', fallo: true, motivo: motivo(e)}; }
}
async function guardaSeguimiento() {
  const texto = seguimiento.textoSeguimiento(seg); if (texto === segTexto || !Object.keys(seg).length) return;
  await writeFile(SEGUIMIENTO + '.tmp', texto); await rename(SEGUIMIENTO + '.tmp', SEGUIMIENTO); console.log('seguimiento.json: guardado.');
}

// El índice de bolsa del Banco Mundial: se relee entero y solo se guarda si hay algún dato distinto y fiable.
async function leeBolsa() {
  try {
    const viejo = await readFile(BOLSA, 'utf8').catch(() => ''), g = Object.fromEntries((viejo ? JSON.parse(viejo) : []).map(({id, ...r}) => [id, r])), nuevo = await bolsa.lee(pide, hoy);
    for (const [id, r] of Object.entries(nuevo)) { const vale = bolsa.admite(id, r, g[id]); if (vale) g[id] = bolsa.junta(g[id], vale); }
    const texto = bolsa.texto(g); if (texto !== viejo) { await writeFile(BOLSA + '.tmp', texto); await rename(BOLSA + '.tmp', BOLSA); console.log('bolsa.json: guardado.'); }
    return {detalle: Object.keys(g).map((id) => id + ', hasta ' + g[id].hasta).join(' · '), fallo: false};
  } catch (e) { return {detalle: motivo(e) + '; se conserva lo anterior', fallo: true, motivo: motivo(e)}; }
}

// La curva de «Histórico»: si un mes nuevo no encaja, se queda como estaba y `cifras.mjs` avisa cuando se haga antigua.
async function guardaCurva() {
  for (const z of curvas) {
    try { const n = mensual.dias[z.zona] ? alarga(z, mensual.dias[z.zona], hoy) : []; if (n.length) console.log('curva.json, ' + z.zona + ': añadido ' + n.join(', ')); }
    catch (e) { console.log('curva.json, ' + z.zona + ': no se añade nada (' + e.message + ')'); }
  }
  const texto = curvas.length ? textoCurva(curvas) : ''; if (texto === curvaTexto) return;
  await writeFile(CURVA + '.tmp', texto); await rename(CURVA + '.tmp', CURVA);
}
// La historia de cada lectura del termómetro: igual, si una serie no encaja se queda como estaba.
async function guardaHistoria() {
  const viejo = await readFile(HISTORIA, 'utf8').catch(() => ''), h = Object.fromEntries((viejo ? JSON.parse(viejo) : []).map((r) => [r.id, r]));
  for (const id of DE_HISTORIA) {
    if (!mensual.meses?.[id]) continue; if (id === 'ipc_usa' && !h[id]) { console.log('termo-historia.json: falta ipc_usa; node scripts/historia.mjs'); continue; } // el BLS solo da los últimos años
    try { h[id] = junta(id, h[id], mensual.meses[id], hoy); } catch (e) { console.log('termo-historia.json, ' + id + ': se queda como estaba (' + e.message + ')'); }
  }
  const texto = textoHistoria(h); if (texto === viejo || !Object.keys(h).length) return;
  await writeFile(HISTORIA + '.tmp', texto); await rename(HISTORIA + '.tmp', HISTORIA); console.log('termo-historia.json: guardado.');
}
const noFiable = (texto) => Object.assign(new Error(texto), {dato: true});
// Devuelve la observación que hay que guardar, o null si no hay nada más reciente. Lanza un error si no es fiable.
function elige(id, obs, guardado) {
  const L = LIMITES[id];
  const validas = obs.filter((o) => Number.isFinite(o.valor) && /^\d{4}-\d\d-\d\d$/.test(o.fecha || '') && o.fecha <= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ultima = validas.at(-1);
  if (!ultima) { if (id === 'letra12' && !obs.length) return null; throw noFiable('la fuente no trae ningún valor'); }
  if (ultima.valor < L.min || ultima.valor > L.max) throw noFiable('valor imposible: ' + ultima.valor);
  if (ultima.fecha < guardado.fecha) return null;
  const cerca = (a, b) => Math.abs(a - b) <= L.salto * (L.relativo ? Math.abs(b) : 1);
  const confirmado = validas.length >= CONFIRMA && validas.slice(-CONFIRMA).every((o) => o.fecha > guardado.fecha && cerca(o.valor, ultima.valor));
  if (!cerca(ultima.valor, guardado.valor) && !confirmado) throw noFiable('salto anómalo: de ' + guardado.valor + ' a ' + ultima.valor + ' (' + ultima.fecha + ')');
  return ultima;
}

// {dia, intentos, leidas: fuentes ya leídas ese día, fallos: {fuente: días seguidos sin leerla}}
const estado = {dia: '', intentos: 0, leidas: [], fallos: {}, ...await readFile(ESTADO, 'utf8').then(JSON.parse).catch(() => ({}))};
if (estado.dia !== jornada) Object.assign(estado, {dia: jornada, intentos: 0, leidas: []});

const textos = await Promise.all(ARCHIVOS.map((a) => readFile(a, 'utf8')));
const tablas = textos.map((t) => JSON.parse(t));
const cambio = {};
const moneda = (m) => (cambio[m] ??= bce(m)); // el dólar sirve para dos datos y se pide una vez
const LECTORES = [
  ['BCE', {eurusd: () => moneda('USD'), usdjpy: () => dolarYen(moneda('USD'), moneda('JPY'))}],
  ['Tesoro de EE. UU.', {us10y: tesoroEeuu}],
  ['Bundesbank', {bund10y: bundesbank}],
  ['EIA', {brent: eia}],
  ['Taiwán, oro', {oro: () => oro.lee(pide)}],
  ['BOE', {letra12: boe}],
  ['BCE, tensión', null, leeTension], // va en su propio archivo
  ...Object.keys(FUENTES).map((f) => [f, null, () => leeTermometro(f)]), // y el termómetro, en el suyo
  ...Object.keys(seguimiento.FUENTES).map((f) => [f, null, () => leeSeguimiento(f)]),
  ['Banco Mundial, bolsa', null, leeBolsa],
];
const pendientes = LECTORES.filter(([fuente]) => !estado.leidas.includes(fuente));
if (!pendientes.length || estado.intentos >= INTENTOS) {
  await resumen(pendientes.length
    ? 'Mercado: saltado, ya van ' + INTENTOS + ' intentos (' + jornada + '); sin leer: ' + pendientes.map(([f]) => f).join(', ')
    : 'Mercado: saltado, ya está leída la del ' + jornada + '; la siguiente, a partir de las ' + HORA_MERCADO + ':00', []);
  process.exit();
}
estado.intentos++;
let bien = 0;
const lineas = await Promise.all(pendientes.map(async ([fuente, datos, aparte]) => {
  if (!datos) return {fuente, ...await aparte()};
  let fallo = false, causa = '';
  const detalles = await Promise.all(Object.entries(datos).map(async ([id, lee]) => {
    const filas = tablas.map((t) => t.find((x) => x.id === id));
    if (filas.some((f) => f?.modo !== 'auto')) return id + ' es manual, no se lee';
    const antes = filas[0].valor + ' (' + filas[0].fecha + ')';
    try {
      const nueva = elige(id, await lee(), filas[0]);
      bien++;
      if (!nueva || (nueva.fecha === filas[0].fecha && nueva.valor === filas[0].valor)) return id + ' sigue en ' + antes;
      filas.forEach((f) => Object.assign(f, nueva));
      return id + ' pasa de ' + antes + ' a ' + nueva.valor + ' (' + nueva.fecha + ')';
    } catch (e) {
      fallo = true;
      causa ||= motivo(e);
      return id + ', ' + motivo(e) + '; se conserva ' + antes;
    }
  }));
  return {fuente, detalle: detalles.join(' · '), fallo, motivo: causa};
}));
await guardaTermometro(); await guardaSeguimiento(); await guardaCurva(); await guardaHistoria();
const nuevos = tablas.map((t) => JSON.stringify(t, null, 1) + '\n');
if (!pendientes.some(([, datos]) => datos)) { /* solo faltaban las que van en su propio archivo */ }
else if (!bien) console.log('mercado.json: no ha servido ninguna fuente; se deja como estaba.');
else if (nuevos.every((t, i) => t === textos[i])) console.log('mercado.json: sin cambios.');
else {
  for (const [i, a] of ARCHIVOS.entries()) await writeFile(a + '.tmp', nuevos[i]);
  for (const a of ARCHIVOS) await rename(a + '.tmp', a);
  console.log('mercado.json: guardado.');
}

for (const l of lineas) {
  if (!l.fallo) { estado.leidas.push(l.fuente); delete estado.fallos[l.fuente]; continue; }
  let dias = estado.fallos[l.fuente] || [];
  if (dias.at(-1) < anterior) dias = []; // un día sin fallo, o sin ninguna lectura, corta la cuenta
  if (!dias.includes(jornada)) dias.push(jornada);
  estado.fallos[l.fuente] = dias;
  // El día en curso no cuenta como fallido mientras queden intentos.
  const seguidos = dias.filter((d) => d < jornada || estado.intentos >= INTENTOS).length;
  if (seguidos) l.detalle += '; días seguidos sin leerla: ' + seguidos;
  if (l.fuente === 'BOE' && seguidos >= AVISO_BOE) l.detalle += '. Pregunta al propietario si la Letra pasa a manual';
}
await writeFile(ESTADO, JSON.stringify(estado, null, 1) + '\n');
const fallidas = lineas.filter((l) => l.fallo);
const intento = ' (' + jornada + ', intento ' + estado.intentos + ' de ' + INTENTOS + ')';
await resumen(fallidas.length ? 'Mercado: falló ' + fallidas.map((l) => l.fuente + ', ' + l.motivo).join('; ') + intento : 'Mercado: leído' + intento, lineas);
if (!estado.leidas.length) process.exitCode = 1;
