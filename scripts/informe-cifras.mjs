// Busca las cifras de un texto del «Informe del día», para que scripts/informe.mjs compruebe que cada una dice de qué fuente sale.
// No cuentan como cifra las fechas, las horas ni el plazo de «1 a 10 años» de la lectura. Sí cuentan los números de un nombre (Gemini 4): se declaran igual.
// Límite: los números pequeños escritos con letras («tres meses») no se detectan; sí «el doble», «una quinta parte» o «cientos de miles de millones».
const MES = {
  es: '(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)(?!\\p{L})\\.?',
  en: '(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)(?!\\p{L})\\.?',
};
const FIN = '(?!\\d|[.,]\\d|\\s?[%€$])'; // para no tomar por fecha el 5 de «5,2 %»
const ANO = '(?:19[5-9]\\d|20[0-4]\\d|2050)' + FIN + '(?!\\s(?:mil|millones|million|billion|trillion|billones)(?!\\p{L}))';
const FECHAS = {
  es: [
    '(?<![\\d.,])\\d{1,2}(?:(?:, | y | al? |-|–)\\d{1,2})*(?: de)? ' + MES.es + '(?:,?(?: del?)? ' + ANO + ')?',
    '(?<!\\p{L})días? \\d{1,2}(?:(?:, | y | al? )\\d{1,2})*' + FIN,
    '(?<!\\p{L})(?:en|de|del|desde|hasta|para|año|años|a|al|entre|' + MES.es + ')(?: de)? ' + ANO + '(?:(?:-|–| y | a )' + ANO + ')?',
  ],
  en: [
    '(?<!\\p{L})' + MES.en + ' \\d{1,2}(?:(?:, | and |, and | to |-|–)\\d{1,2}(?!\\d))*' + FIN + '(?:, ' + ANO + ')?',
    '(?<!\\p{L})the \\d{1,2}(?:st|nd|rd|th)(?!\\p{L})',
    '(?<!\\p{L})(?:in|of|since|by|until|from|to|for|between|through|year|years|' + MES.en + ') ' + ANO + '(?:(?:-|–| and | to )' + ANO + ')?',
  ],
};
const HORA = '(?<![\\d:])\\d{1,2}:\\d{2}(?!\\d)';
const PLAZO = {es: '(?<!\\p{L})(?:de |entre )?1 (?:a|y) 10 años|(?<!\\p{L})a (?:5|10) años', en: '(?<!\\p{L})(?:1|one) (?:to|and) (?:10|ten) years|(?<!\\p{L})(?:over|in) (?:5|10) years'};
const NUMERO = '(?<![\\p{L}\\d])\\d+(?:[.,]\\d+)*';
const PALABRA = {
  es: '(?<!\\p{L})(?:mitad|dobles?|triples?|cuádruple|duplic\\p{L}+|triplic\\p{L}+|tercios?|(?:cuarta|quinta|sexta|séptima|octava|novena|décima|centésima) parte|(?:tres|dos) cuart(?:o|a)s(?: partes)?|(?:(?:cientos|miles|decenas|docenas) de(?!\\p{L}) ?)+)(?!\\p{L})',
  en: '(?<!\\p{L})(?:half|halve[sd]?|doubl(?:e|ed|es|ing)|tripl(?:e|ed|es|ing)|quadrupl(?:e|ed|es|ing)|twice|(?:one|two|three|four|a)[ -](?:thirds?|quarters?|fifths?|sixths?|eighths?|tenths?)(?: of)?|(?:hundreds|thousands|tens|dozens)(?: of (?:thousands|millions|billions))*|(?<!\\d )(?:millions|billions|trillions))(?!\\p{L})',
};

// Posiciones [inicio, fin) de las cifras de un texto.
export function cifrasDe(texto, idioma, {plazo = false} = {}) {
  let t = String(texto);
  for (const r of [...FECHAS[idioma], HORA, ...(plazo ? [PLAZO[idioma]] : [])]) t = t.replace(new RegExp(r, 'giu'), (m) => ' '.repeat(m.length));
  return [NUMERO, PALABRA[idioma]].flatMap((r) => [...t.matchAll(new RegExp(r, 'giu'))].map((m) => [m.index, m.index + m[0].trimEnd().length])).sort((a, b) => a[0] - b[0]);
}

// Las cifras que caen dentro de cada aparición de `trozo` en el texto; las apariciones sin ninguna entera no cuentan.
export function dentro(texto, trozo, cifras) {
  const r = [];
  for (let i = trozo ? texto.indexOf(trozo) : -1; i >= 0; i = texto.indexOf(trozo, i + 1)) {
    const suyas = cifras.filter(([a, b]) => a >= i && b <= i + trozo.length);
    if (suyas.length) r.push(suyas);
  }
  return r;
}

// Webs que cuentan lo que publican otros, o que son blogs: nunca valen como fuente de una cifra, se declaren como se declaren. No es una lista completa.
const INDIRECTAS = ['zerohedge.com', 'stocktitan.net', '247wallst.com', 'fool.com', 'seekingalpha.com', 'benzinga.com', 'msn.com', 'finance.yahoo.com', 'news.google.com', 'substack.com', 'medium.com'];
export const siempreIndirecta = (host) => INDIRECTAS.some((x) => host === x || host.endsWith('.' + x));

// Agencias con información propia: lo que solo publica una de ellas puede entrar con esa única fuente, marcado y dicho como «según la agencia».
// Vale solo su propia web: una copia en otro medio es un medio que repite. Si la noticia de la agencia cuenta lo de otro, va con indirecta: true y no vale.
const AGENCIAS = {'reuters.com': 'Reuters', 'apnews.com': 'AP', 'afp.com': 'AFP', 'efe.com': 'EFE', 'bloomberg.com': 'Bloomberg', 'europapress.es': 'Europa Press'};
export const agenciaDe = (host) => Object.entries(AGENCIAS).find(([x]) => host === x || host.endsWith('.' + x))?.[1] || null;

const SEGUN = {es: 'según (?:la agencia )?', en: 'according to (?:the )?(?:news agency )?'};
export const atribuye = (texto, agencia, idioma) => new RegExp('(?<!\\p{L})' + SEGUN[idioma] + agencia + '(?!\\p{L})', 'iu').test(texto);
// La frase donde está la posición `i`. Los puntos de las abreviaturas no la cortan.
export function fraseDe(texto, i) {
  const t = texto.replace(/EE\. UU\.|U\.S\.|U\.K\.|(?<!\p{L})(?:Inc|Corp|Co|Mr|Ms|Dr|Sr|Sra|No|núm|aprox)\./gu, (m) => m.replace(/[. ]/g, '_'));
  let a = 0;
  for (const m of t.matchAll(/[.!?]["»”)]?\s+/g)) { if (m.index + m[0].length > i) return texto.slice(a, m.index + 1); a = m.index + m[0].length; }
  return texto.slice(a);
}
