// El móvil no pierde el acceso si se pierde la respuesta del servidor y luego se escribe mal el código.
import assert from 'node:assert';
const almacen = new Map();
globalThis.localStorage = { getItem: (k) => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, String(v)), removeItem: (k) => almacen.delete(k) };
const perfilPrueba = JSON.stringify({ nombre: 'Ana Prueba', tipo: 'relevos', zona: 'Hornos', relevo: 'B' });
almacen.set('gsw2.perfil', perfilPrueba);
let modo = 'corta';
const llaves = [];
globalThis.fetch = async (u, o) => {
  const c = JSON.parse(o.body); llaves.push(c.llave);
  if (modo === 'corta') throw new Error('sin red');
  if (c.codigo !== 'ABCDE23456') return { ok: false, status: 403, json: async () => ({ error: 'no vale' }) };
  return { ok: true, json: async () => ({ yo: { estado: 'pendiente' } }) };
};
const S = await import('../js/servidor.js');
await assert.rejects(S.recuperar('abcde-23456'));
modo = 'bien';
await assert.rejects(S.recuperar('---')); // solo signos: ni se envía ni se olvida nada
await assert.rejects(S.recuperar('ABCDE-2345X')); // errata
await S.recuperar('ABCDE-23456');
assert.equal(new Set(llaves).size, 1, 'siempre la misma llave');
assert.equal(S.conexion().llave, llaves[0]);
// un código rechazado a la primera no deja nada guardado
almacen.clear();
almacen.set('gsw2.perfil', perfilPrueba);
await assert.rejects(S.recuperar('MALO'));
assert.equal(S.conexion(), null);
// dos a la vez: el segundo espera, no toca la llave
almacen.clear();
almacen.set('gsw2.perfil', perfilPrueba);
const primero = S.recuperar('ABCDE-23456');
await assert.rejects(S.recuperar('MALO'), /Espera/);
await primero;
const buena = S.conexion().llave;
await assert.rejects(S.conectar('MALO'), /ya está conectado/);
assert.equal(S.conexion().llave, buena);
assert.ok(S.conexion().llave && S.conexion().yo);
console.log('Conexión: 3 pruebas correctas.');
