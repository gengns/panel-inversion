// Escribe data/curva.json: la media de cada mes de la curva de tipos (10 años menos 3 meses), para la banda de «Histórico».
// Se pasa a mano, una vez al año: node scripts/curva.mjs. Entre medias, la lectura diaria (mercado.mjs) añade con `alarga` cada mes que termina. Las recesiones (data/recesiones.json) también se revisan a mano.
//   EE. UU.: Junta de la Reserva Federal, vía FRED (GS10 y TB3MS), hasta 1989; Tesoro de EE. UU., media de sus datos diarios, desde 1990.
//   Zona euro: BCE, curva de la deuda pública con nota AAA, media de sus datos diarios, desde septiembre de 2004.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const DOS = (v) => Math.round(v * 100) / 100, TESORO_DESDE = 1990;
// TB3MS viene «al descuento» (sobre lo que se cobra al final y con años de 360 días). Se pasa a rentabilidad, como la publica el Tesoro: sin esto, la curva sale más alta de lo que era.
export const aRentabilidad = (d) => (365 * d) / (360 - 0.91 * d);
// Media por meses de datos diarios {fecha, valor}.
export function mensual(dias) {
  const m = new Map();
  for (const {fecha, valor} of dias) { if (!Number.isFinite(valor)) continue; const k = fecha.slice(0, 7); if (!m.has(k)) m.set(k, []); m.get(k).push(valor); }
  return new Map([...m].map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]));
}
// Meses seguidos desde el primero hasta `fin`: si falta uno, se para, y no se inventa.
export function seguidos(m, desde, fin) {
  const out = [];
  for (let n = +desde.slice(0, 4) * 12 + +desde.slice(5) - 1; ; n++) {
    const k = Math.floor(n / 12) + '-' + String((n % 12) + 1).padStart(2, '0'); if (k > fin) return out;
    if (!Number.isFinite(m.get(k))) throw new Error('falta ' + k); out.push(DOS(m.get(k)));
  }
}
const sigue = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)).toISOString().slice(0, 7);
// Añade a una zona los meses ya terminados, con los mismos datos diarios y la misma media que el resto de la serie. Devuelve los que ha añadido.
// Un mes ha terminado cuando la fuente ya trae algún día del siguiente. Si el último mes guardado no sale igual con los datos de hoy, el empalme no es limpio y no se toca nada.
export function alarga(z, dias, hoy) {
  const validos = dias.filter((d) => Number.isFinite(d.valor) && d.fecha <= hoy), m = mensual(validos), ultimo = [...m.keys()].sort().at(-1), nuevos = [];
  for (let k = sigue(z.hasta); ultimo && k < ultimo; k = sigue(k)) nuevos.push(k);
  if (!nuevos.length) return [];
  if (!m.has(z.hasta) || Math.abs(m.get(z.hasta) - z.valores.at(-1)) > 0.011) throw new Error('el empalme no encaja en ' + z.hasta);
  const v = nuevos.map((k) => { const n = validos.filter((d) => d.fecha.startsWith(k)).length; if (n < 15) throw new Error(k + ' trae solo ' + n + ' días'); return DOS(m.get(k)); });
  if ([z.valores.at(-1), ...v].some((x, i, a) => Math.abs(x) > 10 || (i && Math.abs(x - a[i - 1]) > 3))) throw new Error('salto imposible');
  z.valores.push(...v); z.hasta = z.fuentes.at(-1).hasta = nuevos.at(-1); z.leido = hoy;
  return nuevos;
}
export const textoCurva = (zonas) => '[\n' + zonas.map(({valores, ...z}) => JSON.stringify(z, null, 1).slice(0, -2) + ',\n "valores": ' + JSON.stringify(valores) + '\n}').join(',\n') + '\n]\n';
async function baja(url) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, {headers: {'User-Agent': 'curva/1.0'}, signal: AbortSignal.timeout(40000)}); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); }
    catch (e) { if (i === 3) throw new Error(url + ': ' + e.message); }
  }
}
const fred = async (id) => new Map((await baja('https://fred.stlouisfed.org/graph/fredgraph.csv?id=' + id)).trim().split(/\r?\n/).slice(1).map((l) => l.split(',')).filter((f) => f[1] && f[1] !== '.').map((f) => [f[0].slice(0, 7), +f[1]]));
async function tesoro(ano) {
  const xml = await baja('https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=' + ano);
  const dias = [...xml.matchAll(/<m:properties>[\s\S]*?<\/m:properties>/g)].map(([e]) => { const c = (k) => (e.match('<d:' + k + '[^>]*>([^<]*)<') || [])[1], n = (t) => (t ? +t : NaN); return {fecha: (c('NEW_DATE') || '').slice(0, 10), valor: n(c('BC_10YEAR')) - n(c('BC_3MONTH'))}; });
  if (!dias.length) throw new Error('Tesoro, ' + ano + ': sin datos');
  return dias;
}
async function bce() {
  const [cab, ...f] = (await baja('https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y+SR_3M?format=csvdata&detail=dataonly')).trim().split(/\r?\n/).map((l) => l.split(','));
  const k = cab.indexOf('KEY'), t = cab.indexOf('TIME_PERIOD'), v = cab.indexOf('OBS_VALUE'), largo = new Map(), corto = new Map();
  for (const x of f) (x[k].endsWith('SR_10Y') ? largo : corto).set(x[t], +x[v]);
  return [...largo].filter(([d]) => corto.has(d)).map(([d, y]) => ({fecha: d, valor: y - corto.get(d)}));
}
async function escribe() {
  const hoy = new Date().toISOString().slice(0, 10), pasado = new Date(Date.UTC(+hoy.slice(0, 4), +hoy.slice(5, 7) - 1, 0)).toISOString().slice(0, 7); // el último mes completo
  const anos = Array.from({length: +pasado.slice(0, 4) - TESORO_DESDE + 1}, (_, i) => TESORO_DESDE + i), dias = [];
  for (let i = 0; i < anos.length; i += 6) dias.push(...(await Promise.all(anos.slice(i, i + 6).map(tesoro))).flat());
  const [g, t, euro] = await Promise.all([fred('GS10'), fred('TB3MS'), bce()]), usa = mensual(dias);
  for (const [m, v] of g) if (m < TESORO_DESDE + '-01' && t.has(m)) usa.set(m, v - aRentabilidad(t.get(m)));
  // Las dos fuentes tienen que contar lo mismo donde se solapan.
  const saltos = [...g].filter(([m]) => m >= '1990-01' && usa.has(m) && t.has(m)).map(([m, v]) => Math.abs(v - aRentabilidad(t.get(m)) - usa.get(m))), media = saltos.reduce((a, b) => a + b, 0) / saltos.length;
  console.log('Reserva Federal y Tesoro desde 1990: diferencia media ' + media.toFixed(3) + ', máxima ' + Math.max(...saltos).toFixed(3) + ' puntos'); if (!(media < 0.1)) throw new Error('las dos fuentes de EE. UU. no encajan');
  const zonas = [
    {zona: 'usa', desde: '1953-04', hasta: pasado, leido: hoy, fuentes: [
      {id: 'fed', fuente: 'Board of Governors of the Federal Reserve System (US), H.15, via FRED (GS10, TB3MS)', url: 'https://fred.stlouisfed.org/series/TB3MS', desde: '1953-04', hasta: '1989-12'},
      {id: 'tesoro', fuente: 'U.S. Department of the Treasury, Daily Treasury Par Yield Curve Rates', url: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve&field_tdr_date_value=' + pasado.slice(0, 4), desde: '1990-01', hasta: pasado}], valores: seguidos(usa, '1953-04', pasado)},
    {zona: 'euro', desde: '2004-09', hasta: pasado, leido: hoy, fuentes: [{id: 'bce', fuente: 'European Central Bank, euro area yield curve (AAA)', url: 'https://data.ecb.europa.eu/data/datasets/YC/YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y', desde: '2004-09', hasta: pasado}], valores: seguidos(mensual(euro), '2004-09', pasado)},
  ];
  writeFileSync(new URL('../data/curva.json', import.meta.url), textoCurva(zonas));
  console.log(zonas.map((z) => z.zona + ': ' + z.valores.length + ' meses').join(' · '));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await escribe();
