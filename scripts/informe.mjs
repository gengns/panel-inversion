// Valida y publica «Informe del día» (data/informes.json). No escribe nada por su cuenta: parte de un borrador.
//   node scripts/informe.mjs comprueba [borrador]              dice qué falla en el borrador (por defecto, borrador/informe.json)
//   node scripts/informe.mjs publica --alias=ALIAS [borrador]  lo añade como revisado por una persona, tras su «vale»
//   node scripts/informe.mjs publica --sin-revisar [borrador]  lo añade como automático, de una tarea programada; ningún workflow lo usa todavía
//   node scripts/informe.mjs publica --sin-revisar --alias=automático [borrador]  igual, pero lanzado a mano y sin que nadie lo revise
//   node scripts/informe.mjs sin-lector                         el lector de páginas no está: apunta «Hoy no se ha podido generar el informe», sin borrador
// Si está revisado o no lo decide quien ejecuta este script, nunca el borrador: un borrador que lo diga se rechaza.
import {readFile, writeFile, rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {diaEnMadrid} from './registro.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const PUBLICADOS = raiz + 'data/informes.json', BORRADOR = raiz + 'borrador/informe.json';
const IDIOMAS = ['es', 'en'], DIAS = 30, MAX_PUNTOS = 5, DIAS_OPINION = 7, MAX_BYTES = 60000;
const MAX = {titular: 140, hecho: 700, lectura: 700, dice: 500, interes: 400, fuente: 80};
const ALIAS = /^[\p{L}\d][\p{L}\d ._-]{0,18}[\p{L}\d]$/u;
// Alias de un informe sin revisar que no viene de una tarea programada. Uno revisado no puede llevarlo.
const AUTOMATICO = 'automático';
// Único lector de páginas admitido. El borrador declara con cuál se ha leído (`notas.lector`) y con otro se rechaza. El script no puede ver
// si es verdad: impide publicar por descuido lo leído con curl, un navegador u otro agente, no a quien lo declare en falso.
export const LECTOR = 'WebFetch';
// Lo que puede llevar un informe en `incidencia`: que no se pudo generar, o que se leyó con otro lector. Esto último solo pasó una vez y no se admite en otra fecha.
const SIN_GENERAR = 'sin_generar', OTRO_LECTOR = 'otro_lector', FECHA_OTRO_LECTOR = '2026-12-30';
// Grupos de las personas que se siguen; «otro», quien no está en la lista. Su texto está en `informe.grupo.*` de i18n/.
export const GRUPOS = ['industria', 'analista', 'esceptico', 'divulgador', 'otro'];
const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Frases de compra o venta. Es una red de seguridad, no un juez: lo que no está aquí puede seguir siendo una recomendación.
const CONSEJOS = {
  es: [
    /(?<!\p{L})(?:hay que|conviene|toca|deber[ií]as?|deber[ií]an|deber[ií]amos|deb[eo]s?|deben|merece la pena|vale la pena|es hora de|recom\p{L}+) (?:\p{L}+ )?(?:comprar|vender|invertir|acumular|deshacerse|sobreponderar|infraponderar|(?:entrar|salir|reducir|aumentar|subir|bajar) (?:en bolsa|de bolsa|(?:la |el |su |tu )?(?:exposici[oó]n|peso|posici[oó]n)))/iu,
    /(?<!\p{L})(?:buen|mal|mejor|peor|gran) momento (?:para|de) (?:comprar|vender|invertir|entrar|salir)/iu,
    /(?<!\p{L})(?:oportunidad|señal|recomendaci[oó]n) de (?:compra|venta|inversi[oó]n)/iu,
    /(?<!\p{L})(?:compra|compre|compren|comprad|vende|venda|vendan|vended|invierte|invierta|inviertan|aprovecha|aproveche) (?:ya|ahora|antes de que|cuanto antes)(?!\p{L})/iu,
    /(?<!\p{L})(?:te|le|les|os) (?:recomendamos|recomiendo|aconsejamos|aconsejo)(?!\p{L})/iu,
  ],
  en: [
    /\b(?:you|investors|we|they|one) (?:should|must|ought to|need to) (?:\w+ )?(?:buy|sell|invest|accumulate|overweight|underweight|get (?:in|out)|(?:reduce|increase|cut|raise) (?:your |their )?(?:exposure|weight|position))\b/i,
    /\b(?:good|bad|great|best|worst|right) (?:time|moment) to (?:buy|sell|invest|get (?:in|out))\b/i,
    /\b(?:buying opportunity|(?:buy|sell) (?:signal|recommendation|now|before|today))\b/i,
    /\b(?:we|i) (?:recommend|advise|suggest)\b/i,
    /\brecommend(?:s|ed)? (?:buying|selling|investing)\b/i,
  ],
};

const dia = (fecha, dias) => new Date(Date.parse(fecha + 'T00:00:00Z') + dias * 864e5).toISOString().slice(0, 10);
const esFecha = (f) => typeof f === 'string' && ES_FECHA.test(f) && !isNaN(Date.parse(f + 'T00:00:00Z')) && dia(f, 0) === f;
const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const llano = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const lee = async (r) => JSON.parse(await readFile(r, 'utf8'));

function host(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (typeof url !== 'string' || url.length > 500 || !/^https:\/\//.test(url) || /\s/.test(url) || u.username || u.password || u.port || !/^(?:[a-z\d-]+\.)+[a-z]{2,}$/.test(u.hostname)) return null;
  return u.hostname.replace(/^www\./, '');
}

// Fallos de los puntos de un informe. `codigos` son los activos y escenarios que existen y las personas que se siguen.
// Ya publicado, cada opinión lleva además su `grupo` y su `nota` fija (o null): los pone este script, nunca el borrador.
function fallosPuntos(puntos, fecha, codigos, publicado) {
  const fallos = [], mal = (donde, t) => fallos.push(donde + ': ' + t);
  // Solo los campos conocidos, y todos: lo que sobre no se publica ni se calla.
  const campos = (x, lista, donde) => {
    if (!esObjeto(x)) { mal(donde, 'debe ser un objeto'); return false; }
    for (const k of lista) if (!(k in x)) mal(donde, 'falta ' + k);
    for (const k of Object.keys(x)) if (!lista.includes(k)) mal(donde, 'sobra ' + k);
    return lista.every((k) => k in x);
  };
  const texto = (t, max, donde, idioma, opcional) => {
    if (typeof t !== 'string') { mal(donde, 'debe ser un texto'); return; }
    if (!t) { if (!opcional) mal(donde, 'está vacío'); return; }
    if (t !== t.trim() || t.length > max) mal(donde, 'tiene espacios sobrantes o más de ' + max + ' letras');
    if (/[<>{}\p{C}]/u.test(t)) mal(donde, 'lleva caracteres que no se admiten (<, >, llaves o invisibles)');
    if (/https?:|www\./i.test(t)) mal(donde, 'lleva un enlace: van en fuentes');
    for (const re of CONSEJOS[idioma]) { const m = t.match(re); if (m) mal(donde, 'parece una recomendación: «' + m[0] + '»'); }
  };
  if (!Array.isArray(puntos) || puntos.length > MAX_PUNTOS) return ['puntos: debe ser una lista de 0 a ' + MAX_PUNTOS];
  const margen = new Date(fecha + 'T00:00:00Z').getUTCDay() === 1 ? 3 : 1; // los lunes, 72 horas
  puntos.forEach((p, i) => {
    const d = 'punto ' + (i + 1);
    if (!campos(p, ['fecha', 'activos', 'escenarios', 'fuentes', 'opiniones', ...IDIOMAS], d)) return;
    if (!Array.isArray(p.fuentes) || !Array.isArray(p.opiniones) || p.fuentes.length > 6 || p.opiniones.length > 3) { mal(d, 'fuentes (hasta 6) y opiniones (hasta 3) deben ser listas'); return; }
    if (!IDIOMAS.every((l) => campos(p[l], ['titular', 'hecho', 'lectura'], d + ', ' + l))) return;
    // Sin hecho propio, el punto recoge solo lo que opina alguien: ni hecho ni fuentes, y al menos una opinión.
    const soloOpinion = IDIOMAS.every((l) => p[l].hecho === '') && p.opiniones.length > 0;
    for (const l of IDIOMAS) {
      texto(p[l].titular, MAX.titular, d + ', ' + l + '.titular', l);
      texto(p[l].hecho, MAX.hecho, d + ', ' + l + '.hecho', l, soloOpinion);
      texto(p[l].lectura, MAX.lectura, d + ', ' + l + '.lectura', l);
    }
    const dias = soloOpinion ? DIAS_OPINION : margen;
    if (!esFecha(p.fecha) || p.fecha > fecha || p.fecha < dia(fecha, -dias)) mal(d, 'la fecha del hecho debe estar en los últimos ' + dias + ' días antes del informe');
    for (const [k, lista] of [['activos', codigos.activos], ['escenarios', codigos.escenarios]]) {
      if (!Array.isArray(p[k]) || new Set(p[k]).size !== p[k].length) { mal(d, k + ' debe ser una lista sin repetidos'); continue; }
      p[k].filter((x) => !lista.includes(x)).forEach((x) => mal(d, k + ': no existe ' + x));
    }
    if (![p.activos, p.escenarios].flat().length) mal(d, 'no toca ningún activo ni escenario del panel');
    const sitios = new Set();
    p.fuentes.forEach((f, j) => {
      const df = d + ', fuente ' + (j + 1);
      if (!campos(f, ['url', 'primaria', ...IDIOMAS], df)) return;
      for (const l of IDIOMAS) texto(f[l], MAX.fuente, df + ', ' + l, l);
      if (typeof f.primaria !== 'boolean') mal(df, 'primaria debe ser true o false');
      if (host(f.url)) sitios.add(host(f.url)); else mal(df, 'el enlace no es un https normal');
    });
    if (soloOpinion ? p.fuentes.length : !p.fuentes.some((f) => f && f.primaria === true) && sitios.size < 2) mal(d, soloOpinion ? 'sin hecho no lleva fuentes: el enlace va en la opinión' : 'hace falta una fuente primaria o dos medios distintos');
    p.opiniones.forEach((o, j) => {
      const dop = d + ', opinión ' + (j + 1);
      if (!campos(o, ['quien', 'fecha', 'url', ...(publicado ? ['grupo', 'nota'] : []), ...IDIOMAS], dop)) return;
      if (publicado) {
        if (!GRUPOS.includes(o.grupo)) mal(dop, 'no existe el grupo ' + o.grupo);
        if (o.nota !== null && !(IDIOMAS.every((l) => o.nota?.[l]) && o.nota.fuentes?.length && o.nota.fuentes.every((f) => host(f.url) && f.es && f.en))) mal(dop, 'la nota fija necesita los dos idiomas y sus fuentes');
      }
      texto(o.quien, MAX.fuente, dop + ', quien', 'es');
      if (!esFecha(o.fecha) || o.fecha > fecha || o.fecha < dia(fecha, -DIAS_OPINION)) mal(dop, 'debe ser de los últimos ' + DIAS_OPINION + ' días');
      if (!host(o.url)) mal(dop, 'el enlace no es un https normal');
      for (const l of IDIOMAS) if (campos(o[l], ['dice', 'fuente', 'interes'], dop + ', ' + l)) for (const k of ['dice', 'fuente', 'interes']) texto(o[l][k], MAX[k], dop + ', ' + l + '.' + k, l);
    });
    // Quien está en la lista va con su nombre exacto, para que salgan su grupo, su interés y su nota. A quien tiene nota fija solo se le cita como opinión.
    const textos = llano(JSON.stringify([IDIOMAS.map((l) => p[l]), p.opiniones.map((o) => IDIOMAS.map((l) => [o?.[l]?.dice, o?.[l]?.fuente]))]));
    for (const x of codigos.personas || []) {
      const apellido = llano(x.nombre).split(' ').at(-1), suyas = p.opiniones.filter((o) => o?.quien === x.nombre);
      p.opiniones.filter((o) => o && o.quien !== x.nombre && llano(o.quien).includes(llano(x.nombre))).forEach((o) => mal(d, 'opinión de ' + o.quien + ': el nombre debe ser «' + x.nombre + '», como en personas.json'));
      if (x.nota && !suyas.length && textos.includes(apellido)) mal(d, 'cita a ' + x.nombre + ' fuera de sus opiniones: ponlo como opinión, para que lleve su nota fija');
      if (publicado && x.nota && suyas.some((o) => !o.nota)) mal(d, 'a la opinión de ' + x.nombre + ' le falta su nota fija');
    }
  });
  return fallos;
}

export async function codigosDelPanel() {
  const [a, e] = await Promise.all(['activos', 'escenarios'].map((n) => lee(raiz + 'data/' + n + '.json')));
  const personas = (await lee(raiz + '.claude/skills/informe/personas.json')).map((x) => ({nombre: x.nombre, grupo: x.grupo, interes: x.interes, nota: x.nota || null}));
  return {activos: a.map((x) => x.id), escenarios: e.map((x) => x.id), personas};
}

const grupoDe = (quien, codigos) => (codigos.personas || []).find((x) => x.nombre === quien)?.grupo || 'otro';

export function fallosBorrador(b, codigos) {
  if (!esObjeto(b)) return ['el borrador debe ser un objeto'];
  const sobran = Object.keys(b).filter((k) => !['fecha', 'puntos', 'notas'].includes(k)).map((k) => 'sobra ' + k + (/revisad|alias/.test(k) ? ': eso lo pone quien publica, no el borrador' : ''));
  if (!esFecha(b.fecha)) return [...sobran, 'falta la fecha del informe'];
  const n = b.notas, notas = esObjeto(n) && Object.keys(n).sort().join() === 'descartado,grupos,instrucciones,lector' && typeof n.lector === 'string' && [n.descartado, n.instrucciones, n.grupos].every((l) => Array.isArray(l) && l.every((x) => typeof x === 'string'));
  // El posible interés de las personas de la lista va tal como está escrito allí; detrás se puede añadir más.
  const callados = (Array.isArray(b.puntos) ? b.puntos : []).flatMap((p) => p?.opiniones || []).flatMap((o) => (codigos.personas || []).filter((x) => x.nombre === o?.quien).flatMap((x) => IDIOMAS.filter((l) => !String(o[l]?.interes).startsWith(x.interes[l])).map((l) => 'opinión de ' + x.nombre + ', ' + l + '.interes: debe empezar como en personas.json')));
  // Si se han encontrado opiniones de varios grupos, el informe no recoge solo las de uno. Las de fuera de la lista («otro») no cuentan.
  const citados = [...new Set((Array.isArray(b.puntos) ? b.puntos : []).flatMap((p) => Array.isArray(p?.opiniones) ? p.opiniones : []).map((o) => grupoDe(o?.quien, codigos)))].filter((g) => g !== 'otro');
  const grupos = !notas ? [] : [
    ...n.grupos.filter((g) => !GRUPOS.includes(g) || g === 'otro').map((g) => 'notas.grupos: no existe ' + g),
    ...citados.filter((g) => !n.grupos.includes(g)).map((g) => 'notas.grupos: falta ' + g + ', que sale en el informe'),
    ...(citados.length === 1 && new Set(n.grupos).size > 1 ? ['opiniones: hay de varios grupos (' + n.grupos.join(', ') + ') y el informe recoge solo las de ' + citados[0]] : []),
  ];
  const lector = notas && n.lector !== LECTOR ? ['notas.lector: las páginas se leen solo con ' + LECTOR + '. Si no está disponible no hay informe: usa «informe.mjs sin-lector» o no publiques nada'] : [];
  return [...sobran, ...callados, ...grupos, ...lector, ...(notas ? [] : ['notas: necesita descartado, instrucciones y grupos, tres listas de textos, y lector']), ...fallosPuntos(b.puntos, b.fecha, codigos)];
}

const esAlias = (a) => ALIAS.test(a) && llano(a) !== llano(AUTOMATICO);

export function fallosPublicados(lista, codigos) {
  if (!Array.isArray(lista)) return ['debe ser una lista'];
  return lista.flatMap((r, i) => {
    if (!esObjeto(r) || Object.keys(r).filter((k) => k !== 'incidencia').sort().join() !== 'alias,fecha,puntos,revisado' || !esFecha(r.fecha)) return ['informe ' + (i + 1) + ': necesita fecha, revisado, alias y puntos, y como mucho incidencia'];
    const f = fallosPuntos(r.puntos, r.fecha, codigos, true);
    if (typeof r.revisado !== 'boolean') f.push('revisado debe ser true o false');
    if (r.revisado ? !esAlias(r.alias) : !['', AUTOMATICO].includes(r.alias)) f.push(r.revisado ? 'un informe revisado lleva el alias de quien lo revisó' : 'un informe sin revisar va sin alias o con «' + AUTOMATICO + '»');
    if ('incidencia' in r) {
      if (![SIN_GENERAR, OTRO_LECTOR].includes(r.incidencia)) f.push('no existe la incidencia ' + r.incidencia);
      if (r.incidencia === SIN_GENERAR && (r.puntos.length || r.revisado)) f.push('un informe que no se pudo generar va sin puntos y sin revisar');
      if (r.incidencia === OTRO_LECTOR && (r.fecha !== FECHA_OTRO_LECTOR || r.revisado)) f.push('las páginas se leen solo con ' + LECTOR);
    } else if (r.fecha === FECHA_OTRO_LECTOR && !r.revisado) f.push('le falta la nota de que se generó sin el lector previsto');
    if (i && lista[i - 1].fecha <= r.fecha) f.push('debe haber uno por día, del más nuevo al más viejo');
    return f.map((t) => r.fecha + ', ' + t);
  });
}

// Lista con el borrador ya dentro. Lanza un error si no se puede publicar.
export function anade(lista, borrador, {alias = '', revisado, hoy}, codigos) {
  const fallos = fallosBorrador(borrador, codigos);
  if (fallos.length) throw new Error(fallos.join('\n'));
  if (revisado && !esAlias(alias)) throw new Error('falta el alias, o no es válido: de 2 a 20 letras, números, espacios, puntos o guiones, y nunca «' + AUTOMATICO + '»');
  if (!revisado && !['', AUTOMATICO].includes(alias)) throw new Error('un informe sin revisar no lleva el alias de nadie');
  if (borrador.fecha !== hoy && !(revisado && borrador.fecha === dia(hoy, -1))) throw new Error('el borrador es del ' + borrador.fecha + ' y hoy es ' + hoy);
  if (!revisado) {
    if (lista.some((r) => r.fecha === borrador.fecha && r.incidencia !== SIN_GENERAR)) throw new Error('ya hay un informe de ese día: uno automático no sustituye a ninguno');
    if (borrador.notas.instrucciones.length) throw new Error('alguna página traía instrucciones para la IA: tiene que revisarlo una persona');
  }
  const puntos = borrador.puntos.map((p) => ({...p, opiniones: p.opiniones.map((o) => ({...o, grupo: grupoDe(o.quien, codigos), nota: (codigos.personas || []).find((x) => x.nombre === o.quien)?.nota || null}))}));
  const nueva = [{fecha: borrador.fecha, revisado, alias, puntos}, ...lista.filter((r) => r.fecha !== borrador.fecha && r.fecha >= dia(hoy, -DIAS))];
  return nueva.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

// Lista con la línea de que hoy no se ha podido generar. No sustituye a un informe.
export function anadeSinGenerar(lista, hoy) {
  if (lista.some((r) => r.fecha === hoy)) throw new Error('ya hay un informe de ese día');
  return [{fecha: hoy, revisado: false, alias: AUTOMATICO, puntos: [], incidencia: SIN_GENERAR}, ...lista.filter((r) => r.fecha >= dia(hoy, -DIAS))].sort((a, b) => b.fecha.localeCompare(a.fecha));
}

async function guarda(nueva, codigos) {
  const fallos = fallosPublicados(nueva, codigos);
  if (fallos.length) throw new Error(fallos.join('\n'));
  await writeFile(PUBLICADOS + '.tmp', JSON.stringify(nueva, null, 1) + '\n');
  await rename(PUBLICADOS + '.tmp', PUBLICADOS);
  console.log('data/informes.json: ' + nueva.length + ' informes; el último, del ' + nueva[0].fecha + '.');
}

async function leeBorrador(archivo) {
  const t = await readFile(archivo, 'utf8');
  if (Buffer.byteLength(t) > MAX_BYTES) throw new Error('el borrador pesa demasiado');
  return JSON.parse(t);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [orden, ...resto] = process.argv.slice(2), opciones = resto.filter((x) => x.startsWith('--')), archivo = resto.find((x) => !x.startsWith('--')) || BORRADOR;
  try {
    const codigos = await codigosDelPanel();
    if (orden === 'comprueba' && !opciones.length) {
      const b = await leeBorrador(archivo), fallos = fallosBorrador(b, codigos);
      if (fallos.length) throw new Error(fallos.join('\n'));
      console.log('Borrador correcto: ' + b.fecha + ', ' + b.puntos.length + ' puntos, ' + b.notas.descartado.length + ' descartes y ' + b.notas.instrucciones.length + ' páginas con instrucciones.');
    } else if (orden === 'publica' && opciones.length && opciones.every((x) => x === '--sin-revisar' || x.startsWith('--alias=')) && new Set(opciones.map((x) => x.slice(0, 7))).size === opciones.length) {
      const revisado = !opciones.includes('--sin-revisar'), alias = (opciones.find((x) => x.startsWith('--alias=')) || '').slice(8).trim();
      await guarda(anade(await lee(PUBLICADOS), await leeBorrador(archivo), {revisado, alias, hoy: diaEnMadrid(new Date())}, codigos), codigos);
    } else if (orden === 'sin-lector' && !resto.length) {
      await guarda(anadeSinGenerar(await lee(PUBLICADOS), diaEnMadrid(new Date())), codigos);
    } else throw new Error('Uso: informe.mjs comprueba [borrador] | publica --alias=ALIAS [borrador] | publica --sin-revisar [--alias=automático] [borrador] | sin-lector');
  } catch (e) { console.error(e.message); process.exit(1); }
}
