// «Mi equipo» (mandos). Sin servidor (o sin conectar) la gente es INVENTADA y todo se guarda solo aquí
// (gsw2.equipo). Con el móvil conectado, las personas y sus solicitudes son las del servidor; los
// eventuales y las notas siguen siendo de ejemplo.
import * as D from './datos.js';
import { ZONAS_ADJUNTO } from './zonas.js';
import * as SO from './solicitudes.js';

export { ZONAS_ADJUNTO };
export const ROLES_MANDO = { jefe: 'Jefe de relevo', adjunto: 'Adjunto (maestro)' };
export const nombreMando = (m) => (m.rol === 'jefe' ? 'Jefe de relevo' : `Adjunto de ${m.zona}`);
export const MAX_NOTA = 300;

const K = 'gsw2.equipo';

/** Quién está mirando la sección: { rol, zona, relevo, nombre } o null si no es mando */
export const quienMira = (p) => (p?.mando ? { rol: p.mando.rol, zona: p.zona, relevo: p.relevo, nombre: p.nombre } : null);

export const EMPLEADOS = [
  ['Pedro Muestra', 0], ['Marta Ejemplo', 0], ['Ana Modelo', 0], ['Sergio Ficticio', 0],
  ['Elena Modelo', 1], ['Raúl Prueba', 1], ['Nuria Ejemplo', 1],
  ['Hugo Ficticio', 2], ['Irene Muestra', 2],
  ['David Ejemplo', 3], ['Sara Prueba', 3],
  ['Mario Modelo', 4], ['Paula Ficticia', 4],
].map(([nombre, z]) => ({ nombre, zona: ZONAS_ADJUNTO[z] }));
// `ocupado`: días (contados desde el primer día de los ejemplos) en que ya tiene otro turno
export const EVENTUALES = [
  { id: 'ev1', nombre: 'Iván Prueba', ocupado: [] },
  { id: 'ev2', nombre: 'Nerea Muestra', ocupado: [] },
  { id: 'ev3', nombre: 'Óscar Modelo', ocupado: [2] },
  { id: 'ev4', nombre: 'Lucía Ficticia', ocupado: [0, 1, 2, 3] },
];

/** «Hoy» de la sección: hoy, o el primer día con calendario si aún no ha empezado */
export function diaBase(hoy = D.hoy()) {
  const r = D.rango();
  return hoy < r.desde ? r.desde : hoy > r.hasta ? r.hasta : hoy;
}

const esFecha = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && D.hayDatos(D.deIso(k));
// Las asignaciones de la 3.4 no tenían zona: se toma la del adjunto que la hizo o, si fue el jefe, la primera
const conZona = (a) => (ZONAS_ADJUNTO.includes(a.zona) ? a : { ...a, puesto: '', zona: ZONAS_ADJUNTO.find((z) => String(a.por).includes(`Adjunto de ${z}`)) || ZONAS_ADJUNTO[0] });

export function estado() {
  const local = estadoLocal();
  if (!real()) return local;
  const del = (SO.turnos().equipo?.asignaciones || []).map((a) => ({ ...a, eventual: a.persona }));
  return { ...local, asignaciones: del.filter((a) => a.estado !== 'rechazada'), noPueden: del.filter((a) => a.estado === 'rechazada') };
}
function estadoLocal() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(K)); } catch { /* se empieza de nuevo */ }
  const hoy = D.iso(diaBase());
  // Los ejemplos se renuevan cuando se quedan viejos; lo asignado y las notas se conservan
  const dias = o && esFecha(o.base) ? Math.round((diaBase() - D.deIso(o.base)) / 864e5) : -1;
  const vale = dias >= 0 && dias <= 14;
  return {
    base: vale ? o.base : hoy,
    respuestas: (vale && o.respuestas) || {},
    asignaciones: Array.isArray(o?.asignaciones) ? o.asignaciones.filter((a) => a && esFecha(a.fecha) && !a.rechazada).map(conZona) : [],
    notas: Array.isArray(o?.notas) ? o.notas.filter((n) => n && typeof n.texto === 'string') : [],
  };
}
// con servidor las asignaciones no se guardan aquí: no se pisan las de ejemplo
const guardar = (e) => localStorage.setItem(K, JSON.stringify(real() ? { ...e, asignaciones: estadoLocal().asignaciones, noPueden: undefined } : e));

// Datos de ejemplo de cada persona: días libres ya gastados en el año y salidas gastadas en el mes de los ejemplos
const GASTADO = {
  'Pedro Muestra': [2, 0], 'Marta Ejemplo': [2, 1], 'Ana Modelo': [0, 0], 'Sergio Ficticio': [3, 1],
  'Elena Modelo': [4, 0], 'Raúl Prueba': [1, 2], 'Nuria Ejemplo': [2, 0],
  'Hugo Ficticio': [1, 0], 'Irene Muestra': [5, 1],
  'David Ejemplo': [0, 1], 'Sara Prueba': [2, 0],
  'Mario Modelo': [3, 0], 'Paula Ficticia': [1, 1],
};
export const MAX_SALIDAS = 2;

function listaSolicitudes(relevo, e) {
  const trabajo = [];
  for (let i = 3, d = D.sumarDias(D.deIso(e.base), 3); i < 120 && trabajo.length < 8 && D.hayDatos(d); i++, d = D.sumarDias(d, 1)) if (D.trabaja(D.turno(relevo, d))) trabajo.push(D.iso(d));
  const de = (i) => trabajo[Math.min(i, trabajo.length - 1)];
  const lista = [
    // una ya aceptada para el primer día, para que «Faltan» tenga un ejemplo
    ...(D.trabaja(D.turno(relevo, D.deIso(e.base))) ? [{ id: 's0', nombre: 'Marta Ejemplo', tipo: 'libre', fecha: e.base, previa: { decision: 'aceptada', por: 'Jefe de relevo' } }] : []),
    ...(trabajo.length ? [
      { id: 's1', nombre: 'Pedro Muestra', tipo: 'libre', fecha: de(1) },
      { id: 's2', nombre: 'Marta Ejemplo', tipo: 'salida', fecha: de(1) },
      { id: 's3', nombre: 'Elena Modelo', tipo: 'libre', fecha: de(1) },
      { id: 's4', nombre: 'Hugo Ficticio', tipo: 'salida', fecha: de(3) },
      { id: 's5', nombre: 'Ana Modelo', tipo: 'libre', fecha: de(5) },
      { id: 's6', nombre: 'Sergio Ficticio', tipo: 'cambio', fecha: de(4), dato: 'Cambio de turno con Ana Modelo, para que conste.' },
    ] : []),
  ];
  return lista.map(({ previa, ...s }) => {
    const r = e.respuestas[s.id] || previa;
    return { ...s, zona: EMPLEADOS.find((x) => x.nombre === s.nombre).zona, respuesta: r?.decision ? r : null };
  });
}

/** Las personas a cargo: las del servidor si el móvil está conectado; si no, las de ejemplo */
export const real = () => !!SO.conectado();
export const empleados = () => (real() ? SO.equipo().personas : EMPLEADOS);
/** Con servidor puede haber dos personas con el mismo nombre: se distinguen por su identificador */
// (en una solicitud, `id` es el de la solicitud, no el de la persona: por eso se mira `tipo`)
export const clave = (x) => x.persona || (x.tipo ? x.nombre : x.id || x.nombre);
const persona = (s) => s.persona || s.nombre;

export const eventuales = () => (real() ? SO.turnos().equipo?.eventuales || [] : EVENTUALES);

/** Días libres y salidas que le quedan a una persona, contando lo aceptado. `mes` es 'AAAA-MM' */
export function saldo(quien, relevo, mes, e = estado()) {
  if (real()) {
    const x = empleados().find((p) => p.id === quien), total = D.diasLibres(relevo, +mes.slice(0, 4)) ?? 0;
    return { total, libres: Math.max(0, total - (x?.libres[mes.slice(0, 4)] || 0)), salidas: Math.max(0, MAX_SALIDAS - (x?.salidas[mes] || 0)) };
  }
  const [libres, salidas] = GASTADO[quien] || [0, 0];
  const total = D.diasLibres(relevo, +mes.slice(0, 4)) ?? 0;
  const aceptadas = listaSolicitudes(relevo, e).filter((s) => s.nombre === quien && s.respuesta?.decision === 'aceptada');
  const gastados = (mes.slice(0, 4) === e.base.slice(0, 4) ? libres : 0) + aceptadas.filter((s) => s.tipo === 'libre' && s.fecha.startsWith(mes.slice(0, 4))).length;
  const usadas = (mes === e.base.slice(0, 7) ? salidas : 0) + aceptadas.filter((s) => s.tipo === 'salida' && s.fecha.startsWith(mes)).length;
  return { total, libres: Math.max(0, total - gastados), salidas: Math.max(0, MAX_SALIDAS - usadas) };
}

/** Solicitudes de ejemplo, en días en que ese relevo trabaja, con lo que le queda a cada persona */
export function solicitudes(relevo, e = estado()) {
  if (real()) {
    return SO.equipo().solicitudes.map((s) => ({
      id: s.id, persona: s.persona, nombre: s.nombre, zona: s.zona, tipo: s.tipo, fecha: s.fecha, revision: s.revision, puedo: s.puedo, apuntada: s.estado === 'apuntada',
      respuesta: s.estado === 'pendiente' ? null : { decision: s.estado === 'rechazada' ? 'rechazada' : 'aceptada', por: s.por },
      dato: textoSaldo(s.tipo, saldo(persona(s), relevo, s.fecha.slice(0, 7), e)),
    }));
  }
  return listaSolicitudes(relevo, e).map((s) => {
    if (s.dato) return s;
    return { ...s, dato: textoSaldo(s.tipo, saldo(s.nombre, relevo, s.fecha.slice(0, 7), e)) };
  });
}
const textoSaldo = (tipo, q) => (tipo === 'salida' ? `Lleva ${MAX_SALIDAS - q.salidas} de ${MAX_SALIDAS} salidas ese mes.` : `Le quedan ${String(q.libres).replace('.', ',')} de ${String(q.total).replace('.', ',')} días libres.`);

/** El adjunto ve su zona; el jefe de relevo, todo el relevo */
export const deMiAlcance = (m, lista) => (m.rol === 'jefe' ? lista : lista.filter((x) => x.zona === m.zona));
export const pendientes = (lista) => lista.filter((s) => s.tipo !== 'cambio' && !s.respuesta && s.puedo !== false);

export function responder(id, decision, por, revision) {
  if (real()) return SO.responder(id, decision, revision);
  const e = estado();
  e.respuestas[id] = { decision, por }; // decisión vacía = sin responder (deshecho)
  guardar(e);
}

// ---------- Eventuales ----------
function ocupado(ev, k, e) {
  if (real()) return ev.ocupado.includes(k);
  return ev.ocupado.includes(Math.round((D.deIso(k) - D.deIso(e.base)) / 864e5)) || e.asignaciones.some((a) => a.eventual === ev.id && a.fecha === k);
}
/** De esas fechas, las que ese eventual tiene libres */
export const diasLibresDe = (ev, fechas, e = estado()) => fechas.filter((k) => !ocupado(ev, k, e));

/** Se puede asignar desde el primer día de la sección en adelante */
export const asignable = (k) => esFecha(k) && k >= D.iso(diaBase());

/** Asigna a un eventual los días en que esté libre. Devuelve cuántos ha apuntado. */
export function asignar(evId, fechas, turno, por, { zona, puesto = '' } = {}) {
  if (real()) return SO.asignarTurnos(evId, fechas.filter(asignable), turno, zona, puesto);
  const ev = EVENTUALES.find((x) => x.id === evId);
  if (!ev || !['M', 'T', 'N'].includes(turno) || !ZONAS_ADJUNTO.includes(zona)) return 0;
  const e = estado();
  const libres = diasLibresDe(ev, [...new Set(fechas)].filter(asignable), e);
  e.asignaciones.push(...libres.map((fecha) => ({ eventual: evId, fecha, turno, zona, puesto, por })));
  guardar(e);
  return libres.length;
}
export function quitarAsignacion(evId, fecha, id) {
  // con servidor se quita exactamente el turno que se estaba viendo, no el que haya ahora ese día
  if (real()) return id ? SO.quitarTurno(id) : Promise.resolve();
  const e = estado();
  e.asignaciones = e.asignaciones.filter((a) => !(a.eventual === evId && a.fecha === fecha));
  guardar(e);
}

/** Días asignados a un eventual en un mes ('AAAA-MM') y cuántos de ellos ya han llegado */
export function trabajoEventual(evId, mes, e = estado(), hoy = D.iso(D.hoy())) {
  const del = e.asignaciones.filter((a) => a.eventual === evId && a.fecha.startsWith(mes));
  return { asignados: del.length, hechos: del.filter((a) => a.fecha <= hoy).length };
}

// ---------- Notas entre mandos ----------
/** Notas, de la más nueva a la más antigua: dos de ejemplo y las escritas en este móvil */
export function notas(e = estado()) {
  if (real()) return SO.notas();
  const antes = (n) => D.sumarDias(D.deIso(e.base), -n).getTime();
  return [
    ...e.notas,
    { id: 'n1', autor: 'Raúl Prueba', rol: 'adjunto', zona: 'Hornos', relevo: 'B', creada: antes(1) + 21 * 36e5, texto: 'El puente grúa 2 hace un ruido raro. Avisado mantenimiento, sigue pendiente.' },
    { id: 'n2', autor: 'Nuria Ejemplo', rol: 'jefe', zona: '', relevo: 'C', creada: antes(2) + 13 * 36e5, texto: 'Ojo con la colada: hemos dejado el molde de repuesto preparado.' },
  ].sort((a, b) => b.creada - a.creada);
}
export function ponerNota(m, texto, ahora = Date.now()) {
  const t = String(texto).trim().slice(0, MAX_NOTA);
  if (!t) return false;
  if (real()) return SO.ponerNota(t).then(() => true);
  const e = estado();
  e.notas.push({ id: `u${ahora}-${e.notas.length}`, autor: m.nombre, rol: m.rol, zona: m.rol === 'adjunto' ? m.zona : '', relevo: m.relevo, creada: ahora, texto: t });
  e.notas = e.notas.slice(-100);
  guardar(e);
  return true;
}
export function borrarNota(id, autor) {
  if (real()) return SO.borrarNota(id);
  const e = estado();
  e.notas = e.notas.filter((n) => !(n.id === id && n.autor === autor));
  guardar(e);
}
