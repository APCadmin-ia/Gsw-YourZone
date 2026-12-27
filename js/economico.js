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
  DATOS = ordenar(d);
  return DATOS;
}
export const datosEconomicos = () => DATOS;
/** Las tablas siempre de la más antigua a la más nueva (la app da por hecho que la última es la vigente) */
export const ordenar = (d) => ({ ...d, tablas: [...d.tablas].sort((a, b) => a.desde.localeCompare(b.desde)) });
/** Usa otros datos (los que carga el administrador). Devuelve la lista de errores; si hay alguno, no se cambian. */
export function ponerDatos(d) {
  const errores = validarDatos(d);
  if (!errores.length) DATOS = ordenar(d);
  return errores;
}

/** Comprueba que el archivo de datos está completo y que ninguna tabla se solapa con otra. */
export function validarDatos(d) {
  const e = [];
  if (!d || d.formato !== 'economico' || !Array.isArray(d.tablas) || !d.tablas.length) return ['formato no válido'];
  // Los importes tienen que ser números de verdad: un texto rompería las sumas
  const num = (x) => typeof x === 'number' && Number.isFinite(x);
  const pos = (x) => num(x) && x > 0;
  const opc = (x) => x === undefined || (num(x) && x >= 0);
  const r = d.reglas || {};
  for (const k of ['pagas_al_año', 'horas_año', 'recargo_hora_extra', 'horas_jornada', 'años_por_quinquenio']) if (!pos(r[k])) e.push(`falta la regla ${k}`);
  for (const k of ['horas_mes_ausencia', 'dias_mes_it', 'descuento_paga_dias']) if (r[k] !== undefined && !pos(r[k])) e.push(`regla ${k} no válida`);
  for (const k of ['vacaciones_horas_noche_dia', 'vacaciones_horas_sdf_dia', 'pagas_prorrata', 'it_porcentaje', 'it_dias_empresa']) if (!opc(r[k])) e.push(`regla ${k} no válida`);
  const par = (x) => Array.isArray(x) && x.length === 2 && Number.isInteger(x[0]) && Math.abs(x[0]) <= 1 && Number.isInteger(x[1]) && x[1] >= 1 && x[1] <= 12;
  const pagas = r.pagas_extra;
  if (!pagas || typeof pagas !== 'object' || !Object.keys(pagas).length || !Object.entries(pagas).every(([m, p]) => /^([1-9]|1[0-2])$/.test(m) && p && par(p.desde) && par(p.hasta) && p.hasta[0] * 12 + p.hasta[1] >= p.desde[0] * 12 + p.desde[1])) e.push('las pagas extra no son válidas');
  if (!d.tablas.every((t) => t && typeof t.desde === 'string')) return [...e, 'hay una tabla sin fecha «desde»'];
  const orden = [...d.tablas].sort((a, b) => a.desde.localeCompare(b.desde));
  orden.forEach((t, i) => {
    if (!MES_RE.test(t.desde)) e.push(`tabla ${t.id}: «desde» no es AAAA-MM`);
    if (t.hasta !== null && t.hasta !== undefined && !MES_RE.test(t.hasta)) e.push(`tabla ${t.id}: «hasta» no es AAAA-MM`);
    if (t.hasta && t.hasta < t.desde) e.push(`tabla ${t.id}: «hasta» es anterior a «desde»`);
    const sig = orden[i + 1];
    if (sig && (!t.hasta || t.hasta >= sig.desde)) e.push(`tablas ${t.id} y ${sig.id} se solapan`);
    if (!Array.isArray(t.escalones) || !t.escalones.length) e.push(`tabla ${t.id}: sin escalones`);
    for (const x of Array.isArray(t.escalones) ? t.escalones : []) for (const c of ['escalon', 'salario_base_dia', 'salario_hora', 'nocturno_hora', 'mes_y_pagas', 'plus_sdf_hora', 'calculo_horas_extra_mes']) if (!pos(x?.[c])) e.push(`tabla ${t.id}: escalón ${x?.escalon} sin ${c}`);
    const nums = (Array.isArray(t.escalones) ? t.escalones : []).map((x) => x?.escalon);
    if (new Set(nums).size !== nums.length) e.push(`tabla ${t.id}: hay escalones repetidos`);
    if (!Array.isArray(t.quinquenios) || !t.quinquenios.length) e.push(`tabla ${t.id}: sin quinquenios`);
    for (const x of Array.isArray(t.quinquenios) ? t.quinquenios : []) if (typeof x?.categoria !== 'string' || !x.categoria || !pos(x.fijo_mes) || !opc(x.valor_hora)) e.push(`tabla ${t.id}: quinquenio ${x?.categoria} incompleto`);
    if (!Array.isArray(t.tpp) || ![1, 1.5, 2, 2.5, 3].every((n) => t.tpp.some((x) => x?.puntos === n))) e.push(`tabla ${t.id}: faltan puntos TPP (1, 1,5, 2, 2,5 y 3)`);
    for (const x of Array.isArray(t.tpp) ? t.tpp : []) if (!pos(x?.puntos) || !pos(x?.euros_hora)) e.push(`tabla ${t.id}: TPP incompleto`);
    if (!['contingencias', 'desempleo', 'formacion'].every((k) => num(t.ss_trabajador?.[k]) && t.ss_trabajador[k] >= 0 && t.ss_trabajador[k] < 30)) e.push(`tabla ${t.id}: Seguridad Social no válida`);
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
      ...(x.tppHeredado === true ? { tppHeredado: true } : {}), // puntos no leídos en esa nómina, sino copiados
    };
  });
  // Los puntos TPP copiados (nóminas que no los traen) se recalculan siempre desde el último dato real, también tras borrar o añadir meses
  let tpp; // solo se hereda de meses anteriores, nunca de una nómina posterior
  for (const x of out.params) { if (!x.tppHeredado) tpp = x.tpp; else if (tpp !== undefined) x.tpp = tpp; }
  for (const k of ['irpf', 'ss']) out[k] = por(o[k], (x) => { if (k === 'ss' && x.auto === true) return { desde: x.desde, auto: true }; /* desde aquí, otra vez automática */ const p = pctValido(x.pct); return p === null ? null : { desde: x.desde, pct: p, ...(x.origen === 'nomina' ? { origen: 'nomina' } : {}) }; });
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
  if (uso.tipo === 'eventual') {
    // los eventuales cobran la antigüedad por las horas trabajadas (precio por hora del Anexo)
    const h = (uso.trabajados || 0) * horas;
    if (b.antiguedad > 0 && h > 0 && b.cat.valor_hora) add('antiguedad', 'Antigüedad', b.nq * b.cat.valor_hora * h, `${catTxt}: ${f(h)} h × ${euros(b.cat.valor_hora)} por hora y quinquenio.`, true);
  } else if (b.antiguedad > 0) add('antiguedad', 'Antigüedad', b.antiguedad, `${catTxt}: ${euros(b.cat.fijo_mes)} por quinquenio.`);

  const salidasPeriodo = opciones.paga?.salidas || 0, diasITPeriodo = opciones.paga?.diasIT || 0;
  const diasDescuento = R.descuento_paga_dias ?? 120;
  if (uso.tipo !== 'eventual') {
    // Cada salida (medio día) quita 1/240 de la paga; los días de baja se descuentan aparte (1/120 por día natural)
    const fr = (opciones.fraccionPaga ?? 1) * Math.max(0, 1 - (salidasPeriodo * 0.5) / diasDescuento);
    const pe = pagaExtra(ym, u, datos, fr);
    if (pe) {
      add('paga', 'Paga extra', pe.salario + pe.antiguedad,
        `Una mensualidad${pe.antiguedad ? ' más la antigüedad' : ''}, por el tiempo trabajado de ${MESES[+pe.desde.slice(5) - 1]} a ${MESES[+pe.hasta.slice(5) - 1]}${pe.fraccion < 1 ? ` (se ha devengado el ${f(redondear(pe.fraccion * 100))} %)` : ''}.${salidasPeriodo ? ` Incluye la reducción por ${salidasPeriodo} ${salidasPeriodo === 1 ? 'salida' : 'salidas'}.` : ''}`, salidasPeriodo > 0);
      if (diasITPeriodo > 0) {
        const completa = pagaExtra(ym, u, datos, 1);
        // nunca se descuenta más de lo que la paga tiene
        const descuento = Math.min((completa.salario + completa.antiguedad) * diasITPeriodo / diasDescuento, pe.salario + pe.antiguedad);
        add('descpaga', 'Descuento de paga por bajas', -descuento, `${diasITPeriodo} ${diasITPeriodo === 1 ? 'día' : 'días'} de baja × 1/${diasDescuento} de la paga.`, true);
      }
    } else if (pe === null) {
      res.incompleto = 'la paga extra';
      add('paga', 'Paga extra', null, 'No se puede calcular: faltan tus datos (escalón, categoría, fecha de antigüedad) de alguno de los 6 meses que cubre. Añade «desde qué mes» más atrás en Mis datos.');
    }
  }
  if (uso.noches > 0) add('nocturno', 'Nocturnidad', uso.noches * horas * b.esc.nocturno_hora, `${f(uso.noches)} ${uso.noches === 1 ? 'noche' : 'noches'} × ${horas} h × ${euros(b.esc.nocturno_hora)} la hora (art. 17).`, true);
  if (uso.festivos > 0) add('festivo', 'Plus sábado, domingo y festivo', uso.festivos * horas * b.esc.plus_sdf_hora, `${f(uso.festivos)} ${uso.festivos === 1 ? 'día' : 'días'} × ${horas} h × ${euros(b.esc.plus_sdf_hora)} la hora (art. 18).`, true);
  if (uso.horasSdfExtra > 0) add('festivo', 'Plus sábado, domingo y festivo', uso.horasSdfExtra * b.esc.plus_sdf_hora, `${f(uso.horasSdfExtra)} h extra hechas en sábado, domingo o festivo × ${euros(b.esc.plus_sdf_hora)} la hora (art. 18; solo si ese día son más de 1 h).`, true);
  const tpp = (b.t.tpp || []).find((x) => x.puntos === b.p.tpp);
  const diasTpp = uso.diasTpp ?? (uso.trabajados || 0); // con vacaciones incluidas: en ellas se mantienen los complementos del puesto (art. 26)
  // las horas extra hechas en el mismo puesto también generan el plus (art. 19)
  const horasTpp = diasTpp * horas + (uso.horasExtra || 0);
  if (b.p.tpp > 0 && tpp && horasTpp > 0) add('tpp', 'Plus tóxico, penoso y peligroso', horasTpp * tpp.euros_hora, `${f(diasTpp)} ${diasTpp === 1 ? 'día' : 'días'}${uso.diasTpp > uso.trabajados ? ' (vacaciones incluidas, art. 26)' : ''} × ${horas} h${uso.horasExtra > 0 ? ` + ${f(uso.horasExtra)} h extra` : ''} × ${euros(tpp.euros_hora)} la hora (${f(tpp.puntos)} ${tpp.puntos === 1 ? 'punto' : 'puntos'}, art. 19).`, true);
  if (b.p.tpp > 0 && !tpp && diasTpp > 0) { res.incompleto = 'el plus tóxico'; res.avisos.push(`La tabla no tiene precio para ${f(b.p.tpp)} puntos TPP: no está sumado.`); }
  if (uso.horasExtra > 0) {
    const base = b.esc.calculo_horas_extra_mes + (b.cat ? b.nq * b.cat.fijo_mes : 0);
    const valor = base * R.pagas_al_año / R.horas_año * (1 + R.recargo_hora_extra);
    add('extras', 'Horas extra', uso.horasExtra * valor, `${f(uso.horasExtra)} ${uso.horasExtra === 1 ? 'hora' : 'horas'} × ${euros(redondear(valor))} (base mensual + antigüedad, × 16 pagas ÷ 1.696 horas, más el 75 %; art. 23).`, true);
  }
  // ---- Vacaciones: se paga el día normal (ya incluido en el sueldo) más una media de nocturnidad y festivo ----
  const nVac = uso.tipo === 'relevos' ? uso.vacaciones || 0 : 0;
  if (nVac > 0) {
    const hn = R.vacaciones_horas_noche_dia ?? 2.67, hs = uso.horasSdfVacaciones ?? R.vacaciones_horas_sdf_dia ?? 2.57; // del calendario del año si lo hay (art. 26)
    add('vacaciones', 'Plus medio de las vacaciones', nVac * (hn * b.esc.nocturno_hora + hs * b.esc.plus_sdf_hora),
      `${f(nVac)} ${nVac === 1 ? 'día' : 'días'} de vacaciones × (${f(hn)} h de nocturnidad y ${f(hs)} h de festivo por día, a precio de tabla).`, true);
  }
  // ---- Ausencias: bajas (días que tocaba trabajar) y salidas (media jornada) se retienen por hora ----
  const horasAus = uso.tipo === 'eventual' ? 0 : (uso.bajas || 0) * horas + (uso.salidas || 0) * horas / 2;
  if (horasAus > 0) {
    const hm = R.horas_mes_ausencia ?? 157.5;
    const pS = redondear(b.salario / hm), pA = b.antiguedad > 0 ? redondear(b.antiguedad / hm) : 0;
    // baja que cubre el mes entero: se agota el sueldo y la antigüedad; en el resto, tarifa por hora con tope en la mensualidad
    const mesEntero = (uso.it?.naturales || 0) >= new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
    add('ausencias', 'Descuento por ausencias', -(mesEntero ? b.salario + b.antiguedad : Math.min(horasAus * (pS + pA), b.salario + b.antiguedad)), `${f(horasAus)} h sin trabajar (${uso.bajas ? `${uso.bajas} ${uso.bajas === 1 ? 'día' : 'días'} de baja` : ''}${uso.bajas && uso.salidas ? ' y ' : ''}${uso.salidas ? `${uso.salidas} ${uso.salidas === 1 ? 'salida' : 'salidas'}` : ''}) × ${euros(pS + pA)} la hora (sueldo y antigüedad ÷ ${f(hm)} h).`);
  }
  // ---- Remuneración ordinaria y base de cotización (necesarias para la baja y la Seguridad Social) ----
  const ORD = ['salario', 'antiguedad', 'nocturno', 'festivo', 'tpp', 'extras', 'vacaciones', 'ausencias'];
  const ordinaria = res.lineas.filter((x) => ORD.includes(x.id)).reduce((a, x) => a + (x.importe || 0), 0);
  const diasMesIT = R.dias_mes_it ?? 30;
  const it = uso.it || null, nat = it?.naturales || 0;
  const todoElMes = nat >= new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate(); // febrero entero de baja también cuenta
  const prorrata = uso.tipo === 'eventual' || todoElMes ? 0 : redondear((b.salario + b.antiguedad) * (R.pagas_prorrata ?? 5) / 12 * Math.max(0, diasMesIT - nat) / diasMesIT);
  let brDia = opciones.baseRegDia ?? null, brEstimada = false, baseIT = 0;
  const diasPago = (it?.d13 || 0) + (it?.d415 || 0);
  if (diasPago > 0 && uso.tipo !== 'eventual') {
    // Sin la base del mes anterior se estima con un mes completo normal (no con el sueldo ya recortado por la propia baja)
    const estimar = () => {
      if (opciones.brMesCompleto) return opciones.brMesCompleto;
      const sinBaja = res.lineas.filter((x) => ORD.includes(x.id) && x.id !== 'ausencias').reduce((a, x) => a + (x.importe || 0), 0);
      return redondear((redondear(sinBaja) + redondear((b.salario + b.antiguedad) * (R.pagas_prorrata ?? 5) / 12)) / diasMesIT);
    };
    // Cada baja se calcula y redondea con su propia base (o con la estimación si le falta)
    const tramos = opciones.bases?.length
      ? opciones.bases.map((x) => ({ d13: x.d13, d415: x.d415, br: x.br || estimar(), estimada: !x.br || !!x.estimada }))
      : [{ d13: it.d13, d415: it.d415, br: brDia ?? estimar(), estimada: brDia === null }];
    brDia = tramos[0].br; brEstimada = tramos.some((x) => x.estimada);
    const unit = (x) => redondear(x.br * (R.it_porcentaje ?? 60) / 100);
    const linea = (id, concepto, k, cuales, extra) => {
      const con = tramos.filter((x) => x[k] > 0), dias = con.reduce((v, x) => v + x[k], 0);
      if (!dias) return;
      const origen = con.some((x) => x.estimada) ? ', calculado con este mes' : ', según la cotización del mes anterior';
      const det = con.map((x) => `${x[k]} ${x[k] === 1 ? 'día' : 'días'} × ${euros(unit(x))} (el ${R.it_porcentaje ?? 60} % de ${euros(x.br)} diarios${origen})`).join(' + ');
      add(id, concepto, con.reduce((v, x) => v + x[k] * unit(x), 0), `${det}; ${cuales}${extra}.`, true);
    };
    linea('it', 'Prestación por baja', 'd415', `del 4.º al ${R.it_dias_empresa ?? 15}.º día`, '');
    linea('itc', 'Complemento de la empresa por baja', 'd13', 'del 1.º al 3.er día', ', art. 86');
    baseIT = tramos.reduce((v, x) => v + (x.d13 + x.d415) * x.br, 0);
  }
  res.baseRegDia = brDia;
  res.baseCot = uso.tipo === 'eventual' ? null : Math.max(0, redondear(ordinaria + prorrata + baseIT));
  if (nat > 0 && uso.tipo !== 'eventual') res.descuentoPagaFuturo = redondear((b.salario + b.antiguedad) * nat / (R.descuento_paga_dias ?? 120));
  res.bruto = redondear(res.lineas.reduce((s, x) => s + (x.importe || 0), 0));
  if (uso.tipo === 'eventual') res.baseCot = res.bruto;

  // La app no sabe calcular una entrada a mitad de mes o de paga: se dice claramente en vez de aproximar
  const alta = (b.p.antiguedad || '').slice(0, 7), peri = uso.tipo === 'eventual' ? undefined : pagaExtra(ym, u, datos, 1);
  if (uso.tipo !== 'eventual' && alta && (alta >= ym || (peri && alta >= peri.desde))) res.avisos.unshift(`Ojo: según tu fecha de antigüedad entraste ${alta > ym ? 'después de este mes' : alta === ym ? 'este mes' : 'durante el periodo de esta paga'}. La app no reparte por fecha de entrada: ${peri && alta >= peri.desde ? 'el mes y la paga salen completos' : 'el mes sale completo'}, así que cobrarás menos.`);
  if (uso.horasEnBaja > 0) res.avisos.push(`Hay ${f(uso.horasEnBaja)} h extra apuntadas en días de baja: no las sumo.`);
  if (it && it.d16 > 0) res.avisos.push(`A partir del día 16 de baja paga la Seguridad Social directamente, así que no sale en tu nómina (${it.d16} ${it.d16 === 1 ? 'día' : 'días'} este mes).`);
  if (it && it.otros > 0) res.avisos.push('Alguna baja está apuntada como «Otra»: el cálculo la trata como enfermedad común.');
  if (nat > 0) res.avisos.push('No incluyo el complemento hasta el 100 % de la baja común (art. 86): depende del absentismo de la fábrica y descuenta las primeras 40 horas. En hospitalización sí se complementa.');
  if (uso.accidente > 0) res.avisos.push('Los días de baja por accidente de trabajo o enfermedad profesional se calculan como trabajados: la empresa complementa hasta el 100 % (art. 86).');
  if (b.p.categoria && !b.cat) res.avisos.push('No reconozco tu categoría de quinquenios en las tablas: no estoy sumando antigüedad.');
  if (b.cat && !b.p.antiguedad) res.avisos.push('Falta tu fecha de antigüedad: no estoy sumando quinquenios.');
  if (res.descuentoPagaFuturo > 0) res.avisos.push(`Por los días de baja de este mes cada paga extra cuyo periodo incluya este mes llevará un descuento de unos ${euros(res.descuentoPagaFuturo)} (los periodos de las pagas se solapan, art. 21).`);
  if (brEstimada) res.avisos.push('No tengo la nómina del mes anterior, así que la base de la baja se ha calculado con este mes.');
  if (uso.futuro) res.avisos.push('Es un mes que aún no ha pasado: es una previsión según tu calendario.');
  if (uso.tipo === 'eventual' && uso.pendientes > 0) res.avisos.push(`Solo cuentan los días ya trabajados; tienes ${uso.pendientes} ${uso.pendientes === 1 ? 'día asignado' : 'días asignados'} por venir.`);

  // ---- Seguridad Social (automática, salvo que hayas puesto tu propio porcentaje) e IRPF (lo pones tú) ----
  const irpf = vigente(u.irpf, ym), ssUsu = vigente(u.ss, ym), tasas = b.t.ss_trabajador;
  if (ssUsu && !ssUsu.auto) { res.ss = redondear(res.baseCot * ssUsu.pct / 100); res.pctSs = ssUsu.pct; res.ssAuto = false; }
  else if (tasas) {
    res.ss = redondear(['contingencias', 'desempleo', 'formacion'].reduce((a, k) => a + redondear(res.baseCot * (tasas[k] || 0) / 100), 0));
    res.pctSs = redondear(['contingencias', 'desempleo', 'formacion'].reduce((a, k) => a + (tasas[k] || 0), 0) * 100) / 100; res.ssAuto = true;
  }
  if (irpf) {
    res.irpf = redondear(res.bruto * irpf.pct / 100);
    res.neto = redondear(res.bruto - res.irpf - (res.ss || 0));
    res.pctIrpf = irpf.pct;
  }
  return res;
}
