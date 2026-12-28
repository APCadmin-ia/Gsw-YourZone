// «Mi equipo» (mandos). Todavía no hay conexión entre móviles: la gente es INVENTADA y lo que se
// acepta, rechaza o asigna se guarda solo aquí (gsw2.equipo), para poder probar las pantallas.
import * as D from './datos.js';

export const ZONAS_ADJUNTO = ['Colada continua', 'Hornos', 'Control de calidad', 'Parque de chatarra', 'Mantenimiento'];
export const ROLES_MANDO = { jefe: 'Jefe de relevo', adjunto: 'Adjunto (maestro)' };
export const nombreMando = (m) => (m.rol === 'jefe' ? 'Jefe de relevo' : `Adjunto de ${m.zona}`);

const K = 'gsw2.equipo', K_PRUEBAS = 'gsw2.equipoPruebas';

/** Acceso de pruebas desde las herramientas del desarrollador: null o { rol, zona } */
export function pruebas() {
  try {
    const o = JSON.parse(localStorage.getItem(K_PRUEBAS));
    return o && ROLES_MANDO[o.rol] ? { rol: o.rol, zona: ZONAS_ADJUNTO.includes(o.zona) ? o.zona : ZONAS_ADJUNTO[0] } : null;
  } catch { return null; }
}
export const ponerPruebas = (v) => { if (v) localStorage.setItem(K_PRUEBAS, JSON.stringify(v)); else { localStorage.removeItem(K_PRUEBAS); localStorage.removeItem(K); } };

/** Quién está mirando la sección: { rol, zona, relevo, nombre, prueba } o null si no es mando */
export function quienMira(p) {
  if (!p) return null;
  const t = pruebas();
  if (t) return { ...t, relevo: p.relevo || 'A', nombre: p.nombre, prueba: true };
  if (!p.mando) return null;
  return { rol: p.mando.rol, zona: p.zona, relevo: p.relevo, nombre: p.nombre, prueba: false };
}

export const EMPLEADOS = [
  ['Pedro Muestra', 0], ['Marta Ejemplo', 0], ['Ana Modelo', 0], ['Sergio Ficticio', 0],
  ['Elena Modelo', 1], ['Raúl Prueba', 1], ['Nuria Ejemplo', 1],
  ['Hugo Ficticio', 2], ['Irene Muestra', 2],
  ['David Ejemplo', 3], ['Sara Prueba', 3],
  ['Mario Modelo', 4], ['Paula Ficticia', 4],
].map(([nombre, z]) => ({ nombre, zona: ZONAS_ADJUNTO[z] }));
// `ocupado`: días (contados desde la fecha de la prueba) en que ya tiene otro turno
export const EVENTUALES = [
  { id: 'ev1', nombre: 'Iván Prueba', ocupado: [] },
  { id: 'ev2', nombre: 'Nerea Muestra', ocupado: [] },
  { id: 'ev3', nombre: 'Óscar Modelo', ocupado: [2] },
  { id: 'ev4', nombre: 'Lucía Ficticia', ocupado: [0, 1, 2, 3] },
];

/** Primer día de la prueba: hoy, o el primero con calendario si aún no ha empezado */
export function diaBase(hoy = D.hoy()) {
  const r = D.rango();
  return hoy < r.desde ? r.desde : hoy > r.hasta ? r.hasta : hoy;
}

export function estado() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(K)); } catch { /* se empieza de nuevo */ }
  const ok = o && /^\d{4}-\d{2}-\d{2}$/.test(o.base) && D.hayDatos(D.deIso(o.base)) && o.base >= D.iso(diaBase());
  return ok ? { base: o.base, respuestas: o.respuestas || {}, asignaciones: Array.isArray(o.asignaciones) ? o.asignaciones : [] }
    : { base: D.iso(diaBase()), respuestas: {}, asignaciones: [] };
}
const guardar = (e) => localStorage.setItem(K, JSON.stringify(e));

/** Los próximos `n` días a partir de la base (sin salirse del calendario) */
export function proximosDias(base, n = 7) {
  const out = [];
  for (let i = 0, d = D.deIso(base); i < n && D.hayDatos(d); i++, d = D.sumarDias(d, 1)) out.push(D.iso(d));
  return out;
}

/** Solicitudes de ejemplo, en días en que ese relevo trabaja */
export function solicitudes(relevo, e = estado()) {
  const trabajo = [];
  for (let i = 3, d = D.sumarDias(D.deIso(e.base), 3); i < 120 && trabajo.length < 8 && D.hayDatos(d); i++, d = D.sumarDias(d, 1)) if (D.trabaja(D.turno(relevo, d))) trabajo.push(D.iso(d));
  const de = (i) => trabajo[Math.min(i, trabajo.length - 1)];
  if (!trabajo.length) return [];
  return [
    { id: 's1', nombre: 'Pedro Muestra', tipo: 'libre', fecha: de(1), dato: 'Le quedan 4 de 6 días libres este año.' },
    { id: 's2', nombre: 'Marta Ejemplo', tipo: 'salida', fecha: de(1), dato: 'Lleva 1 de 2 salidas este mes.' },
    { id: 's3', nombre: 'Elena Modelo', tipo: 'libre', fecha: de(1), dato: 'Le quedan 2 de 6 días libres este año.' },
    { id: 's4', nombre: 'Hugo Ficticio', tipo: 'salida', fecha: de(3), dato: 'Lleva 0 de 2 salidas este mes.' },
    { id: 's5', nombre: 'Ana Modelo', tipo: 'libre', fecha: de(5), dato: 'Le quedan 6 de 6 días libres este año.' },
    { id: 's6', nombre: 'Sergio Ficticio', tipo: 'cambio', fecha: de(4), dato: 'Cambio de turno con Ana Modelo. Solo informa, para que conste.' },
  ].map((s) => ({ ...s, zona: EMPLEADOS.find((x) => x.nombre === s.nombre).zona, respuesta: e.respuestas[s.id] || null }));
}

/** El adjunto ve su zona; el jefe de relevo, todo el relevo */
export const deMiAlcance = (m, lista) => (m.rol === 'jefe' ? lista : lista.filter((x) => x.zona === m.zona));
export const pendientes = (lista) => lista.filter((s) => s.tipo !== 'cambio' && !s.respuesta);

export function responder(id, decision, por) {
  const e = estado();
  if (decision) e.respuestas[id] = { decision, por }; else delete e.respuestas[id];
  guardar(e);
}

/** ¿Puede este eventual esos días? 'libre' | 'parte' | 'no' */
export function disponibilidad(ev, fechas, e = estado()) {
  const base = D.deIso(e.base);
  const ocupado = (k) => ev.ocupado.includes(Math.round((D.deIso(k) - base) / 864e5)) || e.asignaciones.some((a) => a.eventual === ev.id && a.fecha === k && !a.rechazada);
  const n = fechas.filter(ocupado).length;
  return !fechas.length || n === 0 ? 'libre' : n === fechas.length ? 'no' : 'parte';
}

/** Asigna a un eventual los días en que esté libre. Devuelve cuántos ha apuntado. */
export function asignar(evId, fechas, turno, por) {
  const ev = EVENTUALES.find((x) => x.id === evId);
  if (!ev || !['M', 'T', 'N'].includes(turno)) return 0;
  const e = estado();
  const libres = fechas.filter((k) => disponibilidad(ev, [k], e) === 'libre');
  e.asignaciones = e.asignaciones.filter((a) => !(a.eventual === evId && libres.includes(a.fecha)));
  e.asignaciones.push(...libres.map((fecha) => ({ eventual: evId, fecha, turno, por, rechazada: false })));
  guardar(e);
  return libres.length;
}
export function quitarAsignacion(evId, fecha) {
  const e = estado();
  e.asignaciones = e.asignaciones.filter((a) => !(a.eventual === evId && a.fecha === fecha));
  guardar(e);
}
export function rechazarAsignacion(evId, fecha) {
  const e = estado();
  for (const a of e.asignaciones) if (a.eventual === evId && a.fecha === fecha) a.rechazada = true;
  guardar(e);
}
