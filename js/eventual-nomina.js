// «Mi nómina» de un eventual: se calcula día a día, con el escalón, el puesto y los puntos TPP de cada día.
// Salario por hora (art. 14) y antigüedad por hora trabajada. Las pagas extra y las vacaciones se muestran
// aparte como «generado», porque se cobran en otro momento y aún no está comprobado con una nómina de eventual.
import * as X from './economico.js';
import * as R from './eventual-reglas.js';

const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (n) => String(redondear(n)).replace('.', ',');
const plural = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;

/** Un plus de noche o de fin de semana: 1 h o menos no lo genera (arts. 17 y 18) */
const horasConPlus = (h) => (h > 1 ? h : 0);

/** Completa cada jornada con su tramo y su escalón (el que se haya puesto a mano manda) */
export function conEscalon(jornadas, cfg) {
  const tramo = R.calculadorTramos(cfg, jornadas.filter((j) => !j.anulado).map((j) => j.fecha));
  return jornadas.map((j) => {
    const t = tramo(j.fecha);
    const auto = t ? R.escalonDe(j.nivel, t.tramo) : null;
    return { ...j, tramo: t?.tramo ?? null, escalonAuto: auto, escalonCalc: j.escalon || auto };
  });
}

/**
 * jornadas = todas las apuntadas, ya con `noche`, `festivo` y `estado` (ver eventual.detalle).
 * Devuelve lo mismo que economico.calcularMes, más `generado` (lo que se cobra aparte).
 */
export function calcularEventual(ym, jornadas, cfg, u, datos) {
  const res = { ym, lineas: [], avisos: [], generado: [], bruto: 0, irpf: null, ss: null, neto: null, faltan: null };
  const t = X.tablaEn(ym, datos);
  if (!t) { res.faltan = 'tabla'; return res; }
  if (!cfg.contratos.length && !cfg.tramoManual) { res.faltan = 'contratos'; return res; }
  const reglas = datos.reglas, f = X.euros;
  const delMes = conEscalon(jornadas, cfg).filter((j) => j.fecha.startsWith(ym));
  const dias = delMes.filter((j) => j.estado === 'trabajado');
  const pendientes = delMes.filter((j) => j.estado === 'pendiente').length;

  const cat = t.quinquenios.find((x) => x.categoria === cfg.categoria) || null;
  const antig = R.fechaAntiguedad(cfg, `${ym}-31`);
  const nq = cat ? X.quinquenios(antig, ym, reglas.años_por_quinquenio) : 0;

  const sumas = new Map(); // id|clave → línea acumulada
  const sumar = (id, clave, concepto, importe, horas, texto) => {
    const k = `${id}|${clave}`, x = sumas.get(k) || { id, concepto, importe: 0, horas: 0, texto };
    x.importe += importe; x.horas += horas; sumas.set(k, x);
  };
  let sinEscalon = 0, sinTpp = 0, pagas = 0, horasTotal = 0, vacaciones = 0;
  const sdfPorFecha = new Map(); // el plus de sábado, domingo o festivo es uno por día aunque se doblen turnos

  for (const j of dias) {
    const esc = t.escalones.find((x) => x.escalon === j.escalonCalc);
    if (!esc) { sinEscalon++; continue; }
    const horas = j.horas, extra = j.extra || 0;
    horasTotal += horas;
    sumar('salario', esc.escalon, `Salario · escalón ${esc.escalon}`, horas * esc.salario_hora, horas, `× ${f(esc.salario_hora)} la hora (salario-hora del escalón ${esc.escalon}, art. 14).`);
    if (j.noche && horasConPlus(horas)) sumar('nocturno', esc.nocturno_hora, 'Nocturnidad', horas * esc.nocturno_hora, horas, `× ${f(esc.nocturno_hora)} la hora (art. 17).`);
    if (j.festivo) {
      const previo = sdfPorFecha.get(j.fecha) || { horas: 0, precio: 0, extra: 0 };
      if (horasConPlus(horas) > previo.horas) { previo.horas = horas; previo.precio = esc.plus_sdf_hora; }
      if (horasConPlus(extra)) { previo.extra += extra; previo.precioExtra = esc.plus_sdf_hora; }
      sdfPorFecha.set(j.fecha, previo);
    }
    const tpp = j.tpp ? (t.tpp || []).find((x) => x.puntos === j.tpp) : null;
    if (j.tpp === null) sinTpp++;
    if (tpp) sumar('tpp', tpp.puntos, `Plus tóxico, penoso y peligroso (${num(tpp.puntos)})`, (horas + extra) * tpp.euros_hora, horas + extra, `× ${f(tpp.euros_hora)} la hora (art. 19).`);
    if (extra > 0) {
      const base = esc.calculo_horas_extra_mes + (cat ? nq * cat.fijo_mes : 0);
      const valor = base * reglas.pagas_al_año / reglas.horas_año * (1 + reglas.recargo_hora_extra);
      sumar('extras', esc.escalon, `Horas extra · escalón ${esc.escalon}`, extra * valor, extra, `× ${f(redondear(valor))} la hora (art. 23).`);
    }
    // Pagas extra (4 al año) y vacaciones (200 h al año) que se generan con cada hora trabajada de las 1.696 anuales
    pagas += horas * 4 * (esc.mes_y_pagas + (cat ? nq * cat.fijo_mes : 0)) / reglas.horas_año;
    vacaciones += horas * (reglas.horas_vacaciones_año ?? 200) / reglas.horas_año * esc.salario_hora;
  }
  for (const s of sdfPorFecha.values()) {
    if (s.horas) sumar('festivo', s.precio, 'Plus sábado, domingo y festivo', s.horas * s.precio, s.horas, `× ${f(s.precio)} la hora (art. 18).`);
    if (s.extra) sumar('festivo', s.precioExtra, 'Plus sábado, domingo y festivo', s.extra * s.precioExtra, s.extra, `× ${f(s.precioExtra)} la hora (art. 18).`);
  }
  if (nq > 0 && cat.valor_hora && horasTotal) sumar('antiguedad', 0, 'Antigüedad', nq * cat.valor_hora * horasTotal, horasTotal, `× ${plural(nq, 'quinquenio', 'quinquenios')} de «${cat.categoria}» × ${f(cat.valor_hora)} la hora (art. 20).`);

  const orden = ['salario', 'antiguedad', 'nocturno', 'festivo', 'tpp', 'extras'];
  res.lineas = [...sumas.values()].sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id))
    .map((x) => ({ id: x.id, concepto: x.concepto, importe: redondear(x.importe), texto: `${num(x.horas)} h ${x.texto}`, estimado: true }));
  res.bruto = redondear(res.lineas.reduce((s, x) => s + x.importe, 0));

  pagas = redondear(pagas); vacaciones = redondear(vacaciones);
  if (pagas > 0) res.generado.push({ concepto: 'Pagas extra', importe: pagas, texto: 'Parte proporcional de las pagas de marzo, julio, octubre y diciembre (art. 21). Se cobran en esos meses o en el finiquito. No incluye la paga de beneficios de mayo.' });
  if (vacaciones > 0) res.generado.push({ concepto: 'Vacaciones', importe: vacaciones, texto: 'Parte proporcional de 200 horas al año (arts. 26 y 33). Se cobran al disfrutarlas o en el finiquito. Sin la media de nocturnidad y festivos.' });

  if (sinEscalon) {
    res.incompleto = plural(sinEscalon, 'día sin puesto', 'días sin puesto');
    res.avisos.push(`Hay ${plural(sinEscalon, 'día', 'días')} sin escalón: edita el día y elige el puesto. No están sumados.`);
  }
  if (sinTpp) res.avisos.push(`En ${plural(sinTpp, 'día', 'días')} no has dicho los puntos TPP: no sumo plus tóxico en ellos.`);
  if (pendientes) res.avisos.push(`Solo cuentan los días ya trabajados; tienes ${plural(pendientes, 'día apuntado', 'días apuntados')} por venir.`);
  if (cfg.categoria && !cat) res.avisos.push('No reconozco tu categoría de quinquenios: no estoy sumando antigüedad.');
  res.avisos.push('Cálculo según el convenio, aún sin comprobar con una nómina de eventual. Compáralo con la tuya.');

  // Cotiza lo del mes más la parte de pagas extra; los contratos temporales pagan algo más de desempleo
  res.baseCot = res.bruto > 0 ? redondear(res.bruto + pagas) : 0;
  const irpf = X.vigente(u.irpf, ym), ssUsu = X.vigente(u.ss, ym), tasas = t.ss_trabajador;
  if (ssUsu && !ssUsu.auto) { res.ss = redondear(res.baseCot * ssUsu.pct / 100); res.pctSs = ssUsu.pct; res.ssAuto = false; }
  else if (tasas) {
    const partes = [tasas.contingencias, t.ss_desempleo_temporal ?? tasas.desempleo, tasas.formacion];
    res.ss = redondear(partes.reduce((a, p) => a + redondear(res.baseCot * p / 100), 0));
    res.pctSs = redondear(partes.reduce((a, p) => a + p, 0)); res.ssAuto = true;
  }
  if (irpf) {
    res.irpf = redondear(res.bruto * irpf.pct / 100);
    res.neto = redondear(res.bruto - res.irpf - (res.ss || 0));
    res.pctIrpf = irpf.pct;
  }
  return res;
}
