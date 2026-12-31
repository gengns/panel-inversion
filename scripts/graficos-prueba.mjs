// Comprueba en un Chromium sin ventana que todos los gráficos de líneas se manejan igual: node scripts/graficos-prueba.mjs
// En cada uno: rueda, arrastre, pellizco, teclado, resaltar y fijar una línea, ver las demás y pantalla completa. También las barras desde el cero, los botones principales y el ancho del texto.
import {recorre, acaba, espera} from './navegador.mjs';

const guarda = `document.getElementById('comp-abrir').click(); document.getElementById('cartera-guardar').click(); plantilla('defensivo'); document.getElementById('cartera-guardar').click()`;
const juega = `(() => { state.juego = null; abre('partida'); juegoPrepara(); juegoEmpieza('ia_sigue'); state.juego.n = 5; redibuja(); })()`;
// [nombre, enlace, qué hacer antes, dibujo, cuántas líneas como poco]
const GRAFICOS = [
  ['el camino de la cartera', '#cartera', 'document.getElementById("camino").open = true', '[data-draw="res-linea"]', 5], ['cada activo año a año', '#plazo', 'document.getElementById("bloques-det").open = true', '[data-draw="c-bloques"]', 5],
  ['comparar carteras', '#cartera', guarda, '[data-draw="comp-linea"]', 1], ['la partida', '#partida', juega, '[data-draw="juego-linea"]', 1],
  ['la tensión', '#tension', '0', '[data-draw="tension"]', 1], ['una lectura del termómetro', '#hoy', 'lecturaAbre("m3")', '[data-draw="lectura-graf"]', 1], ['las correlaciones', '#juntos', '0', '#cor-detalle .p27-line', 1], ['el histórico', '#historico', '0', '#graf', 3],
];
const mira = (lista) => async (o) => {
  for (const [nombre, enlace, antes, sel, lineas] of lista) {
    const que = nombre + ': ', q = JSON.stringify(sel);
    await o.ve(enlace); await o.js(antes); await espera(250); if (sel.includes('comp-linea')) { await o.js('document.querySelectorAll("#comp-lista button").forEach((b, i) => { if (i < 1) b.click(); })'); await espera(150); }
    // Abrir un apartado desplaza la página con suavidad: se coloca el gráfico cuando ya está quieta.
    for (let y = -1, i = 0; i < 20; i++) { const n = await o.js(`(document.querySelector(${q}).scrollIntoView({block: 'center', behavior: 'instant'}), Math.round(document.querySelector(${q}).getBoundingClientRect().top))`); await espera(200); const m = await o.js(`Math.round(document.querySelector(${q}).getBoundingClientRect().top)`); if (n === m && m === y) break; y = m; }
    const eje = () => o.js(`Array.from(document.querySelectorAll(${q}.split(', ').map((x) => x + ' svg .p27-tick').join())).filter((t) => t.getAttribute('text-anchor') !== 'end' || /^\\d{4}$/.test(t.textContent)).map((t) => t.textContent + '@' + Math.round(+t.getAttribute('x'))).join()`);
    const r = await o.js(`(() => { const s = document.querySelector(${q}).querySelector('svg[role=img]'), b = s.getBoundingClientRect(); return {x: b.left, y: b.top, w: b.width, h: b.height, series: s.querySelectorAll('.p27-serie').length, llena: !!s.closest('.p27-pantalla')?.querySelector('.p27-llena-b')}; })()`);
    const todo = await eje(), raton = (type, x, y, mas = {}) => o.pide('Input.dispatchMouseEvent', {type, x, y, ...mas}), en = (f) => [r.x + r.w * f, r.y + r.h * 0.5];
    o.espera(que + 'tiene sus líneas y pantalla completa', r.series >= lineas && r.llena, r);
    await raton('mouseMoved', ...en(0.55)); await espera(300); for (let i = 0; i < 3; i++) { await raton('mouseWheel', ...en(0.55), {deltaX: 0, deltaY: -120}); await espera(60); } await espera(350);
    const cerca = await eje(); o.espera(que + 'la rueda acerca', cerca !== todo, {todo, cerca});
    await o.js(`document.querySelector(${q}).querySelector('svg[role=img]').focus()`); const tecla = async (key) => { await o.js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: ${JSON.stringify(key)}, bubbles: true, cancelable: true}))`); await espera(60); };
    await tecla('0'); if (nombre !== 'el histórico') o.espera(que + 'con 0 se ve todo', await eje() === todo, [await eje(), todo]); const lleno = await eje();
    await tecla('+'); o.espera(que + 'con + se acerca', await eje() !== lleno); await tecla('0');
    await raton('mousePressed', ...en(0.3), {button: 'left', buttons: 1, clickCount: 1}); await raton('mouseMoved', ...en(0.5), {button: 'left', buttons: 1}); await raton('mouseMoved', ...en(0.75), {button: 'left', buttons: 1}); await raton('mouseReleased', ...en(0.75), {button: 'left', clickCount: 1}); await espera(100);
    o.espera(que + 'arrastrar elige un tramo', await eje() !== lleno); await o.js(`document.querySelector(${q}).querySelector('svg[role=img]').focus()`); await tecla('0');
    // Resaltar y fijar: con el teclado, y las demás siguen a la vista.
    if (r.series > 1) {
      await tecla('ArrowDown'); await tecla('Enter'); await espera(220);
      const l = await o.js(`(() => { const c = document.querySelector(${q}), ss = [...c.querySelectorAll('.p27-serie')]; return {una: new Set(ss.filter((s) => s.matches('.p27-elegida')).map((s) => s.dataset.serie)).size, fija: !!c.querySelector('.p27-fijada'), resto: Math.min(1, ...ss.filter((s) => !s.matches('.p27-elegida')).map((s) => +getComputedStyle(s).opacity)), tip: !!c.querySelector('.p27-tip:not([hidden])')}; })()`);
      o.espera(que + 'se resalta y se fija una, y las demás se ven', l.una === 1 && l.fija && l.resto >= 0.45 && l.tip, l);
    }
  }
};
const dedos = async (o) => {
  for (const [enlace, sel] of [['#cartera', '[data-draw="res-linea"]'], ['#tension', '[data-draw="tension"]']]) {
    await o.pide('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5}); await o.ve(enlace); await o.js('document.getElementById("camino").open = true'); const q = JSON.stringify(sel); await o.js(`document.querySelector(${q}).scrollIntoView({block: 'center', behavior: 'instant'})`); await espera(500);
    const eje = () => o.js(`document.querySelector(${q}).querySelector('.p27-serie path').getAttribute('d').length + '|' + document.querySelector(${q}).classList.contains('p27-cerca')`), r = await o.js(`(() => { const b = document.querySelector(${q}).querySelector('svg[role=img]').getBoundingClientRect(); return {x: b.left, y: b.top, w: b.width, h: b.height}; })()`);
    const p = (a, b) => [{x: r.x + r.w * a, y: r.y + r.h / 2, id: 1}, {x: r.x + r.w * b, y: r.y + r.h / 2, id: 2}], toca = (type, touchPoints) => o.pide('Input.dispatchTouchEvent', {type, touchPoints});
    await toca('touchStart', p(0.45, 0.6)); for (const d of [0.05, 0.12, 0.2, 0.28]) { await toca('touchMove', p(0.45 - d, 0.6 + d)); await espera(40); } await toca('touchEnd', []); await espera(150);
    const c = await eje(); o.espera(sel + ': pellizcar acerca', c.endsWith('true'), c);
    if (enlace === '#cartera') { const b = await o.js(`(() => { const b = document.querySelector(${q}).querySelector('.p27-ver-todo'); return b && b.getBoundingClientRect().height; })()`); o.espera('«Ver todo» se puede tocar', b >= 43.5, b); await o.pulsa(sel + ' .p27-ver-todo'); o.espera('y lo enseña todo', (await eje()).endsWith('false')); }
  }
};
const vista = async (o) => {
  for (const tema of ['claro', 'oscuro']) {
    await o.ve('#fondo'); await o.js(`window.tema.pon('${tema}'); document.querySelectorAll('#fondo details').forEach((d) => { d.open = true; })`); await espera(500);
    // Barras con signo: el cero es el mismo en todas las filas, las negativas acaban en él y las positivas empiezan en él.
    const b = await o.js(`['c-2026', 'c-caidas', 'c-objetivos'].map((n) => { const e = document.querySelector('[data-draw="' + n + '"]'), mal = []; for (const f of e.querySelectorAll('.p27-row')) { const x = f.querySelector('.p27-bar').getBoundingClientRect(), z = f.querySelector('.p27-cero'), t = f.querySelector('.p27-val').textContent; if (n === 'c-objetivos' && !z) { if (!/^\\+/.test(t) || Math.abs(x.left - f.querySelector('.p27-track').getBoundingClientRect().left) > 1) mal.push(t); continue; } if (!z) { mal.push('sin cero ' + t); continue; } const c = z.getBoundingClientRect().left; if (/^[-−]/.test(t) ? Math.abs(x.right - c) > 1.5 || x.left > c : Math.abs(x.left - c) > 1.5) mal.push(t + ' ' + [x.left, x.right, c]); } return n + ' ' + e.querySelectorAll('.p27-row').length + mal.map((m) => ' MAL ' + m).join(); })`);
    o.espera(tema + ': las barras salen del cero', b.every((x) => !x.includes('MAL') && !x.endsWith(' 0')), b);
    const t = await o.js(`(() => { const r = [...document.querySelectorAll('[data-draw="c-objetivos"] .p27-row')], d = dash.data('objetivos').data.slice().sort((a, b) => a.objetivo - b.objetivo), c = dash.data('mercado').data.find((x) => x.id === 'sp500').valor; return r.length === d.length && r.every((f, i) => f.textContent.includes(F.spct((d[i].objetivo / c - 1) * 100)) && f.textContent.includes(F.int(d[i].objetivo - c)) && f.textContent.includes(F.int(d[i].objetivo))); })()`);
    o.espera(tema + ': los objetivos dicen su distancia en puntos y en porcentaje', t);
    // Lo elegido y el botón principal no comparten color, y el botón se lee.
    await o.ve('#partida'); const c = await o.js(`(() => { const lum = (s) => { const [r, g, b] = s.match(/[\\d.]+/g).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }, p = getComputedStyle(document.querySelector('.p27-btn[data-empieza=azar]')), e = getComputedStyle(document.querySelector('.p27-segb[aria-pressed=true]')); return {fondo: p.backgroundColor, elegido: e.backgroundColor, texto: con(p.color, p.backgroundColor), hueco: con(p.backgroundColor, getComputedStyle(document.querySelector('.p27-card')).backgroundColor)}; })()`);
    o.espera(tema + ': el botón principal no se parece a lo elegido y se lee', c.fondo !== c.elegido && c.texto >= 4.5 && c.hueco >= 3, c);
  }
  for (const t of ['cartera', 'plazo', 'partida', 'historico', 'cadenas', 'juntos', 'hoy', 'fondo', 'alarmas', 'fechas']) {
    await o.ve('#' + t); await o.js(`document.querySelectorAll('#${t} details').forEach((d) => { d.open = true; })`); await espera(300);
    const l = await o.js(`(() => { const lienzo = document.createElement('canvas').getContext('2d'); return [...document.querySelectorAll('#${t} p, #${t} .p27-conclusion > *')].filter((p) => p.checkVisibility() && p.textContent.length > 120).filter((p) => { const s = getComputedStyle(p); lienzo.font = s.fontSize + ' ' + s.fontFamily; return p.clientWidth / (lienzo.measureText(p.textContent).width / p.textContent.length) > 90; }).map((p) => p.clientWidth + ' ' + p.textContent.slice(0, 50)); })()`);
    o.espera(t + ': unas 80 letras por línea', !l.length, l); o.espera(t + ': nada se sale', await o.js('document.documentElement.scrollWidth <= innerWidth'));
  }
};
await Promise.all([recorre('A', 1366, 'es', mira(GRAFICOS.slice(0, 4))), recorre('B', 1366, 'en', mira(GRAFICOS.slice(4))), recorre('dedos', 390, 'es', dedos), recorre('vista', 1920, 'es', vista)]);
acaba('Gráficos');
