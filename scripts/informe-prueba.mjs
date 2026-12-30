// Prueba scripts/informe.mjs con un borrador bueno y con otros estropeados, uno por regla. Falla (salida 1) si alguno no da lo esperado.
// Uso: node scripts/informe-prueba.mjs
import {conTope, mira} from './informe-trae.mjs';
import {anade, anadeSinGenerar, codigosDelPanel, fallosBorrador, fallosPublicados} from './informe.mjs';
import {agenciaDe, cifrasDe} from './informe-cifras.mjs';

const codigos = await codigosDelPanel(), HOY = '2026-12-29'; // martes
const bueno = () => ({
  fecha: HOY,
  puntos: [{
    fecha: '2026-12-28', activos: ['oro'], escenarios: ['estanflacion'],
    es: {titular: 'El BCE debe reducir su balance más despacio', hecho: 'El banco central vende menos deuda.', lectura: 'Podría sostener la inflación.'},
    en: {titular: 'The ECB should reduce its balance sheet more slowly', hecho: 'The central bank sells less debt.', lectura: 'It could keep inflation up.'},
    fuentes: [{es: 'BCE', en: 'ECB', url: 'https://www.ecb.europa.eu/x', primaria: true, indirecta: false}],
    cifras: [],
    opiniones: [{quien: codigos.personas[0].nombre, fecha: '2026-12-25', url: 'https://example.com/a', cifras_propias: [], es: {dice: 'Cree que el euro es débil.', fuente: 'Pódcast', interes: codigos.personas[0].interes.es}, en: {dice: 'Thinks the euro is weak.', fuente: 'Podcast', interes: codigos.personas[0].interes.en}}],
  }],
  notas: {descartado: [], instrucciones: [], grupos: [codigos.personas[0].grupo], sin_verificar: [], lector: 'WebFetch'},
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
  'dos medios distintos': p((x) => { x.fuentes = [1, 2].map((n) => ({es: 'M', en: 'M', url: 'https://www.example.com/' + n, primaria: false, indirecta: false})); }),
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
let hechas = 0;
const espera = (nombre, ok) => { hechas++; if (!ok) fallos.push(nombre); };
const lanza = (f) => { try { f(); return ''; } catch (e) { return e.message; } };

espera('el borrador bueno pasa: ' + fallosBorrador(bueno(), codigos), !fallosBorrador(bueno(), codigos).length);
for (const [texto, rompe] of Object.entries(MALOS)) { const b = bueno(); rompe(b); espera('se rechaza: ' + texto, fallosBorrador(b, codigos).some((f) => f.includes(texto.trim()))); }
const lunes = {...bueno(), fecha: '2026-12-28'}; lunes.puntos[0].fecha = '2026-12-25';
espera('los lunes, 72 horas', !fallosBorrador(lunes, codigos).length);
const opinion = bueno(); Object.assign(opinion.puntos[0], {fuentes: [], fecha: '2026-12-25'}); opinion.puntos[0].es.hecho = opinion.puntos[0].en.hecho = '';
espera('un punto solo con una opinión', !fallosBorrador(opinion, codigos).length);
espera('un informe sin nada relevante', !fallosBorrador({...bueno(), puntos: []}, codigos).length);

// Cada cifra, con su fuente. Caso real, de la prueba de /informe del 30 dic 2026: la FHFA daba sus cifras y la del Case-Shiller salía solo de ZeroHedge.
const vivienda = () => {
  const b = bueno(), x = b.puntos[0];
  Object.assign(x, {
    activos: ['bonos', 'global'], escenarios: ['aterrizaje'], opiniones: [],
    es: {titular: 'El precio de la vivienda en EE. UU. bajó un 0,6 % en octubre', hecho: 'La FHFA publicó el 28 de diciembre que los precios bajaron un 0,6 % en octubre. En doce meses suben un 1,5 %.', lectura: 'De 1 a 10 años, podría frenar el gasto de las familias.'},
    en: {titular: 'US home prices fell 0.6% in October', hecho: 'The FHFA reported on December 28 that prices fell 0.6% in October. Over twelve months they are up 1.5%.', lectura: 'Over 10 years, it could slow household spending.'},
    fuentes: [{es: 'FHFA', en: 'FHFA', url: 'https://www.fhfa.gov/reports/house-price-index/2026/12', primaria: true, indirecta: false}],
    cifras: [{es: '0,6 %', en: '0.6%', fuentes: [1]}, {es: '1,5 %', en: '1.5%', fuentes: [1]}],
  });
  b.notas.grupos = [];
  return b;
};
const caseShiller = () => {
  const b = vivienda(), x = b.puntos[0];
  x.es.hecho += ' El índice Case-Shiller subió cerca de un 0,2 % en el mes.';
  x.en.hecho += ' The Case-Shiller index rose about 0.2% on the month.';
  x.fuentes.push({es: 'ZeroHedge', en: 'ZeroHedge', url: 'https://www.zerohedge.com/personal-finance/home-prices', primaria: false, indirecta: true});
  x.cifras.push({es: '0,2 %', en: '0.2%', fuentes: [2]});
  return b;
};
const rechaza = (nombre, b, t) => { const f = fallosBorrador(b, codigos); espera(nombre + ': ' + f, f.some((y) => y.includes(t))); };
const pasa = (nombre, b) => { const f = fallosBorrador(b, codigos); espera(nombre + ': ' + f, !f.length); };
const cambia = (hazB, f) => { const b = hazB(); f(b.puntos[0], b); return b; };
const medio = (n, indirecta = false) => ({es: 'Medio ' + n, en: 'Outlet ' + n, url: 'https://medio' + n + '.example.com/x', primaria: false, indirecta});
pasa('la vivienda, solo con la FHFA', vivienda());
rechaza('Case-Shiller leído solo en ZeroHedge', caseShiller(), '(«0,2 %»): solo sale de fuentes indirectas (ZeroHedge)');
espera('en ese caso falla esa cifra y ninguna más', fallosBorrador(caseShiller(), codigos).length === 1);
rechaza('Case-Shiller sin decir de dónde sale', cambia(caseShiller, (x) => { x.cifras.pop(); }), 'es.hecho: la cifra «0,2»');
rechaza('ZeroHedge declarado como medio normal', cambia(caseShiller, (x) => { x.fuentes[1].indirecta = false; }), 'zerohedge.com cuenta lo que publican otros');
rechaza('ZeroHedge declarado como fuente primaria', cambia(caseShiller, (x) => { Object.assign(x.fuentes[1], {primaria: true, indirecta: false}); }), 'zerohedge.com cuenta lo que publican otros');
rechaza('dos indirectas no suman', cambia(caseShiller, (x) => { x.fuentes.push(medio(3, true)); x.cifras[2].fuentes = [2, 3]; }), 'solo sale de fuentes indirectas');
rechaza('un medio y una indirecta no bastan', cambia(caseShiller, (x) => { x.fuentes.push(medio(3)); x.cifras[2].fuentes = [2, 3]; }), 'solo la da un medio');
pasa('con dos medios distintos, entra', cambia(caseShiller, (x) => { x.fuentes.push(medio(3), medio(4)); x.cifras[2].fuentes = [3, 4]; }));
pasa('con la fuente primaria, entra', cambia(caseShiller, (x) => { x.fuentes[1] = {es: 'S&P Cotality', en: 'S&P Cotality', url: 'https://www.spglobal.com/x', primaria: true, indirecta: false}; }));
pasa('fuera del punto y en «No he podido verificar», pasa', cambia(vivienda, (x, b) => { b.notas.sin_verificar.push({que: 'El Case-Shiller subió cerca de un 0,2 % en octubre', url: 'https://www.zerohedge.com/personal-finance/home-prices', motivo: 'Solo en ZeroHedge; no he encontrado la nota de S&P.'}); }));
rechaza('una duda sin motivo', cambia(vivienda, (x, b) => { b.notas.sin_verificar.push({que: 'x', url: 'https://example.com'}); }), 'notas.sin_verificar');
rechaza('falta sin_verificar', cambia(vivienda, (x, b) => { delete b.notas.sin_verificar; }), 'sin_verificar');
rechaza('una cifra solo en la lectura', cambia(vivienda, (x) => { x.en.lectura += ' Rates are at 5%.'; }), 'en.lectura: la cifra «5»');
rechaza('una cifra escrita con letras', cambia(vivienda, (x) => { x.es.lectura += ' Es el doble que antes.'; }), 'es.lectura: la cifra «doble»');
rechaza('una entrada con dos cifras', cambia(vivienda, (x) => { x.cifras = [{es: x.es.hecho.slice(45, 110), en: '0.6%', fuentes: [1]}]; }), 'junta varias cifras');
rechaza('la misma cifra dos veces en un texto', cambia(vivienda, (x) => { x.es.hecho += ' Otra zona bajó un 0,6 %.'; }), 'alarga el trozo');
rechaza('una cifra que no está en el texto', cambia(vivienda, (x) => { x.cifras.push({es: '9 %', en: '9%', fuentes: [1]}); }), 'no está tal cual');
rechaza('una fuente que no existe', cambia(vivienda, (x) => { x.cifras[0].fuentes = [2]; }), 'de 1 a 1');
rechaza('sin la lista de cifras', cambia(vivienda, (x) => { delete x.cifras; }), 'falta cifras');
// Una exclusiva de agencia, con una noticia inventada: entra con esa única fuente, dicha como «según Reuters» y con su marca.
const reuters = () => ({es: 'Reuters', en: 'Reuters', url: 'https://www.reuters.com/x', primaria: false, indirecta: false});
const exclusiva = () => cambia(vivienda, (x) => Object.assign(x, {
  es: {titular: 'Una empresa prepara un recorte, según Reuters', hecho: 'La empresa prepara un recorte del 10 % en EE. UU. este año, según Reuters. No lo ha confirmado.', lectura: 'Podría frenar la inversión.'},
  en: {titular: 'A company is preparing cuts, according to Reuters', hecho: 'The company is preparing a 10% cut in the U.S. this year, according to Reuters. It has not confirmed it.', lectura: 'It could slow investment.'},
  fuentes: [reuters()], cifras: [{es: '10 %', en: '10%', fuentes: [1]}],
}));
const alPublicar = (b) => anade([], b, {revisado: false, hoy: HOY}, codigos);
pasa('una exclusiva de agencia', exclusiva());
const [conMarca] = alPublicar(exclusiva())[0].puntos;
espera('la exclusiva lleva su marca, en el punto y en la cifra', conMarca.agencia === 'Reuters' && conMarca.cifras[0].agencia === 'Reuters');
espera('sin la marca no se publica', ['punto', 'cifra'].every((q) => { const r = alPublicar(exclusiva()), x = r[0].puntos[0]; (q === 'punto' ? x : x.cifras[0]).agencia = null; return fallosPublicados(r, codigos).some((f) => f.includes('marca de una sola fuente')); }));
rechaza('la marca no la pone el borrador', cambia(exclusiva, (x) => { x.agencia = 'Reuters'; }), 'sobra agencia');
rechaza('titular sin «según Reuters»', cambia(exclusiva, (x) => { x.es.titular = 'Una empresa prepara un recorte'; }), 'es.titular: solo lo publica Reuters');
rechaza('en inglés, sin «according to Reuters»', cambia(exclusiva, (x) => { x.en.hecho = 'The company is preparing a 10% cut.'; }), 'en.hecho: solo lo publica Reuters');
rechaza('la cifra, en otra frase sin atribuir', cambia(exclusiva, (x) => { x.es.hecho = 'Habrá un recorte del 10 %. La empresa calla, según Reuters.'; }), 'es.hecho: solo la publica Reuters');
rechaza('la cifra, en la lectura sin atribuir', cambia(exclusiva, (x) => { x.es.lectura = 'Un 10 % sería mucho.'; }), 'es.lectura: solo la publica Reuters');
rechaza('una agencia no es fuente primaria', cambia(exclusiva, (x) => { x.fuentes[0].primaria = true; }), 'es una agencia');
rechaza('una agencia que cuenta lo de otro', cambia(exclusiva, (x) => { x.fuentes[0].indirecta = true; }), 'solo sale de fuentes indirectas');
rechaza('una web con nombre parecido', cambia(exclusiva, (x) => { x.fuentes[0].url = 'https://noreuters.com/x'; }), 'solo la da un medio');
rechaza('una copia en otro medio, sin la agencia', cambia(exclusiva, (x) => { x.fuentes = [{...medio(3), es: 'Reuters, en Medio 3', en: 'Reuters, in Outlet 3'}]; }), 'solo la da un medio');
rechaza('varios que repiten a la agencia, sin ella', cambia(exclusiva, (x) => { x.fuentes = [medio(3, true), medio(4, true)]; x.cifras[0].fuentes = [1, 2]; }), 'solo sale de fuentes indirectas');
const marca = (b) => alPublicar(b)[0].puntos[0];
espera('quien la repite no la confirma', marca(cambia(exclusiva, (x) => { x.fuentes.push(medio(3, true)); x.cifras[0].fuentes = [1, 2]; })).agencia === 'Reuters');
espera('dos webs de la misma agencia son una', marca(cambia(exclusiva, (x) => { x.fuentes.push({...reuters(), url: 'https://es.reuters.com/x'}); x.cifras[0].fuentes = [1, 2]; })).agencia === 'Reuters');
espera('confirmada por otra agencia, sin marca', marca(cambia(exclusiva, (x) => { x.fuentes.push({es: 'AP', en: 'AP', url: 'https://apnews.com/x', primaria: false, indirecta: false}); x.cifras[0].fuentes = [1, 2]; })).agencia === null);
const mixta = cambia(caseShiller, (x) => { x.fuentes[1] = reuters(); x.es.hecho = x.es.hecho.replace('en el mes.', 'en el mes, según Reuters.'); x.en.hecho = x.en.hecho.replace('on the month.', 'on the month, according to Reuters.'); });
pasa('un hecho con fuente primaria y una cifra solo de agencia', mixta);
espera('entonces la marca va solo en esa cifra', marca(mixta).agencia === null && marca(mixta).cifras.map((x) => x.agencia).join() === ',,Reuters');
espera('cada agencia de la lista vale', ['www.reuters.com', 'apnews.com', 'www.afp.com', 'efe.com', 'www.bloomberg.com', 'www.europapress.es'].every((h) => agenciaDe(h.replace('www.', ''))));
const citada = (propias) => cambia(bueno, (x) => { x.opiniones[0].es.dice = 'Calcula que se vendieron 200.000 chips.'; x.opiniones[0].en.dice = 'Estimates that 200,000 chips were sold.'; x.opiniones[0].cifras_propias = propias; });
pasa('una opinión con su propio cálculo', citada([{es: '200.000', en: '200,000'}]));
rechaza('una opinión con una cifra sin declarar', citada([]), 'no está en cifras_propias');
const cuenta = (t, l, n, o) => espera('cifras de «' + t + '»: ' + n, cifrasDe(t, l, o).length === n);
cuenta('El 29 de diciembre, los días 24 y 25, en 2026, en octubre de 2026 y a las 20:00', 'es', 0);
cuenta('On December 24 and 25, on December 29, 2026, on the 29th, in 2027', 'en', 0);
cuenta('En diciembre 5,2 % y 2.000 millones, un 5,07 %, cientos de miles de millones y una quinta parte', 'es', 5);
cuenta('In May 5% of 2,000, hundreds of billions, one-fifth and 2000 chips', 'en', 5);
cuenta('De 1 a 10 años', 'es', 0, {plazo: true});
espera('publicado, conserva la fuente de cada cifra', anade([], vivienda(), {revisado: false, hoy: HOY}, codigos)[0].puntos[0].cifras[0].fuentes[0] === 1);
espera('publicado con una cifra mal, falla', fallosPublicados([{fecha: HOY, revisado: false, alias: '', puntos: caseShiller().puntos.map((x) => ({...x, agencia: null, cifras: x.cifras.map((c) => ({...c, agencia: null}))}))}], codigos).some((f) => f.includes('solo sale de fuentes indirectas')));

const mano = {revisado: true, alias: 'Prueba', hoy: HOY}, sola = {revisado: false, hoy: HOY};
const con = (nombre) => { const x = codigos.personas.find((y) => y.nombre === nombre); return {quien: nombre, fecha: '2026-12-25', url: 'https://example.com/b', cifras_propias: [], es: {dice: 'Ve límites.', fuente: 'Blog', interes: x.interes.es}, en: {dice: 'Sees limits.', fuente: 'Blog', interes: x.interes.en}}; };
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
espera('uno sin revisar con instrucciones ocultas se para', /instrucciones/.test(lanza(() => anade([], {...bueno(), notas: {descartado: [], instrucciones: ['x'], grupos: [codigos.personas[0].grupo], sin_verificar: [], lector: 'WebFetch'}}, sola, codigos))));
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

// Lo que llega del repositorio aparte (informe-trae.mjs).
const llega = (x) => { try { return mira(typeof x === 'string' ? x : JSON.stringify(x), HOY); } catch (e) { return e.message; } };
espera('informe de hoy', llega(bueno()) === 'informe');
espera('informe de ayer: nada', llega({...bueno(), fecha: '2000-01-01'}) === 'nada');
espera('informe de mañana: falla', /futura/.test(llega({...bueno(), fecha: '2999-01-01'})));
espera('aviso de que no hubo lector', llega({fecha: HOY, incidencia: 'sin_generar'}) === 'sin_generar');
espera('otra incidencia, o con algo más: falla', [{fecha: HOY, incidencia: 'otro_lector'}, {fecha: HOY, incidencia: 'sin_generar', puntos: []}].every((x) => /incidencia/.test(llega(x))));
espera('lo que no es un informe: falla', ['<html>', '[]', 'null', '"x"', '{}', '{"fecha":1}'].every((x) => /JSON|fecha/.test(llega(x))));
espera('demasiado grande: falla', /pesa/.test(llega(' '.repeat(60001))));
espera('demasiado grande sin decirlo: se corta', await conTope(new Response('x'.repeat(60001))).then(() => false, (e) => /pesa/.test(e.message)) && await conTope(new Response('año')) === 'año');

if (fallos.length) { console.error(fallos.map((f) => 'FALLO  ' + f).join('\n')); process.exit(1); }
console.log('Informe del día: ' + hechas + ' pruebas correctas.');
