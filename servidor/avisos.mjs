// Avisos que suenan en el móvil (Web Push), solo con lo que trae Node.
// Cifrado según RFC 8291 (aes128gcm) e identificación del servidor según RFC 8292 (VAPID).
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';

const b64 = (b) => Buffer.from(b).toString('base64url');
const hkdf = (ikm, sal, info, n) => Buffer.from(hkdfSync('sha256', ikm, sal, info, n));

/** Cifra el mensaje para un móvil. `privada` y `sal` solo se fijan en las pruebas. */
export function cifrar(texto, p256dh, auth, { privada, sal = randomBytes(16) } = {}) {
  const movil = Buffer.from(p256dh, 'base64url');
  const ecdh = createECDH('prime256v1');
  if (privada) ecdh.setPrivateKey(Buffer.from(privada, 'base64url')); else ecdh.generateKeys();
  const mia = ecdh.getPublicKey();
  const ikm = hkdf(ecdh.computeSecret(movil), Buffer.from(auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), movil, mia]), 32);
  const c = createCipheriv('aes-128-gcm', hkdf(ikm, sal, 'Content-Encoding: aes128gcm\0', 16), hkdf(ikm, sal, 'Content-Encoding: nonce\0', 12));
  const cifrado = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const cabecera = Buffer.alloc(5);
  cabecera.writeUInt32BE(4096);
  cabecera[4] = mia.length;
  return Buffer.concat([sal, cabecera, mia, cifrado]);
}

export function nuevasClaves() {
  const e = createECDH('prime256v1');
  e.generateKeys();
  return { publica: b64(e.getPublicKey()), privada: b64(e.getPrivateKey()) };
}

export function firmaVapid(claves, endpoint, sub, ahora) {
  const pub = Buffer.from(claves.publica, 'base64url');
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: claves.privada, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } });
  const datos = `${b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(ahora / 1000) + 12 * 3600, sub }))}`;
  return `vapid t=${datos}.${b64(sign('sha256', Buffer.from(datos), { key, dsaEncoding: 'ieee-p1363' }))}, k=${claves.publica}`;
}

// Solo se envía a los servicios de avisos de los navegadores: así nadie puede usar el servidor para llamar a otro sitio
const SERVICIOS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|web\.push\.apple\.com|notify\.windows\.com)$/;
export function destinoValido(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && endpoint.length <= 1000 && SERVICIOS.test(u.hostname);
  } catch { return false; }
}
function movilValido(p256dh, auth) {
  if (!/^[\w-]{87}$/.test(p256dh) || !/^[\w-]{22}$/.test(auth)) return false;
  try { const e = createECDH('prime256v1'); e.generateKeys(); e.computeSecret(Buffer.from(p256dh, 'base64url')); return true; } catch { return false; }
}

/** Entrega real. Devuelve el código que contesta el servicio de avisos. */
export async function enviarPush(endpoint, cabeceras, cuerpo) {
  const r = await fetch(endpoint, { method: 'POST', headers: cabeceras, body: cuerpo, redirect: 'error', signal: AbortSignal.timeout(10000) });
  return r.status;
}

export function crearAvisos({ db, ahora, fallo, enviar = enviarPush }) {
  const q = (sql) => db.prepare(sql);
  const limite = new Map(); // avisos de prueba: uno cada 20 s por persona
  function claves() {
    const v = q("SELECT valor FROM ajustes WHERE clave = 'vapid'").get();
    if (v) return JSON.parse(v.valor);
    const n = nuevasClaves();
    q("INSERT INTO ajustes (clave, valor) VALUES ('vapid', ?)").run(JSON.stringify(n));
    return n;
  }

  function apuntar(p, c, origen) {
    const { endpoint, p256dh, auth } = c;
    if (typeof endpoint !== 'string' || !destinoValido(endpoint) || !movilValido(String(p256dh), String(auth))) fallo(400, 'Este móvil no permite avisos');
    q('INSERT OR REPLACE INTO avisos (endpoint, persona, p256dh, auth, origen, creada) VALUES (?, ?, ?, ?, ?, ?)').run(endpoint, p.id, p256dh, auth, origen, ahora());
    q('DELETE FROM avisos WHERE persona = ? AND endpoint NOT IN (SELECT endpoint FROM avisos WHERE persona = ? ORDER BY creada DESC LIMIT 3)').run(p.id, p.id);
    return { hecho: true };
  }
  const quitar = (p, c) => { q('DELETE FROM avisos WHERE persona = ? AND endpoint = ?').run(p.id, String(c.endpoint)); return { hecho: true }; };
  const olvidar = (persona) => q('DELETE FROM avisos WHERE persona = ?').run(persona);

  /** Entrega a un móvil. Devuelve si el servicio de avisos lo ha aceptado. */
  async function entregar(d, titulo, texto) {
    try {
      const estado = await enviar(d.endpoint, {
        TTL: '172800', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
        Authorization: firmaVapid(claves(), d.endpoint, d.origen, ahora()),
      }, cifrar(JSON.stringify({ titulo, texto }), d.p256dh, d.auth));
      // el móvil ya no quiere avisos o la app se ha borrado
      if (estado === 404 || estado === 410) q('DELETE FROM avisos WHERE endpoint = ?').run(d.endpoint);
      else if (estado >= 300) console.warn(`Aviso no entregado (${estado}) a ${new URL(d.endpoint).hostname}`);
      return estado < 300;
    } catch (e) { console.warn(`Aviso no enviado: ${e.message}`); return false; }
  }

  /** Manda el aviso a todos los móviles de esas personas. No hace esperar a nadie ni falla. */
  async function mandar(personas, titulo, texto) {
    const envios = [];
    for (const id of new Set(personas)) {
      for (const d of q("SELECT a.* FROM avisos a JOIN personas p ON p.id = a.persona WHERE a.persona = ? AND p.estado != 'bloqueada'").all(id)) envios.push(entregar(d, titulo, texto));
    }
    await Promise.all(envios);
  }

  /** Aviso de prueba al móvil que lo pide, diciendo la verdad de si ha salido */
  function probar(p, c) {
    const d = q('SELECT * FROM avisos WHERE persona = ? AND endpoint = ?').get(p.id, String(c.endpoint)) || fallo(409, 'Activa primero los avisos');
    if (ahora() - (limite.get(p.id) || 0) < 20000) fallo(429, 'Espera unos segundos');
    limite.set(p.id, ahora());
    return entregar(d, 'GSW YourZone', 'Los avisos funcionan en este móvil.').then((bien) => (bien ? { hecho: true } : fallo(502, 'El servicio de avisos no lo ha aceptado')));
  }

  return { clave: () => ({ clave: claves().publica }), apuntar, quitar, olvidar, mandar, probar };
}
