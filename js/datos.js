// Carga y consulta del calendario de relevos (archivo calendario_AAAA.json)
export const RELEVOS = ['A', 'B', 'C', 'D', 'E'];
export const NOMBRE_TURNO = { M: 'Mañana', T: 'Tarde', N: 'Noche', L: 'Libre', V: 'Vacaciones' };
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const DIAS_CORTOS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

import * as A from './admin-datos.js';

// Años disponibles. Para añadir un año: subir data/calendario_AAAA.json y ponerlo en data/indice.json.
export const ANIOS = [2027];
export const publicados = {}; // año -> calendario tal como está publicado (sin cambios del administrador)
export let listados = []; // años que dice el índice publicado; null si no se ha podido leer

const cal = {};      // año -> objeto del archivo
const festivos = {}; // 'AAAA-MM-DD' -> tipo

export function validar(c, anio) {
  const errores = [];
  if (!c || typeof c !== 'object') return ['el archivo está vacío'];
  if (c.formato !== 'calendario-relevos') errores.push('formato desconocido');
  if (c.festivos !== undefined && !(Array.isArray(c.festivos) && c.festivos.every((f) => f && /^\d{4}-\d{2}-\d{2}$/.test(f.fecha) && typeof f.tipo === 'string' && f.fecha.startsWith(`${anio}-`) && iso(deIso(f.fecha)) === f.fecha))) errores.push('la lista de festivos no es válida (cada fecha tiene que existir y ser de ese año)');
  else if (c.festivos && new Set(c.festivos.map((f) => f.fecha)).size !== c.festivos.length) errores.push('hay festivos repetidos');
  const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (c.dias_libres !== undefined && !(c.dias_libres && typeof c.dias_libres === 'object' && Object.values(c.dias_libres).every((n) => typeof n === 'number' && n >= 0 && n <= 60))) errores.push('los días libres no son válidos');
  if (c.horarios !== undefined && !['M', 'T', 'N'].every((t) => Array.isArray(c.horarios?.[t]) && c.horarios[t].length === 2 && c.horarios[t].every((x) => typeof x === 'string' && HORA.test(x)))) errores.push('los horarios no son válidos (hacen falta M, T y N con horas HH:MM)');
  if (c['año'] !== anio) errores.push(`el año del archivo (${c['año']}) no coincide con ${anio}`);
  for (const r of RELEVOS) {
    for (let m = 1; m <= 12; m++) {
      const k = String(m).padStart(2, '0');
      const s = c.relevos?.[r]?.[k];
      const dias = new Date(anio, m, 0).getDate();
      if (typeof s !== 'string') { errores.push(`relevo ${r}, mes ${k}: falta`); continue; }
      if (s.length !== dias) errores.push(`relevo ${r}, mes ${k}: tiene ${s.length} letras y el mes tiene ${dias} días`);
      if (!/^[MTNLV]*$/.test(s)) errores.push(`relevo ${r}, mes ${k}: letras no válidas`);
    }
  }
  return errores;
}

const pedir = async (url) => (await fetch(url, { cache: 'no-cache' })).json();

export async function cargar() {
  const errores = [];
  let anios = [2027];
  listados = null;
  try {
    const i = await pedir('data/indice.json');
    const l = (i?.calendarios || []).filter((a) => Number.isInteger(a) && a >= 2027 && a <= 2100);
    if (l.length) { anios = l; listados = l; }
  } catch { /* sin índice: el calendario de siempre */ }
  await Promise.all(anios.map(async (a) => {
    try {
      const c = await pedir(`data/calendario_${a}.json`);
      const e = validar(c, a);
      if (e.length) errores.push(...e.map((x) => `${a}: ${x}`));
      else publicados[a] = c;
    } catch (err) {
      errores.push(`${a}: no se pudo cargar (${err.message})`);
    }
  }));
  aplicar();
  return errores;
}

/** Junta lo publicado con los calendarios cargados por el administrador en este móvil */
export function aplicar() {
  const c = A.cambios();
  let limpiar = false;
  for (const k of Object.keys(cal)) delete cal[k];
  for (const k of Object.keys(festivos)) delete festivos[k];
  Object.assign(cal, publicados);
  for (const [a, x] of Object.entries(c.calendarios)) {
    // Si el año está publicado pero no se ha podido descargar, no se toca el cambio local
    if (!publicados[a] && x.base !== A.huella(undefined)) { if (x.datos && !validar(x.datos, +a).length) cal[a] = x.datos; continue; }
    const v = A.vigente(x, publicados[a]);
    if (v.descartar) { delete c.calendarios[a]; limpiar = true; }
    else if (v.datos && !validar(v.datos, +a).length) cal[a] = v.datos;
  }
  if (limpiar) A.guardar(c);
  const anios = Object.keys(cal).map(Number).sort((a, b) => a - b);
  ANIOS.splice(0, ANIOS.length, ...(anios.length ? anios : [2027]));
  for (const x of Object.values(cal)) for (const f of x.festivos || []) festivos[f.fecha] = f.tipo;
}

export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const deIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const hoy = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
export const sumarDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const mismoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function hayDatos(d) { return !!cal[d.getFullYear()]; }
export const hayCalendario = (anio) => !!cal[anio];
export function rango() {
  const a = Math.min(...ANIOS), b = Math.max(...ANIOS);
  return { desde: new Date(a, 0, 1), hasta: new Date(b, 11, 31) };
}

/** Turno ('M','T','N','L','V') de un relevo en una fecha, o null si no hay calendario */
export function turno(relevo, d) {
  const c = cal[d.getFullYear()];
  if (!c) return null;
  const s = c.relevos[relevo]?.[String(d.getMonth() + 1).padStart(2, '0')];
  return s ? s[d.getDate() - 1] : null;
}

export function festivo(d) { return festivos[iso(d)] || null; }
/** Día que cuenta como festivo para el plus: sábado, domingo o festivo oficial */
export function diaPlus(d) { return d.getDay() === 0 || d.getDay() === 6 || !!festivo(d); }
const HORARIOS_DEF = { M: ['06:00', '14:00'], T: ['14:00', '22:00'], N: ['22:00', '06:00'] };
export function horario(t, anio = ANIOS[0]) { return (cal[anio]?.horarios || HORARIOS_DEF)[t] || null; }
export function diasLibres(relevo, anio) { return cal[anio]?.dias_libres?.[relevo] ?? null; }
export function listaFestivos() {
  return Object.entries(festivos).sort().map(([f, t]) => ({ fecha: deIso(f), tipo: t }));
}
export const trabaja = (t) => t === 'M' || t === 'T' || t === 'N';

/** Recorre días entre dos fechas (incluidas) */
export function* dias(desde, hasta) {
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) yield d;
}

/** Agrupa días consecutivos con el mismo valor booleano en bloques {desde, hasta} */
export function bloques(listaFechas) {
  const out = [];
  for (const d of listaFechas) {
    const u = out[out.length - 1];
    if (u && mismoDia(sumarDias(u.hasta, 1), d)) u.hasta = d; else out.push({ desde: d, hasta: d });
  }
  return out;
}

export function fechaLarga(d, conAnio = false) {
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}${conAnio ? ' de ' + d.getFullYear() : ''}`;
}
export function fechaCorta(d) { return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; }
export function rangoTexto(b) {
  if (mismoDia(b.desde, b.hasta)) return fechaLarga(b.desde);
  if (b.desde.getMonth() === b.hasta.getMonth()) return `del ${b.desde.getDate()} al ${b.hasta.getDate()} de ${MESES[b.desde.getMonth()]}`;
  return `del ${b.desde.getDate()} de ${MESES[b.desde.getMonth()]} al ${b.hasta.getDate()} de ${MESES[b.hasta.getMonth()]}`;
}
export const TIPO_FESTIVO = { nacional: 'Festivo nacional', autonomico: 'Festivo autonómico', municipal: 'Festivo local' };
