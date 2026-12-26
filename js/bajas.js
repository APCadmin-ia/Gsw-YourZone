// Bajas (incapacidad temporal) para los perfiles Relevos y H. oficina. Se guardan SOLO en este móvil.
//   gsw2.bajas = [{ id, desde: "2027-03-02", hasta: "2027-03-20" | "" (sigue de baja), tipo: "comun" | "accidente" | "otra" }]
// Un día de baja no cuenta como trabajado: no suma noches, festivos ni días, y no gasta vacaciones.
// Módulo sin dependencias de personal.js para que este pueda usarlo sin importaciones circulares.
import * as D from './datos.js';

const K = 'gsw2.bajas';
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaValida = (k) => typeof k === 'string' && FECHA.test(k) && D.iso(D.deIso(k)) === k;
export const HORAS_JORNADA = 8;
export const MAX_BAJAS = 200;

export const TIPOS_BAJA = {
  comun: { nombre: 'Enfermedad común o accidente no laboral', corto: 'Enfermedad común' },
  accidente: { nombre: 'Accidente de trabajo o enfermedad profesional', corto: 'Accidente de trabajo' },
  otra: { nombre: 'Otra', corto: 'Otra' },
};

export function limpiarBajas(lista) {
  if (!Array.isArray(lista)) return [];
  const out = [];
  for (const b of lista.slice(0, MAX_BAJAS)) {
    if (!b || !fechaValida(b.desde)) continue;
    const hasta = b.hasta === '' || b.hasta == null ? '' : fechaValida(b.hasta) && b.hasta >= b.desde ? b.hasta : null;
    if (hasta === null) continue;
    out.push({ id: typeof b.id === 'string' && /^[\w-]{3,40}$/.test(b.id) ? b.id : 'b' + out.length + Date.now().toString(36), desde: b.desde, hasta, tipo: Object.prototype.hasOwnProperty.call(TIPOS_BAJA, b.tipo) ? b.tipo : 'otra' });
  }
  return out.sort((a, b) => b.desde.localeCompare(a.desde));
}
export function bajas() {
  try { return limpiarBajas(JSON.parse(localStorage.getItem(K))); } catch { return []; }
}
export const guardarBajas = (lista) => localStorage.setItem(K, JSON.stringify(limpiarBajas(lista)));
export const nuevaIdBaja = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Guarda o cambia una baja. Devuelve { ok, msg }. No deja que dos bajas se solapen. */
export function guardarBaja(b, lista = bajas()) {
  const hasta = b.hasta || '';
  if (!fechaValida(b.desde)) return { ok: false, msg: 'Elige la fecha de inicio' };
  if (hasta && !fechaValida(hasta)) return { ok: false, msg: 'La fecha de fin no es válida' };
  if (hasta && hasta < b.desde) return { ok: false, msg: 'El fin no puede ser antes del inicio' };
  const resto = lista.filter((x) => x.id !== b.id);
  const fin = (x) => x.hasta || '9999-12-31';
  if (resto.some((x) => x.desde <= (hasta || '9999-12-31') && fin(x) >= b.desde)) return { ok: false, msg: 'Esas fechas se solapan con otra baja' };
  if (resto.length >= MAX_BAJAS) return { ok: false, msg: `Máximo ${MAX_BAJAS} bajas` };
  const nueva = limpiarBajas([...resto, { ...b, hasta, id: b.id || nuevaIdBaja() }]);
  return { ok: true, lista: nueva };
}
export const quitarBaja = (id, lista = bajas()) => lista.filter((b) => b.id !== id);

/** Último día que cuenta de una baja: el de fin, o hoy si sigue de baja */
const finEfectivo = (b, ref) => b.hasta || D.iso(ref);
/** Baja que cubre un día (null si no hay). Una baja abierta cubre desde su inicio hasta hoy. */
export function enBaja(d, lista = bajas(), ref = D.hoy()) {
  const k = D.iso(d);
  return lista.find((b) => b.desde <= k && k <= finEfectivo(b, ref)) || null;
}

/**
 * Resumen de un año: días naturales de baja y jornadas de trabajo que se han dejado de hacer.
 * esLaborable(d) dice si ese día tocaba trabajar (turno de relevos o día laborable de oficina).
 */
export function resumenBajas(anio, esLaborable, lista = bajas(), ref = D.hoy()) {
  let dias = 0, jornadas = 0;
  const porTipo = { comun: 0, accidente: 0, otra: 0 };
  for (const b of lista) {
    const desde = D.deIso(b.desde < `${anio}-01-01` ? `${anio}-01-01` : b.desde);
    const hasta = D.deIso(finEfectivo(b, ref) > `${anio}-12-31` ? `${anio}-12-31` : finEfectivo(b, ref));
    if (hasta < desde) continue;
    for (const d of D.dias(desde, hasta)) {
      dias++;
      porTipo[b.tipo]++;
      if (esLaborable(d)) { jornadas++; }
    }
  }
  const horas = jornadas * HORAS_JORNADA;
  return { dias, jornadas, horas, porTipo, bajas: lista.filter((b) => b.desde <= `${anio}-12-31` && finEfectivo(b, ref) >= `${anio}-01-01`) };
}

/** Texto corto del periodo de una baja */
export function periodoTexto(b) {
  const f = (k) => `${D.fechaCorta(D.deIso(k))} ${k.slice(0, 4)}`;
  return b.hasta ? (b.hasta === b.desde ? f(b.desde) : `${f(b.desde)} – ${f(b.hasta)}`) : `desde el ${f(b.desde)} (sigue de baja)`;
}

/**
 * Días de baja de un mes según su orden dentro de cada baja: del 1.º al 3.º, del 4.º al 15.º (los paga la empresa)
 * y del 16.º en adelante (los paga la Seguridad Social). «naturales» cuenta todos los días del mes en baja.
 */
export function diasITMes(a, m, lista = bajas(), ref = D.hoy()) {
  const out = { d13: 0, d415: 0, d16: 0, naturales: 0, otros: 0 };
  const ultimo = new Date(a, m + 1, 0).getDate();
  for (const b of lista) {
    const ini = D.deIso(b.desde), fin = D.deIso(finEfectivo(b, ref));
    for (let i = 1; i <= ultimo; i++) {
      const d = new Date(a, m, i);
      if (d < ini || d > fin) continue;
      const n = Math.round((d - ini) / 864e5) + 1;
      out.naturales++;
      if (b.tipo && b.tipo !== 'comun') out.otros++;
      if (n <= 3) out.d13++; else if (n <= 15) out.d415++; else out.d16++;
    }
  }
  return out;
}
