// Servidor: alta, permisos, recuperación, panel y límites. Arranca un servidor de verdad en memoria.
import assert from 'node:assert';
import { createServer } from 'node:http';
const { abrirBase } = await import('../servidor/base.mjs');
const { crearApp } = await import('../servidor/app.mjs');
const S = await import('../servidor/seguridad.mjs');

let reloj = Date.UTC(2027, 0, 5, 9, 0, 0);
const db = abrirBase();
const app = crearApp({ db, origenes: ['https://app.prueba'], ahora: () => reloj });
const srv = createServer(app.manejar);
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const URL0 = `http://127.0.0.1:${srv.address().port}`;
let ipN = 0;
async function pedir(metodo, ruta, { cuerpo, llave, ip = '10.0.0.' + (++ipN % 250), origen, cabeceras = {} } = {}) {
  const r = await fetch(URL0 + ruta, {
    method: metodo,
    headers: { 'cf-connecting-ip': ip, ...(cuerpo ? { 'content-type': 'application/json' } : {}), ...(llave ? { authorization: `Bearer ${llave}` } : {}), ...(origen ? { origin: origen } : {}), ...cabeceras },
    body: cuerpo ? (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) : undefined,
  });
  const t = await r.text();
  return { estado: r.status, datos: t ? JSON.parse(t) : null, cab: r.headers };
}
let n = 0; const t = async (nombre, f) => { try { await f(); n++; } catch (e) { console.error('FALLA:', nombre); throw e; } };

// vector oficial del RFC 6238 (SHA-1, t = 59 s)
await t('el código del móvil sigue el estándar', () => assert.equal(S.totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082'));

const secreto = S.nuevoSecreto(), CLAVE = 'una-clave-larga-de-prueba';
await t('sin administrador configurado no se entra', async () => assert.equal((await pedir('POST', '/v1/admin/entrar', { cuerpo: { clave: CLAVE, codigo: '000000' } })).estado, 503));
db.prepare('INSERT INTO admin (id, clave, secreto) VALUES (1, ?, ?)').run(S.cifrarClave(CLAVE), secreto);
const codigoMovil = () => S.totp(secreto, S.pasoActual(reloj));
let admin;
const entrar = async () => { reloj += 30000; admin = (await pedir('POST', '/v1/admin/entrar', { cuerpo: { clave: CLAVE, codigo: codigoMovil() } })).datos.llave; };
const invitar = async () => (await pedir('POST', '/v1/admin/invitaciones', { llave: admin, cuerpo: { nota: 'prueba' } })).datos.codigo;
const hacer = async (id, accion, revision) => pedir('POST', `/v1/admin/personas/${id}/${accion}`, { llave: admin, cuerpo: { revision: revision ?? (await resumen()).personas.find((p) => p.id === id)?.revision } });
const movil = () => S.nuevaLlave();
const resumen = async () => (await pedir('GET', '/v1/admin/resumen', { llave: admin })).datos;
const ana = { nombre: 'Ana Prueba', tipo: 'relevos', zona: 'Hornos', relevo: 'B', rol: 'adjunto' };

await t('el panel pide contraseña y código, y el código no se repite', async () => {
  assert.equal((await pedir('GET', '/v1/admin/resumen')).estado, 401);
  assert.equal((await pedir('POST', '/v1/admin/entrar', { cuerpo: { clave: 'mal', codigo: codigoMovil() } })).estado, 403);
  const codigo = codigoMovil();
  const r = await pedir('POST', '/v1/admin/entrar', { cuerpo: { clave: CLAVE, codigo } });
  assert.equal(r.estado, 200); admin = r.datos.llave;
  assert.equal((await pedir('POST', '/v1/admin/entrar', { cuerpo: { clave: CLAVE, codigo } })).estado, 403);
});

let llaveAna, idAna;
await t('alta con código de un solo uso, pendiente y sin mando', async () => {
  const codigo = await invitar();
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: { ...ana, llave: movil(), codigo: 'NOVALE-1234' } })).estado, 403);
  llaveAna = movil();
  const r = await pedir('POST', '/v1/alta', { cuerpo: { ...ana, llave: llaveAna, codigo: codigo.toLowerCase() } });
  assert.equal(r.estado, 200);
  assert.equal(r.datos.yo.estado, 'pendiente'); assert.equal(r.datos.yo.rol, null);
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: { ...ana, llave: movil(), codigo } })).estado, 403);
  // si se perdió la respuesta, el mismo móvil puede repetir sin crear otra persona
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: { ...ana, llave: llaveAna, codigo } })).estado, 200);
  assert.equal((await resumen()).personas.length, 1);
  idAna = (await resumen()).personas[0].id;
});
await t('la invitación caduca y un dato malo no la gasta', async () => {
  const c1 = await invitar();
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: { ...ana, zona: 'Marte', llave: movil(), codigo: c1 } })).estado, 400);
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: { ...ana, zona: 'Oficinas', llave: movil(), codigo: c1 } })).estado, 400);
  reloj += 15 * 864e5; await entrar();
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: { ...ana, llave: movil(), codigo: c1 } })).estado, 403);
});
await t('al aprobar tiene el mando pedido; cambiar de zona lo quita hasta aprobarlo', async () => {
  await hacer(idAna, 'aprobar');
  assert.equal((await pedir('GET', '/v1/yo', { llave: llaveAna })).datos.rol, 'adjunto');
  const r = await pedir('POST', '/v1/yo/cambios', { llave: llaveAna, cuerpo: { ...ana, zona: 'Colada continua' } });
  assert.equal(r.datos.rol, null); assert.equal(r.datos.zona, 'Hornos'); assert.ok(r.datos.cambioPendiente);
  await hacer(idAna, 'aprobar');
  const yo = (await pedir('GET', '/v1/yo', { llave: llaveAna })).datos;
  assert.equal(yo.zona, 'Colada continua'); assert.equal(yo.rol, 'adjunto');
  assert.equal((await hacer(idAna, 'aprobar')).estado, 409);
});
await t('no se aprueba algo distinto de lo que se ha visto', async () => {
  await pedir('POST', '/v1/yo/cambios', { llave: llaveAna, cuerpo: { ...ana, zona: 'Colada continua', rol: null } });
  const visto = (await resumen()).personas[0].revision;
  await pedir('POST', '/v1/yo/cambios', { llave: llaveAna, cuerpo: { ...ana, rol: 'jefe' } });
  assert.equal((await hacer(idAna, 'aprobar', visto)).estado, 409);
  await hacer(idAna, 'quitar-mando');
  await hacer(idAna, 'aprobar');
  assert.equal((await pedir('GET', '/v1/yo', { llave: llaveAna })).datos.rol, null);
});
await t('una persona no puede usar el panel', async () => {
  assert.equal((await pedir('GET', '/v1/admin/resumen', { llave: llaveAna })).estado, 401);
  assert.equal((await pedir('POST', `/v1/admin/personas/${idAna}/borrar`, { llave: llaveAna, cuerpo: {} })).estado, 401);
});
await t('el uso se anota por persona y las secciones solo en total', async () => {
  await pedir('POST', '/v1/uso', { llave: llaveAna, cuerpo: { version: '3.7.0', plataforma: 'Android', instalada: true, secciones: { calendario: 3, inventada: 9, agente: -1 } } });
  const r = await resumen();
  assert.equal(r.activos7, 1); assert.equal(r.personas[0].dias30, 1); assert.ok(r.personas[0].instalada);
  assert.deepEqual(r.secciones.map((x) => ({ ...x })), [{ seccion: 'calendario', n: 3 }]);
});
await t('móvil perdido: el código nuevo anula el móvil antiguo', async () => {
  const { codigo } = (await hacer(idAna, 'recuperacion')).datos;
  const nueva = movil();
  assert.equal((await pedir('POST', '/v1/recuperar', { cuerpo: { codigo, llave: nueva } })).estado, 200);
  assert.equal((await pedir('GET', '/v1/yo', { llave: llaveAna })).estado, 401);
  llaveAna = nueva;
  assert.equal((await pedir('POST', '/v1/recuperar', { cuerpo: { codigo, llave: nueva } })).estado, 200);
  assert.equal((await pedir('POST', '/v1/recuperar', { cuerpo: { codigo, llave: movil() } })).estado, 403);
});
await t('bloquear corta el acceso al momento', async () => {
  await hacer(idAna, 'bloquear');
  assert.equal((await pedir('GET', '/v1/yo', { llave: llaveAna })).estado, 401);
  assert.equal((await hacer(idAna, 'recuperacion')).estado, 409);
  await hacer(idAna, 'desbloquear');
  assert.equal((await resumen()).personas[0].rol, null);
});
await t('borrar no deja datos de la persona', async () => {
  await hacer(idAna, 'borrar');
  for (const tabla of ['personas', 'sesiones', 'uso_dias']) assert.equal(db.prepare(`SELECT COUNT(*) n FROM ${tabla}`).get().n, 0, tabla);
});
await t('límites de intentos, tamaño, formato y origen', async () => {
  let ultimo;
  for (let i = 0; i < 12; i++) ultimo = await pedir('POST', '/v1/recuperar', { ip: '9.9.9.9', cuerpo: { codigo: 'x' } });
  assert.equal(ultimo.estado, 429);
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: 'x'.repeat(20000) })).estado, 413);
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: '[1]' })).estado, 400);
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: '{}', cabeceras: { 'content-type': 'text/plain' } })).estado, 415);
  assert.equal((await pedir('GET', '/v1/salud', { origen: 'https://otra.web' })).estado, 403);
  assert.equal((await pedir('GET', '/v1/salud', { origen: 'https://app.prueba' })).cab.get('access-control-allow-origin'), 'https://app.prueba');
  assert.equal((await pedir('OPTIONS', '/v1/uso', { origen: 'https://app.prueba' })).estado, 204);
});
await t('la sesión del panel caduca', async () => { reloj += 3 * 36e5; assert.equal((await pedir('GET', '/v1/admin/resumen', { llave: admin })).estado, 401); });

srv.close();
console.log(`Servidor: ${n} pruebas correctas.`);
