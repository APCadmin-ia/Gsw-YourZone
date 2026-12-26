// Pruebas de la versión 2.2: datos económicos y motor de «Mi nómina».
// Uso: node test/economico.mjs
import { readFileSync } from 'node:fs';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const X = await import('../js/economico.js');
const datos = JSON.parse(readFileSync(new URL('../data/economico.json', import.meta.url)));
await X.cargarEconomico(async () => datos);

let ok = 0, ko = 0;
const t = (nombre, cond, info = '') => { if (cond) ok++; else { ko++; console.log('✗', nombre, info); } };
const casi = (a, b, tol = 0.011) => Math.abs(a - b) <= tol;
const T = datos.tablas[0];

// ---------- Datos ----------
t('datos válidos', X.validarDatos(datos).length === 0, X.validarDatos(datos).join('|'));
t('16 escalones (6 a 21)', T.escalones.length === 16 && T.escalones[0].escalon === 6 && T.escalones[15].escalon === 21);
t('36 categorías de quinquenios', T.quinquenios.length === 36);
t('5 tramos de TPP', T.tpp.length === 5);
for (const e of T.escalones) {
  t(`escalón ${e.escalon}: base día × 30,3125 ≈ mes y pagas`, casi(e.salario_base_dia * 30.3125, e.mes_y_pagas, 0.6), `${e.salario_base_dia * 30.3125} vs ${e.mes_y_pagas}`);
}
t('escalón 14: horas extra 1789,33 (confirmado)', T.escalones.find((e) => e.escalon === 14).calculo_horas_extra_mes === 1789.33);
t('auxiliar de oficina: 0,39 la hora (confirmado)', T.quinquenios.find((x) => x.categoria === 'Ofic Auxiliar').valor_hora === 0.39);
t('SDF = 54,69 % de la hora (escalón 21)', casi(T.escalones.find((e) => e.escalon === 21).salario_hora * 0.5469, 10.44, 0.02));
t('tabla vigente en 2027-03', X.tablaEn('2027-03')?.id === '2026+0,5');
t('sin tabla antes de 2026', X.tablaEn('2025-12') === null);
{
  const malo = JSON.parse(JSON.stringify(datos)); malo.tablas.push({ ...malo.tablas[0], id: 'x', desde: '2026-06' });
  t('tablas solapadas se detectan', X.validarDatos(malo).some((m) => /solapan/.test(m)));
  const sin = JSON.parse(JSON.stringify(datos)); delete sin.tablas[0].escalones[0].mes_y_pagas;
  t('escalón incompleto se detecta', X.validarDatos(sin).length > 0);
  t('formato malo se detecta', X.validarDatos({}).length > 0);
}

// ---------- Quinquenios ----------
t('antigüedad 05/07/2017 → 1 quinquenio en dic 2026', X.quinquenios('2017-07-05', '2026-12') === 1);
t('el mes anterior a cumplir 5 años → 0', X.quinquenios('2022-07-05', '2027-06') === 0);
t('el mes en que cumple 5 años → 1 (se cuenta ese mes)', X.quinquenios('2022-07-05', '2027-07') === 1);
t('10 años → 2', X.quinquenios('2017-01-01', '2027-06') === 2);
t('aniversario el día 15 → ese mes', X.quinquenios('2022-07-15', '2027-07') === 1);
t('aniversario el día 16 → mes siguiente (art. 20)', X.quinquenios('2022-07-16', '2027-07') === 0 && X.quinquenios('2022-07-16', '2027-08') === 1);
t('aniversario el día 31 → mes siguiente', X.quinquenios('2022-07-31', '2027-07') === 0 && X.quinquenios('2022-07-31', '2027-08') === 1);
t('sin fecha → 0', X.quinquenios('', '2027-06') === 0);

// ---------- Datos del usuario ----------
const u0 = X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 18, categoria: 'Oficial 1', antiguedad: '2017-07-05', tpp: 0 }] });
t('usuario válido', u0.params.length === 1 && u0.params[0].escalon === 18);
t('escalón fuera de rango se descarta', X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 30 }] }).params.length === 0);
t('mes mal escrito se descarta', X.limpiarUsuario({ params: [{ desde: '2026-13', escalon: 10 }] }).params.length === 0);
t('IRPF > 60 se descarta', X.limpiarUsuario({ irpf: [{ desde: '2026-01', pct: 80 }] }).irpf.length === 0);
t('IRPF con coma', X.limpiarUsuario({ irpf: [{ desde: '2026-01', pct: '15,5' }] }).irpf[0].pct === 15.5);
t('basura no rompe', X.limpiarUsuario('hola').params.length === 0 && X.limpiarUsuario(null).irpf.length === 0);

// ---------- Cálculo con la nómina real de la paga de diciembre (escalón 18, Oficial 1, 1 quinquenio) ----------
{
  const r = X.calcularMes('2026-12', { tipo: 'relevos', trabajados: 0, noches: 0, festivos: 0 }, u0, datos, { fraccionPaga: 0.9912 });
  const paga = r.lineas.find((x) => x.id === 'paga');
  t('nómina real: paga de diciembre = 2785,05 + 60,59 = 2845,64', paga && casi(paga.importe, 2845.64, 0.02), paga?.importe);
  t('mensualidad del escalón 18 = 2809,79', r.lineas.find((x) => x.id === 'salario').importe === 2809.79);
  t('antigüedad de 1 quinquenio oficial 1 = 61,13', r.lineas.find((x) => x.id === 'antiguedad').importe === 61.13);
  const conIrpf = X.calcularMes('2026-12', { tipo: 'relevos', trabajados: 0, noches: 0, festivos: 0 }, { ...u0, irpf: [{ desde: '2026-01', pct: 23.95 }] }, datos, { fraccionPaga: 0.9912 });
  const extraNeto = paga.importe - paga.importe * 0.2395;
  t('IRPF 23,95 % sobre la paga = 681,53 y líquido 2164,11', casi(paga.importe * 0.2395, 681.53, 0.02) && casi(extraNeto, 2164.11, 0.02));
  t('neto aparece solo con IRPF', r.neto === null && conIrpf.neto !== null && conIrpf.irpf > 0);
}

// ---------- Meses sin paga y con pluses ----------
{
  const r = X.calcularMes('2027-02', { tipo: 'relevos', trabajados: 15, noches: 5, festivos: 4, salidas: 1, bajas: 2 }, u0, datos);
  t('febrero: sin paga extra', !r.lineas.some((x) => x.id === 'paga'));
  const noc = r.lineas.find((x) => x.id === 'nocturno'), sdf = r.lineas.find((x) => x.id === 'festivo');
  t('nocturnidad = noches × 8 h × 4,46 (estimación)', noc.importe === 5 * 8 * 4.46 && noc.estimado, noc.importe);
  t('plus festivo = días × 8 h × 9,76 (estimación)', casi(sdf.importe, 4 * 8 * 9.76) && sdf.estimado);
  t('el salario y la antigüedad no son estimación', !r.lineas.find((x) => x.id === 'salario').estimado && !r.lineas.find((x) => x.id === 'antiguedad').estimado);
  const aus = r.lineas.find((x) => x.id === 'ausencias');
  t('2 días de baja y 1 salida = 20 h retenidas a 18,23 €/h', aus && casi(aus.importe, -20 * 18.23) && !aus.estimado, aus?.importe);
  t('total = suma de líneas', casi(r.bruto, r.lineas.reduce((s, x) => s + x.importe, 0)));
}
{
  const u = { ...u0, params: [{ ...u0.params[0], tpp: 2 }] };
  const r = X.calcularMes('2027-02', { tipo: 'relevos', trabajados: 10, noches: 0, festivos: 0 }, u, datos);
  t('TPP 2 puntos = días × 8 × 0,69', casi(r.lineas.find((x) => x.id === 'tpp').importe, 10 * 8 * 0.69));
}
{
  const r = X.calcularMes('2027-02', { tipo: 'oficina', trabajados: 20, noches: 0, festivos: 0, horasExtra: 3 }, u0, datos);
  const ex = r.lineas.find((x) => x.id === 'extras');
  const valor = (1961.07 + 61.13) * 16 / 1696 * 1.75;
  t('horas extra = (base + antigüedad) × 16 ÷ 1696 × 1,75', ex && casi(ex.importe, 3 * valor, 0.02), ex?.importe);
  t('sin noches ni festivos para oficina', !r.lineas.some((x) => x.id === 'nocturno' || x.id === 'festivo'));
}
{
  const r = X.calcularMes('2027-02', { tipo: 'eventual', trabajados: 6, noches: 2, festivos: 1, pendientes: 3 }, u0, datos);
  t('eventual: salario por días × base día', casi(r.lineas.find((x) => x.id === 'salario').importe, 6 * 92.69) && r.lineas.find((x) => x.id === 'salario').estimado);
  t('eventual: sin paga extra en la lista', !r.lineas.some((x) => x.id === 'paga'));
  t('eventual: aviso de días asignados', r.avisos.some((a) => /asignados/.test(a)));
}

// ---------- Historial: un cambio de escalón no altera los meses anteriores ----------
{
  const u = X.ponerDato(u0, 'params', { desde: '2027-03', escalon: 19, categoria: 'Oficial 1', antiguedad: '2017-07-05', tpp: 0 });
  const feb = X.calcularMes('2027-02', { tipo: 'relevos', trabajados: 0, noches: 0, festivos: 0 }, u, datos);
  const abr = X.calcularMes('2027-04', { tipo: 'relevos', trabajados: 0, noches: 0, festivos: 0 }, u, datos);
  t('febrero sigue con el escalón 18', feb.lineas[0].importe === 2809.79);
  t('abril usa el escalón 19', abr.lineas[0].importe === T.escalones.find((e) => e.escalon === 19).mes_y_pagas);
  // Paga de julio 2027 cubre ene-jun: dos meses con 19 y... marzo ya con 19
  const jul = X.pagaExtra('2027-07', u, datos);
  const e18 = 2809.79, e19 = T.escalones.find((e) => e.escalon === 19).mes_y_pagas;
  t('paga de julio = media de enero-junio con cada escalón', casi(jul.salario, (2 * e18 + 4 * e19) / 6, 0.02), jul?.salario);
  const re = X.ponerDato(u, 'params', { desde: '2027-03', escalon: 20, categoria: '', antiguedad: '', tpp: 0 });
  t('misma fecha de efecto sustituye, no duplica', re.params.filter((x) => x.desde === '2027-03').length === 1 && re.params.length === 2);
}
{
  const u = X.limpiarUsuario({ params: [{ desde: '2027-06', escalon: 18, categoria: 'Oficial 1', antiguedad: '2017-07-05' }] });
  t('paga sin historial de todo el semestre = no calculable', X.pagaExtra('2027-07', u, datos) === null);
  const r = X.calcularMes('2027-07', { tipo: 'relevos', trabajados: 0, noches: 0, festivos: 0 }, u, datos);
  const l = r.lineas.find((x) => x.id === 'paga');
  t('la línea de paga avisa y no inventa importe', l && l.importe === null);
  t('el total ignora la paga no calculable', r.bruto === r.lineas.filter((x) => x.id !== 'paga').reduce((s, x) => s + x.importe, 0));
  t('mes sin datos del usuario → faltan datos', X.calcularMes('2027-01', { tipo: 'relevos' }, u, datos).faltan === 'datos');
  t('mes sin tabla → faltan tabla', X.calcularMes('2025-01', { tipo: 'relevos' }, u, datos).faltan === 'tabla');
}
{
  const meses = { '03': 'oct–mar', '07': 'ene–jun', '10': 'abr–sep', '12': 'jul–dic' };
  for (const m of Object.keys(meses)) t(`paga de ${meses[m]} existe en el mes ${m}`, X.pagaExtra(`2027-${m}`, u0, datos) !== undefined);
  t('abril no tiene paga', X.pagaExtra('2027-04', u0, datos) === undefined);
  // marzo 2027 cubre oct 2026–mar 2027: u0 empieza en 2026-01, sí calculable
  t('paga de marzo calculable con datos desde 2026-01', X.pagaExtra('2027-03', u0, datos)?.desde === '2026-10');
}
// ---------- Puestos (escalón y categoría automáticos) ----------
{
  const PU = await import('../js/puestos.js');
  const { ZONAS } = await import('../js/zonas.js');
  const dp = JSON.parse(readFileSync(new URL('../data/puestos.json', import.meta.url)));
  await PU.cargarPuestos(async () => dp);
  t('puestos: todos válidos contra las tablas', PU.validarPuestos(dp, datos, ZONAS).length === 0, PU.validarPuestos(dp, datos, ZONAS).join('|'));
  t('cada zona de la app tiene puestos', ZONAS.every((z) => PU.puestosDeZona(z).length > 0), ZONAS.filter((z) => !PU.puestosDeZona(z).length).join(','));
  const op = PU.todosPuestos().find((p) => p.nombre === 'Operador/a panelista de colada continua');
  t('panelista de colada: nivel 18 y Oficial 1 (como la nómina real)', op && op.nivel === 18 && op.categoria === 'Oficial 1');
  const of1 = PU.todosPuestos().find((p) => p.nombre === 'Oficial de 1ª de mantenimiento mecánico');
  t('oficial de 1ª de mantenimiento: nivel 18, Oficial 1', of1 && of1.nivel === 18 && of1.categoria === 'Oficial 1');
  t('ids con caracteres válidos para guardar', PU.todosPuestos().every((p) => /^[\w-]{1,80}$/.test(p.id)));
  t('el puestoId se conserva al guardar datos', X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 18, puestoId: op.id }] }).params[0].puestoId === op.id);
  t('puestoId raro se descarta', X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 18, puestoId: '<x>' }] }).params[0].puestoId === '');
  const malo = JSON.parse(JSON.stringify(dp)); malo.puestos[0].nivel = 99;
  t('un puesto con nivel inexistente se detecta', PU.validarPuestos(malo, datos, ZONAS).length > 0);
}


// ---------- Contraste con 5 nóminas reales de 2026 (escalón 18, 1 quinquenio, 1 punto TPP) ----------
{
  const uN = X.limpiarUsuario({ params: [{ desde: '2025-01', escalon: 18, categoria: 'Oficial 1', antiguedad: '2017-07-05', tpp: 1 }] });
  const lin = (r, id) => r.lineas.find((x) => x.id === id);
  // Agosto 2026: 10 días de vacaciones (el sueldo no cambia; se añade una media de nocturno y festivo)
  const ago = X.calcularMes('2026-08', { tipo: 'relevos', trabajados: 24, noches: 4, festivos: 5, vacaciones: 10 }, uN, datos);
  t('ago-26: plus de vacaciones 369,90', casi(lin(ago, 'vacaciones').importe, 369.90, 0.05), lin(ago, 'vacaciones')?.importe);
  t('ago-26: base de cotización 5033,52', casi(ago.baseCot, 5033.52, 0.05), ago.baseCot);
  t('ago-26: Seguridad Social 327,18', casi(ago.ss, 327.18, 0.02) && ago.ssAuto === true, ago.ss);
  // Septiembre 2026: 7 días de baja (5 laborables), 1 salida; base reguladora de agosto
  const sep = X.calcularMes('2026-09', { tipo: 'relevos', trabajados: 13.5, noches: 4, festivos: 2, bajas: 5, salidas: 1, it: { d13: 3, d415: 4, d16: 0, naturales: 7, otros: 0 } }, uN, datos, { baseRegDia: 167.78 });
  t('sep-26: ausencias −802,12 (44 h × 18,23)', casi(lin(sep, 'ausencias').importe, -802.12, 0.02), lin(sep, 'ausencias')?.importe);
  t('sep-26: prestación 4 días = 402,68', casi(lin(sep, 'it').importe, 402.68, 0.02), lin(sep, 'it')?.importe);
  t('sep-26: complemento 3 primeros días ≈ 302,00', casi(lin(sep, 'itc').importe, 302.00, 0.02), lin(sep, 'itc')?.importe);
  t('sep-26: base de cotización 4494,88', casi(sep.baseCot, 4494.88, 0.05), sep.baseCot);
  t('sep-26: Seguridad Social 292,16', casi(sep.ss, 292.16, 0.02), sep.ss);
  t('sep-26: descuento futuro de paga ≈ 167,45', casi(sep.descuentoPagaFuturo, 167.45, 0.03), sep.descuentoPagaFuturo);
  // Octubre 2026: paga extra al 98,29 % y descuento por la baja de septiembre
  const oct = X.calcularMes('2026-10', { tipo: 'relevos', trabajados: 19, noches: 7, festivos: 6 }, uN, datos, { fraccionPaga: 0.9829, paga: { salidas: 0, diasIT: 7 } });
  t('oct-26: paga extra 2821,82', casi(lin(oct, 'paga').importe, 2761.74 + 60.08, 0.03), lin(oct, 'paga')?.importe);
  t('oct-26: descuento de paga por bajas ≈ −167,45', casi(lin(oct, 'descpaga').importe, -167.45, 0.03), lin(oct, 'descpaga')?.importe);
  t('oct-26: base de cotización 4835,54 (sin la paga)', casi(oct.baseCot, 4835.54, 0.05), oct.baseCot);
  t('oct-26: Seguridad Social 314,31', casi(oct.ss, 314.31, 0.02), oct.ss);
  // Marzo 2026: 6 días de vacaciones
  const mar = X.calcularMes('2026-03', { tipo: 'relevos', trabajados: 22, noches: 6, festivos: 4, vacaciones: 6 }, uN, datos);
  t('mar-26: base de cotización 4873,56', casi(mar.baseCot, 4873.56, 0.06), mar.baseCot);
  t('mar-26: Seguridad Social 316,78', casi(mar.ss, 316.78, 0.03), mar.ss);
  // IRPF: lo pone el usuario; la Seguridad Social sale sola
  const conIrpf = X.calcularMes('2026-08', { tipo: 'relevos', trabajados: 24, noches: 4, festivos: 5, vacaciones: 10 }, { ...uN, irpf: [{ desde: '2026-01', pct: 24.31 }] }, datos);
  t('ago-26 con IRPF 24,31 %: retención 932,85', casi(conIrpf.irpf, 932.85, 0.03), conIrpf.irpf);
  t('ago-26: neto = bruto − IRPF − Seguridad Social', casi(conIrpf.neto, conIrpf.bruto - conIrpf.irpf - conIrpf.ss), conIrpf.neto);
  const propia = X.calcularMes('2026-08', { tipo: 'relevos', trabajados: 24, noches: 4, festivos: 5 }, { ...uN, ss: [{ desde: '2026-01', pct: 7 }] }, datos);
  t('un porcentaje de Seguridad Social puesto a mano manda sobre el automático', propia.ssAuto === false && casi(propia.ss, propia.baseCot * 0.07, 0.02));
  t('sin baja: ni prestación ni descuento de paga', !lin(ago, 'it') && !lin(ago, 'itc') && !lin(ago, 'descpaga'));
  const salida = X.calcularMes('2026-08', { tipo: 'relevos', trabajados: 20, noches: 0, festivos: 0, salidas: 2 }, uN, datos);
  t('2 salidas = 8 h retenidas', casi(lin(salida, 'ausencias').importe, -8 * 18.23, 0.02));
  // Casos límite: una baja de mes completo no genera sueldo ni cotización negativos
  const mesBaja = X.calcularMes('2027-04', { tipo: 'oficina', trabajados: 0, noches: 0, festivos: 0, bajas: 22, it: { d13: 0, d415: 0, d16: 30, naturales: 30, otros: 0 } }, uN, datos);
  t('baja de mes completo: el descuento no pasa de la mensualidad', casi(lin(mesBaja, 'ausencias').importe, -(2809.79 + 61.13), 0.01) && mesBaja.bruto >= -0.01, mesBaja.bruto);
  t('baja de mes completo: base y Seguridad Social no son negativas', mesBaja.baseCot >= 0 && mesBaja.ss >= 0, `${mesBaja.baseCot} ${mesBaja.ss}`);
  const entero = X.calcularMes('2027-04', { tipo: 'relevos', trabajados: 0, noches: 0, festivos: 0, bajas: 17, it: { d13: 0, d415: 0, d16: 30, naturales: 30, otros: 0 } }, uN, datos);
  t('baja de abril entero (17 jornadas): sueldo y antigüedad agotados', casi(entero.bruto, 0, 0.01) && casi(lin(entero, 'ausencias').importe, -(2809.79 + 61.13), 0.01), entero.bruto);
  const larga = X.calcularMes('2026-10', { tipo: 'relevos', trabajados: 19, noches: 0, festivos: 0 }, uN, datos, { paga: { salidas: 4, diasIT: 183 } });
  t('bajas de más de 120 días: la paga no pasa a negativa', casi(lin(larga, 'paga').importe + lin(larga, 'descpaga').importe, 0, 0.01), `${lin(larga, 'paga').importe} ${lin(larga, 'descpaga').importe}`);
  const decSal = X.calcularMes('2026-10', { tipo: 'relevos', trabajados: 19, noches: 0, festivos: 0 }, uN, datos, { paga: { salidas: 4, diasIT: 0 } });
  t('4 salidas en el período reducen la paga un 1,67 %', casi(lin(decSal, 'paga').importe, 2870.92 * (1 - 2 / 120), 0.05) && lin(decSal, 'paga').estimado, lin(decSal, 'paga')?.importe);
}

// ---------- Copia: la transacción también restaura los datos económicos ----------
{
  const C = await import('../js/copia.js');
  X.guardarUsuario(u0);
  try { C.transaccion(() => { X.guardarUsuario(X.ponerDato(u0, 'params', { desde: '2026-02', escalon: 21, categoria: '', antiguedad: '', tpp: 0 })); throw new Error('fallo simulado'); }); } catch { /* esperado */ }
  t('fallo posterior: se restaura el historial económico original', X.usuario().params.length === 1 && X.usuario().params[0].escalon === 18);
}
console.log(`${ok} correctas, ${ko} fallos`);
process.exit(ko ? 1 : 0);
