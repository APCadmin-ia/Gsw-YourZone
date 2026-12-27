// Reglas del convenio para eventuales. Todo PURO (sin pantalla ni almacenamiento del calendario), para poder probarlo.
// Art. 24 (nuevo ingreso en puestos valorados): ingreso nivel 6, 7º mes nivel 9, 13º nivel 12, 19º el inmediatamente
// inferior al del puesto (mínimo 12) y, con más de 24 meses, el del puesto. La permanencia suma los contratos
// «o, alternativamente», 120 días de trabajo efectivo en cada tramo: se pasa de tramo con lo que llegue antes.
// Art. 20 (antigüedad): desde el inicio de la relación; no cuentan los parones de 6 meses o más.
// Se guarda SOLO en este móvil: gsw2.eventual = { contratos: [{ desde, hasta }], categoria, tramoManual: { tramo, desde } | null }

const K = 'gsw2.eventual';
export const MAX_CONTRATOS = 3000;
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
  const lista = (Array.isArray(o.contratos) ? o.contratos : []).slice(0, MAX_CONTRATOS)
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
 * Tramo del art. 24 en cada fecha. `trabajados` son las fechas con trabajo apuntado.
 * Devuelve una función fecha → { tramo, meses, dias } (acumulado dentro del tramo), o null si faltan datos.
 * El calendario se recorre una sola vez, aunque se pregunten cientos de fechas.
 */
export function calculadorTramos(cfg, trabajados = []) {
  const per = periodos(cfg.contratos), dias = new Set(trabajados);
  // Los meses son naturales (del 15 de febrero al 15 de agosto son 6). Al juntar contratos, 30 días sueltos hacen un mes.
  const tramoDias = MESES_TRAMO * 30;
  // En una racha en curso un mes solo cuenta entero cuando se cumple (tope 29 días sueltos); al acabar el contrato,
  // 30 días sueltos ya son un mes (tope 30).
  const llevado = (ancla, hasta, tope = 29) => { // días «de convenio» desde ancla hasta hasta (sin incluirlo)
    let m = 0;
    while (sumarMeses(ancla, m + 1) <= hasta) m++;
    return m * 30 + Math.min(tope, Math.round((hasta - sumarMeses(ancla, m)) / 864e5));
  };
  const serie = (inicio, tramoInicial) => {
    const t0 = aFecha(inicio);
    // `usado` = lo ya gastado de la racha en tramos anteriores: se mantiene la fecha de referencia de un tramo a otro
    let tramo = tramoInicial, previos = 0, efectivos = 0, ancla = null, usado = 0;
    const estados = [{ tramo, meses: 0, dias: 0 }]; // estados[i] = antes de trabajar el día inicio+i
    return (fecha) => {
      const n = Math.round((aFecha(fecha) - t0) / 864e5);
      while (estados.length <= n && tramo < 5) {
        const d = sumarDias(t0, estados.length - 1), k = aIso(d), manana = sumarDias(d, 1);
        // con el tramo puesto a mano y sin contratos apuntados, se entiende que se sigue contratado
        const contratado = per.length ? per.some((p) => k >= p.desde && k <= p.hasta) : true;
        if (contratado && !ancla) {
          ancla = d; usado = 0;
        }
        if (!contratado && ancla) {
          previos += llevado(ancla, d, 30) - usado; ancla = null;
          if (previos >= tramoDias && tramo < 5) { tramo++; previos -= tramoDias; efectivos = 0; } // se completa al acabar el contrato
        }
        if (dias.has(k)) efectivos++;
        // la misma cuenta decide el ascenso y lo que se lleva
        const falta = tramoDias - previos;
        const porTiempo = contratado && llevado(ancla, manana) - usado >= falta;
        if (porTiempo || efectivos >= DIAS_TRAMO) {
          tramo++; previos = 0; efectivos = 0;
          if (porTiempo) usado += falta; else ancla = null;
        }
        estados.push({ tramo, meses: (previos + (ancla ? Math.max(0, llevado(ancla, manana) - usado) : 0)) / 30, dias: efectivos });
      }
      return n < estados.length ? { ...estados[n] } : { tramo: 5, meses: 0, dias: 0 };
    };
  };
  const manual = cfg.tramoManual;
  const auto = per.length ? serie(per[0].desde, 1) : null;
  const aMano = manual ? serie(manual.desde, manual.tramo) : null;
  return (fecha) => {
    if (!fechaValida(fecha)) return null;
    if (aMano && fecha >= manual.desde) return { ...aMano(fecha), manual: true };
    return auto && fecha >= per[0].desde ? { ...auto(fecha), manual: false } : null;
  };
}
export const tramoEn = (fecha, cfg, trabajados = []) => calculadorTramos(cfg, trabajados)(fecha);

/** Escalón que se cobra según el tramo y el nivel del puesto que se cubre. null si hace falta el nivel y no se sabe. */
export function escalonDe(nivel, tramo) {
  const n = Number.isInteger(nivel) ? nivel : null;
  if (tramo >= 5) return n;
  if (tramo === 4) return n === null ? null : Math.max(12, n - 1);
  return [null, 6, 9, 12][tramo] ?? null;
}

/** Fecha a efectos de quinquenios: el primer contrato, retrasado lo que duren los parones de 6 meses o más */
export function fechaAntiguedad(cfg, hasta = '9999-12-31') {
  // un contrato posterior no cambia la antigüedad de los meses anteriores
  const per = periodos(cfg.contratos).filter((p) => p.desde <= hasta);
  if (!per.length) return '';
  let fuera = 0;
  for (let i = 1; i < per.length; i++) {
    const libre = sumarDias(aFecha(per[i - 1].hasta), 1), vuelve = aFecha(per[i].desde);
    if (sumarMeses(libre, MESES_TRAMO) <= vuelve) fuera += Math.round((vuelve - libre) / 864e5);
  }
  return aIso(sumarDias(aFecha(per[0].desde), fuera));
}
