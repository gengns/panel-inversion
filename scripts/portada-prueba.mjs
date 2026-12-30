// Comprueba la portada en un Chromium sin ventana: node scripts/portada-prueba.mjs
// Mira los accesos, «atrás», los enlaces directos, la vista inicial, el teclado, las zonas de toque y que nada se salga, en los dos idiomas y a tres anchos.
// El navegador se busca en CHROME, en el sistema y en la carpeta de Playwright. Necesita Node 22 o posterior.
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {existsSync, globSync} from 'node:fs';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {homedir, tmpdir} from 'node:os';
import {join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url)), espera = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = [process.env.CHROME, ...['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].map((n) => '/usr/bin/' + n), ...globSync(join(homedir(), '.cache/ms-playwright/chromium*/chrome-linux*/{headless_shell,chrome}'))].find((f) => f && existsSync(f));
if (!chrome) { console.error('FALTA  un Chromium para probar la página: pon su ruta en CHROME'); process.exit(1); }
const TIPOS = {html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml'};
const s = createServer(async (q, a) => {
  const f = normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '').replace(/^\/$/, '/index.html');
  try { const d = await readFile(join(raiz, f)); a.writeHead(200, {'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream'}); a.end(d); } catch { a.writeHead(404); a.end(); }
});
await new Promise((r) => s.listen(0, '127.0.0.1', r));
const web = 'http://127.0.0.1:' + s.address().port + '/', fallos = []; let hechas = 0;

// Cada recorrido lleva su navegador, con su perfil vacío.
async function recorre(nombre, ancho, lang, pasos) {
  const perfil = await mkdtemp(join(tmpdir(), 'portada-')), p = spawn(chrome, ['--headless', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + perfil, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
  try {
    const puerto = await new Promise((r, mal) => { let t = ''; p.stderr.on('data', (d) => { t += d; const m = t.match(/ws:\/\/127\.0\.0\.1:(\d+)/); if (m) r(m[1]); }); setTimeout(() => mal(new Error('el navegador no arranca')), 15000); });
    const pagina = (await (await fetch('http://127.0.0.1:' + puerto + '/json')).json()).find((x) => x.type === 'page'), ws = new WebSocket(pagina.webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let id = 0; const pend = {}, errores = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) pend[m.id](m.result || m); else if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errores.push(m.params.args.map((x) => x.value || x.description).join(' ')); };
    const pide = (method, params = {}) => new Promise((r) => { pend[++id] = r; ws.send(JSON.stringify({id, method, params})); });
    const js = async (expression) => { const r = await pide('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true}); if (r.exceptionDetails) throw new Error(expression + ': ' + r.exceptionDetails.exception?.description); return r.result.value; };
    const lista = async () => { for (let i = 0; i < 100; i++) { await espera(50); if (await js('typeof abre === "function" && _lista && document.querySelector("#portada").isConnected').catch(() => false)) { await espera(80); return; } } throw new Error('la página no carga'); };
    await pide('Page.enable'); await pide('Runtime.enable'); await pide('Emulation.setDeviceMetricsOverride', {width: ancho, height: 850, deviceScaleFactor: 1, mobile: ancho < 700});
    const o = {
      js, pide, ve: async (enlace) => { await pide('Page.navigate', {url: 'about:blank'}); await pide('Page.navigate', {url: web + '?lang=' + lang + (enlace || '')}); await lista(); },
      recarga: async () => { await pide('Page.reload'); await espera(150); await lista(); },
      atras: async () => { await js('history.back()'); await espera(150); }, pulsa: async (sel) => { await js(`document.querySelector(${JSON.stringify(sel)}).click()`); await espera(120); },
      espera: (que, bien, visto) => { hechas++; if (!bien) fallos.push(nombre + ': ' + que + (visto === undefined ? '' : ' (' + JSON.stringify(visto) + ')')); },
    };
    o.donde = () => js('({portada: enPortada(), tab: state.tab, hash: location.hash, panel: Array.from(document.querySelectorAll("[data-panel]")).filter((x) => x.getClientRects().length).map((x) => x.id).join()})');
    o.en = async (que, donde) => { const d = await o.donde(); o.espera(que, donde === 'portada' ? d.portada && !d.panel && !d.hash : !d.portada && d.panel === donde && d.hash === '#' + donde, d); };
    await pasos(o);
    o.espera('sin errores en la consola', !errores.length, errores);
  } catch (e) { fallos.push(nombre + ': se ha parado, ' + e.message); } finally { p.kill(); await espera(200); await rm(perfil, {recursive: true, force: true}).catch(() => {}); }
}

const navega = (o) => (async () => {
  await o.ve(); await o.en('sin pestaña en el enlace se abre la portada', 'portada');
  o.espera('la primera vez no ofrece volver a ninguna parte', await o.js('document.getElementById("dejado").getClientRects().length === 0'));
  o.espera('sin nada guardado, «Cartas»', await o.js('state.vista') === 'cartas');
  o.espera('«Cartas / Lista» no se ve mientras no haya cartas', await o.js('document.querySelector("[data-draw=vista]").getClientRects().length === 0'));
  await o.recarga(); await o.en('al recargar sigue la portada', 'portada');
  o.espera('la segunda vez sigue «Cartas» y sin pestaña', await o.js('state.vista === "cartas" && document.getElementById("dejado").hidden'));
  for (const [cual, tab] of [['cartera', 'cartera'], ['jugar', 'cartera'], ['hoy', 'hoy'], ['cadenas', 'cadenas'], ['historia', 'historico']]) {
    await o.pulsa('#entra-' + cual); await o.en('«' + cual + '» abre su pestaña', tab);
    if (cual === 'jugar') { o.espera('«jugar» abre la partida', await o.js('!document.getElementById("juego").hidden && document.activeElement.id === "h-juego"')); await o.js('juegoSale()'); }
    await o.atras(); await o.en('«atrás» desde ' + cual + ' vuelve a la portada', 'portada');
  }
  o.espera('ofrece la última pestaña', await o.js('document.getElementById("dejado").textContent.endsWith(T("pestana.historico"))'));
  await o.pulsa('#dejado'); await o.en('«donde lo dejé» abre la última', 'historico');
  await o.pulsa('#tab-hoy'); await o.pulsa('#a-portada'); await o.en('el título lleva a la portada', 'portada');
  await o.atras(); await o.en('y «atrás» devuelve a la pestaña', 'hoy');
  await o.recarga(); await o.en('al recargar una pestaña se queda en ella', 'hoy');
  await o.js('document.querySelector("#tension .p27-llena-b").click()'); await espera(300); await o.atras(); await o.en('«atrás» a pantalla completa no sale de la pestaña', 'hoy');
  await o.pulsa('#a-portada'); await o.pulsa('#aviso-entero'); o.espera('el aviso completo se ve y lleva el foco', await o.js('!enPortada() && document.activeElement.id === "aviso" && document.getElementById("aviso").getClientRects().length > 0'));
  await o.ve('#cadenas'); await o.en('un enlace directo abre su pestaña', 'cadenas');
  await o.js('state.juego = null'); await o.ve(); await o.pulsa('[data-vista-b="lista"]'); await o.recarga(); o.espera('se respeta la vista elegida', await o.js('state.vista') === 'lista');
  // Una partida a medias se retoma, no se empieza otra.
  await o.pulsa('#entra-jugar'); await o.js('juegoEmpieza("pinchazo"); document.getElementById("juego-avanzar").click()'); await espera(500); await o.pulsa('#a-portada'); await o.pulsa('#entra-jugar');
  o.espera('una partida a medias se retoma', await o.js('state.juego && state.juego.n === 1 && state.juego.esc === "pinchazo"'));
  await o.js('localStorage.clear(); localStorage.setItem("panel-inversion:tema", "oscuro"); _lista = false'); await o.ve(); o.espera('con algo guardado, «Lista»', await o.js('state.vista') === 'lista');
})();
const aspecto = (columnas) => async (o) => {
  for (const tema of ['claro', 'oscuro']) {
    await o.ve(); await o.js(`window.tema.pon("${tema}")`);
    const r = await o.js(`(() => { const $ = (s) => Array.from(document.querySelectorAll(s)), ve = (e) => e.getClientRects().length > 0;
      const luz = (c) => { const [r, g, b] = c.match(/\\d+/g).map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const con = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, as = $('.p27-acceso').map((a) => getComputedStyle(a)), svg = $('.p27-acceso svg').map((a) => getComputedStyle(a));
      return {columnas: new Set($('.p27-accesos > li').map((x) => Math.round(x.getBoundingClientRect().left))).size, sale: document.documentElement.scrollWidth > innerWidth, bajos: $('.p27-cab button, .p27-cab a, .p27-portada a').filter(ve).filter((x) => x.getBoundingClientRect().height < 43.5 || x.getBoundingClientRect().width < 43.5).map((x) => x.id || x.textContent),
        bordes: new Set(as.map((x) => x.borderTopColor)).size, flojos: as.filter((x) => con(x.borderTopColor, x.backgroundColor) < 3).length, dibujos: svg.every((x) => x.fill === 'none') && $('.p27-acceso svg').every((x) => x.getAttribute('aria-hidden') === 'true'),
        titulos: $('h1').filter(ve).length, miga: document.querySelector('[data-draw="migas-portada"]').textContent, vacios: $('.p27-acceso span').filter((x) => !x.textContent.trim()).length, ano: /19\\d\\d/.test(document.querySelector('[data-draw="portada-historia"]').textContent)}; })()`);
    o.espera(tema + ', ' + columnas + ' columnas', r.columnas === columnas, r.columnas); o.espera(tema + ', nada se sale', !r.sale); o.espera(tema + ', zonas de 44 px', !r.bajos.length, r.bajos);
    o.espera(tema + ', cinco bordes distintos y con contraste', r.bordes === 5 && !r.flojos, r); o.espera(tema + ', dibujos de trazo y ocultos al lector', r.dibujos); o.espera(tema + ', un título, su miga y sus textos', r.titulos === 1 && r.miga && !r.vacios && r.ano, r);
  }
  // Con el teclado se llega a todo y el foco se ve.
  await o.js('document.body.focus()'); const pasa = new Set(); let sinAro = 0;
  for (let i = 0; i < 20; i++) { for (const type of ['keyDown', 'keyUp']) await o.pide('Input.dispatchKeyEvent', {type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9}); const [id, aro] = await o.js('[document.activeElement.id, getComputedStyle(document.activeElement).outlineStyle]'); pasa.add(id); if (id && aro === 'none') sinAro++; }
  o.espera('el teclado llega a los cinco accesos y al aviso, con el foco a la vista', ['cartera', 'jugar', 'hoy', 'cadenas', 'historia'].every((x) => pasa.has('entra-' + x)) && pasa.has('aviso-entero') && !sinAro, Array.from(pasa));
};
await Promise.all([recorre('recorrido', 1366, 'es', navega), recorre('es, 380 px', 380, 'es', aspecto(1)), recorre('en, 800 px', 800, 'en', aspecto(2)), recorre('en, 1366 px', 1366, 'en', aspecto(3))]);
s.close();
fallos.forEach((t) => console.error('FALLO  ' + t));
console.log(fallos.length ? fallos.length + ' fallos.' : 'Portada: ' + hechas + ' pruebas correctas.');
process.exit(fallos.length ? 1 : 0);
