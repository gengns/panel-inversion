// El oro de «Hoy»: precio medio del día en la Bolsa de Taipéi (TPEx), pasado a dólares por onza con el cambio del Banco Central de Taiwán.
// Los dos son datos abiertos del Gobierno de Taiwán (data.gov.tw, conjuntos 32443 y 7232), que dejan leerlos y publicarlos citando la fuente.
// No se usa el precio de Londres (LBMA): pide una licencia de pago. Lo lee scripts/mercado.mjs; lo comprueba scripts/oro-prueba.mjs.
export const ORO = 'https://www.tpex.org.tw/openapi/v1/tpex_gold_latest', CAMBIO = 'https://cpx.cbc.gov.tw/api/OpenData/FTDOpenData_Day';
const CODIGO = 'AU9901'; // el oro del Banco de Taiwán, el más negociado de los dos
const GRAMOS = 3.75, ONZA = 31.1034768; // cotiza en dólares taiwaneses por 1 qian (3,75 g), de 999,9 milésimas; la onza troy, en gramos
const DIAS = 5; // lo más que puede tener el cambio respecto al precio
const numero = (t) => (/^\d+(\.\d+)?$/.test(String(t ?? '').trim()) ? Number(t) : NaN);
// «1151231» es el 31 de diciembre del año 115 de Taiwán: 2026.
export const fechaTaiwan = (t) => (/^\d{7}$/.test(t || '') ? (Number(t.slice(0, 3)) + 1911) + '-' + t.slice(3, 5) + '-' + t.slice(5) : '');

export function oroEnDolares(oro, cambio) {
  const fila = Array.isArray(oro) && oro.find((x) => x.GoldCode === CODIGO);
  if (!fila || !Array.isArray(cambio)) throw new Error('formato desconocido');
  const fecha = fechaTaiwan(fila.Date), precio = numero(fila['TradingAvg.']);
  if (!fecha || !(precio > 0) || !(numero(fila.TradingTransaction) > 0)) throw new Error('sin operaciones ese día');
  const c = cambio.map((x) => ({fecha: String(x['日期'] || '').replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'), valor: numero(x.NTD_USD)}))
    .filter((x) => x.valor > 0 && x.fecha <= fecha).sort((a, b) => a.fecha.localeCompare(b.fecha)).at(-1);
  if (!c || (Date.parse(fecha) - Date.parse(c.fecha)) / 864e5 > DIAS) throw new Error('falta el cambio de esos días');
  return [{fecha, valor: Math.round((precio / GRAMOS) * ONZA / c.valor * 10) / 10}];
}
export const lee = async (pide) => { const [oro, cambio] = await Promise.all([pide(ORO), pide(CAMBIO)]); return oroEnDolares(JSON.parse(oro), JSON.parse(cambio.replace(/^\uFEFF/, ''))); };
