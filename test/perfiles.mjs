// Pruebas de la versión 2: perfiles (oficina y eventual), copia en Excel, agente personal y asignaciones.
// Uso: node test/perfiles.mjs   (ref = miércoles 10 de marzo de 2027)
import { readFileSync } from 'node:fs';
globalThis.fetch = async (u) => ({ json: async () => JSON.parse(readFileSync(new URL('../' + u, import.meta.url))) });
const D = await import('../js/datos.js');
await D.cargar();
const O = await import('../js/oficina.js');
const E = await import('../js/eventual.js');
const AP = await import('../js/agente-personal.js');
const X = await import('../js/excel.js');
const C = await import('../js/copia.js');
const AS = await import('../js/asignaciones.js');

let ok = 0, ko = 0;
const t = (nombre, cond, info = '') => { if (cond) ok++; else { ko++; console.log('✗', nombre, info); } };
const ref = new Date(2027, 2, 10);
const d = (s) => D.deIso(s);

// ---------- Oficina ----------
t('lunes laborable', O.laborable(d('2027-03-08')));
t('sábado no laborable', !O.laborable(d('2027-03-13')));
const fest = D.listaFestivos().find((f) => f.fecha.getDay() >= 1 && f.fecha.getDay() <= 5);
t('festivo entre semana no laborable', !O.laborable(fest.fecha));
let r = O.añadirVacaciones(d('2027-03-05'), d('2027-03-14'), []); // vie 5 a dom 14 = 6 laborables
t('periodo cuenta solo laborables', r.ok && r.añadidos === 6, JSON.stringify(r));
let vac = r.lista;
t('resumen usados', O.resumenVacaciones(2027, vac).usados === 6 && O.resumenVacaciones(2027, vac).quedan === 19);
t('bloque único con fin de semana dentro', O.resumenVacaciones(2027, vac).bloques.length === 1);
r = O.añadirVacaciones(d('2027-06-01'), d('2027-07-31'), vac);
t('no deja pasar del límite', !r.ok && /quedan 19/.test(r.msg), r.msg);
r = O.añadirVacaciones(d('2027-03-13'), d('2027-03-14'), vac);
t('fin de semana no añade nada', !r.ok);
t('quitar periodo', O.quitarVacaciones(d('2027-03-08'), d('2027-03-09'), vac).length === 4);
t('limpiar descarta fechas falsas', O.limpiarVacaciones(['2027-02-30', 'x', '2027-03-01', '2027-03-01']).length === 1);
t('horas 2,5 válidas', O.horasValidas('2,5') === 2.5);
t('horas 2,3 no válidas', O.horasValidas(2.3) === null);
t('horas 0 no válidas', O.horasValidas(0) === null);
t('horas 17 no válidas', O.horasValidas(17) === null);
const horas = O.limpiarHoras({ '2027-03-04': { horas: 2, nota: 'a' }, '2027-03-20': { horas: 1.5 }, '2027-04-01': { horas: 3 }, malo: { horas: 1 }, '2027-03-05': { horas: 99 } });
t('limpiar horas', Object.keys(horas).length === 3);
t('horas marzo', O.horasPeriodo(2027, 2, horas).total === 3.5);
t('horas año', O.horasPeriodo(2027, null, horas).total === 6.5);

// ---------- Eventual ----------
let js = [];
for (const [f, tu] of [['2027-03-05', 'N'], ['2027-03-13', 'N'], ['2027-03-10', 'M'], ['2027-03-20', 'T']]) { const g = E.guardarJornada({ fecha: f, turno: tu, puesto: 'ayudante', zona: 'Hornos' }, js); js = g.lista; }
t('4 jornadas', js.length === 4);
t('duplicado rechazado', !E.guardarJornada({ fecha: '2027-03-05', turno: 'N' }, js).ok);
t('mismo día otro turno permitido', E.guardarJornada({ fecha: '2027-03-05', turno: 'M' }, js).ok);
const j13 = E.detalle(js.find((j) => j.fecha === '2027-03-13'), ref);
const rel = D.RELEVOS.filter((x) => D.turno(x, d('2027-03-13')) === 'N');
t('relevo deducido del calendario', j13.relevo === rel[0] && rel.length === 1, j13.relevo);
t('sábado = festivo', j13.festivo && j13.noche);
t('futuro = pendiente', j13.estado === 'pendiente');
t('pasado = trabajado', E.detalle(js[0], ref).estado === 'trabajado');
t('hoy = pendiente', E.detalle(js.find((j) => j.fecha === '2027-03-10'), ref).estado === 'pendiente');
let c = E.contador(2027, 2, js, ref);
t('contador marzo', c.total === 4 && c.N === 2 && c.M === 1 && c.T === 1 && c.trabajados === 1 && c.pendientes === 3, JSON.stringify(c));
t('festivos marzo', c.festivos === 2, c.festivos); // sáb 13 y sáb 20
const id = js[1].id;
let g = E.guardarJornada({ id, fecha: '2027-03-14', turno: 'M' }, js);
t('editar jornada', g.ok && g.lista.find((j) => j.id === id).fecha === '2027-03-14' && g.lista.length === 4);
t('borrar jornada', E.borrarJornada(id, js).length === 3);
t('limpiar jornadas', E.limpiarJornadas([{ fecha: '2027-13-01', turno: 'N' }, { fecha: '2027-03-01', turno: 'X' }, { fecha: '2027-03-01', turno: 'M', puesto: 'x'.repeat(500) }])[0].puesto.length <= 60);

// ---------- Agente personal ----------
const pE = { tipo: 'eventual', nombre: 'Ana Prueba', zona: 'Hornos' };
const pO = { tipo: 'oficina', nombre: 'Luis Prueba', zona: 'Oficinas' };
const pR = { tipo: 'relevos', nombre: 'Eva Prueba', zona: 'Hornos', relevo: 'C' };
const q = (texto, p, datos) => AP.responderPersonal(texto, p, datos, ref)?.texto || '';
t('eventual: días este mes', /4 días apuntados: 1 trabajados y 3 pendientes/.test(q('cuantos dias he trabajado este mes', pE, { jornadas: js })), q('cuantos dias he trabajado este mes', pE, { jornadas: js }));
t('eventual: noches marzo', /2 noches/.test(q('cuántas noches llevo en marzo', pE, { jornadas: js })));
t('eventual: festivos', /2 festivos/.test(q('cuantos festivos he hecho en marzo', pE, { jornadas: js })));
t('eventual: abril vacío', /No tienes días apuntados en abril/.test(q('cuantos dias trabajo en abril', pE, { jornadas: js })));
t('eventual: día concreto', /noche/.test(q('que tengo el 13 de marzo', pE, { jornadas: js })));
t('eventual: próximos', /Tus próximos días/.test(q('cuando trabajo', pE, { jornadas: js })));
t('eventual: pregunta de relevo va al calendario', AP.responderPersonal('que turno tiene el relevo C el 13 de marzo', pE, { jornadas: js }, ref) === null);
const vacO = O.añadirVacaciones(d('2027-03-15'), d('2027-03-19'), []).lista;
t('oficina: vacaciones', /Te quedan 20 de 25 días laborables/.test(q('cuantas vacaciones me quedan', pO, { vacaciones: vacO, horas })));
t('oficina: horas mes', /3,5 horas extra/.test(q('cuantas horas extra llevo este mes', pO, { vacaciones: vacO, horas })));
t('oficina: horas año', /6,5 horas extra/.test(q('horas extra en total este año', pO, { vacaciones: vacO, horas })));
t('oficina: trabajo viernes', /trabajas, de 8:00 a 13:30 y de 15:30 a 18:00/.test(q('trabajo el viernes', pO, { vacaciones: vacO, horas })));
t('oficina: vacaciones día', /de vacaciones/.test(q('trabajo el 16 de marzo', pO, { vacaciones: vacO, horas })));
t('oficina: sábado libre', /libras/.test(q('trabajo el sabado', pO, { vacaciones: vacO, horas })));
t('oficina: horario', /8:00 a 13:30 y de 15:30 a 18:00/.test(q('a que hora entro el viernes', pO, {})));
t('oficina: vacaciones de relevo van al calendario', AP.responderPersonal('vacaciones del relevo B', pO, {}, ref) === null);
t('relevos: exceso', /Te quedan/.test(q('cuantos dias libres me quedan', pR, { cambios: {} })));
t('relevos: salidas', /0 de 2 salidas/.test(q('cuantas salidas llevo', pR, { cambios: {} })));
t('app: cambiar relevo', /Cambiar de relevo/.test(q('como cambio de relevo', pR, {})));
t('app: cambiar tipo', /Cambiar tipo de trabajador/.test(q('como me cambio a eventual', pR, {})));
t('app: excel', /Descargar Excel/.test(q('como descargo mis datos en excel', pO, {})));
t('app: apuntar día eventual', /Añadir día trabajado/.test(q('como apunto un dia trabajado', pE, {})));
t('app: poner vacaciones oficina', /Añadir vacaciones/.test(q('como pongo vacaciones', pO, {})));
t('app: instalar', /Instalar/.test(q('como instalo la app', pE, {})));
t('app: ayuda por perfil', /horas extra/.test(q('que puedes hacer', pO, {})));
t('app: final sin "como"', /oscuro/.test(AP.ayudaFinal('modo oscuro', pE)?.texto || ''));

// ---------- Excel y copia ----------
const pCopia = { nombre: 'Ana Prueba', tipo: 'eventual', zona: 'Hornos', relevo: null, puesto: '=CMD()', historialZonas: [{ zona: 'Colada continua', desde: '2027-01-01' }, { zona: 'Hornos', desde: '2027-03-01' }] };
const datos = { jornadas: js, notas: [{ id: 'n1', fecha: '2027-03-01', texto: '=HYPERLINK("x")' }, { id: 'n2', fecha: '', texto: 'hola <b>&' }] };
const blob = C.crearCopia(pCopia, datos);
const buf = await blob.arrayBuffer();
const leido = await X.leerXlsx(buf);
t('hojas del Excel', ['Perfil', 'Días trabajados', 'Resumen por mes', 'Notas', 'Copia'].every((n) => leido.hojas[n]), Object.keys(leido.hojas).join());
t('fórmula guardada como texto', leido.hojas.Notas[1][1] === '=HYPERLINK("x")');
const json = leido.hojas.Copia.slice(1).map((f) => f[0]).join('');
const v = C.validarCopia(JSON.parse(json));
t('copia válida', v.perfil.tipo === 'eventual' && v.datos.jornadas.length === 4 && v.datos.notas.length === 2);
t('historial de zonas', v.perfil.historialZonas.length === 2);
const file = { name: 'copia.xlsx', size: buf.byteLength, arrayBuffer: async () => buf };
t('leerCopia', (await C.leerCopia(file)).datos.jornadas.length === 4);
const malo = async (f, re) => { try { await C.leerCopia(f); return false; } catch (e) { return re.test(e.message); } };
t('rechaza no xlsx', await malo({ name: 'a.txt', size: 10, arrayBuffer: async () => new ArrayBuffer(10) }, /Excel/));
t('rechaza grande', await malo({ name: 'a.xlsx', size: 50e6, arrayBuffer: async () => new ArrayBuffer(1) }, /grande/));
t('rechaza basura', await malo({ name: 'a.xlsx', size: 100, arrayBuffer: async () => new Uint8Array(100).buffer }, /válido/));
const otro = await X.crearXlsx([{ nombre: 'Hoja1', filas: [['a']] }]).arrayBuffer();
t('rechaza otro Excel', await malo({ name: 'b.xlsx', size: otro.byteLength, arrayBuffer: async () => otro }, /no es una copia/));
let err = null; try { C.validarCopia({ app: 'gsw-yourzone', formato: 'copia-perfil', version: 1, perfil: { nombre: 'X Y', tipo: 'jefe', zona: 'Hornos' } }); } catch (e) { err = e; }
t('rechaza tipo desconocido', !!err);
err = null; try { C.validarCopia({ app: 'gsw-yourzone', formato: 'copia-perfil', version: 1, perfil: { nombre: 'X Y', tipo: 'relevos', zona: 'Hornos', relevo: 'Z' } }); } catch (e) { err = e; }
t('rechaza relevo no válido', !!err);
const vc = C.validarCopia({ app: 'gsw-yourzone', formato: 'copia-perfil', version: 1, perfil: { nombre: 'X Y', tipo: 'relevos', zona: 'Hornos', relevo: 'A' }, datos: { cambios: { '2027-03-01': { relevo: 'A', tipo: 'libre' }, '2027-03-02': { relevo: 'A', tipo: 'hackear' }, '2027-03-03': { relevo: 'A', tipo: 'cambio', turno: 'Q' } } } });
t('limpia cambios', Object.keys(vc.datos.cambios).length === 1);

// Copia grande: 1.000 notas de 2.000 caracteres acentuados se pueden descargar y volver a cargar
const notasG = Array.from({ length: 1000 }, (_, i) => ({ id: 'n' + i, fecha: '', texto: 'á'.repeat(2000) }));
const bG = C.crearCopia({ ...pCopia, puesto: '' }, { jornadas: js, notas: notasG });
const bufG = await bG.arrayBuffer();
const cG = await C.leerCopia({ name: 'g.xlsx', size: bufG.byteLength, arrayBuffer: async () => bufG });
t('copia grande recuperable sin recortes', cG.datos.notas.length === 1000 && cG.datos.notas[999].texto.length === 2000, bufG.byteLength);

// Transacción: si una escritura falla, todo vuelve como estaba
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
localStorage.setItem('gsw2.perfil', 'P1'); localStorage.setItem('gsw2.vacaciones', '["2027-03-01"]');
let fallo = false;
try { C.transaccion(() => { localStorage.removeItem('gsw2.vacaciones'); localStorage.setItem('gsw2.perfil', 'P2'); throw new Error('lleno'); }); } catch { fallo = true; }
t('transacción restaura', fallo && localStorage.getItem('gsw2.perfil') === 'P1' && localStorage.getItem('gsw2.vacaciones') === '["2027-03-01"]');
delete globalThis.localStorage;

// Con poco espacio: primero se libera lo nuevo y después se restaura lo anterior
{
  const m = new Map(), CUPO = 40, uso = () => [...m].reduce((a, [k, v]) => a + k.length + v.length, 0);
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), removeItem: (k) => m.delete(k),
    setItem: (k, v) => { const prev = m.get(k); m.set(k, String(v)); if (uso() > CUPO) { if (prev === undefined) m.delete(k); else m.set(k, prev); throw new Error('QuotaExceeded'); } } };
  localStorage.setItem('gsw2.perfil', 'AAAAAAAAAA'); // 22 de 40
  let e = null;
  try { C.transaccion(() => { localStorage.removeItem('gsw2.perfil'); localStorage.setItem('gsw2.jornadas', 'BBBBBBBBBBBBBBBBBBBB'); throw new Error('lleno'); }); } catch (x) { e = x; }
  t('restaura con el móvil casi lleno', e?.message === 'lleno' && localStorage.getItem('gsw2.perfil') === 'AAAAAAAAAA' && localStorage.getItem('gsw2.jornadas') === null);
  // Si ni así cabe, se avisa con un error distinto (no se dice que todo sigue igual)
  m.clear(); localStorage.setItem('gsw2.perfil', 'AAAAAAAAAA');
  globalThis.localStorage.setItem = () => { throw new Error('QuotaExceeded'); };
  try { C.transaccion(() => { localStorage.removeItem('gsw2.perfil'); throw new Error('lleno'); }); } catch (x) { e = x; }
  t('recuperación incompleta se avisa', e instanceof C.ErrorRecuperacion);
}

// Cargar una copia cuyas notas superan el máximo: se rechaza sin tocar nada
{
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  localStorage.setItem('gsw2.notas', JSON.stringify([{ id: 'propia', fecha: '', texto: 'mía' }]));
  localStorage.setItem('gsw2.vacaciones', '["2027-03-01"]');
  let e = null;
  try { C.transaccion(() => C.aplicarCopia(cG)); } catch (x) { e = x; }
  t('copia con demasiadas notas se rechaza', e instanceof C.ErrorCopia && /1001/.test(e.message));
  t('y no cambia nada', JSON.parse(localStorage.getItem('gsw2.notas')).length === 1 && localStorage.getItem('gsw2.vacaciones') === '["2027-03-01"]');
  m.delete('gsw2.notas');
  t('sin notas propias sí cabe', C.aplicarCopia(cG).notasNuevas === 1000);
}
delete globalThis.localStorage;

// XML manipulado (filas sin cerrar) no bloquea la lectura
{
  const t0 = Date.now();
  const filas = (await X.leerXlsx(await X.crearXlsx([{ nombre: 'Copia', filas: [['<row>'.repeat(200000)]] }]).arrayBuffer())).hojas.Copia;
  t('texto con <row> dentro de una celda se lee bien y rápido', filas[0][0].length === 1000000 && Date.now() - t0 < 3000, Date.now() - t0);
}

// ---------- Asignaciones (preparado) ----------
const as = [{ id: 'a1', eventualId: 'ev1', fecha: '2027-04-05', turno: 'M', version: 1, estado: 'asignado' }];
let f1 = AS.fusionarAsignaciones([], as, 'ev1');
t('asignación nueva', f1.lista.length === 1 && f1.lista[0].origen === 'asignado' && f1.avisos[0].tipo === 'nuevo');
f1 = AS.fusionarAsignaciones(f1.lista, [{ ...as[0], turno: 'N', version: 2 }], 'ev1');
t('asignación cambiada', f1.lista[0].turno === 'N' && f1.avisos[0].tipo === 'cambio');
f1 = AS.fusionarAsignaciones(f1.lista, [{ ...as[0], estado: 'cancelado', version: 3 }], 'ev1');
t('asignación cancelada', f1.lista.length === 0);
t('asignaciones sobreviven a limpiar', E.limpiarJornadas(AS.fusionarAsignaciones([], as, 'ev1').lista)[0].asignacion === 'a1');

console.log(`\n${ok}/${ok + ko} correctas`);
if (ko) process.exit(1);
