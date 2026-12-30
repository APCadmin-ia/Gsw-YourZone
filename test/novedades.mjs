// Días de oficina, avisos al móvil, calendarios publicados y copias de seguridad.
import assert from 'node:assert';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const { abrirBase } = await import('../servidor/base.mjs');
const { crearApp } = await import('../servidor/app.mjs');
const { crearEstatico } = await import('../servidor/estatico.mjs');
const { cifrar, destinoValido } = await import('../servidor/avisos.mjs');
const { copiaDiaria, listaCopias } = await import('../servidor/copias.mjs');
const S = await import('../servidor/seguridad.mjs');

let n = 0; const t = async (nombre, f) => { try { await f(); n++; } catch (e) { console.error('FALLA:', nombre); throw e; } };

// vector oficial del apéndice A del RFC 8291
await t('el cifrado de los avisos sigue el estándar', () => {
  const r = cifrar('When I grow up, I want to be a watermelon',
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg',
    { privada: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', sal: Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url') });
  assert.ok(r.toString('base64url').startsWith('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6c'));
});
await t('solo se envía a los servicios de avisos', () => {
  for (const bien of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x']) assert.ok(destinoValido(bien), bien);
  for (const mal of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.malo.es/x', 'https://fcm.googleapis.com:8080/x', 'https://a@fcm.googleapis.com/x', 'no']) assert.ok(!destinoValido(mal), mal);
});

// ---------- servidor de verdad ----------
let reloj = Date.UTC(2027, 0, 5, 9);
const carpeta = await mkdtemp(join(tmpdir(), 'gsw-nov-'));
const carpetaCopias = join(carpeta, 'copias');
const db = abrirBase(join(carpeta, 'gsw.db'));
const enviados = []; let respuesta = 201;
const app = crearApp({ db, ahora: () => reloj, carpetaCopias, enviar: async (endpoint, cabeceras, cuerpo) => { enviados.push({ endpoint, cabeceras, cuerpo }); return respuesta; } });
const estatico = crearEstatico(new URL('..', import.meta.url).pathname, 'x', app.calendarios);
const srv = createServer((req, res) => (req.url.startsWith('/v1/') ? app.manejar(req, res) : estatico(req, res)));
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${srv.address().port}`;
async function pedir(metodo, ruta, { cuerpo, llave } = {}) {
  const r = await fetch(base + ruta, { method: metodo, headers: { ...(cuerpo ? { 'content-type': 'application/json' } : {}), ...(llave ? { authorization: `Bearer ${llave}` } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const bytes = Buffer.from(await r.arrayBuffer());
  let datos = null; try { datos = JSON.parse(bytes.toString()); } catch { /* archivo */ }
  return { estado: r.status, datos, bytes, tipo: r.headers.get('content-type') };
}
function persona(id, { nombre = id, tipo = 'relevos', zona = 'Hornos', relevo = 'B', rol = null } = {}) {
  const llave = S.nuevaLlave();
  db.prepare("INSERT INTO personas (id, nombre, tipo, zona, relevo, rol, estado, alta) VALUES (?, ?, ?, ?, ?, ?, 'activa', 0)").run(id, nombre, tipo, zona, tipo === 'relevos' ? relevo : null, rol);
  db.prepare('INSERT INTO sesiones (hash, persona, creada) VALUES (?, ?, 0)').run(S.huella(llave), id);
  return llave;
}
const ofi = persona('ofi', { nombre: 'Olga Oficina', tipo: 'oficina', zona: 'Oficinas' });
const obr = persona('obr', { nombre: 'Oscar Obrero' });
const jefe = persona('jefe', { nombre: 'Julia Jefa', rol: 'jefe' });
const ev = persona('ev', { nombre: 'Eva Eventual', tipo: 'eventual' });
const secreto = S.nuevoSecreto();
db.prepare('INSERT INTO admin (id, clave, secreto) VALUES (1, ?, ?)').run(S.cifrarClave('una-clave-larga-de-prueba'), secreto);
const admin = (await pedir('POST', '/v1/admin/entrar', { cuerpo: { clave: 'una-clave-larga-de-prueba', codigo: S.totp(secreto, S.pasoActual(reloj)) } })).datos.llave;
const nuevoId = () => S.nuevaLlave().slice(0, 24);
const pide = (llave, fecha, tipo = 'libre') => pedir('POST', '/v1/solicitudes', { llave, cuerpo: { id: nuevoId(), tipo, fecha } });

await t('horario de oficina apunta días laborables, sin aprobación', async () => {
  const r = await pide(ofi, '2027-03-02'); // martes
  assert.equal(r.estado, 200); assert.equal(r.datos.estado, 'apuntada');
  assert.equal((await pide(ofi, '2027-03-06')).estado, 400); // sábado
  assert.equal((await pide(ofi, '2027-03-25')).estado, 400); // festivo
  assert.equal((await pide(ofi, '2027-01-04')).estado, 400); // pasado
  assert.equal((await pide(ofi, '2029-03-02')).estado, 400); // sin calendario
  assert.equal((await pide(ev, '2027-03-02')).estado, 403);
  const res = (await pedir('GET', '/v1/admin/resumen', { llave: admin })).datos;
  assert.deepEqual(res.apuntadas.map((x) => [x.nombre, x.fecha]), [['Olga Oficina', '2027-03-02']]);
});

// un móvil que puede recibir avisos y descifrarlos
function movil(nombre) {
  const e = createECDH('prime256v1'); e.generateKeys();
  const auth = Buffer.alloc(16, 7);
  return {
    datos: { endpoint: `https://fcm.googleapis.com/fcm/send/${nombre}`, p256dh: e.getPublicKey().toString('base64url'), auth: auth.toString('base64url') },
    abrir(cuerpo) {
      const sal = cuerpo.subarray(0, 16), largo = cuerpo[20], suya = cuerpo.subarray(21, 21 + largo), cifrado = cuerpo.subarray(21 + largo);
      const h = (ikm, s, info, l) => Buffer.from(hkdfSync('sha256', ikm, s, info, l));
      const ikm = h(e.computeSecret(suya), auth, Buffer.concat([Buffer.from('WebPush: info\0'), e.getPublicKey(), suya]), 32);
      const d = createDecipheriv('aes-128-gcm', h(ikm, sal, 'Content-Encoding: aes128gcm\0', 16), h(ikm, sal, 'Content-Encoding: nonce\0', 12));
      d.setAuthTag(cifrado.subarray(-16));
      const claro = Buffer.concat([d.update(cifrado.subarray(0, -16)), d.final()]);
      assert.equal(claro.at(-1), 2);
      return JSON.parse(claro.subarray(0, -1).toString());
    },
  };
}
const mJefe = movil('jefe'), mObr = movil('obr');
const tic = () => new Promise((ok) => setTimeout(ok, 30));

await t('avisa al mando de una solicitud y a la persona de la respuesta', async () => {
  assert.equal((await pedir('POST', '/v1/avisos', { llave: jefe, cuerpo: { ...mJefe.datos, endpoint: 'https://malo.es/x' } })).estado, 400);
  assert.equal((await pedir('POST', '/v1/avisos', { llave: jefe, cuerpo: mJefe.datos })).estado, 200);
  assert.equal((await pedir('POST', '/v1/avisos', { llave: obr, cuerpo: mObr.datos })).estado, 200);
  const cal = JSON.parse(await readFile(new URL('../data/calendario_2027.json', import.meta.url), 'utf8'));
  const fecha = `2027-03-${String([...cal.relevos.B['03']].findIndex((c) => 'MTN'.includes(c)) + 1).padStart(2, '0')}`;
  const s = await pide(obr, fecha); await tic();
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].endpoint, mJefe.datos.endpoint);
  assert.match(mJefe.abrir(enviados[0].cuerpo).texto, /^Oscar Obrero pide día libre el /);
  // la firma del servidor es válida para la clave que se le da al móvil
  const { clave } = (await pedir('GET', '/v1/avisos/clave', { llave: jefe })).datos;
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(enviados[0].cabeceras.Authorization);
  assert.equal(k, clave);
  const [c, p, firma] = jwt.split('.'), pub = Buffer.from(clave, 'base64url');
  const llavePub = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(verify('sha256', Buffer.from(`${c}.${p}`), { key: llavePub, dsaEncoding: 'ieee-p1363' }, Buffer.from(firma, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(p, 'base64url')).aud, 'https://fcm.googleapis.com');
  await pedir('POST', `/v1/solicitudes/${s.datos.id}/responder`, { llave: jefe, cuerpo: { decision: 'aceptada', revision: s.datos.revision } }); await tic();
  assert.equal(mObr.abrir(enviados.at(-1).cuerpo).titulo, 'Solicitud aceptada');
});

await t('una petición rechazada no avisa y un móvil que ya no existe se olvida', async () => {
  const antes = enviados.length;
  assert.equal((await pide(obr, '2027-01-01')).estado >= 400, true); await tic();
  assert.equal(enviados.length, antes);
  respuesta = 410;
  assert.equal((await pedir('POST', '/v1/avisos/probar', { llave: obr, cuerpo: { endpoint: mObr.datos.endpoint } })).estado, 502);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM avisos WHERE persona = 'obr'").get().n, 0);
  respuesta = 201;
});

await t('falta «puedo» no borra los días que el eventual no puede', async () => {
  await pedir('POST', '/v1/disponibilidad', { llave: ev, cuerpo: { fecha: '2027-03-02', puedo: false } });
  assert.equal((await pedir('POST', '/v1/disponibilidad', { llave: ev, cuerpo: { fecha: '2027-03-02' } })).estado, 400);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM no_disponible').get().n, 1);
});

await t('publica un calendario válido y lo reparte', async () => {
  const c = JSON.parse(await readFile(new URL('../data/calendario_2027.json', import.meta.url), 'utf8'));
  const nuevo = { ...c, 'año': 2028 };
  for (const r of Object.keys(nuevo.relevos)) nuevo.relevos[r] = { ...nuevo.relevos[r], '02': nuevo.relevos[r]['02'] + 'L' }; // bisiesto
  nuevo.festivos = [];
  assert.equal((await pedir('POST', '/v1/admin/calendarios', { llave: obr, cuerpo: nuevo })).estado, 401);
  assert.equal((await pedir('POST', '/v1/admin/calendarios', { llave: admin, cuerpo: { 'año': 2028 } })).estado, 400);
  const r = await pedir('POST', '/v1/admin/calendarios', { llave: admin, cuerpo: nuevo });
  assert.equal(r.estado, 200, JSON.stringify(r.datos));
  assert.deepEqual((await pedir('GET', '/data/indice.json')).datos.calendarios, [2027, 2028]);
  assert.equal((await pedir('GET', '/data/calendario_2028.json')).datos['año'], 2028);
  assert.equal((await pide(ofi, '2028-03-01')).estado, 200); // miércoles del año nuevo
  await pedir('POST', '/v1/admin/calendarios/2028/retirar', { llave: admin, cuerpo: {} });
  assert.deepEqual((await pedir('GET', '/data/indice.json')).datos.calendarios, [2027]);
  assert.equal((await pedir('GET', '/data/calendario_2028.json')).estado, 404);
});

await t('copia diaria: una por día y como mucho 14', async () => {
  for (let i = 0; i < 16; i++) copiaDiaria(db, carpetaCopias, reloj + i * 864e5);
  copiaDiaria(db, carpetaCopias, reloj + 15 * 864e5);
  assert.equal(listaCopias(carpetaCopias).length, 14);
  assert.equal((await readdir(carpetaCopias)).length, 14);
  const copia = new DatabaseSync(join(carpetaCopias, listaCopias(carpetaCopias).at(-1)), { readOnly: true });
  assert.equal(copia.prepare('SELECT COUNT(*) n FROM personas').get().n, 4); copia.close();
});

await t('la copia para bajar lleva los datos pero ninguna clave del panel', async () => {
  assert.equal((await pedir('GET', '/v1/admin/copia', { llave: obr })).estado, 401);
  const r = await pedir('GET', '/v1/admin/copia', { llave: admin });
  assert.equal(r.estado, 200); assert.equal(r.tipo, 'application/octet-stream');
  const vapid = JSON.parse(db.prepare("SELECT valor FROM ajustes WHERE clave = 'vapid'").get().valor);
  for (const secreta of [secreto, vapid.privada, mJefe.datos.endpoint]) assert.ok(!r.bytes.includes(secreta));
  assert.ok(r.bytes.includes('Oscar Obrero'));
  const archivo = join(carpeta, 'bajada.db'); await writeFile(archivo, r.bytes);
  const copia = new DatabaseSync(archivo, { readOnly: true });
  assert.equal(copia.prepare('SELECT COUNT(*) n FROM admin').get().n, 0); copia.close();
});

srv.close(); db.close();
await rm(carpeta, { recursive: true, force: true });
console.log(`Novedades: ${n} pruebas correctas.`);
