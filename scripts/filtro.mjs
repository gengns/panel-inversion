// Clasifica un titular por sus palabras. Solo mira el titular: la descripción del medio trae demasiado ruido.
// Las listas van en minúsculas y sin tildes. Se buscan palabras completas; un * al final admite cualquier terminación.
// Cada fallo que se corrija aquí se apunta en scripts/filtro-ejemplos.json, para que filtro-prueba.mjs avise si vuelve.

// Frases que se quitan del titular antes de buscar, porque dicen otra cosa.
const EXCLUSIONES = [
  'blue chip*', 'fed up', 'nvidia shield',
  'regla* de oro', 'edad de oro', 'siglo de oro', 'medalla* de oro', 'balon de oro', 'broche de oro', 'oportunidad de oro', 'oro liquido', 'gold medal*', 'gold standard',
  'medalla* de plata', 'bodas de plata', 'silver lining', 'red de cobre', 'redes de cobre',
  'luz al final', 'luz verde', 'dar a luz', 'da a luz', 'a la luz', 'sale a la luz', 'olive oil', 'aceite de oliva',
  'arma* nuclear*', 'guerra nuclear', 'submarino* nuclear*', 'familia nuclear', 'nuclear weapon*', 'nuclear war',
  // plata y cobre que no son el metal
  'mar del plata', 'rio de la plata', 'ciudad de la plata', 'via de la plata', 'ruta de la plata', 'silver lake', 'silver screen', 'silver economy', 'economia silver', 'generacion silver',
  'robo* de cobre', 'robar cobre', 'cable* de cobre', 'hilo* de cobre', 'se cobre', 'que cobre', 'que el cobre', 'quien cobre', 'no cobre', 'copper wire*', 'copper theft*', 'copper cable*',
  'salto* cuantico*', 'quantum leap*', 'fisica cuantica', 'mecanica cuantica', 'quantum physics', 'quantum mechanics',
  'bono social', 'bono cultural', 'bono joven', 'bono transporte',
];

// {si: palabras que bastan solas, con: {palabra ambigua: palabras que tienen que acompañarla en el titular}, sin: palabras que, si salen, descartan el grupo entero}
const METAL = ['precio*', 'onza*', 'lingote*', 'refugio', 'metal*', 'cotiza*', 'maximo*', 'minimo*', 'sube*', 'baja*', 'cae*', 'repunta*', 'invertir', 'inversor*', 'mina*', 'mineria', 'tonelada*', 'demanda', 'arancel*', 'bancos centrales', 'price*', 'ounce*', 'bullion', 'rally', 'record high', 'mine*', 'mining', 'tariff*', 'demand', 'oro', 'plata', 'cobre', 'gold', 'silver', 'copper'];
// Para la plata y el cobre hace falta un contexto más estricto: «plata» es también un puesto en un campeonato y «cobre», del verbo cobrar.
const VALE = ['precio*', 'onza*', 'lingote*', 'refugio', 'metal*', 'cotiza*', 'maximo*', 'minimo*', 'sube*', 'baja*', 'cae*', 'repunta*', 'inversor*', 'mina*', 'mineria', 'tonelada*', 'arancel*', 'price*', 'ounce*', 'bullion', 'rally', 'rallies', 'record high', 'mine', 'mines', 'miner*', 'mining', 'tariff*', 'futures'];
const DEPORTE = ['medalla*', 'medallero', 'medallista*', 'podio', 'olimpi*', 'campeonato*', 'mundial de', 'europeo de', 'atletismo', 'natacion', 'medal*', 'olympic*', 'championship*', 'podium'];
const COBRE = ['metal*', 'mina*', 'mineria', 'tonelada*', 'aluminio', 'litio', 'niquel', 'zinc', 'codelco', 'materias primas'];
const CUANTICA = ['comput*', 'ordenador*', 'procesador*', 'chip*', 'cubit*', 'qubit*', 'cifrado', 'criptografia', 'amenaza', 'ibm', 'ionq', 'rigetti', 'd-wave', 'startup*', 'encryption', 'cryptography', 'threat'];
const ATOMO = ['energia', 'energetic*', 'central', 'centrales', 'reactor*', 'residuo*', 'electric*', 'almaraz', 'cofrentes', 'asco', 'iberdrola', 'endesa', 'enresa', 'parque', 'apagon', 'centro* de datos', 'energy', 'power', 'plant', 'plants', 'waste', 'fusion', 'data center*', 'grid'];
const BELICO = ['iran', 'irani', 'iranies', 'iranian', 'tehran', 'teheran', 'arma', 'armas', 'armamento', 'arsenal', 'bomba*', 'misil*', 'guerra', 'ataque*', 'disuasion', 'corea del norte', 'pyongyang', 'otan', 'zaporiyia', 'weapon*', 'warhead*', 'missile*', 'bomb*', 'war', 'strike*', 'deterrent', 'north korea*', 'nato', 'zaporizhzhia'];
const CRIPTO = ['plataforma*', 'mercado*', 'inversor*', 'fondo*', 'mica', 'precio*', 'robo*', 'divisa*', 'token*', 'exchange*', 'market*', 'investor*', 'etf', 'etfs', 'price*', 'hacks', 'theft*', 'stolen', 'wallet*'];
const LUZ = ['precio*', 'factura*', 'recibo*', 'tarifa*', 'megavatio*', 'electric*', 'mercado mayorista'];
const CHIP = ['ia', 'ai', 'semiconductor*', 'nvidia', 'tsmc', 'asml', 'intel', 'amd', 'micron', 'samsung', 'huawei', 'export*', 'fabrica*', 'escasez', 'shortage*', 'crunch', 'china', 'taiwan', 'eeuu', 'trump', 'sector', 'industria', 'data center*', 'centro* de datos'];
const DEFICIT = ['publico', 'fiscal', 'presupuest*', 'gobierno', 'estado', 'pib', 'deuda', 'budget', 'federal', 'government'];
const DEPOSITO = ['banc*', 'remunera*', 'interes*', 'ahorro*', 'plazo', 'bce', 'rentab*', 'bank*', 'savings', 'rate*'];
const BONO = ['deuda', 'tesoro', 'interes*', 'rentab*', 'eeuu', 'ee uu', 'aleman*', 'espanol*', 'mercado*', 'anos', 'inversor*', 'emision*', 'emite*', 'coloca*', 'bancos centrales', 'bce', 'fed', 'soberano*'];

// En las fuentes dedicadas a la IA (`dedicada: true` en fuentes.json) hablar de IA no basta: el titular tiene que tocar
// además algo de estas listas. En las generalistas, si un titular de economía habla de IA, ya interesa.
// Amazon no está a propósito: suele salir como tienda. OpenAI y Anthropic tampoco: no cotizan.
const COTIZADAS = [
  'nvidia', 'microsoft', 'google', 'alphabet', 'aws', 'meta', 'apple', 'tesla', 'oracle', 'amd', 'intel', 'broadcom', 'qualcomm', 'samsung', 'sk hynix', 'ibm', 'salesforce', 'adobe', 'palantir', 'coreweave', 'cloudflare', 'palo alto networks', 'crowdstrike', 'servicenow', 'snowflake',
];
const ASUNTOS = [
  // chips y centros de datos
  'chip*', 'semiconductor*', 'tsmc', 'asml', 'micron', 'gpu*', 'data center*', 'datacenter*', 'centro* de datos',
  // inversión y financiación
  'invest*', 'funding', 'raise', 'raises', 'raised', 'raising', 'valuation*', 'valued', 'million', 'billion', 'trillion', 'ipo', 'acquire*', 'acquisition*', 'merger*', 'stock*', 'shares', 'shareholder*', 'revenue*', 'profit*', 'earnings', 'debt', 'bubble', 'inversion*', 'inversor*', 'invierte*', 'financiacion', 'valoracion', 'millones', 'bolsa', 'acciones', 'accionista*', 'adquiere*', 'adquisicion*', 'ingresos', 'beneficios', 'deuda', 'burbuja',
  // resultados
  'quarterly', 'sales', 'resultados', 'trimestre*', 'ventas',
  // empleo
  'job*', 'worker*', 'layoff*', 'hiring', 'employ*', 'unemployment', 'workforce', 'labor', 'empleo*', 'despid*', 'trabajador*', 'laboral*',
  // energía
  'energy', 'electric*', 'power grid*', 'power plant*', 'nuclear', 'gigawatt*', 'energia', 'energetic*', 'gigavatio*',
  // regulación
  'regulat*', 'law', 'laws', 'lawmaker*', 'legislation', 'bill', 'senate', 'congress', 'federal', 'white house', 'antitrust', 'export*', 'ban', 'bans', 'banned', 'lawsuit*', 'sue', 'sues', 'sued', 'regula*', 'ley', 'leyes', 'senado', 'congreso', 'gobierno*', 'antimonopolio', 'demanda', 'prohibe*', 'reglamento',
];
const PANEL = [...COTIZADAS, ...ASUNTOS];

const G = {
  ia: {si: ['ia', 'ai', 'inteligencia artificial', 'artificial intelligence', 'openai', 'anthropic'], dedicadas: PANEL},
  chips: {si: ['chips', 'semiconductor*', 'nvidia', 'micron', 'tsmc', 'asml', 'centro* de datos', 'data center*'], con: {chip: CHIP}},
  redes: {si: ['red electrica', 'redes electricas', 'power grid*']},
  emergentes: {si: ['emergentes', 'emerging markets', 'china', 'chino*', 'chinese', 'india', 'brasil', 'brazil', 'mexico', 'argentina', 'taiwan', 'corea', 'hang seng'], dedicadas: ASUNTOS},
  raras: {si: ['tierras raras', 'rare earth*']},
  oro: {si: ['metales preciosos', 'precious metals'], con: {oro: METAL, gold: METAL}, sin: DEPORTE},
  metales: {si: ['litio', 'lithium', 'uranio', 'uranium']},
  plata: {si: [], con: {plata: VALE, silver: VALE}, sin: DEPORTE},
  cobre: {si: ['el cobre', 'del cobre', 'al cobre', 'mina* de cobre', 'tonelada* de cobre', 'metales industriales', 'industrial metals', 'base metals'], con: {cobre: COBRE, copper: VALE.concat('codelco', 'supply', 'demand', 'aluminum', 'aluminium')}, sin: DEPORTE},
  cuantica: {si: ['computacion cuantica', 'ordenador* cuantico*', 'quantum comput*', 'qubit*'], con: {'cuantic*': CUANTICA, quantum: CUANTICA}},
  nuclear: {si: [], con: {'nuclear*': ATOMO, uranio: ['precio*', 'mina*', 'mineria', 'central', 'centrales', 'cameco', 'kazatomprom', 'suministro'], uranium: ['price*', 'mine', 'mines', 'mining', 'cameco', 'kazatomprom', 'supply']}, sin: BELICO},
  bitcoin: {si: ['bitcoin*', 'btc', 'criptomoneda*', 'criptodivisa*', 'criptoactivo*', 'cryptocurrenc*', 'crypto asset*'], con: {cripto: CRIPTO, crypto: CRIPTO}},
  deuda: {si: ['deuda publica', 'prima de riesgo', 'bund', 'treasury', 'treasuries', 'government bond*', 'sovereign debt'], con: {bono: BONO, bonos: BONO, 'deficit*': DEFICIT}},
  precios: {si: ['inflacion', 'inflation', 'ipc', 'consumer price*', 'personal income and outlays']},
  tipos: {si: ['tipos de interes', 'interest rate*', 'euribor', 'bce', 'ecb', 'fed', 'federal reserve', 'reserva federal', 'fomc', 'federal open market committee', 'monetary policy', 'politica monetaria', 'banco de japon', 'bank of japan', 'bancos centrales', 'central bank*']},
  liquidez: {si: ['letras del tesoro', 'money market*'], con: {'deposito*': DEPOSITO}},
  europa: {si: ['ibex*', 'euro stoxx', 'stoxx', 'dax', 'cac 40', 'bolsa espanola', 'bolsa europea', 'bolsas europeas', 'european equities', 'european stocks']},
  mundo: {si: ['wall street', 's&p 500', 'nasdaq', 'dow jones', 'msci', 'bolsa mundial', 'bolsas mundiales', 'stock market*', 'arancel*', 'tariff*']},
  energia: {si: ['petroleo', 'brent', 'opep', 'opec', 'gas natural', 'natural gas', 'ormuz', 'hormuz', 'electricidad', 'electricity', 'renovables', 'crude oil', 'oil price*'], con: {luz: LUZ, crudo: ['petroleo', 'barril*', 'precio*', 'iran', 'opep', 'ormuz']}},
};

// Bloques de la cartera: lo que sale en «Afecta a». Un titular lleva tres como mucho.
const BLOQUES = [
  [{es: 'Infraestructura de IA', en: 'AI infrastructure'}, [G.ia, G.chips, G.redes]],
  [{es: 'Emergentes', en: 'Emerging markets'}, [G.emergentes, G.raras]],
  [{es: 'Oro', en: 'Gold'}, [G.oro]],
  [{es: 'Deuda pública', en: 'Government bonds'}, [G.deuda, G.precios]],
  [{es: 'Liquidez', en: 'Cash'}, [G.tipos, G.liquidez]],
  [{es: 'Bolsa europea', en: 'European equities'}, [G.europa]],
  [{es: 'Bolsa mundial', en: 'Global equities'}, [G.mundo]],
  [{es: 'Plata', en: 'Silver'}, [G.plata]],
  [{es: 'Cobre', en: 'Copper'}, [G.cobre]],
  [{es: 'Computación cuántica', en: 'Quantum computing'}, [G.cuantica]],
  [{es: 'Energía nuclear', en: 'Nuclear energy'}, [G.nuclear]],
  [{es: 'Bitcoin', en: 'Bitcoin'}, [G.bitcoin]],
];

export const NOMBRES_BLOQUES = BLOQUES.map(([n]) => n);

// Temas del archivo de 30 días. Su texto está en i18n/, en `archivo.tema.*`.
const TEMAS = [
  ['ia', [G.ia, G.chips, G.redes]],
  ['tipos', [G.tipos, G.precios]],
  ['energia', [G.energia, G.nuclear]],
  ['metales', [G.oro, G.plata, G.cobre, G.metales, G.raras]],
  ['emergentes', [G.emergentes]],
  ['cuantica', [G.cuantica]],
  ['bitcoin', [G.bitcoin]],
];

const llano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const patron = (palabras, marcas = 'u') => new RegExp('(?<![\\p{L}\\p{N}])(?:' + palabras.map((p) =>
  p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '\\p{L}*')).join('|') + ')(?![\\p{L}\\p{N}])', marcas);

const FUERA = patron(EXCLUSIONES, 'gu');
const prepara = (grupos) => grupos.flatMap((g) => {
  const pruebas = [
    ...(g.si.length ? [((seguras, panel) => (t, dedicada) => seguras.test(t) && (!dedicada || !panel || panel.test(t)))(patron(g.si), g.dedicadas && patron(g.dedicadas))] : []),
    // La palabra ambigua no puede ser su propio contexto: se quita antes de buscarlo.
    ...Object.entries(g.con || {}).map(([p, contexto]) => {
      const suya = patron([p], 'gu'), otras = patron(contexto.filter((c) => c !== p));
      return (t) => t.search(suya) >= 0 && otras.test(t.replace(suya, ' '));
    }),
  ];
  const veto = g.sin && patron(g.sin); return veto ? pruebas.map((f) => (t, dedicada) => !veto.test(t) && f(t, dedicada)) : pruebas;
});
const LISTOS = BLOQUES.map(([nombre, grupos]) => [nombre, prepara(grupos)]);
const TEMAS_LISTOS = TEMAS.map(([id, grupos]) => [id, prepara(grupos)]);

// Relleno: titulares que salen a diario solo para dar la cotización («El precio del Bitcoin hoy») y predicciones de precio de estos activos. No se guardan en ningún sitio.
const DE_ESTOS = '(?:bitcoin|btc|ethereum|cripto(?:moneda|divisa|activo)?s?|plata|cobre|uranio|silver|copper|uranium|crypto(?:currenc(?:y|ies))?)';
const RELLENO = [
  `(?:precio|cotizacion|valor) (?:del?|de la|de las|de los) ${DE_ESTOS} hoy`, `^${DE_ESTOS},? (?:hoy|today)`, `${DE_ESTOS} price(?:s)? today`, `price of ${DE_ESTOS} today`,
  `(?:cuanto (?:vale|cuesta|valdra)|a cuanto (?:esta|cotiza)) .*${DE_ESTOS}`,
  `(?:prediccion(?:es)?|pronosticos?|precio objetivo) .*${DE_ESTOS}`, `${DE_ESTOS} .*(?:prediccion(?:es)?|pronosticos?|precio objetivo)`, `${DE_ESTOS} price (?:prediction|forecast|target)s?`, `price (?:prediction|forecast|target)s? .*${DE_ESTOS}`,
  `${DE_ESTOS} .*(?:llegara|alcanzara|valdra|podria (?:llegar|alcanzar|subir|caer|valer)|(?:could|will|may) (?:hit|reach|fall to|rise to)) .*\\d`,
].map((p) => new RegExp('(?<![\\p{L}\\p{N}])(?:' + p + ')', 'u'));
export const relleno = (titular) => RELLENO.some((p) => p.test(llano(titular)));

// Máximo por activo y día de los titulares que solo hablan de alguno de estos cinco, para que no tapen a los demás. Los que tocan también otro activo del panel entran siempre y no cuentan.
// `antes`: las direcciones ya guardadas, que tienen preferencia: así la lista no baila de una lectura a otra.
const CON_TOPE = new Set(BLOQUES.filter(([, [g]]) => [G.plata, G.cobre, G.cuantica, G.nuclear, G.bitcoin].includes(g)).map(([n]) => n.es));
export const MAX_POR_ACTIVO = 2;
const soloDe = (n, dedicada) => { const b = bloques(n.titular, 'es', dedicada); return b.length && b.every((x) => CON_TOPE.has(x)) ? b : null; };
export const esSolo = (n, dedicada = false) => !!soloDe(n, dedicada);
export function conTope(noticias, antes = new Set(), dedicadas = new Set()) {
  const van = {}, fuera = new Set();
  [...noticias].sort((a, b) => antes.has(b.url) - antes.has(a.url)).forEach((n) => {
    const b = soloDe(n, dedicadas.has(n.fuente)); if (!b) return; const claves = b.map((x) => n.fecha + x);
    if (claves.every((k) => van[k] >= MAX_POR_ACTIVO)) fuera.add(n); else claves.forEach((k) => { van[k] = (van[k] || 0) + 1; });
  });
  return noticias.filter((n) => !fuera.has(n));
}
const limpio = (titular) => llano(titular).replace(FUERA, ' ');

// `dedicada`: si el titular viene de una fuente dedicada a la IA.
export function bloques(titular, idioma, dedicada = false) {
  if (relleno(titular)) return [];
  const t = limpio(titular);
  return LISTOS.filter(([, pruebas]) => pruebas.some((p) => p(t, dedicada))).map(([n]) => n[idioma]).slice(0, 3);
}
// Vacío si no encaja en ninguno.
export const afecta = (titular, idioma, dedicada) => bloques(titular, idioma, dedicada).join(', ').replace(/, ([^,]*)$/, idioma === 'en' ? ' and $1' : ' y $1');

export function temas(titular, dedicada = false) {
  if (relleno(titular)) return [];
  const t = limpio(titular);
  return TEMAS_LISTOS.filter(([, pruebas]) => pruebas.some((p) => p(t, dedicada))).map(([id]) => id);
}

// Repetidos: el mismo titular, o casi (cuatro de cada cinco palabras), en fechas cercanas. Con cifras distintas no es el mismo.
const PARECIDO = 0.8, DIAS_REPETIDO = 3;
const palabras = (titular) => new Set(llano(titular).match(/[\p{L}\p{N}]+/gu) || []);
const cifras = (s) => [...s].filter((p) => /\d/.test(p)).sort().join(' ');
export function sinRepetidos(noticias) {
  const vistas = [];
  return noticias.filter((n) => {
    const a = palabras(n.titular), dia = Date.parse(n.fecha);
    const repetida = vistas.some((v) => {
      if (Math.abs(dia - v.dia) > DIAS_REPETIDO * 864e5 || cifras(a) !== cifras(v.a)) return false;
      const juntas = [...a].filter((p) => v.a.has(p)).length;
      return juntas / (a.size + v.a.size - juntas) >= PARECIDO;
    });
    if (!repetida) vistas.push({a, dia});
    return !repetida;
  });
}
