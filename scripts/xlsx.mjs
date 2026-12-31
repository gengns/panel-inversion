// Lee archivos .zip y .xlsx sin dependencias. Lo usan historico.mjs y seguimiento.mjs.
import {inflateRawSync} from 'node:zlib';

// Archivos de un .zip o un .xlsx.
export function abreZip(b) {
  let p = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (p < 0) throw new Error('no es un zip');
  const n = b.readUInt16LE(p + 10), out = {};
  p = b.readUInt32LE(p + 16);
  for (let i = 0; i < n; i++) {
    const metodo = b.readUInt16LE(p + 10), largo = b.readUInt32LE(p + 20), ln = b.readUInt16LE(p + 28), le = b.readUInt16LE(p + 30), lc = b.readUInt16LE(p + 32), o = b.readUInt32LE(p + 42);
    const ini = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28), trozo = b.subarray(ini, ini + largo);
    out[b.toString('utf8', p + 46, p + 46 + ln)] = () => (metodo ? inflateRawSync(trozo) : trozo).toString('utf8');
    p += 46 + ln + le + lc;
  }
  return out;
}
// Lee una hoja de un .xlsx: una lista de filas {columna: valor}.
export function hoja(zip, archivo, cadenas) {
  return [...zip[archivo]().matchAll(/<row [\s\S]*?<\/row>/g)].map((fila) => {
    const c = {};
    for (const m of fila[0].matchAll(/<c r="([A-Z]+)\d+"([^>]*[^>\/])?>(?:(?!<\/c>)[\s\S])*?<v>([^<]*)<\/v>/g)) c[m[1]] = /t="s"/.test(m[2] || '') ? cadenas[+m[3]].trim() : m[3];
    return c;
  });
}
const textoPlano = (x) => x.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
export const cadenasDe = (zip) => [...zip['xl/sharedStrings.xml']().matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textoPlano(m[1]));
