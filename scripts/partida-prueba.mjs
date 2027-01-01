// Comprueba la partida en un Chromium sin ventana: node scripts/partida-prueba.mjs
// Mira que las cifras de la mano sean las del cálculo, que no se delate el escenario ni el periodo, lo que se guarda, los avisos, el tamaño y las zonas de toque.
import {recorre, espera, acaba} from './navegador.mjs';

// Se ejecuta dentro de la página: todos los años de varias partidas, con y sin inflación y con un cambio de reparto por medio.
const cifras = `(() => { const mal = [], $ = (s) => Array.from(document.querySelectorAll(s)), num = (t) => (t.match(/[▲▼]|[-+]?\\d[\\d.,]*/g) || []).join(' '); let n = 0;
  const nuevo = {oro: 40, global: 60}, base = {importe: 50000, plazo: 5, inicial: {liquidez: 20, oro: 20, global: 40, europa: 20}, cartera: '', guardada: null, fuera: [], mesa: null, decision: 'igual', mano: false};
  const partidas = [...ESCS.map((e) => ({esc: e, desde: null})), ...periodos(5).filter((_, i) => i % 6 === 0).map((d) => ({esc: null, desde: d}))];
  for (const p of partidas) for (const cambios of [{}, {2: nuevo}]) for (const real of [true, false]) for (let a = 0; a <= 5; a++) {
    state.real = real; state.juego = {...base, ...p, cambios: a >= 2 ? cambios : {}, n: a}; const que = [p.esc || p.desde, real, a, Object.keys(cambios).length].join(' '), antes = JSON.stringify(state.juego), t = juegoTotal(); n++;
    JUEGO.forEach((x) => dash.draw(x)); const debe = juegoTiene(state.juego).map((x) => [num(x.peso), num(F.eur(x.v)), a ? num((x.d >= 0 ? '▲ ' : '▼ ') + x.pct + ' ' + x.eur) : ''].join(' / '));
    const mano = $('[data-draw="juego-mano"] > li').map((f) => [f.querySelector('.p27-k'), f.querySelector('.p27-mano-v'), f.querySelector('.p27-mano-c')].map((x) => num(x.textContent)).join(' / '));
    if (!debe.length || debe.join('|') !== mano.join('|') || num(document.querySelector('[data-draw="juego-total"] .p27-hero-v').textContent) !== num(F.eur(t))) mal.push(que + ': ' + debe.join('|') + ' frente a ' + mano.join('|'));
    if (JSON.stringify(state.juego) !== antes || juegoTotal() !== t) mal.push(que + ': dibujar cambia la partida');
    const linea = document.querySelector('[data-draw="juego-ano"]').textContent, visible = document.getElementById('juego').innerText; // hasta el final no se dice cuál es
    if (linea.includes(juegoNombre(state.juego)) !== (a === 5)) mal.push(que + ': ' + linea);
    if (p.desde && a < 5 && /(19|20)\\d\\d/.test(document.getElementById('juego-tablero').innerText)) mal.push(que + ': sale un año');
    if (!visible.includes(T(p.desde ? 'real.aviso.titulo' : 'juego.aviso.titulo'))) mal.push(que + ': falta el aviso');
  }
  state.juego = null; state.real = true; redibuja(); return {n: n, mal: mal.slice(0, 5)}; })()`;
const avanza = async (o) => { await o.pulsa('#juego-avanzar'); await espera(420); };
const juega = async (o, esc) => { // una partida entera, con un cambio de reparto; devuelve lo guardado
  await o.js(`state.juego = null; juegoPrepara(); juegoEmpieza(${esc ? '"' + esc + '"' : 'null, true'})`); if (!esc) await o.js('state.juego.desde = 1990; redibuja()');
  await avanza(o); await o.pulsa('[data-decide="cambiar"]'); await o.pulsa('#juego-editor [data-b="oro"] [data-paso="5"]'); for (let i = 0; i < 4; i++) await avanza(o);
  return o.js('(() => { const r = partidasGuardadas().at(-1).r; return JSON.stringify({pesos: r.inicial, cambios: r.cambios, total: r.total, intacta: r.intacta, esc: r.esc, desde: r.desde, todo: Object.keys(r).sort().join()}) + partidasGuardadas().length; })()');
};
// La marca de la cabecera: junto al año, entera en la pantalla desde el principio de la partida hasta su final, con el aspecto de las del catálogo.
const marca = `(() => { const $ = (s) => document.querySelector(s), ms = Array.from(document.querySelectorAll('.p27-juego-cab .p27-chip')).filter((x) => x.getClientRects().length), m = ms[0], real = !!state.juego.desde, caja = $('#juego'), y = ['start', 'end'].map((block) => { caja.scrollIntoView({block, behavior: 'instant'}); const r = m.getBoundingClientRect(), a = $('#juego-marca [data-draw="juego-ano"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.top >= a.top - 6 && r.bottom <= a.bottom + 6 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === m; });
  const c = document.createElement('span'); c.className = 'p27-chip ' + (real ? 'p27-pasado' : 'p27-sup'); c.textContent = T(real ? 'marca.real' : 'marca.supuesto'); $('#juego-mesa').append(c); const st = (e) => { const x = getComputedStyle(e); return [x.borderTopStyle, x.borderTopColor, x.backgroundColor, x.color, x.fontSize, x.fontWeight, getComputedStyle(e, '::before').content].join(); }, igual = st(c) === st(m) && c.textContent === m.textContent; c.remove();
  return {una: ms.length === 1, vista: y.every(Boolean), bajado: $('#juego-mesa').getBoundingClientRect().top < 0, igual, cabe: $('.p27-juego-cab').getBoundingClientRect().height <= parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop), alto: $('.p27-juego-cab').getBoundingClientRect().height}; })()`;
const prepara = 'localStorage.clear(); plantilla("equilibrado"); redibuja(); document.getElementById("juego-abrir").click()';

// Los años 6 a 10 de los escenarios de crisis: las partidas guardadas con los supuestos de antes llevan su marca, y los titulares dicen la verdad.
const regla = `(() => { const pone = (esc, plazo) => { state.juego = null; juegoPrepara(); juegoEmpieza(esc); const j = {...state.juego, plazo, cambios: {}, importe: 50000}; state.juego = null; return j; };
  const filas = dash.data('tasas').data, con = (esc, plazo, viejo) => { const j = pone(esc, plazo), suyas = filas.filter((f) => f.escenario_id === esc), l = suyas.map((f) => f.largo); if (viejo) suyas.forEach((f) => { f.largo += 3; }); const t = partidaTotales(j); suyas.forEach((f, i) => { f.largo = l[i]; }); return partidaAntigua({...j, ...t}); };
  const sube = ['estanflacion', 'pinchazo'].map((esc) => { const f = filas.find((x) => x.escenario_id === esc && x.bloque_id === 'global'); return [f.largo === inflacionDe(esc).largo, d3.range(1, 6).reduce((v, n) => (v * (1 + tasaDe(f, n) / 100)) / (1 + tasaDe(inflacionDe(esc), n) / 100), 1)]; });
  return {larga: con('pinchazo', 7, true), corta: con('pinchazo', 5, true), igual: con('estanflacion', 10, false), sube}; })()`;
const cuentas = async (o) => { await o.ve('#cartera'); await o.js(prepara); await o.js('juegoEmpieza("pinchazo")'); const c = await o.js(cifras); o.espera('la mano da las cifras del cálculo', !c.mal.length && c.n > 200, c);
  const r = await o.js(regla); o.espera('una partida larga de antes de la regla lleva «Supuestos anteriores»; una de cinco años, no, porque nada le cambia', r.larga && !r.corta && !r.igual, r); o.espera('los titulares del año 6 en adelante son ciertos', r.sube.every((x) => x[0]) && r.sube[1][1] < 0.7, r); };
const uso = async (o) => {
  await o.ve('#cartera'); await o.js(prepara); const ve = (s) => o.js(`document.querySelector(${JSON.stringify(s)}).getClientRects().length > 0`);
  await o.js('juegoEmpieza("pinchazo")'); o.espera('elegido a mano, la cabecera dice cuál es', await o.js('document.querySelector("[data-draw=juego-ano]").textContent.includes(nomEsc("pinchazo"))'));
  await o.js('state.juego.mano = false; redibuja()'); await o.en('se juega en su pestaña', 'partida'); o.espera('la miga y «Salir» están', await o.js('document.querySelector("#juego .p27-migas").textContent.length > 0') && await ve('#juego-salir'));
  await avanza(o); o.espera('la pregunta dice el año', await o.js('document.getElementById("h-juego-decide").textContent === T("juego.mano.decide", {n: 2})')); o.espera('las filas giran al avanzar', await o.js('document.querySelector(".p27-mano > li").getClientRects().length > 0 && getComputedStyle(document.querySelector(".p27-mano > li")).animationName === "p27gira"'));
  await o.recarga(); o.espera('al recargar sigue la partida', await ve('.p27-mano') && await o.js('state.juego.n === 1'));
  await o.pulsa('#juego-salir'); o.espera('salir a medias pide confirmación', await o.js('document.getElementById("juego-confirma").open')); await o.pulsa('#juego-abandona');
  o.espera('al salir vuelve a «Mi cartera»', await o.js('state.tab === "cartera" && !state.juego'));
  for (const esc of ['estanflacion', null]) { const c = await juega(o, esc); o.espera('se guarda la partida, ' + (esc || 'periodo real'), c.includes('"total":{"hoy":[50000,') && c.includes('"cambios":{"1":'), c); }
  await o.pide('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]}); await o.ve('#cartera'); await o.js('state.juego = null; juegoPrepara(); juegoEmpieza("manada")'); await o.pulsa('#juego-avanzar');
  o.espera('con menos movimiento, cambio instantáneo', await o.js('!ANIMA && getComputedStyle(document.querySelector(".p27-mano > li")).animationName === "none" && document.querySelector(".p27-mano-v").textContent === F.eur(juegoTiene(state.juego)[0].v)'));
};
const mira = async (o) => {
  for (const tema of ['claro', 'oscuro']) for (const pasado of [false, true]) {
    await o.ve('#cartera'); await o.js(prepara); await o.js(`window.tema.pon("${tema}"); ponReparto(Object.fromEntries(catalogo().map((a) => [a.id, 1])), true); juegoEmpieza(${pasado ? 'null, true' : 'null'})`); const que = tema + (pasado ? ', real: ' : ', escenario: ');
    await o.js('document.getElementById("juego-avanzar").scrollIntoView({block: "end", behavior: "instant"})'); await avanza(o);
    // Se espera a que el titular esté a la vista y quieto, tarde lo que tarde la máquina en empezar a moverse; a los ocho segundos se mira como esté.
    await o.js('new Promise((r) => { let y = -1, n = 0, t = 0; const h = document.getElementById("juego-titular"), m = setInterval(() => { const a = h.getBoundingClientRect(), b = document.querySelector(".p27-juego-cab").getBoundingClientRect().bottom; n = scrollY === y && a.top >= b - 1 && a.bottom <= innerHeight ? n + 1 : 0; y = scrollY; if (n >= 4 || ++t > 160) { clearInterval(m); r(); } }, 50); })');
    const t = await o.js('(() => { const r = document.getElementById("juego-titular").getBoundingClientRect(); return [r.top, r.bottom, document.querySelector(".p27-juego-cab").getBoundingClientRect().bottom, innerHeight]; })()'); o.espera(que + 'al avanzar se ve el titular', t[0] >= t[2] - 1 && t[1] <= t[3], t);
    for (const n of [0, 1, 5]) { const m = await o.js('state.juego.n = ' + n + '; state.juego.guardada = "x"; redibuja(); ' + marca); o.espera(que + 'año ' + n + ', la marca va junto al año y siempre a la vista', m.una && m.vista && m.bajado && m.igual && m.cabe, m); }
    await o.js('state.juego.n = 1; redibuja()');
    const r = await o.js(`(() => { const $ = (s) => Array.from(document.querySelectorAll(s)).filter((e) => e.getClientRects().length), cs = $('.p27-mano > li');
      return {n: cs.length, sale: document.documentElement.scrollWidth > innerWidth || cs.some((c) => c.scrollWidth > c.clientWidth), bajos: $('#juego :is(button, input, summary)').filter((b) => b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5).map((b) => b.className + b.id), flecha: cs.every((c) => /[▲▼] [-+]?\\d/.test(c.querySelector('.p27-mano-c').textContent)), dibujo: cs.every((c) => c.querySelector('svg[aria-hidden="true"]')), huecos: Array.from(document.querySelectorAll('.p27-juego-col')).map((c) => c.getBoundingClientRect().height), lado: $('.p27-juego-col').length === 2 && $('.p27-juego-col')[0].getBoundingClientRect().top === $('.p27-juego-col')[1].getBoundingClientRect().top}; })()`);
    o.espera(que + 'la columna izquierda no se queda vacía', !r.lado || r.huecos[0] >= r.huecos[1] * 0.75, r.huecos);
    o.espera(que + 'una fila por activo', r.n === (pasado ? await o.js('Object.keys(state.juego.inicial).length') : 12), r.n); o.espera(que + 'nada se sale', !r.sale); o.espera(que + 'zonas de 44 px', !r.bajos.length, r.bajos); o.espera(que + 'flecha, signo y dibujo', r.flecha && r.dibujo);
    o.espera(que + 'un solo botón principal', await o.js('document.getElementById("juego-avanzar").textContent === T("juego.avanza.igual") && !document.querySelector("[data-decide=igual]")'));
    await o.pulsa('[data-decide="cambiar"]'); const e = await o.js(`(() => { const $ = (s) => Array.from(document.querySelectorAll(s)).filter((e) => e.getClientRects().length); return {mano: $('.p27-mano > li').length, filas: $('#juego-editor .p27-blk').length, rango: $('#juego-editor .p27-blk-x').length, boton: document.getElementById('juego-avanzar').textContent === T('juego.avanza.cambio'), sale: document.documentElement.scrollWidth > innerWidth, bajos: $('#juego :is(button, input, summary)').filter((b) => b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5).map((b) => b.className + b.id)}; })()`);
    o.espera(que + 'al cambiar, las mismas filas con mandos y sin escenarios', !e.mano && e.filas === r.n && !e.rango && e.boton && !e.sale && !e.bajos.length, e);
    const fila = await o.js(`(() => { const t = juegoTiene(state.juego), h = Array.from(document.querySelectorAll('#juego-editor .p27-blk-hoy')).filter((e) => e.getClientRects().length); return {n: h.length, bien: h.every((e) => { const x = t.find((y) => y.x.id === e.dataset.b); return x && e.textContent.includes(F.eur(x.v)) && e.textContent.includes(x.pct) && e.textContent.includes(x.eur); }), sale: document.documentElement.scrollWidth > innerWidth, alto: Math.max(...Array.from(document.querySelectorAll('#juego-editor .p27-blk')).map((b) => b.getBoundingClientRect().height))}; })()`);
    o.espera(que + 'al cambiar, cada fila dice lo que vale ahora y su cambio del año', fila.n === r.n && fila.bien && !fila.sale && fila.alto < 170, fila);
    await o.pulsa('[data-decide="cambiar"]'); o.espera(que + 'pulsarlo otra vez lo deja igual', await o.js('state.juego.decision === "igual"'));
  }
};
await Promise.all([recorre('cuentas', 1366, 'es', cuentas), recorre('uso', 1366, 'es', uso), recorre('es, 375 px', 375, 'es', mira, {alto: 667}), recorre('en, 320 px', 320, 'en', mira, {alto: 568}), recorre('en, 1366 px', 1366, 'en', mira, {alto: 600})]);
acaba('Partida');
