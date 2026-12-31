// Comprueba «Mi cartera» y el catálogo en un Chromium sin ventana: node scripts/cartera-prueba.mjs
// Mira las filas, los importes reales, los escenarios desde lo invertido, comparar carteras, la píldora «desde que la creaste», el tamaño y las zonas de toque.
import {recorre, acaba} from './navegador.mjs';

const uso = async (o) => {
  await o.ve('#cartera'); const pesos = () => o.js('JSON.stringify([state.pesos, Array.from(state.candados)])');
  o.espera('una fila por activo', await o.js('document.querySelectorAll("#constructor .p27-blk").length === Object.keys(state.pesos).length'));
  await o.pulsa('#constructor .p27-blk[data-b="oro"] [data-candado]'); await o.pulsa('#constructor .p27-blk[data-b="global"] [data-paso="5"]');
  o.espera('el botón «+» y el candado funcionan', await o.js('state.candados.has("oro") && state.pesos.global === 30'), await pesos());
  o.espera('mover el deslizador no rehace la fila', await o.js('(() => { const c = document.querySelector("#constructor .p27-blk[data-b=ia]"), r = c.querySelector("input"); r.value = 20; r.dispatchEvent(new Event("input", {bubbles: true})); return c.isConnected && state.pesos.ia === 20; })()'));
  await o.recarga(); o.espera('al recargar sigue el reparto', await o.js('state.pesos.ia === 20 && state.candados.has("oro")'));
  await o.js('document.getElementById("cartera-nombre").value = "Prueba"'); await o.js('document.getElementById("cartera-guardar").click()'); await o.js('new Promise((r) => setTimeout(r, 100))');
  o.espera('guardar una cartera la guarda, con su nombre', await o.js('guardadas("carteras").length === 1 && guardadas("carteras")[0].nombre === "Prueba" && guardadas("carteras")[0].w_ia === state.pesos.ia')); await o.recarga(); o.espera('y sigue ahí al recargar', await o.js('guardadas("carteras").length === 1 && document.querySelectorAll("[data-cartera]").length === 1'));
  await o.pulsa('#catalogo-abrir'); await o.js('document.querySelector("#catalogo [data-b=bitcoin] [data-anade]").focus()'); await o.pulsa('#catalogo [data-b="bitcoin"] [data-anade]');
  o.espera('añadir desde el catálogo', await o.js('state.pesos.bitcoin === 5 && document.activeElement.matches("#catalogo [data-b=bitcoin] [data-quitar]")')); await o.pulsa('#catalogo [data-b="bitcoin"] [data-quitar]'); o.espera('quitar', await o.js('!("bitcoin" in state.pesos)'));
  await o.js('guarda("propios", "propio_1", {nombre: "Mi piso", bien: 5, normal: 2, mal: -3}).then(() => { dialogo.close(); anadeActivo("propio_1"); })');
  o.espera('el activo propio dice que es una estimación', await o.js('document.querySelector("#constructor .p27-blk[data-b=propio_1]").textContent.includes(T("propio.marca"))'));
  o.espera('con la cartera vacía no quedan filas', await o.js('(() => { state.pesos = {}; redibuja(); return !document.querySelector("#constructor .p27-blk") && !document.getElementById("cartera-vacia").hidden; })()'));
};
// Los importes: en cada fila, sobre lo puesto en ese activo; en «Por plazo» y en el catálogo, sobre la casilla. En «Invertir» no se lee «100 €».
const importes = async (o) => {
  await o.ve('#cartera');
  for (const [importe, real] of [[50000, true], [1200, false]]) {
    const r = await o.js(`(() => { state.importe = ${importe}; state.real = ${real}; ponImporte(); redibuja(); const mal = [], num = (t) => t.replace(/[^0-9.,€▲▼]/g, '');
      for (const f of document.querySelectorAll('#constructor .p27-blk')) { const b = f.dataset.b, eur = state.importe * state.pesos[b] / 100, r = rangos().find((x) => x.a.id === b), t = num(f.querySelector('.p27-blk-x').textContent); const debe = [r.min, r.max].map((v) => (v >= 100 ? '▲' : '▼') + num(F.eur(eur * v / 100))); if (!debe.every((d) => t.includes(d)) || num(f.querySelector('.p27-blk-v').textContent).indexOf(num(F.eur(eur))) < 0) mal.push(b + ' ' + t + ' / ' + debe); }
      const suma = d3.sum(Object.keys(state.pesos), (b) => rangos().find((x) => x.a.id === b).rs.find((x) => x.escenario_id === 'pinchazo').indice * state.importe * state.pesos[b] / 1e4), fin = caminos().find((c) => c.id === 'pinchazo').valores.at(-1).y; if (Math.abs(suma - fin) > 1) mal.push('las filas no suman el total: ' + suma + ' y ' + fin);
      const g = rangos().find((x) => x.a.id === 'oro'), ficha = document.querySelector('#c-rango [data-b=oro]').textContent; if (!ficha.includes(F.eur(g.min * state.importe / 100)) || !ficha.includes(F.eur(g.h.p.peor * state.importe / 100))) mal.push('Por plazo: ' + ficha.slice(0, 200));
      document.getElementById('catalogo-abrir').click(); const c = document.querySelector('#catalogo [data-b=oro]').textContent; if (!c.includes(F.eur(g.max * state.importe / 100)) || !c.includes(F.eur(state.importe))) mal.push('catálogo: ' + c); dialogo.close();
      const cien = [...document.querySelectorAll('#cartera, #plazo, #partida, #catalogo')].flatMap((p) => p.textContent.match(/.{30}([^0-9.]100 €|€100[^0-9,]).{10}/g) || []); if (cien.length) mal.push('dice 100 €: ' + cien[0]);
      return mal; })()`);
    o.espera('importes reales con ' + importe, !r.length, r);
  }
  // Escenarios: desde la raya del centro, pérdidas a la izquierda y ganancias a la derecha, con signo y flecha.
  const b = await o.js(`Array.from(document.querySelectorAll('#res-barras .p27-row')).map((f) => { const t = f.querySelector('.p27-track').getBoundingClientRect(), x = f.querySelector('.p27-bar'), m = t.left + t.width / 2, v = f.querySelector('.p27-val').textContent; x.style.transition = 'none'; const r = x.getBoundingClientRect(); return {gana: /▲ \\+/.test(v), pierde: /▼ -/.test(v), bien: r.height > 8 && (/▲/.test(v) ? Math.abs(r.left - m) < 2 && r.right <= t.right + 1 : Math.abs(r.right - m) < 2 && r.left >= t.left - 1)}; })`);
  o.espera('las barras salen de lo invertido', b.length === 5 && b.every((x) => x.bien && x.gana !== x.pierde), b);
};
const comparar = async (o) => {
  const ve = (s) => o.js(`document.querySelector(${JSON.stringify(s)}).getClientRects().length > 0`);
  await o.ve('#cartera'); o.espera('comparar no sale vacío', !await ve('#comparar') && !await ve('#comp-res'));
  await o.pulsa('#comp-abrir'); o.espera('se abre al pulsar, para guardar', await ve('#cartera-guardar') && !await ve('#comp-bloque')); await o.pulsa('#cartera-guardar'); o.espera('con una no se compara', !await ve('#comp-bloque'));
  await o.pulsa('[data-plantilla="defensivo"]'); await o.pulsa('#cartera-guardar'); await o.js('new Promise((r) => setTimeout(r, 100))'); o.espera('con dos, sí', await ve('#comp-bloque')); await o.pulsa('#comp-lista button'); o.espera('la tabla lleva «Desde que la creaste»', await ve('#t-comp [data-desde]'));
  await o.pulsa('#comparar [data-vuelve]'); o.espera('y se cierra', !await ve('#comparar')); await o.ve('#comparar'); o.espera('el enlace directo la abre', await ve('#comparar'));
  await o.ve('#partida'); o.espera('comparar partidas no sale vacío', !await ve('#partidas') && await o.js('document.getElementById("part-abrir").getAttribute("aria-disabled") === "true"'));
  await o.ve('#cartera'); await o.pulsa('#constructor [data-b="oro"] .p27-blk-g a'); await o.js('new Promise((r) => setTimeout(r, 200))'); await o.js('0'); o.espera('«Qué hizo otras veces» lleva a su tabla', await o.js('state.tab === "historico" && document.getElementById("veces").getBoundingClientRect().top < innerHeight'));
  await o.ve('#cartera'); o.espera('sale en los activos con datos y sin cifras', await o.js('plantilla("equilibrado"); anadeActivo("cobre"); anadeActivo("plata"); (() => { const con = [...document.querySelectorAll("#constructor .p27-blk")].filter((f) => f.querySelector(".p27-blk-g a")).map((f) => f.dataset.b).sort().join(); return con === dash.data("veces").data.activos.map((x) => x.id).sort().join() && !/[0-9]/.test(document.querySelector(".p27-blk-g a").textContent); })()'));
};
// La píldora: cuenta exacta con precios de prueba, activos sin serie, cambio de reparto y lo que se guarda.
const desde = async (o) => {
  await o.ve('#cartera'); const pone = (c) => o.js('(() => { const g = dash.data("seguimiento").data; g.splice(0, g.length, {id: "liquidez", fecha: "2026-12-30", fuente: "F", url: "https://example.org", puntos: [["2026-12-01", 100], ["2026-12-10", 101], ["2026-12-30", 102.01]]}, {id: "oro", fecha: "2026-12", fuente: "F", url: "https://example.org", puntos: [["2026-11", 100], ["2026-12", 90]]}); ' + c + ' redibuja(); return document.getElementById("desde-b").textContent; })()');
  const ve = (s) => o.js(`document.querySelector(${JSON.stringify(s)}).getClientRects().length > 0`), txt = () => o.js('document.getElementById("desde-b").textContent'), grupos = () => o.js('Object.fromEntries([...document.querySelectorAll("#desde-lista ul")].map((u) => [u.dataset.grupo, u.children.length]))');
  o.espera('el día en que se crea aún no hay datos', (await txt()).startsWith(await o.js('T("desde.aun")')));
  // La diaria parte del último dato anterior (101 a 102,01: +1 %); el oro espera la media del mes e IA no tiene serie. La cifra es la de la parte medida, sin repartirla entre todo.
  const t = await pone('state.importe = 1000; state.pesos = {liquidez: 50, oro: 30, ia: 20}; state.creada = {fecha: "2026-12-12", pesos: {...state.pesos}};'); o.espera('dice el cambio de la parte medida y cuánto pesa', /^▲ \+1,0\s%/.test(t) && t.includes(await o.js('T("desde.parte", {parte: F.pct0(50)})')), t);
  o.espera('la lista empieza cerrada', !(await ve('#desde-det'))); await o.pulsa('#desde-b'); const g = await grupos(); o.espera('al pulsar, los tres grupos', await ve('#desde-det') && g.dato === 1 && g.espera === 1 && g.sin === 1 && await o.js('document.getElementById("desde-b").getAttribute("aria-expanded") === "true"'), g);
  o.espera('cada activo con dato lleva sus fechas y el resto dice qué le falta', await o.js('(() => { const u = (g) => document.querySelector("#desde-lista [data-grupo=" + g + "]").textContent; return u("dato").includes(fechaCorta("2026-12-30")) && u("espera").includes(fechaCorta("2026-12")) && u("sin").includes(T("desde.fila.sin")); })()'));
  await o.pulsa('[data-desde-en="eur"]'); const e = await txt(); o.espera('en euros, los de esa parte', /^▲ \+5/.test(e) && e.includes('€'), e); await o.pulsa('[data-desde-en="pct"]');
  const poco = await pone('state.pesos = {liquidez: 49, ia: 51}; state.creada = {fecha: "2026-12-12", pesos: {...state.pesos}};'), color = await o.js('(() => { const a = document.querySelector("#desde-b span"), b = document.getElementById("desde-b"), x = getComputedStyle(a), y = getComputedStyle(b); return x.color === y.color && x.fontWeight === y.fontWeight; })()'); o.espera('con menos de la mitad medida, texto normal sin flecha ni color', /^\+1,0\s%/.test(poco) && color, poco);
  const m = await pone('state.creada = {fecha: "2026-11-20", pesos: {liquidez: 50, oro: 50}}; state.pesos = {liquidez: 50, oro: 50};'); o.espera('con la media del mes de partida, sí', m.startsWith('▼ -4,0') && m.includes(await o.js('F.pct0(100)')), m);
  // Las bolsas, con el índice mensual del Banco Mundial: esperan hasta que salga un mes posterior al de creación; la europea no tiene.
  const bolsas = await o.js(`(() => { const b = dash.data('bolsa').data, s = b.map((x) => ({valores: x.valores, hasta: x.hasta})), p = {global: 50, europa: 25, emergentes: 25}, antes = cambioDesde(p, '2099-01-01'), n = b[0].valores.length, mes = cambioDesde(p, b[0].hasta + '-10'), u = b[0].valores[n - 1]; b[0].valores = b[0].valores.concat(u * 1.1); b[0].hasta = '2026-09'; const luego = cambioDesde(p, s[0].hasta + '-10'); b.forEach((x, i) => Object.assign(x, s[i])); return {espera: antes.espera, sin: antes.sin, parte: antes.parte, mes: mes.parte, luego: [luego.x, luego.parte], aun: desdeCifra(antes, 1000).textContent === T('desde.aun'), dice: document.getElementById('desde-que').textContent.includes(T('desde.bolsas'))}; })()`);
  o.espera('las bolsas esperan su primer dato y la europea no se sigue', bolsas.espera === 0.75 && bolsas.sin === 0.25 && !bolsas.parte && !bolsas.mes && bolsas.aun && bolsas.dice, bolsas); o.espera('con un mes más, cuentan', Math.abs(bolsas.luego[0] - 0.1) < 1e-4 && bolsas.luego[1] === 0.5, bolsas);
  await o.pulsa('#constructor [data-b="oro"] [data-paso="5"]'); o.espera('al cambiar los pesos pregunta', await o.js('!document.getElementById("desde-pregunta").hidden && state.creada.pesos.oro === 50'));
  await o.pulsa('#desde-sigue'); o.espera('seguir conserva la fecha', await o.js('document.getElementById("desde-pregunta").hidden && state.creada.fecha === "2026-11-20" && state.creada.pesos.oro === 55'));
  await o.pulsa('#constructor [data-b="oro"] [data-paso="5"]'); await o.pulsa('#desde-hoy'); o.espera('reiniciar cuenta desde hoy', await o.js('state.creada.fecha === hoyISO() && state.creada.pesos.oro === 60'));
  await o.js('state.creada.fecha = "2026-12-05"; recuerda()'); await o.recarga(); o.espera('la fecha se recuerda en el navegador', await o.js('state.creada.fecha === "2026-12-05"')); o.espera('la explicación dice que no es un producto real', await o.js('document.getElementById("desde-que").textContent.includes(T("desde.que"))'));
};
const aspecto = async (o) => {
  for (const tema of ['claro', 'oscuro']) { await o.ve('#cartera'); const r = await o.js(`(() => { window.tema.pon("${tema}"); ponReparto(Object.fromEntries(catalogo().map((a) => [a.id, 1]))); state.importe = 500000; ponImporte(); redibuja(); const fs = [...document.querySelectorAll('#constructor .p27-blk')];
    return {ancho: innerWidth, n: fs.length, sale: document.documentElement.scrollWidth > innerWidth, corta: fs.filter((f) => f.scrollWidth > f.clientWidth + 1).map((f) => f.dataset.b), bajos: fs.flatMap((f) => [...f.querySelectorAll('button, input')]).filter((b) => { const x = b.getBoundingClientRect(); return x.height < 43.5 || x.width < 43.5; }).length, alto: Math.max(...fs.map((f) => f.getBoundingClientRect().height)), fijo: innerWidth < 900 || getComputedStyle(document.getElementById('resultado')).position === 'sticky'}; })()`);
    const c = await o.js(`(() => { const x = (s) => document.querySelector('#plazo-bar ' + s).getBoundingClientRect(), a = x('.p27-plz-o'), b = x('.p27-input'), r = x('.p27-plz-r'); return {pisa: a.right > b.left + 1 && a.left < b.right && a.bottom > b.top && a.top < b.bottom, desliz: r.width, fuera: b.right > innerWidth}; })()`);
    o.espera(tema + ': el plazo y el importe no se pisan', !c.pisa && c.desliz >= 60 && !c.fuera, c);
    o.espera(tema + ': caben, con 44 px y sin salirse', r.n === 12 && !r.sale && !r.corta.length && !r.bajos && r.alto < 170 && r.fijo, r); }
};
await Promise.all([recorre('uso', 1366, 'es', uso), recorre('importes', 1366, 'es', importes), recorre('comparar', 1366, 'es', comparar), recorre('desde', 1366, 'es', desde), recorre('es, 375 px', 375, 'es', aspecto), recorre('en, 320 px', 320, 'en', aspecto), recorre('en, 1366 px', 1366, 'en', aspecto)]);
acaba('Cartera');
