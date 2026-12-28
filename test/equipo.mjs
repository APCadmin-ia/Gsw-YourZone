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
  const s = Q.solicitudes('A');
  assert.ok(s.length === 6 && s.every((x) => D.trabaja(D.turno('A', D.deIso(x.fecha)))));
  assert.ok(Q.deMiAlcance({ rol: 'adjunto', zona: 'Colada continua' }, s).every((x) => x.zona === 'Colada continua'));
  assert.equal(Q.deMiAlcance({ rol: 'jefe' }, s).length, 6);
});
t('responder y deshacer', () => {
  Q.responder('s1', 'aceptada', 'Yo');
  assert.equal(Q.solicitudes('A')[0].respuesta.por, 'Yo');
  assert.equal(Q.pendientes(Q.solicitudes('A')).length, 4);
  Q.responder('s1', '', 'Yo');
  assert.equal(Q.solicitudes('A')[0].respuesta, null);
});
t('asignar eventuales: no dos veces el mismo día y se puede rechazar', () => {
  const dias = Q.proximosDias(Q.estado().base);
  assert.equal(Q.asignar('ev1', dias.slice(0, 2), 'M', 'Yo'), 2);
  assert.equal(Q.asignar('ev1', dias.slice(0, 2), 'N', 'Yo'), 0);
  assert.equal(Q.asignar('ev3', dias.slice(0, 3), 'M', 'Yo'), 2);
  assert.equal(Q.asignar('ev4', dias.slice(0, 4), 'M', 'Yo'), 0);
  Q.rechazarAsignacion('ev1', dias[0]);
  assert.equal(Q.estado().asignaciones.find((a) => a.eventual === 'ev1' && a.fecha === dias[0]).rechazada, true);
  Q.quitarAsignacion('ev1', dias[0]);
  assert.equal(Q.estado().asignaciones.length, 3);
});
t('acceso de pruebas', () => {
  Q.ponerPruebas({ rol: 'adjunto' });
  assert.equal(Q.quienMira({ nombre: 'X', relevo: '' }).zona, 'Colada continua');
  Q.ponerPruebas(null);
  assert.equal(Q.quienMira({ nombre: 'X', relevo: 'A', mando: null }), null);
});
console.log(`Mi equipo: ${n} pruebas correctas`);
