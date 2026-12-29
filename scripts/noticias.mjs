// Actualiza los titulares de cada idioma con sus canales RSS:
//   español: data/fuentes.json    -> data/noticias.json (7 días) y data/archivo.json (30 días, por temas)
//   inglés:  data/en/fuentes.json -> data/en/noticias.json y data/en/archivo.json
// Apunta la hora de la última lectura de cada idioma en data/lectura.json.
// Uso: node scripts/noticias.mjs [carpeta de datos]
// Sin dependencias; necesita Node 20 o posterior.
import {readFile, writeFile, rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {afecta, sinRepetidos, temas} from './filtro.mjs';
import {diaEnMadrid, motivo, resumen} from './registro.mjs';

const DATOS = process.argv[2] || fileURLToPath(new URL('../data', import.meta.url));
const IDIOMAS = [['es', DATOS], ['en', DATOS + '/en']];
const DIAS = 7;
const DIAS_ARCHIVO = 30;
const MAX_POR_FUENTE = 10; // para que un medio muy activo no tape a los demás
const ESPERA_MS = 20000;
const lineas = []; // resumen final, una por canal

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

// Todos los titulares del canal en los últimos 30 días, sin clasificar.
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
    if (cuando > ahora || ahora - cuando > DIAS_ARCHIVO * 864e5) continue;
    noticias.push({
      id: 'n' + createHash('sha256').update(url).digest('hex').slice(0, 10),
      fecha: diaEnMadrid(cuando),
      titular,
      fuente,
      url,
    });
  }
  return noticias;
}

const leeLista = async (archivo) => JSON.parse(await readFile(archivo, 'utf8').catch((e) => { if (e.code === 'ENOENT') return '[]'; throw e; }));
const orden = (a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id);

// Junta lo guardado con lo recién leído. Lo guardado sigue hasta cumplir los días: así un canal caído no pierde lo suyo.
// `clasifica` devuelve la fila que se guarda, o null si no encaja; lo guardado se vuelve a clasificar, por si ha cambiado el filtro.
function junta(guardadas, leidas, {dias, medios, ahora, clasifica}) {
  const desde = diaEnMadrid(new Date(ahora - dias * 864e5));
  const porUrl = new Map(); // la versión recién leída sustituye a la guardada
  [...guardadas, ...leidas].forEach((n) => { if (n.fecha >= desde && medios.has(n.fuente) && /^https:\/\//.test(n.url)) porUrl.set(n.url, n); });
  return sinRepetidos([...porUrl.values()].map(clasifica).filter(Boolean).sort(orden));
}
async function guarda(archivo, texto) {
  if (texto === await readFile(archivo, 'utf8').catch(() => '')) return false;
  await writeFile(archivo + '.tmp', texto);
  await rename(archivo + '.tmp', archivo);
  return true;
}

// Devuelve cuántos canales han respondido.
async function actualiza(idioma, carpeta, ahora) {
  const fuentes = JSON.parse(await readFile(carpeta + '/fuentes.json', 'utf8'));
  const dedicadas = new Set(fuentes.filter((f) => f.dedicada).map((f) => f.fuente)); // solo hablan de IA: el filtro les pide más
  const di = (t) => console.log('[' + idioma + '] ' + t);

  const resultados = await Promise.allSettled(fuentes.map((f) => leeCanal(f, ahora)));
  const leidas = [];
  let bien = 0;
  resultados.forEach((r, i) => {
    const nombre = fuentes[i].fuente + ' (' + fuentes[i].canal + ')';
    if (r.status === 'fulfilled') { bien++; leidas.push(...r.value); }
    lineas.push({fuente: '[' + idioma + '] ' + nombre, fallo: r.status === 'rejected', detalle: r.status === 'fulfilled' ? r.value.length + ' titulares de los últimos ' + DIAS_ARCHIVO + ' días; ' + r.value.filter((n) => afecta(n.titular, idioma, dedicadas.has(n.fuente))).length + ' encajan en algún bloque y ' + r.value.filter((n) => temas(n.titular, dedicadas.has(n.fuente)).length).length + ' en algún tema' : motivo(r.reason)});
  });
  if (!bien) { di('No ha respondido ningún canal: se dejan los archivos como estaban.'); return 0; }
  const comun = {medios: new Set(fuentes.map((f) => f.fuente)), ahora};

  const porFuente = {}; // tope por medio: se quedan las más recientes
  const noticias = junta(await leeLista(carpeta + '/noticias.json'), leidas, {...comun, dias: DIAS,
    clasifica: ({id, fecha, titular, fuente, url}) => { const bloques = afecta(titular, idioma, dedicadas.has(fuente)); return bloques ? {id, fecha, titular, por_que: '', afecta: bloques, fuente, url} : null; }})
    .filter((n) => (porFuente[n.fuente] = (porFuente[n.fuente] || 0) + 1) <= MAX_POR_FUENTE);
  if (!noticias.length) di('No hay noticias recientes: se deja el archivo como estaba.');
  else di((await guarda(carpeta + '/noticias.json', JSON.stringify(noticias, null, 1)) ? 'Escritas ' : 'Sin cambios: ') + noticias.length + ' noticias.');

  const archivo = junta(await leeLista(carpeta + '/archivo.json'), leidas, {...comun, dias: DIAS_ARCHIVO,
    clasifica: ({id, fecha, titular, fuente, url}) => { const t = temas(titular, dedicadas.has(fuente)); return t.length ? {id, fecha, titular, temas: t, fuente, url} : null; }});
  // Una fila por línea: ocupa menos y en el historial solo cambian las que entran o salen.
  di((await guarda(carpeta + '/archivo.json', '[\n' + archivo.map((n) => JSON.stringify(n)).join(',\n') + '\n]\n') ? 'Escritos ' : 'Sin cambios: ') + archivo.length + ' titulares en el archivo de ' + DIAS_ARCHIVO + ' días.');
  return bien;
}

const ahora = new Date();
const LECTURA = DATOS + '/lectura.json';
const lectura = await readFile(LECTURA, 'utf8').then(JSON.parse).catch(() => ({}));
let respuestas = 0;
for (const [idioma, carpeta] of IDIOMAS) {
  const bien = await actualiza(idioma, carpeta, ahora);
  if (bien) lectura[idioma] = ahora.toISOString().slice(0, 16) + 'Z'; // si no responde ningún canal, no cuenta como lectura
  respuestas += bien;
}
await guarda(LECTURA, JSON.stringify(lectura) + '\n');
await resumen('Noticias', lineas);
// Un idioma sin canales no impide guardar el otro; solo es un error si no responde ninguno.
if (!respuestas) process.exitCode = 1;
