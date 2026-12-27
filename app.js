const loc = d3.formatLocale({decimal: ',', thousands: '.', grouping: [3], currency: ['', '\u00a0€'], minus: '-'});
const f0 = loc.format(',.0f'), f1 = loc.format(',.1f'), f2 = loc.format(',.2f'), f3 = loc.format(',.3f');
const s0 = loc.format('+,.0f'), s1 = loc.format('+,.1f');
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const F = {
  int: f0, d1: f1, d2: f2, d3: f3,
  pct0: (v) => f0(v) + '\u00a0%',
  pct: (v) => f1(v) + '\u00a0%',
  pct2: (v) => f2(v) + '\u00a0%',
  pct3: (v) => f3(v) + '\u00a0%',
  spct: (v) => s1(v) + '\u00a0%',
  spct0: (v) => s0(v) + '\u00a0%',
  eur: (v) => f0(v) + '\u00a0€',
  veces: (v) => f1(v) + '×',
  anos: (v) => f0(v) + ' años',
  mill: (v) => f0(v) + ' M',
  date: (v) => {
    const d = new Date(String(v) + 'T00:00:00Z');
    return isNaN(d) ? String(v) : d.getUTCDate() + ' ' + MES[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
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
const state = {plazo: 5, importe: 50000, esc: 'ia_sigue', tipo: 'clave', pesos: {liquidez: 15, bonos: 15, global: 25, ia: 12, emergentes: 12, oro: 8, europa: 13}, cartera: null, tocado: false};
const ANIMA = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: no-preference)').matches;
const C = (i) => dash.colors[i % dash.colors.length];

dash.calc('potencial', {
  inputs: ['mercado'],
  title: 'Recorrido hasta la mediana de objetivos del S&P 500',
  description: 'Mediana de objetivos para finales de 2027 dividida entre el último cierre, menos 1, en porcentaje.',
  fn: (mercado) => {
    const cierre = mercado.find((r) => r.id === 'sp500');
    const mediana = mercado.find((r) => r.id === 'sp_mediana');
    return cierre && mediana ? (mediana.valor / cierre.valor - 1) * 100 : null;
  },
});
dash.calc('cuota_ia', {
  inputs: ['empleo'],
  title: 'Parte de los despidos anunciados que citan la IA',
  description: 'Despidos atribuidos a la IA entre enero y noviembre de 2026 divididos entre todos los anunciados, en porcentaje.',
  fn: (empleo) => {
    const ia = empleo.find((r) => r.id === 'ia_2026');
    const total = empleo.find((r) => r.id === 'total_2026');
    return ia && total ? (ia.valor / total.valor) * 100 : null;
  },
});
dash.calc('subida_ia', {
  inputs: ['empleo'],
  title: 'Aumento de los despidos atribuidos a la IA',
  description: 'Despidos atribuidos a la IA de enero a noviembre de 2026 frente al mismo periodo de 2025, en porcentaje.',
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

const CHIP = {Pesimista: 'p27-bad', Presionado: 'p27-bad', Cauto: 'p27-mid', Constructivo: 'p27-ok', Beneficiado: 'p27-ok'};

dash.draw('tabla', (body) => {
  const table = body.closest('table');
  if (!table) return;
  const g = dash.data(table.dataset.source);
  const cols = Array.from(table.querySelectorAll('thead th')).map((th) => ({field: th.dataset.field, fmt: th.dataset.fmt, right: th.classList.contains('p27-r')}));
  body.replaceChildren();
  if (g.status !== 'ok') {
    if (g.status === 'error') {
      const tr = document.createElement('tr'), td = document.createElement('td');
      td.colSpan = cols.length || 1; td.className = 'p27-err'; td.textContent = 'No se han podido cargar estos datos.';
      tr.append(td); body.append(tr);
    }
    return;
  }
  let rows = g.data;
  const flt = body.dataset.filter;
  if (flt) {
    const i = flt.indexOf('=');
    const col = flt.slice(0, i);
    let val = flt.slice(i + 1);
    if (val === '@perfil') val = state.perfil;
    rows = rows.filter((r) => String(r[col]) === val);
  }
  rows.forEach((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = encodeURIComponent(r.id);
    cols.forEach((c) => {
      const td = document.createElement('td');
      if (c.right) td.className = 'p27-r';
      const v = r[c.field];
      if (CHIP[v] && (c.field === 'postura' || c.field === 'direccion')) {
        const s = document.createElement('span');
        s.className = 'p27-chip ' + CHIP[v]; s.textContent = v; td.append(s);
      } else td.textContent = show(c.fmt, v);
      tr.append(td);
    });
    body.append(tr);
  });
});

function listo(el, sources) {
  const gs = sources.map((s) => dash.data(s));
  el.classList.toggle('dash-skeleton', gs.some((g) => g.status === 'loading'));
  if (gs.every((g) => g.status === 'ok')) return gs.map((g) => g.data);
  el.replaceChildren();
  if (gs.some((g) => g.status === 'error')) {
    const s = document.createElement('span');
    s.className = 'p27-err'; s.textContent = 'No se ha podido cargar este gráfico.'; el.append(s);
  } else el.textContent = '—';
  return null;
}

function barras(el, items, o) {
  el.replaceChildren();
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', o.aria || '');
  const max = o.max || d3.max(items, (d) => d3.max(d.values, (x) => (x.v == null ? 0 : Math.abs(x.v)))) || 1;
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
      else { const ancho = (Math.abs(x.v) / max) * 100 + '%'; b.style.background = x.color; if (el.dataset.visto || !ANIMA) b.style.width = ancho; else { b.style.width = '0%'; requestAnimationFrame(() => requestAnimationFrame(() => { b.style.width = ancho; })); } }
      track.append(b);
      const s = document.createElement('div');
      s.textContent = x.v == null ? 's. d.' : o.fmt(x.v);
      val.append(s);
      lines.push((x.name ? x.name + ': ' : '') + (x.v == null ? 'sin dato' : o.fmt(x.v)));
    });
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
    el.append(row);
  });
  el.append(tip);
  el.dataset.visto = '1';
}

dash.draw('c-bancos', (el) => {
  const d = listo(el, ['bancos']); if (!d) return;
  barras(el, d[0].map((r) => ({label: r.banco, values: [{v: r.tipo, color: C(0), name: 'Hoy'}, {v: r.previsto2027, color: C(1), name: 'Previsto 2027'}], note: r.detalle})),
    {fmt: F.pct2, aria: 'Tipo oficial de cuatro bancos centrales, hoy y previsto para 2027'});
});

const dosAnos = (medida, aria) => (el) => {
  const d = listo(el, ['macro']); if (!d) return;
  const rows = d[0].filter((r) => r.medida === medida);
  barras(el, rows.map((r) => ({label: r.zona, values: [{v: r.a2026, color: C(0), name: '2026'}, {v: r.a2027, color: C(1), name: '2027'}], note: r.fuente})),
    {fmt: F.pct, aria: aria});
};
dash.draw('c-pib', dosAnos('PIB', 'Crecimiento del PIB previsto para 2026 y 2027 por zonas'));
dash.draw('c-infl', dosAnos('Inflación', 'Inflación prevista para 2026 y 2027 por zonas'));

dash.draw('c-objetivos', (el) => {
  const d = listo(el, ['objetivos', 'mercado']); if (!d) return;
  const cierre = d[1].find((r) => r.id === 'sp500');
  const rows = d[0].slice().sort((a, b) => a.objetivo - b.objetivo);
  barras(el, rows.map((r) => ({label: r.casa, values: [{v: r.objetivo, color: C(0), name: 'Objetivo 2027'}], note: cierre ? 'Frente al último cierre: ' + F.spct((r.objetivo / cierre.valor - 1) * 100) : ''})),
    {fmt: F.int, ref: cierre ? cierre.valor : null, aria: 'Objetivos del S&P 500 para finales de 2027 por casa de análisis'});
});

dash.draw('c-despidos', (el) => {
  const d = listo(el, ['empleo']); if (!d) return;
  const rows = ['ia_2025', 'ia_2026'].map((id) => d[0].find((r) => r.id === id)).filter(Boolean);
  const nombres = {ia_2025: 'Enero–noviembre de 2025', ia_2026: 'Enero–noviembre de 2026'};
  barras(el, rows.map((r) => ({label: nombres[r.id], values: [{v: r.valor, color: C(0), name: 'Despidos'}], note: r.fuente})),
    {fmt: F.int, aria: 'Despidos atribuidos a la IA en Estados Unidos, 2025 frente a 2026'});
});

dash.draw('c-caidas', (el) => {
  const d = listo(el, ['sectores']); if (!d) return;
  const rows = d[0].filter((r) => r.caida != null).sort((a, b) => a.caida - b.caida);
  barras(el, rows.map((r) => ({label: r.sector, values: [{v: r.caida, color: 'var(--cds-chart-status-critical)', name: 'Caída'}], note: r.periodo})),
    {fmt: F.pct0, aria: 'Caídas en bolsa de sectores y empresas presionados por la IA'});
});

dash.draw('c-per', (el) => {
  const d = listo(el, ['emergentes']); if (!d) return;
  const rows = ['per_em', 'per_em_media', 'per_world'].map((id) => d[0].find((r) => r.id === id)).filter(Boolean);
  barras(el, rows.map((r) => ({label: r.indicador, values: [{v: r.valor, color: r.id === 'per_em' ? C(0) : 'var(--cds-chart-muted)', name: 'PER previsto'}], note: r.nota})),
    {fmt: F.veces, aria: 'Precio sobre beneficio previsto de emergentes frente a su media y a los mercados desarrollados'});
});

dash.draw('c-edad', (el) => {
  const d = listo(el, ['demografia']); if (!d) return;
  const rows = d[0].filter((r) => r.edad_mediana != null).sort((a, b) => a.edad_mediana - b.edad_mediana);
  barras(el, rows.map((r) => ({label: r.zona, values: [{v: r.edad_mediana, color: C(0), name: 'Edad mediana'}], note: r.nota})),
    {fmt: F.anos, aria: 'Edad mediana por región'});
});

dash.draw('c-pob', (el) => {
  const d = listo(el, ['demografia']); if (!d) return;
  const rows = ['india', 'china', 'eeuu'].map((id) => d[0].find((r) => r.id === id)).filter(Boolean);
  barras(el, rows.map((r) => ({label: r.zona, values: [{v: r.pob_hoy, color: C(0), name: 'Hoy'}, {v: r.pob_2100, color: C(1), name: '2100'}], note: r.nota})),
    {fmt: F.mill, aria: 'Población de India, China y Estados Unidos hoy y en 2100, en millones'});
});



const BLOQUES = ['liquidez', 'bonos', 'global', 'ia', 'emergentes', 'oro', 'europa'];
const PERFILES = ['Defensivo', 'Equilibrado', 'Crecimiento'];
const ESCS = [['ia_sigue', 'La IA sigue tirando'], ['aterrizaje', 'Aterrizaje lento'], ['manada', 'Efecto manada'], ['estanflacion', 'Deuda e inflación'], ['pinchazo', 'Pinchazo de la IA']];
const ESC_NOMBRE = Object.fromEntries(ESCS);
const MAX_ANOS = 10;
const tasaDe = (fila, n) => (fila ? +(n <= 5 ? fila['a' + (2026 + n)] : fila.largo) || 0 : 0);

dash.calc('simulacion', {
  inputs: ['reparto', 'supuestos'],
  title: 'Las tres plantillas año a año',
  description: 'Cada bloque de la plantilla se multiplica cada año por la rentabilidad supuesta de su escenario; desde el sexto año se usa la rentabilidad de largo plazo.',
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

dash.calc('indices', {
  inputs: ['supuestos'],
  title: 'Cada bloque por separado, base 100',
  description: 'Lo que valdrían 100 € de cada bloque tras cada año con la rentabilidad supuesta de su escenario.',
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

function lineas(el, series, o) {
  el.replaceChildren();
  const leg = document.createElement('div'); leg.className = 'p27-leg2';
  series.forEach((s) => {
    const sp = document.createElement('span'); if (s.on) sp.className = 'p27-on';
    const i = document.createElement('i'); i.style.borderTopColor = s.color; if (s.dash) i.style.borderTopStyle = 'dashed';
    const ult = s.values[s.values.length - 1];
    sp.append(i, document.createTextNode(s.name + ': ' + o.fmt(ult.y)));
    leg.append(sp);
  });
  el.append(leg);
  const w = Math.max(240, el.clientWidth || 320), h = 250, mt = 10, mb = 24, mr = 12;
  const svg = d3.select(el).append('svg').attr('width', w).attr('height', h).attr('role', 'img').attr('aria-label', o.aria || '');
  const ys = series.flatMap((s) => s.values.map((v) => v.y)).concat(o.base != null ? [o.base] : []);
  const ext = d3.extent(ys), pad = (ext[1] - ext[0]) * 0.08 || 1;
  const y = d3.scaleLinear().domain([ext[0] - pad, ext[1] + pad]).nice(5).range([h - mb, mt]);
  const ticks = y.ticks(5);
  const med = svg.append('text').attr('class', 'p27-tick');
  let ml = 0;
  ticks.forEach((t) => { med.text(o.tick(t)); ml = Math.max(ml, med.node().getComputedTextLength()); });
  med.remove();
  ml = Math.ceil(ml) + 8;
  const xs = series[0].values.map((v) => v.x);
  const x = d3.scalePoint().domain(xs).range([ml + 6, w - mr - 6]);
  const g = svg.append('g');
  ticks.forEach((t) => {
    g.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--cds-chart-grid)');
    g.append('text').attr('class', 'p27-tick').attr('x', ml - 6).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(o.tick(t));
  });
  xs.forEach((v, i) => {
    g.append('text').attr('class', 'p27-tick').attr('x', x(v)).attr('y', h - 6).attr('text-anchor', i === 0 ? 'start' : i === xs.length - 1 ? 'end' : 'middle').text(v);
  });
  if (o.base != null) g.append('line').attr('x1', ml).attr('x2', w - mr).attr('y1', y(o.base)).attr('y2', y(o.base)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '5 4');
  const line = d3.line().x((d) => x(d.x)).y((d) => y(d.y));
  series.slice().sort((a, b) => (a.on ? 1 : 0) - (b.on ? 1 : 0)).forEach((s) => {
    g.append('path').attr('d', line(s.values)).style('fill', 'none').style('stroke', s.color).style('stroke-width', s.on ? 3.5 : 2).style('stroke-dasharray', s.dash ? '6 4' : null).style('opacity', s.on || !o.resalta ? 1 : 0.75);
    s.values.forEach((v) => { g.append('circle').attr('cx', x(v.x)).attr('cy', y(v.y)).attr('r', s.on ? 3.5 : 2.5).style('fill', s.color); });
  });
  const regla = g.append('line').attr('y1', mt).attr('y2', h - mb).style('stroke', 'var(--cds-chart-axis)').style('display', 'none');
  const tip = document.createElement('div'); tip.className = 'p27-tip'; tip.hidden = true; el.append(tip);
  const mueve = (e) => {
    const r = svg.node().getBoundingClientRect();
    const px = e.clientX - r.left;
    let k = 0, best = Infinity;
    xs.forEach((v, i) => { const dd = Math.abs(x(v) - px); if (dd < best) { best = dd; k = i; } });
    regla.attr('x1', x(xs[k])).attr('x2', x(xs[k])).style('display', null);
    tip.replaceChildren();
    const hd = document.createElement('div'); hd.className = 'p27-tip-h'; hd.textContent = (o.titulo || '') + xs[k]; tip.append(hd);
    series.map((s) => ({n: s.name, v: s.values[k].y})).sort((a, b) => b.v - a.v).forEach((q) => { const p = document.createElement('div'); p.textContent = q.n + ': ' + o.fmt(q.v); tip.append(p); });
    tip.hidden = false;
    const er = el.getBoundingClientRect();
    let tx = e.clientX - er.left + 14; const tw = tip.offsetWidth;
    if (tx + tw > er.width) tx = Math.max(0, e.clientX - er.left - tw - 14);
    tip.style.left = tx + 'px'; tip.style.top = (r.top - er.top + mt) + 'px';
  };
  svg.on('pointermove', mueve).on('pointerdown', mueve).on('pointerleave', () => { tip.hidden = true; regla.style('display', 'none'); });
}


const suma = () => d3.sum(BLOQUES, (b) => state.pesos[b] || 0);
function camino(supuestos, esc) {
  const total = suma();
  if (!total) return null;
  let porBloque = BLOQUES.map((b) => (state.importe * (state.pesos[b] || 0)) / total);
  const filas = BLOQUES.map((b) => supuestos.find((s) => s.escenario_id === esc && s.bloque_id === b));
  const out = [{x: 2026, y: state.importe}];
  for (let n = 1; n <= state.plazo; n++) {
    porBloque = porBloque.map((x, i) => x * (1 + tasaDe(filas[i], n) / 100));
    out.push({x: 2026 + n, y: d3.sum(porBloque)});
  }
  return out;
}
function caminos() {
  const g = dash.data('supuestos');
  if (g.status !== 'ok') return null;
  const r = ESCS.map((e) => ({id: e[0], nombre: e[1], valores: camino(g.data, e[0])}));
  return r[0].valores ? r : [];
}
const anosTxt = (n) => n + (n === 1 ? ' año' : ' años');

dash.draw('plazo-txt', (el) => { el.textContent = anosTxt(state.plazo); });
dash.draw('peso', (el) => {
  const w = state.pesos[el.dataset.b] || 0, t = suma();
  el.textContent = F.pct0(w) + ' · ' + F.eur(t ? (state.importe * w) / t : 0);
});
dash.draw('suma', (el) => {
  const t = suma();
  el.classList.toggle('p27-mid', t !== 100);
  el.textContent = t === 100 ? 'Repartido: 100 %.' : t === 0 ? 'Aún no has repartido nada: sube algún bloque.' : 'Repartido: ' + F.pct0(t) + '. El cálculo reparte todo el importe en esas proporciones; pulsa «Ajustar a 100 %» para cuadrarlo.';
});
dash.draw('res-titular', (el) => {
  const c = caminos();
  el.classList.toggle('dash-skeleton', c === null);
  if (!c || !c.length) { el.textContent = c ? 'Reparte algo de dinero para ver el resultado.' : '—'; return; }
  const fin = c.map((x) => x.valores[x.valores.length - 1].y);
  el.textContent = 'En ' + anosTxt(state.plazo) + ', ' + F.eur(state.importe) + ' quedarían entre ' + F.eur(d3.min(fin)) + ' y ' + F.eur(d3.max(fin)) + ', según qué escenario se cumpla.';
});
dash.draw('res-peor', (el) => {
  const c = caminos();
  if (!c || !c.length) { el.textContent = '—'; return; }
  let peor = null;
  c.forEach((x) => x.valores.forEach((v) => { if (!peor || v.y < peor.y) peor = {y: v.y, x: v.x, n: x.nombre}; }));
  el.textContent = peor.y < state.importe ? 'El peor momento por el camino: ' + F.eur(peor.y) + ' en ' + peor.x + ' con «' + peor.n + '», un ' + F.pct((1 - peor.y / state.importe) * 100) + ' por debajo de lo invertido.' : 'En ningún escenario bajaría de lo invertido al cierre de un año.';
});
dash.draw('res-barras', {
  mount: (el) => {
    el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Valor final de la cartera en cada escenario');
    return ESCS.map((e) => {
      const row = document.createElement('div'); row.className = 'p27-row';
      const lab = document.createElement('div'); lab.className = 'p27-lab'; lab.textContent = e[1];
      const track = document.createElement('div'); track.className = 'p27-track';
      const bar = document.createElement('div'); bar.className = 'p27-bar'; bar.style.width = '0%';
      const ref = document.createElement('div'); ref.className = 'p27-ref';
      track.append(bar, ref);
      const val = document.createElement('div'); val.className = 'p27-val';
      const v1 = document.createElement('div'), v2 = document.createElement('div'); val.append(v1, v2);
      row.append(lab, track, val); el.append(row);
      return {id: e[0], bar: bar, ref: ref, v1: v1, v2: v2};
    });
  },
  update: (el, filas) => {
    const c = caminos();
    if (!c || !c.length) { filas.forEach((f) => { f.bar.style.width = '0%'; f.v1.textContent = '—'; f.v2.textContent = ''; }); return; }
    const fin = {}; c.forEach((x) => { fin[x.id] = x.valores[x.valores.length - 1].y; });
    const max = Math.max(state.importe, d3.max(Object.values(fin))) * 1.02;
    filas.forEach((f) => {
      const v = fin[f.id];
      f.bar.style.width = (v / max) * 100 + '%';
      f.bar.style.background = v >= state.importe ? 'var(--color-ok)' : 'var(--color-bad)';
      f.ref.style.left = (state.importe / max) * 100 + '%';
      f.v1.textContent = F.eur(v); f.v2.textContent = F.spct((v / state.importe - 1) * 100);
    });
  },
});
dash.draw('res-linea', (el) => {
  const c = caminos();
  if (!c || !c.length) { el.textContent = '—'; return; }
  lineas(el, c.map((x, i) => ({name: x.nombre, color: C(i), dash: i >= dash.colors.length, values: x.valores})),
    {fmt: F.eur, tick: F.eur, base: state.importe, titulo: 'Final de ', aria: 'Evolución de la cartera en los cinco escenarios durante ' + anosTxt(state.plazo)});
});

dash.draw('c-rango', (el) => {
  const d = listo(el, ['indices', 'reparto']); if (!d) return;
  const rows = (Array.isArray(d[0]) ? d[0] : []).filter((r) => r.anos === state.plazo);
  if (!rows.length) { el.textContent = '—'; return; }
  const nombre = {}; d[1].forEach((r) => { nombre[String(r.id).split('-')[1]] = r.bloque; });
  const items = BLOQUES.map((b) => { const rs = rows.filter((r) => r.bloque_id === b); return {b: b, min: d3.min(rs, (r) => r.indice), max: d3.max(rs, (r) => r.indice), rs: rs}; }).sort((a, c) => c.min - a.min);
  const tope = Math.max(110, d3.max(items, (i) => i.max)) * 1.03;
  el.replaceChildren(); el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Rango de resultados de 100 euros por bloque a ' + anosTxt(state.plazo));
  const tip = document.createElement('div'); tip.className = 'p27-tip'; tip.hidden = true;
  items.forEach((it) => {
    const row = document.createElement('div'); row.className = 'p27-row';
    const lab = document.createElement('div'); lab.className = 'p27-lab'; lab.textContent = nombre[it.b] || it.b;
    const track = document.createElement('div'); track.className = 'p27-track p27-track1';
    const bar = document.createElement('div'); bar.className = 'p27-bar p27-span';
    bar.style.left = (it.min / tope) * 100 + '%'; bar.style.width = Math.max(0.8, ((it.max - it.min) / tope) * 100) + '%';
    bar.style.background = it.min >= 100 ? 'var(--color-ok)' : it.max < 100 ? 'var(--color-bad)' : C(0);
    const ref = document.createElement('div'); ref.className = 'p27-ref'; ref.style.left = (100 / tope) * 100 + '%';
    track.append(bar, ref);
    const val = document.createElement('div'); val.className = 'p27-val'; const v = document.createElement('div'); v.textContent = F.eur(it.min) + ' a ' + F.eur(it.max); val.append(v);
    row.append(lab, track, val);
    row.addEventListener('pointerenter', () => {
      tip.replaceChildren();
      const h = document.createElement('div'); h.className = 'p27-tip-h'; h.textContent = nombre[it.b] || it.b; tip.append(h);
      it.rs.slice().sort((a, c) => c.indice - a.indice).forEach((r) => { const p = document.createElement('div'); p.textContent = ESC_NOMBRE[r.escenario_id] + ': ' + F.eur(r.indice); tip.append(p); });
      tip.hidden = false;
    });
    row.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); let x = e.clientX - r.left + 12; const tw = tip.offsetWidth; if (x + tw > r.width) x = Math.max(0, r.width - tw); tip.style.left = x + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; });
    row.addEventListener('pointerleave', () => { tip.hidden = true; });
    el.append(row);
  });
  el.append(tip);
});

dash.draw('heat', (body) => {
  const g = dash.data('simulacion');
  body.replaceChildren();
  if (g.status !== 'ok' || !Array.isArray(g.data)) return;
  const rows = g.data.filter((r) => r.anos === state.plazo);
  PERFILES.forEach((p) => {
    const tr = document.createElement('tr');
    const th = document.createElement('td'); th.textContent = p; th.className = 'p27-ev-t'; tr.append(th);
    ESCS.forEach((e) => {
      const td = document.createElement('td'); td.className = 'p27-r';
      const r = rows.find((x) => x.perfil === p && x.escenario_id === e[0]);
      const ini = g.data.find((x) => x.perfil === p && x.escenario_id === e[0] && x.anos === 0);
      if (r && ini) {
        const k = r.valor / ini.valor;
        const b = document.createElement('span'); b.textContent = F.eur(state.importe * k); b.className = k >= 1 ? 'p27-ok' : 'p27-bad';
        const sm = document.createElement('small'); sm.textContent = F.spct((k - 1) * 100);
        td.append(b, sm); td.style.cursor = 'pointer';
        td.addEventListener('click', () => { plantilla(p); abre('cartera'); });
      } else td.textContent = '—';
      tr.append(td);
    });
    body.append(tr);
  });
});

dash.draw('c-bloques', (el) => {
  const d = listo(el, ['indices', 'reparto']); if (!d) return;
  const rows = Array.isArray(d[0]) ? d[0].filter((r) => r.escenario_id === state.esc && r.anos <= state.plazo) : [];
  const nombre = {}; d[1].forEach((r) => { nombre[String(r.id).split('-')[1]] = r.bloque; });
  if (!rows.length) { el.textContent = '—'; return; }
  const series = BLOQUES.map((b, i) => ({name: nombre[b] || b, color: C(i), dash: i >= dash.colors.length, values: rows.filter((r) => r.bloque_id === b).sort((a, c) => a.anos - c.anos).map((r) => ({x: 2026 + r.anos, y: r.indice}))}));
  lineas(el, series, {fmt: F.eur, tick: F.int, base: 100, titulo: 'Final de ', aria: 'Evolución de 100 euros en cada bloque en el escenario ' + ESC_NOMBRE[state.esc]});
});

dash.draw('noticias', (el) => {
  const d = listo(el, [el.dataset.source || 'noticias']); if (!d) return;
  el.replaceChildren();
  const rows = d[0].slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(+el.dataset.desde || 0, el.dataset.hasta ? +el.dataset.hasta : undefined);
  rows.forEach((r) => {
    const it = document.createElement('div'); it.className = 'p27-new';
    const t = document.createElement(/^https:\/\//.test(String(r.url || '')) ? 'a' : 'div'); t.className = 'p27-ev-t'; t.textContent = r.titular;
    if (t.tagName === 'A') { t.href = r.url; t.target = '_blank'; t.rel = 'noopener noreferrer'; }
    const m = document.createElement('div'); m.className = 'p27-k'; m.textContent = F.date(r.fecha) + ' · ' + r.fuente + ' · Afecta a: ' + r.afecta;
    it.append(t);
    if (r.por_que) { const p = document.createElement('div'); p.textContent = r.por_que; it.append(p); }
    it.append(m); el.append(it);
  });
});
dash.draw('noticias-fecha', (el) => {
  const g = dash.data('noticias');
  el.textContent = g.status === 'ok' && g.data.length ? F.date(d3.max(g.data, (r) => String(r.fecha))) : '—';
});

const guardadas = (id) => { const g = dash.data(id); return g.status === 'ok' && Array.isArray(g.data) ? g.data : []; };
dash.draw('carteras', (el) => {
  const rows = guardadas('carteras');
  el.replaceChildren();
  if (!rows.length) { el.textContent = 'Aún no has guardado ninguna cartera.'; return; }
  rows.forEach((r) => {
    const chip = document.createElement('span'); chip.className = 'p27-chipb'; if (state.cartera === r.id) chip.classList.add('p27-on');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'p27-link'; b.textContent = (r.nombre || 'Sin nombre') + ' · ' + anosTxt(+r.plazo || 5);
    b.addEventListener('click', () => {
      BLOQUES.forEach((k) => { state.pesos[k] = +r['w_' + k] || 0; });
      state.plazo = Math.min(10, Math.max(1, +r.plazo || 5)); state.importe = +r.importe || state.importe; state.cartera = r.id;
      document.querySelectorAll('.p27-nombre').forEach((i) => { i.value = r.nombre || ''; });
      document.querySelectorAll('#sim-importe').forEach((i) => { i.value = state.importe; });
      sincroniza(); redibuja();
    });
    const x = document.createElement('button'); x.type = 'button'; x.className = 'p27-x'; x.textContent = '×'; x.setAttribute('aria-label', 'Borrar la cartera ' + (r.nombre || ''));
    x.addEventListener('click', () => { if (state.cartera === r.id) state.cartera = null; borra('carteras', r.id); });
    chip.append(b, x); el.append(chip);
  });
});
dash.draw('alarmas', (el) => {
  const rows = guardadas('alarmas');
  const m = dash.data('mercado');
  el.replaceChildren();
  if (!rows.length) { el.textContent = 'No tienes alarmas. Añade la primera arriba.'; return; }
  rows.forEach((r) => {
    const ind = m.status === 'ok' ? m.data.find((x) => x.id === r.indicador) : null;
    const salta = ind && (r.condicion === 'sube' ? +ind.valor > +r.nivel : +ind.valor < +r.nivel);
    const it = document.createElement('div'); it.className = 'p27-al'; if (salta) it.classList.add('p27-al-on');
    const chip = document.createElement('span'); chip.className = 'p27-chip ' + (salta ? 'p27-bad' : 'p27-ok'); chip.textContent = salta ? 'Ha saltado' : 'En espera';
    const t = document.createElement('div');
    t.textContent = (ind ? ind.indicador : r.indicador) + (r.condicion === 'sube' ? ' por encima de ' : ' por debajo de ') + f2(+r.nivel) + (ind ? ' · ahora ' + f2(+ind.valor) + ' (' + F.date(ind.fecha) + ')' : '');
    const x = document.createElement('button'); x.type = 'button'; x.className = 'p27-x'; x.textContent = '×'; x.setAttribute('aria-label', 'Borrar alarma');
    x.addEventListener('click', () => borra('alarmas', r.id));
    it.append(chip, t, x); el.append(it);
  });
});

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const TIPOS = ['Bancos centrales', 'Resultados', 'Política y comercio', 'Fiscalidad'];
const hoyISO = () => new Date().toISOString().slice(0, 10);

dash.draw('cal', (el) => {
  const d = listo(el, ['calendario']); if (!d) return;
  el.replaceChildren();
  const hoy = hoyISO();
  let rows = d[0].slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  if (state.tipo === 'clave') rows = rows.filter((r) => r.clave === 'Sí');
  else if (state.tipo) rows = rows.filter((r) => r.tipo === state.tipo);
  if (!rows.length) { el.textContent = 'No hay fechas de este tipo.'; return; }
  let mes = '';
  rows.forEach((r) => {
    const m = String(r.fecha).slice(0, 7);
    if (m !== mes) {
      mes = m;
      const hd = document.createElement('div'); hd.className = 'p27-mes';
      hd.textContent = MESES[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4); el.append(hd);
    }
    const ev = document.createElement('div'); ev.className = 'p27-ev';
    if (String(r.fecha) < hoy) ev.classList.add('p27-past');
    const dot = document.createElement('span'); dot.className = 'p27-dot'; dot.style.background = C(Math.max(0, TIPOS.indexOf(r.tipo)));
    const f = document.createElement('span'); f.className = 'p27-ev-f'; f.textContent = r.cuando;
    const box = document.createElement('div');
    const t = document.createElement('div'); t.className = 'p27-ev-t'; t.textContent = (r.clave === 'Sí' && state.tipo !== 'clave' ? '★ ' : '') + r.titulo;
    const p = document.createElement('div'); p.className = 'p27-ev-p';
    p.textContent = r.tipo + (r.fiabilidad && r.fiabilidad !== 'Confirmada' ? ' · fecha ' + String(r.fiabilidad).toLowerCase() : '') + (r.porque ? ' · ' + r.porque : '');
    box.append(t, p); ev.append(dot, f, box); el.append(ev);
  });
});

dash.draw('cal-prox', (el) => {
  const g = dash.data('calendario');
  el.classList.toggle('dash-skeleton', g.status === 'loading');
  if (g.status !== 'ok') { el.textContent = '—'; return; }
  const hoy = hoyISO();
  const r = g.data.filter((x) => x.clave === 'Sí' && String(x.fecha) >= hoy).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))[0];
  el.textContent = r ? r.cuando + ': ' + r.titulo : 'No quedan fechas en el calendario.';
});

dash.draw('cadena', (el) => {
  const d = listo(el, ['cadena']); if (!d) return;
  el.replaceChildren();
  d[0].slice().sort((a, b) => a.orden - b.orden).forEach((r) => {
    const c = document.createElement('div'); c.className = 'p27-step';
    const h = document.createElement('div'); h.className = 'p27-step-h';
    const n = document.createElement('span'); n.className = 'p27-step-n'; n.textContent = r.orden;
    h.append(n, document.createTextNode(r.eslabon));
    const a = document.createElement('p'); a.textContent = r.que_es;
    const b = document.createElement('p'); b.className = 'p27-cuello'; b.textContent = 'Cuello de botella: ' + r.cuello;
    const e = document.createElement('p'); e.textContent = r.dato;
    const k = document.createElement('p'); k.className = 'p27-k'; k.textContent = 'En la cartera: ' + r.bloque;
    c.append(h, a, b, e, k); el.append(c);
  });
});

dash.draw('c-2026', (el) => {
  const d = listo(el, ['ano2026']); if (!d) return;
  const rows = d[0].slice().sort((a, b) => b.cambio - a.cambio);
  barras(el, rows.map((r) => ({label: r.activo, values: [{v: r.cambio, color: r.cambio < 0 ? 'var(--cds-chart-status-critical)' : C(0), name: 'Variación'}], note: r.periodo + ' · ' + r.eslabon})),
    {fmt: F.spct0, aria: 'Variación en 2026 de materias primas, bolsas y sectores ligados a la IA'});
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
  let ok = true;
  try { const t = await tienda(); await t.db.doc('data/users/' + t.uid + '/panel/' + col + '/' + id).set(row); } catch (e) { ok = false; }
  aviso(ok); return ok;
}
async function borra(col, id) {
  let ok = true;
  try { const t = await tienda(); await t.db.doc('data/users/' + t.uid + '/panel/' + col + '/' + id).delete(); } catch (e) { ok = false; }
  aviso(ok); return ok;
}

document.querySelectorAll('.p27-sw').forEach((sw) => { sw.style.background = C(+sw.dataset.sw || 0); });

function sincroniza() {
  document.querySelectorAll('.p27-blk').forEach((row) => { row.querySelectorAll('.p27-rng').forEach((r) => { r.value = state.pesos[row.dataset.b] || 0; }); });
  document.querySelectorAll('.p27-plz').forEach((b) => { b.setAttribute('aria-pressed', +b.dataset.plazo === state.plazo ? 'true' : 'false'); });
  document.querySelectorAll('.p27-plz-r').forEach((r) => { r.value = state.plazo; });
  document.querySelectorAll('.p27-esc').forEach((sel) => { sel.value = state.esc; });
}
function redibuja() {
  ['plazo-txt', 'peso', 'suma', 'res-titular', 'res-barras', 'res-peor', 'res-linea', 'c-rango', 'heat', 'c-bloques', 'carteras'].forEach((n) => dash.draw(n));
}
function plantilla(nombre) {
  if (nombre === '@iguales') BLOQUES.forEach((b, i) => { state.pesos[b] = i < 2 ? 15 : 14; });
  else if (nombre === '@cien') {
    const t = suma(); if (!t) return;
    let resto = 100;
    BLOQUES.forEach((b, i) => { const v = i === BLOQUES.length - 1 ? resto : Math.round((state.pesos[b] / t) * 100); state.pesos[b] = Math.max(0, Math.min(resto, v)); resto -= state.pesos[b]; });
    if (resto > 0) { const mayor = BLOQUES.slice().sort((a, b) => state.pesos[b] - state.pesos[a])[0]; state.pesos[mayor] += resto; }
  } else {
    const g = dash.data('reparto'); if (g.status !== 'ok') return;
    BLOQUES.forEach((b) => { state.pesos[b] = 0; });
    g.data.filter((r) => r.perfil === nombre).forEach((r) => { state.pesos[String(r.id).split('-')[1]] = +r.pct || 0; });
  }
  state.cartera = null; sincroniza(); redibuja();
}
function abre(tab) {
  document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  document.querySelectorAll('.p27-tab').forEach((b) => { b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false'); });
  try { dash.setLink(tab); } catch (e) { /* sin enlace */ }
  redibuja();
}
document.querySelectorAll('.p27-tab').forEach((b) => { b.addEventListener('click', () => abre(b.dataset.tab)); });
document.querySelectorAll('.p27-blk').forEach((row) => {
  const b = row.dataset.b;
  const pon = (v) => { state.pesos[b] = Math.max(0, Math.min(100, Math.round(v))); state.cartera = null; sincroniza(); redibuja(); };
  row.querySelectorAll('.p27-rng').forEach((r) => { r.addEventListener('input', () => { state.pesos[b] = +r.value; state.cartera = null; redibuja(); }); });
  row.querySelectorAll('[data-paso]').forEach((btn) => { btn.addEventListener('click', () => pon((state.pesos[b] || 0) + +btn.dataset.paso)); });
  row.querySelectorAll('[data-quitar]').forEach((btn) => { btn.addEventListener('click', () => pon(0)); });
});
document.querySelectorAll('[data-plantilla]').forEach((b) => { b.addEventListener('click', () => plantilla(b.dataset.plantilla)); });
document.querySelectorAll('.p27-plz').forEach((b) => { b.addEventListener('click', () => { state.plazo = +b.dataset.plazo; sincroniza(); redibuja(); }); });
document.querySelectorAll('.p27-plz-r').forEach((r) => { r.addEventListener('input', () => { state.plazo = +r.value; sincroniza(); redibuja(); }); });
document.querySelectorAll('.p27-esc').forEach((sel) => { sel.addEventListener('change', () => { state.esc = sel.value; dash.draw('c-bloques'); }); });
document.querySelectorAll('#sim-importe').forEach((inp) => {
  inp.addEventListener('input', () => { const v = parseFloat(inp.value); if (isFinite(v) && v > 0) { state.importe = v; redibuja(); } });
});
document.querySelectorAll('.p27-tipo').forEach((sel) => {
  sel.value = state.tipo;
  sel.addEventListener('change', () => { state.tipo = sel.value; dash.draw('cal'); });
});
document.querySelectorAll('#cartera-guardar').forEach((btn) => {
  btn.addEventListener('click', () => {
    let nombre = ''; document.querySelectorAll('.p27-nombre').forEach((i) => { nombre = i.value.trim().slice(0, 40); });
    const id = state.cartera || 'c' + Date.now();
    const row = {nombre: nombre || 'Mi cartera', plazo: state.plazo, importe: state.importe, creado: new Date().toISOString()};
    BLOQUES.forEach((b) => { row['w_' + b] = state.pesos[b] || 0; });
    state.cartera = id; guarda('carteras', id, row);
  });
});
document.querySelectorAll('#al-add').forEach((btn) => {
  btn.addEventListener('click', () => {
    let ind = '', cond = '', nivel = NaN;
    document.querySelectorAll('#al-ind').forEach((s) => { ind = s.value; });
    document.querySelectorAll('#al-cond').forEach((s) => { cond = s.value; });
    document.querySelectorAll('#al-nivel').forEach((s) => { nivel = parseFloat(s.value); });
    if (!ind || !isFinite(nivel)) { aviso(false); return; }
    guarda('alarmas', 'a' + Date.now(), {indicador: ind, condicion: cond === 'baja' ? 'baja' : 'sube', nivel: nivel, creado: new Date().toISOString()});
  });
});
let _imp = null;
window.addEventListener('beforeprint', () => {
  if (_imp) return;
  _imp = {ocultos: Array.from(document.querySelectorAll('[data-panel][hidden]')), cerrados: Array.from(document.querySelectorAll('.p27 details:not([open])'))};
  _imp.ocultos.forEach((p) => { p.hidden = false; }); _imp.cerrados.forEach((d) => { d.open = true; });
});
window.addEventListener('afterprint', () => {
  if (!_imp) return;
  _imp.ocultos.forEach((p) => { p.hidden = true; }); _imp.cerrados.forEach((d) => { d.open = false; }); _imp = null;
});
sincroniza();
const _hash = (typeof location !== 'undefined' ? location.hash : '').replace('#', '');
if (['plazo', 'hoy', 'fondo'].indexOf(_hash) >= 0) abre(_hash);
