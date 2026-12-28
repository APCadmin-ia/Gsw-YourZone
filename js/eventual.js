// Perfil Eventual: días de trabajo apuntados por la persona (o, en el futuro, asignados por su encargado).
// Se guarda SOLO en este móvil:
//   gsw2.jornadas = [{ id, fecha: "2027-04-13", turno: "M"|"T"|"N", puesto, zona, origen: "propio"|"asignado", creado, editado,
//                      puestoId, nivel (del puesto), tpp (null = no se sabe), horas, extra, escalon (solo si se pone a mano) }]
// El relevo, si es noche y si es festivo NO se guardan: se calculan siempre con el calendario oficial.
// El estado tampoco se marca a mano: un día pasado es "trabajado"; hoy y los días futuros, "pendiente".
import * as D from './datos.js';
import { leer, escribir } from './personal.js';
import { LIMITES } from './config.js';

const K = 'gsw2.jornadas';
export const HORAS_MAX_DIA = 16; // como mucho, dos turnos
export const TURNOS_EVENTUAL = ['M', 'T', 'N'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaValida = (k) => typeof k === 'string' && FECHA.test(k) && D.iso(D.deIso(k)) === k;
const limpiar = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const nuevaId = () => 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const entero = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
const medias = (v, min, max, def) => (typeof v === 'number' && v >= min && v <= max ? Math.round(v * 2) / 2 : def);
/** Los datos de nómina de un día, ya limpios */
export function datosDia(j) {
  return {
    puestoId: typeof j.puestoId === 'string' && /^[\w-]{1,80}$/.test(j.puestoId) ? j.puestoId : '',
    nivel: entero(j.nivel, 6, 21),
    tpp: [0, 1, 1.5, 2, 2.5, 3].includes(j.tpp) ? j.tpp : null,
    horas: medias(j.horas, 0.5, 12, 8),
    extra: medias(j.extra, 0, 16, 0),
    escalon: entero(j.escalon, 6, 21),
    ...(j.anulado === true ? { anulado: true } : {}),
  };
}

export function limpiarJornadas(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set();
  const out = [];
  for (const j of lista.slice(0, LIMITES.registros)) {
    if (!j || !fechaValida(j.fecha) || !TURNOS_EVENTUAL.includes(j.turno)) continue;
    const clave = j.fecha + j.turno;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    out.push({
      id: typeof j.id === 'string' && /^[\w-]{1,40}$/.test(j.id) ? j.id : nuevaId(),
      fecha: j.fecha, turno: j.turno,
      puesto: limpiar(j.puesto, LIMITES.puesto), zona: limpiar(j.zona, LIMITES.puesto),
      ...datosDia(j),
      origen: j.origen === 'asignado' ? 'asignado' : 'propio',
      creado: typeof j.creado === 'string' ? j.creado.slice(0, 30) : new Date().toISOString(),
      editado: typeof j.editado === 'string' ? j.editado.slice(0, 30) : null,
      // Preparado para las asignaciones del jefe (ver asignaciones.js)
      ...(typeof j.asignacion === 'string' && j.asignacion.length <= 60 ? { asignacion: j.asignacion, version: Number.isInteger(j.version) ? j.version : 1 } : {}),
    });
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha) || 'MTN'.indexOf(a.turno) - 'MTN'.indexOf(b.turno));
}
export const jornadas = () => limpiarJornadas(leer(K, []));
export const guardarTodas = (lista) => escribir(K, limpiarJornadas(lista));

/** Relevos que trabajan ese turno ese día según el calendario oficial (normalmente uno) */
export const relevosDe = (d, turno) => D.RELEVOS.filter((r) => D.turno(r, d) === turno);
export const estado = (d, hoy = D.hoy()) => (d < hoy ? 'trabajado' : 'pendiente');

/** Jornada con los datos que se deducen del calendario */
export function detalle(j, hoy = D.hoy()) {
  const d = D.deIso(j.fecha);
  const relevos = D.hayDatos(d) ? relevosDe(d, j.turno) : [];
  return { ...j, d, relevos, relevo: relevos.length === 1 ? relevos[0] : null, noche: j.turno === 'N', festivo: D.diaPlus(d), festivoOficial: D.festivo(d), estado: j.anulado ? 'anulado' : estado(d, hoy) };
}

/**
 * Guarda una jornada nueva o editada. Devuelve { ok, msg, lista }.
 * No se permiten dos jornadas del mismo turno el mismo día.
 */
export function guardarJornada(datos, lista = jornadas()) {
  if (!fechaValida(datos.fecha) || !TURNOS_EVENTUAL.includes(datos.turno)) return { ok: false, msg: 'Elige fecha y turno' };
  if (lista.some((j) => j.fecha === datos.fecha && j.turno === datos.turno && j.id !== datos.id)) return { ok: false, msg: 'Ya tienes ese turno apuntado ese día' };
  const suma = (j) => (j.anulado ? 0 : datosDia(j).horas + datosDia(j).extra);
  const delDia = lista.filter((j) => j.fecha === datos.fecha && j.id !== datos.id).reduce((s, j) => s + suma(j), 0);
  if (delDia + suma(datos) > HORAS_MAX_DIA) return { ok: false, msg: `Ese día saldrían más de ${HORAS_MAX_DIA} horas: revisa las horas y las extra`, imposible: true };
  if (!datos.id && lista.length >= LIMITES.registros) return { ok: false, msg: 'Has llegado al máximo de días guardados' };
  const ahora = new Date().toISOString();
  const i = datos.id ? lista.findIndex((j) => j.id === datos.id) : -1;
  const nueva = [...lista];
  if (i >= 0) nueva[i] = { ...nueva[i], ...datos, id: nueva[i].id, origen: nueva[i].origen, creado: nueva[i].creado, puesto: datos.puesto ?? nueva[i].puesto, zona: datos.zona ?? nueva[i].zona, editado: ahora };
  else nueva.push({ ...datosDia(datos), id: nuevaId(), fecha: datos.fecha, turno: datos.turno, puesto: datos.puesto || '', zona: datos.zona || '', origen: 'propio', creado: ahora, editado: null });
  return { ok: true, lista: limpiarJornadas(nueva) };
}
export const borrarJornada = (id, lista = jornadas()) => lista.filter((j) => j.id !== id);
export const jornadasDia = (d, lista = jornadas()) => lista.filter((j) => j.fecha === D.iso(d));

/**
 * Contador del periodo: anio y mes (0-11) o mes = null para todo el año.
 * Las noches y festivos cuentan aunque coincidan (una noche en domingo suma en los dos).
 */
export function contador(anio, mes = null, lista = jornadas(), hoy = D.hoy()) {
  const pref = mes === null ? `${anio}-` : `${anio}-${String(mes + 1).padStart(2, '0')}-`;
  const c = { total: 0, trabajados: 0, pendientes: 0, M: 0, T: 0, N: 0, festivos: 0, festivosTrabajados: 0, nochesTrabajadas: 0, dias: [] };
  for (const j of lista) {
    if (!j.fecha.startsWith(pref) || j.anulado) continue;
    const x = detalle(j, hoy);
    c.total++; c[j.turno]++;
    if (x.estado === 'trabajado') c.trabajados++; else c.pendientes++;
    if (x.festivo) { c.festivos++; if (x.estado === 'trabajado') c.festivosTrabajados++; }
    if (x.noche && x.estado === 'trabajado') c.nochesTrabajadas++;
    c.dias.push(x);
  }
  return c;
}

/** Próximos días pendientes (desde hoy) */
export const proximas = (lista = jornadas(), hoy = D.hoy(), n = 10) => lista.map((j) => detalle(j, hoy)).filter((x) => x.estado === 'pendiente').slice(0, n);

/**
 * PREPARADO (aún no se muestra): días por puesto. Se activará cuando exista la lista cerrada de puestos.
 */
export function porPuesto(anio, mes = null, lista = jornadas()) {
  const out = {};
  for (const x of contador(anio, mes, lista).dias) { const k = x.puesto || 'Sin puesto'; out[k] = (out[k] || 0) + 1; }
  return out;
}

/** «Al final no fui»: el día se conserva apuntado pero no cuenta (ni para el dinero ni para el tramo) */
export function anularJornada(id, anulado, lista = jornadas()) {
  // recuperar un día tampoco puede pasarse del máximo de horas
  const j0 = lista.find((j) => j.id === id);
  if (!anulado && j0 && !guardarJornada({ ...j0, anulado: false }, lista).ok) return null;
  return lista.map((j) => (j.id === id ? { ...j, anulado: anulado === true, editado: new Date().toISOString() } : j));
}
