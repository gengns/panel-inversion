// Trae el informe automático de su repositorio aparte y lo deja en un archivo. No lo valida ni lo publica: eso lo hace scripts/informe.mjs, el de este repositorio.
// Lo que llega es dato: se pide un solo archivo, con tamaño máximo, y de allí no se ejecuta nada.
// Lo usa el trabajo `informe` de .github/workflows/noticias.yml, que está apagado hasta que exista la variable INFORME_AUTOMATICO con el valor «si».
// Uso: node scripts/informe-trae.mjs <archivo de salida>, con LECTURA (token que solo lee ese repositorio) y GITHUB_REPOSITORY_OWNER.
// Da `hay` = informe | sin_generar | nada. Los pasos para encenderlo están en informe-automatico/LEEME.md.
import {appendFile, readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {diaEnMadrid} from './registro.mjs';

// Fijos aquí y no en una variable: nada de fuera puede cambiar de dónde se lee.
const REPOSITORIO = 'panel-informe', RAMA = 'claude/informe', ARCHIVO = 'informe.json';
const MAX_BYTES = 60000, ESPERA_MS = 20000;

// Qué hacer con lo que ha llegado: si no es de hoy, nada. Las reglas del informe no se miran aquí.
export function mira(texto, hoy) {
  if (Buffer.byteLength(texto) > MAX_BYTES) throw new Error('el archivo pesa demasiado');
  let b;
  try { b = JSON.parse(texto); } catch { throw new Error('el archivo no es JSON'); }
  if (b === null || typeof b !== 'object' || Array.isArray(b) || !/^\d{4}-\d{2}-\d{2}$/.test(b.fecha)) throw new Error('al archivo le falta la fecha');
  if (b.fecha > hoy) throw new Error('el archivo lleva una fecha futura');
  if (b.fecha < hoy) return 'nada';
  // El aviso de que hoy no había lector de páginas: exactamente esto y nada más.
  if ('incidencia' in b) { if (b.incidencia !== 'sin_generar' || Object.keys(b).length !== 2) throw new Error('incidencia desconocida'); return 'sin_generar'; }
  return 'informe';
}

// Lee como mucho MAX_BYTES, aunque el servidor no diga cuánto pesa.
export async function conTope(r) {
  const trozos = []; let n = 0;
  for await (const t of r.body) { n += t.length; if (n > MAX_BYTES) throw new Error('el archivo pesa demasiado'); trozos.push(t); }
  return new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(trozos));
}

async function trae(dueno, token) {
  if (!/^[A-Za-z\d-]{1,39}$/.test(dueno || '')) throw new Error('falta GITHUB_REPOSITORY_OWNER');
  if (!token) throw new Error('falta el secreto INFORME_LECTURA');
  const r = await fetch('https://api.github.com/repos/' + dueno + '/' + REPOSITORIO + '/contents/' + ARCHIVO + '?ref=' + encodeURIComponent(RAMA), {
    redirect: 'error', signal: AbortSignal.timeout(ESPERA_MS),
    headers: {Accept: 'application/vnd.github.raw+json', Authorization: 'Bearer ' + token, 'User-Agent': 'lector-informe', 'X-GitHub-Api-Version': '2022-11-28'},
  });
  if (r.status === 401 || r.status === 403) throw new Error('GitHub rechaza el token (HTTP ' + r.status + '): puede haber caducado');
  if (r.status === 404) throw new Error('no se encuentra el archivo (HTTP 404): falta el repositorio, la rama o el permiso del token');
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return conTope(r);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const salida = process.argv[2], hoy = diaEnMadrid(new Date());
    if (!salida) throw new Error('Uso: informe-trae.mjs <archivo de salida>');
    const publicados = JSON.parse(await readFile(new URL('../data/informes.json', import.meta.url), 'utf8')), ya = publicados.find((r) => r.fecha === hoy);
    let hay = 'nada';
    if (ya && !ya.incidencia) console.log('Ya hay un informe del ' + hoy + ': no se pide otro.');
    else {
      const texto = await trae(process.env.GITHUB_REPOSITORY_OWNER, process.env.LECTURA);
      hay = mira(texto, hoy);
      if (hay === 'sin_generar' && ya) hay = 'nada'; // ya está dicho
      if (hay === 'informe') await writeFile(salida, texto);
      console.log({informe: 'Hay informe del ' + hoy + ', sin validar.', sin_generar: 'La tarea dice que hoy no tenía lector de páginas.', nada: 'Nada nuevo del ' + hoy + '.'}[hay]);
    }
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'hay=' + hay + '\n');
  } catch (e) { console.error((process.env.GITHUB_ACTIONS ? '::error::' : '') + 'Informe automático: ' + e.message); process.exit(1); }
}
