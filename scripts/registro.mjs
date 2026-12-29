// Lo que comparten noticias.mjs y mercado.mjs: explicar por qué falla una fuente y resumir la ejecución.
import {appendFile} from 'node:fs/promises';

// Fecha en España, AAAA-MM-DD.
export const diaEnMadrid = (d) => new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'}).format(d);

// Día de lectura del mercado: empieza a las 18:00 de España, cuando el BCE y el Bundesbank ya han publicado, y dura hasta
// las 18:00 siguientes. Si ninguna ejecución cae entre las 18:00 y medianoche, la primera del día siguiente lee por ese día.
export const HORA_MERCADO = 18;
export function diaDeMercado(d) {
  const dia = diaEnMadrid(d), hora = +new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23'}).format(d);
  return hora >= HORA_MERCADO ? dia : new Date(Date.parse(dia) - 864e5).toISOString().slice(0, 10);
}

// Causa de un fallo, en llano y con el código exacto.
export function motivo(e) {
  const codigo = e.cause?.code || e.cause?.errors?.[0]?.code || '';
  if (e.name === 'TimeoutError' || /TIMEDOUT|TIMEOUT/.test(codigo)) return 'tiempo agotado (' + (codigo || 'sin respuesta completa') + ')';
  if (/^HTTP (401|403|429)$/.test(e.message) || /ECONNREFUSED|ECONNRESET|EPIPE|UND_ERR_SOCKET/.test(codigo)) return 'rechazo (' + (codigo || e.message) + ')';
  if (/ENOTFOUND|EAI_AGAIN/.test(codigo)) return 'no se encuentra el servidor (' + codigo + ')';
  if (e.dato) return 'dato rechazado (' + e.message + ')';
  return 'respuesta inesperada (' + (codigo || e.message) + ')';
}

// El título y una línea por fuente: [{fuente, detalle, fallo}]. En GitHub, además, un aviso por cada fallo
// y una copia en el archivo RESUMEN, que el workflow enseña al final.
export async function resumen(titulo, lineas) {
  const texto = [titulo, ...lineas.map((l) => (l.fallo ? 'FALLO  ' : 'bien   ') + l.fuente + ': ' + l.detalle)].join('\n');
  if (process.env.GITHUB_ACTIONS) lineas.filter((l) => l.fallo).forEach((l) => console.log('::warning::' + l.fuente + ': ' + l.detalle));
  console.log('\n' + texto);
  if (process.env.RESUMEN) await appendFile(process.env.RESUMEN, texto + '\n\n');
}
