// Comprueba el filtro de titulares con ejemplos reales: ruido que se coló y noticias que tienen que entrar.
// Falla (salida 1) si alguno cambia. Los ejemplos están en scripts/filtro-ejemplos.json.
// Uso: node scripts/filtro-prueba.mjs
import {readFile} from 'node:fs/promises';
import {bloques, conTope, MAX_POR_ACTIVO, sinRepetidos, temas} from './filtro.mjs';

const {clasifica, repetidos} = JSON.parse(await readFile(new URL('filtro-ejemplos.json', import.meta.url), 'utf8'));
const fallos = [];
const compara = (que, titular, sale, debe) => { if (sale.join() !== debe.join()) fallos.push(que + ' de «' + titular + '»: sale [' + sale.join(', ') + '] y debe ser [' + debe.join(', ') + ']'); };
for (const e of clasifica) {
  compara('Bloques', e.titular, bloques(e.titular, e.idioma, e.dedicada), e.bloques);
  compara('Temas', e.titular, temas(e.titular, e.dedicada), e.temas);
}
for (const {a, b, repetido} of repetidos) {
  const quedan = sinRepetidos([a, b].map((titular) => ({titular, fecha: '2026-12-28'}))).length;
  if ((quedan === 1) !== repetido) fallos.push('«' + a + '» y «' + b + '» ' + (repetido ? 'deberían contar como repetidos' : 'no deberían contar como repetidos'));
}
// El máximo por activo y día: no toca a los demás, respeta lo ya guardado y cuenta cada día y cada activo por separado.
const fila = (url, titular, fecha = '2026-12-28') => ({url, titular, fecha, fuente: 'X'}), bit = [1, 2, 3, 4].map((i) => fila('b' + i, 'El bitcoin cae un ' + i + '% en Londres')), quedan = (l, antes) => conTope(l, antes).map((n) => n.url).join();
const TOPE = [
  ['quedan ' + MAX_POR_ACTIVO + ' del mismo activo y día', quedan(bit), 'b1,b2'],
  ['lo ya guardado tiene preferencia', quedan(bit, new Set(['b4'])), 'b1,b4'],
  ['otro día y otro activo cuentan aparte', quedan([...bit.slice(0, 3), fila('d', 'El bitcoin cae un 9%', '2026-12-27'), fila('c', 'Codelco cierra una mina de cobre en Chile')]), 'b1,b2,d,c'],
  ['los que tocan otro activo entran siempre y no ocupan sitio', quedan([...bit.slice(0, 2), ...[1, 2, 3].map((i) => fila('o' + i, 'El BCE baja los tipos ' + i + ' veces y el bitcoin sube')), fila('t', 'El BCE baja los tipos')]), 'b1,b2,o1,o2,o3,t'],
];
for (const [que, sale, debe] of TOPE) if (sale !== debe) fallos.push('Tope: ' + que + ': sale ' + sale);
if (fallos.length) { console.error(fallos.map((f) => 'FALLO  ' + f).join('\n') + '\n' + fallos.length + ' fallos en el filtro.'); process.exit(1); }
console.log('Filtro de titulares: ' + (clasifica.length + repetidos.length + TOPE.length) + ' ejemplos correctos.');
