// Comprueba el estado «seleccionado» de los selectores: node scripts/selectores.mjs [--navegador]
// Sin nada más, revisa el código (lo ejecuta el workflow antes de publicar). Con --navegador, abre la página en un Chromium sin ventana, pulsa todas las opciones y mira cómo quedan.
// El navegador se busca en CHROME, en el sistema y en la carpeta de Playwright.
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {existsSync, globSync} from 'node:fs';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {homedir, tmpdir} from 'node:os';
import {join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url)), lee = (f) => readFile(join(raiz, f), 'utf8');
const [html, app, motor, base, estilo] = await Promise.all(['index.html', 'app.js', 'motor.js', 'base.css', 'estilo.css'].map(lee));
const fallos = [], mal = (t) => fallos.push(t);

// 1. La marca se pone en un solo sitio, `dash.marca`.
const PONE = /(setAttribute\(\s*['"]aria-(pressed|selected|checked)|\.aria(Pressed|Selected|Checked)\s*=)/;
app.split('\n').forEach((l, i) => { if (PONE.test(l)) mal('app.js:' + (i + 1) + ': marca una opción a mano; usa dash.marca'); });
motor.split('\n').forEach((l, i) => { if (/aria-(pressed|selected)|aria(Pressed|Selected)/.test(l) && !/^\s*(\/\/|marca: function)/.test(l)) mal('motor.js:' + (i + 1) + ': marca una opción a mano; usa dash.marca'); });
// 2. Cada grupo de botones dice si es de opción única. Los que no lo son están aquí, con su porqué.
const NO_SON = {acciones: 'botones de acción'};
for (const [t] of html.matchAll(/<[a-z]+ [^>]*role="group"[^>]*>/g)) {
  const id = (t.match(/ id="([^"]+)"/) || [])[1], unica = (t.match(/data-unica="([^"]*)"/) || [])[1];
  if (id in NO_SON || /p27-comp|id="comp-lista"/.test(t)) continue; // comparar carteras admite varias
  if (!['si', 'puede', 'dato'].includes(unica)) mal('index.html: a un grupo de botones le falta data-unica ("si", "puede" o "dato"): ' + t.slice(0, 120));
}
for (const [t] of html.matchAll(/<button[^>]*aria-pressed="true"[^>]*>/g)) mal('index.html: opción elegida escrita a mano: ' + t.slice(0, 120));
// 3. El aspecto está definido y tiene contraste en los dos temas.
const regla = estilo.split('\n').find((l) => l.includes('[data-unica] .p27-segb[aria-pressed="true"]') && l.includes('background:var(--color-fg)')) || '';
for (const x of ['color:var(--color-bg)', '-webkit-text-stroke']) if (!regla.includes(x)) mal('estilo.css: al estado seleccionado le falta ' + x);
const pestana = estilo.split('\n').find((l) => l.startsWith('.p27-tab[aria-selected="true"]{')) || ''; // la pestaña abierta no va rellena: subrayada y más gruesa
for (const x of ['border-bottom-color:var(--color-fg)', '-webkit-text-stroke']) if (!pestana.includes(x)) mal('estilo.css: a la pestaña abierta le falta ' + x);
const [claro, oscuro] = base.split(/:root\[data-tema="oscuro"\]/);
const luz = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const [tema, css] of [['claro', claro], ['oscuro', oscuro || '']]) {
  const c = (n) => (css.match(new RegExp('--color-' + n + ':(#[0-9a-f]{6})', 'i')) || [])[1];
  for (const [a, b, min] of [['bg', 'fg', 4.5], ['fg', 'panel', 4.5], ['borde-control', 'bg', 3], ['borde-control', 'panel', 3], ['foco', 'bg', 3], ['foco', 'panel', 3]]) {
    if (!c(a) || !c(b)) mal('base.css, tema ' + tema + ': falta --color-' + (c(a) ? b : a)); else if (contraste(c(a), c(b)) < min) mal('base.css, tema ' + tema + ': ' + a + ' sobre ' + b + ' tiene ' + contraste(c(a), c(b)).toFixed(1) + ':1 y hace falta ' + min);
  }
}

// 4. En el navegador: se pulsa cada opción y se mira cómo queda. Esta función se ejecuta dentro de la página.
async function revisa() {
  const mal = [], vistos = new Set(), espera = (ms) => new Promise((r) => setTimeout(r, ms)), $$ = (s, d = document) => Array.from(d.querySelectorAll(s));
  const ve = (e) => e.isConnected && e.getClientRects().length > 0, ops = (g) => $$('[aria-pressed],[aria-selected]', g).filter(ve), si = (b) => (b.getAttribute('aria-pressed') || b.getAttribute('aria-selected')) === 'true';
  const nombre = (e) => e.id || (e.dataset.i18nAria || e.dataset.draw || e.className).split('.')[0], texto = (b) => (b.getAttribute('aria-label') || b.textContent).slice(0, 40);
  const color = (v) => { const s = document.createElement('i'); s.style.color = 'var(' + v + ')'; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; };
  const mira = (g, donde) => {
    const tipo = g.dataset.unica || 'si', bs = ops(g), n = bs.filter(si).length, fg = color('--color-fg'), bg = color('--color-bg'); if (!bs.length) return;
    if (n > 1 || (n < 1 && !['puede'].includes(tipo) && !(tipo === 'dato'))) mal.push(donde + ': ' + n + ' opciones elegidas');
    bs.forEach((b) => {
      const s = getComputedStyle(b); if (b.matches('.p27-tab')) { const raya = s.borderBottomColor === fg && parseFloat(s.borderBottomWidth) >= 3, gorda = parseFloat(s.webkitTextStrokeWidth) > 0; if (si(b) !== (raya && gorda)) mal.push(donde + ': la raya de «' + texto(b) + '» no cuadra con la pestaña abierta'); return; }
      const lleno = s.backgroundColor === fg && s.color === bg, marco = s.boxShadow.includes('inset') && s.boxShadow.includes('3px'), grueso = parseFloat(s.webkitTextStrokeWidth) > 0;
      if (si(b) && !((lleno || (tipo === 'dato' && marco)) && grueso)) mal.push(donde + ': «' + texto(b) + '» está elegida y no se ve rellena');
      if (!si(b) && (lleno || marco)) mal.push(donde + ': «' + texto(b) + '» se ve elegida y no lo está');
    });
  };
  const medidas = (g) => ops(g).map((b) => Math.round(b.getBoundingClientRect().width * 2) / 2).join() + '|' + Math.round(g.getBoundingClientRect().height);
  const prueba = async (g, donde) => {
    vistos.add(donde); mira(g, donde); const n = ops(g).length, tope = g.dataset.unica === 'dato' ? 4 : n;
    for (let i = 0; i < tope; i++) {
      const antes = medidas(g), b = ops(g)[i]; if (!b || b.disabled) continue;
      b.click(); await espera(g.querySelector('[data-idioma]') ? 900 : 60);
      const c = ops(g)[i]; if (!c || !si(c)) mal.push(donde + ': al pulsar la opción ' + (i + 1) + ' no queda elegida'); mira(g, donde);
      if (!g.querySelector('[data-idioma]') && g.dataset.unica !== 'dato' && medidas(g) !== antes) mal.push(donde + ': cambia de tamaño al pulsar la opción ' + (i + 1) + ' (' + antes + ' → ' + medidas(g) + ')');
    }
    const b = ops(g).find((x) => !x.disabled); if (b) { b.focus({focusVisible: true, preventScroll: true}); const s = getComputedStyle(b); if (s.outlineStyle === 'none' || s.outlineColor !== color('--color-foco')) mal.push(donde + ': el foco del teclado no se distingue'); b.blur(); }
  };
  try {
    for (let i = 0; i < 100 && !document.querySelector('#mercados tbody tr'); i++) await espera(100);
    for (const tema of ['claro', 'oscuro']) {
      window.tema.pon(tema); document.querySelector('[data-tema-b="' + tema + '"]').click();
      for (const id of $$('.p27-tab').map((t) => t.id)) {
        const tab = document.getElementById(id); tab.click(); await espera(150); if (!si(tab)) mal.push(id + ': no queda elegida'); mira(document.getElementById('pestanas'), 'pestañas');
        const panel = document.getElementById(tab.dataset.tab); $$('details', panel).forEach((d) => { d.open = true; }); const v = panel.querySelector('#abanico-ver'); if (v && !v.checked) v.click(); await espera(400);
        for (const g of $$('[data-unica]', panel).filter(ve)) await prueba(g, nombre(g) + ' (' + tema + ')');
        for (const b of $$('.p27-serie-b:not(:disabled),.p27-comp-b:not(:disabled)', panel).filter(ve).slice(0, 14)) { // varias opciones: ni el botón ni la lista cambian de tamaño
          const donde = b.dataset.serieB ? '[data-serie-b="' + b.dataset.serieB + '"].p27-serie-b' : null; if (!donde) continue; const w = b.getBoundingClientRect().width; b.click(); await espera(30); const c = panel.querySelector(donde); if (Math.abs(c.getBoundingClientRect().width - w) > 0.6) mal.push(donde + ': cambia de ancho'); c.click(); await espera(30);
        }
      }
      document.getElementById('tab-cartera').click(); await espera(100);
      // Al mover un deslizador, ninguna plantilla queda marcada y se dice.
      const pb = document.getElementById('plantillas-b'); if (pb.getAttribute('aria-expanded') !== 'true') pb.click();
      const g = document.querySelector('[data-draw="plantillas"]'), cual = document.querySelector('[data-draw="plantilla-cual"]');
      g.querySelector('[data-plantilla="equilibrado"]').click(); await espera(50); if (ops(g).filter(si).length !== 1 || cual.classList.contains('p27-propia')) mal.push('plantillas: la aplicada no se marca');
      const r = document.querySelector('#constructor .p27-rng'); r.value = +r.value + 7; r.dispatchEvent(new Event('input', {bubbles: true})); await espera(50);
      if (ops(g).some(si) || !cual.classList.contains('p27-propia') || !cual.textContent) mal.push('plantillas: al mover un deslizador no sale «Reparto personalizado»');
      // La partida lleva su propio selector.
      state.juego = null; document.getElementById('juego-abrir').click(); await espera(60); await prueba(document.getElementById('juego-modo'), 'juego-modo (' + tema + ')'); document.querySelector('[data-modo="escenario"]').click(); await espera(60); document.querySelector('[data-empieza="azar"]').click(); await espera(500); document.getElementById('juego-avanzar').click(); await espera(500);
      const d = document.querySelector('#juego-decide [data-unica]'); if (!d || !ve(d)) mal.push('partida: no sale el selector de cada año'); else await prueba(d, 'juego-decide (' + tema + ')');
      if (!document.querySelector('#juego .p27-migas').textContent) mal.push('partida: no dice dónde se está');
      document.getElementById('juego-abandona').click(); await espera(60);
      const llena = document.querySelector('#camino .p27-llena-b'); llena.click(); await espera(300); if (!document.querySelector('.p27-llena > .p27-llena-cab')?.textContent) mal.push('pantalla completa: no dice dónde se está'); llena.click(); await espera(300);
      for (const s of $$('.p27-cab [data-unica], #plazo-bar [data-unica]').filter((x) => !x.matches('.p27-temas') && ve(x)).filter((x) => ops(x).length)) await prueba(s, nombre(s) + ' (' + tema + ')');
      mira(document.querySelector('.p27-temas'), 'tema (' + tema + ')'); vistos.add('tema (' + tema + ')');
    }
    // Todo botón con marca es de un selector conocido, y los de acción no llevan ninguna.
    $$('[aria-pressed]').filter((b) => !b.closest('[data-unica]') && !b.matches('.p27-serie-b, .p27-comp-b, .p27-candado, .p27-graf-l, .p27-graf-leyenda .p27-link')).forEach((b) => mal.push('«' + texto(b) + '» lleva marca y no está en un grupo con data-unica'));
    $$('.p27-btn[aria-pressed], .p27-accion[aria-pressed], .p27-salir[aria-pressed], #restablecer[aria-pressed]').forEach((b) => mal.push('«' + texto(b) + '» es de acción y lleva marca'));
  } catch (e) { mal.push('la prueba se ha parado: ' + e.stack); }
  const p = document.createElement('pre'); p.id = 'selectores'; p.textContent = btoa(encodeURIComponent(JSON.stringify({mal: Array.from(new Set(mal)), vistos: Array.from(vistos)}))); document.body.append(p);
}

if (process.argv.includes('--navegador')) {
  const chrome = [process.env.CHROME, ...['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].map((n) => '/usr/bin/' + n), ...globSync(join(homedir(), '.cache/ms-playwright/chromium*/chrome-linux*/{headless_shell,chrome}'))].find((f) => f && existsSync(f));
  if (!chrome) { console.error('FALTA  un Chromium para probar la página: pon su ruta en CHROME'); process.exit(1); }
  const TIPOS = {html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml'};
  const carteras = ['Una', 'Dos'].map((n, i) => ({id: 'p' + i, nombre: n, plazo: 5, importe: 50000, ['w_liquidez']: 30 + 30 * i, ['w_bonos']: 70 - 30 * i}));
  const pagina = html.replace('<head>', '<head><script>if (!sessionStorage.visto) { sessionStorage.visto = 1; localStorage.clear(); localStorage.setItem("panel-inversion:carteras", ' + JSON.stringify(JSON.stringify(carteras)) + '); }</script>').replace('</body>', '<script>(' + revisa + ')()</script></body>');
  const s = createServer(async (q, a) => {
    const f = normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
    try { const d = f === '/' ? pagina : await readFile(join(raiz, f)); a.writeHead(200, {'content-type': TIPOS[f === '/' ? 'html' : f.split('.').pop()] || 'application/octet-stream'}); a.end(d); } catch { a.writeHead(404); a.end(); }
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const abre = async (lang, ancho) => {
    const perfil = await mkdtemp(join(tmpdir(), 'selectores-'));
    const dom = await new Promise((r) => execFile(chrome, ['--headless', '--no-sandbox', '--disable-gpu', '--user-data-dir=' + perfil, '--window-size=' + ancho + ',900', '--virtual-time-budget=240000', '--dump-dom', `http://127.0.0.1:${s.address().port}/?lang=${lang}`], {maxBuffer: 1e8, timeout: 90000}, (e, out) => r(out || '')));
    await rm(perfil, {recursive: true, force: true}).catch(() => {});
    const m = dom.match(/<pre id="selectores">([^<]+)</); if (!m) { mal(lang + ' ' + ancho + ': la prueba no ha terminado'); return; }
    const r = JSON.parse(decodeURIComponent(atob(m[1]))); r.mal.forEach((t) => mal(lang + ' ' + ancho + ', ' + t)); console.log(lang + ' ' + ancho + ' px: ' + r.vistos.length + ' selectores probados (' + r.vistos.filter((x) => x.includes('claro')).map((x) => x.replace(' (claro)', '')).join(', ') + ')');
  };
  await Promise.all([['es', 1366], ['en', 1366], ['es', 500]].map((x) => abre(...x)));
  s.close();
}
fallos.forEach((t) => console.error('FALTA  ' + t));
console.log(fallos.length ? fallos.length + ' problemas.' : 'Selectores: todos con el mismo estado seleccionado.');
process.exit(fallos.length ? 1 : 0);
