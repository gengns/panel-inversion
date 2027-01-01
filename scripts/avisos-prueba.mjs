// Comprueba en un Chromium sin ventana que los avisos están a un clic y no se repiten: node scripts/avisos-prueba.mjs
// Mira que «Advertencias» los reúna todos por zona, que no se abra nunca solo, la línea del pie, lo plegado y las marcas de cada bloque.
import {recorre, acaba, espera} from './navegador.mjs';

const TABS = ['cartera', 'plazo', 'partida', 'historico', 'cadenas', 'juntos', 'hoy', 'fondo', 'alarmas', 'fechas'];
const CLAVES = ['escnota.limites', 'plantilla.que', 'plantilla.iguales.que', 'desde.que', 'desde.bolsas', 'peor.no_sumes', 'hist.no_predice', 'graf.aviso', 'graf.fondo.aviso', 'abanico.aviso', 'abanico.cambia', 'veces.aviso', 'veces.aviso.mas', 'veces.aviso.azar', 'veces.aviso.tarde', 'adel.aviso', 'adel.limites', 'cad.aviso.coste', 'cad.aviso.inversion', 'cad.aviso.cifras', 'cad.aviso.fabrica', 'cad.aviso.venta', 'cad.temas.aviso', 'cor.aviso', 'termo.aviso', 'termo.recesion.que', 'termo.liquidez.que', 'termo.tipos.que', 'termo.inflacion.que', 'tension.que', 'informe.aviso.si', 'informe.aviso.no', 'archivo.aviso', 'escnota.ajuste.titulo', 'juego.aviso.titulo', 'real.aviso.titulo', 'aviso.titulo', 'leyenda.supuesto'];
const estreno = async (o) => {
  await o.ve('#hoy'); o.espera('la primera vez no se abre solo', await o.js('!avisos.open && !document.querySelector("dialog[open]")')); await o.en('se ve la pestaña', 'hoy');
  await o.recarga(); o.espera('ni al volver', await o.js('!avisos.open')); await o.ve('#cartera'); o.espera('ni en otra pestaña', await o.js('!avisos.open'));
  o.espera('no hay botón arriba', await o.js('!document.querySelector("#cabecera [data-avisos], #avisos-abrir")')); o.espera('se llaman «Advertencias»', await o.js('document.getElementById("h-avisos").textContent === "Advertencias" && document.querySelector("#pie-aviso [data-avisos]").textContent === "Ver todas las advertencias"'));
};
const mira = async (o) => {
  for (const t of TABS) {
    await o.ve('#' + t); await espera(150);
    const r = await o.js(`(() => { const p = document.getElementById('${t}'), ve = (e) => e.getClientRects().length > 0 && e.checkVisibility();
      const lee = [...p.querySelectorAll('.p27-leer')].filter(ve), chips = (s) => [...p.querySelectorAll(s)].filter(ve), caja = (e) => e.closest('.p27-card, details.p27-more, #juego-inicio') || p, dobles = (s) => { const v = new Map(); chips(s).forEach((c) => v.set(caja(c), (v.get(caja(c)) || 0) + 1)); return [...v].filter(([, n]) => n > 1).map(([c, n]) => c.id + ' ' + c.className + ' ' + n); };
      return {pie: document.getElementById('pie-aviso').textContent.trim().length > 40, abiertos: lee.filter((d) => d.open).length, vacios: lee.filter((d) => d.textContent.trim().length < 40).length, bajos: lee.filter((d) => d.querySelector('summary').getBoundingClientRect().height < 31).length, sup: dobles('.p27-sup'), moneda: dobles('.p27-moneda'), foco: chips('.p27-sup, .p27-moneda').filter((c) => c.tabIndex < 0 && !c.closest('button, a, label, summary')).map((c) => c.outerHTML), sale: document.documentElement.scrollWidth > innerWidth}; })()`);
    o.espera(t + ': línea al pie, plegados con contenido y nada se sale', r.pie && !r.abiertos && !r.vacios && !r.bajos && !r.sale, r);
    o.espera(t + ': «Supuesto» y «euros de hoy», una vez por bloque y con foco', !r.sup.length && !r.moneda.length && !r.foco.length, r);
    await o.pulsa('#pie-aviso [data-avisos]'); await espera(100);
    const a = await o.js(`(() => { const x = avisos.textContent; return {abre: avisos.open, faltan: ${JSON.stringify(CLAVES)}.filter((k) => !x.includes(T(k).replace(/\\{\\d\\}/g, '').trim())), zonas: document.querySelectorAll('#avisos-lista h3').length, huecos: /\\{\\w+\\}|undefined|—\\s*—/.test(x), vacios: [...document.querySelectorAll('#avisos-lista li')].filter((l) => !l.textContent.trim()).map((l) => l.dataset.draw), ancho: avisos.scrollWidth > avisos.clientWidth}; })()`);
    o.espera(t + ': «Advertencias» los tiene todos, por zona', a.abre && !a.faltan.length && a.zonas === 4 && !a.huecos && !a.vacios.length && !a.ancho, a); await o.pulsa('#avisos-cerrar');
  }
  // Lo que se queda corto frente a la historia: una vez arriba, con la cuenta, y una marca en cada tarjeta que lo explica al abrirla.
  await o.ve('#plazo'); const h = await o.js(`(() => { const con = rangos().filter((r) => r.h), n = con.filter(suave).length, t = document.querySelector('[data-draw="hist-aviso"]').textContent, ojos = [...document.querySelectorAll('#c-rango .p27-ojo')]; return {n, cuenta: t.includes(T('hist.principal', {n, total: con.length})), ojos: ojos.length, debe: con.filter((r) => avisosHist(r).length).length, dentro: [...document.querySelectorAll('#c-rango .p27-ficha-a')].every((x) => !x.checkVisibility())}; })()`);
  o.espera('la advertencia sale una vez, con la cuenta, y en las tarjetas solo la marca', h.n > 0 && h.cuenta && h.ojos === h.debe && h.dentro, h);
  // «Más dura que estos escenarios»: la cuenta a cada plazo sale de los supuestos de ahora, también al dejar de descontar la inflación.
  for (const real of [true, false]) { const d = await o.js(`(() => { state.real = ${real}; redibuja(); const t = document.querySelector('#plazo [data-draw="hist-aviso"]').textContent; const v = PLAZOS_DURA.map((n) => { const c = rangos(n).filter((r) => r.h); return [n, c.filter((r) => r.min > historico(r.a.id, n).p.peor).length, c.length]; }); return {t, v, bien: v.every(([n, k, m], i) => t.includes(T(i ? 'hist.dura.plazo.mas' : 'hist.dura.plazo', {plazo: anosTxt(n), n: k, total: m})))}; })()`); o.espera('la historia, más dura: la cuenta de cada plazo, ' + (real ? 'con' : 'sin') + ' descontar', d.bien, d); }
  await o.js('state.real = true; redibuja()');
  await o.js('document.querySelector("#c-rango .p27-ojo").closest("summary").click()'); o.espera('al abrir la tarjeta se lee', await o.js('document.querySelector("#c-rango .p27-ojo").closest("details").querySelector(".p27-ficha-a").checkVisibility()'));
};
await Promise.all([recorre('estreno', 1366, 'es', estreno), recorre('es, 1366 px', 1366, 'es', mira), recorre('en, 375 px', 375, 'en', mira), recorre('en, 1366 px', 1366, 'en', mira)]);
acaba('Advertencias');
