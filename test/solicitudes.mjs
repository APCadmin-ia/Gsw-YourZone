// El móvil contra un servidor de verdad: cola sin conexión, anular a medio enviar y calendario local.
import assert from 'node:assert';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// copia de la app apuntando a un servidor local
const raiz = await mkdtemp(join(tmpdir(), 'gsw-'));
for (const d of ['js', 'servidor', 'data', 'package.json']) await cp(new URL(`../${d}`, import.meta.url), join(raiz, d), { recursive: true });
const { abrirBase } = await import(pathToFileURL(join(raiz, 'servidor/base.mjs')));
const { crearApp } = await import(pathToFileURL(join(raiz, 'servidor/app.mjs')));
const Sg = await import(pathToFileURL(join(raiz, 'servidor/seguridad.mjs')));
const db = abrirBase();
const srv = createServer(crearApp({ db, ahora: () => Date.UTC(2027, 0, 5, 9) }).manejar);
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const conf = join(raiz, 'js/config.js');
await writeFile(conf, (await readFile(conf, 'utf8')).replace("URL_SERVIDOR = ''", `URL_SERVIDOR = 'http://127.0.0.1:${srv.address().port}'`));

const almacen = new Map();
globalThis.localStorage = { getItem: (k) => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, String(v)), removeItem: (k) => almacen.delete(k) };
const llave = Sg.nuevaLlave();
db.prepare("INSERT INTO personas (id, nombre, tipo, zona, relevo, estado, alta) VALUES ('p1', 'Eva Prueba', 'relevos', 'Hornos', 'B', 'activa', 0)").run();
db.prepare("INSERT INTO sesiones (hash, persona, creada) VALUES (?, 'p1', 0)").run(Sg.huella(llave));
almacen.set('gsw2.perfil', JSON.stringify({ nombre: 'Eva Prueba', tipo: 'relevos', zona: 'Hornos', relevo: 'B' }));
almacen.set('gsw2.conexion', JSON.stringify({ llave, yo: { estado: 'activa' } }));

const red = globalThis.fetch;
let corta = '';  // 'antes' = no llega; 'despues' = llega pero se pierde la respuesta
globalThis.fetch = async (u, o) => {
  if (corta === 'antes') throw new Error('sin red');
  const r = await red(u, o);
  if (corta === 'despues') throw new Error('respuesta perdida');
  return r;
};
globalThis.window = undefined;
const SO = await import(pathToFileURL(join(raiz, 'js/solicitudes.js')));
const P = await import(pathToFileURL(join(raiz, 'js/personal.js')));
const enServidor = (fecha) => db.prepare('SELECT * FROM solicitudes WHERE fecha = ? ORDER BY creada DESC').get(fecha);
const resolver = async (fecha, estado) => { db.prepare('UPDATE solicitudes SET estado = ?, revision = revision + 1 WHERE fecha = ?').run(estado, fecha); await SO.refrescar(); };

// días con turno del relevo B
const [d1, d2, d3] = await (async () => {
  const cal = JSON.parse(await readFile(join(raiz, 'data/calendario_2027.json'), 'utf8'));
  return [...cal.relevos.B['03']].map((c, i) => ('MTN'.includes(c) ? `2027-03-${String(i + 1).padStart(2, '0')}` : null)).filter(Boolean);
})();

// sin red se queda en cola y sale después
corta = 'antes';
assert.equal(await SO.pedirDia('libre', d1), false);
assert.equal(SO.delDia(d1).estado, 'sin-enviar');
corta = '';
await SO.refrescar();
assert.equal(SO.delDia(d1).estado, 'pendiente');

// lo concedido respeta lo que ya había apuntado, y lo devuelve al anularse
const fecha = new Date(2027, 2, +d1.slice(8));
P.guardarCambio('B', fecha, { tipo: 'cambio', turno: 'N', nota: 'con José' });
await resolver(d1, 'aceptada');
assert.equal(P.cambios()[d1].tipo, 'libre');
almacen.delete('gsw2.solicitudes'); // p. ej. se vuelve a conectar el móvil
await resolver(d1, 'cancelada');
assert.deepEqual(P.cambios()[d1], { relevo: 'B', tipo: 'cambio', turno: 'N', nota: 'con José' });

// anular algo que llegó pero sin respuesta: también se anula en el servidor
corta = 'despues';
await SO.pedirDia('libre', d2);
assert.equal(enServidor(d2).estado, 'pendiente');
await SO.anular(SO.delDia(d2).id);
assert.equal(SO.delDia(d2), null);
corta = '';
await SO.refrescar();
assert.equal(enServidor(d2).estado, 'cancelada');

// anular algo que no llegó
corta = 'antes';
await SO.pedirDia('libre', d3);
await SO.anular(SO.delDia(d3).id);
corta = '';
await SO.refrescar();
assert.equal(SO.delDia(d3), null);
assert.equal(P.cambios()[d3], undefined);

// el turno que asigna el mando llega a «Mis días» del eventual, y sale si se quita
db.prepare("UPDATE personas SET tipo = 'eventual', relevo = NULL WHERE id = 'p1'").run();
almacen.set('gsw2.perfil', JSON.stringify({ nombre: 'Eva Prueba', tipo: 'eventual', zona: 'Hornos' }));
const E = await import(pathToFileURL(join(raiz, 'js/eventual.js')));
E.guardarTodas([{ fecha: '2027-04-07', turno: 'M', origen: 'propio' }]);
const poner = (fecha) => db.prepare("INSERT INTO turnos (persona, fecha, turno, zona, relevo, estado, creada) VALUES ('p1', ?, 'M', 'Hornos', 'B', 'pendiente', 0)").run(fecha);
poner('2027-04-06'); poner('2027-04-07');
await SO.refrescar();
assert.equal(E.jornadas().length, 2);
assert.equal(E.jornadas().filter((j) => j.origen === 'asignado').length, 1);
assert.equal(SO.recogerAvisos().filter((a) => a.startsWith('Te han asignado')).length, 1);
await SO.refrescar();
assert.equal(SO.recogerAvisos().length, 0); // no vuelve a avisar
const t = SO.turnos().mias.find((x) => x.fecha === '2027-04-06');
await SO.responderTurno(t.id, 'aceptada', t.version);
assert.equal(E.jornadas().length, 2);
db.prepare("UPDATE turnos SET estado = 'quitada', version = version + 1 WHERE fecha = '2027-04-06'").run();
await SO.refrescar();
assert.deepEqual(E.jornadas().map((j) => j.fecha), ['2027-04-07']);
assert.match(SO.recogerAvisos()[0], /quitado/);
// quitar y volver a asignar el mismo turno entre dos sincronizaciones no lo hace desaparecer
poner('2027-04-12');
await SO.refrescar();
db.prepare("UPDATE turnos SET estado = 'quitada', version = version + 1 WHERE fecha = '2027-04-12'").run();
poner('2027-04-12');
await SO.refrescar();
assert.equal(E.jornadas().filter((j) => j.fecha === '2027-04-12').length, 1);
// con 16 horas ya apuntadas no se añade un tercer turno
E.guardarTodas([...E.jornadas(), { fecha: '2027-04-14', turno: 'T', origen: 'propio' }, { fecha: '2027-04-14', turno: 'N', origen: 'propio' }]);
poner('2027-04-14');
await SO.refrescar();
assert.equal(E.jornadas().filter((j) => j.fecha === '2027-04-14').length, 2);

srv.close();
await rm(raiz, { recursive: true, force: true });
console.log('Solicitudes y turnos: 5 pruebas correctas.');
