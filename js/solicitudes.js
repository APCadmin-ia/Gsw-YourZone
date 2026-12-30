// Días libres y salidas pedidos a través del servidor. Se guarda una copia en el móvil (gsw2.solicitudes)
// para verlo sin conexión; lo pedido sin red queda en cola y sale en cuanto la haya.
import * as S from './servidor.js';
import * as D from './datos.js';
import * as P from './personal.js';
import * as E from './eventual.js';
import { puestoPorId } from './puestos.js';
import { fusionarAsignaciones } from './asignaciones.js';
import { perfil, relevoEn } from './usuario.js';
import { leer, escribir } from './almacen.js';

const cache = () => ({ mias: [], equipo: null, cola: [], avisos: [], choques: [], notas: [], turnos: { mias: [], noPuedo: [], equipo: null }, ...leer(S.K_SOL, {}) });

/** Cuenta aprobada en el servidor, o null */
export function activa() {
  const c = S.hayServidor() ? S.conexion() : null;
  return c?.yo?.estado === 'activa' ? c : null;
}
export const conectado = () => (S.hayServidor() ? S.conexion()?.yo || null : null);
export const mias = () => {
  const c = cache(), anuladas = new Set(c.cola.filter((x) => x.anular).map((x) => x.id));
  return [...c.mias, ...c.cola.filter((x) => !c.mias.some((m) => m.id === x.id)).map((x) => ({ ...x, estado: 'sin-enviar' }))]
    .filter((x) => !anuladas.has(x.id));
};
/** La solicitud que cuenta para un día: la que sigue viva o, si no, la rechazada */
export const delDia = (fecha) => {
  const l = mias().filter((x) => x.fecha === fecha && x.estado !== 'cancelada');
  return l.find((x) => x.estado !== 'rechazada') || l.at(-1) || null;
};
export const equipo = () => cache().equipo || { personas: [], solicitudes: [] };

export const turnos = () => cache().turnos;

/** Los turnos que asigna el mando pasan a «Mis días» del eventual; si se quitan, salen */
function aplicarTurnos(c) {
  if (perfil()?.tipo !== 'eventual') return;
  const antes = E.jornadas();
  const llegan = c.turnos.mias.map((t) => ({
    id: `srv-${t.id}`, eventualId: 'yo', fecha: t.fecha, turno: t.turno, zona: t.zona, version: t.version,
    puestoId: t.puesto, puesto: puestoPorId(t.puesto)?.nombre || '', actualizado: new Date().toISOString(),
    estado: t.estado === 'pendiente' || t.estado === 'aceptada' ? 'asignado' : 'cancelado',
  })) // si ya había apuntado ese turno por su cuenta, se respeta lo suyo
    .filter((a) => !antes.some((j) => j.fecha === a.fecha && j.turno === a.turno && !j.asignacion))
    // primero lo que se quita: así cabe lo que se ha vuelto a asignar ese mismo día
    .sort((a, b) => (a.estado === 'cancelado' ? 0 : 1) - (b.estado === 'cancelado' ? 0 : 1));
  // no se pasa del máximo de horas del día: lo que no cabe se avisa una vez y no se apunta
  const caben = [], choques = [];
  let provisional = fusionarAsignaciones(antes, llegan.filter((a) => a.estado === 'cancelado'), 'yo').lista;
  for (const a of llegan) {
    if (a.estado !== 'cancelado' && !provisional.some((j) => j.asignacion === a.id)) {
      const horas = provisional.filter((j) => j.fecha === a.fecha && !j.anulado).reduce((s, j) => s + j.horas + j.extra, 0);
      if (horas + 8 > E.HORAS_MAX_DIA) { choques.push(a); continue; }
      provisional = [...provisional, { asignacion: a.id, fecha: a.fecha, horas: 8, extra: 0 }];
    }
    caben.push(a);
  }
  for (const a of choques.filter((x) => !c.choques.includes(x.id))) c.avisos.push(`El turno del ${D.fechaCorta(D.deIso(a.fecha))} no cabe en tus días: pasarías de ${E.HORAS_MAX_DIA} horas`);
  c.choques = choques.map((a) => a.id);
  const { lista, avisos } = fusionarAsignaciones(antes, caben, 'yo');
  if (JSON.stringify(lista) !== JSON.stringify(antes)) E.guardarTodas(lista);
  const nuevos = avisos.filter((a) => a.tipo === 'nuevo').length;
  if (nuevos) c.avisos.push(nuevos === 1 ? 'Te han asignado un día' : `Te han asignado ${nuevos} días`);
  // lo que él mismo ha rechazado no hace falta avisárselo
  for (const a of avisos.filter((x) => x.tipo === 'cancelado')) {
    if (c.turnos.mias.some((t) => t.fecha === a.fecha && t.turno === a.turno && t.estado === 'quitada')) c.avisos.push(`Te han quitado el turno del ${D.fechaCorta(D.deIso(a.fecha))}`);
  }
}

const avisar = () => globalThis.dispatchEvent?.(new Event('gsw-solicitudes'));

/** Lo concedido pasa al calendario del móvil; si luego se anula o se deshace, vuelve lo que había antes.
 *  Lo anterior se guarda dentro del propio cambio, así no se pierde aunque se vuelva a conectar el móvil. */
function aplicar(c) {
  const p = perfil();
  if (p?.tipo !== 'relevos') return;
  for (const s of c.mias) {
    const d = D.deIso(s.fecha), actual = P.cambios()[s.fecha];
    if (s.estado === 'aceptada' || s.estado === 'apuntada') {
      if (actual?.sol === s.id) continue;
      const antes = actual?.sol ? actual.antes : actual;
      P.guardarCambio(relevoEn(p, s.fecha), d, { tipo: s.tipo, sol: s.id, ...(antes ? { antes } : {}) });
    } else if (actual?.sol === s.id) {
      P.guardarCambio(actual.antes?.relevo, d, actual.antes || null);
    }
  }
}

async function ronda() {
  const con = activa();
  if (!con) return;
  const { llave } = con;
  const sigue = () => S.conexion()?.llave === llave;
  const reintentar = (e) => !e.estado || e.estado >= 500 || e.estado === 429 || e.estado === 401;
  for (const { id, tipo, fecha } of cache().cola) {
    let error = null, hecha = null;
    const antesDeEnviar = cache(), suya = antesDeEnviar.cola.find((y) => y.id === id);
    if (!suya) continue;
    // anulada sin haber salido nunca del móvil: no se envía
    if (suya.anular && !suya.intento) {
      antesDeEnviar.cola = antesDeEnviar.cola.filter((y) => y.id !== id);
      escribir(S.K_SOL, antesDeEnviar);
      continue;
    }
    suya.intento = true;
    escribir(S.K_SOL, antesDeEnviar);
    try { hecha = await S.pedir('POST', '/v1/solicitudes', { llave, cuerpo: { id, tipo, fecha } }); } catch (e) {
      if (reintentar(e)) throw e; // se reintenta otro día
      error = e.message;
    }
    if (!sigue()) return;
    // anulada antes de saber si había llegado (o mientras se enviaba): se anula también en el servidor
    const anular = !!cache().cola.find((y) => y.id === id)?.anular;
    if (anular && !error) {
      try { hecha = await S.pedir('POST', `/v1/solicitudes/${id}/cancelar`, { llave, cuerpo: {} }); } catch (e) { if (reintentar(e)) throw e; error = e.message; }
      if (!sigue()) return;
    }
    const c = cache();
    c.cola = c.cola.filter((y) => y.id !== id);
    // se guarda ya lo contestado: si luego falla la descarga, no desaparece del móvil
    if (hecha && !error) c.mias = [...c.mias.filter((y) => y.id !== id), hecha];
    if (error) c.avisos.push(`No se ha podido ${anular ? 'anular' : 'pedir'} el ${D.fechaCorta(D.deIso(fecha))}: ${error}`);
    escribir(S.K_SOL, c);
  }
  // cada parte se trae por separado: si una falla, las demás se guardan igual
  const r = await S.pedir('GET', '/v1/solicitudes', { llave });
  const turnosNuevos = await S.pedir('GET', '/v1/turnos', { llave }).catch(() => null);
  // si fallan las notas se quedan las que había, siempre que sigan siendo del mismo relevo
  const notasNuevas = r.equipo ? await S.pedir('GET', '/v1/notas', { llave }).then((x) => x.notas, () => cache().notas.filter((n) => n.relevo === con.yo.relevo)) : [];
  if (!sigue()) return;
  const c = cache(), antes = JSON.stringify(c);
  for (const s of r.mias) {
    const v = c.mias.find((x) => x.id === s.id);
    if (v?.estado === 'pendiente' && (s.estado === 'aceptada' || s.estado === 'rechazada')) c.avisos.push(`Te han ${s.estado === 'aceptada' ? 'aceptado' : 'rechazado'} la solicitud del ${D.fechaCorta(D.deIso(s.fecha))}`);
  }
  c.mias = r.mias;
  c.equipo = r.equipo;
  if (turnosNuevos) c.turnos = turnosNuevos;
  c.notas = notasNuevas;
  aplicar(c);
  if (turnosNuevos) aplicarTurnos(c);
  if (JSON.stringify(c) !== antes) { escribir(S.K_SOL, c); avisar(); }
}

let enCurso = null, otra = false;
/** Envía la cola y trae el estado. De una en una; si piden otra mientras tanto, se repite al acabar. */
export function refrescar() {
  if (enCurso) { otra = true; return enCurso; }
  enCurso = (async () => {
    try { do { otra = false; await ronda(); } while (otra); } catch (e) { console.warn(e.message); } finally { enCurso = null; }
  })();
  return enCurso;
}
S.alSincronizar(refrescar);

/** Avisos sin leer (respuestas del mando o peticiones que no se pudieron enviar) */
export function recogerAvisos() {
  const c = cache(), a = c.avisos;
  if (a.length) { c.avisos = []; escribir(S.K_SOL, c); }
  return a;
}

const nuevoId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('');

/** Pide un día. Devuelve false si se ha quedado sin enviar. */
export async function pedirDia(tipo, fecha) {
  if (!activa()) throw new Error('Tu móvil aún no está aprobado');
  if (mias().some((x) => x.fecha === fecha && ['pendiente', 'aceptada', 'apuntada', 'sin-enviar'].includes(x.estado))) throw new Error('Ya tienes una solicitud para ese día');
  const id = nuevoId(), c = cache();
  c.cola.push({ id, tipo, fecha });
  escribir(S.K_SOL, c);
  avisar();
  await refrescar();
  return !cache().cola.some((x) => x.id === id);
}

export async function anular(id) {
  const c = cache(), enCola = c.cola.find((x) => x.id === id);
  if (enCola && !c.mias.some((x) => x.id === id)) {
    enCola.anular = true; // puede que ya haya llegado: lo resuelve la siguiente ronda
    escribir(S.K_SOL, c);
    avisar();
    refrescar();
    return;
  }
  await S.pedir('POST', `/v1/solicitudes/${id}/cancelar`, { llave: activa()?.llave, cuerpo: {} });
  await refrescar();
}

export async function responder(id, decision, revision) {
  try { await S.pedir('POST', `/v1/solicitudes/${id}/responder`, { llave: activa()?.llave, cuerpo: { decision, revision } }); } finally { await refrescar(); }
}

// ---------- Turnos de eventuales ----------
const conLlave = async (ruta, cuerpo) => {
  if (!activa()) throw new Error('Tu móvil aún no está aprobado');
  try { return await S.pedir('POST', ruta, { llave: activa().llave, cuerpo }); } finally { await refrescar(); }
};
export const asignarTurnos = async (persona, fechas, turno, zona, puesto) => (await conLlave('/v1/turnos', { persona, fechas, turno, zona, puesto })).hechas;
export const quitarTurno = (id) => conLlave(`/v1/turnos/${id}/quitar`, {});
export const responderTurno = (id, decision, version) => conLlave(`/v1/turnos/${id}/responder`, { decision, version });
export const marcarDisponible = (fecha, puedo) => conLlave('/v1/disponibilidad', { fecha, puedo });

// ---------- Notas entre mandos ----------
export const notas = () => cache().notas;
export const ponerNota = (texto) => conLlave('/v1/notas', { id: nuevoId(), texto });
export const borrarNota = (id) => conLlave(`/v1/notas/${id}/borrar`, {});
