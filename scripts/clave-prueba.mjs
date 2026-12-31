// Comprueba la huella del código (clave.sh): los datos que guardan solas las lecturas programadas no la cambian y el código de la página, sí.
// Uso: node scripts/clave-prueba.mjs. Trabaja con una copia del índice de git: no toca ningún archivo ni hace commits.
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url)), aparte = mkdtempSync(join(tmpdir(), 'clave-')), indice = join(aparte, 'index'), fallos = [];
const git = (args, env = {}) => execFileSync('git', args, {cwd: raiz, encoding: 'utf8', env: {...process.env, ...env}}).trim();
const original = join(raiz, git(['rev-parse', '--git-path', 'index'])), otro = git(['ls-files', '-s', 'README.md']).split(/\s/)[1]; // cualquier contenido distinto vale como cambio
const clave = (cambiados) => {
  copyFileSync(original, indice);
  for (const f of cambiados) git(['update-index', '--add', '--cacheinfo', '100644,' + otro + ',' + f], {GIT_INDEX_FILE: indice});
  return execFileSync('bash', ['scripts/clave.sh'], {cwd: raiz, encoding: 'utf8', env: {...process.env, GIT_INDEX_FILE: indice}}).trim();
};
const antes = clave([]);
// Lo que guarda cada lectura se saca del propio workflow: si un día guarda un archivo más y clave.sh no lo sabe, falla aquí y no en una lectura.
const lecturas = [...readFileSync(join(raiz, '.github/workflows/noticias.yml'), 'utf8').matchAll(/^\s*git add (.+)$/gm)].map((m) => m[1].trim().split(/\s+/));
if (!/^[0-9a-f]{40}$/.test(antes)) fallos.push('la huella no tiene la forma esperada: ' + antes);
if (lecturas.length < 2 || !lecturas.flat().includes('data/noticias.json')) fallos.push('no se encuentra en el workflow lo que guardan las lecturas');
for (const f of lecturas) if (clave(f) !== antes) fallos.push('un commit de las lecturas cambia la huella: ' + f.join(', '));
const codigo = ['index.html', 'favicon.svg', 'app.js', 'motor.js', 'base.css', 'estilo.css', 'i18n/es.json', 'data/supuestos.json', 'data/nuevo.json'];
for (const f of codigo) if (clave([f]) === antes) fallos.push('un cambio en ' + f + ' no cambia la huella');
rmSync(aparte, {recursive: true, force: true});
fallos.forEach((t) => console.error('FALLO  ' + t));
console.log(fallos.length ? fallos.length + ' fallos.' : 'Huella del código: ' + (lecturas.length + codigo.length) + ' casos correctos.');
process.exit(fallos.length ? 1 : 0);
