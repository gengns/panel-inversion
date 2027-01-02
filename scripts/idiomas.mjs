// Comprueba que todo texto está en español y en inglés. Falla (salida 1) si falta algo.
// Uso: node scripts/idiomas.mjs
import {readFile, readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {NOMBRES_BLOQUES} from './filtro.mjs';
import {codigosDelPanel, fallosPublicados, GRUPOS as GRUPOS_INFORME} from './informe.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const lee = (r) => readFile(raiz + r, 'utf8');
const json = async (r) => { try { return JSON.parse(await lee(r)); } catch (e) { mal(r + ': ' + (e.code === 'ENOENT' ? 'no existe' : e.message)); return null; } };
const fallos = [];
const mal = (t) => fallos.push(t);

// Campos que son códigos internos o datos, no texto: deben ser idénticos en los dos idiomas.
const COMUNES = new Set(['id', 'url', 'bloque_id', 'escenario_id', 'tipo', 'clave', 'fiabilidad', 'perfil', 'postura', 'direccion', 'medida', 'modo', 'grupo', 'icono', 'mes', 'breve']);
const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;
// Códigos cuyo texto se busca con una clave formada en el código: T('tipo.' + r.tipo), etc.
const CON_CLAVE = {calendario: {tipo: 'tipo.', fiabilidad: 'fiabilidad.'}, expertos: {postura: 'postura.'}, mercado: {modo: 'modo.'}, reparto: {perfil: 'perfil.'}, activos: {grupo: 'grupo.'}, supuestos: {escenario_id: 'esc.'}, escenarios: {id: 'esc.'}};

const es = await json('i18n/es.json') || {}, en = await json('i18n/en.json') || {};
const html = await lee('index.html'), app = await lee('app.js'), motor = await lee('motor.js');

// 1. Mismas claves, ninguna vacía y con los mismos huecos {…}.
const huecos = (t) => [...new Set(String(t).match(/\{\w+\}/g) || [])].sort().join(' ');
for (const k of new Set([...Object.keys(es), ...Object.keys(en)])) {
  if (!(k in es)) mal('i18n/es.json: falta la clave ' + k);
  else if (!(k in en)) mal('i18n/en.json: falta la clave ' + k);
  else if (!es[k] || !en[k]) mal('i18n: la clave ' + k + ' está vacía');
  else if (huecos(es[k]) !== huecos(en[k])) mal('i18n: la clave ' + k + ' no tiene los mismos huecos: ' + huecos(es[k]) + ' / ' + huecos(en[k]));
}

// 2. Las claves que usan la página y el código existen.
const usadas = new Set();
for (const m of html.matchAll(/data-i18n(?:-aria|-placeholder)?="([^"]+)"/g)) usadas.add(m[1]);
for (const m of (app + motor).matchAll(/\b[Tt]\(([^;\n]*)/g)) for (const c of m[1].matchAll(/'([a-z0-9_]+(?:\.[a-z0-9_]+)*)'(?!\s*\+)/g)) if (c[1].includes('.')) usadas.add(c[1]);
// Las notas que cambian con «Descontar la inflación» tienen dos versiones.
for (const m of html.matchAll(/data-nota="([^"]+)"/g)) usadas.add(m[1] + '.hoy').add(m[1] + '.sin');
for (const k of usadas) if (!(k in es)) mal('la página usa la clave ' + k + ', que no está en i18n/');

// Cada formato de número que pide index.html existe en F (app.js); si no, la cifra sale sin signo ni unidad.
const formatos = (app.match(/const F = \{([\s\S]*?)\n\};/) || [])[1] || '';
for (const f of new Set([...html.matchAll(/data-fmt="([^"]+)"/g)].map((m) => m[1]))) if (!new RegExp('(^|[\\s{,])' + f + ':').test(formatos)) mal('index.html usa el formato ' + f + ', que no está en F (app.js)');

// 3. index.html y app.js no llevan texto escrito a fuego.
const suelto = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, '\n').split('\n').map((l) => l.trim()).filter((l) => /\p{L}/u.test(l));
suelto.forEach((l) => mal('index.html: texto sin clave: ' + l.slice(0, 60)));
for (const m of html.matchAll(/\s(aria-label|placeholder|title|alt)="[^"]*\p{L}[^"]*"/gu)) mal('index.html: atributo sin clave:' + m[0].slice(0, 60));
app.split('\n').forEach((l, i) => {
  const codigo = l.replace(/^\s*\/\/.*$/, '');
  for (const m of codigo.matchAll(/'((?:[^'\\]|\\.)*)'/g)) if (/[áéíóúñü¿¡«»]/i.test(m[1])) mal('app.js:' + (i + 1) + ': texto sin clave: ' + m[1].slice(0, 60));
});

// 4. Cada archivo de datos con texto tiene su versión inglesa: mismos ids, campos y números.
const lista = (n) => JSON.parse((motor.match(new RegExp('var ' + n + ' = (\\[[^\\]]*\\])')) || [])[1] || '[]');
const compartidos = lista('COMPARTIDOS');
const mercado = await json('data/mercado.json') || [];
for (const x of mercado) if (!Number.isFinite(x.valor) || !x.fuente || !ES_FECHA.test(x.fecha) || !/^https:\/\//.test(x.url)) mal('data/mercado.json, ' + x.id + ': falta el valor, la fuente, la fecha o el enlace https');
// Cada activo del catálogo tiene sus rentabilidades en todos los escenarios, y nadie usa un activo que no existe.
const activos = await json('data/activos.json') || [], supuestos = await json('data/supuestos.json') || [], reparto = await json('data/reparto.json') || [];
const escenarios = [...new Set(supuestos.map((x) => x.escenario_id))], ids = activos.map((x) => x.id);
const iconos = await json('data/iconos.json') || [];
for (const x of iconos) if (!/^[MmLlHhVvCcSsAaZz\d .-]+$/.test(x.trazo)) mal('data/iconos.json, ' + x.id + ': el trazo solo admite un dibujo SVG de líneas (atributo d de <path>)');
// Las cartas de activo llevan una ilustración de 120 × 72: la suya o la de su grupo.
const ilustraciones = await json('data/ilustraciones.json') || [];
for (const x of ilustraciones) if (!/^[MmLlHhVvCcSsAaZz\d .-]+$/.test(x.trazo)) mal('data/ilustraciones.json, ' + x.id + ': el trazo solo admite un dibujo SVG de líneas (atributo d de <path>)');
for (const g of ['seguro', 'bolsa', 'apuestas', 'propio']) if (!ilustraciones.some((x) => x.id === g)) mal('data/ilustraciones.json: falta la ilustración del grupo ' + g);
if (!iconos.some((x) => x.id === 'generico')) mal('data/iconos.json: falta el icono generico');
for (const x of activos) {
  if (x.icono && !iconos.some((i) => i.id === x.icono)) mal('data/activos.json, ' + x.id + ': el icono ' + x.icono + ' no está en data/iconos.json');
  if (!/^[a-z0-9_]+$/.test(x.id) || x.id.startsWith('propio_') || ids.indexOf(x.id) !== ids.lastIndexOf(x.id)) mal('data/activos.json, ' + x.id + ': el id debe ser único y llevar solo minúsculas sin tilde, números y _');
  for (const e of escenarios) {
    const filas = supuestos.filter((r) => r.bloque_id === x.id && r.escenario_id === e);
    if (filas.length !== 1 || !['a2027', 'a2028', 'a2029', 'a2030', 'a2031', 'largo'].every((c) => Number.isFinite(filas[0][c]) && filas[0][c] > -100)) mal('data/supuestos.json: ' + x.id + ' necesita una fila con sus seis rentabilidades en ' + e);
  }
}
const inflacion = await json('data/escenarios.json') || [];
for (const e of new Set([...escenarios, ...inflacion.map((x) => x.id)])) {
  const filas = inflacion.filter((x) => x.id === e);
  if (!escenarios.includes(e) || filas.length !== 1 || !['a2027', 'a2028', 'a2029', 'a2030', 'a2031', 'largo'].every((c) => Number.isFinite(filas[0][c]) && filas[0][c] > -100)) mal('data/escenarios.json: ' + e + ' necesita una fila con su inflación de cada año, y nada más');
}
for (const x of inflacion) if (!ES_FECHA.test(x.cambio)) mal('data/escenarios.json, ' + x.id + ': falta `cambio`, la fecha del último cambio de sus supuestos');
// «Desde tu última visita» reconoce los titulares por el nombre que les pone el filtro.
const bloquesTitular = JSON.parse(((app.match(/const BLOQUES_TITULAR = (\[[^\]]*\])/) || [])[1] || '[]').replace(/'/g, '"'));
for (const [l, t] of [['es', es], ['en', en]]) if (bloquesTitular.map((b) => t['noticias.bloque.' + b]).sort().join() !== NOMBRES_BLOQUES.map((n) => n[l]).sort().join()) mal('i18n/' + l + '.json: noticias.bloque.* no coincide con BLOQUES (scripts/filtro.mjs)');
for (const b of bloquesTitular) if (!ids.includes(b)) mal('app.js: BLOQUES_TITULAR lleva ' + b + ', que no está en data/activos.json');
// Modo partida: un titular por escenario para cada uno de los cinco primeros años y otro para los siguientes.
for (const e of escenarios) for (const n of [1, 2, 3, 4, 5, 'largo']) if (!(`juego.tit.${e}.${n}` in es)) mal('falta el titular juego.tit.' + e + '.' + n);
for (const q of ['igual', 'cambiar', 'inicial']) if (!('juego.nota.' + q in es)) mal('falta el texto juego.nota.' + q);
for (const r of supuestos) if (!ids.includes(r.bloque_id)) mal('data/supuestos.json, ' + r.id + ': ' + r.bloque_id + ' no está en data/activos.json');
for (const r of reparto) if (!ids.includes(r.id.split('-')[1])) mal('data/reparto.json, ' + r.id + ': ese activo no está en data/activos.json');
// El histórico: fuente, fecha y los diez plazos de cada activo, siempre de peor a mejor.
for (const x of await json('data/historico.json') || []) {
  if (!ids.includes(x.id)) mal('data/historico.json, ' + x.id + ': no está en data/activos.json');
  if (!x.fuente || !ES_FECHA.test(x.fecha) || !/^https:\/\//.test(x.url)) mal('data/historico.json, ' + x.id + ': falta la fuente, la fecha o el enlace https');
  for (let n = 1; n <= 10; n++) {
    const p = (x.plazos || []).find((y) => y.anos === n), l = x.largo && x.largo.plazos.find((y) => y.anos === n);
    // Con la inflación descontada y, en los campos `sin_`, sin descontar.
    if (!p || !['', 'sin_'].every((c) => p[c + 'peor'] <= p[c + 'tipico'] && p[c + 'tipico'] <= p[c + 'mejor'] && (!x.largo || (l && l[c + 'peor'] <= p[c + 'peor'])))) mal('data/historico.json, ' + x.id + ': falta el plazo de ' + n + ' años o no cuadra');
  }
}
// El gráfico: cada serie y cada país con su nombre, su fuente y su fecha; JST, además, con su cita y su licencia.
const datado = (x, donde) => { if (!x.fuente || !ES_FECHA.test(x.fecha) || !/^https:\/\//.test(x.url)) mal(donde + ': falta la fuente, la fecha o el enlace https'); };
for (const s of await json('data/series.json') || []) {
  datado(s, 'data/series.json, ' + s.id);
  if (s.familia !== 'ajuste') for (const k of ['serie.' + s.id, 'familia.' + s.familia]) if (!(k in es)) mal('data/series.json, ' + s.id + ': falta el texto ' + k);
}
const jst = await json('data/jst.json') || {paises: []};
datado(jst, 'data/jst.json');
if (!jst.cita || jst.licencia !== 'CC BY-NC-SA 4.0' || !/^https:\/\//.test(jst.licencia_url)) mal('data/jst.json: falta la cita o la licencia CC BY-NC-SA 4.0');
// Cada serie del gráfico tiene su color en los dos temas: `--serie-*`, en base.css. La bolsa y la deuda de un país comparten el suyo.
const estilos = await lee('base.css');
for (const id of [...(await json('data/series.json') || []).filter((s) => s.familia !== 'ajuste').map((s) => s.id), ...jst.paises.map((p) => p.pais)]) {
  if (estilos.split('--serie-' + id.toLowerCase() + ':').length !== 3) mal('base.css: falta el color --serie-' + id.toLowerCase() + ' en uno de los dos temas');
}
for (const p of jst.paises) if (!('pais.' + p.pais in es)) mal('data/jst.json: falta el texto pais.' + p.pais);
// Las correlaciones: entre −1 y 1, todos los pares y cada activo con sus textos.
const cor = await json('data/correlaciones.json') || {};
if (!ES_FECHA.test(cor.fecha) || !(cor.fuentes || []).length) mal('data/correlaciones.json: falta la fecha o las fuentes');
for (const v of ['mensual', 'anual']) {
  const c = cor[v] || {activos: [], pares: []}, n = c.activos.length;
  if (!n || c.pares.length !== (n * (n - 1)) / 2) mal('data/correlaciones.json, ' + v + ': faltan pares');
  for (const p of c.pares) if (![p.r, ...p.movil].every((x) => Number.isFinite(x) && Math.abs(x) <= 1) || !p.movil.length) mal('data/correlaciones.json, ' + p.a + ' y ' + p.b + ': números fuera de −1 a 1');
  for (const id of c.activos) for (const q of ['nom', 'sube', 'tiende']) if (!('cor.' + q + '.' + id.split('_')[0] in es)) mal('data/correlaciones.json: falta el texto cor.' + q + '.' + id.split('_')[0]);
}
for (const e of await json('data/episodios.json') || []) if (!/^\d{4}-\d{2}$/.test(e.mes) || !/^https:\/\//.test(e.url)) mal('data/episodios.json, ' + e.id + ': falta el mes o el enlace https');
for (const n of lista('DATOS')) {
  const a = await json('data/' + n + '.json');
  if (!a) continue;
  for (const [campo, prefijo] of Object.entries(CON_CLAVE[n] || {})) for (const x of a) if (!(prefijo + x[campo] in es)) mal('data/' + n + '.json, ' + x.id + ': falta el texto ' + prefijo + x[campo]);
  if (compartidos.includes(n)) continue;
  const b = await json('data/en/' + n + '.json');
  if (!b || n === 'noticias') continue; // los titulares salen de fuentes distintas en cada idioma
  if (a.map((x) => x.id).join() !== b.map((x) => x.id).join()) { mal('data/en/' + n + '.json: no tiene los mismos ids, o no en el mismo orden'); continue; }
  a.forEach((x, i) => {
    const y = b[i], donde = 'data/en/' + n + '.json, ' + x.id;
    if (Object.keys(x).join() !== Object.keys(y).join()) { mal(donde + ': no tiene los mismos campos'); return; }
    for (const c of Object.keys(x)) {
      const igual = typeof x[c] !== 'string' || COMUNES.has(c) || ES_FECHA.test(x[c]);
      if (igual ? JSON.stringify(x[c]) !== JSON.stringify(y[c]) : typeof y[c] !== 'string' || !x[c] !== !y[c]) mal(donde + ': ' + c + (igual ? ' debe ser igual que en español' : ' está sin traducir o sobra'));
      // {id} en un texto es el valor de ese dato de mercado.json.
      else if (!igual && huecos(x[c]) !== huecos(y[c])) mal(donde + ': ' + c + ' no tiene los mismos huecos: ' + huecos(x[c]) + ' / ' + huecos(y[c]));
      else if (!igual) for (const h of huecos(x[c]).split(' ').filter(Boolean)) if (!mercado.some((m) => '{' + m.id + '}' === h)) mal(donde + ': ' + c + ' usa ' + h + ', que no está en mercado.json');
    }
  });
}
// «Cadenas»: cada cifra con su fuente, su fecha y su enlace; los dos idiomas, y cada eslabón colgado de otro de una capa anterior.
// Cifras de «A fondo»: cada una con fuente, enlace, fecha y estado conocidos.
for (const n of ['ano2026', 'cifrasia']) for (const x of await json('data/' + n + '.json') || []) if (!x.fuente || !/^https:\/\//.test(x.url) || !ES_FECHA.test(x.fecha) || !('cad.estado.' + x.estado in es)) mal('data/' + n + '.json, ' + x.id + ': falta la fuente, el enlace https, la fecha o el estado');
// Un eslabón con `de` está escrito en otra cadena: se comprueba ya completo, con las mismas funciones que usa la página.
const cadCrudas = await json('data/cadenas.json') || [], trozo = (n) => (app.match(new RegExp('\\nfunction ' + n + '\\([\\s\\S]*?\\n}\\n')) || [''])[0], estiloCss = await lee('estilo.css');
let cadListas = []; try { cadListas = new Function(trozo('cadCitas') + trozo('cadResuelve') + 'return cadResuelve;')()(cadCrudas); } catch (e) { mal('data/cadenas.json: ' + e.message); }
for (const c of cadCrudas) for (const n of c.nodos) {
  if (n.cadena && !cadCrudas.some((x) => x.id === n.cadena && x !== c)) mal('data/cadenas.json, ' + c.id + ', ' + n.id + ': no existe la cadena ' + n.cadena);
  if (n.de) for (const [f, x] of Object.entries(cadCrudas.find((o) => o.id === n.de)?.fuentes || {})) if (c.fuentes[f] && JSON.stringify(c.fuentes[f]) !== JSON.stringify(x)) mal('data/cadenas.json, ' + c.id + ': la fuente ' + f + ' no es la misma que en ' + n.de);
}
// Cada cadena dice a qué activos del catálogo toca, o una lista vacía si no hay ninguno.
const idsActivos = (await json('data/activos.json') || []).map((a) => a.id);
for (const c of cadCrudas) if (!Array.isArray(c.activos) || c.activos.some((a) => !idsActivos.includes(a))) mal('data/cadenas.json, ' + c.id + ': `activos` falta o nombra uno que no existe');
// Un tema con una sola cadena no saldría, y nadie se enteraría.
for (const t of new Set(cadListas.flatMap((c) => c.nodos.map((n) => n.tema)).filter(Boolean))) if (!('cad.tema.' + t in es) || !new RegExp("CAD_TEMAS = \\[[^\\]]*'" + t + "'").test(app) || cadListas.filter((c) => c.nodos.some((n) => n.tema === t)).length < 2) mal('data/cadenas.json: el tema ' + t + ' no tiene texto, no está en CAD_TEMAS o solo está en una cadena');
for (const c of cadListas) {
  const donde = 'data/cadenas.json, ' + c.id, porId = new Map(c.nodos.map((n) => [n.id, n])), num = (v) => v === null || (Number.isFinite(v) && v >= 0);
  const textos = (x, campos, que) => ['es', 'en'].forEach((l) => campos.forEach((k) => { if (typeof (k ? x[l]?.[k] : x[l]) !== 'string' || !(k ? x[l][k] : x[l]).trim()) mal(que + ': falta el texto en ' + l); }));
  if (!ES_FECHA.test(c.fecha) || porId.size !== c.nodos.length) mal(donde + ': falta la fecha o hay un id repetido');
  if (!iconos.some((i) => i.id === c.icono)) mal(donde + ': el icono ' + c.icono + ' no está en data/iconos.json');
  textos(c, ['nombre'], donde); if (c.aviso_coste) textos(c.aviso_coste, [''], donde + ', aviso'); if (c.aviso) textos(c.aviso, [''], donde + ', aviso');
  if (c.frente) { textos(c.frente, [''], donde + ', frente'); const o = cadCrudas.find((x) => x.id === c.frente.id); if (o?.frente?.id !== c.id || o.frente.es !== c.frente.es || o.frente.en !== c.frente.en) mal(donde + ': `frente` tiene que estar igual en las dos cadenas'); }
  if (c.nodos.some((n) => n.padres.some((p) => c.fuentes[p.peso?.fuente]?.estado === 'proyeccion')) && !c.aviso_coste) mal(donde + ': si los pesos son una proyección, `aviso_coste` tiene que decirlo');
  // La frase de arriba nombra lo que más pesa en el producto y los eslabones con más respuestas «sí»: si los datos cambian, hay que reescribirla.
  if (c.resumen) {
    textos(c.resumen, [''], donde + ', resumen');
    const peso = (n) => n.padres.find((p) => p.id === c.nodos[0].id)?.peso?.valor ?? 0, si = (n) => { const m = n.primero?.medidas || (n.primero ? [n.primero] : []); return (m.length && m.every((x) => x.valor > 60) ? 1 : 0) + (n.sustituto?.hay === false ? 1 : 0) + (n.plazo?.anos > 3 ? 1 : 0); };
    const mayor = c.nodos.slice().sort((a, b) => peso(b) - peso(a)).slice(0, c.resumen.coste.length).map((n) => n.id), tope = Math.max(...c.nodos.map(si)), estrechos = c.nodos.filter((n) => si(n) === tope).map((n) => n.id);
    if (mayor.slice().sort().join() !== c.resumen.coste.slice().sort().join() || estrechos.sort().join() !== c.resumen.estrechez.slice().sort().join()) mal(donde + ': el resumen no nombra los eslabones que salen de los datos (' + mayor + ' / ' + estrechos + ')');
  }
  for (const [id, f] of Object.entries(c.fuentes)) { textos(f, [''], donde + ', fuente ' + id); if (!/^https:\/\//.test(f.url) || !ES_FECHA.test(f.fecha) || !('cad.estado.' + f.estado in es)) mal(donde + ', fuente ' + id + ': falta el enlace https, la fecha o el estado'); }
  for (const n of c.nodos) {
    const aqui = donde + ', ' + n.id, conFuente = (x, que) => { textos(x, [''], aqui + ', ' + que); if (!Object.hasOwn(c.fuentes, x.fuente)) mal(aqui + ', ' + que + ': falta la fuente'); };
    textos(n, ['nombre', 'que'], aqui);
    if (!n.padres.length !== (n.capa === 0)) mal(aqui + ': solo el producto final va sin eslabón del que colgar');
    for (const p of n.padres) {
      if (!(porId.get(p.id)?.capa < n.capa)) mal(aqui + ': cuelga de ' + p.id + ', que no existe o no está en una capa anterior');
      if (!p.peso) { if (!('cad.sinpeso.' + p.motivo in es)) mal(aqui + ': falta el motivo de que no haya peso'); continue; }
      const {valor, min, max} = p.peso; conFuente(p.peso, 'peso');
      if (![valor, min, max].every((v) => num(v) && v <= 100) || (valor === null && min === null) || (valor !== null && min !== null && (min > valor || max < valor)) || (max !== null && min > max)) mal(aqui + ': el peso o su rango no es válido');
    }
    if (n.grupo && (n.primero || n.sustituto || n.plazo)) mal(aqui + ': un conjunto de piezas no lleva respuestas');
    // Con dos medidas distintas (`medidas`), `es` y `en` explican por qué no coinciden y cada una lleva su fuente.
    if (n.primero?.medidas) { textos(n.primero, [''], aqui + ', primero'); if (n.primero.medidas.length < 2) mal(aqui + ': con `medidas` hacen falta dos cuotas'); }
    for (const x of n.primero ? n.primero.medidas || [n.primero] : []) {
      conFuente(x, 'primero'); if (!(x.valor > 0 && x.valor <= 100) || !num(x.tres ?? null) || (x.tres != null && x.tres < x.valor) || !('cad.ambito.' + x.ambito in es)) mal(aqui + ': la cuota no es válida');
      if (x.ambito !== 'empresa' && (!('cad.pais.' + x.pais in es) || !(x.ano > 2000 || (x.ano === null && (x.cuando || c.fuentes[x.fuente]?.estado === 'orientativa'))))) mal(aqui + ': falta el país o el año de la cuota');
    }
    if (n.sustituto) { conFuente(n.sustituto, 'sustituto'); if (typeof n.sustituto.hay !== 'boolean') mal(aqui + ': sustituto.hay debe ser true o false'); }
    if (n.plazo) { conFuente(n.plazo, 'plazo'); if (!(n.plazo.anos > 0)) mal(aqui + ': plazo.anos no es válido'); }
    n.notas.forEach((x) => conFuente(x, 'nota')); (n.consumo || []).forEach((x) => conFuente(x, 'consumo'));
    const reparto = (r, que) => { conFuente(r, que); (r.notas || []).forEach((x) => conFuente(x, que)); const suma = r.reparto.reduce((s, x) => s + x.valor, r.resto || 0); if (!('cad.medida.' + r.medida in es) || !(suma > 0 && suma <= 100.5) || r.reparto.some((x, i, a) => !(x.valor > 0) || (i && x.valor > a[i - 1].valor))) mal(aqui + ', ' + que + ': falta la medida, el reparto no va de mayor a menor o pasa de 100'); };
    if (n.fabrica) {
      const {empresas, origen, sitios} = n.fabrica, paises = [].concat(n.fabrica.paises || []); if (empresas) { reparto(empresas, 'empresas'); if (!empresas.periodo?.es || !empresas.periodo?.en) mal(aqui + ', empresas: falta el periodo'); }
      if (origen) { conFuente(origen, 'origen'); if (!(origen.valor > 0 && origen.valor <= 100) || !(origen.ano > 2000) || !('cad.pais.' + origen.pais in es)) mal(aqui + ', origen: falta el país, la cuota o el año'); }
      for (const p of paises) { reparto(p, 'países'); if (p.ano === null && p.cuando) textos(p.cuando, [''], aqui + ', países'); else if (!(p.ano > 2000)) mal(aqui + ', países: falta el año'); if (p.reparto[0].pais !== paises[0].reparto[0].pais) mal(aqui + ', países: el primero no es el mismo en las dos medidas'); }
      for (const x of [...paises.flatMap((p) => p.reparto), ...(sitios || [])]) if (!('cad.pais.' + x.pais in es)) mal(aqui + ': falta el nombre del país ' + x.pais);
      (sitios || []).forEach((x) => conFuente(x, 'fábrica'));
      if (paises.length && !new RegExp('\\.p27-cad-p-' + paises[0].reparto[0].pais + '\\{').test(estiloCss)) mal(aqui + ': falta el color --pais-' + paises[0].reparto[0].pais);
    }
    // Una medida en vigor se lee en un documento oficial o en el informe anual de la empresa; lo que solo cuenta la prensa queda «sin confirmar».
    for (const x of n.comercio || []) { x.fuente.forEach((f) => conFuente({...x, fuente: f}, 'comercio')); if (!x.fuente.length || !('cad.com.' + x.efecto in es) || !ES_FECHA.test(x.revisado)) mal(aqui + ', comercio: falta la fuente, el efecto o la fecha de revisión'); if (x.efecto !== 'confirmar' && !x.fuente.some((f) => ['publica', 'empresa'].includes(c.fuentes[f]?.estado))) mal(aqui + ', comercio: una medida que no es «confirmar» necesita una fuente oficial'); }
    if (n.precio?.sin) textos(n.precio.sin, [''], aqui + ', precio');
    else if (n.precio?.sueltos) n.precio.sueltos.forEach((x) => conFuente(x, 'precio'));
    else if (n.precio) { const t = n.precio.tienda; conFuente(n.precio.contrato, 'precio de contrato'); textos(t.base, [''], aqui + ', precio'); t.filas.forEach((r) => { textos(r, [''], aqui + ', precio'); if (r.valores.length !== t.fechas.length || !r.valores.every(Number.isFinite)) mal(aqui + ', precio: faltan valores'); }); if (t.fuentes.length !== t.fechas.length || t.fuentes.some((f) => !Object.hasOwn(c.fuentes, f)) || t.fechas.some((f) => !/^\d{4}-\d{2}$/.test(f))) mal(aqui + ', precio: falta la fuente o el mes'); }
  }
}
// «Empresas que cotizan»: cada una con su bolsa y su símbolo, lo que hace y el peso sacado de sus cuentas, en los dos idiomas; cuatro como mucho y en el orden que se dice.
const cot = await json('data/cotizadas.json');
if (cot) {
  const dos = (x, donde) => { if (!x?.es?.trim() || !x?.en?.trim()) mal('data/cotizadas.json, ' + donde + ': falta un texto en uno de los dos idiomas'); }, web = (x, donde) => { if (!/^https:\/\//.test(x.url) || (x.fecha !== undefined && !ES_FECHA.test(x.fecha))) mal('data/cotizadas.json, ' + donde + ': falta el enlace https o la fecha'); };
  const usadas = new Set(Object.values(cot.eslabones).flatMap((e) => e.lista.map((x) => x.id)));
  for (const [id, m] of Object.entries(cot.empresas)) { web(m, id); if (!m.nombre || !m.bolsa || !m.simbolo || !('cad.pais.' + m.pais in es)) mal('data/cotizadas.json, ' + id + ': falta el nombre, el país, la bolsa o el símbolo'); if (!usadas.has(id)) mal('data/cotizadas.json, ' + id + ': no está en ningún eslabón'); }
  for (const [k, e] of Object.entries(cot.eslabones)) {
    const [c, n] = k.split('/'), nodo = cadCrudas.find((x) => x.id === c)?.nodos.find((x) => x.id === n && !x.de);
    if (!nodo || nodo.grupo) mal('data/cotizadas.json, ' + k + ': no es un eslabón escrito en esa cadena');
    if (!ES_FECHA.test(e.revisado) || !Array.isArray(e.fuera) || e.lista.length > 4 || !['cuota', 'alfabetico'].includes(e.orden)) mal('data/cotizadas.json, ' + k + ': falta la revisión, sobran empresas (cuatro como mucho) o no dice su orden');
    if (e.lista.length ? !e.criterio.length : !e.ninguna) mal('data/cotizadas.json, ' + k + ': falta la fuente del criterio o el motivo de que no haya ninguna'); if (e.ninguna) dos(e.ninguna, k); if (e.falta) dos(e.falta, k); if (e.mas && e.mas !== true) { dos(e.mas, k); web(e.mas, k); }
    for (const x of [...e.criterio, ...e.fuera]) { dos(x, k); web(x, k); }
    if (e.debil) { dos(e.debil, k); if (!e.lista.length || !e.debil.tipos?.length || e.debil.tipos.some((t) => !['metodo', 'alcance', 'parte'].includes(t))) mal('data/cotizadas.json, ' + k + ': la marca de fuente débil va con empresas y con su tipo (metodo, alcance o parte)'); }
    e.lista.forEach((x, i, a) => {
      // Una cifra de menos de un año, o de 2024 o antes, lleva su periodo junto al porcentaje.
      if (x.pct !== null && !!x.cerca !== (/trimestre|semestre|hasta|^de /.test(x.periodo.es) || Math.max(...x.periodo.es.match(/20\d\d/g)) <= 2024)) mal('data/cotizadas.json, ' + k + ', ' + x.id + ': `cerca` no cuadra con su periodo');
      const aqui = k + ', ' + x.id; if (!cot.empresas[x.id] || a.findIndex((y) => y.id === x.id) !== i) mal('data/cotizadas.json, ' + aqui + ': no está en `empresas` o está repetida');
      dos(x, aqui); dos(x.periodo, aqui); web(x, aqui); if (!x.fecha) mal('data/cotizadas.json, ' + aqui + ': falta la fecha de las cuentas'); if (x.pct !== null) dos(x.segmento, aqui); if (x.cuota) dos(x.cuota, aqui); if (x.base) dos(x.base, aqui); if (x.nota) dos(x.nota, aqui);
      if (x.sin && x.pct !== null) mal('data/cotizadas.json, ' + aqui + ': «sin comprobar» no lleva porcentaje');
      if (x.pct !== null && !(x.pct >= 0 && x.pct <= 100)) mal('data/cotizadas.json, ' + aqui + ': el peso no es un porcentaje');
      if (x.seg !== undefined && Math.abs(x.seg / x.total * 100 - x.pct) > 0.06) mal('data/cotizadas.json, ' + aqui + ': el porcentaje no sale de sus cuentas: ' + (x.seg / x.total * 100).toFixed(2));
      if (i && (e.orden === 'cuota' ? !(x.cuota?.valor <= a[i - 1].cuota?.valor) : cot.empresas[x.id]?.nombre.localeCompare(cot.empresas[a[i - 1].id]?.nombre, 'es', {sensitivity: 'base'}) < 0)) mal('data/cotizadas.json, ' + aqui + ': no va en el orden que dice');
    });
  }
} else mal('falta data/cotizadas.json');
// Tablas de una fuente: textos en los dos idiomas, estado conocido, filas completas, y cada una se usa en la página o en un eslabón (o lleva `sin_usar`).
const tablas = await json('data/tablas.json') || [], enCadenas = (await json('data/cadenas.json') || []).flatMap((c) => c.nodos.flatMap((n) => n.tablas || []));
for (const t of tablas) {
  const donde = 'data/tablas.json, ' + t.id;
  for (const x of [t.titulo, t.nombre, ...t.textos, ...t.notas, ...t.buscador, ...t.partes.flatMap((p) => [...p.columnas, ...p.filas])]) if (!x?.es?.trim() || !x?.en?.trim()) mal(donde + ': falta un texto en uno de los dos idiomas');
  if (!('cad.estado.' + t.estado in es)) mal(donde + ': estado desconocido');
  for (const p of t.partes) if (!p.filas.length || p.filas.some((f) => f.v.length !== p.columnas.length - 1 || !f.v.every(Number.isFinite)) || !new RegExp('(^|[\\s{,])' + p.fmt + ':').test(formatos)) mal(donde + ': faltan cifras en una fila o el formato no existe');
  if ((enCadenas.includes(t.id) || html.includes('data-id="' + t.id + '"')) === !!t.sin_usar) mal(donde + ': no se usa en ningún sitio, o se usa y lleva `sin_usar`');
}
for (const id of [...enCadenas, ...[...html.matchAll(/data-draw="tabla-fuente" data-id="([^"]+)"/g)].map((m) => m[1])]) if (!tablas.some((t) => t.id === id)) mal('data/tablas.json: falta la tabla ' + id);
// «Informe del día»: los mismos límites que al publicarlo (scripts/informe.mjs).
const informes = await json('data/informes.json');
const {personas} = await codigosDelPanel();
if (informes) fallosPublicados(informes, {activos: ids, escenarios: inflacion.map((x) => x.id), personas}).forEach((f) => mal('data/informes.json, ' + f));
for (const g of GRUPOS_INFORME) if (!('informe.grupo.' + g in es)) mal('i18n: falta la clave informe.grupo.' + g);
for (const x of personas) if (!GRUPOS_INFORME.includes(x.grupo) || x.grupo === 'otro' || !x.interes?.es || !x.interes?.en || (x.nota && !(x.nota.es && x.nota.en && x.nota.fuentes?.length))) mal('personas.json, ' + x.nombre + ': falta el grupo, el interés en los dos idiomas o la fuente de su nota');
// «dedicada» es del medio, no del canal: todos los canales de un medio llevan la misma marca.
for (const r of ['data/fuentes.json', 'data/en/fuentes.json']) {
  const f = await json(r) || [];
  for (const x of f) if (!x.fuente || !x.dominio || !/^https:\/\//.test(x.canal) || !['undefined', 'boolean'].includes(typeof x.dedicada) || f.some((y) => y.fuente === x.fuente && !y.dedicada !== !x.dedicada)) mal(r + ', ' + x.fuente + ': falta el dominio o el canal https, o «dedicada» no es true o false igual en todos sus canales');
}
const lectura = await json('data/lectura.json') || {};
for (const i of ['es', 'en']) if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/.test(lectura[i])) mal('data/lectura.json: falta la hora de la última lectura en ' + i);
// Los que se cargan aparte: cada titular del archivo, con su fecha, su enlace y temas que tienen texto.
const aparte = lista('APARTE').filter((n) => !compartidos.includes(n));
for (const n of aparte) for (const r of ['data/' + n + '.json', 'data/en/' + n + '.json']) for (const x of await json(r) || []) {
  if (!x.titular || !x.fuente || !ES_FECHA.test(x.fecha) || !/^https:\/\//.test(x.url) || !(x.temas || []).length) mal(r + ', ' + x.id + ': falta el titular, la fuente, la fecha, el enlace https o el tema');
  for (const t of x.temas || []) if (!('archivo.tema.' + t in es)) mal(r + ', ' + x.id + ': falta el texto archivo.tema.' + t);
}
const sobran = (await readdir(raiz + 'data/en')).filter((f) => f.endsWith('.json') && f !== 'fuentes.json' && !aparte.includes(f.slice(0, -5)) && (!lista('DATOS').includes(f.slice(0, -5)) || compartidos.includes(f.slice(0, -5))));
sobran.forEach((f) => mal('data/en/' + f + ': sobra, la página no lo carga'));

if (fallos.length) { console.error(fallos.map((f) => 'FALTA  ' + f).join('\n') + '\n' + fallos.length + ' problemas.'); process.exit(1); }
console.log('Español e inglés completos: ' + Object.keys(es).length + ' textos y ' + lista('DATOS').length + ' archivos de datos.');
