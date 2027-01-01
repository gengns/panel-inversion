// Comprueba en un Chromium sin ventana la zona «Explorar»: node scripts/explorar-prueba.mjs
// En «Histórico», que el gráfico va lo primero, empieza donde empiezan las series y su frase sale de los datos; en «Cadenas», la vista con la que se abre cada una, su resumen y la marca de medida comercial.
import {recorre, acaba, espera} from './navegador.mjs';

const mira = (ancho) => async (o) => {
  await o.ve('#historico'); await espera(200);
  const caja = (s) => o.js(`(() => { const b = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return {x: b.left, y: b.top + scrollY, d: b.right, h: b.height}; })()`);
  const graf = await caja('#graf'), lado = await caja('#graf-lado');
  o.espera('el gráfico se ve al entrar', graf.y < 850 * 0.75, graf);
  o.espera(ancho >= 1000 ? 'las series, a la izquierda del gráfico' : 'las series, debajo del gráfico', ancho >= 1000 ? lado.d <= graf.x && lado.y < graf.y : lado.y > graf.y + graf.h, [graf, lado]);
  const f = await o.js("(() => { const p = document.querySelector('[data-draw=\"graf-conclusion\"]'); return {t: p.textContent, y: p.getBoundingClientRect().bottom + scrollY}; })()");
  // La frase, calculada aquí por otro camino: con los valores que valen 100 al empezar.
  const cuenta = await o.js(`(() => { const q = vistas(trazadas()).filter((x) => x.s.familia !== 'precios'), fin = Math.min(...q.map((x) => x.ultimo.m)); return q.map((x) => F.eur(x.vals.filter((p) => p.y != null && p.m <= fin).at(-1).y)).sort((a, b) => a.replace(/\\D/g, '') - b.replace(/\\D/g, '')); })()`);
  o.espera('la frase va encima y lleva el peor y el mejor resultado', f.y <= graf.y && f.t.includes(cuenta[0]) && f.t.includes(cuenta.at(-1)) && !/[{}]|undefined|NaN/.test(f.t), [f, cuenta]);
  o.espera('junto a la frase, que el pasado no predice y qué cifra usa precios medios', await o.js("(() => { const p = document.querySelector('[data-draw=\"graf-media\"]').parentElement; return p.checkVisibility() && p.textContent.includes(T('hist.no_predice')) && p.textContent.includes(T('serie.bolsa', {pais: T('pais.USA')})); })()"));
  o.espera('«Más opciones» empieza cerrado', await o.js("!document.getElementById('graf-opciones').open && !document.getElementById('graf-ajustes').checkVisibility()"));
  const falta = await o.js("(() => { const d = document.getElementById('graf-opciones'); d.open = true; const r = ['[name=log]', '[name=base]', '[data-lee]', '#graf-rec', '#graf-curva'].filter((s) => !d.querySelector(s)?.checkVisibility()); d.open = false; return r; })()");
  o.espera('y dentro están escala, base 100, lectura, recesiones y curva', !falta.length, falta);
  // El dibujo empieza donde empiezan las series, sin un trozo vacío.
  const hueco = (id) => o.js(`(() => { state.graf.series = ${JSON.stringify(id)}; state.graf.ocultas = []; state.graf.desde = 1950; state.graf.hasta = null; grafCambia(); const s = document.querySelector('#graf svg[role=img]').getBoundingClientRect(), xs = [...document.querySelectorAll('#graf .p27-serie path')].map((p) => p.getBoundingClientRect()); return {izq: (Math.min(...xs.map((x) => x.left)) - s.left) / s.width, der: (s.right - Math.max(...xs.map((x) => x.right))) / s.width}; })()`);
  for (const s of [['ipca', 'oro'], ['bolsa_USA'], ['liquidez', 'cobre'], ['bolsa_ESP', 'bolsa_DEU']]) { await o.js(`state.real = ${!s.includes('ipca')}`); const h = await hueco(s); o.espera('sin hueco al principio ni al final: ' + s, h.izq < 0.2 && h.der < 0.12, h); }
  await o.js("state.real = true; state.graf.series = ['ipc_de']; grafCambia()"); o.espera('solo con precios, no hay frase ni error', await o.js("document.querySelector('[data-draw=\"graf-conclusion\"]').textContent === ''"));
  // La bolsa mensual del Banco Mundial: serie aparte, con su aviso a la vista, sin unirla a la anual y cortada donde falta un mes.
  await o.js("state.real = true; state.graf.series = ['gem_alta', 'gem_desarrollo', 'bolsa_USA']; state.graf.desde = 1950; grafCambia()");
  const gem = await o.js("(() => { const a = document.querySelector('[data-draw=graf-gem]'), t = trazadas().series, g = dash.data('largas').data.find((s) => s.id === 'gem_alta'); return {ve: a.getClientRects().length > 0, titulo: a.querySelector('strong').textContent === T('graf.gem.aviso.titulo'), fin: t.map((q) => q.ultimo.m), hueco: g.pts.find((p) => p.m === 2018 * 12).v, fuente: document.querySelector('[data-draw=graf-fuentes]').textContent.includes('Global Economic Monitor')}; })()");
  o.espera('la bolsa mensual lleva su aviso y su fuente', gem.ve && gem.titulo && gem.fuente, gem); o.espera('no se une a la anual, que acaba en 2020, ni rellena enero de 2018', gem.fin[0] > 2026 * 12 && gem.fin[2] === 2020 * 12 + 11 && gem.hueco === null, gem);
  await o.js("(() => { const f = dash.data('largas').data.find((s) => s.id === 'inflacion').pts, m = f.splice(-6); grafCambia(); window._m = m; })()"); o.espera('sin inflación de un mes, la línea acaba antes y no da error', await o.js("(() => { const u = trazadas().series[0].ultimo, f = dash.data('largas').data.find((s) => s.id === 'inflacion').pts, bien = Number.isFinite(u.y) && u.m === f.at(-1).m; f.push(...window._m); grafCambia(); return bien; })()"));
  await o.js("state.graf.series = ['oro']; grafCambia()"); o.espera('sin ella, el aviso no sale', await o.js("document.querySelector('[data-draw=graf-gem]').hidden")); o.espera('con una sola serie, la frase la nombra', await o.js("(() => { const t = document.querySelector('[data-draw=\"graf-conclusion\"]').textContent; return t.includes(T('serie.oro')) && t.includes(F.eur(vistas(trazadas())[0].ultimo.y)); })()"));
  o.espera('el histórico no se sale', await o.js('document.documentElement.scrollWidth <= innerWidth'));
  // Cadenas.
  await o.ve('#cadenas'); const cs = await o.js('cadenas().map((c) => c.id)');
  for (const id of cs) {
    await o.js(`(() => { const o = document.querySelector('[data-cad-cual="${id === cs[0] ? cs[1] : cs[0]}"]'); o.click(); document.querySelector('[data-cad-cual="${id}"]').click(); })()`); await espera(120);
    const c = await o.js(`(() => { const c = cadena(), ns = c.nodos.filter((n) => n.capa), qs = ns.filter(cadPregunta), r = document.querySelector('[data-draw="cad-resumen"]'), a = document.querySelector('[data-draw="cad-ojo"]');
      const parte = {coste: ns.filter((n) => n.padres.some((p) => p.peso)).length / ns.length, estrechez: qs.reduce((s, n) => s + 3 - cadNivel(n).faltan, 0) / 3 / qs.length, fabrica: qs.filter((n) => cadPais(n)).length / qs.length};
      return {id: c.id, vista: state.cad.vista, parte, texto: r.checkVisibility() && r.textContent === c.resumen[dash.idioma], antes: !a.checkVisibility() || r.getBoundingClientRect().bottom <= a.getBoundingClientRect().top, ancho: document.documentElement.scrollWidth <= innerWidth}; })()`);
    o.espera(id + ': se abre donde tiene más datos', c.id === id && c.parte[c.vista] === Math.max(...Object.values(c.parte)), c); o.espera(id + ': el resumen, a la vista y antes de los avisos', c.texto && c.antes, c); o.espera(id + ': nada se sale', c.ancho);
  }
  // El aviso propio de la fusión se ve en todas las vistas, y su frase la enlaza con la nuclear en los dos sentidos.
  await o.js(`document.querySelector('[data-cad-cual="fusion"]').click()`); await espera(120);
  const fu = await o.js("(() => { const a = document.querySelector('[data-draw=\"cad-ojo\"]'), ve = CAD_VISTAS.map((v) => { document.querySelector('[data-cad-vista=\"' + v + '\"]').click(); return a.checkVisibility() && a.textContent.includes(cadena().aviso[dash.idioma]); }), ir = (id) => { const b = document.querySelector('.p27-cad-frente [data-cad-a^=\"' + id + '/\"]'); if (!b) return false; b.click(); return state.cad.cadena === id; }; return {ve, peso: cadena().nodos.every((n) => n.padres.every((p) => !p.peso)), ida: ir('nuclear'), vuelta: ir('fusion')}; })()");
  o.espera('fusión: su aviso, en todas las vistas, y el enlace con la nuclear', fu.ve.every(Boolean) && fu.peso && fu.ida && fu.vuelta, fu); await o.js(`document.querySelector('[data-cad-cual="${cs.at(-1)}"]').click()`); await espera(120);
  const m = await o.js("(() => { const s = document.querySelector('[data-draw=\"cad-leyenda\"] .p27-cad-sello'), li = s?.closest('li'); return {icono: !!s?.querySelector('svg path'), signo: document.getElementById('cadenas').textContent.includes('§'), foco: li?.tabIndex === 0, expl: li?.dataset.expl}; })()");
  o.espera('la medida comercial lleva un dibujo y se explica', m.icono && !m.signo && m.foco && m.expl === 'expl.cad.medida', m);
  await o.js("document.querySelector('[data-draw=\"cad-leyenda\"] .p27-cad-sello').closest('li').focus()"); await espera(700);
  o.espera('con el teclado sale su explicación', await o.js("(() => { const e = document.getElementById('expl'); return e.checkVisibility() && e.textContent.includes(T('expl.cad.medida')); })()"), await o.js("document.getElementById('expl').outerHTML.slice(0, 200)"));
  const e = await o.js("(() => { const d = document.querySelector('[data-draw=\"cad-estados\"]').closest('details'); d.open = true; const usados = new Set(cadenas().flatMap((c) => Object.values(c.fuentes).map((f) => f.estado))), t = d.textContent; return [...usados].filter((x) => !t.includes(T('expl.estado.' + x))); })()");
  o.espera('cada marca de fuente tiene su explicación también escrita', !e.length, e);
};
await Promise.all([recorre('es 1366 px', 1366, 'es', mira(1366)), recorre('en 380 px', 380, 'en', mira(380)), recorre('en 1920 px', 1920, 'en', mira(1920))]);
acaba('Explorar');
