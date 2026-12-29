// Lectura de un RSS sin dependencias: campos de un <item> y texto sin HTML. Lo usan noticias.mjs y personas.mjs.
const ENTIDADES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…', ndash: '–', mdash: '—', euro: '€', iquest: '¿', iexcl: '¡', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ'};
export const decodifica = (t) => t.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (todo, e) => {
  if (e[0] !== '#') return ENTIDADES[e] ?? todo;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
});
export const campo = (xml, nombre) => {
  const m = xml.match(new RegExp('<' + nombre + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + nombre + '>'));
  if (!m) return '';
  const cdata = m[1].match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return (cdata ? cdata[1] : decodifica(m[1])).trim();
};
export const sinHtml = (t) => decodifica(t
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<a\b[^>]*>\s*Leer\s*<\/a>/gi, ' ')
  .replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
