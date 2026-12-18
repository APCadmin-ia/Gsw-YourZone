// Perfil H. oficina: horario L-V (según zona y época del año), vacaciones elegidas por la persona y horas extra.
// Todo se guarda SOLO en este móvil.
//   gsw2.vacaciones = ["2027-03-01", ...]                      (días de vacaciones elegidos)
//   gsw2.horasExtra = { "2027-03-04": { horas: 2.5, nota: "" } }
import * as D from './datos.js';
import { leer, escribir } from './personal.js';
import { HORARIO_OFICINA, HORARIOS_OFICINA, VACACIONES_OFICINA, HORAS_EXTRA, LIMITES } from './config.js';
import * as B from './bajas.js';

const K_VAC = 'gsw2.vacaciones';
const K_HORAS = 'gsw2.horasExtra';
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaValida = (k) => typeof k === 'string' && FECHA.test(k) && D.iso(D.deIso(k)) === k;

/** Día laborable de oficina: lunes a viernes que no es festivo oficial */
export const laborable = (d) => HORARIO_OFICINA.dias.includes(d.getDay()) && !D.festivo(d);
/** ¿Gasta un día de vacaciones? Depende de la regla de config (laborables o naturales) */
export const cuentaVacacion = (d) => (VACACIONES_OFICINA.computo === 'naturales' ? true : laborable(d));

// ================= Horario según zona y época =================
export const HORARIOS_NOMBRE = { fabrica: 'Fábrica', generales: 'Oficinas generales' };
export const GRUPOS_HORARIO = Object.keys(HORARIOS_OFICINA);
/** Horario que le toca a la persona: el que eligió en Ajustes o, si no, el de su zona (Oficinas = generales) */
export const grupoHorario = (p) => (p?.horario && HORARIOS_OFICINA[p.horario] ? p.horario : p?.zona === 'Oficinas' ? 'generales' : 'fabrica');
const hm = (t) => t.replace(/^0/, '');
const tramo = (a, b) => `${hm(a)} a ${hm(b)}`;
const enRango = (d, desde, hasta) => { const x = (d.getMonth() + 1) * 100 + d.getDate(); return x >= desde[0] * 100 + desde[1] && x <= hasta[0] * 100 + hasta[1]; };
const NOTA_FLEX = 'Puedes entrar entre las 8:00 y las 9:00 si cumples 8 horas; las que falten se recuperan en los 7 días siguientes.';

/** Horario de un día laborable: { grupo, tipo: 'partida'|'continua', texto, nota } */
export function horarioDia(d, p) {
  const g = grupoHorario(p), H = HORARIOS_OFICINA[g];
  const viernes = d.getDay() === 5;
  const mes = d.getMonth() + 1;
  let tipo = 'partida', texto, nota = NOTA_FLEX;
  if (g === 'generales' && mes === 8) { tipo = 'continua'; texto = tramo(...H.agosto); }
  else if (H.verano && enRango(d, H.verano.desde, H.verano.hasta)) {
    tipo = 'continua';
    texto = viernes && H.verano.viernes ? tramo(...H.verano.viernes) : tramo(...H.verano.continua);
    if (g === 'generales' && viernes && mes >= 6 && mes <= 9) nota += ' De junio a septiembre, si lo acuerdas con tu responsable, los viernes puedes hacer de 8:00 a 15:00 con cargo al exceso de jornada.';
  } else {
    texto = H.partida.map(([a, b]) => tramo(a, b)).join(' y de ');
    if (g === 'fabrica' && viernes) nota += ' Los viernes también puedes hacer jornada continua de 8:00 a 14:00 con cargo al exceso de jornada.';
    if (g === 'generales' && viernes && mes === 9) nota += ' En septiembre, si lo acuerdas con tu responsable, los viernes puedes hacer de 8:00 a 15:00 con cargo al exceso de jornada.';
  }
  return { grupo: g, tipo, texto, nota, nombre: H.nombre };
}
/** Frase para el agente y el detalle del día: «de 8:00 a 13:30 y de 14:30 a 17:00» */
export const horarioFrase = (d, p) => `de ${horarioDia(d, p).texto}`;
/** Horario general de la persona, sin fecha (resumen) */
export function horarioResumen(p) {
  const H = HORARIOS_OFICINA[grupoHorario(p)];
  return `${H.partida.map(([a, b]) => tramo(a, b)).join(' y de ')}`;
}
export const horarioTexto = (p) => horarioResumen(p);

// ================= Vacaciones =================
export function limpiarVacaciones(lista) {
  if (!Array.isArray(lista)) return [];
  return [...new Set(lista.filter(fechaValida))].sort().slice(0, LIMITES.registros);
}
export const vacaciones = () => limpiarVacaciones(leer(K_VAC, []));
export const guardarVacaciones = (lista) => escribir(K_VAC, limpiarVacaciones(lista));
export const esVacacion = (d, lista = vacaciones()) => lista.includes(D.iso(d));

export function resumenVacaciones(anio, lista = vacaciones(), bajas = B.bajas()) {
  const dias = lista.filter((k) => k.startsWith(anio + '-')).map(D.deIso);
  // Un día de vacaciones que coincide con una baja no gasta vacaciones (art. 33: se disfrutan en otra fecha)
  const enBaja = dias.filter((d) => cuentaVacacion(d) && B.enBaja(d, bajas));
  const usados = dias.filter(cuentaVacacion).length - enBaja.length;
  const total = VACACIONES_OFICINA.dias;
  return { total, usados, quedan: Math.max(0, total - usados), dias, bloques: bloquesVacaciones(dias), computo: VACACIONES_OFICINA.computo, enBaja: enBaja.length };
}

/** Agrupa días de vacaciones en periodos: los fines de semana y festivos intermedios no rompen el periodo */
export function bloquesVacaciones(dias) {
  const out = [];
  for (const d of [...dias].sort((a, b) => a - b)) {
    const u = out[out.length - 1];
    if (u) {
      let x = D.sumarDias(u.hasta, 1), seguido = true;
      while (x < d) { if (cuentaVacacion(x)) { seguido = false; break; } x = D.sumarDias(x, 1); }
      if (seguido) { u.hasta = d; u.n += cuentaVacacion(d) ? 1 : 0; continue; }
    }
    out.push({ desde: d, hasta: d, n: cuentaVacacion(d) ? 1 : 0 });
  }
  return out;
}

/**
 * Añade los días de un periodo (o un solo día). Solo se guardan los días que cuentan.
 * No deja pasar del límite anual: devuelve { ok, añadidos, msg }.
 */
export function añadirVacaciones(desde, hasta = desde, lista = vacaciones()) {
  if (hasta < desde) [desde, hasta] = [hasta, desde];
  const nuevos = [...D.dias(desde, hasta)].filter((d) => cuentaVacacion(d) && !lista.includes(D.iso(d)));
  if (!nuevos.length) return { ok: false, añadidos: 0, msg: 'En esas fechas no hay días laborables nuevos' };
  const porAnio = {};
  nuevos.forEach((d) => { porAnio[d.getFullYear()] = (porAnio[d.getFullYear()] || 0) + 1; });
  for (const [a, n] of Object.entries(porAnio)) {
    const r = resumenVacaciones(+a, lista);
    if (n > r.quedan) return { ok: false, añadidos: 0, msg: r.quedan ? `Solo te quedan ${r.quedan} días en ${a} y has elegido ${n}` : `Ya has usado los ${r.total} días de ${a}` };
  }
  const nueva = limpiarVacaciones([...lista, ...nuevos.map(D.iso)]);
  return { ok: true, añadidos: nuevos.length, lista: nueva };
}
export function quitarVacaciones(desde, hasta = desde, lista = vacaciones()) {
  const a = D.iso(desde), b = D.iso(hasta);
  return lista.filter((k) => k < a || k > b);
}

// ================= Horas extra =================
export function limpiarHoras(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [k, v] of Object.entries(obj).slice(0, LIMITES.registros)) {
    const h = horasValidas(v?.horas);
    if (!fechaValida(k) || h === null) continue;
    out[k] = { horas: h, nota: String(v.nota ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, LIMITES.texto) };
  }
  return out;
}
/** Horas válidas: múltiplo de media hora, entre 0,5 y el máximo diario. Si no, null */
export function horasValidas(x) {
  const n = typeof x === 'string' ? Number(x.replace(',', '.')) : x;
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const r = Math.round(n / HORAS_EXTRA.paso) * HORAS_EXTRA.paso;
  if (Math.abs(r - n) > 1e-9 || r < HORAS_EXTRA.paso || r > HORAS_EXTRA.maxDia) return null;
  return r;
}
export const horasExtra = () => limpiarHoras(leer(K_HORAS, {}));
export function guardarHoras(d, horas, nota = '') {
  const t = horasExtra();
  if (horas === null || horas === 0) delete t[D.iso(d)];
  else t[D.iso(d)] = { horas, nota };
  escribir(K_HORAS, limpiarHoras(t));
}
export const guardarTodasHoras = (obj) => escribir(K_HORAS, limpiarHoras(obj));
export function horasDia(d, t = horasExtra()) { return t[D.iso(d)] || null; }
/** Total de horas extra y lista de días de un mes (m = 0-11) o de todo el año (m = null) */
export function horasPeriodo(anio, m = null, t = horasExtra()) {
  const pref = m === null ? `${anio}-` : `${anio}-${String(m + 1).padStart(2, '0')}-`;
  const dias = Object.entries(t).filter(([k]) => k.startsWith(pref)).sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => ({ fecha: D.deIso(k), ...v }));
  return { total: dias.reduce((s, x) => s + x.horas, 0), dias };
}
export const fmtHoras = (h) => `${String(h).replace('.', ',')} ${h === 1 ? 'hora' : 'horas'}`;

/** Días laborables de un mes (para el resumen del calendario) */
export function resumenMesOficina(a, m, vac = vacaciones(), t = horasExtra(), bajas = B.bajas()) {
  let laborables = 0, trabajo = 0, vacacionesMes = 0, baja = 0;
  const ultimo = new Date(a, m + 1, 0).getDate();
  for (let i = 1; i <= ultimo; i++) {
    const d = new Date(a, m, i);
    if (!laborable(d)) continue;
    laborables++;
    if (B.enBaja(d, bajas)) baja++;
    else if (vac.includes(D.iso(d))) vacacionesMes++;
    else trabajo++;
  }
  return { laborables, trabajo, vacaciones: vacacionesMes, baja, horas: horasPeriodo(a, m, t).total };
}
