// Prueba scripts/informe.mjs con un borrador bueno y con otros estropeados, uno por regla. Falla (salida 1) si alguno no da lo esperado.
// Uso: node scripts/informe-prueba.mjs
import {anade, anadeSinGenerar, codigosDelPanel, fallosBorrador, fallosPublicados} from './informe.mjs';

const codigos = await codigosDelPanel(), HOY = '2026-12-29'; // martes
const bueno = () => ({
  fecha: HOY,
  puntos: [{
    fecha: '2026-12-28', activos: ['oro'], escenarios: ['estanflacion'],
    es: {titular: 'El BCE debe reducir su balance más despacio', hecho: 'El banco central vende menos deuda.', lectura: 'Podría sostener la inflación.'},
    en: {titular: 'The ECB should reduce its balance sheet more slowly', hecho: 'The central bank sells less debt.', lectura: 'It could keep inflation up.'},
    fuentes: [{es: 'BCE', en: 'ECB', url: 'https://www.ecb.europa.eu/x', primaria: true}],
    opiniones: [{quien: codigos.personas[0].nombre, fecha: '2026-12-25', url: 'https://example.com/a', es: {dice: 'Cree que el euro es débil.', fuente: 'Pódcast', interes: codigos.personas[0].interes.es}, en: {dice: 'Thinks the euro is weak.', fuente: 'Podcast', interes: codigos.personas[0].interes.en}}],
  }],
  notas: {descartado: [], instrucciones: [], grupos: [codigos.personas[0].grupo], lector: 'WebFetch'},
});
const p = (f) => (b) => f(b.puntos[0]);
const MALOS = {
  'sobra revisado': (b) => { b.revisado = true; },
  'sobra alias': (b) => { b.alias = 'yo'; },
  'sobra html': p((x) => { x.html = ''; }),
  'falta en': p((x) => { delete x.en; }),
  'está vacío': p((x) => { x.en.lectura = ''; }),
  'caracteres': p((x) => { x.es.hecho = 'Hola <b>'; }),
  'caracteres ': p((x) => { x.es.hecho = 'Hola\u200b'; }),
  'lleva un enlace': p((x) => { x.es.hecho = 'Mira www.example.com'; }),
  'recomendación': p((x) => { x.es.lectura = 'Conviene comprar oro.'; }),
  'recomendación ': p((x) => { x.en.lectura = 'Investors should buy gold.'; }),
  'recomendación  ': p((x) => { x.opiniones[0].es.dice = 'Es buen momento para vender.'; }),
  'últimos 1 días': p((x) => { x.fecha = '2026-12-27'; }),
  'no existe ladrillo': p((x) => { x.activos = ['ladrillo']; }),
  'no toca ningún': p((x) => { x.activos = []; x.escenarios = []; }),
  'no es un https': p((x) => { x.fuentes[0].url = 'javascript:alert(1)'; }),
  'no es un https ': p((x) => { x.fuentes[0].url = 'https://127.0.0.1/x'; }),
  'no es un https  ': p((x) => { x.opiniones[0].url = 'https://a:b@example.com/'; }),
  'dos medios distintos': p((x) => { x.fuentes = [1, 2].map((n) => ({es: 'M', en: 'M', url: 'https://www.example.com/' + n, primaria: false})); }),
  'últimos 7 días': p((x) => { x.opiniones[0].fecha = '2026-12-20'; }),
  'debe empezar como en personas.json': p((x) => { x.opiniones[0].es.interes = 'Ninguno.'; }),
  'lista de 0 a 5': (b) => { b.puntos = Array(6).fill(b.puntos[0]); },
  'notas': (b) => { delete b.notas; },
  'notas.lector': (b) => { b.notas.lector = 'curl'; },
  'y lector': (b) => { delete b.notas.lector; },
  'sobra grupo': p((x) => { x.opiniones[0].grupo = 'analista'; }),
  'solo las de': (b) => { b.notas.grupos.push('esceptico'); },
  'notas.grupos: falta': (b) => { b.notas.grupos = []; },
  'notas.grupos: no existe': (b) => { b.notas.grupos.push('otro'); },
  'como en personas.json': p((x) => { x.opiniones[0].quien += ', economista'; }),
  'lleve su nota fija': p((x) => { x.es.lectura = 'Aschenbrenner cree que habrá más chips.'; }),
};
const fallos = [];
const espera = (nombre, ok) => { if (!ok) fallos.push(nombre); };
const lanza = (f) => { try { f(); return ''; } catch (e) { return e.message; } };

espera('el borrador bueno pasa: ' + fallosBorrador(bueno(), codigos), !fallosBorrador(bueno(), codigos).length);
for (const [texto, rompe] of Object.entries(MALOS)) { const b = bueno(); rompe(b); espera('se rechaza: ' + texto, fallosBorrador(b, codigos).some((f) => f.includes(texto.trim()))); }
const lunes = {...bueno(), fecha: '2026-12-28'}; lunes.puntos[0].fecha = '2026-12-25';
espera('los lunes, 72 horas', !fallosBorrador(lunes, codigos).length);
const opinion = bueno(); Object.assign(opinion.puntos[0], {fuentes: [], fecha: '2026-12-25'}); opinion.puntos[0].es.hecho = opinion.puntos[0].en.hecho = '';
espera('un punto solo con una opinión', !fallosBorrador(opinion, codigos).length);
espera('un informe sin nada relevante', !fallosBorrador({...bueno(), puntos: []}, codigos).length);

const mano = {revisado: true, alias: 'Prueba', hoy: HOY}, sola = {revisado: false, hoy: HOY};
const con = (nombre) => { const x = codigos.personas.find((y) => y.nombre === nombre); return {quien: nombre, fecha: '2026-12-25', url: 'https://example.com/b', es: {dice: 'Ve límites.', fuente: 'Blog', interes: x.interes.es}, en: {dice: 'Sees limits.', fuente: 'Blog', interes: x.interes.en}}; };
const dos = bueno(); dos.puntos[0].opiniones = [con('Leopold Aschenbrenner'), con('Paul Kedrosky')]; dos.notas.grupos = ['industria', 'esceptico'];
espera('opiniones de dos grupos: ' + fallosBorrador(dos, codigos), !fallosBorrador(dos, codigos).length);
const [industria, esceptico] = anade([], dos, sola, codigos)[0].puntos[0].opiniones;
espera('cada opinión lleva su grupo', industria.grupo === 'industria' && esceptico.grupo === 'esceptico');
espera('Aschenbrenner lleva siempre su nota fija', /Citadel/.test(industria.nota?.es) && /Citadel/.test(industria.nota?.en) && industria.nota.fuentes.length > 0 && esceptico.nota === null);
const sinNota = anade([], dos, sola, codigos); sinNota[0].puntos[0].opiniones[0].nota = null;
espera('sin su nota fija no se publica', fallosPublicados(sinNota, codigos).some((f) => f.includes('nota fija')));
espera('un informe automático no lleva el alias de nadie', /alias de nadie/.test(lanza(() => anade([], bueno(), {...sola, alias: 'Prueba'}, codigos))));
espera('«automático» marca uno sin revisar', !fallosPublicados(anade([], bueno(), {...sola, alias: 'automático'}, codigos), codigos).length);
espera('«automático» no vale como revisado', /alias/.test(lanza(() => anade([], bueno(), {...mano, alias: 'Automatico'}, codigos))));
const lista = anade([{fecha: '2026-11-01', revisado: true, alias: 'Prueba', puntos: []}], bueno(), mano, codigos);
espera('se publica, sin las notas y sin los de más de 30 días', lista.length === 1 && lista[0].alias === 'Prueba' && !('notas' in lista[0]) && !fallosPublicados(lista, codigos).length);
espera('uno sin revisar queda marcado', anade([], bueno(), sola, codigos)[0].revisado === false);
espera('uno sin revisar no sustituye a otro', /no sustituye/.test(lanza(() => anade(lista, bueno(), sola, codigos))));
espera('uno sin revisar con instrucciones ocultas se para', /instrucciones/.test(lanza(() => anade([], {...bueno(), notas: {descartado: [], instrucciones: ['x'], grupos: [codigos.personas[0].grupo], lector: 'WebFetch'}}, sola, codigos))));
espera('sin alias no hay revisado', /alias/.test(lanza(() => anade([], bueno(), {...mano, alias: ''}, codigos))));
espera('un borrador viejo no se publica', /hoy es/.test(lanza(() => anade([], bueno(), {...mano, hoy: '2027-01-02'}, codigos))));

espera('con otro lector no se publica, ni revisado', [mano, sola].every((x) => { const b = bueno(); b.notas.lector = 'curl'; return /sin-lector/.test(lanza(() => anade([], b, x, codigos))); }));
const vacio = anadeSinGenerar([], HOY);
espera('sin lector se publica solo la línea', vacio.length === 1 && !vacio[0].puntos.length && vacio[0].incidencia === 'sin_generar' && !fallosPublicados(vacio, codigos).length);
espera('la línea no sustituye a un informe', /ya hay/.test(lanza(() => anadeSinGenerar(lista, HOY))));
espera('un informe sí sustituye a la línea', anade(vacio, bueno(), sola, codigos).length === 1 && !anade(vacio, bueno(), sola, codigos)[0].incidencia);
espera('la nota de otro lector no vale en otra fecha', fallosPublicados([{...lista[0], revisado: false, alias: '', incidencia: 'otro_lector'}], codigos).some((f) => f.includes('solo con WebFetch')));
espera('la línea no lleva puntos', fallosPublicados([{...anade([], bueno(), sola, codigos)[0], incidencia: 'sin_generar'}], codigos).some((f) => f.includes('sin puntos')));
espera('al informe del 30 dic 2026 no se le quita la nota', fallosPublicados([{fecha: '2026-12-30', revisado: false, alias: 'automático', puntos: []}], codigos).some((f) => f.includes('le falta la nota')));

if (fallos.length) { console.error(fallos.map((f) => 'FALLO  ' + f).join('\n')); process.exit(1); }
console.log('Informe del día: ' + (Object.keys(MALOS).length + 24) + ' pruebas correctas.');
