// Cifras con fuente: falla (salida 1) si a una le falta la fuente, la fecha o el periodo, y avisa, sin fallar, de las de mercado con más de 30 días.
// Uso: node scripts/cifras.mjs
import {readFile} from 'node:fs/promises';

const DIAS = 30, json = async (n) => JSON.parse(await readFile(new URL('../data/' + n + '.json', import.meta.url), 'utf8'));
const FECHA = /^\d{4}-\d{2}(-\d{2})?$/, fallos = [], viejas = [], pendientes = [];
const dias = (f) => Math.floor((Date.now() - Date.parse(f.length > 7 ? f : new Date(Date.UTC(+f.slice(0, 4), +f.slice(5), 0)).toISOString().slice(0, 10))) / 864e5);
const edad = (donde, f, tope = DIAS) => { if (!FECHA.test(f || '')) fallos.push(donde + ': falta la fecha'); else if (dias(f) > tope) viejas.push(donde + ': la cifra es del ' + f + ' (' + dias(f) + ' días)'); };
const refs = new Map((await json('referencias')).map((r) => [r.id, r])), usadas = new Set();
for (const r of refs.values()) if (!r.es || !r.en || !/^https:\/\//.test(r.url) || !FECHA.test(r.fecha)) fallos.push('referencias.json, ' + r.id + ': falta el nombre, el enlace https o la fecha');
// Quien solo recopila datos de otros no es la fuente: se dice junto al enlace.
for (const r of refs.values()) if (/stockanalysis\.com/.test(r.url) && r.agregador !== true) fallos.push('referencias.json, ' + r.id + ': falta la marca «agregador»');

// Un texto habla de una subida o bajada en bolsa si junta un porcentaje con una de estas palabras.
const MUEVE = /(^|[^\p{L}])(perdía|perdió|bajaba|bajó|cayó|caía|caen|cayeron|subía|subió|ganaba|ganó|caída de)(?!\p{L})/iu, PCT = /\d\s?%/;
for (const n of ['emergentes', 'sectores', 'tendencias', 'expertos', 'senales', 'bancos', 'macro', 'demografia', 'manada', 'empleo', 'objetivos', 'calendario']) for (const r of await json(n)) {
  const donde = n + '.json, ' + r.id, texto = Object.entries(r).filter(([k, v]) => typeof v === 'string' && !['id', 'fecha', 'cuando', 'titulo', 'desde', 'hasta'].includes(k)).map(([, v]) => v).join(' ');
  (r.ref || []).forEach((id) => { usadas.add(id); if (!refs.has(id)) fallos.push(donde + ': la fuente ' + id + ' no está en referencias.json'); });
  const cifra = Object.values(r).some((v) => typeof v === 'number') || PCT.test(texto);
  if (cifra && !(r.ref || []).length && !(r.estado === 'pendiente' && r.fuente)) fallos.push(donde + ': tiene una cifra sin fuente (ref)');
  if (Number.isFinite(r.caida) || (PCT.test(texto) && MUEVE.test(texto))) for (const k of ['desde', 'hasta']) if (!FECHA.test(r[k] || '')) fallos.push(donde + ': es una cifra de mercado y le falta el periodo (' + k + ')');
  if (r.desde && r.hasta && r.desde > r.hasta) fallos.push(donde + ': el periodo termina antes de empezar');
  if (r.estado === 'pendiente') pendientes.push(donde);
  if (r.hasta) edad(donde, r.hasta);
  if (n === 'objetivos') edad(donde, r.fecha);
}
for (const r of refs.keys()) if (!usadas.has(r)) fallos.push('referencias.json, ' + r + ': no la usa ninguna cifra');
// Una variación calculada aquí lleva sus precios de partida y de llegada, y el porcentaje tiene que salir de ellos. Los demás archivos citan la de ano2026.json con `calculo`.
const ano = new Map((await json('ano2026')).map((r) => [r.id, r]));
for (const r of ano.values()) if (!(r.calculo?.de > 0 && r.calculo.a > 0) || Math.abs((r.calculo.a / r.calculo.de - 1) * 100 - r.cambio) > 0.0051) fallos.push('ano2026.json, ' + r.id + ': el porcentaje no sale de sus precios (calculo)');
for (const n of ['emergentes', 'sectores', 'tendencias']) for (const r of await json(n)) if (r.calculo) {
  const a = ano.get(r.calculo), v = r.valor ?? r.caida;
  if (!a || a.desde !== r.desde || a.hasta !== r.hasta || (v != null && Math.abs(v - a.cambio) > 0.051)) fallos.push(n + '.json, ' + r.id + ': no coincide con ' + r.calculo + ' en ano2026.json');
}
for (const r of await json('ano2026')) { if (!FECHA.test(r.desde || '') || !r.moneda) fallos.push('ano2026.json, ' + r.id + ': falta el periodo o la moneda'); edad('ano2026.json, ' + r.id, r.hasta); }
for (const [k, e] of Object.entries((await json('cotizadas')).eslabones)) if (dias(e.revisado) > 365) viejas.push('cotizadas.json, ' + k + ': revisado hace ' + dias(e.revisado) + ' días');
for (const c of await json('cadenas')) for (const n of c.nodos) {
  if (n.precio?.tienda) edad('cadenas.json, ' + n.id + ', precio', n.precio.tienda.fechas.at(-1));
  for (const x of n.comercio || []) if (dias(x.revisado) > 180) viejas.push('cadenas.json, ' + n.id + ', comercio: revisado hace ' + dias(x.revisado) + ' días');
}
// Tablas de una fuente: publicación, enlace y estado; las calculadas aquí guardan los sumandos y el total, y el porcentaje tiene que salir de ellos.
for (const t of await json('tablas')) {
  const donde = 'tablas.json, ' + t.id;
  if (!/^https:\/\//.test(t.url) || !(t.casa === 'McKinsey' ? /^\d{4}-\d{2}-\d{2}$/ : /^\d{4}-\d{2}(-\d{2})?$/).test(t.publicado) || !t.estado || !t.casa || !t.nombre?.es) fallos.push(donde + ': falta la fuente, el enlace https, la fecha de publicación (en McKinsey, con el día) o el estado');
  if (t.calculado) for (const f of t.partes.flatMap((p) => p.filas)) if (!f.suma?.length || Math.round((100 * f.suma.reduce((a, b) => a + b, 0)) / f.total) !== f.v[0]) fallos.push(donde + ', ' + f.es + ': el porcentaje no sale de sus sumandos');
}
for (const r of await json('mercado')) edad('mercado.json, ' + r.id, r.fecha);
for (const r of await json('tension')) { if (!r.fuente || !/^https:\/\//.test(r.url) || !FECHA.test(r.desde || '') || !FECHA.test(r.alto?.fecha || '')) fallos.push('tension.json, ' + r.id + ': falta la fuente, el enlace https o el periodo'); edad('tension.json, ' + r.id, r.fecha); }

// Termómetro: los datos mensuales salen con uno o dos meses de retraso, así que avisan a los 75 días, como en la página.
for (const z of await json('recesiones')) {
  if (!z.leido || !z.fuentes?.length || z.fuentes.some((x) => !x.fuente || !/^https:\/\//.test(x.url))) fallos.push('recesiones.json, ' + z.zona + ': falta la fecha de lectura o la fuente con enlace https');
  const orden = z.recesiones.map((r) => [r.pico || r.empieza, r.valle]).flat(); if (orden.some((x) => !/^\d{4}-(\d\d|T[1-4])$/.test(x)) || orden.some((x, i) => i && x <= orden[i - 1])) fallos.push('recesiones.json, ' + z.zona + ': fechas mal escritas o desordenadas');
}
for (const z of await json('curva')) {
  const n = (t) => +t.slice(0, 4) * 12 + +t.slice(5); if (z.valores.length !== n(z.hasta) - n(z.desde) + 1 || z.valores.some((v) => !Number.isFinite(v) || Math.abs(v) > 10)) fallos.push('curva.json, ' + z.zona + ': los meses no cuadran o hay un valor imposible');
  edad('curva.json, ' + z.zona, z.hasta, 75);
  if (!z.leido || !z.fuentes?.length || z.fuentes.some((x) => !x.fuente || !/^https:\/\//.test(x.url) || !x.desde || !x.hasta)) fallos.push('curva.json, ' + z.zona + ': falta la fecha de lectura, la fuente o su periodo');
}
for (const z of await json('termo-historia')) {
  const n = (t) => +t.slice(0, 4) * 12 + +t.slice(5); if (z.valores.length !== n(z.hasta) - n(z.desde) + 1 || z.valores.some((v) => v !== null && !(Number.isFinite(v) && Math.abs(v) < 40)) || z.valores.at(-1) === null) fallos.push('termo-historia.json, ' + z.id + ': los meses no cuadran o hay un valor imposible');
  if (!z.fuente || !/^https:\/\//.test(z.url)) fallos.push('termo-historia.json, ' + z.id + ': falta la fuente o el enlace https'); edad('termo-historia.json, ' + z.id, z.hasta, 75);
}
{ const mal = (f) => !f?.length || f.some((x) => !x.fuente || !/^https:\/\//.test(x.url)), v = await json('veces'), a = await json('adelantos');
  if (!FECHA.test(v.fecha || '') || !v.hasta || v.casos.some((c) => mal(c.fuentes) || !c.hasta) || mal(v.activos) || v.activos.some((x) => !x.desde)) fallos.push('veces.json: falta la fecha, el periodo o la fuente de algún caso o activo');
  if (!FECHA.test(a.fecha || '') || mal(a.fuentes) || a.filas.some((f) => f.todo.concat(f.sin_covid).some((c) => !c.desde || !c.hasta))) fallos.push('adelantos.json: falta la fecha, el periodo o la fuente'); }
for (const r of await json('termometro')) { if (!r.fuente || !/^https:\/\//.test(r.url) || !Number.isFinite(r.valor)) fallos.push('termometro.json, ' + r.id + ': falta el valor, la fuente o el enlace https'); edad('termometro.json, ' + r.id, r.fecha, r.fecha?.length > 7 ? DIAS : 75); }
for (const r of await json('seguimiento')) { if (!r.fuente || !/^https:\/\//.test(r.url) || r.puntos.at(-1)?.[0] !== r.fecha) fallos.push('seguimiento.json, ' + r.id + ': falta la fuente, el enlace https o la fecha'); edad('seguimiento.json, ' + r.id, r.fecha, r.fecha?.length > 7 ? DIAS : 75); }
// Índice de bolsa del Banco Mundial: llega con unos cuatro meses de retraso, así que avisa a los 200 días.
for (const z of await json('bolsa')) {
  const n = (t) => +t.slice(0, 4) * 12 + +t.slice(5); if (z.valores.length !== n(z.hasta) - n(z.desde) + 1 || z.valores[0] !== 100 || z.valores.at(-1) === null || z.valores.some((v) => v !== null && !(v > 0))) fallos.push('bolsa.json, ' + z.id + ': los meses no cuadran o hay un valor imposible');
  if (!z.fuente || !/^https:\/\//.test(z.url) || !z.licencia || !FECHA.test(z.leido || '')) fallos.push('bolsa.json, ' + z.id + ': falta la fuente, el enlace https, la licencia o la fecha de lectura'); edad('bolsa.json, ' + z.id, z.hasta, 200);
}

if (pendientes.length) console.log('PENDIENTE de comprobar en el original: ' + pendientes.join('; '));
viejas.forEach((t) => console.log((process.env.GITHUB_ACTIONS ? '::warning::' : 'AVISO  ') + t));
fallos.forEach((t) => console.error('FALTA  ' + t));
console.log(fallos.length ? fallos.length + ' problemas.' : 'Cifras: todas con fuente, fecha y periodo; ' + viejas.length + ' con más de ' + DIAS + ' días.');
process.exit(fallos.length ? 1 : 0);
