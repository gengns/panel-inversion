// Actualiza data/noticias.json con los canales RSS de data/fuentes.json.
// Uso: node scripts/noticias.mjs [fuentes.json] [noticias.json]
// Sin dependencias; necesita Node 20 o posterior.
import {readFile, writeFile, rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const ruta = (r) => fileURLToPath(new URL('../data/' + r, import.meta.url));
const FUENTES = process.argv[2] || ruta('fuentes.json');
const SALIDA = process.argv[3] || ruta('noticias.json');
const DIAS = 7;
const MAX_POR_FUENTE = 10; // para que un medio muy activo no tape a los demás
const ESPERA_MS = 20000;

// Palabras clave por bloque de la cartera, en minúsculas y sin tildes.
// Se buscan como palabras completas; un * al final admite cualquier terminación.
const BLOQUES = [
  ['Infraestructura de IA', ['ia', 'ai', 'inteligencia artificial', 'artificial intelligence', 'centros de datos', 'centro de datos', 'data center*', 'chip*', 'semiconductor*', 'nvidia', 'micron', 'tsmc', 'asml', 'openai', 'anthropic', 'red electrica', 'redes electricas']],
  ['Emergentes', ['emergentes', 'emerging markets', 'china', 'chino*', 'india', 'brasil', 'mexico', 'argentina', 'taiwan', 'corea', 'hang seng', 'tierras raras']],
  ['Oro', ['oro', 'gold', 'metales preciosos', 'onza*']],
  ['Deuda pública', ['deuda publica', 'bono*', 'prima de riesgo', 'bund', 'treasury', 'treasuries', 'deficit*', 'inflacion', 'inflation', 'ipc']],
  ['Liquidez', ['letras del tesoro', 'tipos de interes', 'interest rate*', 'euribor', 'deposito*', 'bce', 'fed', 'reserva federal', 'fomc', 'federal open market committee', 'monetary policy', 'politica monetaria']],
  ['Bolsa europea', ['ibex*', 'euro stoxx', 'stoxx', 'dax', 'cac 40', 'bolsa espanola', 'bolsa europea', 'bolsas europeas']],
  ['Bolsa mundial', ['wall street', 's&p 500', 'nasdaq', 'dow jones', 'msci', 'bolsa mundial', 'bolsas mundiales', 'aranceles', 'tariff*']],
];

const ENTIDADES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…', ndash: '–', mdash: '—', euro: '€', iquest: '¿', iexcl: '¡', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ'};
const decodifica = (t) => t.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (todo, e) => {
  if (e[0] !== '#') return ENTIDADES[e] ?? todo;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
});
const campo = (xml, nombre) => {
  const m = xml.match(new RegExp('<' + nombre + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + nombre + '>'));
  if (!m) return '';
  const cdata = m[1].match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return (cdata ? cdata[1] : decodifica(m[1])).trim();
};
const sinHtml = (t) => decodifica(t
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<a\b[^>]*>\s*Leer\s*<\/a>/gi, ' ')
  .replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const llano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const PATRONES = BLOQUES.map(([bloque, palabras]) => [bloque, new RegExp('(?<![\\p{L}\\p{N}])(?:' + palabras.map((p) =>
  p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*$/, '\\p{L}*')).join('|') + ')(?![\\p{L}\\p{N}])', 'u')]);
function afecta(texto) {
  const t = llano(texto).replace(/blue chips?/g, '');
  const b = PATRONES.filter(([, re]) => re.test(t)).map(([n]) => n).slice(0, 3);
  return b.join(', ').replace(/, ([^,]*)$/, ' y $1'); // vacío si no encaja en ninguno
}

function urlLimpia(texto, dominio) {
  let u;
  try { u = new URL(texto); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  if (u.hostname !== dominio && u.hostname !== 'www.' + dominio) return null;
  u.hash = '';
  u.pathname = u.pathname.replace(/\/{2,}/g, '/');
  [...u.searchParams.keys()].filter((k) => /^utm_/i.test(k)).forEach((k) => u.searchParams.delete(k));
  return u.href;
}
const diaEnMadrid = (d) => new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'}).format(d);

async function leeCanal({fuente, canal, dominio}, ahora) {
  if (!/^https:\/\//.test(canal)) throw new Error('el canal no es https');
  const r = await fetch(canal, {signal: AbortSignal.timeout(ESPERA_MS), headers: {'User-Agent': 'Mozilla/5.0 (compatible; lector-rss/1.0)'}});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const xml = await r.text();
  if (!/<rss[\s>]|<rdf:RDF[\s>]/i.test(xml)) throw new Error('la respuesta no es RSS');
  const noticias = [];
  for (const [item] of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)) {
    const titular = sinHtml(campo(item, 'title'));
    const url = urlLimpia(campo(item, 'link'), dominio);
    const cuando = new Date(campo(item, 'pubDate') || campo(item, 'dc:date'));
    if (!titular || !url || isNaN(cuando)) continue;
    if (cuando > ahora || ahora - cuando > DIAS * 864e5) continue;
    // La descripción solo sirve para clasificar: no se guarda ni se publica.
    const bloques = afecta(titular + ' ' + sinHtml(campo(item, 'description')));
    if (!bloques) continue;
    noticias.push({
      id: 'n' + createHash('sha256').update(url).digest('hex').slice(0, 10),
      fecha: diaEnMadrid(cuando),
      titular,
      por_que: '',
      afecta: bloques,
      fuente,
      url,
    });
  }
  return noticias;
}

const ahora = new Date();
const fuentes = JSON.parse(await readFile(FUENTES, 'utf8'));
const textoAnterior = await readFile(SALIDA, 'utf8').catch((e) => { if (e.code === 'ENOENT') return '[]'; throw e; });
const anteriores = JSON.parse(textoAnterior);

const resultados = await Promise.allSettled(fuentes.map((f) => leeCanal(f, ahora)));
const nuevas = [];
let fallos = 0;
resultados.forEach((r, i) => {
  const nombre = fuentes[i].fuente + ' (' + fuentes[i].canal + ')';
  if (r.status === 'fulfilled') { console.log('bien   ' + nombre + ': ' + r.value.length + ' de los últimos ' + DIAS + ' días encajan en algún bloque'); nuevas.push(...r.value); }
  else { fallos++; console.warn('FALLO  ' + nombre + ': ' + (r.reason.cause?.code || r.reason.message)); }
});
if (fallos === fuentes.length) {
  console.error('No ha respondido ningún canal: se deja el archivo como estaba.');
  process.exit(1);
}

// Las ya publicadas siguen hasta cumplir los días: así un canal caído no pierde las suyas.
const desde = diaEnMadrid(new Date(ahora - DIAS * 864e5));
const medios = new Set(fuentes.map((f) => f.fuente));
const vigentes = anteriores.filter((n) => n.fecha >= desde && medios.has(n.fuente) && /^https:\/\//.test(n.url));
const orden = (a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id);
const porUrl = new Map();
[...vigentes, ...nuevas].forEach((n) => porUrl.set(n.url, n)); // la versión recién leída sustituye a la guardada
// Tope por medio (se quedan las más recientes) y titulares repetidos, en una sola pasada.
const titulares = new Set(), porFuente = {};
const noticias = [...porUrl.values()]
  .sort(orden)
  .filter((n) => {
    const t = llano(n.titular).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (titulares.has(t) || (porFuente[n.fuente] || 0) >= MAX_POR_FUENTE) return false;
    titulares.add(t); porFuente[n.fuente] = (porFuente[n.fuente] || 0) + 1; return true;
  });

if (!noticias.length) { console.log('No hay noticias recientes: se deja el archivo como estaba.'); process.exit(0); }
const texto = JSON.stringify(noticias, null, 1);
if (texto === textoAnterior.trimEnd()) { console.log('Sin cambios: ' + noticias.length + ' noticias.'); process.exit(0); }
await writeFile(SALIDA + '.tmp', texto);
await rename(SALIDA + '.tmp', SALIDA);
console.log('Escritas ' + noticias.length + ' noticias' + (fallos ? ' (' + fallos + ' canales con fallo)' : '') + '.');
