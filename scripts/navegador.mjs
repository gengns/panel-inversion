// Lo común de las pruebas que abren la página en un Chromium sin ventana (las que acaban en -prueba.mjs): un servidor, un navegador por recorrido y la cuenta de fallos.
// El navegador se busca en CHROME, en el sistema y en la carpeta de Playwright. Necesita Node 22 o posterior.
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {existsSync, globSync} from 'node:fs';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {homedir, tmpdir} from 'node:os';
import {join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = [process.env.CHROME, ...['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].map((n) => '/usr/bin/' + n), ...globSync(join(homedir(), '.cache/ms-playwright/chromium*/chrome-linux*/{headless_shell,chrome}'))].find((f) => f && existsSync(f));
if (!chrome) { console.error('FALTA  un Chromium para probar la página: pon su ruta en CHROME'); process.exit(1); }
const TIPOS = {html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml'};
const s = createServer(async (q, a) => {
  const f = normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '').replace(/^\/$/, '/index.html');
  try { const d = await readFile(join(raiz, f)); a.writeHead(200, {'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream'}); a.end(d); } catch { a.writeHead(404); a.end(); }
});
await new Promise((r) => s.listen(0, '127.0.0.1', r));
const web = 'http://127.0.0.1:' + s.address().port + '/', fallos = []; let hechas = 0;

// Cada recorrido lleva su navegador, con su perfil vacío. Empieza con la plantilla «Equilibrado» ya puesta, como quien vuelve; con `nueva`, sin nada guardado, como quien entra por primera vez.
const PESOS = Object.fromEntries(JSON.parse(await readFile(join(raiz, 'data/reparto.json'), 'utf8')).filter((r) => r.perfil === 'equilibrado').map((r) => [r.id.split('-')[1], r.pct]));
export async function recorre(nombre, ancho, lang, pasos, {alto = 850, nueva = false} = {}) {
  const perfil = await mkdtemp(join(tmpdir(), 'panel-')), p = spawn(chrome, ['--headless', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + perfil, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
  try {
    const puerto = await new Promise((r, mal) => { let t = ''; p.stderr.on('data', (d) => { t += d; const m = t.match(/ws:\/\/127\.0\.0\.1:(\d+)/); if (m) r(m[1]); }); setTimeout(() => mal(new Error('el navegador no arranca')), 15000); });
    const pagina = (await (await fetch('http://127.0.0.1:' + puerto + '/json')).json()).find((x) => x.type === 'page'), ws = new WebSocket(pagina.webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let id = 0; const pend = {}, errores = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) pend[m.id](m.result || m); else if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errores.push(m.params.args.map((x) => x.value || x.description).join(' ')); };
    // Si el navegador deja de contestar, la prueba falla y dice en qué orden, en vez de quedarse colgada.
    const pide = (method, params = {}) => new Promise((r, no) => { const n = ++id, t = setTimeout(() => no(new Error('el navegador no contesta a ' + method + ' ' + String(params.expression || params.url || '').slice(0, 120))), 100000); pend[n] = (x) => { clearTimeout(t); r(x); }; ws.send(JSON.stringify({id: n, method, params})); });
    const js = async (expression) => { const r = await pide('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true}); if (r.exceptionDetails) throw new Error(expression + ': ' + r.exceptionDetails.exception?.description); return r.result.value; };
    const lista = async () => { for (let i = 0; i < 100; i++) { await espera(50); if (await js('typeof abre === "function" && _lista && document.querySelector("#zonas").isConnected').catch(() => false)) { await espera(80); return; } } throw new Error('la página no carga'); };
    await pide('Page.enable'); await pide('Runtime.enable'); await pide('Emulation.setDeviceMetricsOverride', {width: ancho, height: alto, deviceScaleFactor: 1, mobile: ancho < 700});
    if (!nueva) { await pide('Page.navigate', {url: web + 'favicon.svg'}); for (let i = 0; i < 100 && !await js('location.pathname === "/favicon.svg"').catch(() => false); i++) await espera(50); await js('localStorage.setItem("panel-inversion:sesion", ' + JSON.stringify(JSON.stringify({pesos: PESOS})) + ')'); }
    const o = {
      js, pide, ve: async (enlace) => { await pide('Page.navigate', {url: 'about:blank'}); await pide('Page.navigate', {url: web + '?lang=' + lang + (enlace || '')}); await lista(); },
      recarga: async () => { await pide('Page.reload'); await espera(150); await lista(); },
      atras: async () => { await js('history.back()'); await espera(150); }, pulsa: async (sel) => { await js(`document.querySelector(${JSON.stringify(sel)}).click()`); await espera(120); },
      espera: (que, bien, visto) => { hechas++; if (!bien) fallos.push(nombre + ': ' + que + (visto === undefined ? '' : ' (' + JSON.stringify(visto) + ')')); },
    };
    o.donde = () => js('({tab: state.tab, hash: location.hash, panel: Array.from(document.querySelectorAll("[data-panel]")).filter((x) => x.getClientRects().length).map((x) => x.id).join()})');
    o.en = async (que, donde) => { const d = await o.donde(); o.espera(que, d.panel === donde && d.tab === donde && d.hash === '#' + donde, d); };
    await pasos(o);
    o.espera('sin errores en la consola', !errores.length, errores);
  } catch (e) { fallos.push(nombre + ': se ha parado, ' + e.message); } finally { p.kill(); await espera(200); await rm(perfil, {recursive: true, force: true}).catch(() => {}); }
}
export function acaba(que) {
  s.close(); fallos.forEach((t) => console.error('FALLO  ' + t));
  console.log(fallos.length ? fallos.length + ' fallos.' : que + ': ' + hechas + ' pruebas correctas.');
  process.exit(fallos.length ? 1 : 0);
}
