// Motor económico («Mi nómina»): calcula lo que te correspondería cobrar cada mes.
// Todo es PURO (sin pantalla): recibe los datos del mes y de la persona y devuelve las líneas con su explicación.
// Las cifras salen de data/economico.json (tablas con fecha de vigencia). Lo que aún no está confirmado
// con una nómina real va marcado como «estimación» (estimado: true).
const K = 'gsw2.economico';

const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
export const ymDe = (anio, mes) => `${anio}-${String(mes + 1).padStart(2, '0')}`; // mes: 0-11
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const nombreMes = (ym) => `${MESES[+ym.slice(5) - 1]} de ${ym.slice(0, 4)}`;
export const euros = (n) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const sumaMeses = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5) - 1 + n, 1); return ymDe(d.getFullYear(), d.getMonth()); };

// ================= Datos (tablas) =================
let DATOS = null;
export async function cargarEconomico(cargador = () => fetch('data/economico.json').then((r) => { if (!r.ok) throw new Error('No se pudieron cargar los datos económicos'); return r.json(); })) {
  const d = await cargador();
  const errores = validarDatos(d);
  if (errores.length) throw new Error('Datos económicos incorrectos: ' + errores[0]);
  DATOS = d;
  return d;
}
export const datosEconomicos = () => DATOS;

/** Comprueba que el archivo de datos está completo y que ninguna tabla se solapa con otra. */
export function validarDatos(d) {
  const e = [];
  if (!d || d.formato !== 'economico' || !Array.isArray(d.tablas) || !d.tablas.length) return ['formato no válido'];
  const r = d.reglas || {};
  for (const k of ['pagas_al_año', 'horas_año', 'recargo_hora_extra', 'horas_jornada', 'años_por_quinquenio']) if (!(r[k] > 0)) e.push(`falta la regla ${k}`);
  const orden = [...d.tablas].sort((a, b) => a.desde.localeCompare(b.desde));
  orden.forEach((t, i) => {
    if (!MES_RE.test(t.desde)) e.push(`tabla ${t.id}: «desde» no es AAAA-MM`);
    if (t.hasta !== null && t.hasta !== undefined && !MES_RE.test(t.hasta)) e.push(`tabla ${t.id}: «hasta» no es AAAA-MM`);
    if (t.hasta && t.hasta < t.desde) e.push(`tabla ${t.id}: «hasta» es anterior a «desde»`);
    const sig = orden[i + 1];
    if (sig && (!t.hasta || t.hasta >= sig.desde)) e.push(`tablas ${t.id} y ${sig.id} se solapan`);
    if (!Array.isArray(t.escalones) || !t.escalones.length) e.push(`tabla ${t.id}: sin escalones`);
    for (const x of t.escalones || []) for (const c of ['escalon', 'salario_base_dia', 'salario_hora', 'nocturno_hora', 'mes_y_pagas', 'plus_sdf_hora', 'calculo_horas_extra_mes']) if (!(x[c] > 0)) e.push(`tabla ${t.id}: escalón ${x.escalon} sin ${c}`);
    if (!Array.isArray(t.quinquenios) || !t.quinquenios.length) e.push(`tabla ${t.id}: sin quinquenios`);
    for (const x of t.quinquenios || []) if (!x.categoria || !(x.fijo_mes > 0)) e.push(`tabla ${t.id}: quinquenio ${x.categoria} incompleto`);
    for (const x of t.tpp || []) if (!(x.puntos > 0) || !(x.euros_hora > 0)) e.push(`tabla ${t.id}: TPP incompleto`);
  });
  return e;
}

/** Tabla vigente en un mes (AAAA-MM), o null si no hay ninguna */
export function tablaEn(ym, datos = DATOS) {
  return (datos?.tablas || []).find((t) => t.desde <= ym && (!t.hasta || t.hasta >= ym)) || null;
}

// ================= Datos del usuario (con fecha de efecto) =================
// { params: [{ desde, escalon, categoria, antiguedad, tpp, puestoId }], irpf: [{ desde, pct }], ss: [{ desde, pct }] }
const num = (x) => (typeof x === 'string' ? Number(x.replace(',', '.')) : x);
const pctValido = (x) => { const n = num(x); return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 60 ? Math.round(n * 100) / 100 : null; };

export function limpiarUsuario(o) {
  const out = { params: [], irpf: [], ss: [] };
  if (!o || typeof o !== 'object') return out;
  const por = (lista, f) => {
    const m = new Map();
    for (const x of (Array.isArray(lista) ? lista : []).slice(0, 200)) { const v = x && MES_RE.test(x.desde) ? f(x) : null; if (v) m.set(x.desde, v); }
    return [...m.values()].sort((a, b) => a.desde.localeCompare(b.desde));
  };
  out.params = por(o.params, (x) => {
    const escalon = Math.trunc(num(x.escalon));
    if (!(escalon >= 6 && escalon <= 21)) return null;
    const tpp = x.tpp === null || x.tpp === undefined || x.tpp === '' ? 0 : num(x.tpp);
    return {
      desde: x.desde, escalon,
      categoria: typeof x.categoria === 'string' ? x.categoria.slice(0, 60) : '',
      puestoId: typeof x.puestoId === 'string' && /^[\w-]{1,80}$/.test(x.puestoId) ? x.puestoId : '',
      antiguedad: typeof x.antiguedad === 'string' && FECHA_RE.test(x.antiguedad) ? x.antiguedad : '',
      tpp: Number.isFinite(tpp) && tpp >= 0 && tpp <= 3 ? tpp : 0,
    };
  });
  for (const k of ['irpf', 'ss']) out[k] = por(o[k], (x) => { const p = pctValido(x.pct); return p === null ? null : { desde: x.desde, pct: p }; });
  return out;
}
export const usuario = () => { try { return limpiarUsuario(JSON.parse(localStorage.getItem(K))); } catch { return limpiarUsuario(null); } };
export const guardarUsuario = (u) => localStorage.setItem(K, JSON.stringify(limpiarUsuario(u)));
/** Entrada vigente en un mes: la última cuyo «desde» no sea posterior */
export const vigente = (lista, ym) => { let r = null; for (const x of lista || []) if (x.desde <= ym) r = x; return r; };
/** Pone (o sustituye) un dato a partir de un mes y devuelve el conjunto nuevo */
export function ponerDato(u, clave, entrada) {
  const nuevo = limpiarUsuario(u);
  nuevo[clave] = [...nuevo[clave].filter((x) => x.desde !== entrada.desde), entrada];
  return limpiarUsuario(nuevo);
}

// ================= Cálculo =================
/** Quinquenios cumplidos al final del mes (cada 5 años desde la fecha de antigüedad) */
export function quinquenios(antiguedad, ym, años = 5) {
  if (!FECHA_RE.test(antiguedad || '')) return 0;
  const [a, m, d] = antiguedad.split('-').map(Number);
  // Art. 20: se devenga desde el día 1 del mes en que se cumple (días 1-15) o del mes siguiente (día 16 en adelante)
  const inicio = a * 12 + (m - 1) + (d >= 16 ? 1 : 0);
  const actual = +ym.slice(0, 4) * 12 + (+ym.slice(5) - 1);
  return actual >= inicio ? Math.floor((actual - inicio) / (años * 12)) : 0;
}

const tablaDe = (datos, ym) => tablaEn(ym, datos);
const escalonDe = (t, n) => t?.escalones.find((x) => x.escalon === n) || null;
const categoriaDe = (t, nombre) => t?.quinquenios.find((x) => x.categoria === nombre) || null;

/** Salario mensual ordinario + antigüedad de un mes concreto (con los datos vigentes ese mes). null si faltan datos. */
export function baseDelMes(ym, u, datos) {
  const t = tablaDe(datos, ym), p = vigente(u.params, ym);
  if (!t || !p) return null;
  const esc = escalonDe(t, p.escalon);
  if (!esc) return null;
  const cat = categoriaDe(t, p.categoria);
  const nq = cat ? quinquenios(p.antiguedad, ym, datos.reglas.años_por_quinquenio) : 0;
  return { t, p, esc, cat, nq, salario: esc.mes_y_pagas, antiguedad: cat ? redondear(nq * cat.fijo_mes) : 0 };
}

/**
 * Paga extra (art. 21): media de los 6 meses que cubre, con los datos vigentes en cada uno.
 * Si en algún mes falta información, no se calcula (null) en vez de inventar.
 */
export function pagaExtra(ym, u, datos, fraccion = 1) {
  const r = datos.reglas.pagas_extra[String(+ym.slice(5))];
  if (!r) return undefined; // este mes no hay paga
  const anio = +ym.slice(0, 4);
  const ini = ymDe(anio + r.desde[0], r.desde[1] - 1), n = (r.hasta[1] - r.desde[1]) + 12 * (r.hasta[0] - r.desde[0]) + 1;
  let s = 0, a = 0;
  for (let i = 0; i < n; i++) {
    const b = baseDelMes(sumaMeses(ini, i), u, datos);
    if (!b) return null;
    s += b.salario; a += b.antiguedad;
  }
  return { salario: redondear((s / n) * fraccion), antiguedad: redondear((a / n) * fraccion), desde: ini, hasta: sumaMeses(ini, n - 1), fraccion };
}

/**
 * Calcula un mes.
 *  uso: { tipo, trabajados, noches, festivos, salidas, bajas, horasExtra, futuro }
 *  opciones: { fraccionPaga }  (parte de la paga que se ha devengado, 0-1)
 * Devuelve { ym, lineas:[{ id, concepto, importe, texto, estimado }], bruto, irpf, ss, neto, avisos, faltan }
 */
export function calcularMes(ym, uso, u, datos = DATOS, opciones = {}) {
  const res = { ym, lineas: [], avisos: [], bruto: 0, irpf: null, ss: null, neto: null, faltan: null };
  const b = baseDelMes(ym, u, datos);
  if (!tablaDe(datos, ym)) { res.faltan = 'tabla'; return res; }
  if (!b) { res.faltan = 'datos'; return res; }
  const R = datos.reglas, horas = R.horas_jornada;
  const add = (id, concepto, importe, texto, estimado = false) => res.lineas.push({ id, concepto, importe: importe === null ? null : redondear(importe), texto, estimado });
  const f = (n) => String(n).replace('.', ',');
  const catTxt = b.cat ? `${b.nq} ${b.nq === 1 ? 'quinquenio' : 'quinquenios'} de «${b.cat.categoria}»` : '';

  if (uso.tipo === 'eventual') {
    const dias = uso.trabajados || 0;
    add('salario', 'Salario por días trabajados', b.esc.salario_base_dia * dias, `${f(dias)} ${dias === 1 ? 'día trabajado' : 'días trabajados'} × ${euros(b.esc.salario_base_dia)} (salario base diario del escalón ${b.p.escalon}). El reparto de las pagas extra de los eventuales no está incluido.`, true);
  } else {
    add('salario', 'Salario del mes', b.salario, `Mensualidad del escalón ${b.p.escalon} (${euros(b.salario)}).`);
  }
  if (b.antiguedad > 0) add('antiguedad', 'Antigüedad', b.antiguedad, `${catTxt}: ${euros(b.cat.fijo_mes)} por quinquenio.`);

  if (uso.tipo !== 'eventual') {
    const pe = pagaExtra(ym, u, datos, opciones.fraccionPaga ?? 1);
    if (pe) {
      add('paga', 'Paga extra', pe.salario + pe.antiguedad,
        `Una mensualidad${pe.antiguedad ? ' más la antigüedad' : ''}, por el tiempo trabajado de ${MESES[+pe.desde.slice(5) - 1]} a ${MESES[+pe.hasta.slice(5) - 1]}${pe.fraccion < 1 ? ` (se ha devengado el ${f(redondear(pe.fraccion * 100))} %)` : ''}. Se supone todo el período trabajado: las ausencias no retribuidas la reducen.`);
    } else if (pe === null) {
      add('paga', 'Paga extra', null, 'No se puede calcular: faltan tus datos (escalón, categoría, fecha de antigüedad) de alguno de los 6 meses que cubre. Añade «desde qué mes» más atrás en Mis datos.');
    }
  }
  if (uso.noches > 0) add('nocturno', 'Nocturnidad', uso.noches * horas * b.esc.nocturno_hora, `${f(uso.noches)} ${uso.noches === 1 ? 'noche' : 'noches'} × ${horas} h × ${euros(b.esc.nocturno_hora)} la hora (art. 17).`, true);
  if (uso.festivos > 0) add('festivo', 'Plus sábado, domingo y festivo', uso.festivos * horas * b.esc.plus_sdf_hora, `${f(uso.festivos)} ${uso.festivos === 1 ? 'día' : 'días'} × ${horas} h × ${euros(b.esc.plus_sdf_hora)} la hora (art. 18).`, true);
  const tpp = (b.t.tpp || []).find((x) => x.puntos === b.p.tpp);
  if (b.p.tpp > 0 && tpp && uso.trabajados > 0) add('tpp', 'Plus tóxico, penoso y peligroso', uso.trabajados * horas * tpp.euros_hora, `${f(uso.trabajados)} ${uso.trabajados === 1 ? 'día' : 'días'} × ${horas} h × ${euros(tpp.euros_hora)} la hora (${f(tpp.puntos)} ${tpp.puntos === 1 ? 'punto' : 'puntos'}, art. 19).`, true);
  if (uso.horasExtra > 0) {
    const base = b.esc.calculo_horas_extra_mes + (b.cat ? b.nq * b.cat.fijo_mes : 0);
    const valor = base * R.pagas_al_año / R.horas_año * (1 + R.recargo_hora_extra);
    add('extras', 'Horas extra', uso.horasExtra * valor, `${f(uso.horasExtra)} ${uso.horasExtra === 1 ? 'hora' : 'horas'} × ${euros(redondear(valor))} (base mensual + antigüedad, × 16 pagas ÷ 1.696 horas, más el 75 %; art. 23).`, true);
  }
  res.bruto = redondear(res.lineas.reduce((s, x) => s + (x.importe || 0), 0));

  if (uso.salidas > 0) res.avisos.push(`Tienes ${uso.salidas} ${uso.salidas === 1 ? 'salida' : 'salidas'} este mes: el posible descuento no está incluido en las cifras.`);
  if (uso.bajas > 0) res.avisos.push(`Tienes ${uso.bajas} ${uso.bajas === 1 ? 'día' : 'días'} de baja: lo que se cobra en una baja (art. 86) no está calculado; las cifras suponen el mes completo.`);
  if (uso.futuro) res.avisos.push('Es un mes que aún no ha pasado: es una previsión según tu calendario.');
  if (uso.tipo === 'eventual' && uso.pendientes > 0) res.avisos.push(`Solo cuentan los días ya trabajados; tienes ${uso.pendientes} ${uso.pendientes === 1 ? 'día asignado' : 'días asignados'} por venir.`);

  const irpf = vigente(u.irpf, ym), ss = vigente(u.ss, ym);
  if (irpf) {
    res.irpf = redondear(res.bruto * irpf.pct / 100);
    res.ss = ss ? redondear(res.bruto * ss.pct / 100) : null;
    res.neto = redondear(res.bruto - res.irpf - (res.ss || 0));
    res.pctIrpf = irpf.pct; res.pctSs = ss ? ss.pct : null;
  }
  return res;
}
