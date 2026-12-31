// Cálculos de «Qué hizo cada activo otras veces». Las reglas están en el README, fijadas antes de ver ningún resultado: no se cambian después.
// Los usa historico.mjs, que tiene las series: node scripts/historico.mjs --veces escribe solo data/veces.json.
// Los meses son números seguidos: año × 12 + mes (enero = 0).
export const MINIMO = 3, SEPARA = 12, TRAS = 12, POCOS = 5; // con menos episodios que POCOS no hay mediana, peor ni mejor: va cada uno por separado

// De los meses en que se cumple la regla, los episodios [primer mes, último mes]: tres seguidos o más; los separados por menos de 12 meses se unen.
export function episodios(meses) {
  const tandas = [], out = [];
  for (const m of [...meses].sort((a, b) => a - b)) { const t = tandas.at(-1); if (t && m === t[1] + 1) t[1] = m; else tandas.push([m, m]); }
  for (const t of tandas) if (t[1] - t[0] + 1 >= MINIMO) { const u = out.at(-1); if (u && t[0] - u[1] - 1 < SEPARA) u[1] = t[1]; else out.push([...t]); }
  return out;
}
// Los meses en que el valor ha cambiado `minimo` puntos o más frente a seis meses antes, hacia arriba (1) o hacia abajo (-1).
export const cambia = (s, sentido, minimo) => [...s.keys()].filter((m) => s.has(m - 6) && sentido * (s.get(m) - s.get(m - 6)) >= minimo - 1e-9);
export const cumplen = (s, regla) => [...s].filter(([, v]) => regla(v)).map(([m]) => m);
// El valor que deja por debajo al 80 % de los datos.
export const umbralAlto = (valores) => [...valores].sort((a, b) => a - b)[Math.floor(0.8 * valores.length)];
// Variación en % en los 12 meses que siguen a `m`; null si falta algún dato o aún no han pasado.
export function tras(serie, precios, m, sin) {
  const v = (serie.get(m + TRAS) / serie.get(m)) * (sin ? 1 : precios.get(m) / precios.get(m + TRAS));
  return Number.isFinite(v) ? (v - 1) * 100 : null;
}
const red = (v) => Math.round(v * 10) / 10 || 0;
// `inicio`: de cada mes, cuándo empezó su episodio. Sin él (la referencia), siempre se resume.
export function resumen(serie, precios, meses, sin, inicio) {
  const p = meses.map((m) => ({m, v: tras(serie, precios, m, sin)})).filter((x) => x.v != null).sort((a, b) => a.v - b.v), n = p.length;
  if (n && inicio && n < POCOS) return {n, lista: p.sort((a, b) => a.m - b.m).map((x) => ({de: inicio.get(x.m), v: red(x.v)}))};
  return n ? {n, mediana: red((p[(n - 1) >> 1].v + p[n >> 1].v) / 2), peor: red(p[0].v), peor_de: p[0].m, mejor: red(p[n - 1].v), mejor_de: p[n - 1].m, suben: p.filter((x) => x.v > 0).length} : {n: 0};
}
