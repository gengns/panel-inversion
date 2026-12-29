// Comprueba el filtro de titulares con ejemplos reales: ruido que se coló y noticias que tienen que entrar.
// Falla (salida 1) si alguno cambia. Los ejemplos están en scripts/filtro-ejemplos.json.
// Uso: node scripts/filtro-prueba.mjs
import {readFile} from 'node:fs/promises';
import {bloques, sinRepetidos, temas} from './filtro.mjs';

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
if (fallos.length) { console.error(fallos.map((f) => 'FALLO  ' + f).join('\n') + '\n' + fallos.length + ' fallos en el filtro.'); process.exit(1); }
console.log('Filtro de titulares: ' + (clasifica.length + repetidos.length) + ' ejemplos correctos.');
