// «Mi equipo»: perfil de mando, alcance, solicitudes y asignación de eventuales.
import assert from 'node:assert';
import { readFile } from 'node:fs/promises';
const almacen = new Map();
globalThis.localStorage = { getItem: (k) => (almacen.has(k) ? almacen.get(k) : null), setItem: (k, v) => almacen.set(k, String(v)), removeItem: (k) => almacen.delete(k) };
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(await readFile(new URL('../' + u, import.meta.url))) });
const D = await import('../js/datos.js');
await D.cargar();
const Q = await import('../js/equipo.js');
const U = await import('../js/usuario.js');
const V = await import('../js/vista-previa.js');
globalThis.matchMedia = () => ({ matches: false });
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'prueba' }, configurable: true });
let n = 0; const t = (nombre, f) => { f(); n++; };
const base = { nombre: 'Ana Prueba', tipo: 'relevos', zona: 'Hornos', relevo: 'B' };

t('mando solo a relevos y adjunto solo en sus zonas', () => {
  assert.deepEqual(U.normalizarPerfil({ ...base, mando: { rol: 'adjunto' } }).mando, { rol: 'adjunto' });
  assert.equal(U.normalizarPerfil({ ...base, zona: 'Oficinas', mando: { rol: 'adjunto' } }).mando, null);
  assert.deepEqual(U.normalizarPerfil({ ...base, zona: 'Oficinas', mando: { rol: 'jefe' } }).mando, { rol: 'jefe' });
  assert.equal(U.normalizarPerfil({ ...base, tipo: 'eventual', mando: { rol: 'jefe' } }).mando, null);
  assert.equal(U.normalizarPerfil({ ...base, mando: { rol: 'otro' } }).mando, null);
});
t('guardar el perfil sin tocar mando lo conserva', () => {
  U.guardarPerfil({ ...base, mando: { rol: 'jefe' } });
  U.guardarPerfil({ nombre: 'Ana Prueba', tipo: 'relevos', zona: 'Hornos', relevo: 'C' });
  assert.deepEqual(U.perfil().mando, { rol: 'jefe' });
});
t('el adjunto ve su zona y el jefe todo; las solicitudes caen en días de trabajo', () => {
  const s = Q.solicitudes('A').filter((x) => x.id !== 's0');
  assert.ok(s.length === 6 && s.every((x) => D.trabaja(D.turno('A', D.deIso(x.fecha)))));
  assert.ok(Q.deMiAlcance({ rol: 'adjunto', zona: 'Colada continua' }, s).every((x) => x.zona === 'Colada continua'));
  assert.equal(Q.deMiAlcance({ rol: 'jefe' }, s).length, 6);
});
t('responder y deshacer, también la que venía aceptada de ejemplo', () => {
  const de = (id, r) => Q.solicitudes(r).find((x) => x.id === id);
  Q.responder('s1', 'aceptada', 'Yo');
  assert.equal(de('s1', 'A').respuesta.por, 'Yo');
  Q.responder('s1', '', 'Yo');
  assert.equal(de('s1', 'A').respuesta, null);
  const relevo = D.RELEVOS.find((r) => de('s0', r));
  assert.ok(relevo, 'algún relevo trabaja el primer día');
  assert.equal(de('s0', relevo).respuesta.decision, 'aceptada');
  Q.responder('s0', '', 'Yo');
  assert.equal(de('s0', relevo).respuesta, null);
});
t('en los ejemplos, la solicitud y la persona se reconocen como la misma', () => {
  const s = Q.solicitudes('A').find((x) => x.id === 's1');
  assert.equal(Q.clave(s), Q.clave(Q.EMPLEADOS.find((x) => x.nombre === s.nombre)));
});
t('asignar eventuales: no dos veces el mismo día, con zona y puesto, y quitar', () => {
  const base = D.deIso(Q.estado().base);
  const dias = [0, 1, 2, 3, 4].map((i) => D.iso(D.sumarDias(base, i)));
  const o = { zona: 'Hornos', puesto: 'horn-horno-cuchara' };
  assert.equal(Q.asignar('ev1', dias.slice(0, 2), 'M', 'Yo', o), 2);
  assert.equal(Q.asignar('ev1', dias.slice(0, 2), 'N', 'Yo', o), 0);
  assert.equal(Q.asignar('ev3', dias.slice(0, 3), 'M', 'Yo', o), 2);
  assert.equal(Q.asignar('ev4', dias.slice(0, 4), 'M', 'Yo', o), 0);
  assert.equal(Q.asignar('ev2', [dias[4], dias[4], '2000-01-01', 'x'], 'T', 'Yo', o), 1);
  assert.equal(Q.asignar('ev2', [dias[0]], 'T', 'Yo', { zona: 'Oficinas' }), 0);
  assert.equal(Q.asignar('ev2', [dias[0]], 'T', 'Yo'), 0);
  assert.equal(Q.deMiAlcance({ rol: 'adjunto', zona: 'Colada continua' }, Q.estado().asignaciones).length, 0);
  assert.equal(Q.deMiAlcance({ rol: 'jefe' }, Q.estado().asignaciones).length, 5);
  Q.quitarAsignacion('ev1', dias[0]);
  assert.equal(Q.estado().asignaciones.length, 4);
});
t('notas: se guardan, se ven las de otros y solo se borran las propias', () => {
  const m = { rol: 'adjunto', zona: 'Hornos', relevo: 'A', nombre: 'Yo Mismo' };
  assert.equal(Q.ponerNota(m, '   '), false);
  assert.equal(Q.ponerNota(m, ' Hola ', Date.now() + 1e10), true);
  const n = Q.notas()[0];
  assert.deepEqual([n.texto, n.autor, n.relevo], ['Hola', 'Yo Mismo', 'A']);
  assert.equal(Q.notas().length, 3);
  Q.borrarNota(n.id, 'Otra Persona');
  assert.equal(Q.notas().length, 3);
  Q.borrarNota(n.id, 'Yo Mismo');
  assert.equal(Q.notas().length, 2);
});
t('lo asignado no se pierde al renovar los ejemplos', () => {
  const o = JSON.parse(localStorage.getItem('gsw2.equipo'));
  o.base = '2000-01-01';
  localStorage.setItem('gsw2.equipo', JSON.stringify(o));
  assert.equal(Q.estado().asignaciones.length, 4);
  assert.equal(Q.estado().base, D.iso(Q.diaBase()));
});
t('saldo de cada persona: baja al aceptar y vuelve al deshacer', () => {
  const relevo = 'A', s1 = Q.solicitudes(relevo).find((x) => x.id === 's1'), mes = s1.fecha.slice(0, 7);
  const antes = Q.saldo(s1.nombre, relevo, mes);
  assert.equal(antes.total, D.diasLibres(relevo, +mes.slice(0, 4)));
  Q.responder('s1', 'aceptada', 'Yo');
  assert.equal(Q.saldo(s1.nombre, relevo, mes).libres, antes.libres - 1);
  Q.responder('s1', '', 'Yo');
  assert.deepEqual(Q.saldo(s1.nombre, relevo, mes), antes);
  for (const x of Q.EMPLEADOS) { const q = Q.saldo(x.nombre, relevo, mes); assert.ok(q.libres >= 0 && q.salidas >= 0 && q.salidas <= 2); }
});
t('días de cada eventual en el mes, y cuántos ya han llegado', () => {
  const todas = Q.estado().asignaciones.filter((a) => a.eventual === 'ev1');
  const mes = todas[0].fecha.slice(0, 7), del = todas.filter((a) => a.fecha.startsWith(mes));
  assert.deepEqual(Q.trabajoEventual('ev1', mes, Q.estado(), '2000-01-01'), { asignados: del.length, hechos: 0 });
  assert.deepEqual(Q.trabajoEventual('ev1', mes, Q.estado(), '2100-01-01'), { asignados: del.length, hechos: del.length });
});
t('lo asignado en la 3.4 (sin zona) no se pierde', () => {
  const antes = localStorage.getItem('gsw2.equipo');
  const fecha = D.iso(Q.diaBase());
  localStorage.setItem('gsw2.equipo', JSON.stringify({ base: fecha, asignaciones: [{ eventual: 'ev1', fecha, turno: 'M', por: 'Yo (Adjunto de Hornos)', rechazada: false }, { eventual: 'ev2', fecha, turno: 'T', por: 'Yo (Jefe de relevo)' }] }));
  assert.deepEqual(Q.estado().asignaciones.map((a) => a.zona), ['Hornos', 'Colada continua']);
  localStorage.setItem('gsw2.equipo', antes);
});
t('solo es mando quien tiene mando', () => {
  assert.equal(Q.quienMira({ nombre: 'X', relevo: 'A', mando: null }), null);
  assert.equal(Q.quienMira({ nombre: 'X', relevo: 'A', zona: 'Hornos', mando: { rol: 'jefe' } }).rol, 'jefe');
});
t('en una vista de prueba cada cosa va aparte', () => {
  assert.equal(V.claveDe('gsw2.perfil', null), 'gsw2.perfil');
  assert.equal(V.claveDe('gsw2.perfil', 'jefe'), 'vp.jefe.gsw2.perfil');
  assert.equal(V.claveDe('gsw2.equipo', 'jefe'), V.claveDe('gsw2.equipo', 'adjunto'));
  assert.equal(V.claveDe('gsw.tema', 'jefe'), 'gsw.tema');
  for (const k of Object.keys(V.VISTAS)) assert.ok(U.normalizarPerfil(V.PERFILES_PRUEBA[k]), k);
  assert.equal(U.normalizarPerfil(V.PERFILES_PRUEBA.adjunto).mando.rol, 'adjunto');
});
console.log(`Mi equipo: ${n} pruebas correctas`);
