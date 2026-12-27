// Reglas del convenio para eventuales. Todo PURO (sin pantalla ni almacenamiento del calendario), para poder probarlo.
// Art. 24 (nuevo ingreso en puestos valorados): ingreso nivel 6, 7º mes nivel 9, 13º nivel 12, 19º el inmediatamente
// inferior al del puesto (mínimo 12) y, con más de 24 meses, el del puesto. La permanencia suma los contratos
// «o, alternativamente», 120 días de trabajo efectivo en cada tramo: se pasa de tramo con lo que llegue antes.
// Art. 20 (antigüedad): desde el inicio de la relación; no cuentan los parones de 6 meses o más.
// Se guarda SOLO en este móvil: gsw2.eventual = { contratos: [{ desde, hasta }], categoria, tramoManual: { tramo, desde } | null }

const K = 'gsw2.eventual';
export const MESES_TRAMO = 6;
export const DIAS_TRAMO = 120;
export const CATEGORIA_EVENTUAL = 'Especialista';
export const TRAMOS = [
  { n: 1, nombre: 'Ingreso', regla: 'escalón 6' },
  { n: 2, nombre: 'Desde el 7º mes', regla: 'escalón 9' },
  { n: 3, nombre: 'Desde el 13º mes', regla: 'escalón 12' },
  { n: 4, nombre: 'Desde el 19º mes', regla: 'uno menos que el puesto (mínimo 12)' },
  { n: 5, nombre: 'Más de 24 meses', regla: 'el del puesto' },
];

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const aFecha = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)));
const aIso = (d) => d.toISOString().slice(0, 10);
export const fechaValida = (k) => typeof k === 'string' && FECHA.test(k) && k >= '1970-01-01' && k <= '2100-12-31' && aIso(aFecha(k)) === k;
const sumarDias = (d, n) => new Date(d.getTime() + n * 864e5);
const diasDelMes = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
/** Suma meses sin desbordar: 31 de agosto + 6 meses = último día de febrero */
const sumarMeses = (d, n) => {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  x.setUTCDate(Math.min(d.getUTCDate(), diasDelMes(x)));
  return x;
};

export function limpiarConfig(o) {
  const out = { contratos: [], categoria: CATEGORIA_EVENTUAL, tramoManual: null };
  if (!o || typeof o !== 'object') return out;
  const lista = (Array.isArray(o.contratos) ? o.contratos : []).slice(0, 500)
    .filter((c) => c && fechaValida(c.desde) && (!c.hasta || (fechaValida(c.hasta) && c.hasta >= c.desde)))
    .map((c) => ({ desde: c.desde, hasta: c.hasta || '' }))
    .sort((a, b) => a.desde.localeCompare(b.desde) || (a.hasta || '9').localeCompare(b.hasta || '9'));
  const vistos = new Set();
  out.contratos = lista.filter((c) => { const k = c.desde + c.hasta; if (vistos.has(k)) return false; vistos.add(k); return true; });
  if (typeof o.categoria === 'string') out.categoria = o.categoria.slice(0, 60);
  const t = o.tramoManual;
  if (t && Number.isInteger(t.tramo) && t.tramo >= 1 && t.tramo <= 5 && fechaValida(t.desde)) out.tramoManual = { tramo: t.tramo, desde: t.desde };
  return out;
}
export const config = () => { try { return limpiarConfig(JSON.parse(localStorage.getItem(K))); } catch { return limpiarConfig(null); } };
export const guardarConfig = (c) => localStorage.setItem(K, JSON.stringify(limpiarConfig(c)));
export const hayConfig = () => localStorage.getItem(K) !== null;

/** Contratos sin solapes (dos contratos seguidos o montados no se cuentan dos veces) */
export function periodos(contratos) {
  const out = [];
  for (const c of contratos) {
    const ult = out[out.length - 1];
    const fin = c.hasta || '9999-12-31';
    if (ult && (ult.hasta === '9999-12-31' || c.desde <= aIso(sumarDias(aFecha(ult.hasta), 1)))) { if (fin > ult.hasta) ult.hasta = fin; }
    else out.push({ desde: c.desde, hasta: fin });
  }
  return out;
}

/**
 * Tramo del art. 24 que corresponde en una fecha. `trabajados` son las fechas con trabajo apuntado.
 * Devuelve { tramo, meses, dias, manual } (meses y días ya acumulados dentro del tramo) o null si faltan datos.
 */
export function tramoEn(fecha, cfg, trabajados = []) {
  if (!fechaValida(fecha)) return null;
  const manual = cfg.tramoManual && cfg.tramoManual.desde <= fecha ? cfg.tramoManual : null;
  const per = periodos(cfg.contratos);
  const inicio = manual ? manual.desde : per[0]?.desde;
  if (!inicio || inicio > fecha) return null;
  const dias = new Set(trabajados);
  let tramo = manual ? manual.tramo : 1, meses = 0, efectivos = 0;
  const fin = aFecha(fecha);
  for (let d = aFecha(inicio); d < fin && tramo < 5; d = sumarDias(d, 1)) {
    const k = aIso(d);
    // con el tramo puesto a mano y sin contratos apuntados, se entiende que se sigue contratado
    if (per.length ? per.some((p) => k >= p.desde && k <= p.hasta) : true) meses += 1 / diasDelMes(d);
    if (dias.has(k)) efectivos++;
    if (meses >= MESES_TRAMO - 1e-9 || efectivos >= DIAS_TRAMO) { tramo++; meses = 0; efectivos = 0; }
  }
  return { tramo, meses, dias: efectivos, manual: !!manual };
}

/** Escalón que se cobra según el tramo y el nivel del puesto que se cubre. null si hace falta el nivel y no se sabe. */
export function escalonDe(nivel, tramo) {
  const n = Number.isInteger(nivel) ? nivel : null;
  if (tramo >= 5) return n;
  if (tramo === 4) return n === null ? null : Math.min(n, Math.max(12, n - 1));
  const escala = [0, 6, 9, 12][tramo];
  if (!escala) return null;
  return n === null ? escala : Math.min(n, escala);
}

/** Fecha a efectos de quinquenios: el primer contrato, retrasado lo que duren los parones de 6 meses o más */
export function fechaAntiguedad(cfg) {
  const per = periodos(cfg.contratos);
  if (!per.length) return '';
  let fuera = 0;
  for (let i = 1; i < per.length; i++) {
    const libre = sumarDias(aFecha(per[i - 1].hasta), 1), vuelve = aFecha(per[i].desde);
    if (sumarMeses(libre, MESES_TRAMO) <= vuelve) fuera += Math.round((vuelve - libre) / 864e5);
  }
  return aIso(sumarDias(aFecha(per[0].desde), fuera));
}
