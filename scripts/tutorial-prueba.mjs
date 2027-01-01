// Comprueba el tutorial, su tarjeta y el glosario en un Chromium sin ventana: node scripts/tutorial-prueba.mjs
// Primera visita, «No, gracias», saltar a mitad, terminarlo, abrirlo con «Cómo funciona», quien ya tiene cartera o preferencias, «Restablecer», almacenamiento bloqueado, teclado, «atrás» y aspecto.
// Comprueba también que el ejemplo sale del motor y que no toca la cartera.
import {recorre, espera, acaba} from './navegador.mjs';
const ve = (o, sel) => o.js(`(() => { const x = document.querySelector(${JSON.stringify(sel)}); return !!x && x.getClientRects().length > 0; })()`);
const paso = (o) => o.js('tuto.open ? String(Array.from(tuto.querySelectorAll("[data-paso]")).filter((x) => x.getClientRects().length).map((x) => x.dataset.paso)) : "cerrado"');
const guardado = (o) => o.js(`localStorage.getItem('panel-inversion:tutorial')`);
const tecla = async (o, key, mas = {}) => { for (const type of ['keyDown', 'keyUp']) await o.pide('Input.dispatchKeyEvent', {type, key, code: key, windowsVirtualKeyCode: {ArrowLeft: 37, ArrowRight: 39, Escape: 27, Tab: 9}[key], ...mas}); await espera(150); };
const hasta = async (o, n) => { while (+(await paso(o)) < n) await o.pulsa('#tuto-sig'); };

const primera = async (o) => {
  await o.ve(); o.espera('primera visita: sale la tarjeta, arriba de «Mi cartera», y nada la tapa', await ve(o, '#tuto-tarjeta') && await o.js('document.querySelector("#cartera > :not([hidden])").id === "tuto-tarjeta" && !document.querySelector("dialog[open]")'));
  await o.recarga(); o.espera('sin contestar, sigue ahí', await ve(o, '#tuto-tarjeta'));
  await o.pulsa('#tuto-no'); o.espera('«No, gracias» la quita', !await ve(o, '#tuto-tarjeta') && await guardado(o) === 'hecho' && await o.js('document.activeElement.id === "h-cartera"')); await o.recarga(); o.espera('y no vuelve', !await ve(o, '#tuto-tarjeta'));
  await o.pulsa('#como-funciona'); o.espera('«Cómo funciona» lo abre desde el principio', await paso(o) === '1');
  await o.js('restablece()'); await o.pulsa('#tuto-saltar'); await o.js('restablece()'); o.espera('«Restablecer» la vuelve a ofrecer', await ve(o, '#tuto-tarjeta') && await guardado(o) === 'otra'); await o.recarga(); o.espera('también al recargar', await ve(o, '#tuto-tarjeta'));
  // Saltar a mitad
  const largo = await o.js('history.length'); await o.pulsa('#tuto-empezar'); await hasta(o, 3); await o.pulsa('#tuto-saltar'); await espera(150); o.espera('saltar a mitad lo cierra sin salir de la pestaña', await paso(o) === 'cerrado' && !await ve(o, '#tuto-tarjeta') && await guardado(o) === 'hecho' && await o.js('!history.state?.tuto && state.tab === "cartera"'), {largo});
  await o.recarga(); o.espera('y no vuelve a salir', !await ve(o, '#tuto-tarjeta'));
  // Terminarlo
  await o.pulsa('#como-funciona'); await hasta(o, 8); o.espera('el último paso: dos botones y nada de «Siguiente»', await ve(o, '#tuto-montar') && await ve(o, '#tuto-jugar') && !await ve(o, '#tuto-sig') && await o.js('document.getElementById("tuto-n").textContent === T("tuto.paso", {n: 8, total: 8})'));
  await o.pulsa('#tuto-jugar'); await espera(200); await o.en('«Jugar una partida» la abre', 'partida'); await o.atras(); await o.en('y «atrás» vuelve a «Mi cartera», no al tutorial', 'cartera'); o.espera('que sigue cerrado', await paso(o) === 'cerrado');
  await o.ve('#hoy'); await o.pulsa('#como-funciona'); await hasta(o, 8); await o.pulsa('#tuto-montar'); await espera(200); await o.en('«Montar mi cartera» lleva a ella', 'cartera'); await o.atras(); await o.en('y «atrás», a donde estaba', 'hoy');
};
const quienVuelve = async (o) => {
  await o.ve('#cartera'); o.espera('con cartera no sale la tarjeta', !await ve(o, '#tuto-tarjeta') && await guardado(o) === 'hecho');
  await o.js(`guarda('carteras', 'c1', {nombre: 'Mía', pesos: {oro: 40, global: 60}, importe: 1000, plazo: 5, creado: new Date().toISOString()})`); await espera(100);
  const foto = () => o.js(`JSON.stringify([state.pesos, state.importe, state.plazo, state.real, localStorage.getItem('panel-inversion:carteras'), JSON.parse(localStorage.getItem('panel-inversion:sesion')).pesos])`), antes = await foto();
  await o.pulsa('#como-funciona'); await hasta(o, 7);
  const ej = await o.js(`[0, 5, 25, 50, 80, 100].map((b) => { const r = document.getElementById('tuto-r'); r.value = b; r.dispatchEvent(new Event('input', {bubbles: true}));
    const I = dash.data('indices').data.filter((x) => x.anos === 5), q = (a, e) => I.find((x) => x.bloque_id === a && x.escenario_id === e).indice, v = ESCS.map((e) => real((b * q('global', e) + (100 - b) * q('liquidez', e)) / 100, 5, e)), t = (id) => document.getElementById('tuto-' + id).textContent;
    return {b, bien: t('peor').includes(F.eur(Math.min(...v))) && t('mejor').includes(F.eur(Math.max(...v))) && t('bolsa') === F.eur(b) && t('liquidez') === F.eur(100 - b), peor: Math.min(...v), mejor: Math.max(...v)}; })`);
  o.espera('el ejemplo sale del motor', ej.every((x) => x.bien), ej); o.espera('más bolsa: peor el peor y mejor el mejor, como dice el paso 3', ej.every((x, i) => !i || (x.peor < ej[i - 1].peor && x.mejor > ej[i - 1].mejor)), ej);
  o.espera('lleva la marca «Supuesto» y en qué euros está', await ve(o, '#tuto-ej .p27-sup') && await ve(o, '#tuto-ej .p27-moneda'));
  o.espera('no toca la cartera en curso ni la guardada', await foto() === antes); await o.pulsa('#tuto-saltar'); await espera(150); await o.recarga(); o.espera('tampoco al recargar', await foto() === antes);
  await o.js(`['sesion', 'carteras', 'visita', 'tutorial'].forEach((k) => localStorage.removeItem('panel-inversion:' + k)); localStorage.setItem('panel-inversion:tema', 'oscuro')`); await o.js('recuerda = () => {}').catch(() => {}); await o.recarga(); o.espera('con una preferencia guardada, tampoco sale', !await ve(o, '#tuto-tarjeta'));
};
const teclado = async (o) => {
  await o.ve('#cartera'); await o.js('document.getElementById("como-funciona").focus()'); await o.pulsa('#como-funciona'); o.espera('el foco va al título', await o.js('document.activeElement.id') === 'h-tuto-1');
  await tecla(o, 'ArrowLeft'); o.espera('en el primero, la flecha atrás no hace nada', await paso(o) === '1'); await tecla(o, 'ArrowRight'); await tecla(o, 'ArrowRight'); o.espera('flecha: siguiente', await paso(o) === '3' && await o.js('document.activeElement.id') === 'h-tuto-3' && await o.js('tuto.getAttribute("aria-labelledby")') === 'h-tuto-3'); await tecla(o, 'ArrowLeft'); o.espera('flecha: atrás', await paso(o) === '2');
  await o.atras(); o.espera('«atrás» del navegador retrocede un paso', await paso(o) === '1'); await o.atras(); o.espera('y en el primero cierra sin salir de la página', await paso(o) === 'cerrado' && (await o.donde()).tab === 'cartera' && await o.js('document.activeElement.id') === 'como-funciona');
  await o.pulsa('#como-funciona'); await hasta(o, 4); for (let i = 0; i < 3; i++) await o.atras(); o.espera('tres «atrás» seguidos, tres pasos', await paso(o) === '1'); await hasta(o, 7);
  await o.js('document.getElementById("tuto-r").focus()'); await tecla(o, 'ArrowRight'); o.espera('en el deslizador, las flechas lo mueven', await paso(o) === '7' && await o.js('document.getElementById("tuto-r").value') === '55' && /55/.test(await o.js('document.getElementById("tuto-r").getAttribute("aria-valuetext")')));
  const fuera = []; for (let i = 0; i < 14; i++) { await tecla(o, 'Tab'); if (!await o.js('document.activeElement === document.body || tuto.contains(document.activeElement)')) fuera.push(await o.js('document.activeElement.id')); } o.espera('el foco no sale del tutorial', !fuera.length, fuera);
  await o.pulsa('#tuto-glos'); o.espera('el glosario, con sus diez palabras', await paso(o) === 'glosario' && await o.js('document.querySelectorAll(".p27-glos dt").length') === 10); await o.pulsa('#tuto-atras'); o.espera('y se vuelve al mismo paso', await paso(o) === '7');
  await tecla(o, 'Escape'); o.espera('Escape lo cierra y devuelve el foco', await paso(o) === 'cerrado' && await o.js('document.activeElement.id') === 'como-funciona' && await o.js('!history.state?.tuto'));
  await o.pulsa('#como-funciona'); await o.pulsa('#tuto-sig'); await o.js('tuto.dispatchEvent(new Event("cancel", {cancelable: true}))'); await espera(150); o.espera('el gesto de atrás que llega como «cancel» retrocede', await paso(o) === '1'); await o.js('tuto.close()'); await espera(200); o.espera('si lo cierra el navegador, no quedan pasos en el historial', await o.js('!history.state?.tuto') && await guardado(o) === 'hecho');
  // Las mismas palabras al dejar pulsado: una sola versión.
  const expl = await o.js(`(() => { const t = (s) => { const q = explDe(document.querySelector(s)); return q && T(q.clave); }, g = (x) => T('glos.' + x + '.que'); return [t('.p27-sup') === g('supuesto'), t('#plazo-bar .p27-plz') === g('plazo'), t('#catalogo-abrir') === g('activo'), t('[data-lectura^="tipo"], [data-lectura="tipos"]') === g('tipos'), GLOSARIO.every((x) => g(x) !== 'glos.' + x + '.que' && T('glos.' + x) !== 'glos.' + x)]; })()`); o.espera('las explicaciones usan los textos del glosario', expl.every(Boolean), expl);
};
const bloqueado = async (o) => {
  await o.pide('Page.addScriptToEvaluateOnNewDocument', {source: 'Object.defineProperty(window, "localStorage", {get() { throw new DOMException("bloqueado", "SecurityError"); }})'}); await o.ve();
  o.espera('sin almacenamiento sale la tarjeta', await ve(o, '#tuto-tarjeta')); await o.pulsa('#tuto-empezar'); await hasta(o, 8); await o.pulsa('#tuto-montar'); await espera(200); o.espera('se puede terminar y no vuelve en esta visita', await paso(o) === 'cerrado' && !await ve(o, '#tuto-tarjeta')); await o.pulsa('#como-funciona'); o.espera('y volver a abrir', await paso(o) === '1');
};
const aspecto = async (o) => {
  await o.ve(); o.estrecha = await o.js('innerWidth < 380'); for (const tema of ['claro', 'oscuro']) {
    await o.js(`window.tema.pon('${tema}'); tutoGuarda('otra'); tutoTarjeta()`); const c = await o.js(`(() => { const t = document.getElementById('tuto-tarjeta'), b = Array.from(document.querySelectorAll('#tuto-tarjeta button, #como-funciona')); return {sale: document.documentElement.scrollWidth > innerWidth, bajos: b.filter((x) => x.offsetHeight < 44 || x.offsetWidth < 44).map((x) => x.id), nombre: document.getElementById('como-funciona').textContent.trim(), alto: t.offsetHeight}; })()`);
    o.espera(tema + ': la tarjeta y el botón caben, con 44 px', !c.sale && !c.bajos.length && c.nombre && c.alto < 260, c);
    await o.pulsa('#como-funciona'); for (const p of ['1', '2', '3', '4', '5', '6', '7', '8', 'glosario']) {
      if (p === 'glosario') await o.pulsa('#tuto-glos'); else if (p !== '1') await o.pulsa('#tuto-sig');
      const r = await o.js(`(() => { const s = tuto.querySelector('[data-paso="${p}"]'), d = tuto.getBoundingClientRect(), b = Array.from(tuto.querySelectorAll('button, input')).filter((x) => x.getClientRects().length), c = document.getElementById('tuto-c'), L = (v) => { const k = document.createElement('canvas').getContext('2d', {willReadFrequently: true}); k.fillStyle = v; k.fillRect(0, 0, 1, 1); const q = Array.from(k.getImageData(0, 0, 1, 1).data).slice(0, 3).map((n) => { n /= 255; return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]; }, f = L(getComputedStyle(tuto).backgroundColor);
        const textos = Array.from(s.querySelectorAll('h2, p:not(:has(.p27-chip)), dt, dd, small')).filter((x) => x.textContent.trim()).map((x) => { const t = L(getComputedStyle(x).color); return (Math.max(t, f) + 0.05) / (Math.min(t, f) + 0.05); });
        return {frases: s.querySelectorAll(':scope > p').length, dibujo: s.querySelectorAll(':scope > svg path').length, dentro: d.left >= 0 && d.right <= innerWidth && d.top >= 0 && d.bottom <= innerHeight, bajos: b.filter((x) => x.offsetHeight < 44 || x.offsetWidth < 44).map((x) => x.id), ancho: c.scrollWidth > c.clientWidth, baja: c.scrollHeight - c.clientHeight, contraste: Math.min(...textos), pie: document.querySelector('.p27-tuto-p').getBoundingClientRect().bottom <= innerHeight}; })()`);
      o.espera(tema + ', paso ' + p + ': dentro de la pantalla, con 44 px y contraste', r.dentro && !r.bajos.length && !r.ancho && r.contraste >= 4.5 && r.pie, r); if (p !== 'glosario') o.espera(tema + ', paso ' + p + ': un dibujo y tres frases, sin desplazar (menos el ejemplo, en la pantalla más estrecha)', r.dibujo === 1 && r.frases === 3 && (r.baja <= 1 || (p === '7' && o.estrecha)), r);
    }
    await o.pulsa('#tuto-saltar'); await espera(150);
  }
  const malas = await o.js(`Object.entries(I18N_TUTO).filter(([, v]) => /conviene|oportunidad|es momento|recomend|garanti|invest now|should buy/i.test(v)).map(([k]) => k)`.replace('I18N_TUTO', `Object.fromEntries(Array.from({length: 8}, (_, i) => ['t', 'a', 'b', 'c'].map((x) => ['tuto.' + (i + 1) + '.' + x, T('tuto.' + (i + 1) + '.' + x)])).flat().concat(GLOSARIO.map((g) => [g, T('glos.' + g + '.que')])))`)); o.espera('sin consejos ni promesas', !malas.length, malas);
};
const N = {nueva: true};
await Promise.all([recorre('primera', 1366, 'es', primera, N), recorre('teclado', 1366, 'en', teclado), recorre('vuelve', 1366, 'es', quienVuelve)]);
await Promise.all([recorre('bloqueado', 380, 'es', bloqueado, N), recorre('380 es', 380, 'es', aspecto, N), recorre('320 en', 320, 'en', aspecto, {nueva: true, alto: 740})]);
await Promise.all([recorre('1000 es', 1000, 'es', aspecto, N), recorre('1200 es', 1200, 'es', aspecto, N), recorre('1920 en', 1920, 'en', aspecto, N)]);
acaba('Tutorial');
