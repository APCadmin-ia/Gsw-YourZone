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
// ---- Solicitudes de días libres y salidas
const alta = async (datos) => {
  const llave = movil();
  assert.equal((await pedir('POST', '/v1/alta', { cuerpo: { ...datos, llave, codigo: await invitar() } })).estado, 200);
  const p = (await resumen()).personas.find((x) => x.nombre === datos.nombre);
  await hacer(p.id, 'aprobar');
  return { llave, id: p.id };
};
const base = { tipo: 'relevos', zona: 'Hornos', relevo: 'B' };
let emp, adj, jefe, otroAdj, fechas;
const emp2 = () => ({ llave: movil() });
const cal = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/calendario_2027.json', import.meta.url)));
const conTurno = (r, mes, si = true) => [...cal.relevos[r][mes]].map((c, i) => ('MTN'.includes(c) === si ? `2027-${mes}-${String(i + 1).padStart(2, '0')}` : null)).filter(Boolean);
let idN = 0;
const solicitar = (p, tipo, fecha, id = `solicitud-prueba-${++idN}`) => pedir('POST', '/v1/solicitudes', { llave: p.llave, cuerpo: { id, tipo, fecha } });
const ver = async (p) => (await pedir('GET', '/v1/solicitudes', { llave: p.llave })).datos;
const responder = (p, s, decision) => pedir('POST', `/v1/solicitudes/${s.id}/responder`, { llave: p.llave, cuerpo: { decision, revision: s.revision } });

await t('cada mando ve su ámbito y solo responde donde puede', async () => {
  await entrar();
  emp = await alta({ ...base, nombre: 'Eva Prueba' });
  adj = await alta({ ...base, nombre: 'Adri Adjunto', rol: 'adjunto' });
  jefe = await alta({ ...base, nombre: 'Julia Jefa', zona: 'Colada continua', rol: 'jefe' });
  otroAdj = await alta({ ...base, nombre: 'Olga Otra', zona: 'Control de calidad', rol: 'adjunto' });
  fechas = conTurno('B', '03');
  const s = (await solicitar(emp, 'libre', fechas[0])).datos;
  assert.equal(s.estado, 'pendiente');
  assert.equal((await ver(emp)).equipo, null);
  assert.equal((await ver(adj)).equipo.solicitudes.length, 1);
  assert.equal((await ver(jefe)).equipo.solicitudes.length, 1);
  assert.equal((await ver(otroAdj)).equipo.solicitudes.length, 0);
  assert.equal((await responder(otroAdj, s, 'aceptada')).estado, 403);
  assert.equal((await responder(emp, s, 'aceptada')).estado, 403);
});
await t('gana la primera respuesta y se puede deshacer', async () => {
  const [s] = (await ver(adj)).equipo.solicitudes;
  assert.equal((await responder(adj, s, 'aceptada')).estado, 200);
  assert.equal((await responder(jefe, s, 'rechazada')).estado, 409);
  const [vista] = (await ver(emp)).mias;
  assert.equal(vista.estado, 'aceptada'); assert.equal(vista.por, 'Adri Adjunto (Adjunto)');
  const ahora = (await ver(jefe)).equipo.solicitudes[0];
  assert.equal((await ver(jefe)).equipo.personas.find((x) => x.nombre === 'Eva Prueba').libres['2027'], 1);
  assert.equal((await responder(jefe, ahora, '')).datos.estado, 'pendiente');
});
await t('nadie se aprueba a sí mismo: el adjunto va al jefe y lo del jefe queda apuntado', async () => {
  const a = (await solicitar(adj, 'medio', fechas[1])).datos;
  assert.equal((await responder(adj, a, 'aceptada')).estado, 403);
  assert.equal((await responder(jefe, a, 'aceptada')).estado, 200);
  const j = (await solicitar(jefe, 'libre', fechas[1])).datos;
  assert.equal(j.estado, 'apuntada');
  assert.equal((await responder(adj, j, 'rechazada')).estado, 403);
  assert.equal((await responder(jefe, j, 'aceptada')).estado, 403);
});
await t('repetir no duplica, y hay límites de día y de salidas', async () => {
  const r = await solicitar(emp, 'salida', fechas[2], 'solicitud-repetida-01');
  assert.equal(r.estado, 200);
  assert.equal((await solicitar(emp, 'salida', fechas[2], 'solicitud-repetida-01')).estado, 200);
  assert.equal((await solicitar(adj, 'salida', fechas[3], 'solicitud-repetida-01')).estado, 409);
  assert.equal((await solicitar(emp, 'libre', fechas[2])).estado, 409);
  assert.equal((await solicitar(emp, 'salida', fechas[3])).estado, 200);
  assert.equal((await solicitar(emp, 'salida', fechas[4])).estado, 409);
  assert.equal((await solicitar(emp, 'libre', conTurno('B', '03', false)[0])).estado, 400);
  assert.equal((await solicitar(emp, 'libre', '2027-02-31')).estado, 400);
  assert.equal((await solicitar(emp, 'libre', '2026-03-01')).estado, 400);
  assert.equal((await solicitar(emp, 'vacaciones', fechas[5])).estado, 400);
});
await t('deshacer un rechazo no salta el cupo de salidas', async () => {
  const meses = conTurno('B', '05');
  const [a, b, c] = [0, 1, 2].map((i) => meses[i]);
  const primera = (await solicitar(emp, 'salida', a)).datos;
  const visto = async () => (await ver(adj)).equipo.solicitudes.find((x) => x.id === primera.id);
  assert.equal((await responder(adj, await visto(), 'rechazada')).estado, 200);
  assert.equal((await solicitar(emp, 'salida', b)).estado, 200);
  assert.equal((await solicitar(emp, 'salida', c)).estado, 200);
  assert.equal((await responder(adj, await visto(), '')).estado, 409);
});
await t('solo cancela quien lo pidió', async () => {
  const s = (await ver(emp)).mias.find((x) => x.id === 'solicitud-repetida-01');
  assert.equal((await pedir('POST', `/v1/solicitudes/${s.id}/cancelar`, { llave: adj.llave, cuerpo: {} })).estado, 404);
  assert.equal((await pedir('POST', `/v1/solicitudes/${s.id}/cancelar`, { llave: emp.llave, cuerpo: {} })).datos.estado, 'cancelada');
  assert.ok(!(await ver(adj)).equipo.solicitudes.some((x) => x.id === s.id));
});
await t('al cambiar de relevo se anula lo pendiente; al borrar no quedan datos ni nombres', async () => {
  await pedir('POST', '/v1/yo/cambios', { llave: emp.llave, cuerpo: { ...base, nombre: 'Eva Prueba', relevo: 'C' } });
  await hacer(emp.id, 'aprobar');
  assert.ok((await ver(emp)).mias.every((x) => x.estado !== 'pendiente'));
  await hacer(jefe.id, 'borrar');
  assert.equal((await ver(adj)).mias[0].por, 'Jefe de relevo');
  await hacer(emp.id, 'borrar');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM solicitudes WHERE persona = ?').get(emp.id).n, 0);
});
await t('sin aprobar no se puede pedir', async () => {
  const llave = movil();
  await pedir('POST', '/v1/alta', { cuerpo: { ...base, nombre: 'Nico Nuevo', llave, codigo: await invitar() } });
  assert.equal((await solicitar({ llave }, 'libre', fechas[0])).estado, 403);
});
// ---- Eventuales
let ev;
const turnos = async (p) => (await pedir('GET', '/v1/turnos', { llave: p.llave })).datos;
const asignarT = (p, c) => pedir('POST', '/v1/turnos', { llave: p.llave, cuerpo: c });
const contestar = (p, a, decision, version = a.version) => pedir('POST', `/v1/turnos/${a.id}/responder`, { llave: p.llave, cuerpo: { decision, version } });
await t('el mando asigna en su zona y el eventual contesta', async () => {
  await entrar();
  ev = await alta({ nombre: 'Iván Eventual', tipo: 'eventual', zona: 'Hornos' });
  const jefa = await alta({ ...base, nombre: 'Jara Jefa', zona: 'Colada continua', rol: 'jefe' });
  assert.equal((await asignarT(emp2(), { persona: ev.id, fechas: ['2027-04-05'], turno: 'M', zona: 'Hornos' })).estado, 401);
  assert.equal((await asignarT(adj, { persona: ev.id, fechas: ['2027-04-05'], turno: 'M', zona: 'Mantenimiento' })).estado, 403);
  assert.equal((await asignarT(ev, { persona: ev.id, fechas: ['2027-04-05'], turno: 'M' })).estado, 403);
  assert.equal((await asignarT(adj, { persona: ev.id, fechas: ['2027-04-05', '2027-04-06'], turno: 'M' })).datos.hechas, 2);
  assert.equal((await asignarT(jefa, { persona: ev.id, fechas: ['2027-04-05'], turno: 'T', zona: 'Hornos' })).datos.hechas, 0);
  const [a, b] = (await turnos(ev)).mias;
  assert.equal(a.zona, 'Hornos'); assert.equal(a.estado, 'pendiente');
  assert.equal((await contestar(adj, a, 'aceptada')).estado, 404);
  assert.equal((await contestar(ev, a, 'aceptada', 99)).estado, 409);
  assert.equal((await contestar(ev, a, 'aceptada')).estado, 200);
  assert.equal((await contestar(ev, b, 'rechazada')).estado, 200);
  const eq = (await turnos(adj)).equipo;
  assert.deepEqual(eq.eventuales.find((x) => x.id === ev.id).ocupado, ['2027-04-05']);
  assert.deepEqual(eq.asignaciones.map((x) => x.estado), ['aceptada', 'rechazada']);
  assert.equal((await turnos(otroAdj)).equipo.asignaciones.length, 0);
  assert.equal((await pedir('POST', `/v1/turnos/${a.id}/quitar`, { llave: otroAdj.llave, cuerpo: {} })).estado, 403);
  assert.equal((await pedir('POST', `/v1/turnos/${a.id}/quitar`, { llave: jefa.llave, cuerpo: {} })).estado, 200);
  assert.equal((await turnos(ev)).mias[0].estado, 'quitada');
});
await t('los días que el eventual no puede no se le asignan', async () => {
  const d = (fecha, puedo) => pedir('POST', '/v1/disponibilidad', { llave: ev.llave, cuerpo: { fecha, puedo } });
  assert.equal((await d('2027-04-09', false)).estado, 200);
  assert.equal((await asignarT(adj, { persona: ev.id, fechas: ['2027-04-09'], turno: 'N' })).datos.hechas, 0);
  await d('2027-04-09', true);
  assert.equal((await asignarT(adj, { persona: ev.id, fechas: ['2027-04-09'], turno: 'N' })).datos.hechas, 1);
  assert.equal((await d('2027-04-09', false)).estado, 409);
  assert.equal((await d('2020-01-01', false)).estado, 400);
});
// ---- Notas y sugerencias
await t('las notas son de los mandos del relevo y solo las borra su autor', async () => {
  const poner = (p, texto, id) => pedir('POST', '/v1/notas', { llave: p.llave, cuerpo: { id, texto } });
  assert.equal((await poner(adj, 'Puente grúa parado', 'nota-prueba-000001')).estado, 200);
  assert.equal((await poner(adj, 'Puente grúa parado', 'nota-prueba-000001')).estado, 200);
  assert.equal((await poner(ev, 'no', 'nota-prueba-000002')).estado, 403);
  const vistas = (await pedir('GET', '/v1/notas', { llave: otroAdj.llave })).datos.notas;
  assert.equal(vistas.length, 1); assert.equal(vistas[0].mia, false);
  await pedir('POST', '/v1/notas/nota-prueba-000001/borrar', { llave: otroAdj.llave, cuerpo: {} });
  assert.equal((await pedir('GET', '/v1/notas', { llave: adj.llave })).datos.notas.length, 1);
  await pedir('POST', '/v1/notas/nota-prueba-000001/borrar', { llave: adj.llave, cuerpo: {} });
  assert.equal((await pedir('GET', '/v1/notas', { llave: adj.llave })).datos.notas.length, 0);
});
await t('las sugerencias llegan al panel con fotos y su estado vuelve a quien la envió', async () => {
  const foto = 'data:image/jpeg;base64,' + 'A'.repeat(100000);
  const s = { id: 's-0123456789abcdef', fecha: '2027-01-05', categoria: 'Seguridad', titulo: 'Barandilla', situacion: 'Falta', propuesta: 'Ponerla', fotos: [foto] };
  const enviar = (p, c) => pedir('POST', '/v1/sugerencias', { llave: p.llave, cuerpo: c });
  assert.equal((await enviar(adj, s)).datos.estado, 'revision');
  assert.equal((await enviar(adj, s)).datos.ok, true);
  assert.equal((await enviar(adj, { ...s, fecha: 'otra' })).datos.conflicto, true);
  assert.equal((await enviar(adj, { ...s, id: 's-0123456789abcde0', fotos: ['data:text/html;base64,AAAA'] })).datos.ok, false);
  assert.equal((await enviar({ llave: movil() }, s)).estado, 401);
  assert.equal((await resumen()).sugerencias.length, 1);
  assert.equal((await pedir('GET', `/v1/admin/sugerencias/${s.id}`, { llave: admin })).datos.fotos[0], foto);
  assert.equal((await pedir('GET', `/v1/admin/sugerencias/${s.id}`, { llave: adj.llave })).estado, 401);
  await pedir('POST', `/v1/admin/sugerencias/${s.id}`, { llave: admin, cuerpo: { estado: 'aprobada' } });
  const estado = await enviar(adj, { tipo: 'estado_sugerencias', consultas: [{ id: s.id }] });
  assert.equal(estado.datos.estados[0].estado, 'aprobada');
  assert.equal((await enviar(otroAdj, { tipo: 'estado_sugerencias', consultas: [{ id: s.id }] })).datos.estados.length, 0);
});
await t('la app de prueba solo entrega sus archivos y queda conectada a este servidor', async () => {
  const { crearEstatico } = await import('../servidor/estatico.mjs');
  const { fileURLToPath } = await import('node:url');
  const web = createServer(crearEstatico(fileURLToPath(new URL('..', import.meta.url)), 'abc1234'));
  await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
  const ver = async (ruta) => { const r = await fetch(`http://127.0.0.1:${web.address().port}${ruta}`); return { estado: r.status, texto: await r.text() }; };
  assert.equal((await ver('/')).estado, 200);
  assert.match((await ver('/js/config.js')).texto, /URL_SERVIDOR = globalThis\.location\?\.origin;[^]*/);
  assert.match((await ver('/js/config.js')).texto, /URL_REGISTRO = '';/);
  assert.match((await ver('/sw.js')).texto, /-prueba-abc1234'/);
  for (const r of ['/servidor/app.mjs', '/.ai/ESTADO.md', '/test/servidor.mjs', '/js/../servidor/app.mjs', '/js/%2e%2e/servidor/app.mjs', '/js%2f..%2f.git/config', '/package.json', '/js/']) assert.equal((await ver(r)).estado, 404, r);
  // todo lo que la app guarda para funcionar sin conexión tiene que estar permitido
  const lista = (await ver('/sw.js')).texto.match(/const ARCHIVOS = \[([^\]]+)\]/)[1].match(/'[^']+'/g).map((x) => x.slice(1, -1));
  for (const f of lista) assert.equal((await ver('/' + f.replace(/^\.\//, ''))).estado, 200, f);
  web.close();
});
await t('desde su propia dirección se puede hablar con el servidor, y desde otra no', async () => {
  const host = new URL(URL0).host;
  assert.equal((await pedir('GET', '/v1/salud', { origen: `https://${host}` })).estado, 200);
  assert.equal((await pedir('GET', '/v1/salud', { origen: 'https://otra.web' })).estado, 403);
});
await t('la sesión del panel caduca', async () => { reloj += 3 * 36e5; assert.equal((await pedir('GET', '/v1/admin/resumen', { llave: admin })).estado, 401); });

srv.close();
console.log(`Servidor: ${n} pruebas correctas.`);
