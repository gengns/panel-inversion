// Comprueba los cálculos de seguimiento.mjs, sin red: node scripts/seguimiento-prueba.mjs
import {admite, base100, deuda, enEuros, textoSeguimiento} from './seguimiento.mjs';

let n = 0; const fallos = [];
const es = (que, bien) => { n++; if (!bien) fallos.push(que); }, cerca = (a, b, m = 1e-3) => Math.abs(a - b) <= m, lanza = (fn) => { try { fn(); return false; } catch { return true; } };
es('base 100', JSON.stringify(base100([['a', 50], ['b', 51]])) === '[["a",100],["b",102]]');
es('un año al 3 % sin cambios rinde el 3 % continuo', cerca(deuda([['2026-01-01', 3], ['2027-01-01', 3]])[1][1], 100 * Math.exp(0.03)));
es('si el tipo sube un punto, el precio baja cerca del 5 %', cerca(deuda([['2026-12-01', 3], ['2026-12-02', 4]])[1][1], 95.13, 0.02));
es('si baja, sube', deuda([['2026-12-01', 3], ['2026-12-02', 2.9]])[1][1] > 100.4);
es('los metales pasan a euros', cerca(enEuros([['2026-10', 1], ['2026-11', 100], ['2026-12', 110]], [['2026-11', 1], ['2026-12', 1.1]])[1][1], 100));
es('y empiezan en noviembre', enEuros([['2026-10', 1], ['2026-11', 100]], [['2026-10', 1], ['2026-11', 1]]).length === 1);
es('sin cambio de divisa no hay dato', enEuros([['2026-11', 100], ['2026-12', 110]], [['2026-11', 1]]).length === 1);
const hoy = '2026-12-31', r = (...v) => ({puntos: v.map((x, i) => ['2026-12-0' + (i + 1), x])});
es('uno normal vale', admite('bonos', r(100, 100.2), null, hoy)); es('uno que alarga lo guardado, también', admite('bonos', r(100, 100.2, 100.3), r(100, 100.2), hoy));
es('si va hacia atrás no se toca', admite('bonos', r(100), r(100, 100.2), hoy) === null);
for (const [que, id, a, b] of [['salto de un día', 'bonos', r(100, 110)], ['salto en la liquidez', 'liquidez', r(100, 101)], ['valor vacío', 'bonos', {puntos: []}], ['valor que no es un número', 'bonos', r(100, NaN)], ['cambia lo guardado', 'bonos', r(100, 101, 101), r(100, 100.2)], ['fecha futura', 'bonos', {puntos: [['2027-01-05', 100]]}]]) es('se rechaza: ' + que, lanza(() => admite(id, a, b || null, hoy)));
es('el archivo es JSON', JSON.parse(textoSeguimiento({oro: {fecha: 'x', puntos: [['2026-11', 100]]}}))[0].id === 'oro');
fallos.forEach((t) => console.error('FALLO  ' + t));
console.log(fallos.length ? fallos.length + ' fallos.' : 'Seguimiento, cálculos: ' + n + ' casos correctos.');
process.exit(fallos.length ? 1 : 0);
