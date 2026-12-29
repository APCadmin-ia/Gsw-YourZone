// Días libres y salidas pedidos a través del servidor. Se guarda una copia en el móvil (gsw2.solicitudes)
// para verlo sin conexión; lo pedido sin red queda en cola y sale en cuanto la haya.
import * as S from './servidor.js';
import * as D from './datos.js';
import * as P from './personal.js';
import { perfil, relevoEn } from './usuario.js';
import { leer, escribir } from './almacen.js';

const cache = () => ({ mias: [], equipo: null, cola: [], avisos: [], ...leer(S.K_SOL, {}) });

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
    let error = null;
    try { await S.pedir('POST', '/v1/solicitudes', { llave, cuerpo: { id, tipo, fecha } }); } catch (e) {
      if (reintentar(e)) throw e; // se reintenta otro día
      error = e.message;
    }
    if (!sigue()) return;
    // anulada antes de saber si había llegado (o mientras se enviaba): se anula también en el servidor
    const anular = !!cache().cola.find((y) => y.id === id)?.anular;
    if (anular && !error) {
      try { await S.pedir('POST', `/v1/solicitudes/${id}/cancelar`, { llave, cuerpo: {} }); } catch (e) { if (reintentar(e)) throw e; error = e.message; }
      if (!sigue()) return;
    }
    const c = cache();
    c.cola = c.cola.filter((y) => y.id !== id);
    if (error) c.avisos.push(`No se ha podido ${anular ? 'anular' : 'pedir'} el ${D.fechaCorta(D.deIso(fecha))}: ${error}`);
    escribir(S.K_SOL, c);
  }
  const r = await S.pedir('GET', '/v1/solicitudes', { llave });
  if (!sigue()) return;
  const c = cache(), antes = JSON.stringify(c);
  for (const s of r.mias) {
    const v = c.mias.find((x) => x.id === s.id);
    if (v?.estado === 'pendiente' && (s.estado === 'aceptada' || s.estado === 'rechazada')) c.avisos.push(`Te han ${s.estado === 'aceptada' ? 'aceptado' : 'rechazado'} la solicitud del ${D.fechaCorta(D.deIso(s.fecha))}`);
  }
  c.mias = r.mias;
  c.equipo = r.equipo;
  aplicar(c);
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
