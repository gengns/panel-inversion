// Comprueba el cálculo del oro de Taipéi, sin conexión. Uso: node scripts/oro-prueba.mjs
import {readFile} from 'node:fs/promises';
import {fechaTaiwan, oroEnDolares} from './oro.mjs';
let bien = 0; const mal = [], ve = (que, si) => { if (si) bien++; else mal.push(que); };
const falla = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
// Lo publicado el 31 dic 2026.
const oro = (x) => [{GoldCode: 'AU9902', Date: '1151231', 'TradingAvg.': '14133.8', TradingTransaction: '48'}, {GoldCode: 'AU9901', Date: '1151231', 'TradingAvg.': '14158.6', TradingTransaction: '297', ...x}];
const cambio = [{'日期': '20261230', NTD_USD: '33.05'}, {'日期': '20261231', NTD_USD: '33.088'}];
ve('la fecha de Taiwán', fechaTaiwan('1151231') === '2026-12-31' && fechaTaiwan('') === '' && fechaTaiwan('20261231') === '');
const r = oroEnDolares(oro(), cambio)[0]; ve('31 dic 2026: 3.549,2 $', r.fecha === '2026-12-31' && r.valor === 3549.2);
ve('usa el cambio de su día, no uno posterior', oroEnDolares(oro({Date: '1151230'}), cambio)[0].valor === 3553.3);
ve('sin cambio de ese día, el anterior', oroEnDolares(oro({Date: '1160102'}), cambio)[0].valor === 3549.2);
ve('sin cambio reciente, falla', /cambio/.test(falla(() => oroEnDolares(oro({Date: '1160115'}), cambio))));
ve('sin operaciones, falla', /operaciones/.test(falla(() => oroEnDolares(oro({TradingTransaction: '0'}), cambio))) && /operaciones/.test(falla(() => oroEnDolares(oro({'TradingAvg.': '-'}), cambio))));
ve('otro formato, falla', /formato/.test(falla(() => oroEnDolares({}, cambio))) && /formato/.test(falla(() => oroEnDolares([], cambio))));
// La licencia deja de valer si falta su atribución: la fuente, el año, el nombre de cada conjunto, la frase y el enlace.
for (const a of ['mercado', 'en/mercado']) {
  const o = JSON.parse(await readFile(new URL('../data/' + a + '.json', import.meta.url), 'utf8')).find((x) => x.id === 'oro');
  ve(a + ': con las dos fuentes y su licencia', o.modo === 'auto' && o.fuentes?.map((f) => f.url).join() === 'https://data.gov.tw/dataset/32443,https://data.gov.tw/dataset/7232' && o.licencia?.url === 'https://data.gov.tw/license' && /Open Government Data License/.test(o.licencia.texto));
}
if (mal.length) { mal.forEach((m) => console.error('FALLO  ' + m)); process.exit(1); }
console.log('Oro de Taipéi: ' + bien + ' casos correctos.');
