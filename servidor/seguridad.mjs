// Piezas de seguridad del servidor, solo con lo que trae Node.
import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';

export const huella = (t) => createHash('sha256').update(String(t)).digest('hex');
export const nuevaLlave = () => randomBytes(32).toString('base64url');
export const nuevoId = () => randomBytes(12).toString('base64url');

// Códigos que se dictan o copian a mano: sin 0/O ni 1/I/L
const LETRAS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const nuevoCodigo = () => Array.from({ length: 10 }, () => LETRAS[randomInt(LETRAS.length)]).join('').replace(/^(.{5})/, '$1-');
export const normalizarCodigo = (c) => String(c ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 20);

export function cifrarClave(clave, sal = randomBytes(16).toString('hex')) {
  return `${sal}:${scryptSync(String(clave), sal, 64, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('hex')}`;
}
export function claveCorrecta(clave, guardada) {
  const [sal] = String(guardada).split(':');
  const a = Buffer.from(cifrarClave(clave, sal)), b = Buffer.from(String(guardada));
  return a.length === b.length && timingSafeEqual(a, b);
}

// Código de 6 cifras del móvil (TOTP, RFC 6238): vale con Google Authenticator, Microsoft Authenticator, etc.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const nuevoSecreto = () => Array.from({ length: 32 }, () => B32[randomInt(32)]).join('');
function deBase32(t) {
  let bits = '';
  for (const c of t) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}
export function totp(secreto, paso) {
  const n = Buffer.alloc(8);
  n.writeBigUInt64BE(BigInt(paso));
  const h = createHmac('sha1', deBase32(secreto)).update(n).digest();
  const i = h[h.length - 1] & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1e6).padStart(6, '0');
}
export const pasoActual = (ahora) => Math.floor(ahora / 30000);
/** Devuelve el paso de tiempo que coincide (se admite ±30 s), o null. `ultimo` impide usar el mismo código dos veces. */
export function comprobarTotp(secreto, codigo, ahora, ultimo = 0) {
  const c = String(codigo ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  for (const d of [0, -1, 1]) {
    const paso = pasoActual(ahora) + d;
    if (paso > ultimo && timingSafeEqual(Buffer.from(totp(secreto, paso)), Buffer.from(c))) return paso;
  }
  return null;
}

/** Límite de intentos en memoria: como mucho `max` por `clave` cada `ventana` ms */
export function limitador(max, ventana) {
  const m = new Map();
  return (clave, ahora) => {
    if (m.size > 5000) for (const [k, v] of m) if (ahora - v.desde > ventana) m.delete(k);
    while (m.size > 20000) m.delete(m.keys().next().value); // tope de memoria
    let v = m.get(clave);
    if (!v || ahora - v.desde > ventana) { v = { desde: ahora, n: 0 }; m.set(clave, v); }
    return ++v.n <= max;
  };
}
