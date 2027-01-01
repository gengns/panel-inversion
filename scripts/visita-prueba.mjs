// Comprueba «Qué ha cambiado desde tu última visita» y la entrada con la cartera vacía en un Chromium sin ventana: node scripts/visita-prueba.mjs
// Mira la primera visita, sin cambios, cada tipo de cambio, el dato que falta, la recarga antes de seis horas, «Visto», el almacenamiento bloqueado, los dos idiomas, los dos temas y las zonas de toque.
import {recorre, espera, acaba} from './navegador.mjs';

const H = 36e5;
const ve = (o, s) => o.js(`(() => { const e = document.querySelector(${JSON.stringify(s)}); return !!e && e.checkVisibility(); })()`);
const guardado = (o) => o.js('JSON.parse(localStorage.getItem("panel-inversion:visita"))');
// Deja lo guardado como si la última vez hubiera sido hace `horas` y cambia los últimos estados con `cambio` (código; `a` son esos estados). Después, recarga.
const vuelve = async (o, horas, cambio = '') => { await o.js(`(() => { const k = 'panel-inversion:visita', v = JSON.parse(localStorage.getItem(k)), a = v.ahora; v.hora = Date.now() - ${horas * H}; ${cambio}; localStorage.setItem(k, JSON.stringify(v)); })()`); await o.recarga(); };
const lineas = (o) => o.js(`Array.from(document.querySelectorAll('.p27-visita-l a'), (a) => ({t: a.textContent, a: a.getAttribute('href'), lec: a.dataset.visitaLectura || ''}))`);
// Un estado anterior distinto en todo. La curva y la tensión se dan la vuelta, y la inflación queda por debajo del 2 %.
const TODO = `a.alarmas.a1 = false; for (const id of ['curva_usa', 'curva_euro', 'ciss']) a.lecturas[id].e = a.lecturas[id].e === 'si' ? 'no' : 'si'; for (const id of ['m1', 'm3']) a.lecturas[id].e = a.lecturas[id].e === 'mas' ? 'menos' : 'mas'; Object.assign(a.lecturas.tipo_bce, {e: '9', v: 9}); Object.assign(a.lecturas.tipo_fed, {e: '9-9.25', v: 9, b: 9.25}); for (const id of ['ipc_euro', 'ipc_usa']) Object.assign(a.lecturas[id], {e: 0, v: 1.9}); a.informe = '2026-01-01'; Object.keys(a.noticias).forEach((l) => { a.noticias[l] = []; }); a.supuestos['pinchazo-oro'] = '0,0,0,0,0,0'`;
const ALARMA = `guarda('alarmas', 'a1', {indicador: 'us10y', condicion: 'sube', nivel: 0.01, creado: new Date().toISOString()})`;

// Informe, titulares e inflación de prueba, con fecha de hoy: así el resultado no depende de lo que haya en data/ cada día.
const FIJOS = `(() => { const hoy = new Date().toISOString().slice(0, 10), antes = window.fetch, punto = (n, activos) => { const t = {titular: 'Titular ' + n, hecho: 'Hecho.', lectura: 'Lectura.'}; return {fecha: hoy, activos, escenarios: [], es: t, en: t, fuentes: [], cifras: [], opiniones: [], agencia: null}; };
  const pon = {informes: () => [{fecha: hoy, revisado: true, alias: 'prueba', puntos: [punto('uno', ['oro', 'global']), punto('dos', ['ia']), punto('tres', ['cuantica'])]}], noticias: (d, en) => [0, 1, 2].map((i) => ({id: 'p' + i, fecha: hoy, titular: 'Titular', por_que: '', afecta: en ? 'Gold and Cash' : 'Oro y Liquidez', fuente: 'Medio', url: 'https://example.org/'})), termometro: (d) => d.map((x) => (/^ipc/.test(x.id) ? {...x, valor: 3.7} : x))};
  window.fetch = async (u, ...q) => { const a = await antes(u, ...q), k = String(u).match(/(\\w+)\\.json$/); return k && pon[k[1]] ? new Response(JSON.stringify(pon[k[1]](await a.json(), /\\/en\\//.test(u)))) : a; }; })()`;
const fija = (o) => o.pide('Page.addScriptToEvaluateOnNewDocument', {source: FIJOS});

const casos = async (o) => {
  await fija(o);
  // Primera visita: no sale; solo se guarda el punto de partida.
  await o.ve('#cartera'); let v = await guardado(o); o.espera('la primera visita no enseña nada', !await ve(o, '#visita')); o.espera('y guarda el punto de partida', v.base === null && v.hora > 0 && Object.keys(v.ahora.lecturas).length === 9 && Object.keys(v.ahora.supuestos).length === await o.js('dash.data("supuestos").data.length + ESCS.length'), v && Object.keys(v.ahora.lecturas));
  await vuelve(o, 1); o.espera('recargar en la primera visita tampoco', !await ve(o, '#visita'));
  // Sin cambios: una línea.
  await vuelve(o, 7); const hace7 = await o.js(`(() => { const d = new Date(JSON.parse(localStorage.getItem('panel-inversion:visita')).desde); return T('visita.sin', {fecha: F.date(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'))}); })()`);
  o.espera('sin cambios, una línea con la fecha', await ve(o, '#visita-sin') && !await ve(o, '#visita-det') && await o.js('document.getElementById("visita-sin").textContent') === hace7, hace7);
  // Un cambio de estado, con el antes y el ahora, y solo ese.
  await vuelve(o, 7, `a.lecturas.curva_usa.e = a.lecturas.curva_usa.e === 'si' ? 'no' : 'si'`); let l = await lineas(o);
  o.espera('un cambio de estado, con el antes y el ahora', l.length === 1 && l[0].lec === 'curva_usa' && l[0].a === '#lectura' && await o.js(`(() => { const t = ${JSON.stringify(l[0]?.t || '')}, si = termoDe('curva_usa').valor < 0; return t.includes(T('visita.lectura', {lectura: visitaNombre('curva_usa'), antes: T(si ? 'visita.curva.no' : 'visita.curva.si'), ahora: T(si ? 'visita.curva.si' : 'visita.curva.no')})) && t.includes(termoFecha(termoDe('curva_usa'))); })()`), l);
  o.espera('sale abierto', await o.js('document.getElementById("visita-det").open'));
  await vuelve(o, 5.9); o.espera('recargar antes de seis horas no borra el resumen', (await lineas(o)).length === 1); await vuelve(o, 5.9); o.espera('ni hacerlo otra vez', (await lineas(o)).length === 1);
  // «Visto» lo pliega, también al recargar, hasta que haya algo nuevo.
  await o.pulsa('#visita-visto'); o.espera('«Visto» lo pliega y deja el foco en la cabecera', await o.js('!document.getElementById("visita-det").open && document.activeElement.matches("#visita-det summary")')); await o.recarga(); o.espera('y sigue plegado al recargar', await o.js('!document.getElementById("visita-det").open') && await ve(o, '#visita-det summary'));
  await o.js('document.querySelector("#visita-det summary").click(); redibuja()'); o.espera('se puede volver a abrir a mano', await o.js('document.getElementById("visita-det").open'));
  await vuelve(o, 1, `v.visto.lecturas.tipo_bce.e = v.base.lecturas.tipo_bce.e = '9'; v.visto.lecturas.tipo_bce.v = v.base.lecturas.tipo_bce.v = 9`); o.espera('con algo nuevo se abre otra vez', await o.js('document.getElementById("visita-det").open') && (await lineas(o)).length === 2);
  await vuelve(o, 7); o.espera('pasadas seis horas empieza otra visita', await ve(o, '#visita-sin'));
  // Una cifra que se mueve sin cambiar de estado no es un cambio.
  await vuelve(o, 7, 'a.lecturas.curva_usa.v += 0.1; a.lecturas.ciss.v += 0.001'); o.espera('mover una cifra sin cambiar de estado no cuenta', await ve(o, '#visita-sin'));
  // Un dato que falta: ni sale ahora ni, al volver, como si fuera nuevo.
  const falta = await o.js(`(() => { const t = dash.data('termometro').data, i = t.findIndex((x) => x.id === 'tipo_bce'), r = t[i], m = dash.data('mercado').data.slice(); _visita.base = JSON.parse(JSON.stringify(_visita.ahora)); t.splice(i, 1); t.find((x) => x.id === 'm1').valor = null; dash.data('tension').data[0].semanas.splice(-1, 1, null); dash.data('noticias').data.length = 0; dash.draw('visita'); return {sin: !document.getElementById('visita-sin').hidden, queda: ['tipo_bce', 'm1', 'ciss'].every((k) => k in _visita.ahora.lecturas) && _visita.ahora.noticias.es.length > 0}; })()`);
  o.espera('un dato que falta no es un cambio y conserva su último estado', falta.sin && falta.queda, falta);
  await vuelve(o, 7, 'delete a.lecturas.tipo_fed; delete a.supuestos["pinchazo-oro"]; a.noticias = {}'); o.espera('uno que no se conocía antes, tampoco', await ve(o, '#visita-sin'), await lineas(o));
  // Una alarma: cuenta la que ha saltado, no la que se crea ya cumplida ni la que se borra.
  await o.js(ALARMA); await espera(100); o.espera('una alarma recién creada que ya se cumple no cuenta', (await guardado(o)).ahora.alarmas.a1 === true && await ve(o, '#visita-sin')); await vuelve(o, 7); o.espera('ni en la visita siguiente', await ve(o, '#visita-sin'));
  await vuelve(o, 7, 'a.alarmas.a1 = false'); l = await lineas(o); o.espera('la que ha saltado, sí', l.length === 1 && l[0].a === '#alarmas', l);
  // La inflación, por umbrales.
  const ipc = await o.js(`(() => { const f = (x, y) => { const a = JSON.parse(JSON.stringify(_visita.ahora)), b = JSON.parse(JSON.stringify(a)); a.lecturas.ipc_euro = visitaLectura({id: 'ipc_euro', valor: x}); b.lecturas.ipc_euro = visitaLectura({id: 'ipc_euro', valor: y}); return visitaCambios(a, b).map((c) => c.t).join(); }; return {igual: f(2.9, 2.1), justo: f(2.9, 3), sube: f(2.9, 3.1), dos: f(1.9, 3.5), baja: f(4.1, 3.9), sube3: T('visita.cruza.sube', {v: F.pct0(3)}), baja4: T('visita.cruza.baja', {v: F.pct0(4)})}; })()`);
  o.espera('la inflación cuenta al cruzar el 2, el 3 o el 4 %', !ipc.igual && !ipc.justo && ipc.sube.endsWith(ipc.sube3) && ipc.dos.endsWith(ipc.sube3) && ipc.baja.endsWith(ipc.baja4), ipc);
  // Todo a la vez: cinco líneas, en su orden, y el resto a un clic.
  await vuelve(o, 7, TODO); l = await lineas(o); const orden = l.map((x) => x.lec || x.a);
  o.espera('en su orden', orden.join() === ['#alarmas', 'curva_usa', 'curva_euro', 'm1', 'm3', 'tipo_bce', 'tipo_fed', 'ipc_euro', 'ipc_usa', 'ciss', '#informe-card', '#titulares-card', '#que-escenarios'].join(), orden);
  o.espera('cinco a la vista y el resto a un clic', await o.js('document.querySelectorAll("#visita-l a").length === 5 && !document.getElementById("visita-resto").open && document.getElementById("visita-mas").textContent === T("visita.mas", {n: 8})'));
  const cuentas = await o.js(`(() => { const mia = Object.keys(state.pesos), r = informesHechos()[0], n = dash.data('noticias').data.filter((x) => BLOQUES_TITULAR.some((b) => mia.includes(b) && x.afecta.includes(T('noticias.bloque.' + b)))).length, t = (h) => document.querySelector('.p27-visita-l a[href="' + h + '"]').textContent; return {inf: r.puntos.filter((p) => p.activos.some((b) => mia.includes(b))).every((p) => t('#informe-card').includes(p.es.titular)) && !!document.querySelector('[href="#informe-card"] .p27-chip') && t('#informe-card').includes(T(r.revisado ? 'informe.revisado' : 'informe.sin_revisar')), tit: n > 1 && t('#titulares-card').includes(T('visita.titulares', {n})), sup: t('#que-escenarios').includes(nomEsc('pinchazo')) && !t('#que-escenarios').includes(nomEsc('manada')) && t('#que-escenarios').includes(F.date(inflacionDe('pinchazo').cambio)), fecha: [...document.querySelectorAll('.p27-visita-l a')].every((a) => /20\\d\\d/.test(a.lastChild.textContent))}; })()`);
  o.espera('el informe con su marca y sus puntos, los titulares contados, los supuestos y una fecha en cada línea', Object.values(cuentas).every(Boolean), cuentas);
  const solo = await o.js(`(() => { ponReparto({bitcoin: 100}); redibuja(); const r = [!document.querySelector('.p27-visita-l [href="#titulares-card"]'), document.querySelector('[href="#informe-card"]').textContent.includes(T('visita.informe.toca', {n: informesHechos()[0].puntos.filter((p) => p.activos.includes('bitcoin')).length, total: informesHechos()[0].puntos.length}))]; plantilla('equilibrado'); return r; })()`); o.espera('solo cuenta lo que toca a la cartera', solo.every(Boolean), solo);
  // Cada línea lleva a su sitio.
  for (const [s, id, tab] of [['[href="#alarmas"]', 'alarmas', 'alarmas'], ['[data-visita-lectura="tipo_bce"]', 'lectura', 'hoy'], ['[data-visita-lectura="ciss"]', 'tension', 'hoy'], ['[href="#informe-card"]', 'informe-card', 'hoy'], ['[href="#titulares-card"]', 'titulares-card', 'hoy'], ['[href="#que-escenarios"]', 'que-escenarios', 'cartera']]) {
    await o.ve('#cartera'); await o.pulsa('.p27-visita-l ' + s); await espera(150); const d = await o.js(`(() => { const e = document.getElementById('${id}'), r = e.getBoundingClientRect(); return {tab: state.tab, ve: e.checkVisibility() && r.top < innerHeight && r.bottom > 0, graf: !/^(lectura|tension)$/.test('${id}') || !!e.querySelector('.p27-lienzo svg')}; })()`); o.espera('lleva a #' + id, d.tab === tab && d.ve && d.graf, d);
  }
  await o.ve('#cartera'); await o.pulsa('.p27-visita-l [data-visita-lectura="tipo_bce"]'); await o.atras(); await o.en('y «atrás» vuelve', 'cartera');
  // «Restablecer» lo borra y vuelve a ser la primera visita.
  await o.pulsa('#restablecer'); o.espera('restablecer lo avisa', await o.js('/última visita/.test(document.getElementById("restablece-nota").textContent)')); await o.pulsa('#restablece-si'); v = await guardado(o); o.espera('y lo borra', !await ve(o, '#visita') && v.base === null && v.visto === null && await o.js('!Object.keys(state.pesos).length'));
  for (const malo of ['{', '[]', '{"hora":1}', '{"hora":1,"base":null,"ahora":{"alarmas":[]}}']) { await o.js(`localStorage.setItem('panel-inversion:visita', ${JSON.stringify(malo)})`); await o.recarga(); o.espera('lo guardado que no vale, como la primera visita: ' + malo, !await ve(o, '#visita') && (await guardado(o)).base === null); }
};
// Con el almacenamiento bloqueado del todo, o que lee y no deja escribir, actúa como en la primera visita.
const bloqueado = async (o) => {
  const pon = async (codigo) => (await o.pide('Page.addScriptToEvaluateOnNewDocument', {source: codigo})).identifier;
  await o.ve('#cartera'); await vuelve(o, 7); o.espera('antes de bloquear sale', await ve(o, '#visita'));
  let s = await pon('Storage.prototype.setItem = () => { throw new Error("lleno"); }'); await o.recarga(); o.espera('si no se puede escribir, no sale', !await ve(o, '#visita') && await ve(o, '#constructor')); await o.pide('Page.removeScriptToEvaluateOnNewDocument', {identifier: s});
  await pon('Object.defineProperty(window, "localStorage", {get() { throw new DOMException("bloqueado", "SecurityError"); }})'); await o.recarga(); o.espera('bloqueado, no sale y la página funciona', !await ve(o, '#visita') && await ve(o, '#cartera-vacia')); await o.pulsa('[data-plantilla="defensivo"]'); o.espera('y se puede empezar', await o.js('state.pesos.liquidez === 30') && !await ve(o, '#visita'));
};
// Quien entra sin cartera la ve vacía, con las plantillas explicadas. Quien ya tiene una no nota nada.
const vacia = async (o) => {
  await o.ve(); await o.en('abre «Mi cartera»', 'cartera');
  o.espera('vacía, con la frase y las cuatro plantillas', await o.js('!Object.keys(state.pesos).length && [...document.querySelectorAll("[data-plantilla]")].filter((b) => b.checkVisibility()).length === 4 && document.getElementById("cartera-vacia").textContent.trim() === T("cartera.vacia")') && await ve(o, '#cartera-vacia') && await ve(o, '#catalogo-abrir'));
  await o.pide('Emulation.setTouchEmulationEnabled', {enabled: true});
  for (const p of ['defensivo', 'equilibrado', 'crecimiento', '@iguales']) {
    const [x, y] = await o.js(`(() => { const r = document.querySelector('[data-plantilla="${p}"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`); await o.pide('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]}); await espera(700);
    const t = await o.js('(() => { const e = document.getElementById("expl"); return e.hidden ? "" : e.textContent; })()'); await o.pide('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await espera(150); o.espera('dejar pulsada «' + p + '» la explica y no la pone', t === await o.js(`T('${p === '@iguales' ? 'plantilla.iguales.que' : 'plantilla.que'}')`) && await o.js('!Object.keys(state.pesos).length'), t);
  }
  await o.pide('Emulation.setTouchEmulationEnabled', {enabled: false}); await o.pulsa('[data-plantilla="@iguales"]'); o.espera('a partes iguales, sin activos, no hace nada', await o.js('!Object.keys(state.pesos).length && document.querySelector("[data-plantilla=\\"@iguales\\"]").getAttribute("aria-disabled") === "true"'));
  for (const t of ['plazo', 'partida', 'historico', 'hoy']) { await o.pulsa('[data-z="' + {plazo: 'invertir', partida: 'invertir', historico: 'explorar', hoy: 'actualidad'}[t] + '"]'); await o.pulsa('#tab-' + t); o.espera(t + ' se ve con la cartera vacía', (await o.donde()).panel === t && await o.js(`!/NaN|undefined/.test(document.getElementById('${t}').innerText)`)); }
  await o.recarga(); o.espera('al recargar sigue vacía', await o.js('!Object.keys(state.pesos).length')); await o.ve('#cartera'); await o.pulsa('[data-plantilla="equilibrado"]'); o.espera('una plantilla la llena', await o.js('plantillaPuesta() === "equilibrado" && state.creada.fecha === hoyISO() && document.querySelector("[data-plantilla=\\"@iguales\\"]").getAttribute("aria-disabled") === "false"'));
  await o.recarga(); o.espera('y se recuerda', await o.js('plantillaPuesta() === "equilibrado"')); await o.js('localStorage.setItem("panel-inversion:sesion", JSON.stringify({pesos: {oro: 40, global: 60}, candados: ["oro"]})); _lista = false'); await o.recarga(); o.espera('quien ya tenía cartera la conserva', await o.js('state.pesos.oro === 40 && state.pesos.global === 60 && state.candados.has("oro")'));
};
const aspecto = async (o) => {
  await fija(o);
  await o.ve('#cartera'); await o.js(ALARMA); await vuelve(o, 7, TODO);
  for (const tema of ['claro', 'oscuro']) {
    const r = await o.js(`(() => { window.tema.pon('${tema}'); document.getElementById('visita-det').open = document.getElementById('visita-resto').open = true; const v = document.getElementById('visita'), lum = (c) => { const x = c.match(/[\\d.]+/g).slice(0, 3).map((n) => { n /= 255; return n <= .03928 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); return .2126 * x[0] + .7152 * x[1] + .0722 * x[2]; }, fondo = lum(getComputedStyle(v).backgroundColor);
      return {n: v.querySelectorAll('a').length, bajos: [...v.querySelectorAll('a, button, summary')].filter((e) => { const b = e.getBoundingClientRect(); return b.height < 43.5 || b.width < 43.5; }).length, sale: document.documentElement.scrollWidth > innerWidth || v.scrollWidth > v.clientWidth, contraste: Math.min(...[...v.querySelectorAll('a, .p27-k')].map((e) => { const l = lum(getComputedStyle(e).color); return (Math.max(l, fondo) + .05) / (Math.min(l, fondo) + .05); })), rojo: v.querySelectorAll('.p27-bad, .p27-ok, .p27-perdida').length, raro: /\\.\\.|\\{\\w+\\}|undefined|NaN|visita\\./.test(v.textContent), consejo: /conviene|oportunidad|es momento|should|opportunity|time to/i.test([...v.querySelectorAll('a')].filter((a) => a.hash !== '#informe-card').map((a) => a.textContent).join()), arriba: v.getBoundingClientRect().top < document.getElementById('constructor').getBoundingClientRect().top}; })()`);
    o.espera(tema + ': cabe, con 44 px, contraste y sin colores de alarma ni consejos', r.n === 13 && !r.bajos && !r.sale && r.contraste >= 4.5 && !r.rojo && !r.raro && !r.consejo && r.arriba, r);
  }
  await o.js('document.querySelector("#visita-det summary").focus()'); for (const type of ['keyDown', 'keyUp']) await o.pide('Input.dispatchKeyEvent', {type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined}); await espera(80); o.espera('se pliega con el teclado', await o.js('!document.getElementById("visita-det").open'));
};
await Promise.all([recorre('casos', 1366, 'es', casos), recorre('bloqueado', 1366, 'es', bloqueado), recorre('vacía, 375 px', 375, 'es', vacia, {nueva: true}), recorre('vacía, en', 1366, 'en', vacia, {nueva: true}), recorre('es, 375 px', 375, 'es', aspecto), recorre('en, 320 px', 320, 'en', aspecto), recorre('en, 1366 px', 1366, 'en', aspecto)]);
acaba('Última visita');
