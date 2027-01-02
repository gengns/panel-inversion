// Textos en i18n/*.json (T) y formatos según el idioma activo.
const T = dash.t;
const _formatos = {};
const L = () => _formatos[dash.idioma] || (_formatos[dash.idioma] = (() => {
  const loc = d3.formatLocale({decimal: T('formato.decimal'), thousands: T('formato.miles'), grouping: [3], currency: ['', ''], minus: '-'});
  const f = (e) => loc.format(e);
  return {f0: f(',.0f'), f1: f(',.1f'), f2: f(',.2f'), f3: f(',.3f'), f4: f(',.4f'), s0: f('+,.0f'), s1: f('+,.1f'), meses: T('formato.meses').split(',')};
})());
const f2 = (v) => L().f2(v);
const pc = (t) => T('formato.porcentaje', {v: t});
const F = {
  int: (v) => L().f0(v), d1: (v) => L().f1(v), d2: f2, d3: (v) => L().f3(v), d4: (v) => L().f4(v),
  pct0: (v) => pc(L().f0(v)),
  pct: (v) => pc(L().f1(v)),
  pct2: (v) => pc(L().f2(v)),
  pct3: (v) => pc(L().f3(v)),
  spct0: (v) => pc(L().s0(v)),
  spct: (v) => pc(L().s1(v)),
  eur: (v) => { const t = L().f0(Math.abs(v)); return (v < 0 && /[1-9]/.test(t) ? '-' : '') + T('formato.euros', {v: t}); },
  por: (v) => T('formato.veces', {v: v < 10 ? L().f2(v) : v < 100 ? L().f1(v) : L().f0(v)}),
  veces: (v) => L().f1(v) + '×',
  anos: (v) => T('formato.anos', {v: L().f0(v)}),
  mill: (v) => T('formato.millones', {v: L().f0(v)}),
  date: (v) => {
    const d = new Date(String(v) + 'T00:00:00Z');
    return isNaN(d) ? String(v) : T('formato.fecha', {d: d.getUTCDate(), m: L().meses[d.getUTCMonth()], a: d.getUTCFullYear()});
  },
};
const show = (fmt, v) => {
  if (v == null || v === '') return '—';
  if (!fmt || !F[fmt]) return String(v);
  return fmt === 'date' ? F.date(v) : F[fmt](+v);
};
const pick = (rows, expr) => {
  if (!expr) return null;
  const i = expr.indexOf('=');
  const col = expr.slice(0, i), val = decodeURIComponent(expr.slice(i + 1));
  return rows.find((r) => String(r[col]) === val) || null;
};
let _reco = null; // el recorrido por el panel, mientras dura
const REAL_INICIAL = true; // «Descontar la inflación» al abrir por primera vez y al restablecer
const state = {real: REAL_INICIAL, juegoModo: 'escenario', plazo: 5, importe: 50000, esc: 'ia_sigue', tipo: 'clave', pesos: {}, candados: new Set(), tope: false, tab: 'cartera', cartera: null, tocado: false, orden: 'peor', filtro: '', marca: '', graf: null, cor: null, comp: null, juego: null, cad: {cadena: 'centro_datos', vista: 'coste', nodo: 'centro'}};
const ANIMA = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: no-preference)').matches;
const C = (i) => dash.colors[i % dash.colors.length];
const pon = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
// Verde y ▲ si queda por encima de lo puesto; rojo y ▼ si queda por debajo.
const frente = (v, base, texto) => pon('span', v >= base ? 'p27-ok' : 'p27-bad', (v >= base ? '▲ ' : '▼ ') + texto);

dash.calc('potencial', {
  inputs: ['mercado'],
  // Mediana de objetivos para finales de 2027 dividida entre el último cierre, menos 1, en porcentaje.
  fn: (mercado) => {
    const cierre = mercado.find((r) => r.id === 'sp500');
    const mediana = mercado.find((r) => r.id === 'sp_mediana');
    return cierre && mediana ? (mediana.valor / cierre.valor - 1) * 100 : null;
  },
});
dash.calc('cuota_ia', {
  inputs: ['empleo'],
  // Despidos atribuidos a la IA entre enero y noviembre de 2026 divididos entre todos los anunciados, en porcentaje.
  fn: (empleo) => {
    const ia = empleo.find((r) => r.id === 'ia_2026');
    const total = empleo.find((r) => r.id === 'total_2026');
    return ia && total ? (ia.valor / total.valor) * 100 : null;
  },
});
dash.calc('subida_ia', {
  inputs: ['empleo'],
  // Despidos atribuidos a la IA de enero a noviembre de 2026 frente al mismo periodo de 2025, en porcentaje.
  fn: (empleo) => {
    const ahora = empleo.find((r) => r.id === 'ia_2026');
    const antes = empleo.find((r) => r.id === 'ia_2025');
    return ahora && antes ? (ahora.valor / antes.valor - 1) * 100 : null;
  },
});

dash.draw('num', (el) => {
  const g = dash.data(el.dataset.source);
  el.classList.toggle('dash-skeleton', g.status === 'loading');
  if (g.status !== 'ok') { el.textContent = '—'; return; }
  let v;
  if (el.dataset.field) {
    const r = pick(g.data, el.dataset.where);
    v = r ? r[el.dataset.field] : null;
  } else v = g.data;
  el.textContent = show(el.dataset.fmt, v);
});

// Formato de cada dato de mercado.json; los demás, con dos decimales.
const FMT_MERCADO = {sp500: 'int', sp_mediana: 'int', nasdaq: 'int', oro: 'int', us10y: 'pct2', bund10y: 'pct2', letra12: 'pct3', eurusd: 'd4'};
const DIAS_ANTIGUO = 7;
const cifra = (r) => show(FMT_MERCADO[r.id] || 'd2', r.valor);
// En los textos de data/, {id} es el valor actual de ese dato de mercado.json.
const conMercado = (texto) => texto.replace(/\{(\w+)\}/g, (todo, id) => {
  const r = dash.data('mercado').data.find((x) => x.id === id);
  return r ? cifra(r) : todo;
});

const CHIP = {pesimista: 'p27-bad', cauto: 'p27-mid', constructivo: 'p27-ok'};

dash.draw('tabla', (body) => {
  const table = body.closest('table');
  if (!table) return;
  const g = dash.data(table.dataset.source);
  const cols = Array.from(table.querySelectorAll('thead th')).map((th) => ({field: th.dataset.field, refs: 'refs' in th.dataset, fmt: th.dataset.fmt, right: th.classList.contains('p27-r')}));
  body.replaceChildren();
  if (g.status !== 'ok') {
    if (g.status === 'error') {
      const tr = document.createElement('tr'), td = document.createElement('td');
      td.colSpan = cols.length || 1; td.className = 'p27-err'; td.textContent = T('error.tabla');
      tr.append(td); body.append(tr);
    }
    return;
  }
  let rows = g.data;
  const flt = body.dataset.filter;
  if (flt) {
    const i = flt.indexOf('=');
    const col = flt.slice(0, i);
    const val = flt.slice(i + 1);
    rows = rows.filter((r) => String(r[col]) === val);
  }
  rows.forEach((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = encodeURIComponent(r.id);
    cols.forEach((c) => {
      const td = document.createElement('td');
      if (c.right) td.className = 'p27-r';
      const v = r[c.field];
      if (c.field === 'postura') {
        const s = document.createElement('span');
        s.className = 'p27-chip ' + (CHIP[v] || ''); s.textContent = T('postura.' + v); td.append(s);
      } else td.textContent = conMercado(show(c.fmt, v));
      if (c.refs && r.ref) td.append(refs(r.ref));
      if (c.refs && r.calculo) td.append(calculoDe(r.calculo));
      tr.append(td);
    });
    body.append(tr);
  });
});

// De dónde sale una cifra: los enlaces de data/referencias.json, con su fecha.
function refs(ids) {
  const p = pon('p', 'p27-k p27-de', T('refs.titulo')), R = dash.data('referencias').data;
  ids.forEach((id, i) => { const f = R.find((x) => x.id === id); if (f) p.append(i ? ' · ' : '', enlaceA(f.url, f[dash.idioma]), ' (' + (f.fecha.length > 7 ? F.date(f.fecha) : F.date(f.fecha + '-01').replace(/\b0?1,? /, '')) + ')'); if (f?.agregador) p.append(' ', pon('span', 'p27-chip p27-cad-ojo', T('refs.agregador'))); });
  return p;
}
// Una variación calculada aquí: su marca y los precios de partida y de llegada, que están una sola vez, en data/ano2026.json.
function calculoDe(id) {
  const r = dash.data('ano2026').data.find((x) => x.id === id), k = r.calculo, precio = (v) => T('calculo.' + k.unidad, {v: r.desde.length > 7 ? F.d2(v) : F.d1(v)}), p = pon('p', 'p27-k p27-de');
  p.append(pon('span', 'p27-chip', T('calculo.marca')), ' ', T('calculo.de', {de: precio(k.de), desde: anoDia(r.desde), a: precio(k.a), hasta: anoDia(r.hasta), cambio: F.spct(r.cambio)}));
  if (k.medio) p.append(' ', T('calculo.medio', {fecha: anoDia(k.medio.fecha), v: precio(k.medio.valor), cambio: F.spct((k.medio.valor / k.de - 1) * 100)}));
  return p;
}
dash.draw('refs', (el) => { const d = listo(el, [el.dataset.source, 'referencias']); if (d) el.replaceChildren(refs([...new Set(d[0].flatMap((r) => r.ref || []))])); });

// Cuando todas las cifras de un apartado son de la misma casa, la página lo dice. Se calcula con los nombres de las fuentes, hasta la primera coma: si entra otra, el aviso se quita solo.
const casaDe = (nombre) => nombre.split(/[,:]/)[0].trim();
function unaFuente(nombres) { const s = [...new Set(nombres.map(casaDe))]; return s.length === 1 ? pon('p', 'p27-k p27-una', T('una.fuente', {casa: s[0]})) : null; }
// `data-source`: archivos de datos, o `tablas:id` para una sola tabla. Una cifra pendiente, sin enlace, cuenta como otra fuente.
dash.draw('una-fuente', (el) => {
  const ns = el.dataset.source.split(' '), d = listo(el, [...ns.map((n) => n.split(':')[0]), 'referencias']); if (!d) return;
  const l = dash.idioma, R = d[ns.length], filas = ns.flatMap((n, i) => (n.includes(':') ? d[i].filter((x) => x.id === n.split(':')[1]) : d[i]));
  const p = filas.some((r) => r.estado === 'pendiente') ? null : unaFuente(filas.flatMap((r) => (r.casa ? [r.casa] : r.url ? [r.fuente] : (r.ref || []).map((id) => R.find((x) => x.id === id)[l]))));
  el.hidden = !p; el.replaceChildren(...(p ? [p] : []));
});
// Una tabla de data/tablas.json, con sus textos, sus notas, lo que solo se ha leído en el buscador, su fuente y el aviso de que es la única.
function tablaDe(id, nivel) {
  const l = dash.idioma, t = dash.data('tablas').data.find((x) => x.id === id), s = [pon(nivel, '', t.titulo[l]), ...t.textos.map((x) => pon('p', '', x[l]))];
  t.partes.forEach((p) => {
    const caja = pon('div', 'p27-tablewrap'), tb = pon('table', 'p27-cad-precio p27-tb'), cab = pon('tr'), cabeza = pon('thead'), cuerpo = pon('tbody'), th = (texto, ambito) => { const x = pon('th', '', texto); x.scope = ambito; return x; };
    cab.append(...p.columnas.map((c) => th(c[l], 'col'))); cabeza.append(cab); tb.setAttribute('aria-label', t.titulo[l] + '. ' + p.columnas[0][l]);
    p.filas.forEach((f) => { const tr = pon('tr', f.sub ? 'p27-tb-sub' : ''); tr.append(th(f[l], 'row'), ...f.v.map((v) => pon('td', '', F[p.fmt](v)))); cuerpo.append(tr); });
    tb.append(cabeza, cuerpo); caja.append(tb); s.push(caja);
  });
  t.buscador.forEach((x) => { const p = pon('p', '', x[l] + ' '); p.append(pon('span', 'p27-chip p27-cad-ojo', T('tablas.buscador'))); s.push(p); });
  s.push(...t.notas.map((x) => pon('p', 'p27-k', x[l])));
  const f = pon('p', 'p27-k p27-cad-f'), dia = t.publicado.length > 7, cuando = new Date(t.publicado + (dia ? '' : '-15') + 'T12:00Z').toLocaleDateString(l === 'es' ? 'es-ES' : 'en-US', {...(dia && {day: 'numeric'}), month: 'long', year: 'numeric'});
  conEnlaces(f, T(dia ? 'tablas.publicado.dia' : 'tablas.publicado', {cuando: cuando}), [enlaceA(t.url, t.nombre[l])]); f.append(' ', cadEstado(t.estado));
  if (t.calculado) f.append(' ', pon('span', 'p27-chip', T('cad.calculado')));
  return [...s, f, unaFuente([t.casa])];
}
dash.draw('tabla-fuente', (el) => { if (listo(el, ['tablas'])) el.replaceChildren(...tablaDe(el.dataset.id, el.dataset.nivel || 'h3')); });

function listo(el, sources) {
  const gs = sources.map((s) => dash.data(s));
  el.classList.toggle('dash-skeleton', gs.some((g) => g.status === 'loading'));
  if (gs.every((g) => g.status === 'ok')) return gs.map((g) => g.data);
  el.replaceChildren();
  if (gs.some((g) => g.status === 'error')) {
    const s = document.createElement('span');
    s.className = 'p27-err'; s.textContent = T('error.grafico'); el.append(s);
  } else el.textContent = '—';
  return null;
}

function barras(el, items, o) {
  el.replaceChildren();
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', o.aria || '');
  // Con algún valor negativo, las barras salen de un eje en el cero: negativas a la izquierda y positivas a la derecha.
  const vs = items.flatMap((d) => d.values.map((x) => x.v || 0)), bajo = Math.min(0, d3.min(vs)), eje = bajo < 0, max = o.max || Math.max(0, d3.max(vs)) - bajo || 1, cero = (-bajo / max) * 100;
  const tip = document.createElement('div');
  tip.className = 'p27-tip'; tip.hidden = true;
  items.forEach((d) => {
    const row = document.createElement('div'); row.className = 'p27-row';
    const lab = document.createElement('div'); lab.className = 'p27-lab'; lab.textContent = d.label;
    const track = document.createElement('div'); track.className = 'p27-track';
    const val = document.createElement('div'); val.className = 'p27-val';
    const lines = [d.label];
    d.values.forEach((x) => {
      const b = document.createElement('div'); b.className = 'p27-bar';
      if (x.v == null) { b.classList.add('p27-bar-none'); b.style.width = '1px'; }
      else { const ancho = (Math.abs(x.v) / max) * 100 + '%'; b.style.background = x.color; if (eje) b.style.marginLeft = (x.v < 0 ? cero + (x.v / max) * 100 : cero) + '%'; if (eje || el.dataset.visto || !ANIMA) b.style.width = ancho; else { b.style.width = '0%'; requestAnimationFrame(() => requestAnimationFrame(() => { b.style.width = ancho; })); } }
      track.append(b);
      const s = document.createElement('div');
      s.textContent = x.v == null ? T('sin_dato.corto') : x.t || o.fmt(x.v);
      val.append(s);
      lines.push((x.name ? x.name + ': ' : '') + (x.v == null ? T('sin_dato') : x.t || o.fmt(x.v)));
    });
    if (eje) { const c = pon('div', 'p27-cero'); c.style.left = cero + '%'; track.append(c); }
    if (o.ref != null) {
      const r = document.createElement('div'); r.className = 'p27-ref';
      r.style.left = Math.min(100, (o.ref / max) * 100) + '%';
      track.append(r);
    }
    if (d.note) lines.push(d.note);
    row.append(lab, track, val);
    row.addEventListener('pointerenter', () => {
      tip.replaceChildren();
      lines.forEach((t, i) => {
        const p = document.createElement('div');
        if (i === 0) p.className = 'p27-tip-h';
        p.textContent = t; tip.append(p);
      });
      tip.hidden = false;
    });
    row.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      let x = e.clientX - r.left + 12;
      const y = e.clientY - r.top + 14;
      const tw = tip.offsetWidth;
      if (x + tw > r.width) x = Math.max(0, r.width - tw);
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    });
    row.addEventListener('pointerleave', () => { tip.hidden = true; });
    row.tabIndex = 0; row.setAttribute('role', 'img'); row.setAttribute('aria-label', lines.join('. '));
    row.addEventListener('focus', () => { row.dispatchEvent(new Event('pointerenter')); tip.style.left = '0'; tip.style.top = row.offsetTop + row.offsetHeight + 4 + 'px'; });
    row.addEventListener('blur', () => { tip.hidden = true; });
    el.append(row);
  });
  el.append(tip);
  el.dataset.visto = '1';
}

dash.draw('c-bancos', (el) => {
  const d = listo(el, ['bancos']); if (!d) return;
  barras(el, d[0].map((r) => ({label: r.banco, values: [{v: r.tipo, color: C(0), name: T('comun.hoy')}, {v: r.previsto2027, color: C(1), name: T('bancos.previsto_nombre')}], note: r.detalle})),
    {fmt: F.pct2, aria: T('bancos.aria')});
});

const dosAnos = (medida, claveAria) => (el) => {
  const d = listo(el, ['macro']); if (!d) return;
  const rows = d[0].filter((r) => r.medida === medida);
  barras(el, rows.map((r) => ({label: r.zona, values: [{v: r.a2026, color: C(0), name: '2026'}, {v: r.a2027, color: C(1), name: '2027'}], note: r.fuente})),
    {fmt: F.pct, aria: T(claveAria)});
};
dash.draw('c-pib', dosAnos('pib', 'macro.pib.aria'));
dash.draw('c-infl', dosAnos('inflacion', 'macro.inflacion.aria'));

dash.draw('c-objetivos', (el) => {
  const d = listo(el, ['objetivos', 'mercado']); if (!d) return;
  const cierre = d[1].find((r) => r.id === 'sp500');
  const rows = d[0].slice().sort((a, b) => a.objetivo - b.objetivo);
  if (!cierre) { el.textContent = T('sin_dato'); return; } // sin el último cierre no hay distancia que enseñar
  barras(el, rows.map((r) => { const d = r.objetivo - cierre.valor, p = (d / cierre.valor) * 100; return {label: T('expertos.casa', {casa: r.casa, v: F.int(r.objetivo)}), values: [{v: p, t: T('expertos.distancia', {pct: F.spct(p), puntos: (d > 0 ? '+' : '') + F.int(d)}), color: p < 0 ? 'var(--cds-chart-status-critical)' : C(0), name: T('expertos.frente').replace(/:? *\{v\}/, '')}], note: F.date(r.fecha)}; }), {fmt: F.spct, aria: T('expertos.aria')});
});

dash.draw('c-despidos', (el) => {
  const d = listo(el, ['empleo']); if (!d) return;
  const rows = ['ia_2025', 'ia_2026'].map((id) => d[0].find((r) => r.id === id)).filter(Boolean);
  barras(el, rows.map((r) => ({label: T('empleo.' + r.id), values: [{v: r.valor, color: C(0), name: T('empleo.despidos')}], note: r.fuente})),
    {fmt: F.int, aria: T('empleo.aria')});
});

dash.draw('c-caidas', (el) => {
  const d = listo(el, ['sectores']); if (!d) return;
  const rows = d[0].filter((r) => r.caida != null).sort((a, b) => a.caida - b.caida);
  barras(el, rows.map((r) => ({label: r.sector, values: [{v: r.caida, color: 'var(--cds-chart-status-critical)', name: T('sectores.caida')}], note: r.periodo})),
    {fmt: F.pct, aria: T('sectores.aria')});
});

dash.draw('c-per', (el) => {
  const d = listo(el, ['emergentes']); if (!d) return;
  const rows = ['per_em', 'per_em_media', 'per_world'].map((id) => d[0].find((r) => r.id === id)).filter(Boolean);
  barras(el, rows.map((r) => ({label: r.indicador, values: [{v: r.valor, color: r.id === 'per_em' ? C(0) : 'var(--cds-chart-muted)', name: T('emergentes.per_nombre')}], note: r.nota})),
    {fmt: F.veces, aria: T('emergentes.aria')});
});

dash.draw('c-edad', (el) => {
  const d = listo(el, ['demografia']); if (!d) return;
  const rows = d[0].filter((r) => r.edad_mediana != null).sort((a, b) => a.edad_mediana - b.edad_mediana);
  barras(el, rows.map((r) => ({label: r.zona, values: [{v: r.edad_mediana, color: C(0), name: T('poblacion.edad_nombre')}], note: r.nota})),
    {fmt: F.anos, aria: T('poblacion.edad.aria')});
});

dash.draw('c-pob', (el) => {
  const d = listo(el, ['demografia']); if (!d) return;
  const rows = ['india', 'china', 'eeuu'].map((id) => d[0].find((r) => r.id === id)).filter(Boolean);
  barras(el, rows.map((r) => ({label: r.zona, values: [{v: r.pob_hoy, color: C(0), name: T('comun.hoy')}, {v: r.pob_2100, color: C(1), name: '2100'}], note: r.nota})),
    {fmt: F.mill, aria: T('poblacion.pob.aria')});
});



// Las tres zonas y sus pestañas, en el orden de la barra.
const NAVEGA = {invertir: ['cartera', 'plazo', 'partida'], explorar: ['historico', 'cadenas', 'juntos'], actualidad: ['hoy', 'fondo', 'alarmas', 'fechas']};
const PESTANAS = Object.values(NAVEGA).flat();
const zonaDe = (tab) => Object.keys(NAVEGA).find((z) => NAVEGA[z].includes(tab));
const GRUPOS = ['seguro', 'bolsa', 'apuestas', 'propio'];
// El catálogo sale de data/activos.json; los activos propios, del navegador de cada persona.
const catalogo = () => dash.data('activos').data.concat(guardadas('propios').map((p) => ({id: p.id, grupo: 'propio', nombre: p.nombre, que_es: T('propio.que_es', {bien: F.pct(p.bien), normal: F.pct(p.normal), mal: F.pct(p.mal)})})));
const activo = (id) => catalogo().find((a) => a.id === id);
// Oro, plata y cobre llevan el color y el trazo de su serie del «Histórico». Los demás, un tono de su grupo y un trazo según su puesto en él, sin contar esos tres:
// el de `--grupo-<grupo>-<n>` (base.css) si existe y, si no, una mezcla del color del grupo.
const CON_SERIE = ['oro', 'plata', 'cobre'];
const TONOS = [[100, 'panel'], [66, 'fg'], [70, 'panel'], [38, 'fg'], [84, 'fg']];
const TRAZOS = [null, '7 4', '2 3', '12 3 2 3', '4 2'];
const puesto = (a) => Math.max(0, catalogo().filter((x) => x.grupo === a.grupo && !CON_SERIE.includes(x.id)).findIndex((x) => x.id === a.id));
const trazoActivo = (a) => (CON_SERIE.includes(a.id) ? TRAZO_SERIE[a.id] : TRAZOS[puesto(a) % TRAZOS.length]);
const colorActivo = (a) => {
  if (CON_SERIE.includes(a.id)) return 'var(--serie-' + a.id + ')';
  const n = puesto(a), [p, con] = TONOS[n % TONOS.length], g = '--grupo-' + a.grupo;
  return 'var(' + g + '-' + (n + 1) + ', color-mix(in srgb, var(' + g + ') ' + p + '%, var(--color-' + con + ')))';
};
// Dibujo de línea del activo (data/iconos.json); si no tiene o no existe, el genérico.
function icono(a) {
  const todos = dash.data('iconos').data, i = todos.find((x) => x.id === a.icono) || todos.find((x) => x.id === 'generico');
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'p27-icono'); s.setAttribute('aria-hidden', 'true'); s.dataset.g = a.grupo; s.style.setProperty('--activo', colorActivo(a));
  p.setAttribute('d', i.trazo); s.append(p);
  return s;
}
const nomActivo = (a) => a.nombre + (a.grupo === 'propio' ? ' (' + T('propio.marca') + ')' : '');
const PERFILES = ['defensivo', 'equilibrado', 'crecimiento'];
const ESCS = ['ia_sigue', 'aterrizaje', 'manada', 'estanflacion', 'pinchazo'];
const nomEsc = (id) => T('esc.' + id);
const MAX_ANOS = 10;
// En qué euros está lo que se ve; va junto a las cifras.
const moneda = () => T(state.real ? 'moneda.hoy' : 'moneda.sin');
dash.draw('moneda', (el) => { el.textContent = el.closest('#juego') ? juegoMoneda() : moneda(); });
dash.draw('nota', (el) => { el.textContent = T(el.dataset.nota + (state.real ? '.hoy' : '.sin'), {importe: F.eur(state.importe), plazo: anosTxt(state.plazo)}); });
dash.draw('real', (el) => { el.checked = state.real; });
const tasaDe = (fila, n) => (fila ? +(n <= 5 ? fila['a' + (2026 + n)] : fila.largo) || 0 : 0);
// Con «Descontar la inflación», a cada escenario se le quita la suya, que es un supuesto (data/escenarios.json), y queda en euros de hoy.
const inflacionDe = (esc) => dash.data('escenarios').data.find((x) => x.id === esc);
const real = (v, n, esc) => (state.real ? enHoy(v, n, esc) : v);
const enHoy = (v, n, esc) => {
  const fila = inflacionDe(esc);
  for (let i = 1; i <= n; i++) v /= 1 + tasaDe(fila, i) / 100;
  return v;
};
dash.draw('esc-inflacion', (el) => {
  const f = inflacionDe(el.dataset.esc), p = (x) => (Number.isInteger(x) ? F.pct0(x) : F.pct(x)), v = {largo: p(f.largo)};
  for (let i = 1; i <= 5; i++) v['a' + i] = p(tasaDe(f, i));
  el.textContent = T('escnota.inflacion', v);
});

dash.calc('simulacion', {
  inputs: ['reparto', 'supuestos'],
  // Cada bloque de la plantilla se multiplica cada año por la rentabilidad supuesta de su escenario; desde el sexto año se usa la rentabilidad de largo plazo.
  fn: (reparto, supuestos) => {
    const tasa = {};
    supuestos.forEach((s) => { tasa[s.escenario_id + '|' + s.bloque_id] = s; });
    const escenarios = Array.from(new Set(supuestos.map((s) => s.escenario_id)));
    const perfiles = Array.from(new Set(reparto.map((r) => r.perfil)));
    const filas = [];
    perfiles.forEach((perfil) => {
      const pos = reparto.filter((r) => r.perfil === perfil).map((r) => ({bloque: String(r.id).split('-')[1], euros: +r.euros}));
      const inicial = d3.sum(pos, (p) => p.euros);
      escenarios.forEach((esc) => {
        let porBloque = pos.map((p) => p.euros);
        filas.push({id: perfil + '_' + esc + '_0', perfil: perfil, escenario_id: esc, anos: 0, valor: inicial});
        for (let n = 1; n <= MAX_ANOS; n++) {
          porBloque = porBloque.map((x, i) => x * (1 + tasaDe(tasa[esc + '|' + pos[i].bloque], n) / 100));
          filas.push({id: perfil + '_' + esc + '_' + n, perfil: perfil, escenario_id: esc, anos: n, valor: d3.sum(porBloque)});
        }
      });
    });
    return filas;
  },
});

const tasasPropias = (propios) => propios.flatMap((p) => ESCS.map((e) => {
  const v = +(e === 'ia_sigue' ? p.bien : e === 'aterrizaje' ? p.normal : p.mal) || 0;
  return {id: e + '-' + p.id, escenario_id: e, bloque_id: p.id, a2027: v, a2028: v, a2029: v, a2030: v, a2031: v, largo: v};
}));
// Supuestos del catálogo más los de los activos propios: «bien», «normal» y «mal» según el escenario, igual todos los años.
dash.calc('tasas', {
  inputs: ['supuestos', 'propios'],
  fn: (supuestos, propios) => supuestos.concat(tasasPropias(propios)),
});
dash.calc('indices', {
  inputs: ['tasas'],
  // Lo que valdrían 100 € de cada bloque tras cada año con la rentabilidad supuesta de su escenario.
  fn: (supuestos) => {
    const filas = [];
    supuestos.forEach((s) => {
      let v = 100;
      filas.push({id: s.id + '_0', escenario_id: s.escenario_id, bloque_id: s.bloque_id, anos: 0, indice: 100});
      for (let n = 1; n <= MAX_ANOS; n++) { v *= 1 + tasaDe(s, n) / 100; filas.push({id: s.id + '_' + n, escenario_id: s.escenario_id, bloque_id: s.bloque_id, anos: n, indice: v}); }
    });
    return filas;
  },
});

// El alto de un gráfico: a pantalla completa, el hueco que le deja lo demás; `otros` es lo que ocupa su leyenda si va en la misma caja.
function altoDe(caja, normal, otros = 0) {
  const llena = caja.closest('.p27-llena'); caja.style.setProperty('--otros', otros + 'px');
  return llena ? Math.max(200, caja.clientHeight - otros) : normal;
}
const trazo = (s, ancho = 26) => { const g = d3.create('svg').attr('width', ancho).attr('height', 8).attr('aria-hidden', 'true'); g.append('line').attr('x2', ancho).attr('y1', 4).attr('y2', 4).style('stroke', s.color).style('stroke-width', 3).style('stroke-dasharray', s.dash || null); if (s.marca) g.style('overflow', 'visible').append('path').attr('class', 'p27-dato').attr('d', d3.symbol(s.marca, 50)()).attr('transform', 'translate(' + ancho / 2 + ',4)').style('fill', s.color); return g.node(); };
// --- Resaltar una línea. En cada gráfico (`n`, su dibujo) se resalta la que está más cerca del cursor o del dedo, la señalada en sus botones o en su leyenda, o la elegida con las flechas.
// Con un clic queda fijada (`fija`) y manda sobre lo que se señale (`pasa`), hasta otro clic en ella, en otra línea o fuera.
// Cada dibujo deja en ponVista() su svg, su recuadro de valores, los puntos de sus líneas en píxeles, `lee(px)`, `relee()`, `calla()` y `orden()`: las series de arriba abajo en el punto que se lee.
const CERCA = 20, CERCA_DEDO = 36; // píxeles
const MANDOS = {graf: ['graf-series', 'graf-series-mas', 'graf-leyenda'], 'res-linea': ['res-barras'], 'comp-linea': ['comp-lista'], 'part-linea': ['part-lista'], abanico: ['abanico-series']}; // sus botones y su leyenda
const _luces = {}, _conLuz = new WeakSet();
const luz = (n) => _luces[n] || (_luces[n] = {fija: null, pasa: null, ve: null, raton: null, baja: null, v: null});
const mandosDe = (n) => (MANDOS[n] || []).map((id) => document.getElementById(id)).filter(Boolean);
const serieDe = (e) => { const x = e.target.closest('[data-serie], [data-serie-b]'); return x ? x.dataset.serie || x.dataset.serieB : null; };
const luzDe = (n) => { const l = luz(n), hay = (id) => id != null && !!l.v && l.v.curvas.some((c) => c.id === id); return hay(l.fija) ? l.fija : hay(l.pasa) ? l.pasa : null; };
function alumbra(n) {
  const l = luz(n), id = luzDe(n), cambia = id !== l.ve; l.ve = id; if (!l.v) return;
  l.v.caja.classList.toggle('p27-resaltando', id != null);
  [l.v.caja, ...mandosDe(n)].forEach((z) => z.querySelectorAll('[data-serie], [data-serie-b]').forEach((x) => { const si = id != null && (x.dataset.serie || x.dataset.serieB) === id; x.classList.toggle('p27-elegida', si); x.classList.toggle('p27-fijada', si && id === l.fija); }));
  if (cambia && !l.v.tip.hidden && !l.v.caja.classList.contains('p27-arrastrando')) l.v.relee();
}
const senala = (n, id) => { luz(n).pasa = id; alumbra(n); };
function aLinea(ps, x, y, tope) { // distancia a una línea; un punto nulo es un hueco
  let m = Infinity;
  ps.forEach((b, i) => {
    const a = ps[i - 1] || b; if (!b || Math.max(a[0], b[0]) < x - tope || Math.min(a[0], b[0]) > x + tope) return;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]], f = dx || dy ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))) : 0;
    m = Math.min(m, Math.hypot(a[0] + f * dx - x, a[1] + f * dy - y));
  });
  return m;
}
function masCerca(n, x, y, tope) {
  const l = luz(n), ds = l.v.curvas.map((c) => ({id: c.id, d: aLinea(c.ps, x, y, tope)})), g = d3.least(ds, (c) => c.d), antes = ds.find((c) => c.id === l.ve);
  if (!g || g.d > tope) return null;
  return antes && antes.d <= g.d + 1 ? antes.id : g.id; // donde dos se tocan, no parpadea
}
function ponVista(n, v) {
  const l = luz(n), caja = v.caja; l.v = v; alumbra(n);
  if (_conLuz.has(caja)) return; _conLuz.add(caja);
  const lugar = (e) => { const r = l.v.svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, dentro = (e) => !!l.v && l.v.svg.contains(e.target);
  // En captura, para que el recuadro de valores se escriba ya con la serie resaltada.
  ['pointerdown', 'pointermove'].forEach((t) => caja.addEventListener(t, (e) => {
    if (!dentro(e) || caja.classList.contains('p27-arrastrando') || (n === 'graf' && _grafBase != null)) return;
    const p = lugar(e); if (t === 'pointerdown') l.baja = p;
    l.raton = p; senala(n, masCerca(n, ...p, e.pointerType === 'touch' ? CERCA_DEDO : CERCA));
  }, true));
  caja.addEventListener('pointerleave', () => { l.raton = null; senala(n, null); });
  caja.addEventListener('pointerover', (e) => { if (!dentro(e)) senala(n, serieDe(e)); }); // la leyenda que va en la misma caja
  caja.addEventListener('focusout', () => senala(n, null));
  caja.addEventListener('click', (e) => {
    if (!dentro(e)) return;
    const p = lugar(e), dedo = e.pointerType === 'touch'; if (l.baja && Math.hypot(p[0] - l.baja[0], p[1] - l.baja[1]) > 6) return; // era un arrastre
    const id = masCerca(n, ...p, dedo ? CERCA_DEDO : CERCA); l.fija = id === l.fija ? null : id; alumbra(n);
    if (dedo) { l.raton = p; if (l.fija != null) l.v.lee(p[0]); else l.v.calla(); } // al levantar el dedo, la lectura de la línea fijada se queda
  });
  caja.addEventListener('keydown', (e) => {
    if (!l.v || e.target !== l.v.svg || e.ctrlKey || e.metaKey || e.altKey) return;
    const paso = {ArrowDown: 1, ArrowUp: -1}[e.key], ids = l.v.orden(), id = luzDe(n), i = ids.indexOf(id);
    if (paso && ids.length > 1) { const otra = ids[i < 0 ? (paso > 0 ? 0 : ids.length - 1) : (i + paso + ids.length) % ids.length]; if (l.fija != null) l.fija = otra; else l.pasa = otra; }
    else if ((e.key === 'Enter' || e.key === ' ') && id != null) { l.fija = l.fija === id ? null : id; l.pasa = id; }
    else return;
    e.preventDefault(); l.raton = null; alumbra(n);
  });
}
// Un clic fuera del gráfico y de sus mandos suelta la línea fijada.
document.addEventListener('click', (e) => { if (e.target.closest('.p27-como-c, #recorrido')) return; Object.keys(_luces).forEach((n) => { const l = _luces[n]; if (l.fija == null || !l.v || !e.target.isConnected) return; const z = l.v.caja.closest('.p27-pantalla') || l.v.caja; if (z.contains(e.target) || mandosDe(n).some((m) => m.contains(e.target))) return; l.fija = null; alumbra(n); if (l.v.svg !== document.activeElement) l.v.calla(); }); });
// Las filas del recuadro de valores: `{id, s: {color, dash}, t}`; la resaltada, la primera y en negrita.
function filasTip(n, filas) {
  const id = luzDe(n);
  return filas.filter((f) => f.id === id).concat(filas.filter((f) => f.id !== id)).map((f) => { const d = pon('div', 'p27-tip-f' + (f.id === id ? ' p27-tip-on' : '')); d.append(trazo(f.s, 22), pon('span', '', f.t)); return d; });
}
// El recuadro va al lado contrario del cursor, dentro del gráfico y donde no tape la línea resaltada. Si no cabe sin taparla, se hace más pequeño y, si tampoco, enseña solo esa serie.
function ponTip(n, tip, px, m) { // m: {w, ml, mr, y0, y1}, el sitio que hay dentro del dibujo
  const l = luz(n), v = l.v, r = v.svg.getBoundingClientRect(), c = v.caja.getBoundingClientRect(), id = luzDe(n), linea = id == null ? null : v.curvas.find((x) => x.id === id).ps;
  const [x, y] = l.raton || [px, null], puntos = [];
  if (linea) linea.forEach((b, i) => { const a = linea[i - 1]; if (!b) return; if (!a) { puntos.push(b); return; } const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5)); for (let j = 1; j <= k; j++) puntos.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]); });
  let mejor = null;
  tip.classList.toggle('p27-tip-muchas', tip.querySelectorAll('.p27-tip-f').length > 6 && m.w >= 600);
  for (const modo of linea ? ['', 'p27-tip-min', 'p27-tip-sola'] : ['', 'p27-tip-min']) {
    tip.classList.remove('p27-tip-min', 'p27-tip-sola'); if (modo) tip.classList.add('p27-tip-min', modo);
    tip.style.left = '0'; tip.style.width = ''; const tw = Math.ceil(tip.getBoundingClientRect().width), th = tip.offsetHeight, izq = [x - 16 - tw, m.ml + 2], der = [x + 16, m.w - m.mr - tw], arriba = m.y0 + 2, abajo = Math.max(arriba, m.y1 - th - 2);
    const pasos = (a, b, k) => d3.range(k + 1).map((i) => a + ((b - a) * i) / k), lados = x < (m.ml + m.w - m.mr) / 2 ? der.concat(izq) : izq.concat(der), xs = linea ? lados.concat(pasos(0, m.w - tw, 6)) : lados;
    const ys = !linea ? [arriba] : (y != null && y < (m.y0 + m.y1) / 2 ? [abajo, arriba] : [arriba, abajo]).concat(pasos(0, Math.max(0, m.y1 + 20 - th), 8));
    const sitios = ys.flatMap((b) => xs.map((a) => ({x: Math.max(0, Math.min(m.w - tw, a)), y: b}))).map((s) => {
      const en = (p, aire) => p[0] > s.x - aire && p[0] < s.x + tw + aire && p[1] > s.y - aire && p[1] < s.y + th + aire;
      return {...s, modo: modo, ancho: tw, mal: (s.y + th > m.y1 + 24 ? 1e3 : 0) + puntos.filter((p) => en(p, 4)).length + (en([x, y == null ? s.y : y], 6) ? 1e4 : 0)};
    });
    const s = d3.least(sitios, (q) => q.mal); if (!mejor || s.mal < mejor.mal) mejor = s;
    if (!mejor.mal) break;
  }
  tip.classList.toggle('p27-tip-min', !!mejor.modo); tip.classList.toggle('p27-tip-sola', mejor.modo === 'p27-tip-sola');
  tip.style.width = mejor.ancho + 'px'; tip.style.left = r.left - c.left + mejor.x + 'px'; tip.style.top = r.top - c.top + mejor.y + 'px';
}
const HABIA = (el) => { const a = document.activeElement; return a instanceof SVGElement && el.contains(a); }; // el foco estaba en el dibujo que se va a rehacer
const _leidos = {}; // el punto que se estaba leyendo en cada gráfico, para no perderlo al redibujar
const _zooms = new WeakMap(); // por caja: su tramo de años (`tramo`; null, todo), lo último que se dibujó y su `z` de conZoom()
function zoomLineas(el) {
  let q = _zooms.get(el); if (q) return q;
  q = {tramo: null, todos: null, vista: null, pinta: null}; _zooms.set(el, q);
  q.z = {
    cierra: 0, limites: () => [q.todos[0], q.todos[q.todos.length - 1]], tramo: () => q.tramo || q.z.limites(), vista: () => q.vista, lleno: () => !q.tramo,
    pon: (a, b) => { const [l0, l1] = q.z.limites(); q.tramo = a === l0 && b === l1 ? null : [a, b]; q.pinta(); },
  };
  el.classList.add('p27-zoom'); conZoom(el, q.z); return q;
}
function lineas(el, todas, o) {
  const habia = HABIA(el), nombre = el.dataset.draw, zoom = zoomLineas(el), antes = zoom.todos;
  zoom.todos = o.xs || todas[0].values.map((v) => v.x); zoom.pinta = () => lineas(el, todas, o);
  if (zoom.tramo && (antes.join() !== zoom.todos.join())) zoom.tramo = null; // otro plazo u otra partida: se ve entera
  const [desde, hasta] = zoom.z.tramo(), dentro = (v) => v.x >= desde && v.x <= hasta, series = todas.map((s) => ({...s, values: s.values.filter(dentro)}));
  el.classList.toggle('p27-cerca', !zoom.z.lleno());
  el.replaceChildren();
  const leg = document.createElement('div'); leg.className = 'p27-leg2';
  todas.forEach((s) => {
    const sp = document.createElement('span'); if (s.on) sp.className = 'p27-on'; if (s.id) sp.dataset.serie = s.id;
    sp.append(trazo(s));
    const ult = s.values[s.values.length - 1];
    if (s.icono) sp.append(s.icono);
    sp.append(document.createTextNode(s.name + ': ' + o.fmt(ult.y)));
    leg.append(sp);
  });
  el.append(leg);
  const w = Math.max(240, el.clientWidth || 320), h = altoDe(el, 250, leg.offsetHeight + 8), mt = 10, mb = 24, mr = 12;
  const svg = d3.select(el).append('svg').attr('width', w).attr('height', h).attr('role', 'img').attr('aria-label', o.aria || '');
  const banda = (o.banda || []).filter(dentro), ys = series.flatMap((s) => s.values.map((v) => v.y)).concat(o.base != null ? [o.base] : [], banda.flatMap((b) => [b.min, b.max]));
  const ext = d3.extent(ys), pad = (ext[1] - ext[0]) * 0.08 || Math.abs(ext[1]) * 0.1 || 1;
  const y = d3.scaleLinear().domain([ext[0] - pad, ext[1] + pad]).nice(5).range([h - mb, mt]);
  const ticks = y.ticks(5);
  const med = svg.append('text').attr('class', 'p27-tick');
  let ml = 0;
  ticks.forEach((t) => { med.text(o.tick(t)); ml = Math.max(ml, med.node().getComputedTextLength()); });
  med.remove();
  ml = Math.ceil(ml) + 8;
  const xs = zoom.todos.filter((v) => v >= desde && v <= hasta);
  const x = d3.scaleLinear().domain([desde, hasta]).range([ml + 6, w - mr - 6]);
  const g = svg.append('g');
  ticks.forEach((t) => {
    g.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--cds-chart-grid)');
    g.append('text').attr('class', 'p27-tick').attr('x', ml - 6).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(o.tick(t));
  });
  xs.forEach((v, i) => {
    g.append('text').attr('class', 'p27-tick').attr('x', x(v)).attr('y', h - 6).attr('text-anchor', i === 0 ? 'start' : i === xs.length - 1 ? 'end' : 'middle').text(v);
  });
  if (banda.length) {
    g.append('path').attr('class', 'p27-banda').attr('d', d3.area().x((d) => x(d.x)).y0((d) => y(d.min)).y1((d) => y(d.max))(banda));
    ['min', 'max'].forEach((q) => g.append('path').attr('class', 'p27-banda-b').attr('d', d3.line().x((d) => x(d.x)).y((d) => y(d[q]))(banda)));
  }
  if (o.base != null) g.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(o.base)).attr('y2', y(o.base)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '5 4');
  const line = d3.line().x((d) => x(d.x)).y((d) => y(d.y));
  series.slice().sort((a, b) => (a.on ? 1 : 0) - (b.on ? 1 : 0)).forEach((s) => {
    const gs = g.append('g').attr('class', 'p27-serie').attr('data-serie', s.id || null);
    gs.append('path').attr('d', line(s.values)).style('fill', 'none').style('stroke', s.color).style('stroke-width', s.on ? 3.5 : 2).style('stroke-dasharray', s.dash || null).style('opacity', s.on || !o.resalta ? 1 : 0.75);
    s.values.forEach((v) => { gs.append('circle').attr('cx', x(v.x)).attr('cy', y(v.y)).attr('r', s.on ? 3.5 : 2.5).style('fill', s.color); });
  });
  // Marcas sobre la línea: los años en que se cambió el reparto. Al comparar partidas, del color de cada una.
  (o.marcas || []).filter(dentro).forEach((m) => { g.append('path').attr('class', 'p27-hito p27-serie').attr('data-serie', m.serie || series[0].id).attr('d', d3.symbol(d3.symbolDiamond, 110)()).style('fill', m.color || null).attr('transform', 'translate(' + x(m.x) + ',' + y(m.y) + ')'); });
  if (o.leyendaAbajo) el.append(leg);
  const regla = g.append('line').attr('y1', mt).attr('y2', h - mb).style('stroke', 'var(--cds-chart-axis)').style('display', 'none');
  const tip = document.createElement('div'); tip.className = 'p27-tip'; tip.hidden = true; el.append(tip);
  const lee = (px) => muestra(d3.leastIndex(xs, (v) => Math.abs(x(v) - px)), px);
  let k = Math.max(0, xs.indexOf(_leidos[nombre]));
  const muestra = (nuevo, px) => {
    k = nuevo; _leidos[nombre] = xs[k];
    regla.attr('x1', x(xs[k])).attr('x2', x(xs[k])).style('display', null);
    tip.replaceChildren();
    const hd = document.createElement('div'); hd.className = 'p27-tip-h'; hd.textContent = o.titulo ? o.titulo(xs[k]) : xs[k]; tip.append(hd);
    const filas = series.filter((s) => s.values[k]).map((s) => ({id: s.id, s: s, v: s.values[k].y, t: s.name + ': ' + o.fmt(s.values[k].y)})); if (!o.sinOrden) filas.sort((a, b) => b.v - a.v);
    tip.append(...filasTip(nombre, filas));
    if (o.extra) o.extra(xs[k]).forEach((t) => tip.append(pon('div', '', t)));
    tip.hidden = false;
    ponTip(nombre, tip, px, {w: w, ml: ml, mr: mr, y0: mt, y1: h - mb});
  };
  const calla = () => { tip.hidden = true; regla.style('display', 'none'); };
  const mk = cajaMarca(svg, x, mt, h - mb, (a, b) => [a, b], (a, b, px) => {
    regla.style('display', 'none'); tip.className = 'p27-tip'; tip.style.width = ''; tip.replaceChildren(pon('div', 'p27-tip-h', T('zoom.tramo', {desde: a, hasta: b})));
    tip.hidden = false; tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, px + 10)) + 'px'; tip.style.top = mt + 'px';
  });
  zoom.vista = {svg: svg.node(), x: x, w: w, ml: ml, mr: mr, ano: (v) => v, anoLeido: () => xs[k], lee: lee, calla: calla, ...mk}; // el ratón, los dedos y la rueda los lleva conZoom()
  if (!zoom.z.lleno()) { const b = pon('button', 'p27-ver-todo', T('zoom.todo')); b.type = 'button'; b.addEventListener('click', () => { tramoTodo(zoom.z); zoom.vista.svg.focus({preventScroll: true}); }); el.append(b); }
  // Con el teclado: flechas para pasar de un año a otro.
  svg.attr('tabindex', 0).on('focus', () => muestra(k, x(xs[k]))).on('blur', calla).on('keydown', (e) => {
    const paso = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (!paso) return;
    e.preventDefault(); const n = Math.max(0, Math.min(xs.length - 1, k + paso)); muestra(n, x(xs[n]));
  });
  ponVista(nombre, {caja: el, svg: svg.node(), tip: tip, curvas: series.map((s) => ({id: s.id, ps: s.values.map((v) => [x(v.x), y(v.y)])})), lee: lee, relee: () => muestra(k, x(xs[k])), calla: calla,
    orden: () => series.slice().sort((a, b) => (b.values[k] ? b.values[k].y : -Infinity) - (a.values[k] ? a.values[k].y : -Infinity)).map((s) => s.id)});
  if (habia) svg.node().focus({preventScroll: true});
}


// Reparte `total` puntos enteros entre los bloques en proporción a `pesos` (a partes iguales si todos están a 0); los puntos sueltos del redondeo van a los restos mayores.
function proporcion(bloques, pesos, total) {
  const s = d3.sum(bloques, (b) => pesos[b]);
  const filas = bloques.map((b) => { const v = s ? (pesos[b] * total) / s : total / bloques.length; return {b: b, v: Math.floor(v), resto: v - Math.floor(v)}; });
  let faltan = total - d3.sum(filas, (f) => f.v);
  filas.slice().sort((x, y) => y.resto - x.resto).forEach((f) => { if (faltan > 0) { f.v++; faltan--; } });
  return Object.fromEntries(filas.map((f) => [f.b, f.v]));
}
// Los controles del reparto valen para dos carteras: la de la página (`state`) y la copia con la que se juega (`state.juego.mesa`). `m` es la que se cambia.
const mesaDe = (el) => (el.closest('#juego') ? state.juego && state.juego.mesa : state);
// Reparto antes de empezar a mover un bloque: mientras se mueve el mismo, se calcula desde aquí para que ir y volver deje los demás como estaban.
let arrastre = null;
function mueveActivo(b, pedido, m = state) {
  if (m.candados.has(b)) return false;
  if (!arrastre || arrastre.b !== b || arrastre.m !== m) arrastre = {b: b, m: m, pesos: {...m.pesos}};
  const otros = Object.keys(m.pesos).filter((k) => k !== b);
  const sueltos = otros.filter((k) => !m.candados.has(k)), conPeso = sueltos.filter((k) => arrastre.pesos[k] > 0);
  const libres = conPeso.length ? conPeso : sueltos;
  const hueco = 100 - d3.sum(otros.filter((k) => m.candados.has(k)), (k) => m.pesos[k]);
  const quiere = Math.max(0, Math.min(100, Math.round(pedido)));
  const v = libres.length ? Math.min(quiere, hueco) : hueco;
  if (libres.length) Object.assign(m.pesos, proporcion(libres, arrastre.pesos, hueco - v));
  m.pesos[b] = v; m.cartera = null;
  sincroniza(); redibuja(); tope(v !== quiere);
  return v === quiere;
}
function anadeActivo(id, m = state) {
  if (id in m.pesos) return;
  if (!Object.keys(m.pesos).length) { ponReparto({[id]: 100}, false, m); m.cartera = null; sincroniza(); redibuja(); return; }
  m.pesos[id] = 0; arrastre = null;
  mueveActivo(id, 5, m); arrastre = null;
}
// Al quitar un activo, su peso pasa a los demás; si están todos con candado, se queda. El último deja la cartera vacía.
function quitaActivo(id, m = state) {
  if (!(id in m.pesos)) return true;
  const fijo = m.candados.delete(id);
  if (Object.keys(m.pesos).length > 1 && !mueveActivo(id, 0, m)) { if (fijo) m.candados.add(id); sincroniza(); tope(true); return false; }
  delete m.pesos[id]; arrastre = null; m.cartera = null; tope(false);
  sincroniza(); redibuja();
  return true;
}
function tope(si) { state.tope = si; dash.draw('tope'); }
dash.draw('tope', (el) => { el.textContent = state.tope ? T('reparto.tope') : ''; });
// Cambia el reparto entero (plantilla o cartera guardada): solo activos que existen y con peso, a 100 y sin candados.
function ponReparto(pesos, conCeros, m = state) {
  const ids = Object.keys(pesos).filter((b) => activo(b));
  const conPeso = ids.filter((b) => +pesos[b] > 0), van = conPeso.length && !conCeros ? conPeso : ids;
  if (!van.length) return false;
  m.pesos = proporcion(van, Object.fromEntries(van.map((b) => [b, Math.max(0, +pesos[b] || 0)])), 100);
  m.candados.clear(); arrastre = null; tope(false);
  return true;
}
function desdeMolde(molde, a) {
  const e = document.getElementById(molde).content.firstElementChild.cloneNode(true);
  e.dataset.b = a.id;
  e.querySelectorAll('[data-i18n]').forEach((x) => { x.textContent = T(x.dataset.i18n); delete x.dataset.i18n; });
  e.querySelectorAll('[data-i18n-aria]').forEach((x) => { x.setAttribute('aria-label', T(x.dataset.i18nAria, {activo: a.nombre})); delete x.dataset.i18nAria; });
  return e;
}
// Ilustración grande de un activo (data/ilustraciones.json): la del activo o, si no tiene, la de su grupo.
function ilustracion(a) {
  const todas = dash.data('ilustraciones').data, i = todas.find((x) => x.id === a.id) || todas.find((x) => x.id === a.grupo);
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 120 72'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', i.trazo); s.append(p);
  return s;
}
function ponNombre(el, a, solo) {
  el.replaceChildren(...(solo ? [] : [icono(a)]), a.nombre);
  if (a.grupo === 'propio') { const m = document.createElement('span'); m.className = 'p27-chip p27-marca'; m.textContent = T('propio.marca'); el.append(' ', m); }
}
const porGrupo = (lista) => GRUPOS.map((g) => ({g: g, lista: lista.filter((a) => a.grupo === g)})).filter((x) => x.lista.length);
dash.draw('activos', (el) => {
  const m = mesaDe(el);
  if (!m) { el.replaceChildren(); delete el.dataset.firma; return; }
  const lista = catalogo().filter((a) => a.id in m.pesos);
  const firma = JSON.stringify([dash.idioma, lista.map((a) => [a.id, a.nombre, a.grupo])]);
  if (el.dataset.firma === firma) return; // las filas solo se rehacen si cambian los activos: así no se corta un arrastre
  el.dataset.firma = firma;
  if (m === state) {
    document.getElementById('cartera-vacia').hidden = lista.length > 0;
    document.getElementById('constructor').classList.toggle('p27-sin', !lista.length);
    document.getElementById('resultado').classList.toggle('p27-sin', !lista.length);
    document.getElementById('cartera-guardar').disabled = !lista.length; document.querySelector('[data-plantilla="@iguales"]').setAttribute('aria-disabled', lista.length ? 'false' : 'true'); // sin `disabled`, para que se pueda leer su explicación
  }
  const veces = m === state ? dash.data('veces').data.activos.map((x) => x.id) : [];
  el.replaceChildren(...porGrupo(lista).flatMap((x) => x.lista).map((a) => {
    const f = desdeMolde('molde-fila', a), g = f.querySelector('.p27-blk-g'), x = f.querySelector('.p27-blk-x');
    f.dataset.g = a.grupo; f.style.setProperty('--activo', colorActivo(a)); f.querySelector('output').dataset.b = x.dataset.b = a.id;
    f.querySelector('.p27-blk-i').append(icono(a)); ponNombre(f.querySelector('.p27-blk-n'), {...a, nombre: a.corto || a.nombre}, true); g.append(pon('span', '', T('grupo.' + a.grupo))); f.querySelector('.p27-blk-mas p').textContent = a.nombre + '. ' + a.que_es;
    const suya = m === state && cadenas().find((c) => c.activos.includes(a.id)); if (suya) { const c = pon('a', '', T('fila.cadena')); c.href = '#cadenas'; c.dataset.cadA = suya.id + '/'; c.setAttribute('aria-label', T('fila.cadena') + ': ' + suya[dash.idioma].nombre); g.append(c); }
    if (veces.includes(a.id)) { const w = pon('a', '', T('veces.fila')); w.href = '#veces'; w.dataset.expl = 'expl.veces'; w.setAttribute('aria-label', T('veces.fila.aria', {activo: a.nombre})); g.append(w); } // sin cifras: solo lleva a la tabla
    if (m !== state) { const s = pon('span', 'p27-blk-hoy'); s.dataset.draw = 'juego-fila'; s.dataset.b = a.id; f.querySelector('.p27-blk-t').append(s); }
    return f;
  }));
  sincroniza(); dash.draw('peso'); dash.draw('fila-rango'); dash.draw('juego-fila');
});
dash.draw('catalogo', (el) => {
  if (!document.getElementById('catalogo').open) return;
  const m = mesaCatalogo(), plazo = m === state ? state.plazo : state.juego.plazo, suma = m === state ? state.importe : state.juego.importe;
  const finales = dash.data('indices').data.filter((r) => r.anos === plazo);
  const enReal = m !== state && !!state.juego.desde; ['propio', 'catalogo-sup', 'catalogo-nota'].forEach((id) => { document.getElementById(id).hidden = enReal; }); document.getElementById('catalogo-real').hidden = !enReal; // ahí no hay supuestos
  const foco = el.contains(document.activeElement) ? document.activeElement.closest('[data-b]') : null;
  el.replaceChildren(...porGrupo(catalogo()).map(({g, lista}) => {
    const s = document.createElement('section'); s.dataset.g = g;
    const h = document.createElement('h3'); h.className = 'p27-punto'; h.textContent = T('grupo.' + g); if (g === 'bolsa') h.dataset.expl = 'glos.bolsa.que';
    const rejilla = document.createElement('div'); rejilla.className = 'p27-catalogo';
    rejilla.append(...lista.map((a) => {
      const c = desdeMolde('molde-tarjeta', a), rs = finales.filter((r) => r.bloque_id === a.id).map((r) => real(r.indice, r.anos, r.escenario_id)), dentro = a.id in m.pesos;
      c.style.setProperty('--activo', colorActivo(a)); c.querySelector('.p27-blk-i').append(ilustracion(a)); ponNombre(c.querySelector('h4'), a, true);
      c.querySelector('.p27-que').textContent = a.que_es;
      const sirve = !enReal || jugable(a.id); // con un periodo real solo valen los activos con histórico
      c.querySelector('.p27-activo-r').textContent = enReal ? T(sirve ? 'real.con' : 'real.no', {serie: sirve ? T('real.serie.' + a.id) : ''}) : T('activo.rango', {plazo: anosTxt(plazo), moneda: moneda(), importe: F.eur(suma), min: F.eur((d3.min(rs) * suma) / 100), max: F.eur((d3.max(rs) * suma) / 100)});
      c.querySelector('[data-anade]').hidden = dentro || !sirve;
      c.querySelectorAll('[data-dentro], [data-quitar]').forEach((x) => { x.hidden = !dentro; });
      c.querySelector('[data-borra]').hidden = g !== 'propio' || m !== state; // en plena partida no se borra del catálogo
      return c;
    }));
    s.append(h, rejilla);
    return s;
  }));
  if (foco) { const c = el.querySelector('[data-b="' + foco.dataset.b + '"]'); (c ? c.querySelector(':is([data-anade], [data-quitar]):not([hidden])') : document.getElementById('catalogo-cerrar')).focus(); }
});
function camino(supuestos, esc, pesos) {
  const total = d3.sum(Object.values(pesos));
  if (!total) return null;
  const ids = Object.keys(pesos);
  let porBloque = ids.map((b) => (state.importe * pesos[b]) / total);
  const filas = ids.map((b) => supuestos.find((s) => s.escenario_id === esc && s.bloque_id === b));
  const out = [{x: 2026, y: state.importe}];
  for (let n = 1; n <= state.plazo; n++) {
    porBloque = porBloque.map((x, i) => x * (1 + tasaDe(filas[i], n) / 100));
    out.push({x: 2026 + n, y: real(d3.sum(porBloque), n, esc)});
  }
  return out;
}
function caminos() {
  const g = dash.data('tasas');
  if (g.status !== 'ok') return null;
  const r = ESCS.map((e) => ({id: e, nombre: nomEsc(e), valores: camino(g.data, e, state.pesos)}));
  return r[0].valores ? r : [];
}
const anosTxt = (n) => T(n === 1 ? 'anos.uno' : 'anos.varios', {n: n});

dash.draw('plazo-txt', (el) => { el.textContent = anosTxt(state.plazo); });
// En pantalla ancha, los demás plazos están a un clic: el botón dice el elegido si no es uno de los cuatro.
state.plazoVe = false;
dash.draw('plazo-otro', (el) => { const suelto = ![1, 3, 5, 10].includes(state.plazo); el.textContent = suelto ? anosTxt(state.plazo) : T('plazo.otro'); el.classList.toggle('p27-puesto', suelto);
  // El elegido a mano va en su orden entre los fijos («7 años», entre 5 y 10); «Otro», al final.
  const grupo = document.querySelector('.p27-plazo > .p27-seg'), tras = suelto ? Array.from(grupo.querySelectorAll('.p27-plz')).find((b) => +b.dataset.plazo > state.plazo) : null, conFoco = document.activeElement === el;
  if (tras ? el.nextElementSibling !== tras : el.parentElement === grupo) { if (tras) tras.before(el); else grupo.after(el); if (conFoco) el.focus({preventScroll: true}); }
  el.setAttribute('aria-expanded', state.plazoVe); document.getElementById('plazo-caja').classList.toggle('p27-ve', state.plazoVe); });
dash.draw('peso', (el) => {
  const m = mesaDe(el); if (!m) return;
  const w = m.pesos[el.dataset.b] || 0, t = d3.sum(Object.values(m.pesos));
  el.replaceChildren(pon('b', '', F.pct0(w)), pon('span', '', F.eur(t ? ((m === state ? state.importe : juegoTotal()) * w) / t : 0)));
});
// El peor y el mejor escenario de lo que hay puesto en ese activo. En la partida no sale: delataría por dónde puede ir.
dash.draw('fila-rango', (el) => {
  const m = mesaDe(el); el.hidden = m !== state; if (el.hidden) return;
  const euros = (state.importe * (state.pesos[el.dataset.b] || 0)) / 100, rs = dash.data('indices').data.filter((r) => r.anos === state.plazo && r.bloque_id === el.dataset.b).map((r) => real(r.indice, r.anos, r.escenario_id));
  if (!euros || !rs.length) { el.replaceChildren(pon('span', 'p27-k', '—')); return; }
  el.replaceChildren(...[d3.min(rs), d3.max(rs)].map((v, i) => { const x = frente(v, 100, F.eur((euros * v) / 100)); x.prepend(pon('span', 'p27-oculto', T(i ? 'fila.mejor' : 'fila.peor') + ' ')); return x; }));
});
const extremos = () => {
  const c = caminos(); if (!c || !c.length) return null;
  return d3.extent(c, (x) => x.valores[x.valores.length - 1].y);
};
dash.draw('res-hero', (el) => {
  const m = extremos(); if (!m) { el.textContent = T('resultado.vacio'); return; }
  const v = pon('span', 'p27-hero-v');
  v.append(frente(m[0], state.importe, F.eur(m[0])), pon('small', '', T('hero.y')), frente(m[1], state.importe, F.eur(m[1])));
  const k = pon('span', 'p27-hero-k', T('hero.cartera', {plazo: anosTxt(state.plazo), importe: F.eur(state.importe)}));
  const n = pon('span', 'p27-k'), c = pon('span', 'p27-chip p27-moneda', moneda()); c.tabIndex = 0; c.setAttribute('role', 'note'); const [antes, luego] = T('hero.escenario').split('{1}'); n.append(antes, c, luego);
  el.replaceChildren(k, v, n);
});
dash.draw('mini-rango', (el) => {
  const m = extremos(); if (!m) { el.textContent = ''; return; }
  el.replaceChildren(frente(m[0], state.importe, F.eur(m[0])), ' ' + T('hero.y') + ' ', frente(m[1], state.importe, F.eur(m[1])), ' ' + moneda());
});
// Anillo del reparto: un arco por activo, que pasa de los pesos anteriores a los nuevos.
dash.draw('anillo', (el) => {
  const lista = porGrupo(catalogo().filter((a) => a.id in state.pesos)).flatMap((x) => x.lista);
  const antes = el._pesos || {}, despues = {...state.pesos}, nombres = new Map(lista.map((a) => [a.id, a]));
  if (!el.querySelector('svg')) {
    const s = d3.select(el).append('svg').attr('viewBox', '-50 -50 100 100').attr('role', 'img').attr('width', '100%');
    s.append('g').attr('class', 'p27-arcos'); s.append('g').attr('class', 'p27-arcos-i'); s.append('text').attr('class', 'p27-anillo-n').attr('y', 4); s.append('text').attr('class', 'p27-anillo-t').attr('y', 18);
  }
  const svg = d3.select(el).select('svg').attr('aria-label', T('anillo.aria', {lista: lista.map((a) => nomActivo(a) + ' ' + F.pct0(despues[a.id])).join(', ')}));
  svg.select('.p27-anillo-n').text(lista.length); svg.select('.p27-anillo-t').text(T(lista.length === 1 ? 'anillo.uno' : 'anillo.varios'));
  const arco = d3.arc().innerRadius(33).outerRadius(49);
  const pinta = (p) => {
    el._pesos = Object.fromEntries(lista.map((a) => [a.id, (antes[a.id] || 0) + (despues[a.id] - (antes[a.id] || 0)) * p]));
    const s = d3.sum(Object.values(el._pesos)) || 1; let ang = 0;
    const datos = lista.map((a) => { const ini = ang; ang += (el._pesos[a.id] / s) * 2 * Math.PI; return {id: a.id, startAngle: ini, endAngle: ang}; });
    svg.select('.p27-arcos').selectAll('path').data(datos, (d) => d.id).join((e) => { const c = e.append('path'); c.append('title'); return c; })
      .style('fill', (d) => colorActivo(nombres.get(d.id))).style('display', (d) => (d.endAngle - d.startAngle < 1e-4 ? 'none' : null)).attr('d', arco);
    svg.select('.p27-arcos-i').selectAll('svg').data(datos.filter((d) => d.endAngle - d.startAngle > 0.42), (d) => d.id).join((e) => e.append((d) => icono(nombres.get(d.id))).attr('width', 11).attr('height', 11))
      .attr('x', (d) => arco.centroid(d)[0] - 5.5).attr('y', (d) => arco.centroid(d)[1] - 5.5);
  };
  const turno = el._turno = (el._turno || 0) + 1;
  if (!ANIMA || JSON.stringify(antes) === JSON.stringify(despues)) pinta(1);
  else {
    const t0 = performance.now(); pinta(0);
    const paso = (t) => { if (el._turno !== turno) return; const p = Math.min(1, Math.max(0, (t - t0) / 350)); pinta(d3.easeCubicOut(p)); if (p < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  }
  svg.select('.p27-arcos').selectAll('path').select('title').text((d) => nomActivo(nombres.get(d.id)) + ': ' + F.pct0(despues[d.id]));
});
// Junto al anillo, cada sector con su color, su icono, su nombre y su peso: en los sectores estrechos no cabe el icono.
dash.draw('anillo-activos', (el) => {
  el.replaceChildren(...porGrupo(catalogo().filter((a) => a.id in state.pesos)).flatMap((x) => x.lista).map((a) => {
    const li = pon('li'), m = pon('i'); m.style.background = colorActivo(a); li.append(m, icono(a), pon('span', '', nomActivo(a)), pon('b', '', F.pct0(state.pesos[a.id]))); return li;
  }));
});
dash.draw('anillo-grupos', (el) => {
  el.replaceChildren(...porGrupo(catalogo().filter((a) => a.id in state.pesos)).map(({g, lista}) => {
    const d = pon('div'); d.dataset.g = g;
    d.append(pon('span', 'p27-punto', T('grupo.' + g)), pon('b', '', F.pct0(d3.sum(lista, (a) => state.pesos[a.id]))));
    return d;
  }));
});
dash.draw('res-peor', (el) => {
  const c = caminos();
  if (!c || !c.length) { el.textContent = '—'; return; }
  let peor = null;
  c.forEach((x) => x.valores.forEach((v) => { if (!peor || v.y < peor.y) peor = {y: v.y, x: v.x, n: x.nombre}; }));
  el.textContent = peor.y < state.importe ? T('resultado.peor', {moneda: moneda(), valor: F.eur(peor.y), ano: peor.x, escenario: peor.n, caida: F.pct((1 - peor.y / state.importe) * 100)}) : T('resultado.sin_perdida');
});
dash.draw('res-barras', {
  mount: (el) => {
    el.setAttribute('role', 'group'); el.setAttribute('aria-label', T('resultado.aria'));
    return ESCS.map((e) => {
      const row = document.createElement('div'); row.className = 'p27-row';
      const lab = document.createElement('div'); lab.className = 'p27-lab'; lab.textContent = nomEsc(e);
      const track = document.createElement('div'); track.className = 'p27-track p27-eje0';
      const bar = document.createElement('div'); bar.className = 'p27-bar'; bar.style.width = '0%';
      const ref = document.createElement('div'); ref.className = 'p27-ref'; ref.style.left = '50%';
      track.append(bar, ref);
      const val = document.createElement('div'); val.className = 'p27-val';
      const v2 = document.createElement('div'); val.append(v2);
      row.append(lab, track, val); el.append(row);
      row.dataset.expl = 'expl.esc.' + e; row.dataset.serieB = e; row.tabIndex = 0; row.setAttribute('role', 'img'); // al señalarla, resalta este escenario en el gráfico año a año
      return {id: e, row: row, bar: bar, ref: ref, v2: v2};
    });
  },
  update: (el, filas) => {
    const c = caminos();
    if (!c || !c.length) { filas.forEach((f) => { f.bar.style.width = '0%'; f.v2.textContent = '—'; }); return; }
    const fin = {}; c.forEach((x) => { fin[x.id] = x.valores[x.valores.length - 1].y; });
    const max = d3.max(Object.values(fin), (v) => Math.abs(v - state.importe)) || 1; // la raya del centro es lo invertido
    filas.forEach((f) => {
      const v = fin[f.id];
      const w = (Math.abs(v - state.importe) / max) * 49; f.bar.style.width = w + '%'; f.bar.style.left = (v < state.importe ? 50 - w : 50) + '%';
      f.bar.style.background = v < state.importe ? 'var(--color-bad)' : 'var(--color-ok)';
      f.row.setAttribute('aria-label', nomEsc(f.id) + ': ' + F.eur(v) + ' (' + moneda() + '), ' + F.spct((v / state.importe - 1) * 100));
      f.v2.replaceChildren(frente(v, state.importe, F.spct((v / state.importe - 1) * 100)));
    });
  },
});
dash.draw('res-linea', (el) => {
  const c = caminos();
  if (!c || !c.length) { el.textContent = '—'; return; }
  lineas(el, c.map((x, i) => ({id: x.id, name: x.nombre, color: C(i), values: x.valores})),
    {leyendaAbajo: true, fmt: F.eur, tick: F.eur, base: state.importe, titulo: (a) => T('final_de', {ano: a}) + ' · ' + moneda(), aria: T('resultado.linea.aria', {plazo: anosTxt(state.plazo)})});
});

// Lo guardado va sobre 100: aquí pasa al importe escrito en la casilla.
const EI = (v) => F.eur((v * state.importe) / 100);
// Peor y mejor resultado de cada activo al plazo elegido, sobre 100.
function rangos(plazo = state.plazo) {
  const rows = dash.data('indices').data.filter((r) => r.anos === plazo).map((r) => ({...r, indice: real(r.indice, r.anos, r.escenario_id)}));
  return catalogo().map((a) => { const rs = rows.filter((r) => r.bloque_id === a.id); return {a: a, min: d3.min(rs, (r) => r.indice), max: d3.max(rs, (r) => r.indice), rs: rs, h: historico(a.id, plazo)}; });
}
// Lo que pasó de verdad con ese activo al plazo elegido (data/historico.json), o null si no hay serie de 20 años.
function historico(id, plazo = state.plazo) {
  const s = dash.data('historico').data.find((x) => x.id === id), p = s && s.plazos.find((x) => x.anos === plazo);
  // Sin descontar la inflación valen los campos `sin_`: el peor periodo puede ser otro.
  const ver = (x) => (state.real ? x : {...x, ...Object.fromEntries(Object.entries(x).filter(([k]) => k.startsWith('sin_')).map(([k, v]) => [k.slice(4), v]))});
  return p ? {s: s, p: ver(p), largo: s.largo && {desde: s.largo.desde, ...ver(s.largo.plazos.find((x) => x.anos === plazo))}} : null;
}
const ano = (mes) => mes.slice(0, 4);
const entre = (p) => T('hist.anos', {de: ano(p.peor_de), a: ano(p.peor_a)});
const suave = (r) => r.h && r.min > r.h.p.peor;
// Avisos de una tarjeta: el supuesto se sale de lo ocurrido, el peor escenario se queda corto o lo típico cae fuera del rango.
function avisosHist(r) {
  const {p} = r.h, v = {v: EI(p.tipico)}, out = [];
  if (suave(r)) out.push([T('hist.aviso.suave'), true]);
  if (r.min < p.peor) out.push([T('hist.aviso.fuera_peor')]);
  if (r.max > p.mejor) out.push([T('hist.aviso.fuera_mejor')]);
  if (p.tipico > r.max) out.push([T('hist.aviso.tipico_encima', v)]);
  if (p.tipico < r.min) out.push([T('hist.aviso.tipico_debajo', v)]);
  return out;
}
const sinHistorico = (a) => (a.grupo === 'propio' ? T('hist.sin.propio') : T('hist.sin', {motivo: a.historico}));
dash.draw('hist-aviso', (el) => {
  const con = rangos().filter((r) => r.h), n = con.filter(suave).length;
  el.replaceChildren(...(n ? [pon('strong', '', T('hist.principal', {n: n, total: con.length})), pon('span', '', T('hist.principal.detalle', {plazo: anosTxt(state.plazo)}) + ' ')] : []), pon('span', '', duraTxt()));
});
// En cuántos activos lo peor ocurrido es peor que el peor escenario, a cada plazo: sale siempre de los supuestos y del histórico de ese momento.
const PLAZOS_DURA = [1, 3, 5, 7, 10];
function duraTxt() {
  const s = dash.data('historico').data[0]; if (!s) return '';
  const v = PLAZOS_DURA.map((n) => { const con = rangos(n).filter((r) => r.h); return {plazo: anosTxt(n), n: con.filter(suave).length, total: con.length}; });
  return T('hist.dura', {desde: ano(s.desde), lista: v.map((x, i) => T(i ? 'hist.dura.plazo.mas' : 'hist.dura.plazo', x)).join('; ')});
}
dash.draw('hist-dura', (el) => { el.textContent = duraTxt(); });
dash.draw('hist-nota', (el) => {
  const s = dash.data('historico').data[0]; if (!s) { el.textContent = ''; return; }
  const p = s.plazos.find((x) => x.anos === state.plazo);
  el.replaceChildren(pon('strong', '', T('hist.no_predice')), ' ' + T('hist.periodos', {n: F.int(p.periodos), plazo: anosTxt(state.plazo), desde: ano(s.desde), hasta: ano(s.hasta), sueltos: Math.floor((p.periodos - 1 + state.plazo * 12) / (state.plazo * 12))}));
});
dash.draw('hist-fuentes', (el) => {
  const porUrl = d3.group(dash.data('historico').data, (s) => s.url);
  el.replaceChildren(...Array.from(porUrl, ([url, ss]) => {
    const li = pon('li'), enlace = pon(/^https:\/\//.test(url) ? 'a' : 'span', '', ss[0].fuente);
    if (enlace.tagName === 'A') { enlace.href = url; enlace.target = '_blank'; enlace.rel = 'noopener noreferrer'; }
    li.append(enlace, ': ' + T('hist.fuente', {activos: ss.map((s) => (activo(s.id) || {nombre: s.id}).nombre).join('; '), fecha: F.date(ss[0].fecha)}));
    return li;
  }));
});
// En «Mi cartera»: el peor resultado de toda la serie de cada activo, uno a uno y sin sumarlos.
dash.draw('lo-peor', (el) => {
  const lista = porGrupo(catalogo().filter((a) => a.id in state.pesos)).flatMap((x) => x.lista);
  el.replaceChildren(...lista.map((a) => {
    const f = pon('li'), h = historico(a.id), n = pon('span', 'p27-peor-n'); n.append(icono(a), nomActivo(a)); f.append(n);
    if (!h) { f.append(pon('span', 'p27-k p27-peor-t', sinHistorico(a))); return f; }
    const p = h.largo || h.p;
    f.append(frente(p.peor, 100, EI(p.peor)), pon('span', 'p27-k p27-peor-t', T('peor.cuando', {anos: entre(p), desde: ano((h.largo || h.s).desde)})));
    return f;
  }));
});
const amplitud = (r) => r.max - r.min;
const ORDENES = {peor: (x, y) => y.min - x.min, mejor: (x, y) => y.max - x.max, amplitud: (x, y) => amplitud(x) - amplitud(y), grupo: (x, y) => GRUPOS.indexOf(x.a.grupo) - GRUPOS.indexOf(y.a.grupo)};
dash.draw('filtros', (el) => {
  const hay = porGrupo(catalogo()).map((x) => x.g);
  if (!hay.includes(state.filtro)) state.filtro = ''; // se borró el último activo propio
  const firma = dash.idioma + hay.join();
  if (el.dataset.firma !== firma) {
    el.dataset.firma = firma;
    el.replaceChildren(...['', ...hay].map((g) => { const b = pon('button', 'p27-segb', g ? T('grupo.' + g) : T('filtro.todos')); b.type = 'button'; b.dataset.filtro = g; return b; }));
  }
  el.querySelectorAll('button').forEach((b) => dash.marca(b, b.dataset.filtro === state.filtro));
});
dash.draw('hero-plazo', (el) => {
  const rs = rangos(), corto = d3.least(rs, amplitud), largo = d3.greatest(rs, amplitud);
  el.textContent = T('plazo.rangos', {moneda: moneda(), plazo: anosTxt(state.plazo), estrecho: nomActivo(corto.a), min1: EI(corto.min), max1: EI(corto.max), ancho: nomActivo(largo.a), min2: EI(largo.min), max2: EI(largo.max)});
});
dash.draw('c-rango', (el) => {
  // La escala sale de todos los activos, para que no salte al filtrar.
  const todos = rangos(), items = todos.filter((r) => !state.filtro || r.a.grupo === state.filtro).sort(ORDENES[state.orden]);
  const tope = Math.max(110, d3.max(todos, (i) => Math.max(i.max, i.h ? i.h.p.mejor : 0))) * 1.03;
  el.setAttribute('role', 'group'); el.setAttribute('aria-label', T('rango.aria', {importe: F.eur(state.importe), moneda: moneda(), plazo: anosTxt(state.plazo)}));
  // Se reutiliza cada ficha para que siga abierta al mover el plazo.
  const foco = el.contains(document.activeElement) ? document.activeElement : null; // al recolocar las fichas se perdería
  const fichas = new Map(Array.from(el.querySelectorAll('.p27-ficha'), (d) => [d.dataset.b, d]));
  el.replaceChildren(...items.map((it) => {
    let f = fichas.get(it.a.id);
    if (!f) { f = pon('article', 'p27-ficha'); f.dataset.b = it.a.id; f.append(pon('details'), pon('div', 'p27-ficha-cad'), pon('button', 'p27-link')); f.lastChild.type = 'button'; }
    f.dataset.g = it.a.grupo; f.style.setProperty('--barra', CON_SERIE.includes(it.a.id) ? colorActivo(it.a) : 'var(--grupo)');
    const d = f.firstChild, btn = f.lastChild, dentro = it.a.id in state.pesos;
    const suyas = cadenas().filter((c) => c.activos.includes(it.a.id)); f.children[1].hidden = !suyas.length;
    if (f.children[1].dataset.l !== dash.idioma) { f.children[1].dataset.l = dash.idioma; f.children[1].replaceChildren(...(suyas.length ? [pon('span', '', T('ficha.cadena')), ...suyas.map((c) => cadBoton(c.id))] : [])); }
    btn.textContent = T(dentro ? 'ficha.quitar' : 'ficha.anadir'); btn.setAttribute('aria-label', T(dentro ? 'activo.aria.quitar' : 'activo.aria.anadir', {activo: it.a.nombre}));
    const s = pon('summary'), track = pon('div', 'p27-track p27-track1'), v = pon('div', 'p27-ficha-v');
    const cien = () => { const r = pon('div', 'p27-ref'); r.style.left = (100 / tope) * 100 + '%'; return r; };
    // Rayado en rojo hasta los 100 € de partida; a partir de ahí, liso.
    const tramos = (pista, min, max, liso) => [[min, Math.min(100, max), 'p27-perdida'], [Math.max(100, min), max, liso]].forEach(([a, b, clase]) => {
      if (b <= a) return;
      const t = pon('div', 'p27-bar p27-span ' + clase); t.style.left = (a / tope) * 100 + '%'; t.style.width = ((b - a) / tope) * 100 + '%'; pista.append(t);
    });
    tramos(track, it.min, it.max, 'p27-gana'); track.append(cien());
    const elegido = it.rs.find((r) => r.escenario_id === state.marca);
    if (elegido) { const m = pon('div', 'p27-marca-esc'); m.style.left = (elegido.indice / tope) * 100 + '%'; track.append(m); }
    v.append(frente(it.min, 100, T('rango.peor', {v: EI(it.min)})), frente(it.max, 100, T('rango.mejor', {v: EI(it.max)})));
    const n = pon('span', 'p27-ficha-n'); n.append(icono(it.a), nomActivo(it.a));
    s.append(n, pon('div', 'p27-ficha-k', T('rango.escenarios')), track, v);
    if (elegido) { const e = pon('div', 'p27-ficha-l', '◆ ' + nomEsc(state.marca) + ': '); e.append(frente(elegido.indice, 100, EI(elegido.indice))); s.append(e); }
    const extra = [];
    if (it.h) {
      const {s: serie, p, largo} = it.h, th = pon('div', 'p27-track p27-track1'), vh = pon('div', 'p27-ficha-v');
      const m = pon('div', 'p27-tipico'); m.style.left = (p.tipico / tope) * 100 + '%';
      tramos(th, p.peor, p.mejor, 'p27-hist'); th.append(cien(), m);
      vh.append(frente(p.peor, 100, T('rango.peor', {v: EI(p.peor)})), pon('span', '', T('hist.tipico', {v: EI(p.tipico)})), frente(p.mejor, 100, T('rango.mejor', {v: EI(p.mejor)})));
      s.append(pon('div', 'p27-ficha-k', T('hist.titulo', {desde: ano(serie.desde), hasta: ano(serie.hasta)})), th, vh);
      if (largo) s.append(pon('div', 'p27-ficha-l', largo.peor < p.peor ? T('hist.largo', {desde: ano(largo.desde), v: EI(largo.peor), anos: entre(largo)}) : T('hist.largo.igual', {desde: ano(largo.desde), anos: entre(largo)})));
      const ojos = avisosHist(it); if (ojos.length) { const o = pon('span', 'p27-ojo', '⚠'); o.dataset.expl = 'hist.ojo'; o.setAttribute('role', 'img'); o.setAttribute('aria-label', ojos.map(([t]) => t).join(' ')); n.append(o); }
      ojos.forEach(([t, principal]) => extra.push(pon('p', 'p27-ficha-a' + (principal ? ' p27-principal' : ''), '⚠ ' + t)));
      extra.push(pon('p', 'p27-k', T('hist.que_mide', {serie: it.a.historico, anos: entre(p)})));
    } else s.append(pon('div', 'p27-ficha-l', sinHistorico(it.a)));
    d.replaceChildren(s, ...it.rs.slice().sort((x, y) => y.indice - x.indice).map((r) => { const f = pon('div', 'p27-ficha-d'); f.append(pon('span', '', nomEsc(r.escenario_id)), frente(r.indice, 100, EI(r.indice))); return f; }), ...extra);
    return f;
  }));
  if (foco && foco.isConnected) foco.focus({preventScroll: true});
});

// --- Gráfico histórico: series largas en euros, a base 100 al empezar el periodo elegido.
// En la lista de «Histórico», a la vista las más usadas; el resto, en «Más opciones».
const FAMILIAS = {cerca: [['metales', ['oro', 'plata', 'cobre']], ['bolsa', ['bolsa_USA', 'bolsa_DEU', 'bolsa_ESP']], ['dinero', ['bund', 'liquidez']]], mas: [['indices', ['preciosos', 'basicos']], ['deuda', ['deuda_USA', 'deuda_DEU', 'deuda_ESP']], ['bolsa_mes', ['gem_alta', 'gem_desarrollo']], ['precios', ['ipc_de', 'ipca']]]};
const GRAF_DESDE = 1950;
// Empieza en 1973 porque la deuda alemana, una de las series iniciales, tiene su primer dato en dic 1972: así no sale nada más abrir el aviso de fecha común.
const grafInicial = () => ({series: ['oro', 'bund', 'bolsa_USA'], desde: 1973, hasta: null, base: true, propio: false, log: false, lee: 'valor', ocultas: [], abanico: false, elegida: null, rec: 'usa', curva: 'no'});
const MAX_GRAF = 8; // más líneas a la vez no se distinguen
const LECTURAS = ['valor', 'veces', 'anual'];
state.graf = grafInicial();
// --- Acercar y alejar un gráfico de líneas. El tramo son siempre años enteros: así las series mensuales y las anuales parten del mismo diciembre.
// `z` dice cómo leer y cambiar el tramo: limites() → [primero, último], tramo() → [a, b], pon(a, b), lleno() (se ve todo o la vista inicial) y vista(), lo que dejó el último dibujo.
// `min`, si está, es el tramo más corto en años (si no, dos), y tope() se llama al querer acercar más.
// Si están, empieza() y acaba() avisan de un movimiento continuo: arrastrar, pellizcar o girar la rueda.
const TRAMOS = [5, 10, 20];
const minimo = (z) => z.min || 2, enTope = (z) => { if (z.tope) z.tope(); };
function ponTramo(z, a, b) {
  const [l0, l1] = z.limites(), n = Math.min(l1 - l0, Math.max(minimo(z) - 1, b - a)), a1 = Math.max(l0, Math.min(l1 - n, a)), [a0, b0] = z.tramo();
  if (a1 === a0 && a1 + n === b0) return false;
  z.pon(a1, a1 + n); return true;
}
const tramoTodo = (z) => z.pon(...z.limites()); // siempre, para olvidar un tramo guardado aunque ya se vea todo
const tramoUltimos = (z, n) => { const u = z.limites()[1]; return ponTramo(z, u - n + 1, u); };
// Acerca (f < 1) o aleja (f > 1) sin mover el año `eje`.
function tramoEscala(z, f, eje) {
  const [a, b] = z.tramo(), n = b - a + 1, m = f < 1 ? Math.min(n - 1, Math.round(n * f)) : Math.max(n + 1, Math.round(n * f));
  if (m < minimo(z)) { enTope(z); return false; }
  const a1 = Math.round(eje - ((eje - a) / n) * m);
  return ponTramo(z, a1, a1 + m - 1);
}
function botonesTramo(el, z) {
  const [l0, l1] = z.limites(), [a, b] = z.tramo();
  if (el.dataset.firma !== dash.idioma) {
    el.dataset.firma = dash.idioma; el.dataset.unica = 'puede'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', T('zoom.botones'));
    el.replaceChildren(...[...TRAMOS, 0].map((n) => { const bt = pon('button', 'p27-segb', n ? T('zoom.ultimos', {n: n}) : T('zoom.todo')); bt.type = 'button'; bt.dataset.tramo = n; return bt; }));
  }
  el.querySelectorAll('[data-tramo]').forEach((bt) => { const n = +bt.dataset.tramo; bt.hidden = n > l1 - l0; dash.marca(bt, b === l1 && a === (n ? Math.max(l0, l1 - n + 1) : l0)); });
}
const pulsaTramo = (z) => (e) => { const b = e.target.closest('[data-tramo]'); if (!b) return; if (+b.dataset.tramo) tramoUltimos(z, +b.dataset.tramo); else tramoTodo(z); };
// Si la página ya se estaba desplazando con la rueda, no se para al pasar por encima de un gráfico.
let _ruedaPagina = -1e9;
window.addEventListener('wheel', (e) => { if (!e.ctrlKey && !(e.target.closest && e.target.closest('.p27-zoom'))) _ruedaPagina = e.timeStamp; }, {capture: true, passive: true});
const frenaDos = (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); };
// Los eventos van en la caja, no en el dibujo, que se rehace en cada paso.
function conZoom(el, z) {
  const dedos = new Map(), empieza = () => { if (z.empieza) z.empieza(); }, acabado = () => { if (z.acaba) z.acaba(); };
  let gesto = null, rueda = 0, parada = 0, ultimoPx = 0;
  const paraRueda = () => { if (!parada) return; clearTimeout(parada); parada = 0; rueda = 0; acabado(); };
  const lugar = (e) => { const v = z.vista(); return e.clientX - v.svg.getBoundingClientRect().left; };
  const eje = (px) => { const v = z.vista(); return v.ano(v.x.invert(Math.max(v.ml, Math.min(v.w - v.mr, px)))); };
  // Los años enteros más cercanos a lo marcado.
  const marcado = (p0, p1) => {
    const v = z.vista(), [a, b] = z.tramo(), [i, f] = p0 < p1 ? [p0, p1] : [p1, p0];
    let a1 = Math.max(a, Math.round(eje(i))), b1 = f >= v.w - v.mr - 1 ? b : Math.min(b, Math.round(eje(f)) - z.cierra);
    const n = minimo(z) - 1; if (b1 < a1 + n) { b1 = Math.min(b, a1 + n); a1 = b1 - n; }
    return [a1, b1];
  };
  const lee = (e) => { const v = z.vista(); if (v) v.lee(lugar(e)); };
  const suelta = () => { gesto = null; el.classList.remove('p27-arrastrando'); const v = z.vista(); if (v) v.sel.style('display', 'none'); };
  el.addEventListener('pointerdown', (e) => {
    const v = z.vista(); if (!v || !v.svg.contains(e.target) || (e.pointerType === 'mouse' && e.button)) return;
    paraRueda(); lee(e);
    if (e.pointerType === 'touch') {
      dedos.set(e.pointerId, e.clientX);
      if (dedos.size === 2) { const [p, q] = [...dedos.values()], [a, b] = z.tramo(); empieza(); gesto = {tipo: 'pellizco', d: Math.max(20, Math.abs(p - q)), n: b - a + 1, eje: eje((p + q) / 2 - v.svg.getBoundingClientRect().left)}; v.calla(); return; }
      if (dedos.size > 2) return;
    }
    const lleno = z.lleno(); // con el dedo y todo a la vista, arrastrar sigue leyendo los valores
    if (lleno && e.pointerType === 'touch') return;
    gesto = {tipo: lleno || e.shiftKey ? 'marca' : 'mueve', x: lugar(e), id: e.pointerId, tramo: z.tramo(), pxAno: (v.w - v.ml - v.mr) / (v.ano(v.x.domain()[1]) - v.ano(v.x.domain()[0])), va: false};
  });
  el.addEventListener('pointermove', (e) => {
    const v = z.vista(); if (!v) return;
    if (dedos.has(e.pointerId)) dedos.set(e.pointerId, e.clientX);
    if (gesto && gesto.tipo === 'pellizco') {
      if (dedos.size < 2) return;
      const [p, q] = [...dedos.values()], pide = (gesto.n * gesto.d) / Math.max(20, Math.abs(p - q)), n = Math.max(minimo(z), Math.round(pide)), [a, b] = z.tramo();
      if (pide < minimo(z) * 0.75) enTope(z);
      const a1 = Math.round(gesto.eje - ((gesto.eje - a) / (b - a + 1)) * n); if (n !== b - a + 1) ponTramo(z, a1, a1 + n - 1);
      z.vista().calla(); return;
    }
    if (!gesto || gesto.id !== e.pointerId) { if (v.svg.contains(e.target)) lee(e); return; }
    const px = lugar(e);
    if (!gesto.va) { if (Math.abs(px - gesto.x) < 6) { lee(e); return; } gesto.va = true; el.setPointerCapture(e.pointerId); el.classList.add('p27-arrastrando'); if (gesto.tipo === 'mueve') empieza(); }
    if (gesto.tipo === 'mueve') { const d = -Math.round((px - gesto.x) / gesto.pxAno); ponTramo(z, gesto.tramo[0] + d, gesto.tramo[1] + d); z.vista().calla(); return; }
    const [a, b] = marcado(gesto.x, px); v.marca(a, b);
  });
  const acaba = (e) => {
    dedos.delete(e.pointerId);
    if (!gesto) return;
    if (gesto.tipo === 'pellizco') { if (!dedos.size) { suelta(); acabado(); z.vista().calla(); } return; }
    if (gesto.id !== e.pointerId) return;
    const g = gesto; suelta();
    if (g.va && g.tipo === 'mueve') acabado();
    if (g.va && g.tipo === 'marca') { if (e.type === 'pointerup') { const [a, b] = marcado(g.x, lugar(e)); if (!ponTramo(z, a, b) && b - a + 1 === minimo(z)) enTope(z); } const v = z.vista(); if (v) v.calla(); }
  };
  el.addEventListener('pointerup', acaba); el.addEventListener('pointercancel', acaba);
  el.addEventListener('pointerleave', () => { const v = z.vista(); if (v && !gesto) v.calla(); });
  el.addEventListener('dblclick', (e) => { const v = z.vista(); if (v && v.svg.contains(e.target)) { e.preventDefault(); tramoTodo(z); } });
  el.addEventListener('touchstart', (e) => { frenaDos(e); e.target.addEventListener('touchmove', frenaDos, {passive: false}); }, {passive: false}); // en el propio dibujo: al rehacerlo deja de avisar a la caja
  el.addEventListener('wheel', (e) => {
    const v = z.vista(); if (!v || !v.svg.contains(e.target) || gesto) return;
    if (!e.ctrlKey && (Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY)) return;
    if (!e.ctrlKey && e.timeStamp - _ruedaPagina < 250) { _ruedaPagina = e.timeStamp; return; }
    const [a, b] = z.tramo(), [l0, l1] = z.limites();
    if (!e.ctrlKey && e.deltaY > 0 && a === l0 && b === l1) { _ruedaPagina = e.timeStamp; return; } // con todo a la vista, la página sigue
    e.preventDefault();
    if (rueda * e.deltaY < 0) rueda = 0;
    rueda += e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 6 : 1);
    if (Math.abs(rueda) < 60) return;
    empieza(); clearTimeout(parada);
    parada = setTimeout(() => { paraRueda(); const v = z.vista(); if (v && el.matches(':hover')) v.lee(ultimoPx); }, 300); // la rueda no avisa al parar
    ultimoPx = lugar(e); tramoEscala(z, 1.25 ** Math.max(-4, Math.min(4, rueda / 100)), eje(ultimoPx)); rueda = 0; z.vista().lee(ultimoPx);
  }, {passive: false});
  el.addEventListener('keydown', (e) => {
    const v = z.vista(); if (!v || e.target !== v.svg || e.ctrlKey || e.metaKey || e.altKey) return;
    const [a, b] = z.tramo(), cuarto = Math.max(1, Math.round((b - a + 1) / 4));
    const h = {'+': () => tramoEscala(z, 0.8, v.anoLeido()), '-': () => tramoEscala(z, 1.25, v.anoLeido()), 0: () => tramoTodo(z), PageUp: () => ponTramo(z, a - cuarto, b - cuarto), PageDown: () => ponTramo(z, a + cuarto, b + cuarto)}[e.key === '=' ? '+' : e.key];
    if (h) { e.preventDefault(); paraRueda(); h(); }
  });
}
// El recuadro que se ve al marcar un tramo.
function cajaMarca(svg, x, y0, y1, pos, dice) {
  const sel = svg.append('g').attr('class', 'p27-marcado').style('display', 'none'), r = sel.append('rect').attr('y', y0).attr('height', y1 - y0);
  return {sel: sel, marca: (a, b) => { const [i, f] = pos(a, b); sel.style('display', null); r.attr('x', x(i)).attr('width', x(f) - x(i)); dice(a, b, x(f)); }};
}
const mesN = (t) => +t.slice(0, 4) * 12 + +t.slice(5, 7) - 1;
const anoDe = (m) => Math.floor(m / 12);
const mesTxt = (m) => T('graf.mes', {m: L().meses[m % 12], a: anoDe(m)});
// Todas las series como puntos {m: mes, v: valor}. Las de JST son anuales: un punto cada diciembre.
dash.calc('largas', {
  inputs: ['series', 'bolsa', 'jst'],
  fn: (series, bolsa, jst) => series.concat(bolsa.map((s) => ({...s, familia: 'bolsa_mes'}))).map((s) => ({id: s.id, familia: s.familia, anual: false, pts: s.valores.map((v, i) => ({m: mesN(s.desde) + i, v: v}))}))
    .concat(['bolsa', 'deuda'].flatMap((f) => jst.paises.map((p) => ({id: f + '_' + p.pais, familia: f, pais: p.pais, anual: true, medias: p[f].medias || [], comprobado: p[f].comprobado || null, pts: p[f].valores.map((v, i) => ({m: (p[f].desde + i) * 12 + 11, v: v}))})))),
});
const esMedia = (s, m) => !!s.medias && s.medias.some(([a, b]) => anoDe(m) >= a && anoDe(m) <= b); // años en que la fuente usa precios medios, no de cierre
const dibujables = () => dash.data('largas').data.filter((s) => s.familia !== 'ajuste');
const nomSerie = (s) => (s.pais ? T('serie.' + s.familia, {pais: T('pais.' + s.pais)}) : T('serie.' + s.id));
// Cada serie tiene su color (`--serie-*`, en base.css) y su trazo. La bolsa y la deuda de un país comparten color y marca, y se distinguen por el trazo.
const TRAZO_SERIE = {oro: '2 3', plata: '12 3 2 3', cobre: '4 2', preciosos: '12 3 2 3 2 3', basicos: '4 2 4 6', liquidez: '16 3 5 3', bund: '14 4', ipc_de: '6 2 1 2', ipca: '8 2 2 2 2 2', bolsa: null, deuda: '7 4', gem_alta: '10 2 2 2', gem_desarrollo: '3 2 3 5'};
const MARCA_PAIS = {USA: d3.symbolCircle, DEU: d3.symbolSquare, ESP: d3.symbolTriangle}; // la de sus datos anuales
const colorSerie = (s) => ({color: 'var(--serie-' + (s.pais || s.id).toLowerCase() + ', var(--color-fg-muted))', dash: TRAZO_SERIE[s.pais ? s.familia : s.id], marca: s.pais ? MARCA_PAIS[s.pais] || d3.symbolDiamond : null});
const muestraSerie = (s, ancho) => trazo(colorSerie(s), ancho);
// Las series acaban en su última actualización, que es anual; con la curva de tipos a la vista, el eje llega hasta el último mes de la curva.
const finGraf = () => { const c = curvaDatos(); return Math.max(d3.max(dibujables(), (s) => s.pts[s.pts.length - 1].m), c ? c.m1 : 0); };
let _grafBase = null; // mientras se arrastra, se pellizca o gira la rueda, el mes que valía 100 al empezar: se recalcula al soltar
// Las series elegidas dentro del periodo, a base 100 y, si se pide, sin la inflación. Un valor nulo es un hueco: ahí se corta la línea.
// Con g.base, todas valen 100 en `comun`, la primera fecha en que todas tienen dato, y se dibujan desde ahí; con g.propio, cada una en su primer dato del tramo.
// Sin g.base, cada una en el primer dato que tiene, y los valores no cambian al mover el tramo. Las ocultas cuentan para `comun`: ocultar una no cambia las cifras de las demás.
function trazadas() {
  const g = state.graf, ini = g.desde * 12 - 1, fin = Math.min(finGraf(), (g.hasta || 9999) * 12 + 11);
  const inf = new Map(dash.data('largas').data.find((s) => s.familia === 'ajuste').pts.map((p) => [p.m, p.v]));
  const elegidas = dibujables().filter((s) => g.series.includes(s.id)).map((s) => ({s: s, pts: s.pts.filter((p) => p.m >= ini && p.m <= fin && (!state.real || inf.has(p.m)))})); // sin inflación de un mes, no se puede descontar
  // Un solo punto no es una línea; y los precios, al descontar la inflación, son lo que se descuenta.
  const vale = (s, pts) => pts.filter((p) => p.v != null).length > 1 && !(state.real && s.familia === 'precios'), sirven = elegidas.filter((e) => vale(e.s, e.pts));
  let comun = null, tarde = null;
  if (g.base && !g.propio && sirven.length) {
    const meses = sirven.map((e) => new Set(e.pts.filter((p) => p.v != null).map((p) => p.m)));
    comun = [...meses[0]].find((m) => meses.every((x) => x.has(m))) ?? null;
    if (comun != null && !sirven.every((e) => vale(e.s, e.pts.filter((p) => p.m >= comun)))) comun = null;
    tarde = d3.greatest(sirven, (e) => e.pts.find((p) => p.v != null).m).s;
  }
  return {ini: ini, fin: fin, comun: comun, tarde: tarde, series: elegidas.map(({s, pts: todos}) => {
    const pts = comun == null ? todos : todos.filter((p) => p.m >= comun), b = (!g.base ? s.pts : _grafBase == null ? pts : s.pts.filter((p) => p.m >= _grafBase)).find((p) => p.v != null);
    const nivel = (p) => (p.v == null ? null : (100 * p.v) / b.v * (state.real ? inf.get(b.m) / inf.get(p.m) : 1));
    const vals = b ? pts.map((p) => ({m: p.m, y: nivel(p)})) : [], con = vals.filter((p) => p.y != null), hay = vale(s, pts);
    return {s: s, vals: vals, base: b ? b.m : null, primero: hay ? con[0] : null, ultimo: hay ? con[con.length - 1] : null, oculta: g.ocultas.includes(s.id), ...colorSerie(s)};
  })};
}
const vistas = (t) => t.series.filter((q) => q.ultimo && !q.oculta); // las que se dibujan
// Un valor leído como pide «Leer los valores como». La rentabilidad anual va desde donde empieza la línea.
const anualTxt = (r) => T(!state.real ? 'graf.ra.sin' : +r.toFixed(1) < 0 ? 'graf.ra.abajo' : 'graf.ra.arriba', {v: F.pct(state.real ? Math.abs(r) : r)});
const anualDe = (veces, meses) => (veces ** (12 / meses) - 1) * 100;
function grafLee(q, p, num) {
  if (state.graf.lee === 'veces') return F.por(p.y / 100);
  if (state.graf.lee === 'anual') return p.m - q.primero.m < 12 ? T('graf.ra.corto') : anualTxt(anualDe(p.y / q.primero.y, p.m - q.primero.m));
  return num(p.y);
}
// El eje sigue a la lectura. La rentabilidad anual es un número por serie, no una línea: su eje se queda en «veces».
const enVeces = () => state.graf.lee !== 'valor';
const unoTxt = () => (enVeces() ? T('formato.veces', {v: F.int(1)}) : F.int(100)); // lo que vale cada serie al empezar
// Los rótulos del eje para unas marcas: en «veces», con los decimales justos (cada una los suyos en escala logarítmica).
function ejeY(marcas, log) {
  if (!enVeces()) return marcas.some((t) => t % 1) ? F.d1 : F.int; // muy de cerca hace falta un decimal
  const dec = (t) => [0, 1, 2].find((n) => Math.abs(t / 100 - (t / 100).toFixed(n)) < 1e-9) ?? 3, n = d3.max(marcas, dec);
  return (t) => T('formato.veces', {v: [F.int, F.d1, F.d2, F.d3][log ? dec(t) : n](t / 100)});
}
dash.draw('graf-series', (el) => {
  const firma = dash.idioma;
  if (el.dataset.firma !== firma) {
    el.dataset.firma = firma;
    el.replaceChildren(...FAMILIAS[el.dataset.que].map(([f, ids]) => {
      const d = pon('div', 'p27-ctl'), g = pon('div', 'p27-seg'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', T('familia.' + f));
      g.append(...ids.map((id) => dibujables().find((s) => s.id === id)).filter(Boolean).map((s) => { const b = pon('button', 'p27-segb', s.pais ? T('pais.' + s.pais) : nomSerie(s)); b.classList.add('p27-serie-b'); b.type = 'button'; b.dataset.serieB = s.id; b.prepend(muestraSerie(s, 22)); b.style.setProperty('--serie', colorSerie(s).color); return b; }));
      const n = pon('span', 'p27-k', T('familia.' + f)), q = {bolsa: 'bolsa', bolsa_mes: 'bolsa', deuda: 'deuda', dinero: 'liquidez', precios: 'inflacion'}[f]; if (q) n.dataset.expl = 'glos.' + q + '.que';
      d.append(n, g);
      return d;
    }));
  }
  const g = state.graf;
  el.querySelectorAll('[data-serie-b]').forEach((b) => {
    const id = b.dataset.serieB, si = g.series.includes(id), oculta = si && g.ocultas.includes(id), nombre = nomSerie(dibujables().find((s) => s.id === id));
    dash.marca(b, si); b.classList.toggle('p27-oculta-b', oculta); b.disabled = !si && g.series.length >= MAX_GRAF;
    b.setAttribute('aria-label', nombre + (oculta ? ' (' + T('graf.oculta') + ')' : ''));
  });
});
dash.draw('graf-contexto', (el) => {
  for (const b of el.querySelectorAll('[data-fondo]')) { const z = state.graf[b.dataset.fondo], si = z !== 'no'; b.textContent = T('graf.fondo.' + b.dataset.fondo + '.b', {zona: T('graf.fondo.' + (si ? z : 'usa'))}); dash.marca(b, si); }
});
dash.draw('graf-lleno', (el) => { el.textContent = state.graf.series.length >= MAX_GRAF ? T('graf.lleno', {n: MAX_GRAF}) : ''; });
dash.draw('graf-anos', (el) => {
  const ultimo = anoDe(finGraf()), g = state.graf, desde = el.dataset.que === 'desde';
  const de = desde ? GRAF_DESDE : g.desde, a = desde ? Math.min(ultimo, g.hasta || ultimo) : ultimo;
  el.replaceChildren(...d3.range(de, a + 1).map((x) => { const o = pon('option', '', x); o.value = x; return o; }));
  el.value = desde ? g.desde : g.hasta || ultimo;
});
dash.draw('graf-ajustes', (el) => { el.querySelectorAll('input[name]').forEach((i) => { i.checked = state.graf[i.name]; }); });
dash.draw('graf-lee', (el) => { el.querySelectorAll('[data-lee]').forEach((b) => dash.marca(b, b.dataset.lee === state.graf.lee)); });
// Desde qué fecha se compara. Estos avisos no cambian mientras se mueve el tramo, para que el gráfico no salte.
dash.draw('graf-comun', (el) => {
  if (_grafBase != null) return;
  const t = trazadas(), g = state.graf, bases = new Set(t.series.filter((q) => q.ultimo).map((q) => q.base)), tarde = t.comun != null && t.comun > t.ini, no = t.comun == null && bases.size > 1;
  el.hidden = !tarde && !no; if (el.hidden) return;
  const [txt, bt] = el.children; txt.textContent = tarde ? T('graf.comun', {mes: mesTxt(t.comun), serie: nomSerie(t.tarde)}) : T('graf.comun.no', {v: unoTxt()});
  bt.textContent = T(tarde ? 'graf.comun.propio' : 'graf.comun.junta'); bt.hidden = no && g.base && !g.propio; // si no coinciden nunca, no hay nada que juntar
});
dash.draw('graf-eje', (el) => { el.textContent = enVeces() ? T(state.real ? 'graf.eje.veces.hoy' : 'graf.eje.veces.sin') : T(state.real ? 'graf.eje.hoy' : 'graf.eje.sin'); });
dash.draw('graf-eje-anual', (el) => { el.hidden = state.graf.lee !== 'anual'; });
const GRAF_APLASTA = 10; // si la mayor acaba valiendo más de esto que otra, se sugiere la escala logarítmica
dash.draw('graf-sugiere', (el) => {
  if (_grafBase != null) return;
  const [a, b] = d3.extent(vistas(trazadas()), (q) => q.ultimo.y); el.hidden = state.graf.log || !(b / a > GRAF_APLASTA);
});
dash.draw('graf-log-que', (el) => { if (_grafBase == null) el.hidden = !state.graf.log && document.getElementById('graf-sugiere').hidden; });
dash.draw('graf-todas', (el) => { el.hidden = !state.graf.ocultas.length; });
dash.draw('graf-lee-que', (el) => { el.hidden = state.graf.lee === 'valor'; el.textContent = el.hidden ? '' : T('graf.lee.que.' + state.graf.lee); });
// Cuánto cambia el resultado con el año de inicio: un ejemplo calculado con las series.
dash.draw('graf-depende', (el) => {
  const s = dash.data('largas').data.find((x) => x.id === 'bolsa_DEU'), inf = nivelInf(), u = s.pts[s.pts.length - 1], [a1, a2] = [1950, 1970];
  const de = (a) => { const p = s.pts.find((x) => x.m === a * 12 - 1), x = (u.v / p.v) * inf(p.m, u.m); return {v: F.eur(100 * x), x: F.por(x), r: anualTxt(anualDe(x, u.m - p.m))}; }, p = de(a1), q = de(a2);
  el.textContent = T(state.real ? 'graf.depende.hoy' : 'graf.depende.sin', {pais: T('pais.' + s.pais), a1: a1, a2: a2, fin: anoDe(u.m), v1: p.v, x1: p.x, r1: p.r, v2: q.v, x2: q.x, r2: q.r, comprobado: s.comprobado[0]});
});
const TRAMO = ['graf-conclusion', 'graf-anos', 'graf-tramo', 'graf-ayuda', 'graf-comun', 'graf', 'graf-fondo-que', 'graf-sugiere', 'graf-log-que', 'graf-leyenda', 'graf-episodios']; // lo que cambia al mover el tramo
let _grafVista = null, _grafMes = null; // el último dibujo y el mes que se estaba leyendo
// Los datos no dan para acercar más de un año: la nota de debajo del gráfico lo dice durante unos segundos.
let _tope = 0;
function grafTope() {
  clearTimeout(_tope); _tope = setTimeout(() => { _tope = 0; dash.draw('graf-detalle'); }, 5000);
  dash.draw('graf-detalle');
}
dash.draw('graf-detalle', (el) => { const t = T(_tope ? 'graf.tope' : 'graf.detalle'); el.classList.toggle('p27-detalle-fin', !!_tope); if (el.textContent !== t) el.textContent = t; });
// Los años que hay que enseñar: donde empiezan y acaban las series elegidas.
function grafLimites() {
  const g = state.graf, con = dibujables().filter((s) => g.series.includes(s.id) && !(state.real && s.familia === 'precios')).map((s) => s.pts.filter((p) => p.v != null)).filter((p) => p.length > 1);
  if (!con.length) return [GRAF_DESDE, anoDe(finGraf())];
  const a = con.map((p) => p[0].m), b = con.map((p) => p[p.length - 1].m), l1 = anoDe(curvaDatos() ? finGraf() : d3.max(b));
  return [Math.min(l1, Math.max(GRAF_DESDE, anoDe((g.base && !g.propio ? d3.max(a) : d3.min(a)) + 1))), l1];
}
// Lo que dice el tramo, con las cifras: 100 € en cada serie que se ve, entre la primera y la última fecha que comparten todas. Los precios no son una inversión y no entran.
dash.draw('graf-conclusion', (el) => {
  if (_grafBase != null) return;
  const con = vistas(trazadas()).filter((q) => q.s.familia !== 'precios'); const media = document.querySelector('[data-draw="graf-media"]'); media.textContent = '';
  if (!con.length) { el.textContent = ''; return; }
  const a = d3.max(con, (q) => q.primero.m), b = d3.min(con, (q) => q.ultimo.m); if (b <= a) { el.textContent = T('graf.conclusion.no'); return; }
  const en = (q, m) => q.vals.filter((p) => p.y != null && p.m <= m).at(-1).y, vs = con.map((q) => ({q: q.s, s: nomSerie(q.s), v: (100 * en(q, b)) / en(q, a)})).sort((x, y) => x.v - y.v), z = vs[vs.length - 1], que = {a: mesTxt(a), b: mesTxt(b), moneda: moneda()};
  const m = [vs[0], z].filter((x) => esMedia(x.q, a) || esMedia(x.q, b)).map((x) => x.s); media.textContent = T('graf.conclusion.moneda', que) + ' ' + (vs.length > 2 ? vs.slice(1, -1).map((x) => x.s + ', ' + F.eur(x.v)).join('; ') + '. ' : '') + (m.length ? T('graf.conclusion.media', {s: [...new Set(m)].join(', ')}) + ' ' : '');
  el.textContent = vs.length === 1 ? T('graf.conclusion.una', {...que, s: z.s, v: F.eur(z.v)}) : T('graf.conclusion', {...que, min: F.eur(vs[0].v), smin: vs[0].s, max: F.eur(z.v), smax: z.s});
});
const grafZoom = {
  min: 1, tope: grafTope, cierra: 1, limites: grafLimites, tramo: () => { const [l0, l1] = grafLimites(), b = Math.max(l0, Math.min(l1, state.graf.hasta || l1)); return [Math.min(b, Math.max(l0, state.graf.desde)), b]; },
  pon: (a, b) => { state.graf.desde = a; state.graf.hasta = b === grafLimites()[1] ? null : b; TRAMO.forEach((n) => dash.draw(n)); if (_grafBase == null) dash.draw('abanico'); recuerda(); },
  lleno: () => { const [l0, l1] = grafLimites(), [a, b] = grafZoom.tramo(); return a <= Math.max(l0, grafInicial().desde) && b === l1; }, vista: () => _grafVista,
  empieza: () => { if (_grafBase == null) { const t = trazadas(); _grafBase = t.comun ?? t.ini; } },
  acaba: () => { if (_grafBase == null) return; _grafBase = null; TRAMO.forEach((n) => dash.draw(n)); dash.draw('abanico'); },
};
dash.draw('graf-tramo', (el) => botonesTramo(el, grafZoom));
dash.draw('graf-ayuda', (el) => { el.textContent = T(grafZoom.lleno() ? 'zoom.ayuda.todo' : 'zoom.ayuda.cerca'); });
// Los datos anuales, con la marca de su país; `hueca` dice cuáles van sin rellenar. Si no caben, una de cada varias y siempre la última: más pequeñas no se distinguiría su forma.
function marcasDatos(g, q, ps, x, y, pxAno, hueca) {
  const cada = Math.ceil(10 / pxAno);
  ps.filter((p, i) => (ps.length - 1 - i) % cada === 0).forEach((p) => { const h = hueca && hueca(p); g.append('path').attr('class', 'p27-dato' + (h ? ' p27-hueco' : '')).attr('d', d3.symbol(q.marca, 46)()).attr('transform', 'translate(' + x(p) + ',' + y(p) + ')').style(h ? 'stroke' : 'fill', q.color); });
}
// Las marcas del eje de fechas según lo que se ve: años o décadas; con menos de 8 años, también trimestres; con menos de 3, meses.
// Devuelve rótulos {x, t, fila, ancla} y rayas {x, larga}; los que no caben se saltan. Cada año empieza en el diciembre anterior, donde parten todas las series.
function ejeFechas(ini, fin, x, ancho, w) {
  const a0 = anoDe(ini + 1), anos = d3.range(a0, anoDe(fin) + 1), n = anos.length, px = x(ini + 1) - x(ini), inicio = (a) => a * 12 - 1, rot = [], rayas = [];
  const pasoAno = [1, 2, 5, 10, 20].find((p) => p * 12 * px >= ancho('0000') + (n < 8 ? 10 : 34)) || 20, conAno = anos.filter((a) => a % pasoAno === 0 || n < 3);
  if (n < 3) {
    const mes = L().meses, paso = [1, 2, 3, 6].find((p) => p * px >= d3.max(mes, ancho) + 5) || 12;
    d3.range(ini, fin + 1).forEach((m) => { rayas.push({x: x(m), larga: m % 12 === 0}); if (m % 12 % paso === 0 || (paso === 1 && m === ini)) rot.push({x: x(m), t: mes[m % 12], fila: 0}); });
    conAno.forEach((a) => rot.push({x: x(a * 12), t: a, fila: 1}));
  } else if (n < 8) {
    const trim = (q) => T('graf.trimestre', {n: q + 1}), caben = 3 * px >= ancho(trim(3)) + 6;
    anos.forEach((a) => d3.range(4).forEach((q) => { const m = inicio(a) + q * 3; if (m > fin) return; rayas.push({x: x(m), larga: !q}); if (caben && m + 2 <= fin) rot.push({x: x(m + 1.5), t: trim(q), fila: 0}); }));
    conAno.forEach((a) => rot.push({x: x(inicio(a) + (caben ? 1.5 : 0)), t: a, fila: caben ? 1 : 0}));
  } else conAno.forEach((a) => rot.push({x: x(inicio(a)), t: a, fila: 0}));
  // En los bordes, el rótulo se mete hacia dentro.
  rot.forEach((r) => { const l = ancho(r.t) / 2; r.x = Math.max(l, Math.min(w - l, r.x)); });
  return {rot: rot, rayas: rayas, filas: 1 + d3.max(rot, (r) => r.fila)};
}
// --- Recesiones sombreadas (`state.graf.rec`) y curva de tipos (`state.graf.curva`), cada una con su zona. La curva va en una banda propia bajo el gráfico, con su escala, y nunca en un segundo eje.
const ZONAS = ['no', 'usa', 'euro'];
const mesFin = (t) => (t[5] === 'T' ? +t.slice(0, 4) * 12 + t[6] * 3 - 1 : mesN(t)); // el último mes de un trimestre
const mesFondo = (t) => (t[5] === 'T' ? T('graf.trimestre.ano', {n: t[6], a: t.slice(0, 4)}) : mesTxt(mesN(t)));
// Una recesión va desde el final del mes (o trimestre) del pico hasta el final del valle. Si la fuente da el trimestre en que empieza, desde el anterior.
function recDatos() {
  const r = dash.data('recesiones').data.find((x) => x.zona === state.graf.rec);
  return r ? {zona: r.zona, tramos: r.recesiones.map((x) => ({a: x.pico ? mesFin(x.pico) : mesFin(x.empieza) - 3, b: mesFin(x.valle)}))} : null;
}
function curvaDatos() {
  const c = dash.data('curva').data.find((x) => x.zona === state.graf.curva); if (!c) return null;
  const m0 = mesN(c.desde), fs = c.fuentes.map((f) => ({id: f.id, m: mesN(f.desde)}));
  return {zona: c.zona, ps: c.valores.map((v, i) => ({m: m0 + i, v: v})), m0: m0, m1: m0 + c.valores.length - 1, fuentes: fs, de: (m) => fs.filter((f) => f.m <= m).pop()};
}
const enRecesion = (r, m) => r.tramos.some((t) => m > t.a && m <= t.b);
for (const q of ['rec', 'curva']) dash.draw('graf-' + q, (el) => { el.querySelectorAll('[data-zona]').forEach((b) => dash.marca(b, b.dataset.zona === state.graf[q])); });
dash.draw('graf-fondo-que', (el) => {
  const r = recDatos(), c = curvaDatos(); el.hidden = !r && !c; el.replaceChildren(); if (el.hidden) return;
  const m = (k, t) => { const s = pon('span', 'p27-fondo-l'); s.append(pon('i', k), pon('span', '', t)); el.append(s); };
  if (r) { m('p27-l-rec', T('graf.fondo.rec.' + r.zona)); if (r.zona === 'euro') el.append(T('graf.fondo.rec.antes') + ' '); }
  if (c) { m('p27-l-inv', T('graf.fondo.inv')); el.append(T('graf.fondo.curva.' + c.zona, {desde: mesTxt(c.m0), hasta: mesTxt(c.m1)}) + ' '); const t = trazadas(); c.fuentes.slice(1).forEach((f, i) => f.m - 1 > t.ini && f.m <= t.fin && el.append(T('graf.curva.cambio', {mes: mesTxt(f.m), antes: T('graf.curva.fuente.' + c.fuentes[i].id), nueva: T('graf.curva.fuente.' + f.id)}) + ' ')); }
  el.append(pon('b', '', T(c ? 'graf.fondo.aviso' : 'graf.fondo.aviso.rec')));
});
dash.draw('graf-recesiones', (el) => {
  const cs = dash.data('curva').data;
  el.replaceChildren(...dash.data('recesiones').data.flatMap((z) => {
    const c = cs.find((x) => x.zona === z.zona), li = pon('li'), lc = pon('li');
    li.append(pon('b', '', T('graf.rec.' + z.zona)), ' ' + z.recesiones.map((r) => T(r.pico ? 'graf.rec.tramo' : 'graf.rec.empieza', {a: mesFondo(r.pico || r.empieza), b: mesFondo(r.valle)}) + (r.valle_bce ? ' ' + T('graf.rec.valle_bce') : '')).join('; ') + '. ' + T('graf.rec.fuente', {fecha: F.date(z.leido)}) + ' ');
    z.fuentes.forEach((x, i) => li.append(i ? '; ' : '', enlaceA(x.url, x.fuente))); li.append('. ' + T('graf.rec.nota.' + z.zona));
    lc.append(pon('b', '', T('graf.curva.' + z.zona)), ' ' + T('graf.curva.que') + ' ');
    c.fuentes.forEach((x, i) => lc.append(i ? '; ' : '', enlaceA(x.url, x.fuente), ' (' + T('graf.curva.periodo', {desde: mesTxt(mesN(x.desde)), hasta: mesTxt(mesN(x.hasta))}) + ')')); lc.append('. ' + T('graf.curva.leido', {fecha: F.date(c.leido)}) + ' ' + T('graf.curva.nota.' + z.zona));
    return [li, lc];
  }));
});
dash.draw('graf', (el) => {
  if (!el.clientWidth) return; // pestaña oculta: no se conoce el ancho
  const datos = trazadas(), {comun, series} = datos, con = vistas(datos), g = state.graf, foco = !!_grafVista && document.activeElement === _grafVista.svg;
  // El dibujo empieza donde empiezan las series elegidas y acaba donde acaban (o, con la curva de tipos, donde acaba ella): sin tercios vacíos.
  const ini = con.length ? Math.max(datos.ini, d3.min(con, (q) => q.primero.m)) : datos.ini, fin = con.length && !curvaDatos() ? Math.min(datos.fin, d3.max(con, (q) => q.ultimo.m)) : datos.fin;
  el.replaceChildren(); _grafVista = null;
  if (!con.length) { luz('graf').v = null; el.classList.remove('p27-resaltando'); el.textContent = T(!series.length ? 'graf.vacio' : series.some((q) => q.ultimo) ? 'graf.ocultas' : 'graf.fuera'); return; }
  el.classList.toggle('p27-cerca', !grafZoom.lleno());
  const w = el.clientWidth, rec = recDatos(), curva = curvaDatos(), alto = curva ? (w < 600 ? 74 : 84) : 0, h = altoDe(el, (w < 600 ? 360 : 420) + alto), banda = curva && h < 340 ? 58 : alto, mr = 14; // en un móvil apaisado, a pantalla completa, la banda deja sitio al gráfico
  const svg = d3.select(el).append('svg').attr('width', w).attr('height', h).attr('role', 'img').attr('tabindex', 0)
    .attr('aria-label', T(enVeces() ? 'graf.aria.veces' : 'graf.aria', {moneda: moneda(), desde: anoDe(ini + 1), hasta: anoDe(fin), lista: con.map((x) => nomSerie(x.s) + ', ' + grafLee(x, x.ultimo, F.int)).join('; ')}) + (rec ? ' ' + T('graf.fondo.aria.' + rec.zona, {n: rec.tramos.filter((r) => r.b > ini && r.a < fin).length}) : '') + (curva ? ' ' + T('graf.curva.aria.' + curva.zona) : ''));
  const med = svg.append('text').attr('class', 'p27-tick'), ancho = (t) => { med.text(t); return med.node().getComputedTextLength(); };
  const ys = con.flatMap((x) => x.vals.filter((p) => p.y != null).map((p) => p.y)), [y0, y1] = d3.extent(g.base && _grafBase == null ? ys.concat(100) : ys), aire = (y1 - y0 || 1) * 0.05;
  let y = g.log ? d3.scaleLog().domain([y0 * 0.92, y1 * 1.08]) : d3.scaleLinear().domain([Math.max(0, y0 - aire), y1 + aire]);
  let marcas = y.ticks(6);
  if (g.log) { const n = (t) => +String(t.toExponential())[0]; const redondas = marcas.filter((t) => [1, 2, 5].includes(n(t))); if (redondas.length > 2) marcas = redondas; }
  const rotulo = ejeY(marcas, g.log), num = marcas.some((t) => t % 1) ? F.d1 : F.int;
  const ml = Math.ceil(d3.max(marcas, (t) => ancho(rotulo(t)))) + 10, x = d3.scaleLinear().domain([ini, fin]).range([ml, w - mr]);
  // Nombres de los episodios en filas, para que no se pisen.
  const eps = dash.data('episodios').data.map((e) => ({e: e, x: x(mesN(e.mes)), m: mesN(e.mes)})).filter((q) => q.m > ini && q.m <= fin), filas = [];
  eps.forEach((q) => {
    const l = ancho(q.e.nombre); q.ini = Math.max(ml, Math.min(q.x - l / 2, w - mr - l));
    q.fila = filas.findIndex((f) => f + 8 < q.ini); if (q.fila < 0) q.fila = filas.push(0) - 1;
    filas[q.fila] = q.ini + l;
  });
  const fechas = ejeFechas(ini, fin, x, ancho, w), pie = h - 12 - fechas.filas * 14, mb = h - pie + banda, mt = 10 + filas.length * 15; y.range([h - mb, mt]); med.remove(); svg.attr('data-base', h - mb);
  marcas.forEach((t) => {
    svg.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('text').attr('class', 'p27-tick').attr('x', ml - 6).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(rotulo(t));
  });
  const total = anoDe(fin) - anoDe(ini + 1) + 1;
  fechas.rayas.forEach((r) => { svg.append('line').attr('x1', r.x).attr('x2', r.x).attr('y1', pie).attr('y2', pie + (r.larga ? 7 : 4)).style('stroke', 'var(--cds-chart-muted)'); });
  fechas.rot.forEach((r) => { svg.append('text').attr('class', 'p27-tick').attr('data-fecha', r.fila).attr('x', r.x).attr('y', pie + 19 + r.fila * 14).attr('text-anchor', 'middle').text(r.t); });
  if (rec) {
    const tramo = (a, b) => { const x0 = x(Math.max(a, ini)), x1 = x(Math.min(b, fin)); return x1 > x0 ? {x: x0, w: Math.max(2, x1 - x0)} : null; };
    const s = svg.append('g').attr('class', 'p27-recesiones');
    rec.tramos.map((q) => tramo(q.a, q.b)).filter(Boolean).forEach((q) => {
      s.append('rect').attr('x', q.x).attr('width', q.w).attr('y', mt).attr('height', pie - mt);
      s.append('rect').attr('class', 'p27-rec-b').attr('x', q.x).attr('width', q.w).attr('y', mt - 4).attr('height', 4); // la barra que la marca también sin depender del tono
    });
  }
  if (curva) {
    // La banda de la curva: su propia escala, con el cero siempre a la vista.
    const b0 = h - mb + 26, ps = curva.ps.filter((p) => p.m >= ini && p.m <= fin), g2 = svg.append('g').attr('class', 'p27-curva');
    g2.append('text').attr('class', 'p27-tick p27-curva-t').attr('x', ml).attr('y', b0 - 7).text(T(w < 600 ? 'graf.curva.corta' : 'graf.curva.rotulo.' + curva.zona));
    if (ps.length < 2) g2.append('text').attr('class', 'p27-tick p27-curva-t').attr('x', ml).attr('y', b0 + 22).text(T('graf.curva.sin'));
    else {
      const [v0, v1] = d3.extent(ps.map((p) => p.v).concat(0, 1)), cy = d3.scaleLinear().domain([v0, v1]).range([pie - 5, b0 + 2]);
      if (ps[0].m > ini) g2.append('g').attr('class', 'p27-sindatos').append('rect').attr('x', ml).attr('width', x(ps[0].m) - ml).attr('y', b0).attr('height', pie - b0);
      const cero = cy(0), marca = Math.floor(v1);
      [0].concat(cero - cy(marca) > 11 ? marca : []).forEach((t) => g2.append('text').attr('class', 'p27-tick').attr('x', ml - 6).attr('y', cy(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text((t ? '+' : '') + F.int(t)));
      g2.append('path').attr('class', 'p27-curva-inv').attr('d', d3.area().x((p) => x(p.m)).y0(cero).y1((p) => Math.max(cero, cy(p.v)))(ps));
      curva.fuentes.slice(1).filter((f) => f.m - 1 > ini && f.m <= fin).forEach((f) => g2.append('line').attr('class', 'p27-curva-f').attr('x1', x(f.m - 0.5)).attr('x2', x(f.m - 0.5)).attr('y1', b0).attr('y2', pie)); // donde cambia la fuente
      g2.append('line').attr('class', 'p27-curva-0').attr('x1', ml).attr('x2', w - mr).attr('y1', cero).attr('y2', cero);
      g2.append('path').attr('class', 'p27-curva-l').attr('d', d3.line().x((p) => x(p.m)).y((p) => cy(p.v))(ps));
    }
  }
  // Zona donde las series anuales ya no tienen datos.
  const anuales = con.filter((q) => q.s.anual), corte = d3.max(anuales, (q) => q.ultimo.m);
  const hayZona = anuales.length > 0 && corte < fin - 11;
  // Antes de la fecha común no se dibuja nada.
  if (comun != null && comun > ini) svg.append('g').attr('class', 'p27-sindatos').append('rect').attr('x', ml).attr('y', mt).attr('width', Math.max(0, x(comun) - ml)).attr('height', h - mb - mt);
  if (hayZona) {
    const r = svg.append('g').attr('class', 'p27-sindatos'), x1 = x(corte);
    r.append('rect').attr('x', x1).attr('y', mt).attr('width', w - mr - x1).attr('height', h - mb - mt);
  }
  eps.forEach((q) => {
    const r = svg.append('g').attr('class', 'p27-episodio');
    r.append('line').attr('x1', q.x).attr('x2', q.x).attr('y1', 17 + q.fila * 15).attr('y2', mt); // une el nombre con su fecha
    r.append('text').attr('x', q.ini).attr('y', 13 + q.fila * 15).text(q.e.nombre); r.append('title').text(q.e.que_paso);
  });
  if (enVeces() && y.domain()[0] <= 100 && y.domain()[1] >= 100 && marcas.every((t) => Math.abs(y(t) - y(100)) > 12)) svg.append('text').attr('class', 'p27-tick').attr('x', ml - 6).attr('y', y(100)).attr('dy', '0.32em').attr('text-anchor', 'end').text(unoTxt()); // la referencia, con su rótulo si cabe
  if (y.domain()[0] <= 100 && y.domain()[1] >= 100) svg.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(100)).attr('y2', y(100)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '5 4');
  const linea = d3.line().defined((p) => p.y != null).x((p) => x(p.m)).y((p) => y(p.y));
  con.forEach((q) => {
    const r = svg.append('g').attr('class', 'p27-serie').attr('data-serie', q.s.id);
    // Los tramos con precios medios van con puntos redondos y marcas huecas.
    const tramos = [];
    q.vals.forEach((p, i) => { const media = esMedia(q.s, p.m), t = tramos[tramos.length - 1]; if (t && t.media === media) t.ps.push(p); else tramos.push({media: media, ps: i ? [q.vals[i - 1], p] : [p]}); });
    tramos.forEach((t) => { const l = r.append('path').attr('d', linea(t.ps)).style('fill', 'none').style('stroke', q.color).style('stroke-width', 2).style('stroke-dasharray', q.dash); if (t.media) l.attr('class', 'p27-media'); });
    if (q.s.anual) marcasDatos(r, q, q.vals.filter((p) => p.y != null), (p) => x(p.m), (p) => y(p.y), x(12) - x(0), (p) => esMedia(q.s, p.m));
  });
  // El nombre de cada serie, junto a su última cifra; si se pisan, se apartan. En un móvil no caben y quedan la leyenda y las casillas.
  if (w >= 600) {
    const puntos = con.flatMap((q) => q.vals.filter((p) => p.y != null).flatMap((p, i, ps) => (q.s.anual && i ? [1, 2, 3, 4, 5, 6].map((k) => [x(ps[i - 1].m + (p.m - ps[i - 1].m) * k / 6), y(ps[i - 1].y + (p.y - ps[i - 1].y) * k / 6)]) : [[x(p.m), y(p.y)]]))), puestos = [];
    con.forEach((q) => {
      const t = svg.select('.p27-serie[data-serie="' + q.s.id + '"]').append('text').attr('class', 'p27-serie-n').attr('text-anchor', 'end').style('fill', q.color).text(nomSerie(q.s)), l = t.node().getComputedTextLength(), fx = Math.min(w - mr, x(q.ultimo.m) + 4), y0n = y(q.ultimo.y);
      // De los sitios cercanos, el que menos líneas y nombres tapa.
      const tapa = ([d, dx]) => { const b = y0n + d, fin = fx + dx; if (b < mt + 12 || b > h - mb - 20) return 1e6; return puntos.filter(([px, py]) => px > fin - l - 5 && px < fin + 5 && py > b - 14 && py < b + 6).length + 1000 * puestos.filter((o) => Math.abs(o.b - b) < 15 && o.a < fin + 3 && o.c > fin - l - 3).length + (Math.abs(d) - dx) / 60; };
      const [d, dx] = d3.least([-10, 4, 18, -24, 32, -38, 46, -54, 62, -72, 80, -90, 98].flatMap((d) => [0, -14, -36, -60].map((dx) => [d, dx])), tapa), b = y0n + d; t.attr('x', fx + dx).attr('y', b); puestos.push({b: b, a: fx + dx - l, c: fx + dx});
    });
  }
  // El rótulo va encima de las líneas, para que no lo tachen.
  if (hayZona) svg.append('g').attr('class', 'p27-sindatos').append('text').attr('class', 'p27-tick').attr('x', w - mr - 4).attr('y', h - mb - 8).attr('text-anchor', 'end').text(T('graf.zona', {a: anoDe(corte)}));
  const regla = svg.append('line').attr('y1', mt).attr('y2', pie).style('stroke', 'var(--color-fg)').style('display', 'none');
  const tip = pon('div', 'p27-tip'); tip.hidden = true; el.append(tip);
  let k = Math.max(ini, Math.min(fin, _grafMes == null ? fin : _grafMes));
  // El valor de cada serie en ese mes; de las anuales, su último dato, sin interpolar. Si no hay, se dice.
  const lee = (q, m) => { const p = q.s.anual ? q.vals.filter((v) => v.m <= m && v.m > m - 12).pop() : q.vals.find((v) => v.m === m); return p && p.y != null ? p : null; };
  const muestra = (m) => {
    k = _grafMes = Math.max(ini, Math.min(fin, m));
    regla.attr('x1', x(k)).attr('x2', x(k)).style('display', null);
    tip.replaceChildren(pon('div', 'p27-tip-h', mesTxt(k) + ' · ' + moneda()), ...filasTip('graf', con.map((q) => ({q: q, p: lee(q, k)})).sort((a, b) => (b.p ? b.p.y : -1) - (a.p ? a.p.y : -1)).map(({q, p}) => ({id: q.s.id, s: q, t: nomSerie(q.s) + ': ' + (p ? grafLee(q, p, num) + (q.s.anual ? ' (' + T(esMedia(q.s, p.m) ? 'graf.cierre.media' : 'graf.cierre', {a: anoDe(p.m)}) + ')' : '') : T('sin_dato'))}))));
    const fila = (t) => tip.append(pon('div', 'p27-tip-fondo', t));
    if (curva) { const v = curva.ps[k - curva.m0]; fila(T('graf.curva.tip.' + curva.zona) + ': ' + (v ? T('termo.puntos', {v: conSigno(v.v)}) + ' (' + (v.v < 0 ? T('graf.curva.invertida') + '; ' : '') + T('graf.curva.fuente.' + curva.de(k).id) + ')' : T('sin_dato'))); }
    if (rec && enRecesion(rec, k)) fila(T('graf.fondo.rec.' + rec.zona));
    tip.hidden = false; ponTip('graf', tip, x(k), {w: w, ml: ml, mr: mr, y0: mt, y1: h - mb});
  };
  const calla = () => { tip.hidden = true; regla.style('display', 'none'); };
  const mk = cajaMarca(svg, x, mt, pie, (a, b) => [a * 12 - 1, Math.min(fin, b * 12 + 11)], (a, b, px) => {
    regla.style('display', 'none'); tip.replaceChildren(pon('div', 'p27-tip-h', a === b ? String(a) : T('zoom.tramo', {desde: a, hasta: b})));
    tip.classList.remove('p27-tip-min', 'p27-tip-sola'); tip.style.width = ''; tip.hidden = false; tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, px + 10)) + 'px'; tip.style.top = mt + 'px';
  });
  _grafVista = {svg: svg.node(), x: x, w: w, ml: ml, mr: mr, ano: (m) => (m + 1) / 12, anoLeido: () => (k + 1) / 12, lee: (px) => muestra(Math.round(x.invert(px))), calla: calla, ...mk};
  ponVista('graf', {caja: el, svg: svg.node(), tip: tip, curvas: con.map((q) => ({id: q.s.id, ps: q.vals.map((p) => (p.y == null ? null : [x(p.m), y(p.y)]))})), lee: _grafVista.lee, relee: () => muestra(k), calla: calla,
    orden: () => con.map((q) => ({id: q.s.id, p: lee(q, k)})).sort((a, b) => (b.p ? b.p.y : -1) - (a.p ? a.p.y : -1)).map((q) => q.id)});
  if (foco) { svg.node().focus({preventScroll: true}); muestra(k); }
  svg.on('focus', () => muestra(k)).on('blur', calla).on('keydown', (e) => {
    const s = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (!s) return;
    e.preventDefault(); muestra(k + s * (e.shiftKey || total < 3 ? 1 : 12)); // de año en año o, de cerca, de mes en mes
  });
});
dash.draw('graf-leyenda', (el) => {
  const datos = trazadas(), {ini, series, comun} = datos, g = state.graf, activa = document.activeElement, foco = el.contains(activa) ? activa.dataset.foco : null, solas = vistas(datos);
  el.replaceChildren(...series.map((q) => {
    const li = pon('li'), id = q.s.id, b = pon('button', 'p27-graf-l'), t = pon('span', '', nomSerie(q.s) + ': '); li.dataset.serie = id; li.classList.toggle('p27-oculta', q.oculta);
    b.type = 'button'; b.dataset.oculta = id; b.dataset.foco = 'o-' + id; dash.marca(b, !q.oculta); b.disabled = !q.ultimo;
    if (!q.ultimo) t.append(T(state.real && q.s.familia === 'precios' ? 'graf.descontada' : 'graf.sin_periodo'));
    else {
      t.append(frente(g.lee === 'anual' ? q.ultimo.y / q.primero.y : q.ultimo.y, g.lee === 'anual' ? 1 : 100, grafLee(q, q.ultimo, F.int)), ' ' + (g.lee === 'anual' ? T('graf.ra.tramo', {desde: mesTxt(q.primero.m), hasta: mesTxt(q.ultimo.m)}) : T('graf.en', {mes: mesTxt(q.ultimo.m)})));
      if (!g.base || _grafBase != null) t.append(' · ' + T('graf.vale100', {v: unoTxt(), mes: mesTxt(q.base)}));
      else if (comun == null && q.primero.m > ini + 1) t.append(' · ', pon('b', '', T('graf.empieza', {v: unoTxt(), mes: mesTxt(q.primero.m)})));
      if (q.oculta) t.append(' · ', pon('b', '', T('graf.oculta')));
    }
    b.append(muestraSerie(q.s), t); li.append(b);
    if (q.ultimo) { const s = pon('button', 'p27-link', T('graf.solo')); s.type = 'button'; s.dataset.solo = id; s.dataset.foco = 's-' + id; s.setAttribute('aria-label', T('graf.solo.aria', {serie: nomSerie(q.s)})); dash.marca(s, solas.length === 1 && solas[0] === q && g.ocultas.length); li.append(s); }
    return li;
  }));
  if (foco) { const f = Array.from(el.querySelectorAll('[data-foco]')).find((x) => x.dataset.foco === foco); if (f) f.focus({preventScroll: true}); }
  const medias = solas.filter((q) => q.vals.some((p) => esMedia(q.s, p.m)));
  if (medias.length) {
    const li = pon('li'), g = d3.select(li).append('svg').attr('width', 26).attr('height', 10).attr('aria-hidden', 'true');
    g.append('line').attr('class', 'p27-media').attr('x1', 2).attr('x2', 25).attr('y1', 5).attr('y2', 5).style('stroke', 'var(--color-fg)'); g.append('circle').attr('class', 'p27-hueco').attr('cx', 13).attr('cy', 5).attr('r', 3.5).style('stroke', 'var(--color-fg)');
    li.append(pon('span', '', T('graf.media', {lista: medias.map((q) => nomSerie(q.s) + ', ' + q.s.medias.map(([a, b]) => a + '–' + b).join(', ')).join('; ')}))); el.append(li);
  }
  alumbra('graf');
});
// Qué episodios recoge cada serie elegida: con dato mensual, solo con el dato del año o sin dato.
dash.draw('graf-episodios', (el) => {
  const {ini, fin, series} = trazadas(), eps = dash.data('episodios').data.filter((e) => mesN(e.mes) > ini && mesN(e.mes) <= fin);
  el.replaceChildren(); el.closest('.p27-tablewrap').hidden = !eps.length || !series.length;
  if (!eps.length || !series.length) return;
  const cab = pon('tr'), cuerpo = pon('tbody'), thead = pon('thead');
  cab.append(pon('th', '', T('graf.serie')), ...eps.map((e) => pon('th', '', e.nombre))); thead.append(cab);
  series.forEach((q) => {
    const tr = pon('tr'); tr.append(pon('th', '', nomSerie(q.s)));
    eps.forEach((e) => {
      const m = mesN(e.mes), hay = q.vals.some((p) => p.y != null && (q.s.anual ? anoDe(p.m) === anoDe(m) : p.m === m));
      const caso = !hay ? 'no' : q.s.anual ? (e.breve === 'si' ? 'breve' : 'anual') : 'si';
      tr.append(pon('td', caso === 'no' || caso === 'breve' ? 'p27-falta' : '', T('graf.caso.' + caso)));
    });
    cuerpo.append(tr);
  });
  el.append(thead, cuerpo);
});
// --- «Abanico del pasado»: qué dieron todos los periodos de N años que caben en el tramo elegido. Describe el pasado; no prevé nada.
const MIN_SIN_SOLAPAR = 3;
const nivelInf = () => { const inf = new Map(dash.data('largas').data.find((s) => s.familia === 'ajuste').pts.map((p) => [p.m, p.v])); return (de, a) => (state.real ? inf.get(de) / inf.get(a) : 1); };
// De una serie: su último dato, los años usados, cuántos periodos hay y, si bastan, los percentiles 10, 50 y 90 de cada año, siempre de los mismos periodos.
function abanicoDe(s, a, b, n) {
  const [c0, c1] = s.comprobado || [GRAF_DESDE, 9999], real = nivelInf(), sirve = new Map(s.pts.filter((p) => p.v != null && p.m >= c0 * 12 - 1 && p.m <= c1 * 12 + 11 && Number.isFinite(real(p.m, p.m))).map((p) => [p.m, p.v]));
  const u = Math.max(...sirve.keys()), previo = [...sirve].filter(([m]) => m >= u - 12 * Math.max(3, n)).map(([m, v]) => ({t: (m - u) / 12, y: (100 * v / sirve.get(u)) * real(u, m)}));
  const ms = [...sirve.keys()].filter((m) => m >= a * 12 - 1 && m <= b * 12 + 11), anos = d3.range(1, n + 1);
  const casos = ms.filter((m) => m + 12 * n <= b * 12 + 11 && anos.every((t) => sirve.has(m + 12 * t)));
  const de = ms[0], hasta = ms[ms.length - 1], sueltos = ms.length ? Math.floor((hasta - de) / (12 * n)) : 0;
  const r = {s: s, u: u, previo: previo, casos: casos.length, sueltos: sueltos, desde: ms.length ? Math.floor((de + 1) / 12) : null, hasta: ms.length ? anoDe(hasta) : null, anos: null, ...colorSerie(s)};
  if (sueltos >= MIN_SIN_SOLAPAR) r.anos = [{t: 0, p10: 100, p50: 100, p90: 100}].concat(anos.map((t) => {
    const v = casos.map((m) => (100 * sirve.get(m + 12 * t) / sirve.get(m)) * real(m, m + 12 * t)).sort(d3.ascending);
    return {t: t, p10: d3.quantileSorted(v, 0.1), p50: d3.quantileSorted(v, 0.5), p90: d3.quantileSorted(v, 0.9)};
  }));
  return r;
}
const abanicoFrase = (q, n) => { const f = q.anos[n]; return T('abanico.frase', {plazo: anosTxt(n), desde: q.desde, hasta: q.hasta, bajo: F.eur(f.p10), alto: F.eur(f.p90), tipico: F.eur(f.p50)}); };
let _abanicoAno = null; // el punto que se estaba leyendo
dash.draw('abanico', (el) => {
  const g = state.graf, cuerpo = document.getElementById('abanico-cuerpo'), n = state.plazo, [a, b] = grafZoom.tramo();
  document.getElementById('abanico-ver').checked = g.abanico; cuerpo.hidden = !g.abanico; if (!g.abanico) return;
  const elegidas = dibujables().filter((s) => g.series.includes(s.id)), qs = elegidas.filter((s) => s.familia !== 'precios').map((s) => abanicoDe(s, a, b, n)), con = qs.filter((q) => q.anos);
  const sel = con.find((q) => q.s.id === g.elegida) || con[0], en = (id) => document.getElementById('abanico-' + id);
  en('tramo').textContent = T('abanico.tramo', {desde: a, hasta: b, plazo: anosTxt(n)});
  en('precios').hidden = elegidas.length === qs.length;
  const anuales = qs.filter((q) => q.s.anual); en('anuales').hidden = !anuales.length;
  en('anuales-txt').textContent = T('abanico.anuales', {lista: anuales.map((q) => T('abanico.parte', {serie: nomSerie(q.s), mes: mesTxt(q.u), desde: q.s.comprobado[0], hasta: q.s.comprobado[1]})).join('; ')});
  const lista = en('series'), foco = lista.contains(document.activeElement) ? document.activeElement.dataset.abanico : null;
  lista.replaceChildren(...qs.map((q) => {
    const li = pon('li'), bt = pon('button', 'p27-segb', nomSerie(q.s)); bt.type = 'button'; bt.dataset.abanico = q.s.id; bt.dataset.serieB = q.s.id; bt.style.setProperty('--serie', q.color); bt.disabled = !q.anos; dash.marca(bt, q === sel);
    bt.prepend(trazo(q, 22));
    const cuantos = q.casos ? T('abanico.periodos', {n: F.int(q.casos), sueltos: q.sueltos, desde: q.desde, hasta: q.hasta}) : T('abanico.ninguno');
    li.append(bt, pon('span', '', q.anos ? T('abanico.tipico', {v: F.eur(q.anos[n].p50)}) + ' · ' + cuantos : cuantos + (q.casos ? '. ' : ' ') + T('abanico.corto', {plazo: anosTxt(n), min: MIN_SIN_SOLAPAR}))); return li;
  }));
  if (foco) { const f = lista.querySelector('[data-abanico="' + foco + '"]'); if (f) f.focus({preventScroll: true}); }
  const caja = en('graf'), habia = caja.contains(document.activeElement); caja.replaceChildren(); caja.hidden = !sel; en('pie').hidden = !sel;
  en('llena').hidden = !sel && !caja.closest('.p27-llena'); en('vacio').hidden = !!sel; en('vacio').textContent = T(qs.length ? 'abanico.vacio' : 'abanico.sin_series', {plazo: anosTxt(n)});
  en('frase').textContent = sel ? nomSerie(sel.s) + '. ' + abanicoFrase(sel, n) : ''; if (!sel || !caja.clientWidth) return;
  const w = caja.clientWidth, h = altoDe(caja, w < 600 ? 320 : 380), mt = 26, mb = 26, atras = Math.max(3, n), fin = sel.anos[n];
  const svg = d3.select(caja).append('svg').attr('width', w).attr('height', h).attr('role', 'img').attr('tabindex', 0).attr('aria-label', T('abanico.aria', {serie: nomSerie(sel.s), moneda: moneda()}) + ' ' + abanicoFrase(sel, n));
  const med = svg.append('text').attr('class', 'p27-tick'), ancho = (t) => { med.text(t); return med.node().getComputedTextLength(); };
  const ys = con.flatMap((q) => q.previo.map((p) => p.y).concat(q.anos.map((p) => p.p50))).concat(sel.anos.flatMap((p) => [p.p10, p.p90])), [y0, y1] = d3.extent(ys), aire = (y1 - y0) * 0.05;
  const y = d3.scaleLinear().domain([Math.max(0, y0 - aire), y1 + aire]).range([h - mb, mt]), marcas = y.ticks(6), num = marcas.some((t) => t % 1) ? F.d1 : F.int;
  const ml = Math.ceil(d3.max(marcas, (t) => ancho(num(t)))) + 10, mr = Math.ceil(d3.max([fin.p10, fin.p50, fin.p90], (v) => ancho(F.eur(v)))) + 12, x = d3.scaleLinear().domain([-atras, n]).range([ml, w - mr]); med.remove();
  svg.append('rect').attr('class', 'p27-abanico-fondo').attr('x', x(0)).attr('width', x(n) - x(0)).attr('y', mt).attr('height', h - mb - mt);
  marcas.forEach((t) => {
    svg.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('text').attr('class', 'p27-tick').attr('x', ml - 6).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(num(t));
  });
  svg.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(100)).attr('y2', y(100)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '5 4');
  const paso = (atras + n) * 34 > w - ml - mr ? 2 : 1;
  d3.range(-atras, n + 1).filter((t) => t % paso === 0).forEach((t) => { svg.append('text').attr('class', 'p27-tick').attr('x', x(t)).attr('y', h - 7).attr('text-anchor', 'middle').text(t > 0 ? '+' + t : t < 0 ? '−' + -t : '0'); });
  const area = d3.area().x((p) => x(p.t)).y0((p) => y(p.p10)).y1((p) => y(p.p90)), raya = (k) => d3.line().x((p) => x(p.t)).y((p) => y(p[k]));
  const banda = svg.append('g').attr('class', 'p27-serie p27-abanico-b').attr('data-serie', sel.s.id); banda.append('path').attr('class', 'p27-abanico-banda').attr('d', area(sel.anos)).style('fill', sel.color);
  ['p10', 'p90'].forEach((k) => banda.append('path').attr('d', raya(k)(sel.anos)).style('fill', 'none').style('stroke', sel.color).style('stroke-width', 1));
  con.filter((q) => q !== sel).concat(sel).forEach((q) => {
    const g = svg.append('g').attr('class', 'p27-serie').attr('data-serie', q.s.id);
    g.append('path').attr('d', raya('y')(q.previo)).style('fill', 'none').style('stroke', q.color).style('stroke-width', q === sel ? 2.5 : 1.5).style('stroke-dasharray', q.dash);
    if (q.marca) marcasDatos(g, q, q.previo, (p) => x(p.t), (p) => y(p.y), x(1) - x(0));
    g.append('path').attr('class', 'p27-abanico-tipico').attr('d', raya('p50')(q.anos)).style('stroke', q.color).style('stroke-width', q === sel ? 4 : 2.5);
  });
  svg.append('line').attr('class', 'p27-abanico-corte').attr('x1', x(0)).attr('x2', x(0)).attr('y1', mt - 6).attr('y2', h - mb);
  svg.append('text').attr('class', 'p27-abanico-rotulo').attr('x', x(0) - 6).attr('y', mt - 12).attr('text-anchor', 'end').text(T('abanico.ultimo'));
  svg.append('text').attr('class', 'p27-abanico-rotulo').attr('x', x(0) + 6).attr('y', mt - 12).text(T('abanico.zona'));
  // Las tres cifras del final, separadas para que no se pisen.
  const pies = [fin.p90, fin.p50, fin.p10].map((v) => ({v: v, y: y(v)})); pies.forEach((p, i) => { if (i) p.y = Math.max(p.y, pies[i - 1].y + 13); });
  for (let i = 2, tope = h - mb; i >= 0; i--) { pies[i].y = Math.min(pies[i].y, tope); tope = pies[i].y - 13; }
  pies.forEach((p, i) => { svg.append('text').attr('class', 'p27-abanico-rotulo').attr('x', x(n) + 6).attr('y', p.y).attr('dy', '0.32em').style('font-weight', i === 1 ? 700 : null).text(F.eur(p.v)); });
  const regla = svg.append('line').attr('y1', mt).attr('y2', h - mb).style('stroke', 'var(--color-fg)').style('display', 'none'), tip = pon('div', 'p27-tip'); tip.hidden = true; caja.append(tip);
  let k = Math.max(-atras, Math.min(n, _abanicoAno == null ? n : _abanicoAno));
  const muestra = (t) => {
    k = _abanicoAno = Math.max(-atras, Math.min(n, Math.round(t)));
    regla.attr('x1', x(k)).attr('x2', x(k)).style('display', null);
    const f = k > 0 ? sel.anos[k] : null, otras = con.filter((q) => q !== sel);
    const pasado = (q) => { const p = q.previo.find((v) => Math.abs(v.t - k) < 1e-6); return nomSerie(q.s) + ', ' + mesTxt(q.u + 12 * k) + ': ' + (p ? F.eur(p.y) : T('sin_dato')); };
    const futuro = (q) => (q === sel ? T('abanico.tip.sel', {serie: nomSerie(q.s), bajo: F.eur(f.p10), alto: F.eur(f.p90), tipico: F.eur(f.p50)}) : T('abanico.otra', {serie: nomSerie(q.s), v: F.eur(q.anos[k].p50)}));
    tip.replaceChildren(pon('div', 'p27-tip-h', (f ? T('abanico.tip', {t: anosTxt(k)}) : k ? T('abanico.antes', {t: anosTxt(-k)}) : T('abanico.ultimo')) + ' · ' + moneda()), ...filasTip('abanico', [sel, ...otras].map((q) => ({id: q.s.id, s: q, t: (f ? futuro : pasado)(q)}))));
    tip.hidden = false; ponTip('abanico', tip, x(k), {w: w, ml: ml, mr: mr, y0: mt, y1: h - mb});
  };
  const calla = () => { tip.hidden = true; regla.style('display', 'none'); }, lee = (px) => muestra(x.invert(px)), mueve = (e) => lee(e.clientX - svg.node().getBoundingClientRect().left);
  const altura = (q) => { const p = k > 0 ? q.anos[k] : q.previo.find((v) => Math.abs(v.t - k) < 1e-6); return p ? (k > 0 ? p.p50 : p.y) : -1; };
  ponVista('abanico', {caja: caja, svg: svg.node(), tip: tip, curvas: con.map((q) => ({id: q.s.id, ps: q.previo.map((p) => [x(p.t), y(p.y)]).concat([null], q.anos.map((p) => [x(p.t), y(p.p50)]))})), lee: lee, relee: () => muestra(k), calla: calla, orden: () => con.slice().sort((a, b) => altura(b) - altura(a)).map((q) => q.s.id)});
  if (habia) { svg.node().focus({preventScroll: true}); muestra(k); }
  svg.on('pointermove', mueve).on('pointerdown', mueve).on('pointerleave', calla).on('focus', () => muestra(k)).on('blur', calla).on('keydown', (e) => { const s = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (!s) return; e.preventDefault(); muestra(k + s); });
});
dash.draw('graf-aviso', (el) => { el.hidden = !state.graf.series.some((id) => /^(bolsa|deuda)_/.test(id)); });
dash.draw('graf-gem', (el) => { el.hidden = !state.graf.series.some((id) => /^gem_/.test(id)); });
const enlaceA = (url, texto) => { const a = pon(/^https:\/\//.test(url) ? 'a' : 'span', '', texto); if (a.tagName === 'A') { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; };
const conEnlaces = (el, texto, enlaces) => { el.append(...texto.split(/\{(\d)\}/).map((t, i) => (i % 2 ? enlaces[t - 1] : t))); return el; };
dash.draw('graf-fuentes', (el) => {
  const porFuente = d3.groups(dash.data('series').data.filter((s) => s.familia !== 'ajuste').concat(dash.data('bolsa').data.map((s) => ({...s, fecha: s.leido}))), (s) => s.fuente), j = dash.data('jst').data;
  el.replaceChildren(...porFuente.map(([f, ss]) => {
    const li = pon('li'), nombres = ss.map(nomSerie).join('; '), fecha = F.date(ss[0].fecha);
    return ss[0].licencia ? conEnlaces(li, T('graf.fuente.licencia', {series: nombres, fecha: fecha}), [enlaceA(ss[0].url, f), enlaceA(ss[0].licencia_url, ss[0].licencia)]) : conEnlaces(li, T('graf.fuente', {series: nombres, fecha: fecha}), [enlaceA(ss[0].url, f)]);
  }), conEnlaces(pon('li'), T('graf.fuente.jst', {fecha: F.date(j.fecha)}), [enlaceA(j.url, j.fuente), enlaceA(j.cita_url, j.cita), enlaceA(j.licencia_url, j.licencia)]),
  conEnlaces(pon('li'), T('graf.fuente.episodios') + dash.data('episodios').data.map((e, i) => (i ? '; ' : ' ') + e.nombre + ' ({' + (i + 1) + '})').join('') + '.', dash.data('episodios').data.map((e) => enlaceA(e.url, e.fuente))));
});
// --- Correlaciones: ya vienen calculadas en data/correlaciones.json, sin las series.
const corInicial = () => ({vista: 'mensual', a: 'tipos', b: 'oro', desde: null, hasta: null});
state.cor = corInicial();
const corDatos = () => dash.data('correlaciones').data[state.cor.vista];
const corPar = (a, b) => corDatos().pares.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
const corTexto = (que, id) => { const [f, p] = id.split('_'); return p ? T('cor.' + que + '.' + f, {pais: T('pais.' + p)}) : T('cor.' + que + '.' + id); };
const F2 = (v) => F.d2(v);
const corFecha = (t) => (t.length > 4 ? mesTxt(mesN(t)) : t);
// Por debajo de esto no se distingue del azar: con pocos datos hace falta un número mayor.
const corFlojo = (p) => Math.abs(p.r) < Math.max(0.2, 2 / Math.sqrt(p.n));
dash.draw('cor-vista', (el) => { el.querySelectorAll('[data-vista]').forEach((b) => dash.marca(b, b.dataset.vista === state.cor.vista)); });
dash.draw('cor-nota', (el) => { el.textContent = T('cor.nota.' + state.cor.vista); });
dash.draw('cor-desde', (el) => { el.hidden = state.cor.vista !== 'anual'; });
dash.draw('cor-tabla', (el) => {
  const ids = corDatos().activos, cab = pon('tr'), thead = pon('thead'), cuerpo = pon('tbody');
  cab.append(pon('td'), ...ids.slice(0, -1).map((id) => { const th = pon('th', '', corTexto('nom', id)); th.scope = 'col'; return th; })); thead.append(cab);
  ids.slice(1).forEach((b, i) => {
    const tr = pon('tr'), th = pon('th', '', corTexto('nom', b)); th.scope = 'row'; tr.append(th);
    ids.slice(0, -1).forEach((a, j) => {
      const td = pon('td'); tr.append(td); if (j > i) return;
      const p = corPar(a, b), bt = pon('button', 'p27-cor', F2(p.r)); bt.type = 'button'; bt.dataset.a = a; bt.dataset.b = b;
      bt.style.setProperty('--cor', 'var(--cor-' + (p.r < 0 ? 'neg' : 'pos') + ')'); bt.style.setProperty('--fuerza', Math.round(Math.abs(p.r) * 100) + '%');
      if (state.cor.vista === 'anual') bt.append(pon('small', '', p.desde)); // el primer año del par
      bt.setAttribute('aria-label', T('cor.casilla', {a: corTexto('nom', a), b: corTexto('nom', b), r: F2(p.r)}) + '. ' + T('cor.periodo', {desde: corFecha(p.desde), hasta: corFecha(p.movil_hasta)}));
      dash.marca(bt, a === state.cor.a && b === state.cor.b); td.append(bt);
    });
    cuerpo.append(tr);
  });
  el.replaceChildren(thead, cuerpo);
});
dash.draw('cor-detalle', (el) => {
  const p = corPar(state.cor.a, state.cor.b), d = corDatos(), mensual = state.cor.vista === 'mensual', n = p.movil.length;
  const fin = mensual ? mesN(p.movil_hasta) : +p.movil_hasta, pts = p.movil.map((v, i) => ({t: fin - (n - 1 - i) * d.paso, v: v})), fecha = (t) => (mensual ? mesTxt(t) : String(t));
  const min = d3.least(pts, (q) => q.v), max = d3.greatest(pts, (q) => q.v), ventana = mensual ? d.ventana / 12 : d.ventana;
  el.replaceChildren(pon('h3', '', T('cor.par', {a: corTexto('nom', p.a), b: corTexto('nom', p.b), r: F2(p.r)})),
    pon('p', 'p27-cor-frase', corFlojo(p) ? T('cor.frase.nada', {a: corTexto('nom', p.a), b: corTexto('nom', p.b)}) : T('cor.frase.' + (Math.abs(p.r) >= 0.5 ? 'mucho' : 'algo'), {sube: corTexto('sube', p.a), tiende: corTexto('tiende', p.b), va: T(p.r > 0 ? 'cor.subir' : 'cor.bajar')})));
  if (p.a === 'tipos' && (p.b === 'bonos' || p.b.startsWith('deuda_DEU'))) el.append(pon('p', 'p27-k', T('cor.nota.bono')));
  if (p.a === 'liquidez' || p.b === 'liquidez') el.append(pon('p', 'p27-k', T('cor.nota.liquidez')));
  el.append(pon('p', '', T(max.v - min.v < 0.2 ? 'cor.rango.estable' : 'cor.rango', {ventana: ventana, min: F2(min.v), fmin: fecha(min.t), max: F2(max.v), fmax: fecha(max.t)})));
  const botones = pon('div', 'p27-seg'), caja = pon('div', 'p27-line p27-zoom p27-lienzo'); caja.setAttribute('aria-live', 'off');
  el.append(botones, caja, pon('p', 'p27-k p27-no-llena', T('zoom.ayuda.cor')), pon('p', 'p27-k', T('cor.datos.' + state.cor.vista, {n: p.n, desde: corFecha(p.desde), hasta: corFecha(p.movil_hasta), ventana: ventana})));
  // El tramo de esta línea, en años. Sin elegir ninguno se ve entera; si el elegido no cabe en este par, también.
  const ano = (t) => (mensual ? (t + 1) / 12 : t), lim = mensual ? [anoDe(pts[0].t), anoDe(fin)] : [pts[0].t, fin];
  const tramo = () => { const c = state.cor, a = Math.max(lim[0], c.desde || lim[0]), b = Math.min(lim[1], c.hasta || lim[1]); return b > a ? [a, b] : lim; };
  let vista = null, leido = fin;
  const z = {
    cierra: mensual ? 1 : 0, limites: () => lim, tramo: tramo, vista: () => vista, lleno: () => tramo().join() === lim.join(),
    pon: (a, b) => { state.cor.desde = a === lim[0] ? null : a; state.cor.hasta = b === lim[1] ? null : b; pinta(); recuerda(); },
  };
  const pinta = () => {
    const foco = !!vista && document.activeElement === vista.svg; vista = null; caja.replaceChildren(); botonesTramo(botones, z); caja.classList.toggle('p27-cerca', !z.lleno());
    const [ta, tb] = tramo(), t0 = Math.max(pts[0].t, mensual ? ta * 12 - 1 : ta), t1 = Math.min(fin, mensual ? tb * 12 + 11 : tb), vis = pts.filter((q) => q.t >= t0 && q.t <= t1);
    const w = caja.clientWidth, h = altoDe(caja, 210), mr = 12, mt = 10, mb = 24, ml = 38; if (!w) return;
    const x = d3.scaleLinear().domain([t0, t1]).range([ml, w - mr]), y = d3.scaleLinear().domain([-1, 1]).range([h - mb, mt]);
    const svg = d3.select(caja).append('svg').attr('width', w).attr('height', h).attr('role', 'img').attr('tabindex', 0).attr('aria-label', T('cor.aria', {a: corTexto('nom', p.a), b: corTexto('nom', p.b), min: F2(min.v), max: F2(max.v)}));
    [-1, -0.5, 0, 0.5, 1].forEach((t) => {
      svg.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)).style('stroke', t ? 'var(--cds-chart-grid)' : 'var(--cds-chart-reference)').style('stroke-dasharray', t ? null : '5 4');
      svg.append('text').attr('class', 'p27-tick').attr('x', ml - 6).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(F.d1(t));
    });
    const paso = [1, 2, 5, 10].find((q) => (ano(t1) - ano(t0)) / q <= w / 60) || 10, enX = (a) => x(mensual ? a * 12 - 1 : a);
    d3.range(Math.ceil(ano(t0) / paso) * paso, ano(t1) + 0.01, paso).forEach((a) => { svg.append('text').attr('class', 'p27-tick').attr('x', enX(a)).attr('y', h - 6).attr('text-anchor', enX(a) > w - 26 ? 'end' : 'middle').text(a); });
    // Un dibujo dentro del dibujo recorta la línea en los bordes del tramo.
    svg.append('svg').attr('x', ml).attr('width', w - mr - ml).attr('height', h).attr('viewBox', [ml, 0, w - mr - ml, h].join(' ')).append('g').attr('class', 'p27-serie').attr('data-serie', 'cor').append('path').attr('class', 'p27-cor-linea').attr('d', d3.line().x((q) => x(q.t)).y((q) => y(q.v))(pts));
    const punto = svg.append('circle').attr('r', 4).style('fill', 'var(--color-fg)').style('display', 'none'), tip = pon('div', 'p27-tip'); tip.hidden = true; caja.append(tip);
    const cerca = (t) => d3.leastIndex(vis, (q) => Math.abs(q.t - t));
    let k = cerca(leido);
    const muestra = (i) => {
      k = Math.max(0, Math.min(vis.length - 1, i)); const q = vis[k]; leido = q.t;
      punto.attr('cx', x(q.t)).attr('cy', y(q.v)).style('display', null);
      tip.replaceChildren(pon('div', 'p27-tip-h', T('cor.hasta', {ventana: ventana, fecha: fecha(q.t)})), ...filasTip('cor', [{id: 'cor', s: {color: 'var(--color-fg)'}, t: F2(q.v)}]));
      tip.hidden = false; ponTip('cor', tip, x(q.t), {w: w, ml: ml, mr: mr, y0: mt, y1: h - mb});
    };
    const calla = () => { tip.hidden = true; punto.style('display', 'none'); };
    const mk = cajaMarca(svg, x, mt, h - mb, (a, b) => (mensual ? [Math.max(t0, a * 12 - 1), Math.min(t1, b * 12 + 11)] : [a, b]), (a, b, px) => {
      punto.style('display', 'none'); tip.className = 'p27-tip'; tip.style.width = ''; tip.replaceChildren(pon('div', 'p27-tip-h', T('zoom.tramo', {desde: a, hasta: b})));
      tip.hidden = false; tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, px + 10)) + 'px'; tip.style.top = mt + 'px';
    });
    vista = {svg: svg.node(), x: x, w: w, ml: ml, mr: mr, ano: ano, anoLeido: () => ano(vis[k].t), lee: (px) => muestra(cerca(x.invert(px))), calla: calla, ...mk};
    ponVista('cor', {caja: caja, svg: svg.node(), tip: tip, curvas: [{id: 'cor', ps: vis.map((q) => [x(q.t), y(q.v)])}], lee: vista.lee, relee: () => muestra(k), calla: calla, orden: () => ['cor']});
    if (foco) { svg.node().focus({preventScroll: true}); muestra(k); }
    svg.on('focus', () => muestra(k)).on('blur', calla).on('keydown', (e) => {
      const s = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (!s) return; e.preventDefault(); muestra(k + s);
    });
  };
  pinta(); conZoom(caja, z); botones.addEventListener('click', pulsaTramo(z)); REPINTA.set(caja, pinta); miraLienzos();
});
dash.draw('cor-fuentes', (el) => {
  const c = dash.data('correlaciones').data; el.replaceChildren();
  conEnlaces(el, T('cor.fuentes', {fecha: F.date(c.fecha)}) + c.fuentes.map((f, i) => (i ? ', ' : ' ') + '{' + (i + 1) + '}').join('') + '.', c.fuentes.map((f) => enlaceA(f.url, f.fuente)));
});
const COR = ['cor-vista', 'cor-nota', 'cor-desde', 'cor-tabla', 'cor-detalle'];
const GRAF = ['graf-conclusion', 'graf-series', 'graf-lleno', 'graf-anos', 'graf-ajustes', 'graf-lee', 'graf-aviso', 'graf-gem', 'graf-tramo', 'graf-ayuda', 'graf-comun', 'graf-eje', 'graf-eje-anual', 'graf-rec', 'graf-curva', 'graf-contexto', 'graf', 'graf-fondo-que', 'graf-sugiere', 'graf-log-que', 'graf-todas', 'graf-lee-que', 'graf-depende', 'graf-leyenda', 'graf-episodios', 'abanico'];

dash.draw('heat', (body) => {
  const g = dash.data('simulacion');
  body.replaceChildren();
  if (g.status !== 'ok' || !Array.isArray(g.data)) return;
  const rows = g.data.filter((r) => r.anos === state.plazo);
  PERFILES.forEach((p) => {
    const tr = document.createElement('tr');
    const th = document.createElement('td'); th.textContent = T('perfil.' + p); th.className = 'p27-ev-t'; tr.append(th);
    ESCS.forEach((e) => {
      const td = document.createElement('td'); td.className = 'p27-r';
      const r = rows.find((x) => x.perfil === p && x.escenario_id === e);
      const ini = g.data.find((x) => x.perfil === p && x.escenario_id === e && x.anos === 0);
      if (r && ini) {
        const k = real(r.valor / ini.valor, state.plazo, e);
        const b = pon('button', 'p27-celda'); b.type = 'button';
        b.setAttribute('aria-label', T('heat.cargar', {plantilla: T('perfil.' + p), valor: F.eur(state.importe * k) + ' (' + moneda() + ')', escenario: nomEsc(e)}));
        b.append(frente(k, 1, F.eur(state.importe * k)), pon('small', '', F.spct((k - 1) * 100)));
        td.append(b);
        b.addEventListener('click', () => { plantilla(p); abre('cartera'); document.getElementById('tab-cartera').focus(); });
      } else td.textContent = '—';
      tr.append(td);
    });
    body.append(tr);
  });
});

dash.draw('c-bloques', (el) => {
  const d = listo(el, ['indices']); if (!d) return;
  const rows = Array.isArray(d[0]) ? d[0].filter((r) => r.escenario_id === state.esc && r.anos <= state.plazo) : [];
  if (!rows.length) { el.textContent = '—'; return; }
  const series = catalogo().map((a) => ({id: a.id, name: nomActivo(a), icono: icono(a), color: colorActivo(a), dash: trazoActivo(a), values: rows.filter((r) => r.bloque_id === a.id).sort((x, y) => x.anos - y.anos).map((r) => ({x: 2026 + r.anos, y: real(r.indice, r.anos, r.escenario_id)}))}));
  lineas(el, series, {fmt: F.eur, tick: F.int, base: 100, titulo: (a) => T('final_de', {ano: a}) + ' · ' + moneda(), aria: T('bloques.aria', {escenario: nomEsc(state.esc)})});
});

const DIAS_LETRA = 45; // la Letra sale de una subasta al mes
const mercadoViejo = (r) => (Date.parse(hoyISO()) - Date.parse(r.fecha)) / 864e5 > (r.id === 'letra12' ? DIAS_LETRA : DIAS_ANTIGUO);
const MERCADO_CERCA = ['sp500', 'nasdaq', 'us10y', 'bund10y', 'brent', 'oro', 'eurusd'];
dash.draw('mercados', (el) => {
  const d = listo(el, ['mercado']); if (!d) return;
  // A la vista, los más seguidos; el resto, a un clic.
  const tabla = (filas) => {
    const tb = pon('table', 'p27-table p27-merc'), cab = pon('tr'), cabeza = pon('thead', 'p27-oculto'), cuerpo = pon('tbody');
    cab.append(...['mercado.col.que', 'mercado.col.valor', 'comun.fecha'].map((k) => { const x = pon('th', '', T(k)); x.scope = 'col'; return x; })); cabeza.append(cab);
    filas.forEach((r) => {
      const tr = pon('tr'), th = pon('th', '', r.indicador), v = pon('td', 'p27-r'), f = pon('td', 'p27-k'), viejo = mercadoViejo(r), punto = pon('span', 'p27-punto' + (viejo ? ' p27-punto-no' : '')); th.scope = 'row';
      v.append(pon('b', '', cifra(r))); if (r.unidad !== '%') v.append(' ', pon('small', 'p27-k', r.unidad));
      punto.append(pon('span', 'p27-oculto', T(viejo ? 'mercado.antiguo' : 'mercado.aldia'))); f.append(punto, F.date(r.fecha)); tr.append(th, v, f); cuerpo.append(tr);
    });
    tb.setAttribute('aria-labelledby', 'h-mercados'); tb.append(cabeza, cuerpo); return tb;
  };
  const abierto = !!el.querySelector('details')?.open, mas = pon('details', 'p27-more'), cerca = d[0].filter((r) => MERCADO_CERCA.includes(r.id)), resto = d[0].filter((r) => !MERCADO_CERCA.includes(r.id));
  mas.open = abierto; mas.append(pon('summary', '', T('mercado.mas')), tabla(resto)); el.replaceChildren(tabla(cerca), ...(resto.length ? [mas] : []));
});
dash.draw('mercados-fuentes', (el) => {
  const d = listo(el, ['mercado']); if (!d) return;
  el.replaceChildren(...d[0].map((r) => { const li = pon('li'), p = pon('p', 'p27-k'); conEnlaces(p, T('mercado.fuente'), [enlaceA(r.url, r.fuente)]); p.append(' ', pon('span', 'p27-chip', T('modo.' + r.modo))); li.append(pon('b', '', r.indicador), p, pon('p', 'p27-k', r.nota));
    // Los datos abiertos de Taiwán piden decir quién los da, de qué año son, cómo se llaman y su licencia, con su frase: sin eso, el permiso no vale.
    if (r.licencia) { const a = pon('p', 'p27-k'); r.fuentes.forEach((f, i) => a.append(i ? '; ' : '', enlaceA(f.url, T('mercado.de.' + f.id)), ' (' + r.fecha.slice(0, 4) + ')')); a.append('. ' + r.licencia.texto + ' ', enlaceA(r.licencia.url, 'Open Government Data License')); li.append(a); }
    return li; }));
});

// Termómetro: cuatro lecturas del presente. Cada frase sale de los números de termometro.json: sin colores de alarma, sin predecir y sin conectarlo con la cartera.
const TERMO = [['recesion', [['usa', 'curva_usa'], ['euro', 'curva_euro']]], ['liquidez', [['m1', 'm1'], ['m3', 'm3']]], ['tipos', [['bce', 'tipo_bce'], ['fed', 'tipo_fed']]], ['inflacion', [['euro', 'ipc_euro'], ['usa', 'ipc_usa']]]];
const TERMO_QUIETO = 6, TERMO_MES = 75; // meses sin cambios para decir que un tipo está quieto; días desde el final de su mes para que un dato mensual sea antiguo
const mesesEntre = (a, b) => { const x = new Date(a + 'T00:00Z'), y = new Date(b + 'T00:00Z'); return (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth() - (y.getUTCDate() < x.getUTCDate() ? 1 : 0); };
const haceTxt = (n) => (n < 1 ? T('termo.menos') : n === 1 ? T('termo.mes') : T('termo.meses', {n: n}));
const segun = (v) => (v > 0 ? 'mas' : v < 0 ? 'menos' : 'igual');
const fechaCorta = (f) => (f.length > 7 ? F.date(f) : T('graf.mes', {m: L().meses[f.slice(5) - 1], a: f.slice(0, 4)})), conSigno = (v) => (v > 0 ? '+' : '') + F.d2(v), finDeMes = (f) => (f.length > 7 ? Date.parse(f) : Date.UTC(+f.slice(0, 4), +f.slice(5), 0));
const termoViejo = (r) => (Date.parse(hoyISO()) - finDeMes(r.fecha)) / 864e5 > (r.fecha.length > 7 ? DIAS_ANTIGUO : TERMO_MES);
function termoValor(r) {
  if (/^curva/.test(r.id)) return T('termo.puntos', {v: conSigno(r.valor)});
  if (r.id === 'tipo_fed') return T('termo.banda', {a: F.d2(r.valor), b: F.pct2(r.alto)});
  return r.id === 'tipo_bce' ? F.pct2(r.valor) : /^m/.test(r.id) ? F.spct(r.valor) : F.pct(r.valor);
}
function termoEstado(r) {
  if (/^curva/.test(r.id)) {
    const si = r.valor < 0, otro = si ? r.positiva : r.invertida;
    return otro ? T(si ? 'termo.curva.si' : 'termo.curva.no', {fecha: F.date(otro), hace: haceTxt(mesesEntre(otro, r.fecha))}) : T(si ? 'termo.curva.siempre' : 'termo.curva.nunca');
  }
  if (/^m/.test(r.id)) return T('termo.dinero.' + segun(+r.valor.toFixed(1)), {nominal: F.spct(r.nominal), inflacion: F.spct(r.inflacion)});
  if (/^ipc/.test(r.id)) return T('termo.ipc.' + r.id.slice(4) + '.' + segun(+(r.valor - 2).toFixed(1)));
  const n = mesesEntre(r.desde, r.fecha), sube = r.sentido > 0;
  const fin = r.sin_cambio ? ' ' + T('termo.tipo.reunion', {fecha: F.date(r.sin_cambio)}) : '';
  if (n >= TERMO_QUIETO) return T(sube ? 'termo.tipo.quieto.subida' : 'termo.tipo.quieto.bajada', {hace: haceTxt(n), fecha: F.date(r.desde)}) + fin;
  return (r.cambios === 1 ? T(sube ? 'termo.tipo.sube' : 'termo.tipo.baja', {fecha: F.date(r.desde)}) : T(sube ? 'termo.tipo.suben' : 'termo.tipo.bajan', {n: r.cambios <= 10 ? T('termo.n.' + r.cambios) : r.cambios, fecha: F.date(r.primero)})) + fin;
}
// La historia de una lectura, mes a mes: la de las curvas está en curva.json y la del resto, en termo-historia.json.
function termoHistoria(id) {
  if (!/^curva/.test(id)) return dash.data('termo-historia').data.find((x) => x.id === id);
  const z = dash.data('curva').data.find((x) => x.zona === id.slice(6)); return z && {...z, fuentes: z.fuentes};
}
function termoPuesto(r) {
  const h = termoHistoria(r.id); if (!h) return '';
  const vs = h.valores.filter((v) => v != null), menos = vs.filter((v) => v < r.valor).length, ano = h.desde.slice(0, 4);
  return !menos ? T('termo.puesto.baja', {ano: ano}) : !vs.some((v) => v > r.valor) ? T('termo.puesto.alta', {ano: ano}) : T('termo.puesto', {pc: F.pct0(Math.max(1, Math.min(99, (100 * menos) / vs.length))), ano: ano}); // sin redondear a «ninguno» ni a «todos»
}
const tensionPuesto = (r) => T('tension.puesto', {pc: F.pct0(Math.max(1, Math.min(99, 100 * r.debajo))), ano: r.desde.slice(0, 4)}), tensionVieja = (r) => (Date.parse(hoyISO()) - Date.parse(r.fecha)) / 864e5 > DIAS_ANTIGUO;
const termoDe = (id) => dash.data('termometro').data.find((x) => x.id === id), termoGrupo = (id) => TERMO.find(([, filas]) => filas.some((f) => f[1] === id)), termoNombre = (id) => T('termo.' + termoGrupo(id)[1].find((f) => f[1] === id)[0]);
const termoFecha = (r) => (r.desde ? T('termo.vigente', {fecha: F.date(r.desde)}) : fechaCorta(r.fecha));
state.lectura = null; // la lectura abierta: el id de termometro.json, 'ciss' o ninguna
dash.draw('lecturas', (el) => {
  const d = listo(el, ['termometro', 'tension', 'curva', 'termo-historia']); if (!d) return;
  const foco = el.contains(document.activeElement) ? document.activeElement.dataset.lectura : null;
  el.replaceChildren(...TERMO.concat([['tension', [['ciss', 'ciss']]]]).map(([grupo, filas]) => {
    const s = pon('section', 'p27-lec-g'), h = pon('h4', '', T('termo.' + grupo)), fila = pon('div', 'p27-lec-f'); s.append(h, fila);
    filas.forEach(([nombre, id]) => {
      const r = id === 'ciss' ? tension() : termoDe(id), b = pon('button', 'p27-segb p27-lec'); b.type = 'button'; b.dataset.lectura = id; const q = {curva: 'curva', tipo: 'tipos', ipc: 'inflacion'}[id.split('_')[0]]; if (q) b.dataset.expl = 'glos.' + q + '.que'; b.append(pon('span', 'p27-lec-n', T('termo.' + nombre))); fila.append(b);
      if (!r) { b.append(pon('span', '', T('sin_dato'))); b.disabled = true; dash.marca(b, false); return; }
      b.append(pon('span', 'p27-lec-v', id === 'ciss' ? F.d3(r.valor) : termoValor(r))); const pie = pon('span', 'p27-lec-p'); pie.append(pon('span', 'p27-lec-d', id === 'ciss' ? F.date(r.fecha) : termoFecha(r)), ' · ', pon('span', 'p27-lec-q', id === 'ciss' ? tensionPuesto(r) : termoPuesto(r))); b.append(pie);
      if (id === 'ciss' ? tensionVieja(r) : termoViejo(r)) pie.append(' ', pon('b', '', T('mercado.antiguo')));
      dash.marca(b, state.lectura === id); b.setAttribute('aria-controls', id === 'ciss' ? 'tension' : 'lectura');
    });
    return s;
  }));
  if (foco) el.querySelector('[data-lectura="' + foco + '"]').focus({preventScroll: true});
  document.getElementById('tension').hidden = state.lectura !== 'ciss'; document.getElementById('lectura').hidden = !state.lectura || state.lectura === 'ciss' || !termoDe(state.lectura);
});
const LECTURA = ['lecturas', 'lectura-titulo', 'lectura-hoy', 'lectura-que', 'lectura-tramo', 'lectura-graf', 'lectura-pie', 'tension-tramo', 'tension'];
function lecturaAbre(id) { state.lectura = id; state.lecturaTramo = null; _simples['lectura-graf'] = null; LECTURA.forEach((n) => dash.draw(n)); }
document.querySelector('[data-draw="lecturas"]').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lectura]'); if (!b) return; lecturaAbre(state.lectura === b.dataset.lectura ? null : b.dataset.lectura);
  if (state.lectura) document.getElementById(state.lectura === 'ciss' ? 'tension' : 'lectura').scrollIntoView({block: 'nearest'});
});
const lecturaVe = () => (state.lectura && state.lectura !== 'ciss' && dash.data('termometro').status === 'ok' ? termoDe(state.lectura) : null);
const lecturaTitulo = (r) => T('lectura.titulo', {grupo: T('termo.' + termoGrupo(r.id)[0]), nombre: termoNombre(r.id)});
dash.draw('lectura-titulo', (el) => { const r = lecturaVe(); el.textContent = r ? lecturaTitulo(r) : ''; });
dash.draw('lectura-que', (el) => { const r = lecturaVe(); el.textContent = r ? T('termo.' + termoGrupo(r.id)[0] + '.que') : ''; });
dash.draw('lectura-hoy', (el) => {
  const r = lecturaVe(); if (!r) return; const chips = pon('span', 'p27-chips'), chip = (t, clase) => chips.append(pon('span', 'p27-chip' + (clase || ''), t)), frase = pon('p', 'p27-note');
  if (r.calculo) chip(T('termo.calculo')); if (r.provisional) chip(T('termo.provisional')); if (termoViejo(r)) chip(T('mercado.antiguo'), ' p27-antiguo');
  frase.append(pon('b', '', termoPuesto(r)), ' ' + termoEstado(r)); el.dataset.termo = r.id; el.replaceChildren(pon('span', 'p27-v', termoValor(r)), pon('span', 'p27-k', termoFecha(r)), chips, frase);
});
dash.draw('lectura-pie', (el) => {
  const r = lecturaVe(); if (!r) return; const h = termoHistoria(r.id), fs = h.fuentes || [h], lista = pon('span'); fs.forEach((f, i) => lista.append(i ? ' · ' : '', enlaceA(f.url, f.fuente)));
  el.replaceChildren(); conEnlaces(el, T('termo.lee') + ' ' + T('lectura.pie', {desde: fechaCorta(h.desde), hasta: fechaCorta(h.hasta)}).replace('{1}', '{2}'), [enlaceA(r.url, T('termo.fuente.' + r.fuente)), lista]);
  if (r.id === 'tipo_fed') el.append(' ' + T('lectura.pie.fed')); if (h.valores.includes(null)) el.append(' ' + T('lectura.pie.hueco'));
});
dash.draw('termometro-pie', (el) => { const d = listo(el, ['termometro']), r = d && d[0].find((x) => x.id === 'ipc_usa'); if (!d) return; el.replaceChildren(); conEnlaces(el, T('termo.pie', {leido: r ? F.date(r.leido) : '—'}), [enlaceA('https://www.nber.org/research/data/us-business-cycle-expansions-and-contractions', 'NBER')]); });

// --- «Qué hizo cada activo otras veces» (data/veces.json) y la tabla de adelantos (data/adelantos.json). Reglas fijadas en el README antes de ver resultados. Sin colores, sin orden por resultado y sin conectarlo con la cartera.
// Si la regla de cada caso se cumple hoy: true, false o null (dato antiguo o que falta).
function vecesHoy(id) {
  const t = (x) => { const r = dash.data('termometro').data.find((q) => q.id === x); return r && !termoViejo(r) ? r : null; };
  if (id === 'ciss') { const r = tension(); return (Date.parse(hoyISO()) - Date.parse(r.fecha)) / 864e5 > DIAS_ANTIGUO ? null : d3.mean(r.semanas.slice(-4)) > dash.data('veces').data.umbral_ciss; }
  if (id === 'curva') { const r = t('curva_usa'); return r && r.valor < 0; }
  if (/^ipc/.test(id)) { const r = t('ipc_euro'); return r && r.valor > +id.slice(3); }
  const r = t(id.startsWith('euro') ? 'tipo_bce' : 'tipo_fed'); if (!r || r.hace6 == null) return null;
  return (id.endsWith('sube') ? 1 : -1) * (r.valor - r.hace6) >= 0.25 - 1e-9;
}
const conMas = (f, v, d) => (+v.toFixed(d) === 0 ? F[d ? 'pct' : 'pct0'](0) : F[f](v)); // el cero, sin signo
dash.draw('veces', (el) => {
  const d = listo(el, ['veces', 'activos', 'termometro', 'tension']); if (!d) return;
  const v = d[0], modo = state.real ? 'hoy' : 'sin', cab = pon('tr'), thead = pon('thead'), cuerpo = pon('tbody');
  const cabeza = (t, ...mas) => { const th = pon('th'); th.scope = 'col'; th.append(pon('span', 'p27-veces-t', t), ...mas); return th; };
  cab.append(cabeza(T('veces.activo')), cabeza(T('veces.siempre'), pon('span', 'p27-veces-k', T('veces.siempre.que'))), ...v.casos.map((c) => {
    const hoy = vecesHoy(c.id), th = cabeza(T('veces.caso.' + c.id)); th.dataset.caso = c.id;
    if (hoy !== false) th.append(pon('span', 'p27-chip p27-veces-hoy', T(hoy ? 'veces.hoy' : 'veces.hoy.nose'))); return th;
  }));
  thead.append(cab);
  const casilla = (r, caso) => {
    const td = pon('td'); if (!r || !r.n) { td.append(pon('span', 'p27-veces-k', T('sin_dato'))); return td; }
    if (r.lista) { // con menos de cinco, sin mediana: cada episodio, con el mes en que empezó
      const ul = pon('ul', 'p27-veces-l'); r.lista.forEach((x) => ul.append(pon('li', '', T('veces.uno', {mes: mesTxt(mesN(x.de)), v: conMas('spct', x.v, 1)}))));
      td.append(ul, pon('span', 'p27-veces-pocos', T(r.n === 1 ? 'veces.pocos.uno' : 'veces.pocos', {n: r.n}))); return td;
    }
    td.append(pon('b', 'p27-veces-m', conMas('spct', r.mediana, 1)), pon('span', 'p27-veces-k', T('veces.rango', {peor: conMas('spct0', r.peor, 0), mejor: conMas('spct0', r.mejor, 0)})));
    if (caso) td.append(pon('span', 'p27-veces-k', T('veces.n', {n: r.n})));
    return td;
  };
  d[1].forEach((a) => {
    const x = v.activos.find((q) => q.id === a.id), tr = pon('tr'), th = pon('th'); th.scope = 'row'; th.append(pon('span', '', a.nombre));
    if (x) th.append(pon('span', 'p27-veces-k', T('veces.desde', {mes: mesTxt(mesN(x.desde))})));
    tr.append(th, casilla(x && x.siempre[modo]), ...v.casos.map((c) => casilla(x && c.activos[a.id][modo], true))); cuerpo.append(tr);
  });
  el.replaceChildren(thead, cuerpo);
});
dash.draw('veces-detalle', (el) => {
  const v = dash.data('veces').data, enlaces = (li, fs) => { fs.forEach((f, i) => li.append(i ? '; ' : '', enlaceA(f.url, f.fuente))); li.append('.'); };
  el.replaceChildren(...v.casos.map((c) => {
    const li = pon('li'); li.append(pon('b', '', T('veces.caso.' + c.id) + ':'), ' ' + T('veces.regla.' + c.id, {umbral: F.d3(v.umbral_ciss)}) + ' ' + T('veces.episodios', {n: c.episodios.length, lista: c.episodios.map((e) => T(e.sigue ? 'veces.sigue' : 'veces.tramo', {a: mesTxt(mesN(e.de)), b: mesTxt(mesN(e.a))})).join('; ')}) + ' ' + T('veces.fuente') + ' ');
    enlaces(li, c.fuentes); return li;
  }), ...d3.groups(v.activos, (a) => a.fuente).map(([f, as]) => { const li = pon('li'); li.append(pon('b', '', as.map((a) => (activo(a.id) || {nombre: a.id}).nombre).join('; ') + ':'), ' '); enlaces(li, [{fuente: f, url: as[0].url}]); return li; }));
});
dash.draw('veces-fecha', (el) => { const v = dash.data('veces').data; el.textContent = T('veces.fecha', {fecha: F.date(v.fecha), hasta: mesTxt(mesN(v.hasta))}); });
const trimTxt = (t) => T('graf.trimestre.ano', {n: t.at(-1), a: t.slice(0, 4)}), sinCero = (c) => c.lo > 0 || c.hi < 0;
dash.draw('adelantos', (el) => {
  const d = listo(el, ['adelantos']); if (!d) return;
  const cab = pon('tr'), thead = pon('thead'), cuerpo = pon('tbody'), num = (v) => (v > 0 ? '+' : '') + F.d2(v), col = (t) => { const th = pon('th', '', t); th.scope = 'col'; return th; };
  cab.append(col(T('adel.lectura')), col(T('adel.anos')), ...d[0].filas[0].todo.map((c) => col(T(c.a ? 'adel.antes' : 'adel.mismo', {n: c.a})))); thead.append(cab);
  d[0].filas.forEach((f) => ['todo', 'sin_covid'].forEach((k) => {
    const tr = pon('tr'), c0 = f[k][0];
    if (k === 'todo') { const th = pon('th', '', T('adel.' + f.id)); th.scope = 'rowgroup'; th.rowSpan = 2; tr.append(th); }
    const anos = pon('td'); anos.append(pon('span', 'p27-veces-k', T('adel.' + k, {desde: trimTxt(c0.desde), hasta: trimTxt(c0.hasta)}))); tr.append(anos, ...f[k].map((c) => { const td = pon('td'); td.append(pon(sinCero(c) ? 'b' : 'span', 'p27-veces-m', num(c.r)), pon('span', 'p27-veces-k', T('adel.margen', {lo: num(c.lo), hi: num(c.hi)})), pon('span', 'p27-veces-k', T('adel.n', {n: c.n}))); return td; }));
    cuerpo.append(tr);
  }));
  el.replaceChildren(thead, cuerpo);
});
dash.draw('adelantos-frase', (el) => { const c = dash.data('adelantos').data.filas.flatMap((f) => f.todo.concat(f.sin_covid)); el.textContent = T('adel.cuenta', {n: c.filter(sinCero).length, total: c.length}); });
dash.draw('adelantos-pie', (el) => { const a = dash.data('adelantos').data; el.replaceChildren(T('adel.fuentes', {fecha: F.date(a.fecha)}) + ' '); a.fuentes.forEach((f, i) => el.append(i ? '; ' : '', enlaceA(f.url, f.fuente))); el.append('.'); });

// Tensión en los mercados financieros (CISS, del BCE), de 0 a 1. Describe lo que ya ha pasado: sin niveles de alarma, sin colores de pérdida o ganancia y sin conectarlo con la cartera.
const tension = () => dash.data('tension').data[0];
dash.draw('tension-hoy', (el) => {
  const r = tension(), chips = pon('span', 'p27-chips'), frase = pon('p', 'p27-note');
  chips.append(pon('span', 'p27-chip', T('modo.' + r.modo)));
  if ((Date.parse(hoyISO()) - Date.parse(r.fecha)) / 864e5 > DIAS_ANTIGUO) chips.append(pon('span', 'p27-chip p27-antiguo', T('mercado.antiguo')));
  frase.append(pon('b', '', tensionPuesto(r)), ' ' + T('tension.alto', {v: F.d3(r.alto.valor), fecha: F.date(r.alto.fecha)}));
  el.replaceChildren(pon('span', 'p27-v', F.d3(r.valor)), pon('span', 'p27-k', T('tension.escala', {fecha: F.date(r.fecha)})), chips, frase);
});
dash.draw('tension-pie', (el) => { const r = tension(); el.replaceChildren(); conEnlaces(el, T('tension.pie', {serie: r.serie, desde: F.date(r.desde), hasta: F.date(r.fecha)}), [enlaceA(r.url, T('tension.fuente'))]); });
const tensionLim = () => { const r = tension(); return [+r.desde.slice(0, 4), +r.fecha.slice(0, 4)]; };
state.tension = null; // el tramo de años que se ve; sin elegir ninguno, todo
const tensionZoom = {
  min: 1, cierra: 1, limites: tensionLim, tramo: () => state.tension || tensionLim(), lleno: () => !state.tension, vista: () => _simples.tension?.vista,
  pon: (a, b) => { state.tension = [a, b].join() === tensionLim().join() ? null : [a, b]; ['tension-tramo', 'tension'].forEach((n) => dash.draw(n)); },
};
dash.draw('tension-tramo', (el) => botonesTramo(el, tensionZoom));
// Una sola serie en el tiempo, con los episodios: la tensión (por semanas) y cada lectura del termómetro (por meses).
// q: {n: nombre del dibujo, id, zoom, todas: [{m, v, i}], lim: [primer mes, último], eje(ps): marcas, fmt: del eje, aria, cab(p): fecha del punto, dice(p): su valor, paso: puntos por flecha}. El eje cuenta meses y el número de un mes es su último día, como en «Histórico».
const _simples = {}; // de cada dibujo, el punto que se lee y su vista
function grafSimple(el, q) {
  const foco = el.contains(document.activeElement), color = 'var(--color-fg)', guarda = _simples[q.n] || (_simples[q.n] = {k: null, vista: null}), [ta, tb] = q.zoom.tramo();
  const w = el.clientWidth, h = altoDe(el, w < 600 ? 260 : 300), mr = 14, ini = Math.max(q.lim[0], ta * 12 - 1), fin = Math.min(q.lim[1], tb * 12 + 11), ps = q.todas.filter((p) => p.m >= ini && p.m <= fin);
  el.replaceChildren(); el.classList.toggle('p27-cerca', !q.zoom.lleno());
  const svg = d3.select(el).append('svg').attr('width', w).attr('height', h).attr('role', 'img').attr('tabindex', 0).attr('aria-label', q.aria);
  const med = svg.append('text').attr('class', 'p27-tick'), ancho = (t) => { med.text(t); return med.node().getComputedTextLength(); };
  const marcas = q.eje(ps), ml = Math.ceil(d3.max(marcas, (t) => ancho(q.fmt(t)))) + 10, x = d3.scaleLinear().domain([ini, fin]).range([ml, w - mr]);
  const eps = dash.data('episodios').data.map((e) => ({e: e, x: x(mesN(e.mes) - 0.5), m: mesN(e.mes)})).filter((z) => z.m > ini && z.m <= fin), filas = [];
  eps.forEach((z) => { const l = ancho(z.e.nombre); z.ini = Math.min(z.x + 3, w - mr - l); z.fila = filas.findIndex((f) => f + 8 < z.ini); if (z.fila < 0) z.fila = filas.push(0) - 1; filas[z.fila] = z.ini + l; });
  const fechas = ejeFechas(ini, fin, x, ancho, w), mb = 12 + fechas.filas * 14, mt = 14 + filas.length * 15, y = d3.scaleLinear().domain(d3.extent(marcas)).range([h - mb, mt]); med.remove();
  marcas.forEach((t) => {
    svg.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)).style('stroke', t === 0 && marcas[0] < 0 ? 'var(--cds-chart-axis)' : 'var(--cds-chart-grid)');
    svg.append('text').attr('class', 'p27-tick').attr('x', ml - 6).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(q.fmt(t));
  });
  fechas.rayas.forEach((f) => { svg.append('line').attr('x1', f.x).attr('x2', f.x).attr('y1', h - mb).attr('y2', h - mb + (f.larga ? 7 : 4)).style('stroke', 'var(--cds-chart-muted)'); });
  fechas.rot.forEach((f) => { svg.append('text').attr('class', 'p27-tick').attr('x', f.x).attr('y', h - mb + 19 + f.fila * 14).attr('text-anchor', 'middle').text(f.t); });
  eps.forEach((z) => {
    const g = svg.append('g').attr('class', 'p27-episodio');
    g.append('line').attr('x1', z.x).attr('x2', z.x).attr('y1', 8 + z.fila * 15).attr('y2', h - mb);
    g.append('text').attr('x', z.ini).attr('y', 13 + z.fila * 15).text(z.e.nombre); g.append('title').text(z.e.que_paso);
  });
  svg.append('g').attr('class', 'p27-serie').attr('data-serie', q.id).append('path').attr('d', d3.line().defined((p) => p.v != null).x((p) => x(p.m)).y((p) => y(p.v))(ps)).style('fill', 'none').style('stroke', color).style('stroke-width', 1.5);
  const regla = svg.append('line').attr('y1', mt).attr('y2', h - mb).style('stroke', 'var(--cds-chart-axis)').style('display', 'none'), tip = pon('div', 'p27-tip'); tip.hidden = true; el.append(tip);
  let k = guarda.k == null ? ps.length - 1 : Math.max(0, Math.min(ps.length - 1, guarda.k - ps[0].i));
  const muestra = (i) => {
    k = Math.max(0, Math.min(ps.length - 1, i)); const p = ps[k]; guarda.k = p.i; const ep = eps.find((z) => z.m === Math.ceil(p.m));
    regla.attr('x1', x(p.m)).attr('x2', x(p.m)).style('display', null);
    tip.replaceChildren(pon('div', 'p27-tip-h', q.cab(p)), ...filasTip(q.n, [{id: q.id, s: {color: color}, t: q.dice(p)}]), ...(ep ? [pon('div', '', ep.e.nombre)] : []));
    tip.hidden = false; ponTip(q.n, tip, x(p.m), {w: w, ml: ml, mr: mr, y0: mt, y1: h - mb});
  };
  const calla = () => { tip.hidden = true; regla.style('display', 'none'); }, lee = (px) => muestra(d3.leastIndex(ps, (p) => Math.abs(x(p.m) - px)));
  ponVista(q.n, {caja: el, svg: svg.node(), tip: tip, curvas: [{id: q.id, ps: ps.map((p) => (p.v == null ? null : [x(p.m), y(p.v)]))}], lee: lee, relee: () => muestra(k), calla: calla, orden: () => [q.id]});
  guarda.vista = {svg: svg.node(), x: x, w: w, ml: ml, mr: mr, ano: (m) => (m + 1) / 12, anoLeido: () => (ps[k].m + 1) / 12, lee: lee, calla: calla, ...cajaMarca(svg, x, mt, h - mb, (a, b) => [Math.max(ini, a * 12 - 1), Math.min(fin, b * 12 + 11)], (a, b, px) => {
    regla.style('display', 'none'); tip.className = 'p27-tip'; tip.style.width = ''; tip.replaceChildren(pon('div', 'p27-tip-h', T('zoom.tramo', {desde: a, hasta: b})));
    tip.hidden = false; tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, px + 10)) + 'px'; tip.style.top = mt + 'px';
  })};
  svg.on('focus', () => muestra(k)).on('blur', calla).on('keydown', (e) => { const s = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (!s) return; e.preventDefault(); muestra(k + s * (e.shiftKey ? 1 : q.paso)); }); // con Mayús, de uno en uno
  if (foco) svg.node().focus({preventScroll: true});
}
dash.draw('tension', (el) => {
  if (!el.clientWidth) return; // pestaña oculta o lectura cerrada
  const r = tension(), lunes = Date.parse(r.lunes), mes = (ms) => { const d = new Date(ms); return d.getUTCFullYear() * 12 + d.getUTCMonth() - 1 + d.getUTCDate() / new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); };
  const dia = (i) => Math.min(lunes + i * 6048e5 + 4 * 864e5, Date.parse(r.fecha));
  grafSimple(el, {n: 'tension', id: 'ciss', zoom: tensionZoom, todas: r.semanas.map((v, i) => ({m: mes(dia(i)), v: v, i: i})), lim: [mesN(r.desde) - 1, mesN(r.fecha)], eje: () => [0, 0.25, 0.5, 0.75, 1], fmt: F.d2, paso: 13,
    aria: T('tension.aria', {desde: r.desde.slice(0, 4), v: F.d3(r.valor), fecha: F.date(r.fecha), alto: F.d3(r.alto.valor), cuando: F.date(r.alto.fecha)}),
    cab: (p) => T('tension.semana', {fecha: F.date(new Date(dia(p.i)).toISOString().slice(0, 10))}), dice: (p) => T('tension.nombre') + ': ' + (p.v == null ? T('sin_dato') : F.d3(p.v))});
});
state.lecturaTramo = null;
const lecturaLim = () => { const r = lecturaVe(), h = r && termoHistoria(r.id); return h ? [+h.desde.slice(0, 4), +h.hasta.slice(0, 4)] : [0, 1]; };
const lecturaZoom = {
  min: 1, cierra: 1, limites: lecturaLim, tramo: () => state.lecturaTramo || lecturaLim(), lleno: () => !state.lecturaTramo, vista: () => _simples['lectura-graf']?.vista,
  pon: (a, b) => { state.lecturaTramo = [a, b].join() === lecturaLim().join() ? null : [a, b]; ['lectura-tramo', 'lectura-graf'].forEach((n) => dash.draw(n)); },
};
dash.draw('lectura-tramo', (el) => { if (lecturaVe()) botonesTramo(el, lecturaZoom); });
dash.draw('lectura-graf', (el) => {
  const r = lecturaVe(); if (!r || !el.clientWidth) return;
  const h = termoHistoria(r.id), m0 = mesN(h.desde), fmt = /^curva/.test(r.id) ? (v) => T('termo.puntos', {v: conSigno(v)}) : F.pct2, ult = h.valores.findLast((v) => v != null), titulo = lecturaTitulo(r);
  grafSimple(el, {n: 'lectura-graf', id: r.id, zoom: lecturaZoom, todas: h.valores.map((v, i) => ({m: m0 + i, v: v, i: i})), lim: [m0, mesN(h.hasta)], paso: 3,
    eje: (ps) => { const [a, b] = d3.extent(ps.filter((p) => p.v != null), (p) => p.v); return d3.scaleLinear().domain([Math.min(0, a), Math.max(0.5, b)]).nice(5).ticks(5); }, fmt: /^curva/.test(r.id) ? F.d1 : (v) => (v % 1 ? F.pct(v) : F.pct0(v)),
    aria: T('lectura.aria', {titulo: titulo, desde: fechaCorta(h.desde), hasta: fechaCorta(h.hasta), v: fmt(ult)}), cab: (p) => mesTxt(p.m), dice: (p) => termoNombre(r.id) + ': ' + (p.v == null ? T('sin_dato') : fmt(p.v))});
});

dash.draw('noticias', (el) => {
  const d = listo(el, [el.dataset.source || 'noticias']); if (!d) return;
  el.replaceChildren();
  if (!d[0].length && !el.dataset.desde) { el.textContent = T('noticias.vacio'); return; }
  const rows = d[0].slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(+el.dataset.desde || 0, el.dataset.hasta ? +el.dataset.hasta : undefined);
  if (el.dataset.desde) el.closest('details').hidden = !rows.length;
  rows.forEach((r) => {
    const it = document.createElement('div'); it.className = 'p27-new';
    const t = document.createElement(/^https:\/\//.test(String(r.url || '')) ? 'a' : 'div'); t.className = 'p27-ev-t'; t.textContent = r.titular;
    if (t.tagName === 'A') { t.href = r.url; t.target = '_blank'; t.rel = 'noopener noreferrer'; }
    const m = document.createElement('div'); m.className = 'p27-k'; m.textContent = F.date(r.fecha) + ' · ' + r.fuente + ' · ' + T('noticias.afecta', {v: r.afecta});
    it.append(t);
    if (r.por_que) { const p = document.createElement('div'); p.textContent = r.por_que; it.append(p); }
    it.append(m); el.append(it);
  });
});
dash.draw('noticias-fecha', (el) => {
  const g = dash.data('noticias');
  el.textContent = g.status === 'ok' && g.data.length ? F.date(d3.max(g.data, (r) => String(r.fecha))) : '—';
});

// --- Informe del día: lo escribe /informe (data/informes.json), con sus textos en los dos idiomas. La marca y el aviso de cada informe se ven siempre.
const DIAS_INFORME = 30, INFORME_ANTIGUO = 3;
const informes = () => dash.data('informes').data.filter((r) => (Date.parse(hoyISO()) - Date.parse(r.fecha)) / 864e5 <= DIAS_INFORME);
// El hecho se enseña hasta el final de su primera frase; el resto sigue en el desplegable. Un punto de abreviatura («EE. UU.», «U.S.») no acaba la frase.
function primeraFrase(t) {
  for (const m of t.matchAll(/[.!?][»”"]?\s+(?=[\p{Lu}\d¿¡«“"])/gu)) { const antes = t.slice(0, m.index + 1); if (!/(^|[\s(.])(\p{Lu}{1,2}|Sra?|Dra?|Mrs?|Ms|St|Inc|Corp|vs|No|núm|art)\.$/u.test(antes)) return [t.slice(0, m.index + m[0].trimEnd().length), t.slice(m.index + m[0].length)]; }
  return [t, ''];
}
function pintaInforme(r) {
  if (r.incidencia === 'sin_generar') return pon('p', 'p27-inf-aviso p27-inf-ojo', T('informe.sin_generar', {fecha: F.date(r.fecha)}));
  const l = dash.idioma, quien = pon('p', 'p27-k', T(r.revisado ? 'informe.por' : r.alias ? 'informe.auto' : 'informe.tarea', {fecha: F.date(r.fecha), alias: r.alias}));
  const chips = pon('span', 'p27-chips'); chips.append(pon('span', 'p27-chip ' + (r.revisado ? 'p27-inf-si' : 'p27-antiguo'), T(r.revisado ? 'informe.revisado' : 'informe.sin_revisar')));
  if ((Date.parse(hoyISO()) - Date.parse(r.fecha)) / 864e5 > INFORME_ANTIGUO) chips.append(pon('span', 'p27-chip p27-antiguo', T('informe.antiguo')));
  const caja = pon('div', 'p27-inf');
  const cab = pon('div', 'p27-inf-cab'); cab.append(pon('span', 'p27-inf-t', T('informe.titulo')), quien, chips);
  caja.append(cab, pon('p', 'p27-inf-aviso' + (r.revisado ? '' : ' p27-inf-ojo'), T(r.revisado ? 'informe.aviso.si' : 'informe.aviso.no')));
  if (r.incidencia === 'otro_lector') caja.append(pon('p', 'p27-inf-aviso p27-inf-ojo', T('informe.otro_lector')));
  if (!r.puntos.length) caja.append(pon('p', '', T('informe.nada')));
  // Cada párrafo empieza diciendo qué es: hecho, opinión de alguien o lectura propia.
  const parrafo = (clase, marca, texto, enlaces) => {
    const p = pon('p', clase); p.append(pon('strong', '', marca), ' ' + texto);
    if (enlaces.length) { const f = pon('span', 'p27-k'); enlaces.forEach((e, i) => f.append(i ? ' · ' : ' ', e)); p.append(f); }
    return p;
  };
  r.puntos.forEach((x) => {
    const s = pon('section', 'p27-inf-punto');
    s.append(pon('h4', '', x[l].titular));
    // A la vista, el hecho; con un clic, la lectura propia, las opiniones con su interés y de dónde sale cada cifra. Sin hecho, a la vista va la lectura.
    const lectura = parrafo('p27-inf-lec', T('informe.lectura'), x[l].lectura, []), mas = pon('details', 'p27-more p27-leer p27-inf-mas');
    mas.append(pon('summary', '', T('informe.mas.' + (!x[l].hecho ? 'opinion' : x.opiniones.length ? 'todo' : x.cifras?.length ? 'cifras' : 'lectura'))));
    if (x[l].hecho) {
      const [antes, resto] = primeraFrase(x[l].hecho), f = pon('p', 'p27-k', T('informe.fuentes') + ' '); s.append(parrafo('', T('informe.hecho', {fecha: F.date(x.fecha)}), antes, []));
      x.fuentes.forEach((q, i) => f.append(i ? ' · ' : '', enlaceA(q.url, q.primaria ? T('informe.primaria', {fuente: q[l]}) : q.indirecta ? T('informe.indirecta', {fuente: q[l]}) : q[l]))); if (resto) mas.append(pon('p', '', resto)); mas.append(f);
    }
    // Lo que solo publica una agencia lleva su marca a la vista: el hecho entero o, si el hecho tiene otra fuente, las cifras que solo da ella.
    const solas = x.agencia ? [[x.agencia]] : d3.groups((x.cifras || []).filter((c) => c.agencia), (c) => c.agencia);
    solas.forEach(([agencia, cs]) => s.append(pon('p', 'p27-inf-aviso p27-inf-ojo', T(cs ? 'informe.una.cifras' : 'informe.una', {agencia: agencia, cifras: (cs || []).map((c) => T('informe.cita', {v: c[l]})).join(', ')}))));
    // De qué fuente sale cada cifra. El informe del 30 dic 2026 es anterior y no lo lleva.
    if (x.cifras?.length) { mas.classList.add('p27-inf-cifras'); const ul = pon('ul'); ul.append(...x.cifras.map((c) => pon('li', '', T('informe.cifra', {cifra: c[l], fuentes: c.fuentes.map((n) => x.fuentes[n - 1][l]).join(', ')})))); mas.append(pon('strong', '', T('informe.cifras')), ul); }
    x.opiniones.forEach((o) => {
      const p = parrafo('p27-inf-op', T('informe.opinion', {quien: o.quien, fecha: F.date(o.fecha)}), o[l].dice, [enlaceA(o.url, o[l].fuente)]);
      p.firstChild.after(' ', pon('span', 'p27-chip p27-inf-grupo', T('informe.grupo.' + o.grupo)));
      p.append(pon('span', 'p27-k p27-inf-int', T('informe.interes', {v: o[l].interes})));
      // Nota fija de esa persona, con sus fuentes: acompaña cualquier cita suya.
      if (o.nota) { const n = pon('span', 'p27-inf-int p27-inf-nota'); n.append(pon('strong', '', T('informe.nota')), ' ' + o.nota[l]); o.nota.fuentes.forEach((f, i) => n.append(i ? ' · ' : ' ', enlaceA(f.url, f[l]))); p.append(n); }
      mas.append(p);
    });
    if (x[l].hecho) mas.append(lectura); else s.append(lectura);
    const toca = [...x.activos.map((id) => activo(id)?.nombre || id), ...x.escenarios.map((id) => T('informe.escenario', {nombre: nomEsc(id)}))];
    mas.append(pon('p', 'p27-k', T('informe.toca', {v: toca.join(' · ')})));
    s.append(mas);
    caja.append(s);
  });
  return caja;
}
dash.draw('informe', (el) => {
  const [ultimo] = informes();
  el.replaceChildren(ultimo ? pintaInforme(ultimo) : pon('p', 'p27-k', T('informe.vacio')));
});
dash.draw('informes-antes', (el) => {
  const antes = informes().slice(1);
  el.closest('details').hidden = !antes.length;
  el.replaceChildren(...antes.map((r) => {
    const d = pon('details', 'p27-more p27-inf-dia'), s = pon('summary', '', F.date(r.fecha));
    s.append(' ', pon('span', 'p27-chip ' + (r.revisado ? 'p27-inf-si' : 'p27-antiguo'), T(r.incidencia === 'sin_generar' ? 'informe.sin_informe' : r.revisado ? 'informe.revisado' : 'informe.sin_revisar')));
    d.append(s, pintaInforme(r));
    return d;
  }));
});

// Hora de la última lectura de los canales de este idioma, en hora de España.
dash.draw('lectura', (el) => {
  const g = dash.data('lectura'), d = new Date(g.status === 'ok' ? g.data[dash.idioma] : NaN);
  if (isNaN(d)) { el.textContent = '—'; return; }
  const en = (o, loc) => new Intl.DateTimeFormat(loc, {timeZone: 'Europe/Madrid', ...o}).format(d);
  el.textContent = T('noticias.lectura', {fecha: F.date(en({year: 'numeric', month: '2-digit', day: '2-digit'}, 'en-CA')), hora: en({hour: 'numeric', minute: '2-digit'}, dash.idioma === 'es' ? 'es-ES' : 'en-US')});
});

// --- Archivo de 30 días: se descarga al abrir su desplegable. Titulares tal como los publica cada medio, sin resumir ni traducir.
const TEMAS_ARCHIVO = ['ia', 'tipos', 'energia', 'metales', 'emergentes', 'cuantica', 'bitcoin'], PASO_ARCHIVO = 20;
state.archivo = {tema: '', ver: PASO_ARCHIVO};
function pintaArchivo(el, filas) {
  const a = state.archivo, botones = el.querySelector('.p27-archivo-temas'), caja = el.querySelector('.p27-archivo-l'), mas = el.querySelector('.p27-archivo-mas');
  botones.replaceChildren(...['', ...TEMAS_ARCHIVO].map((t) => {
    const n = t ? filas.filter((r) => r.temas.includes(t)).length : filas.length;
    const b = pon('button', 'p27-segb', T('archivo.boton', {tema: t ? T('archivo.tema.' + t) : T('archivo.todos'), n: F.int(n)})); b.type = 'button'; b.dataset.tema = t;
    dash.marca(b, t === a.tema);
    b.addEventListener('click', () => { a.tema = t; a.ver = PASO_ARCHIVO; pintaArchivo(el, filas); el.querySelector('[data-tema="' + t + '"]').focus(); });
    return b;
  }));
  const suyas = a.tema ? filas.filter((r) => r.temas.includes(a.tema)) : filas;
  caja.replaceChildren(...(suyas.length ? d3.groups(suyas.slice(0, a.ver), (r) => r.fecha).map(([fecha, rows]) => {
    const dia = pon('section', 'p27-archivo-dia'), ul = pon('ul');
    ul.append(...rows.map((r) => {
      const li = pon('li', 'p27-new'), t = pon(/^https:\/\//.test(r.url) ? 'a' : 'span', 'p27-ev-t', r.titular);
      if (t.tagName === 'A') { t.href = r.url; t.target = '_blank'; t.rel = 'noopener noreferrer'; }
      li.append(t, pon('span', 'p27-k', r.fuente + ' · ' + r.temas.map((x) => T('archivo.tema.' + x)).join(' · ')));
      return li;
    }));
    dia.append(pon('h4', 'p27-k', F.date(fecha)), ul);
    return dia;
  }) : [pon('p', 'p27-k', T('archivo.vacio'))]));
  const quedan = suyas.length - a.ver;
  mas.hidden = quedan <= 0; mas.textContent = T('archivo.mas', {n: F.int(Math.min(quedan, PASO_ARCHIVO))});
  mas.onclick = () => {
    const antes = a.ver; a.ver += PASO_ARCHIVO; pintaArchivo(el, filas);
    caja.querySelectorAll('a')[antes]?.focus(); // sigue leyendo donde estaba, también con el teclado
  };
}
dash.draw('archivo', (el) => {
  const det = el.closest('details');
  if (!det.dataset.listo) { det.dataset.listo = '1'; det.addEventListener('toggle', () => dash.draw('archivo')); }
  if (!det.open) return;
  const idioma = dash.idioma, estado = el.querySelector('.p27-archivo-estado'), cuerpo = el.querySelector('.p27-archivo-c');
  if (el.dataset.cargado !== idioma) { cuerpo.hidden = true; estado.hidden = false; estado.textContent = T('archivo.cargando'); }
  dash.trae('archivo').then((filas) => {
    if (idioma !== dash.idioma) return;
    el.dataset.cargado = idioma; estado.hidden = true; cuerpo.hidden = false; pintaArchivo(el, filas);
  }).catch(() => { if (idioma === dash.idioma) { cuerpo.hidden = true; estado.hidden = false; estado.textContent = T('archivo.error'); } });
});

const guardadas = (id) => { const g = dash.data(id); return g.status === 'ok' && Array.isArray(g.data) ? g.data : []; };
dash.draw('carteras', (el) => {
  const rows = guardadas('carteras').slice().sort((a, b) => (a.id < b.id ? -1 : 1)); // en el orden en que se guardaron: una recuperada con «Deshacer» vuelve a su sitio
  el.replaceChildren();
  if (!rows.length) { el.textContent = T('guardar.vacio'); return; }
  rows.forEach((r) => {
    const chip = document.createElement('span'); chip.className = 'p27-chipb';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'p27-link'; b.dataset.cartera = r.id; b.textContent = (r.nombre || T('guardar.sin_nombre')) + ' · ' + anosTxt(+r.plazo || 5); dash.marca(b, state.cartera === r.id);
    b.addEventListener('click', async () => {
      // La cartera lleva copia de sus activos propios: si se borraron del catálogo, vuelven.
      for (const p of r.propios || []) if (!activo(p.id)) await guarda('propios', p.id, p);
      if (!ponReparto(pesosDe(r))) return;
      state.plazo = Math.min(10, Math.max(1, +r.plazo || 5)); state.importe = +r.importe || state.importe; state.cartera = r.id; state.creada = {fecha: desdeCuando(r), pesos: {...state.pesos}};
      document.querySelectorAll('.p27-nombre').forEach((i) => { i.value = r.nombre || ''; });
      ponImporte();
      sincroniza(); redibuja();
    });
    const x = document.createElement('button'); x.type = 'button'; x.className = 'p27-x'; x.textContent = '×'; x.setAttribute('aria-label', T('guardar.borrar', {nombre: r.nombre || ''}));
    x.addEventListener('click', (e) => borraConVuelta('carteras', r, r.nombre || T('guardar.sin_nombre'), e.detail === 0));
    const jugar = pon('button', 'p27-segb p27-chip-jugar', T('guardar.jugar')); jugar.type = 'button'; jugar.setAttribute('aria-label', T('guardar.jugar.aria', {nombre: r.nombre || T('guardar.sin_nombre')}));
    jugar.disabled = !Object.values(pesosDe(r)).some((w) => +w > 0);
    jugar.addEventListener('click', () => juegoLanza({pesos: pesosDe(r), propios: r.propios, nombre: r.nombre}, +r.importe || state.importe, Math.min(MAX_ANOS, Math.max(1, +r.plazo || 5)), null));
    chip.append(b, jugar, x); el.append(chip);
  });
});
// --- Cuánto ha cambiado una cartera desde que se creó, con índices de referencia públicos (data/seguimiento.json). No es el resultado de ningún producto.
// Los activos sin serie cuentan como sin cambio y se dice cuántos son. La fecha y los pesos de creación solo están en este navegador.
const desdeCuando = (r) => { const f = String(r.creada || r.creado || '').slice(0, 10), i = +String(r.id).slice(1); return /^\d{4}-\d\d-\d\d$/.test(f) ? f : i > 0 ? new Date(i).toISOString().slice(0, 10) : hoyISO(); };
const mismoReparto = (a, b) => JSON.stringify(sinCeros(a)) === JSON.stringify(sinCeros(b));
// Las bolsas usan el índice mensual del Banco Mundial (data/bolsa.json), el mismo de «Histórico»; la europea no tiene.
const BOLSA_DE = {global: 'gem_alta', emergentes: 'gem_desarrollo'};
const seguidas = () => new Map(dash.data('seguimiento').data.map((r) => [r.id, r]).concat(Object.entries(BOLSA_DE).flatMap(([id, g]) => {
  const s = dash.data('bolsa').data.find((x) => x.id === g), m0 = s && mesN(s.desde); return s ? [[id, {...s, fecha: s.hasta, puntos: s.valores.map((v, i) => [anoDe(m0 + i) + '-' + String(((m0 + i) % 12) + 1).padStart(2, '0'), v]).filter((p) => p[1] != null)}]] : [];
})));
function cambioDesde(pesos, fecha) {
  const ids = Object.keys(pesos).filter((b) => +pesos[b] > 0), total = d3.sum(ids, (b) => +pesos[b]), series = seguidas();
  const filas = ids.map((id) => {
    const r = series.get(id); if (!r) return {id: id, x: 0};
    // Con datos diarios se parte del último de ese día o anterior; con medias mensuales, de la del mes en que se creó, que se publica al mes siguiente.
    const mensual = r.fecha.length === 7, f = mensual ? fecha.slice(0, 7) : fecha, ini = f < r.puntos[0][0] ? r.puntos[0] : mensual ? r.puntos.find((p) => p[0] === f) : r.puntos.filter((p) => p[0] <= f).at(-1), fin = r.puntos.at(-1);
    return {id: id, r: r, ini: ini, fin: fin, dato: !!ini && ini !== fin, x: ini ? fin[1] / ini[1] - 1 : 0};
  });
  const peso = (que) => d3.sum(filas.filter(que), (f) => +pesos[f.id]), con = peso((f) => f.dato);
  // `x` es el cambio de la parte con dato y `parte`, cuánto pesa en la cartera: de lo demás no se dice nada.
  return {filas: filas, x: con ? d3.sum(filas.filter((f) => f.dato), (f) => (f.x * +pesos[f.id]) / con) : 0, parte: total ? con / total : 0, espera: total ? peso((f) => f.r && !f.dato) / total : 0, sin: total ? peso((f) => !f.r) / total : 0};
}
const signo = (v, texto, d = 1) => (Math.abs(v) < 0.5 / 10 ** d ? pon('span', 'p27-igual', '= ' + texto) : frente(v, 0, texto)); // sin cambio no lleva flecha
state.desdeEur = false;
const MITAD = 0.5; // con menos de media cartera medida, la cifra va en texto normal, sin flecha ni color
function desdeCifra(c, importe) {
  if (!c.parte) return pon('span', 'p27-igual', T(c.sin === 1 ? 'desde.ninguno' : 'desde.aun'));
  const e = c.x * importe * c.parte, p = c.x * 100, nulo = state.desdeEur ? Math.abs(e) < 0.5 : Math.abs(p) < 0.05, texto = state.desdeEur ? (nulo ? F.eur(0) : seur(e)) : nulo ? F.pct(0) : F.spct(p);
  return c.parte < MITAD ? pon('span', 'p27-igual p27-poco', texto) : signo(state.desdeEur ? e : p, texto, state.desdeEur ? 0 : 1);
}
const desdeParte = (c, clave) => (c.parte ? ' ' + T(clave, {parte: F.pct0(c.parte * 100)}) : '');
state.desdeVe = false;
dash.draw('desde', (el) => {
  const c0 = state.creada; el.hidden = !c0 || !Object.keys(state.pesos).length; if (el.hidden) return;
  const cambio = !mismoReparto(c0.pesos, state.pesos), c = cambioDesde(c0.pesos, c0.fecha), b = document.getElementById('desde-b'), det = document.getElementById('desde-det'), nom = (id) => { const a = activo(id); return a ? nomActivo(a) : id; };
  b.replaceChildren(desdeCifra(c, state.importe), desdeParte(c, 'desde.parte') + ' ', pon('small', '', T(c0.fecha === hoyISO() ? 'desde.hoy' : 'desde.creaste')));
  b.setAttribute('aria-expanded', state.desdeVe); det.hidden = !state.desdeVe; document.querySelectorAll('[data-desde-en]').forEach((x) => dash.marca(x, (x.dataset.desdeEn === 'eur') === state.desdeEur));
  document.getElementById('desde-que').textContent = [T('desde.detalle', {fecha: F.date(c0.fecha)}), T('desde.que'), T('desde.bolsas')].join(' ');
  // Tres grupos: con dato, los que esperan el primero y los que no tienen seguimiento.
  const cuando = (p) => fechaCorta(p[0]), dice = (f) => (!f.r ? T('desde.fila.sin') : f.dato ? T('desde.fila', {desde: cuando(f.ini), hasta: cuando(f.fin)}) : T(f.ini ? 'desde.fila.espera' : 'desde.fila.mes', {hasta: cuando(f.fin)}));
  const eur = (f) => (f.x * state.importe * +c0.pesos[f.id]) / d3.sum(c.filas, (y) => +c0.pesos[y.id]), cifra = (f) => (state.desdeEur ? signo(eur(f), Math.abs(eur(f)) < 0.5 ? F.eur(0) : seur(eur(f)), 0) : signo(f.x * 100, Math.abs(f.x) < 0.0005 ? F.pct(0) : F.spct(f.x * 100)));
  document.getElementById('desde-lista').replaceChildren(...[['dato', c.parte, (f) => f.dato], ['espera', c.espera, (f) => f.r && !f.dato], ['sin', c.sin, (f) => !f.r]].flatMap(([g, parte, es]) => {
    const fs = c.filas.filter(es); if (!fs.length) return [];
    const ul = pon('ul', 'p27-desde-l'); ul.dataset.grupo = g;
    ul.append(...fs.map((f) => { const li = pon('li'); li.append(pon('b', '', nom(f.id) + ':'), ' ', ...(f.dato ? [cifra(f), ' '] : []), dice(f)); if (f.r) li.append(' ', T('desde.serie.' + f.id) + ' ', enlaceA(f.r.url, f.r.fuente)); return li; }));
    return [pon('h3', 'p27-desde-h', T('desde.g.' + g, {parte: F.pct0(parte * 100)})), ul];
  }));
  const p = document.getElementById('desde-pregunta'); p.hidden = !cambio; if (!cambio) return;
  document.getElementById('desde-pregunta-t').textContent = T('desde.pregunta', {fecha: F.date(c0.fecha)}); document.getElementById('desde-sigue').textContent = T('desde.sigue', {fecha: F.date(c0.fecha)});
});
// El mismo día en que se creó no hay nada que perder: los pesos nuevos valen sin preguntar.
function alDiaCreada() { if (Object.keys(state.pesos).length && (!state.creada || !Object.keys(state.creada.pesos).length || state.creada.fecha === hoyISO())) state.creada = {fecha: hoyISO(), pesos: {...state.pesos}}; }
// --- Comparar carteras guardadas: hasta cuatro, en el orden en que se guardaron, nunca de mejor a peor.
const MAX_COMP = 4;
const compInicial = () => ({puestos: [], esc: 'ia_sigue'});
state.comp = compInicial();
// Cada cartera elegida ocupa un puesto (0-3), que fija su color y su trazo aunque se quiten otras.
const colorCartera = (i) => 'var(--cartera-' + (i + 1) + ')';
const TRAZOS_CARTERA = [null, '7 4', '2 3', '12 3 2 3'];
const pesosDe = (r) => Object.fromEntries(Object.keys(r).filter((k) => k.startsWith('w_')).map((k) => [k.slice(2), r[k]]));
// Las guardadas, por fecha de creación (va en el id). Si dos se llaman igual, se numeran.
function carterasGuardadas() {
  const veces = {};
  return guardadas('carteras').slice().sort((a, b) => (a.id < b.id ? -1 : 1)).map((r) => {
    const n = r.nombre || T('guardar.sin_nombre'); veces[n] = (veces[n] || 0) + 1;
    return {r: r, nombre: veces[n] > 1 ? n + ' (' + veces[n] + ')' : n};
  });
}
// Las elegidas, con su puesto y su camino en cada escenario. Los activos propios borrados del catálogo se leen de la copia que lleva la cartera.
function comparadas() {
  const cat = catalogo().map((a) => a.id);
  return carterasGuardadas().map((c) => ({...c, puesto: state.comp.puestos.indexOf(c.r.id)})).filter((c) => c.puesto >= 0).map((c) => {
    const suyos = (Array.isArray(c.r.propios) ? c.r.propios : []).filter((p) => !cat.includes(p.id)), pesos = pesosDe(c.r);
    const van = Object.keys(pesos).filter((b) => +pesos[b] > 0 && (cat.includes(b) || suyos.some((p) => p.id === b)));
    const tasas = dash.data('tasas').data.concat(tasasPropias(suyos)), reparto = van.length ? proporcion(van, pesos, 100) : {};
    return {...c, caminos: van.length ? ESCS.map((e) => ({id: e, valores: camino(tasas, e, reparto)})) : null};
  }).filter((c) => c.caminos);
}
const MUESTRA_VACIA = () => trazo({color: 'var(--color-borde-control)', dash: '2 4'}); // sin elegir: ocupa lo mismo que la muestra de color
const muestraCartera = (i) => trazo({color: colorCartera(i), dash: TRAZOS_CARTERA[i]});
dash.draw('comp-lista', (el) => {
  const todas = carterasGuardadas(), foco = el.contains(document.activeElement) ? document.activeElement.dataset.comp : null;
  state.comp.puestos = state.comp.puestos.map((id) => (todas.some((c) => c.r.id === id) ? id : null)); // las borradas dejan su puesto libre
  const lleno = state.comp.puestos.filter(Boolean).length >= MAX_COMP;
  el.replaceChildren(...todas.map((c) => {
    const i = state.comp.puestos.indexOf(c.r.id), b = pon('button', 'p27-segb p27-comp-b'); b.type = 'button'; b.dataset.comp = c.r.id;
    dash.marca(b, i >= 0); b.disabled = i < 0 && lleno;
    b.append(i >= 0 ? muestraCartera(i) : MUESTRA_VACIA()); if (i >= 0) { b.dataset.serieB = c.r.id; b.style.setProperty('--serie', colorCartera(i)); } b.append(c.nombre);
    return b;
  }));
  if (foco) { const b = Array.from(el.children).find((x) => x.dataset.comp === foco); if (b) b.focus({preventScroll: true}); }
});
dash.draw('comp-estado', (el) => {
  const n = guardadas('carteras').length, k = comparadas().length;
  el.textContent = n < 2 ? T('comp.faltan') : !k ? T('comp.elige') : k >= MAX_COMP ? T('comp.lleno') : '';
});
dash.draw('comp-esc', (el) => { el.value = state.comp.esc; });
dash.draw('comp-res', (el) => { el.hidden = !comparadas().length; });
dash.draw('comp-mismo', (el) => { el.textContent = T('comp.mismo', {plazo: anosTxt(state.plazo), importe: F.eur(state.importe), escenario: nomEsc(state.comp.esc)}); });
dash.draw('comp-linea', (el) => {
  const cs = comparadas(); if (!cs.length || !el.clientWidth) { el.replaceChildren(); return; }
  lineas(el, cs.map((c) => ({id: c.r.id, name: c.nombre, color: colorCartera(c.puesto), dash: TRAZOS_CARTERA[c.puesto], values: c.caminos.find((x) => x.id === state.comp.esc).valores})),
    {sinOrden: true, fmt: F.eur, tick: F.eur, base: state.importe, titulo: (a) => T('final_de', {ano: a}) + ' · ' + moneda(), aria: T('comp.aria', {escenario: nomEsc(state.comp.esc), plazo: anosTxt(state.plazo), moneda: moneda()})});
});
dash.draw('comp-tabla', (el) => {
  el.replaceChildren(...comparadas().map((c) => {
    const tr = pon('tr'), th = pon('th'), n = pon('span', 'p27-comp-n'); th.scope = 'row'; n.append(muestraCartera(c.puesto), c.nombre); th.append(n); tr.append(th);
    const fin = c.caminos.map((x) => ({id: x.id, y: x.valores[x.valores.length - 1].y})).sort((a, b) => a.y - b.y);
    const k = cambioDesde(pesosDe(c.r), desdeCuando(c.r)), d = pon('button', 'p27-pildora'), u = pon('td', 'p27-r'); d.type = 'button'; d.dataset.desde = ''; d.append(desdeCifra(k, +c.r.importe || state.importe), pon('small', '', (desdeParte(k, 'desde.parte.corta') + ' ' + T('desde.cuando', {fecha: F.date(desdeCuando(c.r))})).trim())); u.append(d);
    [fin[0], fin[(fin.length - 1) / 2], fin[fin.length - 1]].forEach((f) => { const td = pon('td', 'p27-r'); td.append(frente(f.y, state.importe, F.eur(f.y)), pon('small', '', nomEsc(f.id))); tr.append(td); });
    tr.append(u); return tr;
  }));
});
const COMP = ['comp-lista', 'comp-estado', 'comp-esc', 'comp-res', 'comp-mismo', 'comp-linea', 'comp-tabla'];
// --- Modo partida: avanzar año a año sin saber el escenario, con una copia de la cartera.
// Solo se guardan el punto de partida y los cambios de reparto; las cifras se calculan cada vez con los supuestos, sin descontar, y la inflación se quita al enseñarlas.
// `n` son los años jugados y `cambios[n]`, el reparto que se eligió al acabar ese año (0 no lleva: el primero es `inicial`).
const DECISIONES = ['igual', 'cambiar', 'inicial'];
const fijo6 = (v) => +v.toFixed(6) + 0; // sin restos de coma flotante, que darían un ▼ -0,0 %
const seur = (v) => (v >= 0 ? '+' : '') + F.eur(v);
const pctDe = (v, base) => fijo6((v / base - 1) * 100);
// `suyos`: copia de los activos propios de una partida guardada, por si ya no están en el catálogo.
const juegoTasas = (esc, suyos = []) => { const t = new Map(tasasPropias(suyos).concat(dash.data('tasas').data).filter((s) => s.escenario_id === esc).map((s) => [s.bloque_id, s])); return (b, n) => tasaDe(t.get(b), n) / 100; };
// --- Periodos reales: en vez de un escenario, `j.desde` es el primer año de un tramo del histórico, elegido al azar. No se dice cuál hasta el final.
// Con qué serie publicada se juega cada activo. Los que no están aquí no tienen histórico publicable y no pueden jugarse.
const SERIE_REAL = {liquidez: 'liquidez', bonos: 'bund', oro: 'oro', plata: 'plata', cobre: 'basicos', global: 'bolsa_USA', europa: 'bolsa_DEU'};
const jugable = (b) => Object.hasOwn(SERIE_REAL, b);
let _pasado = null;
// {anos: años que tienen todas las series, `de(serie, año)`: por cuánto se multiplicó ese año}. Todas las carteras se juegan con los mismos años: así se puede añadir cualquier activo y lo que falta en el catálogo no delata el periodo.
function pasado() {
  const largas = dash.data('largas').data; if (_pasado && _pasado.largas === largas) return _pasado;
  const cierres = new Map([...Object.values(SERIE_REAL), 'inflacion'].map((id) => { const s = largas.find((x) => x.id === id); return [id, {s: s, v: new Map(s.pts.filter((p) => p.v != null && p.m % 12 === 11).map((p) => [anoDe(p.m), p.v]))}]; }));
  const de = (id, a) => { const {s, v} = cierres.get(id); return (s.anual && !(s.comprobado && a >= s.comprobado[0] && a <= s.comprobado[1])) ? NaN : v.get(a) / v.get(a - 1); };
  return (_pasado = {largas: largas, de: de, cierres: cierres, anos: d3.range(GRAF_DESDE, anoDe(finGraf()) + 1).filter((a) => [...cierres.keys()].every((id) => Number.isFinite(de(id, a))))});
}
const periodos = (plazo) => { const hay = new Set(pasado().anos); return pasado().anos.filter((a) => d3.range(plazo).every((i) => hay.has(a + i))); };
const periodoTxt = (desde, plazo) => (plazo > 1 ? T('real.periodo', {desde: desde, hasta: desde + plazo - 1}) : String(desde));
// Sin inflación: la de su escenario, que es un supuesto, o la que hubo en esos años.
const juegoHoy = (j, v, n) => { if (!j.desde) return enHoy(v, n, j.esc); for (let i = 0; i < n; i++) v /= pasado().de('inflacion', j.desde + i); return v; };
const juegoVe = (j, v, n) => (state.real ? juegoHoy(j, v, n) : v);
const juegoModo = () => (state.juego ? (state.juego.desde ? 'real' : 'escenario') : state.juegoModo);
const juegoMoneda = () => (state.real && juegoModo() === 'real' ? T('moneda.inicio') : moneda());
const juegoNombre = (j) => (j.desde ? periodoTxt(j.desde, j.plazo) : nomEsc(j.esc));
// Cada año: lo que valía cada activo al empezarlo (con el cambio de reparto ya hecho), al acabarlo, y el total.
function juegoAnos(j, esc = j.esc, cambios = j.cambios, hasta = j.n) {
  const tasa = j.desde ? (b, n) => pasado().de(SERIE_REAL[b], j.desde + n - 1) - 1 : juegoTasas(esc, j.propios), reparte = (pesos, total) => Object.fromEntries(Object.keys(pesos).filter((b) => pesos[b] > 0).map((b) => [b, (total * pesos[b]) / 100]));
  let v = reparte(j.inicial, j.importe);
  const out = [{n: 0, antes: v, valores: v, total: j.importe}];
  for (let n = 1; n <= hasta; n++) {
    const antes = cambios[n - 1] ? reparte(cambios[n - 1], out[n - 1].total) : v;
    v = Object.fromEntries(Object.keys(antes).map((b) => [b, antes[b] * (1 + tasa(b, n))]));
    out.push({n: n, antes: antes, valores: v, total: d3.sum(Object.values(v))});
  }
  return out;
}
const juegoReal = (v, n) => juegoVe(state.juego, v, n);
const juegoTotal = () => { const j = state.juego; return juegoReal(juegoAnos(j)[j.n].total, j.n); };
const juegoAcabada = () => !!state.juego && state.juego.n >= state.juego.plazo;
// Lo que pesa hoy cada activo, en puntos enteros: de ahí parte «Cambiar el reparto».
const juegoSemilla = (j) => { const v = juegoAnos(j)[j.n].valores; return proporcion(Object.keys(v), v, 100); };
const sinCeros = (pesos) => Object.fromEntries(Object.keys(pesos).filter((b) => pesos[b] > 0).sort().map((b) => [b, pesos[b]]));
// Reparto para el año siguiente, o null si todo sigue igual.
function juegoCambio(j) {
  if (!j.n || j.decision === 'igual') return null;
  if (j.decision === 'inicial') return {...j.inicial};
  const nuevo = sinCeros(j.mesa.pesos);
  return JSON.stringify(nuevo) === JSON.stringify(sinCeros(juegoSemilla(j))) ? null : nuevo;
}
// En un periodo real, el titular solo dice cómo fue el año para la bolsa y la deuda, tal como se ven las cifras (con o sin inflación): sin fechas, causas ni nombres que lo delaten.
const juegoTitular = (j, n) => {
  if (!j.desde) return T('juego.tit.' + j.esc + '.' + (n <= 5 ? n : 'largo'));
  const a = j.desde + n - 1, p = (id) => (pasado().de(SERIE_REAL[id], a) / (state.real ? pasado().de('inflacion', a) : 1) - 1) * 100, x = p('global'), y = p('europa'), b = (x + y) / 2, d = p('bonos');
  const bolsa = x * y < 0 && Math.abs(x - y) > 15 ? 'mixta' : b <= -15 ? 'hunde' : b < -3 ? 'baja' : b <= 3 ? 'plana' : b < 20 ? 'sube' : 'dispara', deuda = d < -1 ? 'baja' : d <= 1 ? 'plana' : 'sube';
  return T('real.tit.bolsa.' + bolsa) + ' ' + T('real.tit.deuda.' + deuda);
};
const juegoCambiosEn = (j) => Object.keys(j.cambios).map(Number).sort((a, b) => a - b);
function juegoGuarda() {
  const j = state.juego;
  return j && {...j, mesa: j.mesa && {pesos: j.mesa.pesos, candados: Array.from(j.mesa.candados)}};
}
// Lo guardado solo vale si está entero: activos que existen, repartos que suman 100 y años posibles.
function juegoLee(g) {
  const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), entre = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  const deReal = obj(g) && g.desde != null, vale = (p) => obj(p) && Object.keys(p).every((b) => activo(b) && (!deReal || jugable(b)) && entre(p[b], 0, 100)) && d3.sum(Object.values(p)) === 100;
  if (!obj(g) || !entre(g.plazo, 1, MAX_ANOS) || !(deReal ? periodos(g.plazo).includes(g.desde) : ESCS.includes(g.esc)) || !entre(g.n, 0, g.plazo) || !(Number.isFinite(g.importe) && g.importe > 0) || !vale(g.inicial) || !obj(g.cambios)) return null;
  if (!Object.keys(g.cambios).every((n) => entre(+n, 1, g.n - 1) && vale(g.cambios[n]))) return null;
  const j = {esc: deReal ? null : g.esc, desde: deReal ? g.desde : null, fuera: deReal && Array.isArray(g.fuera) ? g.fuera.filter((b) => typeof b === 'string') : [], mano: g.mano === true, importe: g.importe, plazo: g.plazo, inicial: g.inicial, cambios: g.cambios, n: g.n, decision: 'igual', mesa: null, cartera: typeof g.cartera === 'string' ? g.cartera.slice(0, 40) : '', guardada: typeof g.guardada === 'string' ? g.guardada : null};
  if (obj(g.mesa) && (vale(g.mesa.pesos) || (obj(g.mesa.pesos) && !Object.keys(g.mesa.pesos).length))) j.mesa = {pesos: g.mesa.pesos, candados: new Set((Array.isArray(g.mesa.candados) ? g.mesa.candados : []).filter((b) => b in g.mesa.pesos))};
  if (DECISIONES.includes(g.decision) && (g.decision !== 'cambiar' || j.mesa)) j.decision = g.decision;
  return j;
}
let _avanza = false; // solo se anima al avanzar, no al redibujar por otra cosa
function cuenta(el, a, fmt) {
  const de = el._v, turno = el._turno = (el._turno || 0) + 1; el._v = a;
  if (!ANIMA || !_avanza || de == null) { el.textContent = fmt(a); return; }
  const t0 = performance.now(); el.textContent = fmt(de);
  const paso = (t) => { if (el._turno !== turno) return; const p = Math.min(1, Math.max(0, (t - t0) / 500)); el.textContent = fmt(p < 1 ? de + (a - de) * d3.easeCubicOut(p) : a); if (p < 1) requestAnimationFrame(paso); };
  requestAnimationFrame(paso);
}
// La partida tiene su pestaña: sin ninguna a medias, la pantalla de inicio y las guardadas; jugando, solo el tablero.
dash.draw('juego', (el) => {
  const j = state.juego;
  document.getElementById('juego-inicio').hidden = !!j; document.getElementById('juego-tablero').hidden = !j;
  document.getElementById('juego-marca').hidden = !j; document.getElementById('juego-acciones').hidden = !!j; document.getElementById('partidas').hidden = !!j || !state.abierto.partidas || !partidasGuardadas().length;
  el.querySelectorAll('[data-de-modo]').forEach((x) => { x.hidden = x.dataset.deModo !== juegoModo(); });
});
// Pantalla de inicio: cartera, importe, plazo y escenario.
dash.draw('juego-carteras', (el) => {
  const antes = el.value, hay = Object.keys(state.pesos).length > 0;
  const op = (v, t) => { const o = pon('option', '', t); o.value = v; return o; };
  el.replaceChildren(...(hay ? [op('', T('juego.actual'))] : []), ...carterasGuardadas().map((c) => op(c.r.id, c.nombre)));
  if (Array.from(el.options).some((o) => o.value === antes)) el.value = antes;
  const nada = !el.options.length;
  document.getElementById('juego-sin').hidden = !nada;
  document.querySelectorAll('#juego-inicio [data-empieza], #juego-mano').forEach((b) => { b.disabled = nada; });
});
dash.draw('juego-modo', (el) => { el.querySelectorAll('[data-modo]').forEach((b) => dash.marca(b, b.dataset.modo === state.juegoModo)); });
// Antes de jugar un periodo real: con qué serie va cada activo, cuáles no tienen y cómo queda la cartera sin ellos.
const juegoElegida = () => { const c = carterasGuardadas().find((x) => x.r.id === document.getElementById('juego-cartera').value); return c ? {pesos: pesosDe(c.r), propios: c.r.propios, nombre: c.r.nombre} : null; };
dash.draw('real-inicio', (el) => {
  const c = juegoElegida(), pesos = c ? c.pesos : state.pesos, todos = catalogo().concat((c && c.propios || []).filter((p) => !activo(p.id)).map((p) => ({...p, grupo: 'propio'}))), van = todos.filter((a) => pesos[a.id] > 0), con = van.filter((a) => jugable(a.id)), sin = van.filter((a) => !jugable(a.id)), en = (id) => document.getElementById('real-' + id);
  const plazo = +document.getElementById('juego-plazo').value, ps = periodos(plazo), anos = pasado().anos;
  en('cuantos').textContent = T('real.cuantos', {plazo: anosTxt(plazo), n: ps.length, desde: anos[0], hasta: anos[anos.length - 1]});
  en('series').replaceChildren(...con.map((a) => { const li = pon('li'); li.append(icono(a), pon('b', '', nomActivo(a)), pon('span', 'p27-k', T('real.serie.' + a.id))); return li; }));
  en('fuera').hidden = !sin.length; en('vuelve').hidden = !sin.length;
  const total = d3.sum(van, (a) => pesos[a.id]), nuevos = con.length ? proporcion(con.map((a) => a.id), pesos, 100) : {};
  en('fuera').textContent = !sin.length ? '' : T('real.fuera', {lista: sin.map(nomActivo).join(', '), peso: F.pct0((100 * d3.sum(sin, (a) => pesos[a.id])) / total)}) + ' ' + (con.length ? T('real.resto', {lista: con.map((a) => nomActivo(a) + ' ' + F.pct0(nuevos[a.id])).join(', ')}) : T('real.nada'));
  const b = el.querySelector('[data-empieza]'); b.disabled = !con.length; b.textContent = T(sin.length && con.length ? 'real.empieza.resto' : 'real.empieza');
});
// Su aviso: cuántos periodos hay y hasta dónde llegan los datos salen de los propios datos.
dash.draw('real-aviso', (el) => {
  const {anos, cierres} = pasado(), usa = cierres.get('bolsa_USA');
  el.replaceChildren(); conEnlaces(el, T('real.aviso', {desde: anos[0], hasta: anos[anos.length - 1], n: periodos(state.juego ? state.juego.plazo : +document.getElementById('juego-plazo').value).length, fin: d3.max(usa.v.keys()), comprobado: usa.s.comprobado[1]}), [pon('strong', '', T('real.aviso.titulo'))]);
});
dash.draw('juego-plazo-txt', (el) => { el.textContent = anosTxt(+document.getElementById('juego-plazo').value); });
// Tablero.
// En la mano, la línea del año dice si el escenario o el periodo sigue oculto. Se sabe si se eligió a mano o al acabar.
const juegoQue = (j) => (juegoAcabada() || j.mano ? T('juego.mano.visto.' + juegoModo(), {nombre: juegoNombre(j)}) : T('juego.mano.oculto.' + juegoModo()));
dash.draw('juego-ano', (el) => { const j = state.juego; if (j) el.textContent = T('juego.mano.ano', {n: j.n, plazo: j.plazo, que: juegoQue(j)}); });
// El año 0 del eje: 2026 o, en un periodo real, 0 mientras se juega y el año anterior al primero cuando ya se ha descubierto.
const juegoEje = (j) => (!j.desde ? 2026 : juegoAcabada() ? j.desde - 1 : 0);
const finDe = (j) => (x) => (j.desde && !juegoAcabada() ? T('real.fin_ano', {n: x}) : T('final_de', {ano: x}));
dash.draw('real-recorte', (el) => { const j = state.juego, sin = j && j.desde ? j.fuera.map(activo).filter(Boolean) : []; el.hidden = !sin.length; el.textContent = sin.length ? T('real.recorte', {lista: sin.map(nomActivo).join(', ')}) : ''; });
dash.draw('juego-titular', (el) => {
  const j = state.juego; if (!j) return;
  el.textContent = j.n ? juegoTitular(j, j.n) : T('juego.inicio');
  if (_avanza) { el.classList.remove('p27-entra'); void el.offsetWidth; el.classList.add('p27-entra'); }
});
dash.draw('juego-total', (el) => {
  const j = state.juego; if (!j) return;
  const a = juegoAnos(j), v = juegoReal(a[j.n].total, j.n);
  if (!el._cifra || !el.contains(el._cifra)) { el._cifra = pon('span', 'p27-hero-v'); el._cifra._v = null; }
  cuenta(el._cifra, v, F.eur);
  const linea = (clave, base) => { const p = pon('span', '', T(clave) + ': '); p.append(frente(fijo6(v - base), 0, F.spct(pctDe(v, base)) + ' · ' + seur(fijo6(v - base)))); return p; };
  const k = pon('span', 'p27-hero-k', T(!j.n ? 'juego.empiezas' : 'juego.mano.total') + ' '); k.append(pon('span', 'p27-chip p27-moneda', juegoMoneda()));
  el.replaceChildren(k, el._cifra, ...(j.n ? [linea('juego.este_ano', juegoReal(a[j.n - 1].total, j.n - 1)), linea('juego.desde', j.importe)] : []));
});
dash.draw('juego-anuncio', (el) => {
  const j = state.juego; if (!j || !j.n) { el.textContent = ''; return; }
  if (!_avanza) return;
  const a = juegoAnos(j), v = juegoReal(a[j.n].total, j.n);
  el.textContent = T('juego.anuncio', {n: j.n, plazo: j.plazo, titular: juegoTitular(j, j.n), total: F.eur(v), moneda: juegoMoneda(), cambio: F.spct(pctDe(v, juegoReal(a[j.n - 1].total, j.n - 1)))});
});
// Lo que vale hoy cada activo de la partida, su parte del total y lo que ha cambiado este año.
function juegoTiene(j, a = juegoAnos(j)) {
  const hoy = a[j.n];
  return porGrupo(catalogo().filter((x) => x.id in hoy.valores)).flatMap((x) => x.lista).map((x) => {
    const v = juegoReal(hoy.valores[x.id], j.n), antes = j.n ? juegoReal(hoy.antes[x.id], j.n - 1) : v, d = fijo6(v - antes);
    return {x: x, v: v, peso: F.pct0((hoy.valores[x.id] / hoy.total) * 100), d: d, pct: F.spct(pctDe(v, antes)), eur: seur(d)};
  });
}
dash.draw('juego-mano', (el) => {
  const j = state.juego; if (!j) return;
  const tiene = juegoTiene(j), firma = JSON.stringify([dash.idioma, tiene.map(({x}) => [x.id, x.nombre])]);
  if (el.dataset.firma !== firma) {
    el.dataset.firma = firma;
    el.replaceChildren(...tiene.map(({x}) => {
      const c = pon('li', 'p27-blk p27-blk-mano'), i = pon('span', 'p27-blk-i'), t = pon('div', 'p27-blk-t'); i.append(icono(x));
      c.dataset.b = x.id; c.dataset.g = x.grupo; c.style.setProperty('--activo', colorActivo(x));
      t.append(pon('span', 'p27-blk-n', nomActivo({...x, nombre: x.corto || x.nombre})), pon('span', 'p27-k')); c.append(i, t, pon('p', 'p27-mano-v'), pon('p', 'p27-mano-c')); return c;
    }));
  }
  el.hidden = j.decision === 'cambiar' && j.n > 0 && !juegoAcabada(); // al cambiar el reparto, su sitio lo ocupan las mismas filas con mandos
  tiene.forEach((t, i) => {
    const c = el.children[i]; c.querySelector('.p27-k').textContent = T('juego.mano.peso', {peso: t.peso}); cuenta(c.querySelector('.p27-mano-v'), t.v, F.eur);
    c.querySelector('.p27-mano-c').replaceChildren(...(j.n ? [pon('span', 'p27-k', T('juego.este_ano')), frente(t.d, 0, t.pct), ' ', pon('span', t.d >= 0 ? 'p27-ok' : 'p27-bad', t.eur)] : []));
    if (_avanza) { c.classList.remove('p27-voltea'); void c.offsetWidth; c.classList.add('p27-voltea'); }
  });
});
// Al cambiar el reparto, cada fila sigue diciendo lo que vale ese activo antes del cambio y lo que ha hecho este año. Uno recién añadido no tiene nada que decir.
dash.draw('juego-fila', (el) => {
  const j = state.juego, t = j && j.n ? juegoTiene(j).find((x) => x.x.id === el.dataset.b) : null; el.hidden = !t; el.previousElementSibling.hidden = !!t; if (!t) { el.replaceChildren(); return; } // ocupa el sitio del grupo: la fila no crece
  el.replaceChildren(pon('span', '', T('juego.fila.vale', {v: F.eur(t.v)}) + ' '), pon('span', '', T('juego.fila.ano') + ' '), frente(t.d, 0, t.pct), ' ', pon('span', t.d >= 0 ? 'p27-ok' : 'p27-bad', t.eur));
});
dash.draw('juego-decide', (el) => {
  const j = state.juego; el.hidden = !j || !j.n || juegoAcabada(); if (!j) return;
  el.querySelectorAll('[data-decide]').forEach((b) => { dash.marca(b, b.dataset.decide === j.decision); });
  document.getElementById('h-juego-decide').textContent = T('juego.mano.decide', {n: j.n + 1});
  document.getElementById('juego-editor').hidden = j.decision !== 'cambiar';
  document.getElementById('juego-nota').hidden = j.decision === 'igual';
  const lista = catalogo().filter((a) => j.inicial[a.id] > 0).map((a) => nomActivo(a) + ' ' + F.pct0(j.inicial[a.id])).join(', ');
  document.getElementById('juego-nota').textContent = T('juego.nota.' + j.decision, {lista: lista});
});
dash.draw('juego-avanzar', (el) => {
  const j = state.juego, vacia = !!j && j.decision === 'cambiar' && !Object.keys(j.mesa.pesos).length;
  if (j) el.textContent = T(!j.n ? 'juego.avanzar' : j.decision === 'igual' ? 'juego.avanza.igual' : 'juego.avanza.cambio');
  el.hidden = juegoAcabada(); el.disabled = vacia; document.getElementById('juego-vacia').hidden = !vacia;
});
dash.draw('juego-abandonar', (el) => { el.hidden = juegoAcabada(); });
// Lo que habría pasado con la cartera inicial sin tocarla: en cada escenario o en cada periodo real de ese plazo, con su propia inflación.
const juegoIntacta = (j) => (j.desde ? periodos(j.plazo).map((d) => ({...j, desde: d})) : ESCS.map((e) => ({...j, esc: e}))).map((k) => ({id: k.desde || k.esc, nombre: juegoNombre(k), valores: juegoAnos(k, k.esc, {}, k.plazo).map((x) => juegoVe(k, x.total, x.n))}));
dash.draw('juego-linea', (el) => {
  const j = state.juego; if (!j) { el.replaceChildren(); return; }
  const fin = juegoAcabada(), x0 = juegoEje(j), pts = (v) => v.map((y, n) => ({x: x0 + n, y: y})), mia = pts(juegoAnos(j).map((x) => juegoReal(x.total, x.n)));
  const series = [{id: 'partida', name: T('juego.fin.partida'), color: 'var(--cartera-1)', on: true, values: mia}], o = {};
  if (fin) {
    const t = juegoIntacta(j);
    series.push({id: 'sin', name: T('juego.graf.sin'), color: 'var(--color-fg-muted)', dash: '7 4', values: pts(t.find((x) => x.id === (j.desde || j.esc)).valores)});
    o.banda = d3.range(j.plazo + 1).map((n) => ({x: x0 + n, min: d3.min(t, (x) => x.valores[n]), max: d3.max(t, (x) => x.valores[n])}));
  }
  const cs = juegoCambiosEn(j);
  lineas(el, series, {...o, sinOrden: true, leyendaAbajo: true, xs: d3.range(j.plazo + 1).map((n) => x0 + n), marcas: cs.map((n) => mia[n]), extra: (x) => (cs.includes(x - x0) ? ['◆ ' + T('juego.cambio')] : []),
    fmt: F.eur, tick: F.eur, base: j.importe, titulo: (a) => finDe(j)(a) + ' · ' + juegoMoneda(), aria: T('juego.graf.aria', {moneda: juegoMoneda(), cambios: cs.length ? cs.map((n) => finDe(j)(x0 + n)).join(', ') : T('juego.graf.ninguno')})});
});
dash.draw('juego-l-rango', (el) => { el.hidden = !juegoAcabada(); });
dash.draw('juego-l-cambio', (el) => { el.hidden = !state.juego || !juegoCambiosEn(state.juego).length; });
dash.draw('juego-historia', (el) => {
  const j = state.juego; if (!j) { el.replaceChildren(); return; }
  el.replaceChildren(...juegoAnos(j).slice(1).map((x) => {
    const tr = pon('tr'), th = pon('th', '', juegoEje(j) + x.n), que = pon('td', '', juegoTitular(j, x.n)); th.scope = 'row';
    if (j.cambios[x.n]) que.append(pon('div', 'p27-k', '◆ ' + T('juego.cambio')));
    tr.append(th, que, pon('td', 'p27-r', F.eur(juegoReal(x.total, x.n))));
    return tr;
  }));
});
dash.draw('juego-pasado', (el) => { el.hidden = !state.juego || !state.juego.n; });
// El final enseña cifras en color neutro y sin flechas: no juzga si cambiar el reparto fue buena idea.
dash.draw('juego-fin', (el) => {
  const j = state.juego; el.hidden = !juegoAcabada(); if (el.hidden) return;
  document.getElementById('h-juego-fin').textContent = T('juego.fin.titulo', {plazo: anosTxt(j.plazo)});
  document.getElementById('juego-era').textContent = j.desde ? T(j.plazo > 1 ? 'real.era' : 'real.era.uno', {desde: j.desde, hasta: j.desde + j.plazo - 1}) : T('juego.esc.era', {escenario: nomEsc(j.esc)});
  const nota = document.getElementById('juego-era-nota'); nota.replaceChildren();
  if (j.desde) { // los mismos episodios que marca «Histórico»
    const eps = dash.data('episodios').data.filter((e) => anoDe(mesN(e.mes)) >= j.desde && anoDe(mesN(e.mes)) < j.desde + j.plazo);
    if (!eps.length) nota.textContent = T('real.episodios.no');
    else { nota.append(T('real.episodios') + ' '); eps.forEach((e, i) => nota.append(i ? '; ' : '', pon('b', '', e.nombre), ': ' + e.que_paso + ' (', enlaceA(e.url, e.fuente), ')')); }
  } else conEnlaces(nota, T('escnota.' + j.esc), [pon('b', '', T('escnota.' + j.esc + '.titulo'))]);
  const fines = juegoIntacta(j).map((x) => ({id: x.id, nombre: x.nombre, y: x.valores[j.plazo]})), orden = fines.slice().sort((a, b) => a.y - b.y), peor = orden[0], mejor = orden[orden.length - 1];
  document.getElementById('juego-refs').replaceChildren(...[
    ['juego.fin.partida', F.eur(juegoTotal())],
    [j.desde ? 'real.fin.sin' : 'juego.fin.sin', F.eur(fines.find((x) => x.id === (j.desde || j.esc)).y)],
    [j.desde ? 'real.fin.rango' : 'juego.fin.rango', T('juego.fin.rango.v', {min: F.eur(peor.y), peor: peor.nombre, max: F.eur(mejor.y), mejor: mejor.nombre})],
  ].flatMap(([k, v]) => [pon('dt', '', T(k, {n: fines.length})), pon('dd', '', v)]));
  document.getElementById('juego-fin-igual').hidden = juegoCambiosEn(j).length > 0;
});
// --- Partidas guardadas: se guardan al terminar, con el resultado tal como se vio (con y sin inflación). No se recalculan aunque cambien los supuestos: se marcan.
// Siempre en el orden en que se jugaron, nunca de mejor a peor.
const MAX_PARTIDAS = 20;
const partInicial = () => ({puestos: []});
state.part = partInicial();
let _renombra = null; // la partida a la que se le está cambiando el nombre
const centimos = (v) => Math.round(v * 100) / 100;
// Totales de cada año, en euros de hoy y sin descontar: lo jugado y la cartera inicial sin tocar.
function partidaTotales(j) {
  const de = (cambios) => { const t = juegoAnos(j, j.esc, cambios, j.plazo).map((x) => x.total); return {hoy: t.map((v, n) => centimos(juegoHoy(j, v, n))), sin: t.map(centimos)}; };
  return {total: de(j.cambios), intacta: de({})};
}
const TOTALES = [['total', 'hoy'], ['total', 'sin'], ['intacta', 'hoy'], ['intacta', 'sin']];
// Una fila guardada solo vale si está entera; las que no, no se enseñan.
function partidaVale(r) {
  const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), reparto = (p) => obj(p) && Object.values(p).every(Number.isFinite);
  return obj(r) && typeof r.id === 'string' && (r.desde != null ? Number.isInteger(r.desde) && r.desde >= GRAF_DESDE && Object.keys(r.inicial || {}).every(jugable) : ESCS.includes(r.esc)) && Number.isInteger(r.plazo) && r.plazo >= 1 && r.plazo <= MAX_ANOS && Number.isFinite(r.importe) && r.importe > 0 &&
    reparto(r.inicial) && obj(r.cambios) && Object.keys(r.cambios).every((n) => +n >= 1 && +n < r.plazo && reparto(r.cambios[n])) && Array.isArray(r.propios) &&
    TOTALES.every(([a, b]) => obj(r[a]) && Array.isArray(r[a][b]) && r[a][b].length === r.plazo + 1 && r[a][b].every(Number.isFinite));
}
// Con su nombre: el que le puso cada persona o, si no, cartera y fecha. Los repetidos se numeran.
function partidasGuardadas() {
  const veces = {};
  return guardadas('partidas').filter(partidaVale).sort((a, b) => (a.id < b.id ? -1 : 1)).map((r) => {
    const n = r.nombre || T('part.nombre', {cartera: r.cartera || T('guardar.defecto'), fecha: F.date(r.fecha)}); veces[n] = (veces[n] || 0) + 1;
    return {r: r, nombre: veces[n] > 1 ? n + ' (' + veces[n] + ')' : n};
  });
}
// ¿Darían hoy los supuestos otra cifra que la guardada?
function partidaAntigua(r) {
  if (r.desde && !periodos(r.plazo).includes(r.desde)) return true;
  const t = partidaTotales(r);
  return TOTALES.some(([a, b]) => t[a][b].some((v, n) => Math.abs(v - r[a][b][n]) > 0.011));
}
const partidasElegidas = () => partidasGuardadas().map((p) => ({...p, puesto: state.part.puestos.indexOf(p.r.id)})).filter((p) => p.puesto >= 0);
const partidaVe = (r, que) => r[que][state.real ? 'hoy' : 'sin']; // los totales que tocan según «Descontar la inflación»
const partidaDatos = (r) => T('part.datos', {escenario: juegoNombre(r) + (r.fuera && r.fuera.length ? ' · ' + T('real.reescalada') : ''), plazo: anosTxt(r.plazo), importe: F.eur(r.importe)});
const partidaRepetible = (r) => Object.keys(r.inicial).every((b) => activo(b) || r.propios.some((p) => p.id === b));
// De qué es cada partida: un escenario inventado o un periodo que ocurrió.
const partidaMarca = (r) => pon('span', 'p27-chip' + (r.desde ? ' p27-pasado' : ' p27-sup'), T(r.desde ? 'marca.real' : 'marca.supuesto'));
const partidaAntes = (r) => pon('span', 'p27-chip p27-antiguo', T(r.desde ? 'part.antes.real' : 'part.antes'));
async function partidaGuarda() {
  const j = state.juego;
  if (!juegoAcabada() || j.guardada || partidasGuardadas().length >= MAX_PARTIDAS) return;
  const usa = new Set([j.inicial, ...Object.values(j.cambios)].flatMap(Object.keys)), id = 'p' + Date.now();
  const fila = {nombre: '', cartera: j.cartera, fecha: hoyISO(), esc: j.esc, ...(j.desde ? {desde: j.desde, fuera: j.fuera} : {}), mano: j.mano, plazo: j.plazo, importe: j.importe, inicial: j.inicial, cambios: j.cambios, propios: guardadas('propios').filter((p) => usa.has(p.id)), ...partidaTotales(j)};
  if (_borrada && _borrada.col === 'partidas') olvidaBorrada(); // la nueva puede ocupar el último hueco
  j.guardada = id; // antes de guardar, para que no se guarde dos veces
  if (!await guarda('partidas', id, fila)) j.guardada = null;
  redibuja();
}
dash.draw('part-guardada', (el) => {
  const j = state.juego, p = juegoAcabada() && j.guardada ? partidasGuardadas().find((x) => x.r.id === j.guardada) : null;
  el.textContent = p ? T('part.guardada', {nombre: p.nombre}) : '';
});
dash.draw('part-llena', (el) => {
  const ps = partidasGuardadas(), sel = document.getElementById('part-quitar'), antes = sel.value;
  el.hidden = !juegoAcabada() || !!state.juego.guardada || ps.length < MAX_PARTIDAS; if (el.hidden) return;
  document.getElementById('part-llena-nota').textContent = T('part.llena', {n: ps.length});
  sel.replaceChildren(...[['', T('part.llena.elige')], ...ps.map((p) => [p.r.id, p.nombre + ' · ' + T(p.r.desde ? 'marca.real' : 'bloques.escenario') + ': ' + partidaDatos(p.r)])].map(([v, t]) => { const o = pon('option', '', t); o.value = v; return o; }));
  if (ps.some((p) => p.r.id === antes)) sel.value = antes;
  document.getElementById('part-cambia').disabled = !sel.value;
});
dash.draw('part-lista', (el) => {
  const todas = partidasGuardadas(), foco = el.contains(document.activeElement) ? document.activeElement.dataset.foco : null, campo = el.querySelector('input'), escrito = campo && campo.dataset.foco === 'nombre-' + _renombra ? campo.value : null;
  state.part.puestos = state.part.puestos.map((id) => (todas.some((p) => p.r.id === id) ? id : null));
  const lleno = state.part.puestos.filter(Boolean).length >= MAX_COMP;
  const boton = (clase, que, id, texto, aria) => { const b = pon('button', clase, texto); b.type = 'button'; b.dataset.que = que; b.dataset.foco = que + '-' + id; if (aria) b.setAttribute('aria-label', aria); return b; };
  el.replaceChildren(...todas.map((p) => {
    const li = pon('li'), id = p.r.id, i = state.part.puestos.indexOf(id); li.dataset.id = id;
    if (_renombra === id) {
      const f = pon('form', 'p27-seg'), c = pon('input', 'p27-input p27-part-campo'), ok = pon('button', 'p27-btn', T('guardar.boton')); ok.type = 'submit';
      c.type = 'text'; c.maxLength = 40; c.value = escrito != null ? escrito : p.r.nombre || ''; c.placeholder = p.nombre; c.dataset.foco = 'nombre-' + id; c.setAttribute('aria-label', T('part.renombra.campo', {nombre: p.nombre}));
      f.append(c, ok, boton('p27-segb', 'cancela', id, T('part.renombra.no'))); li.append(f); return li;
    }
    const b = boton('p27-segb p27-comp-b', 'elige', id); dash.marca(b, i >= 0); b.disabled = i < 0 && lleno;
    b.append(i >= 0 ? muestraCartera(i) : MUESTRA_VACIA()); if (i >= 0) { b.dataset.serieB = id; b.style.setProperty('--serie', colorCartera(i)); } b.append(p.nombre);
    const datos = pon('span', 'p27-k'), hace = pon('span', 'p27-part-hace'), repite = boton('p27-segb', 'repite', id, T('part.repite'), T(p.r.desde ? 'part.repite.aria.real' : 'part.repite.aria', {nombre: p.nombre}));
    datos.append(partidaMarca(p.r), ' ', partidaDatos(p.r)); if (partidaAntigua(p.r)) datos.append(' ', partidaAntes(p.r));
    if (!partidaRepetible(p.r)) { repite.disabled = true; datos.append(' ', T('part.repite.falta')); }
    hace.append(repite, boton('p27-link', 'renombra', id, T('part.renombra'), T('part.renombra.aria', {nombre: p.nombre})), boton('p27-x', 'borra', id, '×', T('part.borrar', {nombre: p.nombre})));
    li.append(b, datos, hace); return li;
  }));
  if (foco) { const x = Array.from(el.querySelectorAll('[data-foco]')).find((y) => y.dataset.foco === foco); if (x) x.focus({preventScroll: true}); }
});
dash.draw('part-estado', (el) => {
  const n = partidasGuardadas().length, k = partidasElegidas().length;
  el.textContent = !n ? T('part.vacio') : !k ? T('comp.elige') : k >= MAX_COMP ? T('comp.lleno') : '';
});
dash.draw('part-antes', (el) => { el.hidden = !partidasGuardadas().some((p) => partidaAntigua(p.r)); });
dash.draw('part-marca', (el) => { const ps = partidasGuardadas(); el.hidden = ps.length > 0 && ps.every((p) => p.r.desde); }); // cada partida lleva además la suya
dash.draw('part-res', (el) => { el.hidden = !partidasElegidas().length; });
const partidasReales = (ps) => ps.some((p) => p.r.desde); // si hay un periodo real, el eje cuenta años de partida
const partidasBase = (ps) => new Set(ps.map((p) => p.r.importe)).size > 1; // con importes distintos, el gráfico va a base 100
dash.draw('part-base', (el) => {
  const ps = partidasElegidas(), t = [partidasBase(ps) ? T('part.base') : '', new Set(ps.map((p) => p.r.plazo)).size > 1 ? T('part.plazos') : '', partidasReales(ps) ? T('part.eje') + (state.real ? ' ' + T('part.inflacion') : '') : ''].filter(Boolean);
  el.textContent = t.join(' '); el.hidden = !t.length;
});
dash.draw('part-linea', (el) => {
  const ps = partidasElegidas(); if (!ps.length || !el.clientWidth) { el.replaceChildren(); return; }
  const x0 = partidasReales(ps) ? 0 : 2026, fin = (a) => T(x0 ? 'final_de' : 'real.fin_ano', x0 ? {ano: a} : {n: a}), cien = partidasBase(ps), fmt = cien ? F.d1 : F.eur, uni = cien ? T('part.base100', {moneda: moneda()}) : moneda();
  const series = ps.map((p) => ({id: p.r.id, name: p.nombre, color: colorCartera(p.puesto), dash: TRAZOS_CARTERA[p.puesto], cambios: juegoCambiosEn(p.r), values: partidaVe(p.r, 'total').map((v, n) => ({x: x0 + n, y: cien ? (v / p.r.importe) * 100 : v}))}));
  lineas(el, series, {sinOrden: true, leyendaAbajo: true, xs: d3.range(d3.max(ps, (p) => p.r.plazo) + 1).map((n) => x0 + n), fmt: fmt, tick: cien ? F.int : F.eur, base: cien ? 100 : ps[0].r.importe,
    marcas: series.flatMap((s) => s.cambios.map((n) => ({...s.values[n], color: s.color, serie: s.id}))), extra: (x) => series.filter((s) => s.cambios.includes(x - x0)).map((s) => '◆ ' + T('part.cambio', {nombre: s.name})),
    titulo: (a) => fin(a) + ' · ' + uni,
    aria: T('part.aria', {moneda: uni, lista: series.map((s) => T('part.aria.una', {nombre: s.name, total: fmt(s.values[s.values.length - 1].y), cambios: s.cambios.length ? s.cambios.map((n) => fin(x0 + n)).join(', ') : T('juego.graf.ninguno')})).join(' ')})});
});
// Cifras en color neutro y sin flechas, como al final de la partida. En el móvil, cada celda lleva su título (`data-k`).
dash.draw('part-tabla', (el) => {
  el.replaceChildren(...partidasElegidas().map((p) => {
    const tr = pon('tr'), th = pon('th'), n = pon('span', 'p27-comp-n'), r = p.r; th.scope = 'row'; n.append(muestraCartera(p.puesto), p.nombre); th.append(n);
    if (partidaAntigua(r)) th.append(partidaAntes(r));
    const celda = (k, texto, clase) => { const td = pon('td', clase, texto); td.dataset.k = T(k); return td; };
    const cifra = (k, que) => { const v = partidaVe(r, que)[r.plazo], td = celda(k, F.eur(v), 'p27-r'); td.append(pon('small', '', F.spct(pctDe(v, r.importe)))); return td; };
    const que = celda('part.col.que', juegoNombre(r) + ' '); que.append(partidaMarca(r));
    tr.append(th, que, celda('part.col.plazo', anosTxt(r.plazo), 'p27-r'), celda('part.col.importe', F.eur(r.importe), 'p27-r'), cifra('part.col.resultado', 'total'), cifra('juego.graf.sin', 'intacta'));
    return tr;
  }));
});
const PART = ['part-marca', 'part-guardada', 'part-llena', 'part-lista', 'part-estado', 'part-antes', 'part-res', 'part-base', 'part-linea', 'part-tabla'];
// Acciones de «Mi cartera». La que no se puede usar se ve desactivada, sigue en el recorrido del teclado y dice qué falta.
function accion(el, disponible, nota) {
  el.querySelector('button').setAttribute('aria-disabled', disponible ? 'false' : 'true'); const p = el.querySelector('p'); p.textContent = nota; p.hidden = disponible;
}
dash.draw('accion-jugar', (el) => { const hay = Object.keys(state.pesos).length > 0 || guardadas('carteras').length > 0; accion(el, hay, T(hay ? 'juego.abrir.nota' : 'juego.sin_cartera')); });
// «Comparar carteras» y «Comparar partidas» no salen hasta que se piden, y la comparación, hasta que hay dos.
state.abierto = {comparar: false, partidas: false};
dash.draw('accion-carteras', (el) => { const n = guardadas('carteras').length; accion(el, true, T(n >= 2 ? 'accion.carteras.nota' : 'accion.carteras.faltan', {n: n})); el.querySelector('button').setAttribute('aria-expanded', state.abierto.comparar ? 'true' : 'false'); });
dash.draw('comparar', (el) => { el.hidden = !state.abierto.comparar; document.getElementById('comp-bloque').hidden = guardadas('carteras').length < 2; });
dash.draw('accion-partidas', (el) => { const n = partidasGuardadas().length; accion(el, n > 0, T(n >= 2 ? 'accion.partidas.nota' : 'accion.partidas.faltan', {n: n})); el.querySelector('button').setAttribute('aria-expanded', state.abierto.partidas && n ? 'true' : 'false'); });
const JUEGO = ['accion-jugar', 'accion-carteras', 'comparar', 'accion-partidas', 'juego', 'juego-carteras', 'juego-modo', 'juego-plazo-txt', 'real-inicio', 'real-aviso', 'real-recorte', 'juego-ano', 'juego-titular', 'juego-total', 'juego-anuncio', 'juego-mano', 'juego-decide', 'juego-avanzar', 'juego-abandonar', 'juego-linea', 'juego-l-rango', 'juego-l-cambio', 'juego-pasado', 'juego-historia', 'juego-fin'];

const alarmaSalta = (r, ind) => !!ind && (r.condicion === 'sube' ? +ind.valor > +r.nivel : +ind.valor < +r.nivel);
const indicador = (id) => { const m = dash.data('mercado'); return m.status === 'ok' ? m.data.find((x) => x.id === id) : null; };
// En la pestaña, cuántas han saltado con el último dato.
dash.draw('alarmas-cuenta', (el) => {
  const n = guardadas('alarmas').filter((r) => alarmaSalta(r, indicador(r.indicador))).length; el.hidden = !n;
  const v = pon('span', '', F.int(n)); v.setAttribute('aria-hidden', 'true'); el.replaceChildren(...(n ? [v, pon('span', 'p27-oculto', ' ' + T(n === 1 ? 'alarma.saltan.1' : 'alarma.saltan', {n: F.int(n)}))] : []));
});
dash.draw('alarmas', (el) => {
  const rows = guardadas('alarmas');
  const m = dash.data('mercado');
  el.replaceChildren();
  if (!rows.length) { el.textContent = T('alarma.vacio'); return; }
  rows.forEach((r) => {
    const ind = m.status === 'ok' ? m.data.find((x) => x.id === r.indicador) : null;
    const salta = alarmaSalta(r, ind);
    const it = document.createElement('div'); it.className = 'p27-al'; if (salta) it.classList.add('p27-al-on');
    const chip = document.createElement('span'); chip.className = 'p27-chip ' + (salta ? 'p27-bad' : 'p27-ok'); chip.textContent = T(salta ? 'alarma.salta' : 'alarma.espera');
    const t = document.createElement('div');
    t.textContent = T(r.condicion === 'sube' ? 'alarma.encima' : 'alarma.debajo', {indicador: ind ? ind.indicador : r.indicador, nivel: f2(+r.nivel)}) + (ind ? ' · ' + T('alarma.ahora', {valor: f2(+ind.valor), fecha: F.date(ind.fecha)}) : '');
    const x = document.createElement('button'); x.type = 'button'; x.className = 'p27-x'; x.textContent = '×'; x.setAttribute('aria-label', T('alarma.borrar'));
    x.addEventListener('click', () => borra('alarmas', r.id));
    it.append(chip, t, x); el.append(it);
  });
});

// --- «Qué ha cambiado desde tu última visita» (`#visita`). Reglas fijas, en el README: cuenta un cambio de estado, no cualquier movimiento, y un dato que falta no es un cambio.
// Describe y no aconseja. Se guarda solo en este navegador: los estados que había cada vez que se enseñó el resumen (`vistas`, con su hora) y al pulsar «Visto» (`visto`).
// Se compara con lo último enseñado hace seis horas o más. Así el punto de comparación no avanza hasta que los cambios se han visto, y ninguno se va antes de seis horas.
const CLAVE_VISITA = 'panel-inversion:visita', VISITA_MS = 6 * 36e5, MAX_VISITA = 5, UMBRALES_IPC = [2, 3, 4];
const ANOS_SUPUESTO = ['a2027', 'a2028', 'a2029', 'a2030', 'a2031', 'largo'], FOTO_VACIA = {alarmas: {}, lecturas: {}, informe: '', noticias: {}, supuestos: {}};
let _visita = null, _visitaBase = null, _visitaMia = null, _visitaEscrita = '', _visitaDebe = null; // `_visitaBase`: con qué se compara; `_visitaMia`: la vista de esta carga
const esObjeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const fotoVale = (f) => esObjeto(f) && ['alarmas', 'lecturas', 'noticias', 'supuestos'].every((k) => esObjeto(f[k])) && typeof f.informe === 'string';
const filasDe = (n) => { const g = dash.data(n); return g.status === 'ok' && Array.isArray(g.data) ? g.data : []; };
const informesHechos = () => filasDe('informes').length ? informes().filter((r) => r.incidencia !== 'sin_generar') : [];
// El estado de una lectura: `e` es lo que se compara y `v` (y `b`, el límite de arriba de la Fed), lo que se enseña.
function visitaLectura(r) {
  const v = r.valor, uno = +(+v).toFixed(1); if (!Number.isFinite(v)) return null;
  if (/^curva/.test(r.id)) return {e: v < 0 ? 'si' : 'no', v: v};
  if (/^m/.test(r.id)) return {e: segun(uno), v: uno};
  if (/^ipc/.test(r.id)) return {e: UMBRALES_IPC.filter((u) => uno > u).length, v: uno};
  if (r.id === 'tipo_fed') return Number.isFinite(r.alto) ? {e: v + '-' + r.alto, v: v, b: r.alto} : null;
  return r.id === 'tipo_bce' ? {e: String(v), v: v} : null;
}
// Los estados de ahora mismo. Lo que falta o no se ha podido leer no entra.
function visitaFoto() {
  const f = {alarmas: {}, lecturas: {}, informe: informesHechos()[0]?.fecha || '', noticias: {}, supuestos: {}};
  guardadas('alarmas').forEach((r) => { const ind = indicador(r.indicador); if (ind && Number.isFinite(ind.valor)) f.alarmas[r.id] = alarmaSalta(r, ind); });
  filasDe('termometro').forEach((r) => { const x = visitaLectura(r); if (x) f.lecturas[r.id] = x; });
  const t = filasDe('tension')[0], u = dash.data('veces').data.umbral_ciss, s = (t && t.semanas || []).slice(-4);
  if (s.length === 4 && s.every(Number.isFinite) && Number.isFinite(u)) f.lecturas.ciss = {e: d3.mean(s) > u ? 'si' : 'no', v: +d3.mean(s).toFixed(3)};
  const ns = filasDe('noticias'); if (ns.length) f.noticias[dash.idioma] = ns.map((r) => r.id);
  const pone = (k, r) => { const v = ANOS_SUPUESTO.map((a) => r[a]); if (v.every(Number.isFinite)) f.supuestos[k] = v.join(); };
  filasDe('supuestos').forEach((r) => pone(r.id, r)); filasDe('escenarios').forEach((r) => pone(r.id + '-inflacion', r));
  return f;
}
// Lo que ahora falta conserva su último estado conocido.
function visitaJunta(a, b) {
  const vivas = guardadas('alarmas').map((r) => r.id), al = {...a.alarmas, ...b.alarmas};
  return {alarmas: Object.fromEntries(vivas.filter((id) => id in al).map((id) => [id, al[id]])), lecturas: {...a.lecturas, ...b.lecturas}, informe: b.informe > a.informe ? b.informe : a.informe, noticias: {...a.noticias, ...b.noticias}, supuestos: {...a.supuestos, ...b.supuestos}};
}
// Lo que no estaba en unos estados guardados entra con su primer valor conocido, que no es un cambio: una alarma recién creada, otro idioma o un dato que no se pudo leer.
function visitaRellena(a, b) {
  const vivas = guardadas('alarmas').map((r) => r.id); ['alarmas', 'lecturas', 'noticias', 'supuestos'].forEach((k) => { a[k] = {...b[k], ...a[k]}; });
  Object.keys(a.alarmas).forEach((id) => { if (!vivas.includes(id)) delete a.alarmas[id]; });
}
// Una vista que queda entre otras dos con menos de una hora entre ellas sobra: sin ella, lo que cambió se enseña un poco más, nunca menos.
function visitaAclara(vs) { for (let i = vs.length - 2; i > 0; i--) if (vs[i + 1].hora - vs[i - 1].hora < 36e5) vs.splice(i, 1); }
function visitaGuarda() {
  if (_reco) return true;
  let t = JSON.stringify(_visita); if (t === _visitaEscrita) return true;
  if (_visitaEscrita) { // otra pestaña puede haber apuntado las suyas, o haberlo borrado con «Restablecer»
    let o = null; try { o = JSON.parse(localStorage.getItem(CLAVE_VISITA)); } catch (e) { /* no se puede leer */ }
    if (!visitaVale(o) || o.origen !== _visita.origen) return true;
    const vs = _visita.vistas; o.vistas.forEach((x) => { if (x.hora > vs[0].hora && !vs.some((y) => y.hora === x.hora)) vs.push(x); }); vs.sort((a, b) => a.hora - b.hora);
    if (o.visto && (!_visita.visto || o.visto.hora > _visita.visto.hora)) _visita.visto = o.visto;
    visitaAclara(vs); t = JSON.stringify(_visita);
  }
  try { localStorage.setItem(CLAVE_VISITA, t); _visitaEscrita = t; return true; } catch (e) { return false; }
}
const vistaVale = (x) => esObjeto(x) && Number.isFinite(x.hora) && fotoVale(x.foto);
const visitaVale = (v) => esObjeto(v) && Number.isFinite(v.origen) && Array.isArray(v.vistas) && v.vistas.length > 0 && v.vistas.every(vistaVale) && (v.visto === null || vistaVale(v.visto));
// Al abrir la página. Sin nada guardado, o si no se puede guardar, es la primera visita.
function visitaAbre() {
  const hora = Date.now(); let v = null; try { v = JSON.parse(localStorage.getItem(CLAVE_VISITA)); } catch (e) { /* nada guardado */ }
  if (esObjeto(v) && !v.vistas && Number.isFinite(v.hora) && fotoVale(v.ahora)) v = {origen: v.hora, vistas: [{hora: v.hora, foto: v.ahora}], visto: null}; // como se guardaba el 1 ene 2027, el primer día
  if (visitaVale(v)) v.vistas = v.vistas.filter((x) => x.hora <= hora); // por si el reloj ha ido hacia atrás
  const nueva = !visitaVale(v); if (nueva) v = {origen: hora, vistas: [{hora: hora, foto: FOTO_VACIA}], visto: null};
  const i = v.vistas.findLastIndex((x) => hora - x.hora >= VISITA_MS); if (i > 0) v.vistas.splice(0, i);
  _visita = v; _visitaBase = i < 0 ? null : v.vistas[0]; _visitaMia = nueva ? v.vistas[0] : null; _visitaEscrita = ''; _visitaDebe = null;
  if (v.visto && _visitaBase && _visitaBase.hora >= v.visto.hora) v.visto = null;
  if (!visitaGuarda()) _visita = null;
}
const visitaNombre = (id) => T('visita.nombre', id === 'ciss' ? {grupo: T('termo.tension'), nombre: T('termo.ciss')} : {grupo: T('termo.' + termoGrupo(id)[0]), nombre: termoNombre(id)});
function visitaEstado(id, x) {
  if (/^curva/.test(id)) return T('visita.curva.' + x.e);
  if (/^m/.test(id)) return T('visita.dinero.' + x.e);
  if (id === 'ciss') return T('visita.tension.' + x.e, {umbral: F.d3(dash.data('veces').data.umbral_ciss), v: F.d3(x.v)});
  return /^ipc/.test(id) ? F.pct(x.v) : termoValor({id: id, valor: x.v, alto: x.b});
}
// Los cambios entre unos estados y los de ahora, siempre en este orden: alarmas, lecturas, informe, titulares y supuestos.
function visitaCambios(antes, foto) {
  const lista = [], mia = Object.keys(state.pesos).filter((b) => state.pesos[b] > 0);
  guardadas('alarmas').forEach((r) => {
    if (antes.alarmas[r.id] !== false || foto.alarmas[r.id] !== true) return; const ind = indicador(r.indicador);
    lista.push({t: T('visita.alarma', {alarma: T(r.condicion === 'sube' ? 'alarma.encima' : 'alarma.debajo', {indicador: ind.indicador, nivel: f2(+r.nivel)}), valor: f2(ind.valor)}), f: F.date(ind.fecha), a: 'alarmas'});
  });
  TERMO.flatMap(([, filas]) => filas.map((x) => x[1])).concat('ciss').forEach((id) => {
    const a = antes.lecturas[id], b = foto.lecturas[id]; if (!a || !b || !Number.isFinite(a.v) || (id === 'tipo_fed' && !Number.isFinite(a.b)) || a.e === b.e) return;
    const t = T('visita.lectura', {lectura: visitaNombre(id), antes: visitaEstado(id, a), ahora: visitaEstado(id, b)});
    const cruza = !/^ipc/.test(id) ? '' : ' ' + (b.e > a.e ? T('visita.cruza.sube', {v: F.pct0(UMBRALES_IPC[b.e - 1])}) : T('visita.cruza.baja', {v: F.pct0(UMBRALES_IPC[b.e])}));
    lista.push({t: t + cruza, f: id === 'ciss' ? F.date(tension().fecha) : termoFecha(termoDe(id)), a: id === 'ciss' ? 'tension' : 'lectura', lectura: id});
  });
  const nuevos = informesHechos().filter((r) => r.fecha > antes.informe);
  if (nuevos.length) {
    const r = nuevos[0], tocan = r.puntos.filter((x) => x.activos.some((b) => mia.includes(b)));
    const t = [nuevos.length > 1 ? T('visita.informe.varios', {n: nuevos.length}) : T('visita.informe')];
    if (mia.length && r.puntos.length) t.push(T('visita.informe.toca', {n: tocan.length, total: r.puntos.length}), tocan.map((x) => T('informe.cita', {v: x[dash.idioma].titular})).join(' · '));
    lista.push({t: t.join(' ').trim(), f: F.date(r.fecha), a: 'informe-card', revisado: !!r.revisado});
  }
  const vistos = antes.noticias[dash.idioma];
  if (Array.isArray(vistos)) {
    const mios = BLOQUES_TITULAR.filter((b) => mia.includes(b)).map((b) => T('noticias.bloque.' + b)), ns = filasDe('noticias').filter((r) => !vistos.includes(r.id) && mios.some((m) => String(r.afecta).includes(m)));
    if (ns.length) lista.push({t: ns.length === 1 ? T('visita.titulares.1') : T('visita.titulares', {n: F.int(ns.length)}), f: F.date(d3.max(ns, (r) => String(r.fecha))), a: 'titulares-card'});
  }
  const esc = ESCS.filter((e) => Object.keys(foto.supuestos).some((k) => k.startsWith(e + '-') && k in antes.supuestos && antes.supuestos[k] !== foto.supuestos[k]));
  if (esc.length) lista.push({t: T('visita.supuestos', {lista: esc.map(nomEsc).join(', ')}), f: F.date(d3.max(esc, (e) => inflacionDe(e).cambio)), a: mia.length ? 'que-escenarios' : 'plazo'});
  return lista;
}
// Los activos que puede llevar un titular (BLOQUES, en scripts/filtro.mjs); su texto, en `noticias.bloque.*`.
const BLOQUES_TITULAR = ['ia', 'emergentes', 'oro', 'bonos', 'liquidez', 'europa', 'global', 'plata', 'cobre', 'cuantica', 'nuclear', 'bitcoin'];
function visitaLinea(c) {
  const li = pon('li'), a = pon('a'), t = pon('span', '', c.t); a.href = '#' + c.a; if (c.lectura) a.dataset.visitaLectura = c.lectura;
  if ('revisado' in c) t.append(' ', pon('span', 'p27-chip ' + (c.revisado ? 'p27-inf-si' : 'p27-antiguo'), T(c.revisado ? 'informe.revisado' : 'informe.sin_revisar')));
  a.append(t, ' ', pon('span', 'p27-k', c.f)); li.append(a); return li;
}
dash.draw('visita', (el) => {
  if (_reco) return; // el recorrido no cuenta como visita
  const $ = (id) => document.getElementById(id); if (!_visita) { el.hidden = true; return; }
  const foto = visitaFoto(); [..._visita.vistas, _visita.visto].forEach((x) => { if (x) { x.foto = {...x.foto}; visitaRellena(x.foto, foto); } });
  // Solo cuenta como enseñado si el resumen está de verdad a la vista. En la primera visita no hay nada que enseñar y se apunta el punto de partida.
  if (!_visitaMia && _visitaBase && state.tab === 'cartera' && document.visibilityState === 'visible') { _visitaMia = {hora: Date.now(), foto: _visita.vistas.at(-1).foto}; _visita.vistas.push(_visitaMia); visitaAclara(_visita.vistas); }
  if (_visitaMia) _visitaMia.foto = visitaJunta(_visitaMia.foto, foto);
  visitaGuarda(); el.hidden = !_visitaBase; if (el.hidden) return;
  const d = new Date(_visitaBase.hora), fecha = F.date([d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')), cs = visitaCambios(_visitaBase.foto, foto), det = $('visita-det');
  $('visita-sin').hidden = cs.length > 0; $('visita-sin').textContent = T('visita.sin', {fecha: fecha}); det.hidden = !cs.length;
  const firma = JSON.stringify([dash.idioma, fecha, cs]); // las líneas solo se rehacen si cambian: así no se pierde el foco
  if (el.dataset.firma !== firma) {
    el.dataset.firma = firma; $('visita-cuenta').textContent = cs.length === 1 ? T('visita.cuenta.1', {fecha: fecha}) : T('visita.cuenta', {n: cs.length, fecha: fecha});
    $('visita-l').replaceChildren(...cs.slice(0, MAX_VISITA).map(visitaLinea)); $('visita-l2').replaceChildren(...cs.slice(MAX_VISITA).map(visitaLinea));
    $('visita-resto').hidden = cs.length <= MAX_VISITA; $('visita-mas').textContent = T('visita.mas', {n: cs.length - MAX_VISITA});
  }
  const sin = catalogo().filter((a) => state.pesos[a.id] > 0 && !BLOQUES_TITULAR.includes(a.id)).map((a) => a.nombre); $('visita-nota').hidden = !sin.length; $('visita-nota').textContent = sin.length ? T('visita.sin_titulares', {lista: sin.join(', ')}) : '';
  // «Visto» lo deja plegado hasta que haya algo que no estuviera al pulsarlo. Lo que se abra o se cierre a mano se respeta.
  const debe = cs.length > 0 && (!_visita.visto || visitaCambios(_visita.visto.foto, foto).length > 0); if (debe !== _visitaDebe) { _visitaDebe = debe; det.open = debe; }
});
document.getElementById('visita-visto').addEventListener('click', () => { if (!_visita || !_visitaMia) return; _visita.visto = {hora: Date.now(), foto: _visitaMia.foto}; visitaGuarda(); dash.draw('visita'); document.querySelector('#visita-det summary').focus({preventScroll: true}); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') dash.draw('visita'); }); // abierta en segundo plano, cuenta desde que se mira
// La lectura se abre antes de que el enlace lleve a ella.
document.getElementById('visita').addEventListener('click', (e) => { const a = e.target.closest('[data-visita-lectura]'); if (a) lecturaAbre(a.dataset.visitaLectura); });

const FECHAS_VISIBLES = 4;
const TIPOS = ['bancos', 'resultados', 'politica', 'fiscalidad'];
const hoyISO = () => new Date().toISOString().slice(0, 10);

dash.draw('cal', (el) => {
  const d = listo(el, ['calendario']); if (!d) return;
  el.replaceChildren();
  const hoy = hoyISO();
  let rows = d[0].slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  if (state.tipo === 'clave') rows = rows.filter((r) => r.clave === 'si');
  else if (state.tipo) rows = rows.filter((r) => r.tipo === state.tipo);
  if (!rows.length) { el.textContent = T('cal.vacio'); return; }
  // Las primeras fechas a la vista; el resto, plegado.
  let mes = '', caja = el;
  rows.forEach((r, i) => {
    if (i === FECHAS_VISIBLES) { caja = pon('details', 'p27-more'); caja.append(pon('summary', '', T('cal.mas'))); el.append(caja); mes = ''; }
    const m = String(r.fecha).slice(0, 7);
    if (m !== mes) {
      mes = m;
      const hd = document.createElement('div'); hd.className = 'p27-mes';
      hd.textContent = T('cal.mes', {mes: T('cal.meses').split(',')[+m.slice(5, 7) - 1], ano: m.slice(0, 4)}); caja.append(hd);
    }
    const ev = document.createElement('div'); ev.className = 'p27-ev';
    if (String(r.fecha) < hoy) ev.classList.add('p27-past');
    const dot = document.createElement('span'); dot.className = 'p27-dot'; dot.style.background = C(Math.max(0, TIPOS.indexOf(r.tipo)));
    const f = document.createElement('span'); f.className = 'p27-ev-f'; f.textContent = r.cuando;
    const box = document.createElement('div');
    const t = document.createElement('div'); t.className = 'p27-ev-t'; t.textContent = (r.clave === 'si' && state.tipo !== 'clave' ? '★ ' : '') + r.titulo;
    const p = document.createElement('div'); p.className = 'p27-ev-p';
    p.textContent = T('tipo.' + r.tipo) + (r.fiabilidad && r.fiabilidad !== 'confirmada' ? ' · ' + T('fiabilidad.' + r.fiabilidad) : '') + (r.porque ? ' · ' + r.porque : '');
    box.append(t, p); if (r.ref) box.append(refs(r.ref)); ev.append(dot, f, box); caja.append(ev);
  });
});

dash.draw('cal-prox', (el) => {
  const g = dash.data('calendario');
  el.classList.toggle('dash-skeleton', g.status === 'loading');
  if (g.status !== 'ok') { el.textContent = '—'; return; }
  const hoy = hoyISO();
  const r = g.data.filter((x) => x.clave === 'si' && String(x.fecha) >= hoy).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))[0];
  el.textContent = r ? r.cuando + ': ' + r.titulo : T('cal.fin');
});

// Las fechas de las fuentes de unos datos: las de sus referencias o, si las llevan dentro, las suyas.
function fechasDe(nombres) {
  const R = dash.data('referencias').data, filas = nombres.flatMap((n) => { const [a, id] = n.split(':'), d = dash.data(a).data; return id ? d.filter((x) => x.id === id) : d; });
  const fs = filas.flatMap((r) => (r.ref || []).map((id) => R.find((x) => x.id === id)?.fecha).concat(r.publicado || (r.url ? r.fecha : []))).filter((f) => /^\d{4}-\d\d/.test(f || '')).sort(); return fs.length ? [fs[0], fs[fs.length - 1]] : null;
}
dash.draw('fondo-fecha', (el) => {
  const ns = el.dataset.source.split(' '); if (!listo(el, [...ns.map((n) => n.split(':')[0]), 'referencias'])) return;
  const f = fechasDe(ns); el.textContent = !f ? '' : f[0] === f[1] ? T('fondo.fecha', {a: anoDia(f[0])}) : T('fondo.fechas', {a: anoDia(f[0]), b: anoDia(f[1])});
});
dash.draw('hero-expertos', (el) => {
  const d = listo(el, ['expertos', 'referencias']); if (!d) return;
  const [a, b] = fechasDe(['expertos']), lista = Object.keys(CHIP).reverse().map((p) => ({p: p, n: d[0].filter((r) => r.postura === p).length})).filter((x) => x.n).map((x) => T('hero.expertos.uno', {postura: T('postura.' + x.p).toLowerCase(), n: x.n})).join('; ');
  el.textContent = T('hero.expertos', {n: d[0].length, lista: lista, a: anoDia(a), b: anoDia(b)});
});



let _tienda = null;
async function tienda() {
  if (!_tienda) {
    if (typeof claude === 'undefined') throw new Error('sin tienda');
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) throw new Error('sin tienda');
    _tienda = {db: db, uid: await user.id()};
  }
  return _tienda;
}
function aviso(ok) { document.querySelectorAll('.p27-unsaved').forEach((p) => { p.hidden = ok; }); }
async function guarda(col, id, row) {
  if (_reco) return false;
  let ok = true;
  try { const t = await tienda(); await t.db.doc('data/users/' + t.uid + '/panel/' + col + '/' + id).set(row); } catch (e) { ok = false; }
  aviso(ok); return ok;
}
async function borra(col, id) {
  if (_reco) return false;
  let ok = true;
  try { const t = await tienda(); await t.db.doc('data/users/' + t.uid + '/panel/' + col + '/' + id).delete(); } catch (e) { ok = false; }
  aviso(ok); return ok;
}
// «Deshacer»: al borrar una cartera o una partida guardada, se borra ya y durante DESHACER_MS se puede recuperar. Solo la última.
// El tiempo se para con el ratón encima o con el foco dentro. Con el teclado, el foco pasa al botón.
const DESHACER_MS = 10000, DE_COL = {carteras: 'comp', partidas: 'part'};
let _borrada = null, _reloj = 0;
const cajaDeshacer = document.getElementById('deshacer'), botonDeshacer = document.getElementById('deshacer-si');
dash.draw('deshacer', () => { cajaDeshacer.hidden = !_borrada; document.getElementById('deshacer-que').textContent = _borrada ? T('deshacer.' + _borrada.col, {nombre: _borrada.nombre}) : ''; });
function olvidaBorrada() { clearTimeout(_reloj); _borrada = null; dash.draw('deshacer'); }
function cuentaDeshacer() { clearTimeout(_reloj); if (_borrada && !cajaDeshacer.matches(':hover') && !cajaDeshacer.contains(document.activeElement)) _reloj = setTimeout(olvidaBorrada, DESHACER_MS); }
async function borraConVuelta(col, fila, nombre, teclado) {
  const {id, ...datos} = fila, puesto = state[DE_COL[col]].puestos.indexOf(id), abierta = col === 'carteras' && state.cartera === id ? JSON.stringify(state.pesos) : null;
  if (abierta) state.cartera = null;
  if (!await borra(col, id)) return false;
  _borrada = {col: col, id: id, datos: datos, nombre: nombre, puesto: puesto, abierta: abierta}; dash.draw('deshacer'); recuerda();
  if (teclado) botonDeshacer.focus({preventScroll: true});
  cuentaDeshacer(); return true;
}
async function deshace(teclado) {
  const b = _borrada; if (!b) return;
  if (b.abierta && b.abierta === JSON.stringify(state.pesos) && !state.cartera) state.cartera = b.id;
  if (!await guarda(b.col, b.id, b.datos)) return;
  const p = state[DE_COL[b.col]].puestos; if (b.puesto >= 0 && !p[b.puesto]) p[b.puesto] = b.id; // vuelve a la comparación si su sitio sigue libre
  olvidaBorrada(); dash.todo(); recuerda();
  if (teclado) { if (b.col === 'partidas') partFoco('borra-' + b.id); else document.querySelector('[data-cartera="' + b.id + '"]')?.focus(); }
}
botonDeshacer.addEventListener('click', (e) => deshace(e.detail === 0));
cajaDeshacer.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const col = _borrada && _borrada.col; olvidaBorrada(); document.getElementById(col === 'partidas' ? 'h-partidas' : 'k-carteras')?.focus({preventScroll: true}); } });
['mouseenter', 'focusin'].forEach((n) => cajaDeshacer.addEventListener(n, () => clearTimeout(_reloj)));
['mouseleave', 'focusout'].forEach((n) => cajaDeshacer.addEventListener(n, () => setTimeout(cuentaDeshacer)));

document.querySelectorAll('.p27-sw').forEach((sw) => { sw.style.background = C(+sw.dataset.sw || 0); });

function sincroniza() {
  document.querySelectorAll('.p27-blks .p27-blk').forEach((row) => {
    const m = mesaDe(row); if (!m) return;
    const fijo = m.candados.has(row.dataset.b);
    const r = row.querySelector('.p27-rng'); r.value = m.pesos[row.dataset.b] || 0; r.style.setProperty('--p', r.value + '%');
    row.querySelector('[data-suelta]').hidden = !fijo; // el candado puesto se ve siempre en la fila; pulsarlo lo quita
    dash.marca(row.querySelector('[data-candado]'), fijo);
    row.querySelectorAll('.p27-rng, [data-paso]').forEach((c) => { c.disabled = fijo; });
  });
  document.querySelectorAll('.p27-plz').forEach((b) => { dash.marca(b, +b.dataset.plazo === state.plazo); });
  document.querySelectorAll('.p27-plz-r').forEach((r) => { r.value = state.plazo; });
  document.querySelectorAll('.p27-esc').forEach((sel) => { sel.value = state.esc; });
  dash.draw('orden'); document.getElementById('marca-esc').value = state.marca;
}
// Las marcas con explicación se alcanzan también con el teclado, salvo dentro de algo que ya se pulsa.
function marcasConFoco() { document.querySelectorAll('.p27-sup, .p27-pasado, .p27-moneda').forEach((x) => { if (x.tabIndex < 0 && !x.closest('button, a, label, summary, .p27-solo-llena')) { x.tabIndex = 0; x.setAttribute('role', 'note'); } }); }
function redibuja() {
  alDiaCreada();
  ['visita', 'real', 'moneda', 'nota', 'avisos-lista', 'plantillas', 'plantilla-cual', 'plantillas-b', 'creada', 'activos', 'catalogo', 'plazo-txt', 'plazo-otro', 'desde', 'peso', 'fila-rango', 'mini-rango', 'res-hero', 'anillo', 'anillo-grupos', 'anillo-activos', 'hero-plazo', 'filtros', 'hist-aviso', 'hist-dura', 'hist-nota', 'res-barras', 'res-peor', 'lo-peor', 'c-rango', 'heat', 'c-bloques', 'carteras', 'veces', ...JUEGO, 'res-linea', ...COMP, ...PART, ...(state.tab === 'historico' ? GRAF : []), ...(state.tab === 'juntos' ? COR : []), ...(state.tab === 'hoy' ? ['tension', 'lectura-graf'] : []), ...(state.tab === 'cadenas' ? CAD : [])].forEach((n) => dash.draw(n));
  marcasConFoco(); recuerda();
}
// Plazo, importe, pestaña, reparto en curso y vista de las tarjetas (orden, filtro y escenario marcado) se recuerdan en este navegador.
const CLAVE_SESION = 'panel-inversion:sesion';
let _mudada = false, _lista = false; // hasta recuperar lo guardado no se guarda nada
function recuerda() {
  if (!_lista || _reco) return; // en el recorrido no se guarda nada
  try { localStorage.setItem(CLAVE_SESION, JSON.stringify({real: state.real, plazo: state.plazo, importe: state.importe, tab: state.tab, pesos: state.pesos, candados: Array.from(state.candados), cartera: state.cartera, creada: state.creada, orden: state.orden, filtro: state.filtro, marca: state.marca, graf: state.graf, cor: state.cor, comp: state.comp, part: state.part, cad: state.cad, juego: juegoGuarda()})); } catch (e) { /* sin almacenamiento */ }
}
function recupera() {
  let s = null; try { s = JSON.parse(localStorage.getItem(CLAVE_SESION)); } catch (e) { /* nada guardado */ }
  if (!s || typeof s !== 'object') return;
  if (typeof s.real === 'boolean') state.real = s.real;
  if (Number.isInteger(s.plazo) && s.plazo >= 1 && s.plazo <= MAX_ANOS) state.plazo = s.plazo;
  if (Number.isFinite(s.importe) && s.importe > 0) state.importe = s.importe;
  if (PESTANAS.includes(s.tab)) state.tab = s.tab;
  if (Object.hasOwn(ORDENES, s.orden)) state.orden = s.orden;
  if (GRUPOS.includes(s.filtro)) state.filtro = s.filtro;
  if (ESCS.includes(s.marca)) state.marca = s.marca;
  if (s.comp && typeof s.comp === 'object') {
    if (ESCS.includes(s.comp.esc)) state.comp.esc = s.comp.esc;
    if (Array.isArray(s.comp.puestos)) state.comp.puestos = s.comp.puestos.slice(0, MAX_COMP).map((id, i, todos) => (guardadas('carteras').some((r) => r.id === id) && todos.indexOf(id) === i ? id : null));
  }
  if (s.part && Array.isArray(s.part.puestos)) { const hay = partidasGuardadas(); state.part.puestos = s.part.puestos.slice(0, MAX_COMP).map((id, i, todos) => (hay.some((p) => p.r.id === id) && todos.indexOf(id) === i ? id : null)); }
  state.juego = juegoLee(s.juego); if (state.juego && 'vista' in s && s.tab === 'cartera') { state.tab = 'partida'; _mudada = true; } // hasta el 31 dic 2026 la partida se jugaba en «Mi cartera»
  if (s.cad && CAD_VISTAS.includes(s.cad.vista)) { if (cadenas().some((c) => c.id === s.cad.cadena)) cadCambia(s.cad.cadena); state.cad.vista = s.cad.vista; if (cadena().nodos.some((n) => n.id === s.cad.nodo)) state.cad.nodo = s.cad.nodo; }
  if (s.cor && ['mensual', 'anual'].includes(s.cor.vista)) {
    state.cor.vista = s.cor.vista;
    const p = corPar(s.cor.a, s.cor.b); if (p) { state.cor.a = p.a; state.cor.b = p.b; }
    ['desde', 'hasta'].forEach((q) => { if (Number.isInteger(s.cor[q])) state.cor[q] = s.cor[q]; }); // el dibujo descarta un tramo que no quepa
  }
  if (s.graf && typeof s.graf === 'object') {
    const g = s.graf; for (const q of ['rec', 'curva']) if (ZONAS.includes(g[q])) state.graf[q] = g[q];
    const u = anoDe(finGraf()); // después de la curva, que puede alargar el eje
    if (Array.isArray(g.series)) state.graf.series = dibujables().map((x) => x.id).filter((id) => g.series.includes(id)).slice(0, MAX_GRAF);
    if (Array.isArray(g.ocultas)) state.graf.ocultas = state.graf.series.filter((id) => g.ocultas.includes(id));
    if (LECTURAS.includes(g.lee)) state.graf.lee = g.lee; state.graf.propio = g.propio === true;
    if (Number.isInteger(g.desde) && g.desde >= GRAF_DESDE && g.desde <= u) state.graf.desde = g.desde;
    if (Number.isInteger(g.hasta) && g.hasta >= state.graf.desde && g.hasta < u) state.graf.hasta = g.hasta;
    state.graf.abanico = g.abanico === true; if (dibujables().some((x) => x.id === g.elegida)) state.graf.elegida = g.elegida;
    state.graf.base = g.base !== false; state.graf.log = g.log === true;
  }
  if (s.pesos && !Array.isArray(s.pesos) && typeof s.pesos === 'object' && !Object.keys(s.pesos).length) state.pesos = {}; // la dejó vacía
  else if (s.pesos && typeof s.pesos === 'object' && ponReparto(s.pesos, true)) {
    (Array.isArray(s.candados) ? s.candados : []).filter((b) => b in state.pesos).forEach((b) => state.candados.add(b));
    if (guardadas('carteras').some((r) => r.id === s.cartera)) state.cartera = s.cartera;
    const k = s.creada; if (k && /^\d{4}-\d\d-\d\d$/.test(k.fecha) && k.fecha <= hoyISO() && k.pesos && typeof k.pesos === 'object' && !Array.isArray(k.pesos)) state.creada = {fecha: k.fecha, pesos: {...k.pesos}};
  }
}
// El importe lleva separador de millares salvo mientras se escribe. Al leerlo valen las dos formas: «50.000» y «50000».
const ponImporte = () => { const i = document.getElementById('sim-importe'); i.value = document.activeElement === i ? String(state.importe) : F.int(state.importe); };
function leeImporte(t) {
  const es = dash.idioma !== 'en', mil = es ? '.' : ',', x = t.replace(/[\s€]/g, '');
  return Number(new RegExp('^\\d{1,3}(\\' + mil + '\\d{3})+(\\D|$)').test(x) ? x.split(mil).join('').replace(',', '.') : x.replace(',', '.'));
}
function plantilla(nombre) {
  if (nombre === '@iguales') ponReparto(Object.fromEntries(Object.keys(state.pesos).map((b) => [b, 1])));
  else {
    const g = dash.data('reparto'); if (g.status !== 'ok') return;
    ponReparto(Object.fromEntries(g.data.filter((r) => r.perfil === nombre).map((r) => [String(r.id).split('-')[1], r.pct])));
  }
  state.cartera = null; sincroniza(); redibuja();
}
// La plantilla aplicada se deduce del reparto, así que sigue siendo cierta al mover un deslizador, abrir una cartera guardada o volver a la página.
const PLANTILLAS = ['defensivo', 'equilibrado', 'crecimiento', '@iguales'];
function pesosPlantilla(nombre) {
  const v = nombre === '@iguales' ? Object.fromEntries(Object.keys(state.pesos).map((b) => [b, 1])) : Object.fromEntries((dash.data('reparto').data || []).filter((r) => r.perfil === nombre).map((r) => [String(r.id).split('-')[1], +r.pct]).filter(([b, p]) => p > 0 && activo(b)));
  const van = Object.keys(v); return van.length ? proporcion(van, v, 100) : null;
}
function plantillaPuesta() {
  const suyo = Object.entries(state.pesos).filter(([, p]) => p > 0); if (!suyo.length) return null;
  return PLANTILLAS.find((n) => { const p = pesosPlantilla(n); return p && Object.values(p).filter((x) => x > 0).length === suyo.length && suyo.every(([b, x]) => p[b] === x); }) || null;
}
dash.draw('plantillas', (el) => { const cual = plantillaPuesta(); el.querySelectorAll('[data-plantilla]').forEach((b) => dash.marca(b, b.dataset.plantilla === cual)); });
dash.draw('plantilla-cual', (el) => {
  const cual = plantillaPuesta(), hay = Object.values(state.pesos).some((p) => p > 0);
  const texto = !hay ? '' : cual ? T(cual === '@iguales' ? 'plantilla.iguales' : 'perfil.' + cual) : T('plantilla.propia');
  if (el.textContent !== texto) el.textContent = texto; // se anuncia solo cuando cambia
  el.classList.toggle('p27-propia', hay && !cual);
});
state.plantillasVe = false;
dash.draw('creada', (el) => { const hay = state.creada && Object.keys(state.pesos).length; el.textContent = hay ? ' · ' + T('cartera.creada', {fecha: F.date(state.creada.fecha)}) : ''; });
// Las plantillas, a un clic; con la cartera vacía se ven sin pedirlas.
dash.draw('plantillas-b', () => { const b = document.getElementById('plantillas-b'), vacia = !Object.keys(state.pesos).length, ve = vacia || state.plantillasVe; b.hidden = vacia; b.setAttribute('aria-expanded', ve); document.getElementById('plantillas-caja').hidden = !ve; });
document.getElementById('plantillas-b').addEventListener('click', () => { state.plantillasVe = !state.plantillasVe; dash.draw('plantillas-b'); });
// Dónde se está: pestaña › vista interior.
const rutaDe = (...vistas) => T('migas', {ruta: [T('pestana.' + state.tab), ...vistas].join(' › ')});
dash.draw('migas', (el) => { el.textContent = T('migas', {ruta: T('pestana.' + el.closest('[data-panel]').id) + (el.dataset.vista ? ' › ' + T(el.dataset.vista) : '')}); });
document.querySelectorAll('[data-vuelve]').forEach((b) => { b.addEventListener('click', () => { const c = b.closest('#comparar, #partidas'); state.abierto[c.id] = false; redibuja(); if (c.id === 'partidas') juegoSale(); else { lleva('cartera'); } }); });
// Un solo botón pasa por los tres temas; pulsa por dentro los tres de su grupo, que no se ve.
const TEMAS = ['claro', 'oscuro', 'auto'];
dash.draw('tema-gira', (el) => { const t = window.tema.elegido(); el.setAttribute('aria-label', T('tema.' + t) + '. ' + T('tema.cambia')); el.replaceChildren(document.querySelector('[data-tema-b="' + t + '"] svg').cloneNode(true), pon('span', '', T('tema'))); });
document.getElementById('tema-gira').addEventListener('click', () => { document.querySelector('[data-tema-b="' + TEMAS[(TEMAS.indexOf(window.tema.elegido()) + 1) % 3] + '"]').click(); dash.draw('tema-gira'); });
// Zonas y pestañas. Cada cambio de pestaña deja una entrada en el historial, para que «atrás» funcione; al volver con «atrás» no se añade otra.
const _ultima = {}; // la última pestaña vista de cada zona: pulsar la zona vuelve a ella
function abre(tab, sinHistoria) {
  state.tab = tab; const zona = zonaDe(tab); _ultima[zona] = tab;
  document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  document.querySelectorAll('[data-z]').forEach((b) => dash.marca(b, b.dataset.z === zona));
  document.querySelectorAll('.p27-tab').forEach((b) => { const si = b.dataset.tab === tab; dash.marca(b, si); b.tabIndex = si ? 0 : -1; b.hidden = !NAVEGA[zona].includes(b.dataset.tab); if (si) alCentro(b); });
  // Plazo, importe e inflación son de «Invertir»; la partida lleva los suyos y aquí solo deja la inflación.
  document.getElementById('plazo-bar').hidden = zona !== 'invertir'; document.getElementById('nota-explorar').hidden = zona !== 'explorar'; document.getElementById('nota-actualidad').hidden = zona !== 'actualidad'; document.querySelectorAll('.p27-solo-plazo').forEach((x) => { x.hidden = tab === 'partida'; });
  if (!_reco && location.hash !== '#' + tab) try { history[sinHistoria ? 'replaceState' : 'pushState'](null, '', '#' + tab); } catch (e) { /* sin historial */ }
  redibuja();
}
// Si las pestañas no caben, la elegida se deja a la vista sin mover la página.
function alCentro(b) { const c = b.parentElement; c.scrollLeft = b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2; }
// Un enlace antiguo o a un apartado (#termometro, #veces…) abre su pestaña y baja hasta él.
function abreEnlace(h, sinHistoria) {
  if (PESTANAS.includes(h)) { abre(h, sinHistoria); return true; }
  const x = h && document.getElementById(h), p = x && x.closest('[data-panel]'); if (!p) return false;
  if (h === 'tension') lecturaAbre('ciss');
  abre(p.id, true); for (let d = x; d; d = d.parentElement.closest('details')) if (d.matches('details')) d.open = true;
  const c = x.closest('#comparar, #partidas'); if (c) { state.abierto[c.id] = true; redibuja(); }
  x.scrollIntoView({block: 'start'}); return true;
}
// Un clic con Ctrl, Mayús o el botón central abre otra pestaña del navegador, como en cualquier enlace.
document.getElementById('a-inicio').addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); abre('cartera'); window.scrollTo(0, 0); });
document.querySelectorAll('[data-z]').forEach((b) => { b.addEventListener('click', () => abre(_ultima[b.dataset.z] || NAVEGA[b.dataset.z][0])); });
document.querySelectorAll('.p27-tab').forEach((b) => {
  b.addEventListener('click', () => abre(b.dataset.tab));
  b.addEventListener('keydown', (e) => {
    const todas = NAVEGA[zonaDe(b.dataset.tab)], i = todas.indexOf(b.dataset.tab), n = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: todas.length - 1}[e.key]; if (n == null) return;
    e.preventDefault(); const t = document.getElementById('tab-' + todas[(n + todas.length) % todas.length]); abre(t.dataset.tab); t.focus();
  });
});
// «Avisos»: todos los textos de advertencia, a un clic desde cualquier sitio.
const avisos = document.getElementById('avisos');
// Todos, agrupados por zona y pestaña. Los que dependen de los datos los escribe su mismo dibujo.
const AVISOS = [
  ['avisos.general', [['avisos.marcas', ['avisos.supuesto', 'avisos.periodo', 'avisos.hoy', 'avisos.sin', 'avisos.real']]]],
  ['zona.invertir', [['pestana.cartera', ['escnota.limites', '#hist-dura', 'escnota.ajuste', 'plantilla.que', 'plantilla.iguales.que', 'desde.que', 'desde.bolsas', 'peor.no_sumes']], ['pestana.plazo', ['hist.no_predice', 'hist.aviso.suave']], ['pestana.partida', ['juego.aviso', '#real-aviso']]]],
  ['zona.explorar', [['pestana.historico', ['graf.aviso', 'graf.gem.aviso', 'graf.fondo.aviso', '#graf-depende', 'abanico.aviso', 'abanico.cambia', 'abanico.calculo', 'veces.aviso', 'veces.aviso.mas', 'veces.aviso.azar', 'veces.aviso.tarde', 'adel.aviso', 'adel.limites']], ['pestana.cadenas', ['cad.aviso.coste', 'cad.aviso.inversion', 'cad.aviso.cifras', 'cad.aviso.fabrica', 'cad.aviso.venta', 'cad.temas.aviso', 'cad.cot.aviso', 'cad.cot.debil.que', '#cadenas']], ['pestana.juntos', ['cor.aviso']]]],
  ['zona.actualidad', [['pestana.hoy', ['termo.aviso', 'termo.recesion.que', 'termo.liquidez.que', 'termo.tipos.que', 'termo.inflacion.que', 'tension.que', 'informe.aviso.si', 'informe.aviso.no', 'archivo.aviso', 'mercado.nota', 'analisis.nota']], ['pestana.alarmas', ['alarma.nota']]]],
];
const CON_TITULO = {'escnota.ajuste': 'escnota.ajuste.titulo', 'juego.aviso': 'juego.aviso.titulo', 'avisos.supuesto': 'leyenda.supuesto', 'avisos.periodo': 'expl.real_periodo', 'avisos.hoy': 'expl.moneda.hoy', 'avisos.sin': 'expl.moneda.sin', 'avisos.real': 'expl.real'};
function avisoDe(k) {
  if (k === '#cadenas') return ((dash.data('cadenas') || {}).data || []).flatMap((c) => [c.aviso, c.aviso_coste].filter(Boolean).map((a) => pon('li', '', c[dash.idioma].nombre + ': ' + a[dash.idioma])));
  if (k[0] === '#') { const li = pon('li'); li.dataset.draw = k.slice(1); return [li]; }
  return [pon('li', '', (k === 'graf.aviso' || k === 'graf.gem.aviso' ? T(k + '.titulo') + ' ' : '') + T(k, CON_TITULO[k] ? {1: T(CON_TITULO[k])} : {}))];
}
dash.draw('avisos-lista', (el) => {
  if (!avisos.open) return;
  el.replaceChildren(...AVISOS.flatMap(([zona, grupos]) => [pon('h3', '', T(zona)), ...grupos.flatMap(([p, ks]) => { const ul = pon('ul', 'p27-avisos-l'); ul.append(...ks.flatMap(avisoDe)); return [pon('h4', '', T(p)), ul]; })]));
  ['real-aviso', 'graf-depende', 'hist-dura'].forEach((n) => dash.draw(n));
});
// Las advertencias completas se abren solo desde la línea del pie, nunca solas.
function abreAvisos() { const ya = avisos.open; if (!ya) avisos.showModal(); if (!ya) dash.draw('avisos-lista'); avisos.scrollTop = 0; document.getElementById('h-avisos').focus({preventScroll: true}); }
document.querySelectorAll('[data-avisos]').forEach((b) => { b.addEventListener('click', abreAvisos); });
document.getElementById('avisos-cerrar').addEventListener('click', () => avisos.close());
avisos.addEventListener('click', (e) => { if (e.target === avisos) avisos.close(); });
// Explicaciones: una frase corta al pasar el ratón, al recibir el foco del teclado o al dejar pulsado. Nunca es el único sitio donde se dice: está también en «Advertencias» o en la ayuda de su apartado.
// La clave va en `data-expl` o, para las marcas que se repiten, en EXPL.
const EXPL = [['.p27-sup', () => 'glos.supuesto.que'], ['.p27-pasado', () => 'expl.real_periodo'], ['.p27-moneda', () => (state.real ? 'expl.moneda.hoy' : 'expl.moneda.sin')]];
const cajaExpl = document.getElementById('expl'); let _expl = null, _relojExpl = 0, _pulsado = false;
const explDe = (t) => { if (!(t instanceof Element)) return null; const x = t.closest('[data-expl],' + EXPL.map(([s]) => s).join()); return x && {x: x, clave: x.dataset.expl || EXPL.find(([s]) => x.matches(s))[1]()}; };
function explica(q) {
  calla(); if (!q || !q.x.isConnected) return;
  _expl = q.x; cajaExpl.textContent = q.x.dataset.explTexto || T(q.clave); (q.x.closest('dialog, .p27-llena') || document.querySelector('.p27')).append(cajaExpl); // dentro de un cuadro o a pantalla completa, la frase va dentro
  cajaExpl.hidden = false; q.x.setAttribute('aria-describedby', 'expl');
  const r = q.x.getBoundingClientRect(), w = cajaExpl.offsetWidth, h = cajaExpl.offsetHeight, abajo = r.bottom + 8 + h < innerHeight;
  cajaExpl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; cajaExpl.style.top = Math.max(8, abajo ? r.bottom + 8 : r.top - h - 8) + 'px';
}
function calla() { clearTimeout(_relojExpl); if (_expl) { _expl.removeAttribute('aria-describedby'); _expl = null; } cajaExpl.hidden = true; }
document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const q = explDe(e.target); if (q && q.x === _expl) return; calla(); if (q) _relojExpl = setTimeout(() => explica(q), 350); });
document.addEventListener('pointerdown', (e) => { calla(); _pulsado = false; if (e.pointerType === 'mouse') return; const q = explDe(e.target); if (q) _relojExpl = setTimeout(() => { _pulsado = true; explica(q); }, 450); });
['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, (e) => { if (e.pointerType !== 'mouse') { clearTimeout(_relojExpl); if (_pulsado) setTimeout(() => { _pulsado = false; }, 60); } }));
document.addEventListener('click', (e) => { if (_pulsado) { _pulsado = false; e.preventDefault(); e.stopPropagation(); } }, true); // dejar pulsado explica, no elige
document.addEventListener('contextmenu', (e) => { if (_pulsado) e.preventDefault(); });
document.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) { const q = explDe(e.target); if (q && q.x === e.target) explica(q); } });
document.addEventListener('focusout', calla); window.addEventListener('scroll', calla, {passive: true, capture: true});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && _expl && !cajaExpl.closest('dialog')) calla(); });
// --- Tutorial para quien nunca ha invertido (`tuto*`; #tutorial, #tuto-tarjeta): ocho pasos y un glosario. Explica y no recomienda.
// La tarjeta se ofrece a quien llega sin nada guardado, hasta que conteste o tenga una cartera. Lo contestado se guarda solo en este navegador: «ofrece», «otra» (tras «Restablecer») o «hecho».
// Cada paso deja una entrada en el historial: «atrás» retrocede un paso y, en el primero, cierra el tutorial sin salir de la página.
const CLAVE_TUTO = 'panel-inversion:tutorial', TUTO_PASOS = 8, TUTO_ANOS = 5;
const GLOSARIO = ['activo', 'inflacion', 'deuda', 'bolsa', 'plazo', 'escenario', 'supuesto', 'liquidez', 'tipos', 'curva']; // `glos.<id>.que` es también lo que sale al dejar pulsado
const enTuto = (id) => document.getElementById('tuto-' + id), tuto = document.getElementById('tutorial');
let _tuto = '', _tutoPaso = 1, _tutoHondo = 0, _tutoLuego = null, _tutoYendo = false, _tutoDe = null, _tutoPeso = 50, _tutoVe = false, _tutoSolo = false; // `_tutoSolo`: abierto solo para ver el glosario
function tutoGuarda(v) { _tuto = v; try { localStorage.setItem(CLAVE_TUTO, v); } catch (e) { /* sin almacenamiento: vale para esta visita */ } }
// Antes de que la página guarde nada: si ya hay algo suyo, no es la primera vez.
function tutoMira() {
  let hay = false; try { _tuto = localStorage.getItem(CLAVE_TUTO) || ''; hay = Object.keys(localStorage).some((k) => k.startsWith('panel-inversion:') && k !== CLAVE_TUTO); } catch (e) { /* sin almacenamiento */ }
  if (!_tuto) tutoGuarda(hay ? 'hecho' : 'ofrece');
}
function tutoTarjeta() { // al abrir la página; una vez a la vista no se va sola, para no mover lo que hay debajo
  _tutoVe = _tuto === 'otra' || (_tuto === 'ofrece' && !Object.keys(state.pesos).length && !guardadas('carteras').length); enTuto('tarjeta').hidden = !_tutoVe;
}
function tutoHecho() { tutoGuarda('hecho'); tutoTarjeta(); }
function tutoPinta(p) {
  _tutoPaso = p; const glos = p === 'glosario', fin = p === TUTO_PASOS;
  tuto.querySelectorAll('[data-paso]').forEach((x) => { x.hidden = x.dataset.paso !== String(p); });
  enTuto('n').textContent = glos ? '' : T('tuto.paso', {n: p, total: TUTO_PASOS}); enTuto('b').style.width = (glos ? 0 : (p / TUTO_PASOS) * 100) + '%';
  enTuto('glos').hidden = glos; enTuto('saltar').textContent = T(fin || glos ? 'tuto.cerrar' : 'tuto.saltar');
  enTuto('atras').hidden = p === 1 || _tutoSolo; enTuto('sig').hidden = glos || fin;
  tuto.setAttribute('aria-labelledby', 'h-tuto-' + p); if (p === 7) dash.draw('tuto-ejemplo');
  enTuto('c').scrollTop = 0; tuto.scrollTop = 0; document.getElementById('h-tuto-' + p).focus({preventScroll: true});
}
function tutoVa(p) { try { history.pushState({tuto: {paso: p, hondo: _tutoHondo + 1}}, ''); _tutoHondo++; } catch (e) { /* sin historial */ } tutoPinta(p); }
function tutoAbre(de, solo = false) { if (tuto.open) return; _tutoDe = de; _tutoSolo = solo; _tutoHondo = 0; _tutoYendo = false; _tutoPeso = 50; enTuto('r').value = 50; tuto.showModal(); tutoVa(solo ? 'glosario' : 1); }
function tutoAtras() {
  if (_tutoPaso === 1 || _tutoSolo || _tutoYendo) return;
  if (_tutoHondo > 1) { _tutoYendo = true; history.back(); } else tutoPinta(_tutoPaso === 'glosario' ? 1 : _tutoPaso - 1);
}
function tutoFuera(luego) { if (tuto.open) tuto.close(); if (!_tutoSolo) tutoHecho(); if (luego) luego(); else (_tutoDe && _tutoDe.getClientRects().length ? _tutoDe : document.getElementById('como-funciona')).focus({preventScroll: true}); }
// Al cerrar se quitan sus entradas del historial y lo que siga se hace después: si no, se mezclaría con la entrada de la pestaña que se abra.
function tutoCierra(luego) {
  if (!tuto.open) return; tuto.close(); const n = _tutoHondo; _tutoHondo = 0;
  if (n) { _tutoLuego = () => tutoFuera(luego); history.go(-n); } else tutoFuera(luego);
}
window.addEventListener('popstate', (e) => {
  if (_tutoLuego) { const f = _tutoLuego; _tutoLuego = null; e.stopImmediatePropagation(); f(); return; }
  if (!tuto.open) return;
  e.stopImmediatePropagation(); _tutoYendo = false; const s = e.state && e.state.tuto;
  if (s) { _tutoHondo = s.hondo; tutoPinta(s.paso); } else { _tutoHondo = 0; tutoFuera(); }
});
tuto.addEventListener('cancel', (e) => { e.preventDefault(); if (_tutoPaso === 1 || _tutoSolo) tutoCierra(); else tutoAtras(); }); // el gesto de atrás, donde `closedby` no se entiende
tuto.addEventListener('close', () => { if (_tutoHondo && !_tutoLuego) { const n = _tutoHondo; _tutoHondo = 0; _tutoLuego = () => tutoFuera(); history.go(-n); } }); // si lo cierra el navegador
tuto.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape') { e.preventDefault(); tutoCierra(); return; }
  if (e.target.matches('input')) return; // las flechas mueven el deslizador
  if (e.key === 'ArrowRight' && !enTuto('sig').hidden) { e.preventDefault(); tutoVa(_tutoPaso + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); tutoAtras(); }
});
enTuto('sig').addEventListener('click', () => { if (!_tutoYendo && _tutoPaso < TUTO_PASOS) tutoVa(_tutoPaso + 1); });
enTuto('atras').addEventListener('click', tutoAtras);
enTuto('glos').addEventListener('click', () => { if (!_tutoYendo) tutoVa('glosario'); });
enTuto('saltar').addEventListener('click', () => tutoCierra());
enTuto('montar').addEventListener('click', () => tutoCierra(() => { abre('cartera'); document.getElementById('h-cartera').focus(); }));
enTuto('jugar').addEventListener('click', () => tutoCierra(() => { abre('partida'); document.getElementById('h-juego').focus(); }));
enTuto('empezar').addEventListener('click', (e) => tutoAbre(e.currentTarget));
enTuto('no').addEventListener('click', () => { tutoHecho(); document.getElementById('h-cartera').focus({preventScroll: true}); });
enTuto('recorrido').addEventListener('click', () => tutoCierra(() => recoAbre()));
// «Cómo funciona»: un menú con el tutorial, el recorrido y el glosario.
const como = document.getElementById('como-funciona'), comoMenu = document.getElementById('como-menu');
function comoVe(si, foco) { comoMenu.hidden = !si; como.setAttribute('aria-expanded', si); if (si && foco) comoMenu.querySelector('button').focus({preventScroll: true}); }
como.addEventListener('click', (e) => comoVe(comoMenu.hidden, e.detail === 0));
comoMenu.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; comoVe(false); como.focus({preventScroll: true}); if (b.id === 'como-recorrido') recoAbre(); else tutoAbre(como, b.id === 'como-glosario'); });
como.parentElement.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !comoMenu.hidden) { comoVe(false); como.focus(); return; }
  const paso = {ArrowDown: 1, ArrowUp: -1}[e.key]; if (!paso) return; e.preventDefault(); if (comoMenu.hidden) { comoVe(true, true); return; }
  const bs = Array.from(comoMenu.children), i = bs.indexOf(document.activeElement); bs[(i + paso + bs.length) % bs.length].focus();
});
como.parentElement.addEventListener('focusout', (e) => { if (e.relatedTarget && !como.parentElement.contains(e.relatedTarget)) comoVe(false); });
document.addEventListener('pointerdown', (e) => { if (!comoMenu.hidden && !como.parentElement.contains(e.target)) comoVe(false); });
enTuto('r').addEventListener('input', (e) => { _tutoPeso = +e.target.value; dash.draw('tuto-ejemplo'); });
// El ejemplo: 100 € entre dos activos, con las mismas cuentas que «Mi cartera». No toca `state`.
dash.draw('tuto-ejemplo', () => {
  const b = _tutoPeso, l = 100 - b, filas = dash.data('indices').data.filter((r) => r.anos === TUTO_ANOS), de = (a, e) => filas.find((r) => r.bloque_id === a && r.escenario_id === e).indice;
  const v = ESCS.map((e) => ({e: e, v: real((b * de('global', e) + l * de('liquidez', e)) / 100, TUTO_ANOS, e)}));
  [['peor', d3.least(v, (x) => x.v)], ['mejor', d3.greatest(v, (x) => x.v)]].forEach(([id, x]) => enTuto(id).replaceChildren(frente(x.v, 100, F.eur(x.v)), pon('small', '', nomEsc(x.e))));
  enTuto('bolsa').textContent = F.eur(b); enTuto('liquidez').textContent = F.eur(l); enTuto('r').setAttribute('aria-valuetext', T('tuto.ej.lee', {bolsa: F.eur(b), liquidez: F.eur(l)}));
});
dash.draw('glosario', (el) => { el.replaceChildren(...GLOSARIO.map((g) => { const d = pon('div'); d.append(pon('dt', '', T('glos.' + g)), pon('dd', '', T('glos.' + g + '.que'))); return d; })); });
// --- Recorrido por el panel (`reco*`; #recorrido): nueve pasos sobre la página de verdad, con todo a oscuras menos lo que se explica.
// Enseña una cartera de ejemplo. Al empezar se hace una copia de todo el estado y al terminar se devuelve; mientras dura (`_reco`) no se guarda nada en el navegador ni cambia el enlace, así que recargar o cerrar a mitad tampoco deja rastro.
// Cada paso deja una entrada en el historial, como en el tutorial. Un paso cuyo elemento no esté o no se vea se salta.
const RECO_MS = 320, RECO_EJEMPLO = {liquidez: 25, bonos: 25, oro: 25, global: 25}, RECO_ACTIVO = 'global'; // a partes iguales: un ejemplo, no una propuesta
const RECO = [
  {id: 'zonas', tab: 'cartera', en: ['#zonas']},
  {id: 'plazo', tab: 'cartera', en: ['#plazo-bar']},
  {id: 'plantillas', tab: 'cartera', en: ['#constructor'], vacia: true},
  {id: 'fila', tab: 'cartera', en: ['#constructor .p27-blk[data-b="' + RECO_ACTIVO + '"]'], demo: recoDemoFila},
  {id: 'resultado', tab: 'cartera', en: ['[data-draw="res-hero"]', '#resultado .p27-card:has(#res-barras)']},
  {id: 'partida', tab: 'partida', en: ['#juego-inicio']},
  {id: 'historico', tab: 'historico', en: ['#graf-pantalla'], estrecho: ['#graf-pantalla .p27-graf-principal .p27-lienzo'], demo: recoDemoLinea},
  {id: 'cadenas', tab: 'cadenas', en: ['#cad-vista', '#cad-pantalla .p27-cad-cuerpo']},
  {id: 'hoy', tab: 'hoy', en: ['#termometro', '#informe-card'], demo: recoDemoPie},
];
const reco = document.getElementById('recorrido'), enReco = (id) => document.getElementById('reco-' + id);
const recoAnima = () => matchMedia('(prefers-reduced-motion: no-preference)').matches;
let _recoLuego = null; // lo que queda por hacer cuando el historial haya vuelto a donde estaba
const recoVe = (sel) => sel.map((q) => document.querySelector(q)).filter((x) => x && x.checkVisibility({visibilityProperty: true}) && x.getBoundingClientRect().height > 1);
const recoDe = (r) => recoVe(r.estrecho && window.innerWidth < 1000 ? r.estrecho : r.en); // donde las series van debajo, solo el dibujo: así cabe la línea que se resalta
function recoCaja(els) { const rs = els.map((x) => x.getBoundingClientRect()); return {left: d3.min(rs, (r) => r.left), top: d3.min(rs, (r) => r.top), right: d3.max(rs, (r) => r.right), bottom: d3.max(rs, (r) => r.bottom)}; }

function recoAbre() {
  if (_reco || reco.open) return;
  const campos = Array.from(document.querySelectorAll('input, select, textarea')).filter((x) => !x.closest('dialog')).map((x) => [x, x.value, x.checked]);
  _reco = {estado: structuredClone(state), ultima: {..._ultima}, campos: campos, abiertos: Array.from(document.querySelectorAll('.p27 details')).map((d) => [d, d.open]), luces: Object.entries(_luces).map(([n, l]) => [n, l.fija]), y: window.scrollY,
    paso: 0, hondo: 0, yendo: false, turno: 0, foco: null, els: [], mueve: false, serie: 0, mira: new ResizeObserver(() => { if (_reco && !_reco.mueve) recoColoca(false); })};
  Object.values(_luces).forEach((l) => { l.fija = null; l.pasa = null; });
  Object.assign(state, {plazo: 5, importe: 10000, cartera: null, creada: null, juego: null, juegoModo: 'escenario', lectura: null, graf: grafInicial(), plazoVe: false, plantillasVe: false, desdeVe: false, abierto: {comparar: false, partidas: false}}); ponImporte();
  document.documentElement.classList.add('p27-hay-reco'); _reco.scroll = history.scrollRestoration; history.scrollRestoration = 'manual';
  reco.showModal(); recoVa(1, 1);
}
// Deja la página como la necesita un paso: su pestaña y, en el de montar una cartera, sin activos.
function recoPrepara(p) {
  const r = RECO[p - 1]; state.pesos = {}; state.candados.clear(); arrastre = null; if (!r.vacia) ponReparto(RECO_EJEMPLO);
  state.cartera = null; const l = luz('graf'); l.fija = null; l.pasa = null; sincroniza(); abre(r.tab); if (r.tab === 'partida') juegoRellena(); _reco.els = recoDe(r); return _reco.els.length > 0;
}
// Busca desde `p`, hacia delante o hacia atrás, el primer paso que se pueda enseñar.
function recoBusca(p, dir) { for (let i = p; i >= 1 && i <= RECO.length; i += dir) if (recoPrepara(i)) return i; return 0; }
function recoVa(p, dir) {
  const i = recoBusca(p, dir); if (!i) { recoCierra(); return; }
  try { history.pushState({reco: {paso: i, hondo: _reco.hondo + 1}}, ''); history.scrollRestoration = 'manual'; _reco.hondo++; } catch (e) { /* sin historial */ }
  recoPinta(i);
}
function recoPinta(p) {
  const r = RECO[p - 1], turno = ++_reco.turno; _reco.paso = p;
  enReco('n').textContent = T('reco.n', {n: p, total: RECO.length}); enReco('t').textContent = T('reco.' + r.id); enReco('que').textContent = T('reco.' + r.id + '.que');
  enReco('atras').hidden = _reco.hondo < 2; enReco('sig').textContent = T(p === RECO.length ? 'reco.fin' : 'tuto.siguiente');
  enReco('t').focus({preventScroll: true});
  _reco.mira.disconnect(); _reco.els.forEach((x) => _reco.mira.observe(x)); _reco.mira.observe(document.querySelector('.p27'));
  recoColoca(true).then(() => { if (r.demo && recoAnima()) r.demo(() => !!_reco && _reco.turno === turno); });
}
// Coloca el foco y el globo y desplaza la página hasta lo que se explica. El foco se recorta al hueco que deja el globo, para que nunca se tapen.
function recoColoca(animado) {
  const q = _reco, g = enReco('globo'), W = document.documentElement.clientWidth, H = window.innerHeight, y0 = window.scrollY, movil = W < 700;
  if (!q.els.some((x) => x.isConnected)) q.els = recoDe(RECO[q.paso - 1]); if (!q.els.length) return Promise.resolve();
  const fijo = recoVe(['.p27-juego-cab', '#plazo-bar .p27-bar0']).find((x) => getComputedStyle(x).position === 'sticky' && !q.els.some((e) => e.contains(x))), pegada = fijo ? fijo.offsetHeight + (parseFloat(getComputedStyle(fijo).top) || 0) : 0; // lo que se queda fijo arriba: la cabecera de la partida o, en el móvil, el plazo
  const r = recoCaja(q.els), gw = g.offsetWidth, gh = g.offsetHeight, lado = !movil && Math.max(W - r.right, r.left) >= gw + 30, alto0 = pegada + 8, fondo = lado ? H - 8 : H - gh - (movil ? 20 : 30);
  if (r.top - 6 < alto0 || r.bottom + 6 > fondo) { const sobra = fondo - alto0 - (r.bottom - r.top + 12); window.scrollTo(0, y0 + r.top - 6 - alto0 - Math.max(0, Math.min(sobra / 2, 60))); }
  const y1 = window.scrollY, c = recoCaja(q.els), a = {left: Math.max(4, c.left - 6), top: Math.max(alto0 - 4, c.top - 6), right: Math.min(W - 4, c.right + 6), bottom: Math.min(fondo, c.bottom + 6)};
  g.classList.toggle('p27-globo-abajo', movil); g.style.left = g.style.top = '';
  if (!movil) {
    const x = !lado ? Math.max(12, Math.min(W - gw - 12, a.left)) : W - a.right >= gw + 24 ? a.right + 12 : a.left - gw - 12;
    g.style.left = x + 'px'; g.style.top = (lado ? Math.max(12, Math.min(H - gh - 12, a.top)) : a.bottom + 12) + 'px';
  }
  const pon = (f) => { q.foco = f; Object.assign(enReco('foco').style, {left: f.left + 'px', top: f.top + 'px', width: Math.max(0, f.right - f.left) + 'px', height: Math.max(0, f.bottom - f.top) + 'px'}); }, turno = ++q.serie; q.mueve = true;
  if (!animado || !recoAnima()) { pon(a); q.mueve = false; return Promise.resolve(); }
  const de = q.foco || {left: 0, top: 0, right: W, bottom: H}, t0 = performance.now(); window.scrollTo(0, y0);
  return new Promise((listo) => {
    const paso = () => {
      if (_reco !== q || q.serie !== turno) { listo(); return; }
      const t = Math.min(1, (performance.now() - t0) / RECO_MS), k = d3.easeCubicInOut(t); window.scrollTo(0, y0 + (y1 - y0) * k);
      pon(Object.fromEntries(Object.keys(a).map((n) => [n, de[n] + (a[n] - de[n]) * k])));
      if (t < 1) requestAnimationFrame(paso); else { recoColoca(false); listo(); } // se vuelve a medir: algo puede haberse dibujado entre medias
    }; paso();
  });
}
const recoPausa = (ms) => new Promise((r) => setTimeout(r, ms));
async function recoDemoFila(sigue) { // el deslizador va y vuelve, y el resultado cambia con él
  const de = RECO_EJEMPLO[RECO_ACTIVO]; await recoPausa(500);
  for (const [a, b] of [[de, 60], [60, de]]) { const t0 = performance.now(); let t = 0; while (t < 1) { if (!sigue()) return; t = Math.min(1, (performance.now() - t0) / 400); mueveActivo(RECO_ACTIVO, a + (b - a) * d3.easeCubicInOut(t)); await new Promise(requestAnimationFrame); } await recoPausa(900); }
  if (sigue()) arrastre = null;
}
async function recoDemoLinea(sigue) {
  for (let i = 0; i < 30 && !luz('graf').v; i++) await recoPausa(100); await recoPausa(500); const l = luz('graf'); if (!sigue() || !l.v || !l.v.curvas.length) return;
  l.fija = (l.v.curvas.find((c) => c.id === 'oro') || l.v.curvas[0]).id; alumbra('graf');
}
async function recoDemoPie(sigue) { // del informe, a las advertencias del pie
  await recoPausa(3000); if (!sigue()) return; const pie = recoVe(['#pie-aviso']); if (pie.length) { _reco.els = pie; recoColoca(true); }
}
// Devuelve la página a como estaba. Nada de esto se guarda: lo guardado no se ha tocado en ningún momento.
function recoDevuelve() {
  const q = _reco; q.mira.disconnect(); q.turno++; reco.close(); document.documentElement.classList.remove('p27-hay-reco');
  Object.keys(state).forEach((k) => { delete state[k]; }); Object.assign(state, q.estado); Object.assign(_ultima, q.ultima); arrastre = null;
  q.luces.forEach(([n, f]) => { _luces[n].fija = f; }); if (!q.luces.some(([n]) => n === 'graf')) luz('graf').fija = null;
  ponImporte(); sincroniza(); abre(state.tab);
  q.campos.forEach(([x, v, c]) => { if (x.isConnected) { x.value = v; x.checked = c; } }); q.abiertos.forEach(([d, si]) => { if (d.isConnected && d.open !== si) d.open = si; });
  _reco = null; Object.keys(_luces).forEach(alumbra); como.focus({preventScroll: true}); window.scrollTo(0, q.y); requestAnimationFrame(() => window.scrollTo(0, q.y));
  return q;
}
function recoCierra() {
  if (!_reco) return; const q = recoDevuelve(), vuelve = () => { window.scrollTo(0, q.y); if (document.activeElement === document.body) como.focus({preventScroll: true}); };
  const fin = () => { vuelve(); setTimeout(() => { if (_reco) return; vuelve(); history.scrollRestoration = q.scroll; }, 60); }; // el navegador mueve la página y el foco después de volver atrás
  if (q.hondo) { _recoLuego = fin; history.go(-q.hondo); } else fin();
}
function recoAtras() { if (!_reco || _reco.yendo || _reco.hondo < 2) return; _reco.yendo = true; history.back(); }
window.addEventListener('popstate', (e) => {
  if (_recoLuego) { const f = _recoLuego; _recoLuego = null; e.stopImmediatePropagation(); f(); return; }
  if (!_reco) return;
  e.stopImmediatePropagation(); _reco.yendo = false; const s = e.state && e.state.reco;
  if (!s) { _reco.hondo = 0; recoCierra(); return; }
  _reco.hondo = s.hondo; if (recoPrepara(s.paso)) recoPinta(s.paso); else if (s.hondo > 1) recoAtras(); else recoCierra();
});
reco.addEventListener('cancel', (e) => { e.preventDefault(); if (_reco && _reco.hondo > 1) recoAtras(); else recoCierra(); }); // el gesto de atrás, donde `closedby` no se entiende
reco.addEventListener('close', () => { if (_reco) recoCierra(); }); // si lo cierra el navegador
reco.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape') { e.preventDefault(); recoCierra(); } else if (e.key === 'ArrowRight') { e.preventDefault(); recoSigue(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); recoAtras(); } else if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key)) e.preventDefault(); // la página no se mueve por debajo
});
['wheel', 'touchmove'].forEach((n) => reco.addEventListener(n, (e) => { if (!e.ctrlKey && !(e.touches && e.touches.length > 1)) e.preventDefault(); }, {passive: false}));
function recoSigue() { if (_reco && !_reco.yendo) { if (_reco.paso === RECO.length) recoCierra(); else recoVa(_reco.paso + 1, 1); } }
enReco('sig').addEventListener('click', recoSigue); enReco('atras').addEventListener('click', recoAtras); enReco('saltar').addEventListener('click', recoCierra);
window.addEventListener('resize', () => { if (_reco) recoColoca(false); });
// Restablecer pregunta siempre antes y dice cuántas partidas se pierden. Las carteras se quedan.
const restConfirma = document.getElementById('restablece-confirma');
document.getElementById('restablecer').addEventListener('click', () => {
  const n = partidasGuardadas().length;
  document.getElementById('restablece-nota').textContent = !n ? T('restablecer.nota.ninguna') : n === 1 ? T('restablecer.nota.una') : T('restablecer.nota.varias', {n: n});
  restConfirma.showModal();
});
document.getElementById('restablece-no').addEventListener('click', () => restConfirma.close());
document.getElementById('restablece-si').addEventListener('click', () => { restConfirma.close(); restablece(); });
restConfirma.addEventListener('click', (e) => { if (e.target === restConfirma) restConfirma.close(); });
function restablece() {
  try { localStorage.removeItem('panel-inversion:partidas'); localStorage.removeItem(CLAVE_VISITA); } catch (e) { /* sin almacenamiento */ }
  visitaAbre(); tutoGuarda('otra'); // como en la primera visita
  state.part = partInicial(); _renombra = null; olvidaBorrada();
  state.real = REAL_INICIAL; state.plazo = 5; state.importe = 50000; state.creada = null; state.abierto = {comparar: false, partidas: false}; state.orden = 'peor'; state.filtro = ''; state.marca = ''; state.graf = grafInicial(); state.cor = corInicial(); state.comp = compInicial(); state.juego = null; state.juegoModo = 'escenario'; ponImporte(); state.pesos = {}; state.candados.clear(); state.cartera = null; state.plantillasVe = false; arrastre = null; tope(false); sincroniza(); tutoTarjeta(); abre('cartera'); juegoRellena();
}
document.querySelectorAll('.p27-blks').forEach((lista) => {
  const de = (e) => e.target.closest('[data-b]').dataset.b;
  lista.addEventListener('input', (e) => { if (e.target.matches('.p27-rng')) mueveActivo(de(e), +e.target.value, mesaDe(lista)); });
  lista.addEventListener('click', (e) => {
    const btn = e.target.closest('button'); if (!btn) return;
    if ('mas' in btn.dataset) { const c = btn.closest('.p27-blk').querySelector('.p27-blk-mas'); c.hidden = !c.hidden; btn.setAttribute('aria-expanded', !c.hidden); return; }
    const b = btn.closest('[data-b]').dataset.b, m = mesaDe(lista);
    if (btn.dataset.paso) mueveActivo(b, m.pesos[b] + +btn.dataset.paso, m);
    else if ('candado' in btn.dataset || 'suelta' in btn.dataset) {
      if (!m.candados.delete(b)) m.candados.add(b);
      arrastre = null; tope(false); calla(); sincroniza(); recuerda();
      if ('suelta' in btn.dataset) btn.closest('.p27-blk').querySelector('.p27-rng').focus({preventScroll: true}); // el botón desaparece: el foco pasa al deslizador, que ya se puede mover
    } else if (quitaActivo(b, m)) document.getElementById(m === state ? 'catalogo-abrir' : 'juego-catalogo').focus({preventScroll: true});
  });
});
const dialogo = document.getElementById('catalogo');
// El catálogo sirve a la cartera de la página o a la de la partida, según el botón que lo abre.
let _catalogoJuego = false;
function mesaCatalogo() { return (_catalogoJuego && state.juego && state.juego.mesa) || state; }
function abreCatalogo(deJuego) { _catalogoJuego = deJuego; tope(false); dialogo.showModal(); dash.draw('catalogo'); dialogo.scrollTop = 0; }
document.getElementById('catalogo-abrir').addEventListener('click', () => abreCatalogo(false));
document.getElementById('catalogo-cerrar').addEventListener('click', () => dialogo.close());
dialogo.addEventListener('click', async (e) => {
  if (e.target === dialogo) { dialogo.close(); return; } // clic fuera del cuadro
  const btn = e.target.closest('[data-b] button'); if (!btn) return;
  const b = btn.closest('[data-b]').dataset.b;
  if ('anade' in btn.dataset) anadeActivo(b, mesaCatalogo());
  else if (quitaActivo(b, mesaCatalogo()) && 'borra' in btn.dataset) await borra('propios', b);
});
document.getElementById('propio').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.elements, nombre = f.nombre.value.trim().slice(0, 40);
  const [bien, normal, mal] = [f.bien, f.normal, f.mal].map((i) => i.valueAsNumber);
  const vale = nombre && [bien, normal, mal].every((v) => v >= -95 && v <= 100) && bien >= normal && normal >= mal;
  document.getElementById('propio-error').hidden = !!vale;
  if (!vale) return;
  const id = 'propio_' + Date.now();
  if (await guarda('propios', id, {nombre: nombre, bien: bien, normal: normal, mal: mal})) { e.target.reset(); anadeActivo(id, mesaCatalogo()); }
});
document.querySelectorAll('[data-plantilla]').forEach((b) => { b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') plantilla(b.dataset.plantilla); }); });
document.querySelectorAll('.p27-plz').forEach((b) => { b.addEventListener('click', () => { state.plazo = +b.dataset.plazo; sincroniza(); redibuja(); }); });
document.getElementById('plazo-otro').addEventListener('click', () => { state.plazoVe = !state.plazoVe; dash.draw('plazo-otro'); });
document.addEventListener('pointerdown', (e) => { if (state.plazoVe && !e.target.closest('.p27-plazo')) { state.plazoVe = false; dash.draw('plazo-otro'); } });
document.querySelector('.p27-plazo').addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.plazoVe) { state.plazoVe = false; dash.draw('plazo-otro'); document.getElementById('plazo-otro').focus(); } });
document.querySelectorAll('.p27-plz-r').forEach((r) => { r.addEventListener('input', () => { state.plazo = +r.value; sincroniza(); redibuja(); }); });
document.querySelectorAll('.p27-esc').forEach((sel) => { sel.addEventListener('change', () => { state.esc = sel.value; dash.draw('c-bloques'); }); });
{
  const inp = document.getElementById('sim-importe'), pon = (v) => { if (isFinite(v) && v > 0) { state.importe = v; redibuja(); } };
  inp.addEventListener('input', () => pon(leeImporte(inp.value))); inp.addEventListener('focus', ponImporte); inp.addEventListener('blur', () => { inp.value = F.int(state.importe); });
  inp.addEventListener('keydown', (e) => { const d = {ArrowUp: 1000, ArrowDown: -1000}[e.key]; if (d) { e.preventDefault(); pon(Math.max(100, state.importe + d)); ponImporte(); } });
}
document.querySelectorAll('[data-draw="real"]').forEach((x) => { x.addEventListener('change', (e) => { state.real = e.target.checked; redibuja(); }); });
const compCambia = () => { COMP.forEach((n) => dash.draw(n)); recuerda(); };
document.getElementById('comp-lista').addEventListener('click', (e) => {
  const b = e.target.closest('[data-comp]'); if (!b) return;
  const p = state.comp.puestos, id = b.dataset.comp, i = p.indexOf(id);
  if (i >= 0) p[i] = null;
  else { const libre = d3.range(MAX_COMP).find((n) => !p[n]); if (libre == null) return; p[libre] = id; }
  compCambia();
});
document.getElementById('comp-esc').addEventListener('change', (e) => { state.comp.esc = e.target.value; compCambia(); });
const corCambia = () => { COR.forEach((n) => dash.draw(n)); recuerda(); };
document.getElementById('cor-vista').addEventListener('click', (e) => {
  const b = e.target.closest('[data-vista]'); if (!b) return;
  state.cor.vista = b.dataset.vista; state.cor.desde = state.cor.hasta = null;
  if (!corPar(state.cor.a, state.cor.b)) { state.cor.a = 'tipos'; state.cor.b = 'oro'; }
  corCambia();
});
document.getElementById('t-cor').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  state.cor.a = b.dataset.a; state.cor.b = b.dataset.b;
  document.querySelectorAll('#t-cor [data-a]').forEach((x) => { dash.marca(x, x === b); }); // sin repintar la tabla, para no perder el foco
  dash.draw('cor-detalle'); recuerda();
});
const grafCambia = () => { GRAF.forEach((n) => dash.draw(n)); recuerda(); };
for (const id of ['graf-series', 'graf-series-mas']) document.getElementById(id).addEventListener('click', (e) => {
  const b = e.target.closest('[data-serie-b]'); if (!b) return;
  const id = b.dataset.serieB, g = state.graf;
  if (g.series.includes(id)) { g.series = g.series.filter((x) => x !== id); g.ocultas = g.ocultas.filter((x) => x !== id); }
  else if (g.series.length < MAX_GRAF) g.series = g.series.concat(id);
  grafCambia();
});
document.querySelectorAll('[data-draw="graf-anos"]').forEach((sel) => { sel.addEventListener('change', () => { state.graf[sel.dataset.que] = sel.dataset.que === 'hasta' && +sel.value === anoDe(finGraf()) ? null : +sel.value; grafCambia(); }); });
document.getElementById('graf-ajustes').addEventListener('change', (e) => {
  const {name, checked} = e.target; if (!name) return; // los desplegables de años van aparte
  state.graf[name] = checked; if (name === 'base') state.graf.propio = false; grafCambia();
});
document.getElementById('graf-lee').addEventListener('click', (e) => { const b = e.target.closest('[data-lee]'); if (!b) return; state.graf.lee = b.dataset.lee; grafCambia(); });
const ponFondo = (q, zona) => {
  const g = state.graf; g[q] = zona;
  const u = anoDe(finGraf()); g.desde = Math.min(g.desde, u); if (g.hasta >= u) g.hasta = null; // sin la curva, el eje puede acabar antes
  grafCambia();
};
for (const q of ['rec', 'curva']) document.getElementById('graf-' + q).addEventListener('click', (e) => { const b = e.target.closest('[data-zona]'); if (b) ponFondo(q, b.dataset.zona); });
document.getElementById('graf-contexto').addEventListener('click', (e) => { const b = e.target.closest('[data-fondo]'); if (b) ponFondo(b.dataset.fondo, state.graf[b.dataset.fondo] === 'no' ? 'usa' : 'no'); });
document.querySelector('#graf-comun button').addEventListener('click', () => { const g = state.graf, junta = g.base && !g.propio; g.base = true; g.propio = junta; grafCambia(); });
document.querySelector('#graf-sugiere button').addEventListener('click', () => { state.graf.log = true; grafCambia(); document.querySelector('#graf-ajustes [name="log"]').focus({preventScroll: true}); });
// Ocultar, mostrar y aislar desde la leyenda.
const grafSolo = (id) => { const g = state.graf, otras = g.series.filter((x) => x !== id), sola = !g.ocultas.includes(id) && otras.every((x) => g.ocultas.includes(x)); g.ocultas = sola ? [] : otras; grafCambia(); };
let _pulsada = {id: null, t: 0}; // la leyenda se rehace en cada clic, así que el doble clic se cuenta aquí
document.getElementById('graf-leyenda').addEventListener('click', (e) => {
  const s = e.target.closest('[data-solo]'), b = e.target.closest('[data-oculta]'), g = state.graf; if (s) { grafSolo(s.dataset.solo); return; } if (!b) return;
  const id = b.dataset.oculta;
  if (e.detail && _pulsada.id === id && e.timeStamp - _pulsada.t < 400) { g.ocultas = _pulsada.antes; _pulsada = {id: null, t: 0}; grafSolo(id); return; }
  _pulsada = {id: id, t: e.timeStamp, antes: g.ocultas}; g.ocultas = g.ocultas.includes(id) ? g.ocultas.filter((x) => x !== id) : g.ocultas.concat(id); grafCambia();
});
document.getElementById('graf-todas').addEventListener('click', () => { state.graf.ocultas = []; grafCambia(); const b = document.querySelector('#graf-leyenda [data-oculta]'); if (b) b.focus({preventScroll: true}); });
conZoom(document.getElementById('graf'), grafZoom);
conZoom(document.querySelector('[data-draw="lectura-graf"]'), lecturaZoom); document.getElementById('lectura-tramo').addEventListener('click', pulsaTramo(lecturaZoom)); conZoom(document.querySelector('[data-draw="tension"]'), tensionZoom); document.getElementById('tension-tramo').addEventListener('click', pulsaTramo(tensionZoom));
document.getElementById('abanico-ver').addEventListener('change', (e) => { state.graf.abanico = e.target.checked; dash.draw('abanico'); recuerda(); });
document.getElementById('abanico-series').addEventListener('click', (e) => { const b = e.target.closest('[data-abanico]'); if (b) { state.graf.elegida = b.dataset.abanico; dash.draw('abanico'); recuerda(); } });
document.getElementById('graf-tramo').addEventListener('click', pulsaTramo(grafZoom));
// Al señalar una serie en los botones o en la leyenda se resalta su línea, y al revés.
Object.keys(MANDOS).forEach((n) => mandosDe(n).forEach((z) => {
  ['pointerover', 'focusin'].forEach((t) => z.addEventListener(t, (e) => senala(n, serieDe(e))));
  ['pointerleave', 'focusout'].forEach((t) => z.addEventListener(t, () => senala(n, null)));
}));
dash.draw('orden', (el) => { el.querySelectorAll('[data-orden]').forEach((b) => dash.marca(b, b.dataset.orden === state.orden)); });
document.getElementById('orden').addEventListener('click', (e) => { const b = e.target.closest('[data-orden]'); if (!b) return; state.orden = b.dataset.orden; dash.draw('orden'); dash.draw('c-rango'); recuerda(); });
document.getElementById('marca-esc').addEventListener('change', (e) => { state.marca = e.target.value; dash.draw('c-rango'); recuerda(); });
document.getElementById('filtros').addEventListener('click', (e) => { const b = e.target.closest('[data-filtro]'); if (b) { state.filtro = b.dataset.filtro; dash.draw('filtros'); dash.draw('c-rango'); recuerda(); } });
document.getElementById('c-rango').addEventListener('click', (e) => {
  const btn = e.target.closest('.p27-ficha>button'); if (!btn) return;
  const b = btn.parentElement.dataset.b;
  if (b in state.pesos) quitaActivo(b); else anadeActivo(b);
});
document.querySelectorAll('.p27-tipo').forEach((sel) => {
  sel.value = state.tipo;
  sel.addEventListener('change', () => { state.tipo = sel.value; dash.draw('cal'); });
});
document.querySelectorAll('#cartera-guardar').forEach((btn) => {
  btn.addEventListener('click', () => {
    let nombre = ''; document.querySelectorAll('.p27-nombre').forEach((i) => { nombre = i.value.trim().slice(0, 40); });
    const id = state.cartera || 'c' + Date.now();
    const row = {nombre: nombre || T('guardar.defecto'), plazo: state.plazo, importe: state.importe, creado: new Date().toISOString()};
    Object.keys(state.pesos).forEach((b) => { row['w_' + b] = state.pesos[b]; });
    row.propios = guardadas('propios').filter((p) => p.id in state.pesos);
    if (!mismoReparto(state.creada.pesos, state.pesos)) state.creada = {fecha: hoyISO(), pesos: {...state.pesos}}; // con otro reparto es otra cartera, y empieza hoy
    row.creada = state.creada.fecha; state.cartera = id; guarda('carteras', id, row);
  });
});
document.addEventListener('click', (e) => { if (e.target.closest('#desde-b')) { state.desdeVe = !state.desdeVe; dash.draw('desde'); return; } const en = e.target.closest('[data-desde-en]'); if (en && (en.dataset.desdeEn === 'eur') === state.desdeEur) return; if (!en && !e.target.closest('[data-desde]')) return; const f = document.activeElement, k = f && f.dataset.desde != null ? Array.from(document.querySelectorAll('[data-desde]')).indexOf(f) : -1; state.desdeEur = !state.desdeEur; dash.draw('desde'); dash.draw('comp-tabla'); if (k >= 0) document.querySelectorAll('[data-desde]')[k].focus(); });
const reinicia = (fecha) => { state.creada = {fecha: fecha, pesos: {...state.pesos}}; dash.draw('desde'); recuerda(); document.getElementById('desde-b').focus({preventScroll: true}); };
document.getElementById('desde-hoy').addEventListener('click', () => reinicia(hoyISO()));
document.getElementById('desde-sigue').addEventListener('click', () => reinicia(state.creada.fecha));
// Una alarma que ya se cumple con el último dato no se guarda sin avisar antes.
{
  const $ = (id) => document.getElementById(id), ya = $('al-ya'), lee = () => ({indicador: $('al-ind').value, condicion: $('al-cond').value === 'baja' ? 'baja' : 'sube', nivel: $('al-nivel').valueAsNumber});
  const calla = () => { ya.hidden = true; $('al-falta').hidden = true; }, mete = (r) => { calla(); return guarda('alarmas', 'a' + Date.now(), {...r, creado: new Date().toISOString()}); };
  $('al-add').addEventListener('click', () => {
    const r = lee(), ind = indicador(r.indicador); calla(); if (!r.indicador || !isFinite(r.nivel)) { $('al-falta').hidden = false; $('al-nivel').focus(); return; }
    if (!alarmaSalta(r, ind)) { mete(r); return; }
    $('al-ya-que').textContent = T(r.condicion === 'sube' ? 'alarma.ya.encima' : 'alarma.ya.debajo', {indicador: ind.indicador, valor: f2(+ind.valor), fecha: F.date(ind.fecha)}); ya.hidden = false; $('al-ya-cambia').focus();
  });
  $('al-ya-si').addEventListener('click', () => { const r = lee(); mete(r); $('al-add').focus(); });
  $('al-ya-cambia').addEventListener('click', () => { calla(); $('al-nivel').focus(); $('al-nivel').select(); });
  ['al-ind', 'al-cond', 'al-nivel'].forEach((id) => $(id).addEventListener('input', calla)); // al cambiar algo, el aviso ya no vale
}
// --- Cadenas de dependencia (data/cadenas.json). Cada eslabón cuelga de uno o más de una capa anterior (`padres`), con su peso en el coste de ese y no en el del producto: no se multiplican.
const CAD = ['cad-cual', 'cad-nombre', 'cad-ficha', 'cad-resumen', 'cad-enlaces', 'cad-vista', 'cad-ojo', 'cad-ayuda', 'cad-leyenda', 'cad', 'cad-det', 'cad-activos', 'cad-temas', 'cad-faltan', 'cad-fuentes'];
const CAD_PREGUNTAS = ['primero', 'sustituto', 'plazo'], CAD_CUOTA = 60, CAD_ANOS = 3; // los límites del método, que se explican en la página
const CAD_VISTAS = ['coste', 'estrechez', 'fabrica'], CAD_MESES = 6; // una medida comercial sin revisar en más de estos meses «puede estar anticuada»
// Las fuentes que cita algo, estén donde estén.
function cadCitas(x, citas = new Set()) {
  if (x && typeof x === 'object') Object.entries(x).forEach(([k, v]) => { if (k === 'fuente' || k === 'fuentes') [].concat(v).forEach((f) => citas.add(f)); else cadCitas(v, citas); });
  return citas;
}
// Un eslabón compartido está escrito una sola vez, en su cadena; las demás lo citan con `de` y solo cambian lo que pongan. Sin `padres` propios, hereda los que estén en esta cadena, y trae consigo sus fuentes.
// scripts/idiomas.mjs lee de aquí estas dos funciones para comprobar los datos igual que los ve la página.
function cadResuelve(todas) {
  const suyo = (de, id) => { const c = todas.find((x) => x.id === de); return {c: c, n: c && c.nodos.find((n) => n.id === id && !n.de)}; };
  return todas.map((c) => {
    const ids = new Set(c.nodos.map((n) => n.id)), fuentes = {...c.fuentes};
    const nodos = c.nodos.map((n) => {
      if (!n.de) return n;
      const o = suyo(n.de, n.id); if (!o.n) throw new Error(c.id + '/' + n.id + ' -> ' + n.de);
      const r = {...o.n, ...n}; if (!n.padres) r.padres = o.n.padres.filter((p) => ids.has(p.id));
      cadCitas(r).forEach((f) => { if (!(f in fuentes) && o.c.fuentes[f]) fuentes[f] = o.c.fuentes[f]; });
      return r;
    });
    return {...c, fuentes: fuentes, nodos: nodos};
  });
}
dash.calc('cad_todas', {inputs: ['cadenas'], fn: cadResuelve});
const cadenas = () => dash.data('cad_todas').data;
const cadena = () => cadenas().find((c) => c.id === state.cad.cadena);
// Cada cadena se abre en la vista donde tiene más datos, contados sobre sus propios eslabones; con empate, la primera.
function cadMejorVista(c) {
  const ns = c.nodos.filter((n) => n.capa > 0), qs = ns.filter(cadPregunta), parte = {coste: d3.mean(ns, (n) => +n.padres.some((p) => p.peso)), estrechez: d3.mean(qs, (n) => (3 - cadNivel(n).faltan) / 3), fabrica: d3.mean(qs, (n) => +!!cadPais(n))};
  return CAD_VISTAS.reduce((a, b) => ((parte[b] || 0) > (parte[a] || 0) ? b : a));
}
function cadCambia(id) { state.cad.cadena = id; state.cad.nodo = cadena().nodos[0].id; state.cad.vista = cadMejorVista(cadena()); }
// Las tres respuestas de un eslabón: true, false, null si no hay dato, o 'depende' si dos fuentes fiables (`primero.medidas`) la dejan a un lado y a otro del límite: se enseñan las dos y no suma.
// «Más del 50 %» (`masde`) no aclara si pasa del 60 %: cuenta como sin dato.
const cadSupera = (m) => (m.valor > CAD_CUOTA ? true : m.masde ? null : false);
function cadPrimero(p) { if (!p) return null; if (!p.medidas) return cadSupera(p); const r = [...new Set(p.medidas.map(cadSupera))]; return r.includes(true) && r.includes(false) ? 'depende' : r.length > 1 ? null : r[0]; }
const cadResponde = (n) => [cadPrimero(n.primero), n.sustituto && !n.sustituto.hay, n.plazo && n.plazo.anos > CAD_ANOS];
function cadNivel(n) { const r = cadResponde(n), cuenta = (v) => r.filter((x) => x === v).length; return {r: r, si: cuenta(true), faltan: cuenta(null), dep: cuenta('depende')}; }
const cadPregunta = (n) => n.capa > 0 && !n.grupo; // al producto final y a los conjuntos de piezas no se les pregunta: se pregunta por sus piezas
const cadClase = (v) => (v.faltan === 3 ? 'nada' : v.si);
const cadPct = (v) => pc(F.int(v)), cadPct1 = (v) => pc(Number.isInteger(v) ? F.int(v) : F.d1(v));
// El país con más cuota de fabricación: {pais, valor, ano}; null si se ha buscado y no hay dato, y undefined si no se ha buscado. Con dos medidas, `valor` y `hasta` son la menor y la mayor, y `ano` y `anoHasta`, el primer año y el último.
function cadPais(n) {
  const p = n.fabrica && n.fabrica.paises; if (Array.isArray(p)) { const ms = p.map((x) => ({...x.reparto[0], ano: x.ano, cuando: x.cuando})).sort((a, b) => a.valor - b.valor), z = ms[ms.length - 1]; return {...ms[0], hasta: z.valor, ano: ms.every((x) => x.ano) ? d3.min(ms, (x) => x.ano) : null, anoHasta: d3.max(ms, (x) => x.ano)}; }
  return n.fabrica ? p && {...p.reparto[0], ano: p.ano, cuando: p.cuando} : n.primero && n.primero.ambito === 'pais' ? n.primero : undefined;
}
function cadPaisTxt(n, largo) { // solo con la nacionalidad de las empresas (`origen`) el eslabón sigue en gris: no dice dónde se fabrica
  const p = cadPais(n), o = n.fabrica && n.fabrica.origen; if (o) return T('cad.nodo.origen', {pais: T('cad.pais.' + o.pais), v: cadPct(o.valor)}); if (!p) return T(p === null ? 'cad.todo_falta' : 'cad.sinbuscar');
  return T('cad.nodo.pais', {pais: T('cad.pais.' + p.pais), v: p.hasta ? T('cad.peso.rango', {min: F.int(p.valor), max: cadPct(p.hasta)}) : cadPct(p.valor), ano: !p.ano ? (p.hasta ? T('cad.nodo.cifras') : largo ? p.cuando[dash.idioma] : T('cad.nodo.sinano')) : p.hasta && p.anoHasta !== p.ano ? p.ano + '–' + String(p.anoHasta).slice(2) : p.ano});
}
const cadGravado = (n) => (n.comercio || []).some((x) => x.efecto === 'vigente');
const cadViejo = (f) => { const d = new Date(f); d.setUTCMonth(d.getUTCMonth() + CAD_MESES); return Date.now() > d; };
const cadSello = () => { const s = pon('span', 'p27-cad-sello'); s.dataset.expl = 'expl.cad.medida'; s.setAttribute('aria-hidden', 'true'); d3.select(s).append('svg').attr('viewBox', '0 0 24 24').append('path').attr('d', 'M5 21V5M19 21V5M2 8h20v6H2zM9 8l-3 6M15 8l-3 6M21 8l-3 6'); return s; }; // una barrera de aduana
const cadMedio = (p) => p.valor ?? (p.max == null ? p.min : (p.min + p.max) / 2); // para el grosor
const cadRango = (p, largo) => (p.max == null ? T('cad.peso.masde', {v: cadPct(p.min)}) : T(largo ? 'cad.peso.entre' : 'cad.peso.rango', {min: largo ? cadPct(p.min) : F.int(p.min), max: cadPct(p.max)}));
const cadPeso = (p) => (p.valor == null ? cadRango(p) : cadPct(p.valor));
const cadFaltan = (v) => (v.dep ? ' · ' + T('cad.depende') : '') + (v.faltan ? ' · ' + (v.faltan === 1 ? T('cad.faltan.1') : T('cad.faltan.varios', {n: v.faltan})) : '');
const cadCuenta = (v) => (v.faltan === 3 ? T('cad.todo_falta') : T('cad.cuenta', {si: v.si}) + cadFaltan(v));
const cadQue = (r) => (r === null ? 'nada' : r === 'depende' ? r : r ? 'si' : 'no');
const cadMarca = (r) => { const s = pon('span', 'p27-cad-m p27-cad-m-' + cadQue(r), {nada: '?', depende: '±', si: '✓', no: '–'}[cadQue(r)]); s.setAttribute('aria-hidden', 'true'); return s; };
dash.draw('cad-nombre', (el) => { const c = cadena(); el.textContent = T('cad.fecha', {nombre: c[dash.idioma].nombre, fecha: F.date(c.fecha)}); });
// Una tarjeta por cadena, en el orden de data/cadenas.json: icono, eslabones y los que más respuestas «sí» tienen. Con empate salen todos hasta `CAD_EMPATE`, y después cuántos más hay.
const CAD_EMPATE = 3;
function cadEstrechos(c) { const ns = c.nodos.filter(cadPregunta).map((n) => ({n: n, v: cadNivel(n)})), tope = d3.max(ns, (x) => x.v.si); return {tope: tope, ns: tope ? ns.filter((x) => x.v.si === tope) : [], faltan: d3.sum(ns, (x) => x.v.faltan), total: ns.length * 3}; }
// Cuántos eslabones tiene una cadena y cuáles son los más estrechos: en su tarjeta o, con la lista en columna, bajo el nombre de la elegida.
function cadFicha(c) {
  const e = cadEstrechos(c), nombres = e.ns.slice(0, CAD_EMPATE).map((x) => x.n[dash.idioma].nombre).join(', '), mas = e.ns.length - CAD_EMPATE;
  return [pon('span', 'p27-cad-tar-n', T('cad.tar.eslabones', {n: c.nodos.filter((n) => n.capa).length})),
    pon('span', 'p27-cad-tar-e', !e.tope ? T('cad.tar.nada') : T(e.ns.length > 1 ? 'cad.tar.estrechos' : 'cad.tar.estrecho', {nombres: nombres + (mas > 0 ? ' ' + T('cad.tar.mas', {n: mas}) : '')})),
    ...(e.tope ? [pon('span', 'p27-cad-tar-n', T('cad.tar.si.' + (e.tope > 1 ? 'varios' : '1'), {si: e.tope}))] : [])];
}
dash.draw('cad-ficha', (el) => { el.replaceChildren(...cadFicha(cadena()).flatMap((x, i) => (i ? [' · ', x] : [x]))); });
dash.draw('cad-cual', (el) => {
  const l = dash.idioma;
  el.replaceChildren(...cadenas().map((c) => {
    const b = pon('button', 'p27-segb p27-cad-tarjeta'), e = cadEstrechos(c), tit = pon('span', 'p27-cad-tar-t');
    b.type = 'button'; b.dataset.cadCual = c.id; dash.marca(b, c.id === state.cad.cadena);
    tit.append(icono(c), pon('b', '', c[l].nombre));
    // Cuántas respuestas tienen dato: siempre la cifra, y la barra solo la repite.
    const datos = pon('span', 'p27-cad-tar-d'), barra = pon('span', 'p27-cad-tar-b'), lleno = pon('span'); lleno.style.width = 100 * (e.total - e.faltan) / e.total + '%'; barra.setAttribute('aria-hidden', 'true'); barra.append(lleno);
    datos.append(pon('b', '', T('cad.tar.datos', {n: e.total - e.faltan, total: e.total})), barra);
    b.append(tit, datos, ...cadFicha(c));
    return b;
  }));
});
dash.draw('cad-resumen', (el) => { const r = cadena().resumen; el.hidden = !r; el.textContent = r ? r[dash.idioma] : ''; });
// Qué tiene que ver esta cadena con las demás, según los datos: eslabones que son el mismo (`de`) y eslabones que son una cadena entera (`cadena`).
const cadOrigen = (c, n) => (n.de || c.id) + '/' + n.id;
const cadComparten = (c, n) => cadenas().filter((o) => o.id !== c.id && o.nodos.some((x) => cadOrigen(o, x) === cadOrigen(c, n)));
function cadBoton(id, nodo) { const b = pon('button', 'p27-segb', cadenas().find((c) => c.id === id)[dash.idioma].nombre); b.type = 'button'; b.dataset.cadA = id + '/' + (nodo || ''); return b; }
dash.draw('cad-enlaces', (el) => {
  const c = cadena(), l = dash.idioma, filas = [], fila = (clave, xs) => { if (!xs.length) return; const ul = pon('ul'); ul.append(...xs.map(([id, ns]) => { const li = pon('li'); li.append(cadBoton(id), ' ', ns.map((n) => n[l].nombre).join(', ')); return li; })); filas.push(pon('b', '', T(clave)), ul); };
  const con = (ns) => ns.filter((x) => x[1].length), otras = cadenas().filter((o) => o.id !== c.id);
  if (c.frente) { const p = pon('p', 'p27-cad-frente'); p.append(pon('b', '', T('cad.frente')), ' ', cadBoton(c.frente.id), ' ', c.frente[l]); filas.push(p); } // dos cadenas que se confunden
  fila('cad.enl.dependen', con(otras.map((o) => [o.id, o.nodos.filter((n) => n.cadena === c.id)])));
  fila('cad.enl.usa', con(otras.map((o) => [o.id, c.nodos.filter((n) => n.cadena === o.id)])));
  fila('cad.enl.comparte', con(otras.map((o) => [o.id, c.nodos.filter((n) => cadComparten(c, n).includes(o))])));
  el.hidden = !filas.length; el.replaceChildren(...filas);
});
// Lo que comparten varias cadenas, por temas (`tema` en cada eslabón). El orden es siempre este: no se ordenan por riesgo. Un tema que solo está en una cadena no sale.
const CAD_TEMAS = ['cobre', 'tierras', 'chips', 'red', 'baterias', 'frio', 'galio', 'vapor'];
dash.draw('cad-temas', (el) => {
  const l = dash.idioma, veces = d3.rollup(cadenas().flatMap((c) => c.nodos.map((n) => cadOrigen(c, n))), (v) => v.length, (x) => x);
  el.replaceChildren(...CAD_TEMAS.flatMap((t) => {
    const filas = cadenas().map((c) => ({c: c, ns: c.nodos.filter((n) => n.tema === t)})).filter((f) => f.ns.length); if (filas.length < 2) return [];
    const d = pon('article', 'p27-cad-tema'), ul = pon('ul'), ns = filas.flatMap((f) => f.ns).filter(cadPregunta), tope = d3.max(ns, (n) => cadNivel(n).si) || 0;
    const nombres = [...new Set(ns.filter((n) => cadNivel(n).si === tope).map((n) => n[l].nombre))], mas = nombres.length - CAD_EMPATE;
    ul.append(...filas.map((f) => { const li = pon('li'); li.append(cadBoton(f.c.id, f.ns[0].id), ' '); f.ns.forEach((n, i) => li.append(i ? ', ' : '', pon(veces.get(cadOrigen(f.c, n)) > 1 ? 'b' : 'span', '', n[l].nombre))); return li; }));
    d.append(pon('h4', '', T('cad.tema.' + t)), pon('p', 'p27-k', T('cad.tema.cadenas', {n: filas.length})), pon('p', '', T('cad.tema.' + t + '.que')),
      pon('p', '', !tope ? T('cad.tar.nada') : T(nombres.length > 1 ? 'cad.tar.estrechos' : 'cad.tar.estrecho', {nombres: nombres.slice(0, CAD_EMPATE).join(', ') + (mas > 0 ? ' ' + T('cad.tar.mas', {n: mas}) : '')}) + ' ' + T('cad.tar.si.' + (tope > 1 ? 'varios' : '1'), {si: tope})), ul);
    return [d];
  }));
});
// A qué activos del catálogo toca la cadena (`activos`), en el orden del catálogo. Si no hay ninguno, se dice.
dash.draw('cad-activos', (el) => {
  const suyos = dash.data('activos').data.filter((a) => cadena().activos.includes(a.id));
  el.replaceChildren(...(suyos.length ? [pon('b', '', T('cad.activos')), ...suyos.map((a) => { const b = pon('button', 'p27-segb'); b.type = 'button'; b.dataset.cadActivo = a.id; b.append(icono(a), a.nombre); return b; }), pon('span', 'p27-k', T('cad.activos.nota'))] : [pon('span', 'p27-k', T('cad.activos.no'))]));
});
dash.draw('cad-vista', () => { document.querySelectorAll('[data-cad-vista]').forEach((b) => dash.marca(b, b.dataset.cadVista === state.cad.vista)); });
dash.draw('cad-ayuda', (el) => { el.textContent = T('cad.ayuda.' + state.cad.vista); });
// `aviso` vale para toda la cadena y se ve en todas las vistas; `aviso_coste`, solo en la del coste.
dash.draw('cad-ojo', (el) => { const c = cadena(), a = [c.aviso, state.cad.vista === 'coste' && c.aviso_coste].filter(Boolean); el.hidden = !a.length; el.textContent = a.map((x) => x[dash.idioma]).join(' '); });
dash.draw('cad-leyenda', (el) => {
  const li = (muestra, texto) => { const x = pon('li'); x.append(muestra, texto); return x; }, vista = state.cad.vista, paises = [...new Set(cadena().nodos.map((n) => cadPais(n)?.pais).filter(Boolean))];
  el.replaceChildren(...(vista === 'estrechez' ? [li(cadMarca(true), T('cad.ley.si')), li(cadMarca(false), T('cad.ley.no')), li(cadMarca(null), T('cad.ley.nada')), ...(cadena().nodos.some((n) => cadNivel(n).dep) ? [li(cadMarca('depende'), T('cad.ley.depende'))] : []), ...[0, 1, 2, 3, 'nada'].map((k) => li(pon('span', 'p27-cad-c p27-cad-n-' + k), T('cad.nivel.' + k)))] : []),
    ...(vista === 'fabrica' ? [...paises.map((p) => li(pon('span', 'p27-cad-c p27-cad-p-' + p), T('cad.pais.' + p))), li(pon('span', 'p27-cad-c p27-cad-p-nada'), T('cad.ley.gris'))] : []),
    conFoco(li(cadSello(), T('cad.com.marca')), 'expl.cad.medida'), pon('li', 'p27-k', T('cad.com.marca.no')));
});
dash.draw('cad', (el) => {
  const w = el.clientWidth; if (!w) return;
  const c = cadena(), l = dash.idioma, porId = new Map(c.nodos.map((n) => [n.id, n])), hijos = (id) => c.nodos.filter((n) => n.padres[0]?.id === id), coste = state.cad.vista === 'coste', fabrica = state.cad.vista === 'fabrica', ancho = w >= Math.max(860, 172 * (1 + d3.max(c.nodos, (n) => n.capa)));
  const foco = el.contains(document.activeElement) ? document.activeElement.dataset.cadNodo : null, llena = !!el.closest('.p27-llena');
  const pos = new Map(), capas = 1 + d3.max(c.nodos, (n) => n.capa), svg = d3.create('svg').attr('class', 'p27-cad-l').attr('aria-hidden', 'true');
  let alto;
  if (ancho) { // en columnas: cada hoja ocupa una fila y cada eslabón queda centrado con los que cuelgan de él
    const hojas = c.nodos.filter((n) => !hijos(n.id).length).length, hueco = capas > 5 ? 34 : 58, wn = (w - hueco * (capas - 1)) / capas, hn = wn < 170 ? 88 : wn < 195 ? 72 : 56 /* en una caja estrecha los textos ocupan más líneas */, fila = llena ? Math.max(hn + 10, Math.min(84, (window.innerHeight - 260) / hojas)) : hn + 10; let k = 0;
    const coloca = (n) => { const hs = hijos(n.id).map(coloca), y = hs.length ? (hs[0] + hs[hs.length - 1]) / 2 : fila * (k++ + 0.5); pos.set(n.id, {x: n.capa * (wn + hueco), y: y, w: wn, h: hn}); return y; };
    coloca(c.nodos[0]); alto = hojas * fila;
  } else { // en el móvil, una lista de arriba abajo, con sangría
    const paso = 24, hn = w - paso * (capas - 1) < 200 ? 72 : 54, fila = hn + 10; let k = 0;
    const coloca = (n) => { pos.set(n.id, {x: n.capa * paso, y: fila * (k++ + 0.5), w: w - n.capa * paso, h: hn}); hijos(n.id).forEach(coloca); };
    coloca(c.nodos[0]); alto = k * fila;
  }
  const escala = ancho ? 0.36 : 0.2, grosor = (p) => (p.peso ? Math.max(2, cadMedio(p.peso) * escala) : 1.5);
  c.nodos.forEach((padre) => {
    const a = pos.get(padre.id), suyos = c.nodos.flatMap((n) => n.padres.filter((p) => p.id === padre.id).map((p) => ({n: n, p: p, g: grosor(p)}))).filter((x) => (ancho ? !x.n.padres.some((q) => porId.get(q.id).padres.some((z) => z.id === padre.id)) : x.n.padres[0] === x.p)).sort((x, y) => pos.get(x.n.id).y - pos.get(y.n.id).y);
    let sale = a.y - d3.sum(suyos, (x) => x.g + 1) / 2;
    if (!ancho && suyos.length) svg.append('path').attr('class', 'p27-cad-tronco').attr('d', `M${a.x + 9},${a.y + a.h / 2}V${pos.get(suyos[suyos.length - 1].n.id).y}`);
    suyos.forEach((x) => {
      const b = pos.get(x.n.id), y0 = sale + x.g / 2, x0 = a.x + a.w, mx = (x0 + b.x) / 2; sale += x.g + 1;
      svg.append('path').attr('class', 'p27-cad-e' + (x.p.peso ? '' : ' p27-cad-sin') + ([x.n.id, padre.id].includes(state.cad.nodo) ? ' p27-cad-suya' : '')).attr('d', ancho ? `M${x0},${y0}C${mx},${y0} ${mx},${b.y} ${b.x},${b.y}` : `M${a.x + 9},${b.y}H${b.x}`).style('stroke-width', x.g);
    });
  });
  // En columnas no se dibuja la línea que ya pasa por otro eslabón (actuador, motor, imán): se cruzaría por detrás de las cajas. El detalle sí lo dice.
  const cajas = c.nodos.map((n) => {
    const p = pos.get(n.id), v = cadNivel(n), pais = cadPais(n), paisTxt = cadPaisTxt(n), b = pon('button', 'p27-cad-n' + (coste || !cadPregunta(n) ? ' p27-cad-n-libre' : fabrica ? (pais ? ' p27-cad-p-' + pais.pais : ' p27-cad-p-nada') : ' p27-cad-n-' + cadClase(v) + (v.faltan || v.dep ? ' p27-cad-n-falta' : ''))), primero = n.padres[0], pesoTxt = !primero ? T('cad.producto') : primero.peso ? cadPeso(primero.peso) : T('cad.sinpeso.' + primero.motivo);
    b.type = 'button'; b.dataset.cadNodo = n.id; dash.marca(b, n.id === state.cad.nodo); b.setAttribute('aria-controls', 'cad-det');
    Object.assign(b.style, {left: p.x + 'px', top: p.y - p.h / 2 + 'px', width: p.w + 'px', height: p.h + 'px'});
    const d = pon('span', 'p27-cad-d'); b.append(pon('span', 'p27-cad-t', n[l].nombre), d);
    if (!coste && n.grupo) d.append(T('cad.grupo')); else if (coste || !n.capa) d.append(primero && primero.peso ? pon('b', '', pesoTxt) : pesoTxt); else if (fabrica) { d.classList.add('p27-cad-d-pais'); d.append(paisTxt); } else d.append(...v.r.map(cadMarca), ' ' + (v.faltan === 3 ? T('cad.todo_falta') : T(ancho && p.w < 200 ? 'cad.nodo.0' : v.dep && !v.faltan ? 'cad.nodo.depende' : 'cad.nodo.' + v.faltan, {si: v.si})));
    b.setAttribute('aria-label', n[l].nombre + '. ' + (!primero ? pesoTxt : coste ? T('cad.det.peso') + ': ' + (primero.peso ? T('cad.det.peso.de', {peso: pesoTxt, nombre: porId.get(primero.id)[l].nombre}) : pesoTxt) : n.grupo ? T('cad.grupo') : fabrica ? T('cad.vista.fabrica') + ': ' + cadPaisTxt(n, true) : T('cad.det.riesgo') + ': ' + cadCuenta(v)) + (cadGravado(n) ? '. ' + T('cad.com.marca') : ''));
    if (cadGravado(n)) b.append(cadSello());
    return b;
  });
  svg.attr('width', w).attr('height', alto); el.classList.toggle('p27-cad-coste', coste); el.style.height = alto + 'px'; el.replaceChildren(svg.node(), ...cajas);
  if (foco) el.querySelector('[data-cad-nodo="' + foco + '"]')?.focus({preventScroll: true});
});
// Una cifra con su fuente, su fecha y cómo de comprobable es.
const conFoco = (x, clave) => { x.dataset.expl = clave; x.tabIndex = 0; if (x.tagName !== 'LI') x.setAttribute('role', 'note'); return x; };
const cadEstado = (e) => conFoco(pon('span', 'p27-chip' + (e === 'publica' || e === 'modelo' ? '' : ' p27-cad-ojo'), T('cad.estado.' + e)), 'expl.estado.' + e);
dash.draw('cad-estados', (el) => { el.replaceChildren(...['publica', 'modelo', 'empresa', 'copia', 'privada', 'prensa', 'privada_prensa', 'proyeccion', 'registro', 'orientativa', 'mck_estimacion', 'mck_proyeccion', 'mck_encuesta'].map((e) => pon('li', '', T('cad.estados.una', {marca: T('cad.estado.' + e), que: T('expl.estado.' + e)})))); });
const cadFuente = (id, calculado) => { const f = cadena().fuentes[id]; return conFuente(f, f[dash.idioma], calculado); };
function conFuente(f, nombre, calculado) {
  const p = pon('p', 'p27-k p27-cad-f'); conEnlaces(p, T(f.consulta ? 'cad.fuente.consulta' : 'cad.fuente', {fecha: F.date(f.fecha)}), [enlaceA(f.url, nombre)]);
  p.append(' ', cadEstado(f.estado)); if (calculado) p.append(' ', pon('span', 'p27-chip', T('cad.calculado')));
  return p;
}
// «La cadena de la IA en cifras» (A fondo): lo que hizo cada activo, con su periodo y su moneda, y las cifras de cada eslabón, con su fuente.
const anoDia = (f) => (f.length > 7 ? F.date(f) : T('ano.mes', {m: L().meses[f.slice(5) - 1], a: f.slice(0, 4)})), anoPeriodo = (r) => T('ano.periodo', {desde: anoDia(r.desde), hasta: anoDia(r.hasta)});
const conCifra = (r, titulo, ...textos) => { const li = pon('li'); li.append(pon('b', '', titulo), ...textos.map((t) => pon('p', '', t)), conFuente(r, r.fuente)); return li; };
const deMas = (d) => d.slice().sort((a, b) => b.cambio - a.cambio);
dash.draw('c-2026', (el) => {
  const d = listo(el, ['ano2026']); if (!d) return;
  barras(el, deMas(d[0]).map((r) => ({label: r.activo, values: [{v: r.cambio, color: r.cambio < 0 ? 'var(--cds-chart-status-critical)' : C(0), name: T('ano.variacion')}], note: anoPeriodo(r) + ' · ' + r.moneda})), {fmt: F.spct, aria: T('ano.aria')});
});
dash.draw('ano-fuentes', (el) => { const d = listo(el, ['ano2026']); if (d) el.replaceChildren(...deMas(d[0]).map((r) => { const li = pon('li'), de = pon('details', 'p27-more p27-leer'); de.append(pon('summary', '', T('ano.detalle')), pon('p', '', anoPeriodo(r) + '. ' + r.moneda + '.'), pon('p', '', r.mide + '.'), conFuente(r, r.fuente), calculoDe(r.id)); li.append(pon('b', '', r.activo + ': ' + F.spct(r.cambio)), de); return li; })); });
dash.draw('cifrasia', (el) => { const d = listo(el, ['cifrasia']); if (d) el.replaceChildren(...d[0].map((r) => conCifra(r, r.eslabon, r.dato))); });
// Las fichas de un eslabón: quién lo fabrica, qué medidas comerciales le afectan y qué se sabe de su precio.
const cadDatos = (xs) => xs.flatMap((x) => [pon('p', '', x[dash.idioma]), ...[].concat(x.fuente).map((f) => cadFuente(f, x.calculado))]);
const cadCuotas = (p) => (p.medidas || [p]).map((m) => ({...m, [dash.idioma]: m[dash.idioma] + (m.ambito === 'origen' ? ' ' + T('cad.ambito.origen') : '')}));
const cadSinBuscar = () => pon('p', 'p27-k', T('cad.sinbuscar.largo'));
function cadReparto(r, nombre, cuando) {
  const ul = pon('ul', 'p27-cad-rep'), fila = (texto, valor, resto) => { const li = pon('li', resto ? 'p27-cad-resto' : ''), b = pon('span', 'p27-cad-barra'); b.style.setProperty('--v', valor + '%'); b.setAttribute('aria-hidden', 'true'); li.append(pon('span', '', texto), pon('b', '', cadPct1(valor)), b); ul.append(li); };
  r.reparto.forEach((x) => fila(nombre(x), x.valor)); if (r.resto) fila(T(r.medida === 'orientativa' ? 'cad.fab.resto.fuente' : 'cad.fab.resto'), r.resto, true);
  return [pon('p', 'p27-k', T('cad.medida.' + r.medida, {cuando: cuando})), ul, ...cadDatos([r, ...(r.notas || [])])];
}
function cadFabrica(n) {
  const f = n.fabrica, l = dash.idioma, suyo = (ambito) => (n.primero && cadCuotas(n.primero)[0].ambito === ambito ? cadDatos(cadCuotas(n.primero)) : [cadSinBuscar()]), s = [pon('h6', '', T('cad.fab.empresas'))];
  if (!f) return [...s, ...suyo('empresa'), pon('h6', '', T('cad.fab.paises')), ...suyo('pais')];
  if (f.empresas) s.push(...cadReparto(f.empresas, (x) => x.nombre, f.empresas.periodo[l])); else if (n.primero && cadCuotas(n.primero)[0].ambito === 'empresa') s.push(...suyo('empresa')); else if (!f.origen) s.push(f.empresas === null ? pon('p', '', T('cad.fab.sinempresas')) : cadSinBuscar());
  if (f.origen) s.push(...cadDatos([{...f.origen, [l]: f.origen[l] + ' ' + T('cad.ambito.origen')}]));
  s.push(pon('h6', '', T('cad.fab.paises')));
  if (f.paises) return [...s, ...[].concat(f.paises).flatMap((p) => cadReparto(p, (x) => T('cad.pais.' + x.pais), p.ano || p.cuando[l]))];
  if (!f.sitios) return [...s, pon('p', '', T('cad.fab.nada'))];
  const ul = pon('ul', 'p27-cad-sitios');
  f.sitios.forEach((x) => { const li = pon('li'), p = pon('p'); p.append(pon('b', '', T('cad.pais.' + x.pais)), ' '); if (x.previsto) p.append(pon('span', 'p27-chip', T('cad.fab.previsto')), ' '); p.append(x[l]); li.append(p, cadFuente(x.fuente)); ul.append(li); });
  return [...s, pon('p', '', T('cad.fab.sinpaises')), ul];
}
function cadComercio(n) {
  if (!n.comercio) return [cadSinBuscar()]; if (!n.comercio.length) return [pon('p', '', T('cad.com.nada'))];
  const ul = pon('ul', 'p27-cad-sitios');
  n.comercio.forEach((x) => {
    const li = pon('li', 'p27-cad-com-' + x.efecto), p = pon('p'), k = pon('p', 'p27-k', T('cad.com.revisado', {fecha: F.date(x.revisado)}));
    if (x.efecto === 'vigente') p.append(cadSello(), ' '); p.append(pon('span', 'p27-chip' + (x.efecto === 'confirmar' ? ' p27-cad-ojo' : ''), T('cad.com.' + x.efecto)), ' ', x[dash.idioma]);
    if (cadViejo(x.revisado)) k.append(' ', pon('span', 'p27-chip p27-cad-ojo', T('cad.com.anticuado')));
    li.append(p, ...x.fuente.map((f) => cadFuente(f)), k); ul.append(li);
  });
  return [ul];
}
function cadPrecio(n) {
  const p = n.precio, l = dash.idioma; if (!p) return [cadSinBuscar()]; if (p.sin) { const x = pon('p'); x.append(pon('b', '', T('cad.r.nada') + '.'), ' ', p.sin[l]); return [x]; } if (p.sueltos) return cadDatos(p.sueltos);
  const t = p.tienda, mes = (f) => T('graf.mes', {m: L().meses[f.slice(5) - 1], a: f.slice(0, 4)}), tabla = pon('table', 'p27-cad-precio'), cab = pon('tr'), th = (texto, ambito) => { const x = pon('th', '', texto); x.scope = ambito; return x; };
  cab.append(th(T('cad.precio.producto'), 'col'), ...t.fechas.map((f) => th(mes(f), 'col'))); const cabeza = pon('thead'), cuerpo = pon('tbody'); cabeza.append(cab);
  t.filas.forEach((r) => { const tr = pon('tr'); tr.append(th(r[l], 'row'), ...r.valores.map((v) => pon('td', '', F.spct0(v)))); cuerpo.append(tr); }); tabla.append(cabeza, cuerpo);
  return [pon('p', '', t.base[l]), tabla, ...t.fuentes.map((f) => cadFuente(f)), ...cadDatos([p.contrato])];
}
// «Empresas que cotizan» (data/cotizadas.json, que se carga al abrir el apartado). El peso sale del porcentaje de sus cuentas y de dos límites fijos, explicados en el README y en la página.
const COT_CASI = 75, COT_PARTE = 20, COT_MESES = 12;
// «Sin comprobar» (`sin`): no se ha encontrado el dato en sus cuentas. «No lo desglosa»: se han leído y no lo dicen.
// `base`: el porcentaje se calcula sobre otra cosa que no es el total de ingresos; se dice al lado y no lleva etiqueta, para no comparar lo que no es comparable.
// Si sus cuentas solo dan un segmento más amplio que el eslabón (`amplio`), ese porcentaje es un techo: por debajo del 20 % la actividad es pequeña seguro; por encima no se sabe.
// scripts/idiomas.mjs lee de aquí esta función.
function cotPeso(x, casi, parte) { return x.sin ? 'sin' : x.base ? 'base' : x.pct == null || (x.amplio && x.pct >= parte) ? 'nada' : x.pct >= casi ? 'casi' : x.pct >= parte ? 'parte' : 'poco'; }
const cotViejo = (f) => { const d = new Date(f); d.setUTCMonth(d.getUTCMonth() + COT_MESES); return Date.now() > d; };
let _cotAbierto = false; // al pasar de un eslabón a otro, el apartado sigue como estaba
function cotCuerpo(d, clave) {
  const l = dash.idioma, e = d.eslabones[clave]; if (!e) return [cadSinBuscar()];
  const s = [pon('p', 'p27-cot-aviso', T('cad.cot.aviso'))], cita = (x) => { const p = pon('p', 'p27-k p27-cad-f'); conEnlaces(p, T(x.leida ? 'cad.cot.fuente.leida' : 'cad.fuente', {fecha: F.date(x.fecha)}), [enlaceA(x.url, x[l])]); return p; };
  if (!e.lista.length) s.push(pon('p', '', e.ninguna[l]));
  else {
    // «Selección con fuente débil» (`debil`): su motivo sale al dejar pulsado y está escrito abajo, en «Por qué están estas».
    if (e.debil) { const p = pon('p'), m = conFoco(pon('span', 'p27-chip p27-cad-ojo p27-cot-debil', T('cad.cot.debil')), 'cad.cot.debil.que'); m.dataset.explTexto = e.debil[l]; p.append(m); s.push(p); }
    if (e.lista.length > 1) s.push(pon('p', 'p27-k', T('cad.cot.orden.' + e.orden)));
    const ul = pon('ul', 'p27-cot');
    e.lista.forEach((x) => {
      const m = d.empresas[x.id], li = pon('li'), cab = pon('p', 'p27-cot-cab'), peso = cotPeso(x, COT_CASI, COT_PARTE), por = pon('p', 'p27-cot-peso'), que = pon('p'), sin = peso === 'nada' || peso === 'sin', seg = {segmento: x.segmento?.[l], periodo: x.periodo[l]};
      cab.append(pon('b', '', m.nombre), ' ', pon('span', 'p27-k', T('cad.pais.' + m.pais) + ' · ' + m.bolsa + ': '), enlaceA(m.url, m.simbolo));
      // Primero la cifra y después la etiqueta; sin dato de este eslabón, en gris y sin cifra.
      if (sin) por.append(pon('span', 'p27-k', T('cad.cot.peso.' + peso) + (x.cerca ? ' · ' + x.periodo[l] : ''))); else por.append(pon('b', '', x.base ? F.pct(x.pct) + ' ' + x.base[l] : x.amplio ? T('cad.cot.tope', {pct: F.pct(x.pct)}) : F.pct(x.pct)), (x.cerca ? ' ' + x.periodo[l] : '') + ' · ' + T('cad.cot.peso.' + peso)); // `cerca`: cifra de menos de un año o de 2024 o antes
      que.textContent = T('cad.cot.' + (x.sin ? 'sincomprobar' : x.pct == null ? 'sin' : x.amplio ? 'amplio' : 'pct'), seg); if (x.nota) que.textContent += ' ' + x.nota[l]; if (sin) que.className = 'p27-k';
      li.append(cab, pon('p', '', x[l])); if (x.cuota) li.append(pon('p', '', x.cuota[l])); li.append(por, que, conFuenteCot(x));
      const otros = cotOtros(d, x.id, clave);
      if (otros.length) { const seg = pon('div', 'p27-seg'); seg.append(pon('span', 'p27-k', T('cad.cot.otros')), ...otros); li.append(seg); }
      ul.append(li);
    });
    s.push(ul); if (e.mas) { const p = pon('p', '', T('cad.cot.mas')); if (e.mas[l]) p.append(' ' + e.mas[l] + ' ', enlaceA(e.mas.url, T('cad.cot.fuente'))); s.push(p); } if (e.falta) s.push(pon('p', '', e.falta[l]));
  }
  if (e.fuera.length) { const ul = pon('ul', 'p27-cad-sitios'); e.fuera.forEach((x) => { const li = pon('li'), p = pon('p'); p.append(pon('b', '', x.nombre + ': '), x[l] + '. ', enlaceA(x.url, T('cad.cot.fuente'))); li.append(p); ul.append(li); }); s.push(pon('h6', '', T('cad.cot.fuera')), ul); }
  if (e.criterio.length) s.push(pon('h6', '', T(e.lista.length ? 'cad.cot.criterio' : 'cad.cot.criterio.no')), pon('p', 'p27-k', T('cad.cot.criterio.que')), ...(e.debil ? [pon('p', '', T('cad.cot.debil.motivo', {motivo: e.debil[l]}))] : []), ...e.criterio.map(cita));
  s.push(pon('p', 'p27-k', T('cad.cot.umbrales', {casi: COT_CASI, parte: COT_PARTE})));
  const k = pon('p', 'p27-k', T('cad.com.revisado', {fecha: F.date(e.revisado)})); if (cotViejo(e.revisado)) k.append(' ', pon('span', 'p27-chip p27-cad-ojo', T('mercado.antiguo'))); s.push(k);
  return s;
}
// `medio`: las cuentas se han leído en un medio, porque la web de la empresa no deja abrirlas.
const conFuenteCot = (x) => { const p = pon('p', 'p27-k p27-cad-f'); conEnlaces(p, T(x.leida ? 'cad.cot.cuentas.leidas' : 'cad.cot.cuentas', {fecha: F.date(x.fecha)}), [enlaceA(x.url, T(x.medio ? 'cad.cot.cuentas.medio' : 'cad.cot.cuentas.que'))]); return p; };
// Los demás eslabones donde sale la misma empresa: en la cadena abierta si también están ahí y, si no, en la suya, con su nombre.
function cotOtros(d, id, clave) {
  const c = cadena(), l = dash.idioma;
  return Object.entries(d.eslabones).filter(([k, e]) => k !== clave && e.lista.some((x) => x.id === id)).map(([k]) => {
    const [o, nodo] = k.split('/'), aqui = c.nodos.find((n) => n.id === nodo && (n.de || c.id) === o), de = aqui ? c : cadenas().find((x) => x.id === o), b = cadBoton(de.id, nodo);
    b.textContent = de.nodos.find((n) => n.id === nodo)[l].nombre + (aqui ? '' : ' (' + de[l].nombre + ')'); return b;
  });
}
function cadCotizan(c, n) {
  const caja = pon('details', 'p27-cad-ficha p27-cad-cot'), cuerpo = pon('div'), pinta = () => {
    _cotAbierto = caja.open; if (!caja.open || caja.dataset.listo) return;
    const idioma = dash.idioma; cuerpo.replaceChildren(pon('p', 'p27-k', T('cad.cot.cargando')));
    dash.trae('cotizadas').then((d) => { if (idioma !== dash.idioma) return; caja.dataset.listo = '1'; cuerpo.replaceChildren(...cotCuerpo(d, (n.de || c.id) + '/' + n.id)); }).catch((e) => { console.warn(e); cuerpo.replaceChildren(pon('p', '', T('cad.cot.error'))); });
  };
  caja.append(pon('summary', '', T('cad.ficha.cotizan')), cuerpo); caja.addEventListener('toggle', pinta); caja.open = _cotAbierto;
  return caja;
}
dash.draw('cad-det', (el) => {
  const c = cadena(), l = dash.idioma, porId = new Map(c.nodos.map((x) => [x.id, x])), n = porId.get(state.cad.nodo), v = cadNivel(n); let s = [pon('h4', '', n[l].nombre), pon('p', '', n[l].que)];
  const enlaces = (clave, ns) => { s.push(pon('h5', '', T(clave))); if (!ns.length) { s.push(pon('p', 'p27-k', T('cad.det.nada'))); return; } const d = pon('div', 'p27-seg'); ns.forEach((x) => { const b = pon('button', 'p27-segb', x[l].nombre); b.type = 'button'; b.dataset.cadIr = x.id; d.append(b); }); s.push(d); };
  const todo = s, consumo = [], fichas = pon('div', 'p27-cad-fichas'), ficha = (clave, xs) => { const f = pon('section', 'p27-cad-ficha'); f.append(pon('h5', '', T(clave)), ...xs); fichas.append(f); };
  if (n.capa) {
    s = []; s.push(pon('h6', '', T('cad.det.peso')));
    n.padres.forEach((p) => {
      const nombre = porId.get(p.id)[l].nombre;
      if (!p.peso) { const t = pon('p'); t.append(pon('b', '', T('cad.det.sobre', {nombre: nombre})), ' ', T('cad.sinpeso.largo.' + p.motivo)); s.push(t); return; }
      const t = pon('p'); t.append(pon('b', '', T('cad.det.peso.de', {peso: cadPeso(p.peso), nombre: nombre})), p.peso.valor == null || p.peso.min == null ? '. ' : ' (' + cadRango(p.peso, true) + '). ', p.peso[l]); s.push(t, cadFuente(p.peso.fuente, p.peso.calculado));
    });
    if (n.grupo) s.push(pon('h6', '', T('cad.det.riesgo')), pon('p', '', T('cad.grupo.largo')));
    const tit = pon('h6', '', T('cad.det.riesgo') + ': '); tit.append(pon('span', 'p27-cad-niv p27-cad-n-' + cadClase(v), T('cad.nivel.' + cadClase(v)))); if (v.faltan < 3) tit.append(cadFaltan(v));
    const ol = pon('ol', 'p27-cad-q');
    CAD_PREGUNTAS.forEach((q, i) => {
      const li = pon('li'), x = n[q], p = pon('p'), r = v.r[i], varias = x && x.medidas, propia = x && !varias && c.fuentes[x.fuente].estado === 'empresa';
      p.append(cadMarca(r), ' ', T('cad.q.' + q), ' ', pon('b', '', T('cad.r.' + (varias && r === null ? 'duda' : cadQue(r))) + (propia ? T('cad.r.empresa') : '') + '.'), ' ', x ? x[l] : T('cad.r.nada.largo'), x && x.ambito ? ' ' + T('cad.ambito.' + x.ambito) : '');
      li.append(p); if (varias) li.append(...cadDatos(cadCuotas(x))); else if (x) li.append(cadFuente(x.fuente, x.calculado)); ol.append(li);
    });
    if (!n.grupo) s.push(tit, ol);
    ficha('cad.ficha.coste', s); s = todo;
    if (n.consumo) consumo.push(pon('h5', '', T('cad.ficha.consumo')), ...cadDatos(n.consumo));
  } else s.push(pon('p', 'p27-k', T('cad.det.producto')));
  if (n.capa ? !n.grupo : n.fabrica) { ficha('cad.ficha.fabrica', cadFabrica(n)); ficha('cad.ficha.comercio', cadComercio(n)); ficha('cad.ficha.precio', cadPrecio(n)); }
  if (fichas.children.length) s.push(fichas); if (!n.grupo) s.push(cadCotizan(c, n)); s.push(...consumo);
  if (n.notas.length) { s.push(pon('h5', '', T('cad.det.notas'))); s.push(...cadDatos(n.notas)); }
  (n.tablas || []).forEach((id) => { const d = pon('div', 'p27-cad-ficha p27-cad-tb'); d.append(...tablaDe(id, 'h5')); s.push(d); });
  // Todas las fuentes que cita este eslabón, estén donde estén.
  const una = unaFuente([...[...cadCitas(n)].map((f) => c.fuentes[f][l]), ...(n.tablas || []).map((id) => dash.data('tablas').data.find((x) => x.id === id).casa)]); if (una) s.push(una);
  enlaces('cad.det.depende', c.nodos.filter((x) => x.padres.some((p) => p.id === n.id)));
  if (n.capa) enlaces('cad.det.dependen', n.padres.map((p) => porId.get(p.id)));
  const otras = (clave, xs) => { if (!xs.length) return; const d = pon('div', 'p27-seg'); d.append(...xs.map(([id, nodo]) => cadBoton(id, nodo))); s.push(pon('h5', '', T(clave)), d); };
  otras('cad.det.tambien', cadComparten(c, n).map((o) => [o.id, n.id])); otras('cad.det.entera', n.cadena ? [[n.cadena]] : []);
  el.replaceChildren(...s);
});
dash.draw('cad-faltan', (el) => { const ns = cadena().nodos.filter(cadPregunta), ps = cadena().nodos.flatMap((n) => n.padres).filter((p) => p.peso || ['dato', 'precio'].includes(p.motivo)); el.textContent = T('cad.faltan', {n: d3.sum(ns, (n) => cadNivel(n).faltan), total: ns.length * 3, p: ps.filter((p) => !p.peso).length, ptotal: ps.length}); });
dash.draw('cad-fuentes', (el) => { el.replaceChildren(...Object.keys(cadena().fuentes).map((id) => { const li = pon('li'); li.append(cadFuente(id)); return li; })); });
function cadElige(id) { state.cad.nodo = id; dash.draw('cad'); dash.draw('cad-det'); recuerda(); }
// Al elegir una cadena, su dibujo se acerca si queda por debajo de lo que se ve.
function cadAcerca() { const t = document.querySelector('#cad-pantalla .p27-graf-cab'); if (t.getBoundingClientRect().top > window.innerHeight * 0.6) t.scrollIntoView({block: 'start'}); }
document.getElementById('cadena-ir').addEventListener('click', (e) => { e.preventDefault(); if (state.cad.cadena !== 'centro_datos') cadCambia('centro_datos'); abre('cadenas'); document.getElementById('tab-cadenas').focus(); });
document.getElementById('cad-cual').addEventListener('click', (e) => { const b = e.target.closest('[data-cad-cual]'); if (!b || b.dataset.cadCual === state.cad.cadena) return; cadCambia(b.dataset.cadCual); CAD.forEach((n) => dash.draw(n)); document.querySelector('[data-cad-cual="' + state.cad.cadena + '"]').focus({preventScroll: true}); recuerda(); cadAcerca(); });
function cadLleva(e) { const b = e.target.closest('[data-cad-a]'); if (!b) return; const [id, nodo] = b.dataset.cadA.split('/'); cadCambia(id); if (nodo) state.cad.nodo = nodo; CAD.forEach((n) => dash.draw(n)); recuerda(); document.querySelector('[data-cad-cual="' + id + '"]').focus({preventScroll: true}); document.querySelector('#cad-pantalla .p27-graf-cab').scrollIntoView({block: 'start'}); }
// De la ficha de un activo a su cadena, y de la cadena a la ficha del activo, que se busca sin filtro para que esté a la vista.
['c-rango', 'constructor'].forEach((id) => { document.getElementById(id).addEventListener('click', (e) => { if (!e.target.closest('[data-cad-a]')) return; e.preventDefault(); abre('cadenas'); cadLleva(e); }); });
document.querySelector('[data-draw="cad-activos"]').addEventListener('click', (e) => { const b = e.target.closest('[data-cad-activo]'); if (!b) return; const id = b.dataset.cadActivo; state.filtro = ''; abre('plazo'); const f = document.querySelector('#c-rango [data-b="' + id + '"]'); f.querySelector('summary').focus({preventScroll: true}); f.scrollIntoView({block: 'center'}); });
['cad-pantalla', 'cad-relaciones'].forEach((id) => document.getElementById(id).addEventListener('click', cadLleva));
document.getElementById('cad-vista').addEventListener('click', (e) => { const b = e.target.closest('[data-cad-vista]'); if (!b) return; state.cad.vista = b.dataset.cadVista; CAD.forEach((n) => dash.draw(n)); recuerda(); });
document.getElementById('cad').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cad-nodo]'); if (!b) return; cadElige(b.dataset.cadNodo);
  // Si el detalle queda fuera de la vista, se acerca: entero en el móvil y, en pantallas anchas, lo justo para que se vea sin perder el dibujo.
  const det = document.getElementById('cad-det'), falta = det.getBoundingClientRect().top - window.innerHeight + 320;
  if (falta <= 0) return; if (window.innerWidth < 700) det.scrollIntoView({block: 'start'}); else (_llena ? _llena.caja : window).scrollBy(0, falta);
});
document.getElementById('cad-det').addEventListener('click', (e) => { const b = e.target.closest('[data-cad-ir]'); if (!b) return; cadElige(b.dataset.cadIr); document.querySelector('[data-cad-nodo="' + state.cad.nodo + '"]')?.focus({preventScroll: true}); });
// Con las flechas se recorre la cadena: izquierda, de qué cuelga; derecha, el primero que cuelga de él; arriba y abajo, el anterior y el siguiente.
document.getElementById('cad').addEventListener('keydown', (e) => {
  const id = e.target.dataset.cadNodo; if (!id) return; const ns = cadena().nodos, i = ns.findIndex((n) => n.id === id);
  const n = {ArrowLeft: () => ns.find((x) => x.id === ns[i].padres[0]?.id), ArrowRight: () => ns.find((x) => x.padres.some((p) => p.id === id)), ArrowUp: () => ns[i - 1], ArrowDown: () => ns[i + 1]}[e.key]; if (!n) return;
  e.preventDefault(); const otro = n(); if (otro) document.querySelector('#cad [data-cad-nodo="' + otro.id + '"]').focus();
});
// --- Pantalla completa. La caja `.p27-pantalla` del gráfico (con su leyenda, sus controles y sus avisos) ocupa la ventana y, si el navegador deja, toda la pantalla.
// Es la misma caja, no una copia: el tramo, la lectura y lo elegido no cambian. Dentro, `.p27-no-llena` se quita y `.p27-solo-llena` y `.p27-llena-t` aparecen;
// `.p27-lienzo` es el hueco del dibujo, y las cajas que hay entre los dos llevan `.p27-via`.
let _llena = null; // {caja, boton, y, inertes, real}
let _sitio = null; // {y, boton}: dónde estaba la página, para dejarla igual al salir
const devuelve = () => { if (_llena || !_sitio) return; if (document.activeElement === document.body) _sitio.boton.focus({preventScroll: true}); window.scrollTo(0, _sitio.y); };
let _atras = false; // se ha pedido volver atrás en el historial y aún no ha ocurrido
const REPINTA = new WeakMap(); // los gráficos que no se rehacen con dash.draw
const repintaLienzo = (x) => { const f = REPINTA.get(x); if (f) f(); else dash.draw(x.dataset.lienzo || x.dataset.draw); };
// El hueco cambia al girar el teléfono, al salir un aviso o al crecer la leyenda: se dibuja otra vez con su medida.
const _mide = new ResizeObserver((es) => {
  const cambian = es.map((e) => e.target).filter((x) => { const m = x.clientWidth + 'x' + x.clientHeight, otra = x.dataset.medida !== m; x.dataset.medida = m; return otra && x.isConnected; });
  if (cambian.length) requestAnimationFrame(() => { if (_llena) cambian.forEach(repintaLienzo); });
});
function miraLienzos() { _mide.disconnect(); if (_llena) _llena.caja.querySelectorAll('.p27-lienzo').forEach((x) => _mide.observe(x)); }
const TRAZO_LLENA = ['M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5'];
dash.draw('pantalla', (el) => {
  const si = !!_llena && _llena.boton === el, texto = T(si ? 'pantalla.sale' : 'pantalla.entra'), s = d3.create('svg').attr('viewBox', '0 0 24 24').attr('aria-hidden', 'true'); s.append('path').attr('d', TRAZO_LLENA[si ? 1 : 0]);
  el.setAttribute('aria-label', texto); el.title = texto; el.replaceChildren(s.node(), pon('span', 'p27-larga', texto), ...(si ? [pon('span', 'p27-corta', T('pantalla.sale.corto'))] : []));
});
function pantallaEntra(boton) {
  if (_atras) return;
  _sitio = {y: window.scrollY, boton: boton};
  const caja = boton.closest('.p27-pantalla'), inertes = [], gira = pon('p', 'p27-k p27-gira', T('pantalla.gira'));
  const dentro = boton.closest('#comparar, #partidas'), donde = pon('p', 'p27-llena-cab', rutaDe(...(dentro ? [T({comparar: 'accion.carteras', partidas: 'accion.partidas'}[dentro.id])] : []), T('pantalla.entra')));
  for (let x = caja; x !== document.body; x = x.parentElement) { x.parentElement.querySelectorAll(':scope > *').forEach((y) => { if (y !== x && !y.inert) { y.inert = true; inertes.push(y); } }); if (x !== caja) x.classList.add('p27-sube'); }
  _llena = {caja: caja, boton: boton, inertes: inertes, gira: gira, donde: donde, real: false};
  document.documentElement.classList.add('p27-hay-llena'); caja.classList.add('p27-llena'); caja.prepend(donde, gira); caja.scrollTop = 0;
  history.scrollRestoration = 'manual'; history.pushState({llena: true}, ''); // para que el gesto de atrás salga de aquí y no de la página
  dash.draw('pantalla'); miraLienzos();
  if (caja.requestFullscreen) caja.requestFullscreen({navigationUI: 'hide'}).then(() => { if (_llena && _llena.caja === caja) _llena.real = true; else if (document.fullscreenElement) document.exitFullscreen(); }, () => { /* se queda ocupando la ventana */ });
}
function pantallaSale(vuelto) {
  if (!_llena) return;
  const {caja, boton, inertes, gira, donde} = _llena; _llena = null; _mide.disconnect();
  inertes.forEach((x) => { x.inert = false; }); gira.remove(); donde.remove(); caja.classList.remove('p27-llena'); document.documentElement.classList.remove('p27-hay-llena');
  document.querySelectorAll('.p27-sube').forEach((x) => x.classList.remove('p27-sube'));
  if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* ya había salido */ });
  if (!vuelto && history.state && history.state.llena) { _atras = true; history.back(); }
  caja.querySelectorAll('.p27-lienzo').forEach((x) => { delete x.dataset.medida; repintaLienzo(x); });
  dash.draw('pantalla'); boton.focus({preventScroll: true}); devuelve();
}
document.addEventListener('click', (e) => { const b = e.target.closest('.p27-llena-b'); if (!b) return; if (_llena) pantallaSale(); else pantallaEntra(b); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && _llena) { e.preventDefault(); pantallaSale(); } });
document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) return; if (_llena && _llena.real) pantallaSale(); else devuelve(); });
window.addEventListener('popstate', () => { if (_atras) _atras = false; else pantallaSale(true); if (!_llena) { history.scrollRestoration = 'auto'; requestAnimationFrame(devuelve); } }); // al volver atrás, el navegador puede saltar a la pestaña del enlace
// Modo partida.
const enJuego = (id) => document.getElementById('juego-' + id);
function juegoRellena() { // al elegir una cartera guardada se proponen su importe y su plazo
  const c = carterasGuardadas().find((x) => x.r.id === enJuego('cartera').value);
  enJuego('importe').value = (c && +c.r.importe) || state.importe;
  enJuego('plazo').value = Math.min(MAX_ANOS, Math.max(1, (c && +c.r.plazo) || state.plazo)); ['juego-plazo-txt', 'real-inicio', 'real-aviso'].forEach((n) => dash.draw(n));
}
function juegoPrepara() {
  state.juego = null; abre('partida');
  juegoRellena(); enJuego('mano').setAttribute('aria-expanded', 'false'); enJuego('elige').hidden = true;
  document.getElementById('h-juego').focus();
}
function juegoSale() { state.juego = null; abre('cartera'); enJuego('abrir').focus(); }
function juegoEmpieza(esc, pasado) {
  const importe = enJuego('importe').valueAsNumber;
  if (!(importe > 0)) { enJuego('importe').focus(); return; }
  juegoLanza(juegoElegida(), importe, +enJuego('plazo').value, esc, pasado);
}
// Empieza con una cartera guardada o la de otra partida (`c`) o, sin ella, con la de la página. Sin `esc`, el escenario sale al azar.
// Con `pasado`, en vez de un escenario sale al azar un periodo real, y los activos sin histórico se quedan fuera: el resto se reescala a 100.
async function juegoLanza(c, importe, plazo, esc, pasado) {
  if (c) for (const p of c.propios || []) if (!activo(p.id)) await guarda('propios', p.id, p); // como al abrirla: vuelven sus activos propios
  const pesos = c ? c.pesos : state.pesos, todos = Object.keys(pesos).filter((b) => +pesos[b] > 0 && activo(b)), van = todos.filter((b) => !pasado || jugable(b)), azar = (xs) => xs[Math.floor(Math.random() * xs.length)];
  if (!van.length) return;
  state.juego = {esc: pasado ? null : esc || azar(ESCS), desde: pasado ? azar(periodos(plazo)) : null, fuera: todos.filter((b) => !van.includes(b)), mano: !!esc, importe: importe, plazo: plazo, inicial: proporcion(van, pesos, 100), cambios: {}, n: 0, decision: 'igual', mesa: null, cartera: (c && c.nombre) || '', guardada: null};
  abre('partida'); enJuego('avanzar').focus();
}
let _ultimoAno = -1e9;
enJuego('avanzar').addEventListener('click', () => {
  const j = state.juego; if (!j || juegoAcabada() || performance.now() - _ultimoAno < 400) return; // un doble clic no avanza dos años
  _ultimoAno = performance.now();
  const c = juegoCambio(j); if (c) j.cambios[j.n] = c;
  j.n++; j.decision = 'igual'; j.mesa = null; arrastre = null; tope(false);
  _avanza = true; redibuja(); _avanza = false;
  if (juegoAcabada()) { document.getElementById('h-juego-fin').focus(); partidaGuarda(); return; }
  // Con muchas cartas el botón queda lejos del titular: si no se ve, se sube hasta él para leer qué ha pasado.
  const t = enJuego('titular');
  if (t.getBoundingClientRect().top < document.querySelector('.p27-juego-cab').getBoundingClientRect().bottom) { t.focus({preventScroll: true}); enJuego('mesa').scrollIntoView({block: 'start', behavior: ANIMA ? 'smooth' : 'auto'}); }
});
enJuego('decide').addEventListener('click', (e) => {
  const b = e.target.closest('[data-decide]'), j = state.juego; if (!b || !j) return;
  j.decision = j.decision === b.dataset.decide ? 'igual' : b.dataset.decide; tope(false);
  if (j.decision === 'cambiar' && !j.mesa) j.mesa = {pesos: juegoSemilla(j), candados: new Set()};
  redibuja();
});
enJuego('catalogo').addEventListener('click', () => abreCatalogo(true));
const siSePuede = (fn) => (e) => { if (e.currentTarget.getAttribute('aria-disabled') !== 'true') fn(); };
enJuego('abrir').addEventListener('click', siSePuede(() => { if (state.juego) { abre('partida'); document.getElementById('h-juego').focus(); } else juegoPrepara(); })); // una partida a medias se retoma
const lleva = (id) => { document.getElementById('h-' + id).focus({preventScroll: true}); document.getElementById(id).scrollIntoView({block: 'start', behavior: ANIMA ? 'smooth' : 'auto'}); };
const pliega = (id) => () => { state.abierto[id] = !state.abierto[id]; redibuja(); if (state.abierto[id]) lleva(id); };
document.getElementById('comp-abrir').addEventListener('click', siSePuede(pliega('comparar')));
document.getElementById('part-abrir').addEventListener('click', siSePuede(pliega('partidas')));
// Partidas guardadas.
const partLista = document.getElementById('part-lista');
const partCambia = () => { PART.forEach((n) => dash.draw(n)); recuerda(); };
const partFoco = (f) => { const x = Array.from(partLista.querySelectorAll('[data-foco]')).find((y) => y.dataset.foco === f); if (x) x.focus(); else document.getElementById('h-partidas').focus({preventScroll: true}); };
const partSinNombre = (id) => { _renombra = null; dash.draw('part-lista'); partFoco('renombra-' + id); };
partLista.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-que]'); if (!b) return;
  const id = b.closest('[data-id]').dataset.id, ps = partidasGuardadas(), i = ps.findIndex((p) => p.r.id === id), r = ps[i] && ps[i].r; if (!r) return;
  if (b.dataset.que === 'elige') {
    const p = state.part.puestos, k = p.indexOf(id);
    if (k >= 0) p[k] = null; else { const libre = d3.range(MAX_COMP).find((n) => !p[n]); if (libre == null) return; p[libre] = id; }
    partCambia();
  } else if (b.dataset.que === 'repite') juegoLanza({pesos: r.inicial, propios: r.propios, nombre: r.cartera}, r.importe, r.plazo, null, !!r.desde);
  else if (b.dataset.que === 'renombra') { _renombra = id; dash.draw('part-lista'); partFoco('nombre-' + id); }
  else if (b.dataset.que === 'cancela') partSinNombre(id);
  else if (b.dataset.que === 'borra') { const vecina = ps[i + 1] || ps[i - 1], teclado = e.detail === 0; if (await borraConVuelta('partidas', r, ps[i].nombre, teclado) && !teclado) partFoco(vecina ? 'borra-' + vecina.r.id : ''); }
});
partLista.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = e.target.closest('[data-id]').dataset.id, p = partidasGuardadas().find((x) => x.r.id === id), nombre = e.target.querySelector('input').value.trim().slice(0, 40);
  if (p) { const {id: _, ...fila} = p.r; await guarda('partidas', id, {...fila, nombre: nombre}); }
  partSinNombre(id);
});
partLista.addEventListener('keydown', (e) => { if (e.key === 'Escape' && _renombra) { e.preventDefault(); partSinNombre(_renombra); } });
document.getElementById('part-quitar').addEventListener('change', () => dash.draw('part-llena'));
document.getElementById('part-cambia').addEventListener('click', async () => {
  const id = document.getElementById('part-quitar').value; if (!id) return;
  if (await borra('partidas', id)) await partidaGuarda();
  document.getElementById('h-juego-fin').focus();
});
enJuego('otra').addEventListener('click', juegoPrepara);
const confirma = enJuego('confirma'); // Escape o un clic fuera del cuadro: se sigue jugando
enJuego('abandonar').addEventListener('click', () => confirma.showModal());
enJuego('salir').addEventListener('click', () => { if (state.juego && !juegoAcabada()) confirma.showModal(); else juegoSale(); }); // sin partida en curso no hay nada que perder
enJuego('sigue').addEventListener('click', () => confirma.close());
enJuego('abandona').addEventListener('click', () => { confirma.close(); juegoSale(); });
confirma.addEventListener('click', (e) => { if (e.target === confirma) confirma.close(); });
document.querySelectorAll('[data-juego-sale]').forEach((b) => { b.addEventListener('click', juegoSale); });
enJuego('cartera').addEventListener('change', juegoRellena);
enJuego('plazo').addEventListener('input', () => ['juego-plazo-txt', 'real-inicio', 'real-aviso'].forEach((n) => dash.draw(n)));
const ponModo = (m) => { state.juegoModo = m; redibuja(); };
enJuego('modo').addEventListener('click', (e) => { const b = e.target.closest('[data-modo]'); if (b) ponModo(b.dataset.modo); });
document.getElementById('real-vuelve').addEventListener('click', () => { ponModo('escenario'); document.querySelector('#juego-modo [data-modo="escenario"]').focus(); });
enJuego('mano').addEventListener('click', () => { const f = enJuego('elige'); f.hidden = !f.hidden; enJuego('mano').setAttribute('aria-expanded', f.hidden ? 'false' : 'true'); });
document.querySelectorAll('[data-empieza]').forEach((b) => { b.addEventListener('click', () => juegoEmpieza(b.dataset.empieza === 'mano' ? enJuego('escenario').value : null, b.dataset.empieza === 'real')); });
let _imp = null;
window.addEventListener('beforeprint', () => {
  if (_imp) return;
  _imp = {ocultos: Array.from(document.querySelectorAll('[data-panel][hidden]')), cerrados: Array.from(document.querySelectorAll('.p27 details:not([open])'))};
  _imp.ocultos.forEach((p) => { p.hidden = false; }); _imp.cerrados.forEach((d) => { d.open = true; });
  redibuja(); [...GRAF, ...COR, ...CAD, 'tension', 'lectura-graf'].forEach((n) => dash.draw(n)); // los gráficos de líneas miden su ancho al dibujarse
});
window.addEventListener('afterprint', () => {
  if (!_imp) return;
  _imp.ocultos.forEach((p) => { p.hidden = true; }); _imp.cerrados.forEach((d) => { d.open = false; }); _imp = null;
});
if (guardadas('carteras').length) plantilla('equilibrado'); // sin ninguna cartera, ni en curso ni guardada, se empieza en vacío
tutoMira(); recupera(); _lista = true; visitaAbre(); tutoTarjeta(); ponImporte(); sincroniza();
// El enlace manda sobre la pestaña recordada. Sin enlace, la última usada o «Mi cartera».
const _hash = location.hash.slice(1);
if ((_mudada && _hash === 'cartera') || !abreEnlace(_hash, true)) abre(state.tab, true);
juegoRellena();
partidaGuarda(); // una partida que acabó y se quedó sin guardar
{ const s = history.state, h = s && ((s.reco || s.tuto) || {}).hondo; if (h > 0) history.go(-h); } // recargada a mitad del recorrido o del tutorial: se quitan sus pasos del historial
try { localStorage.removeItem('panel-inversion:avisos'); } catch (e) { /* sin almacenamiento */ } // marca de cuando se abrían solas
window.addEventListener('popstate', () => { const h = location.hash.slice(1); if (PESTANAS.includes(h) && h !== state.tab) abre(h, true); });
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== state.tab) abreEnlace(h, true); }); // un enlace escrito a mano
// Un gráfico de líneas plegado no conoce su ancho: se dibuja otra vez al abrirlo.
document.addEventListener('toggle', (e) => {
  if (e.target.open && e.target.matches('.p27-more')) e.target.querySelectorAll('.p27-line').forEach((x) => dash.draw(x.dataset.draw));
}, true);
