// Eventuales: escala del art. 24, antigüedad (art. 20), cálculo día a día y conservación de datos.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const almacen = new Map();
globalThis.localStorage = { getItem: (k) => (almacen.has(k) ? almacen.get(k) : null), setItem: (k, v) => almacen.set(k, String(v)), removeItem: (k) => almacen.delete(k) };
const R = await import('../js/eventual-reglas.js');
const N = await import('../js/eventual-nomina.js');
const E = await import('../js/eventual.js');
const X = await import('../js/economico.js');
const datos = await X.cargarEconomico(async () => JSON.parse(readFileSync(new URL('../data/economico.json', import.meta.url))));
let n = 0; const t = (nombre, f) => { f(); n++; };
const casi = (a, b) => Math.abs(a - b) < 0.011;

const cfg = R.limpiarConfig({ contratos: [{ desde: '2025-01-15', hasta: '' }] });
t('tramos por meses', () => {
  for (const [f, tr] of [['2025-01-15', 1], ['2025-07-14', 1], ['2025-07-15', 2], ['2026-01-15', 3], ['2026-07-15', 4], ['2027-01-14', 4], ['2027-01-15', 5]]) assert.equal(R.tramoEn(f, cfg).tramo, tr, f);
  assert.equal(R.tramoEn('2025-01-14', cfg), null);
});
t('meses naturales aunque el contrato empiece a mitad de febrero', () => {
  const c = R.limpiarConfig({ contratos: [{ desde: '2025-02-15' }] });
  assert.deepEqual([R.tramoEn('2025-08-14', c).tramo, R.tramoEn('2025-08-15', c).tramo], [1, 2]);
});
t('el día de referencia no se pierde al pasar por febrero', () => {
  const c = R.limpiarConfig({ contratos: [{ desde: '2025-08-31' }] });
  assert.deepEqual([R.tramoEn('2026-02-28', c).tramo, R.tramoEn('2026-08-30', c).tramo, R.tramoEn('2026-08-31', c).tramo], [2, 2, 3]);
});
t('con contratos sueltos asciende el día en que completa los 6 meses', () => {
  const c = R.limpiarConfig({ contratos: [{ desde: '2025-08-01', hasta: '2025-08-01' }, { desde: '2025-09-01' }] });
  assert.deepEqual([R.tramoEn('2026-02-28', c).tramo, R.tramoEn('2026-03-01', c).tramo], [1, 2]);
});
t('un contrato suelto de 30 días cuenta como un mes entero', () => {
  const c = R.limpiarConfig({ contratos: [{ desde: '2025-01-01', hasta: '2025-01-30' }, { desde: '2025-03-01' }] });
  assert.deepEqual([R.tramoEn('2025-07-31', c).tramo, R.tramoEn('2025-08-01', c).tramo], [1, 2]);
});
t('seis contratos de 30 días completan el tramo al acabar el último', () => {
  const c = R.limpiarConfig({ contratos: ['01', '03', '05', '07', '08', '10'].map((m) => ({ desde: `2025-${m}-01`, hasta: `2025-${m}-30` })).concat({ desde: '2025-12-01' }) });
  assert.equal(R.tramoEn('2025-12-01', c).tramo, 2);
});
t('un contrato posterior no cambia la antigüedad de antes', () => {
  const c = R.limpiarConfig({ contratos: [{ desde: '2020-01-01', hasta: '2020-12-31' }, { desde: '2027-01-01' }] });
  assert.equal(R.fechaAntiguedad(c, '2020-12-31'), '2020-01-01');
});
t('escalón según tramo y puesto', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((x) => R.escalonDe(16, x)), [6, 9, 12, 15, 16]);
  assert.deepEqual([4, 5].map((x) => R.escalonDe(12, x)), [12, 12]);
  assert.equal(R.escalonDe(null, 2), 9);
  assert.equal(R.escalonDe(null, 4), null);
  assert.equal(R.escalonDe(8, 2), 9);
  assert.equal(R.escalonDe(12, 4), 12);
});
t('120 días efectivos adelantan el tramo', () => {
  const dias = []; for (let d = new Date(Date.UTC(2025, 0, 15)); dias.length < 120; d = new Date(+d + 864e5)) dias.push(d.toISOString().slice(0, 10));
  assert.equal(R.tramoEn(dias[119], cfg, dias).tramo, 1); // el día 120 todavía no ha pasado
  assert.equal(R.tramoEn('2025-05-15', cfg, dias).tramo, 2);
});
t('contratos sueltos se suman y los solapes no cuentan doble', () => {
  const c = R.limpiarConfig({ contratos: [{ desde: '2025-01-01', hasta: '2025-03-31' }, { desde: '2025-03-01', hasta: '2025-03-31' }, { desde: '2025-09-01', hasta: '2025-11-30' }, { desde: '2026-01-01', hasta: '' }] });
  assert.equal(R.tramoEn('2025-11-30', c).tramo, 1);
  assert.equal(R.tramoEn('2025-12-01', c).tramo, 2);
});
t('tramo puesto a mano', () => {
  const c = R.limpiarConfig({ contratos: [], tramoManual: { tramo: 3, desde: '2026-01-01' } });
  assert.equal(R.tramoEn('2026-03-01', c).tramo, 3);
  assert.equal(R.tramoEn('2026-07-01', c).tramo, 4);
});
t('antigüedad: solo descuentan los parones de 6 meses o más', () => {
  assert.equal(R.fechaAntiguedad(R.limpiarConfig({ contratos: [{ desde: '2020-01-01', hasta: '2020-12-31' }, { desde: '2021-04-01' }] })), '2020-01-01');
  assert.equal(R.fechaAntiguedad(R.limpiarConfig({ contratos: [{ desde: '2020-01-01', hasta: '2020-12-31' }, { desde: '2022-01-01' }] })), '2020-12-31');
});

const j = (fecha, turno, extra = {}) => ({ id: fecha + turno, fecha, turno, nivel: 16, tpp: 1, horas: 8, extra: 0, escalon: null, noche: turno === 'N', festivo: false, estado: 'trabajado', ...extra });
const u = X.limpiarUsuario({ irpf: [{ desde: '2026-01', pct: 10 }] });
t('cálculo día a día con escalón, hora, noche, festivo y TPP', () => {
  const cf = R.limpiarConfig({ contratos: [{ desde: '2027-01-01' }] });
  const r = N.calcularEventual('2027-02', [j('2027-02-01', 'M'), j('2027-02-02', 'N'), j('2027-02-06', 'T', { festivo: true }), j('2027-02-06', 'N', { festivo: true }), j('2027-02-20', 'M', { estado: 'pendiente' })], cf, u, datos);
  const esc = datos.tablas[0].escalones.find((x) => x.escalon === 6);
  const de = (id) => r.lineas.filter((x) => x.id === id).reduce((s, x) => s + x.importe, 0);
  assert.ok(casi(de('salario'), 32 * esc.salario_hora));
  assert.ok(casi(de('nocturno'), 16 * esc.nocturno_hora));
  assert.ok(casi(de('festivo'), 8 * esc.plus_sdf_hora));
  assert.ok(casi(de('tpp'), 32 * datos.tablas[0].tpp[0].euros_hora));
  assert.ok(!r.lineas.some((x) => x.id === 'paga' || x.id === 'antiguedad'));
  assert.equal(r.generado.length, 2);
  assert.ok(casi(r.neto, r.bruto - r.irpf - r.ss));
  assert.equal(r.pctSs, 6.55);
  assert.ok(r.avisos.some((a) => /por venir/.test(a)));
});
t('el escalón puesto a mano manda y sin puesto se avisa', () => {
  const cf = R.limpiarConfig({ contratos: [{ desde: '2020-01-01' }] });
  const r = N.calcularEventual('2027-02', [j('2027-02-01', 'M', { escalon: 13 }), j('2027-02-02', 'M', { nivel: null })], cf, u, datos);
  assert.equal(r.lineas.find((x) => x.id === 'salario').concepto, 'Salario · escalón 13');
  assert.match(r.incompleto, /1 día sin puesto/);
  const q = r.lineas.find((x) => x.id === 'antiguedad'); // 7 años: 1 quinquenio por 8 horas
  assert.ok(casi(q.importe, 8 * datos.tablas[0].quinquenios.find((x) => x.categoria === 'Especialista').valor_hora));
});
t('sin contratos no se inventa nada', () => assert.equal(N.calcularEventual('2027-02', [j('2027-02-01', 'M')], R.limpiarConfig(null), u, datos).faltan, 'contratos'));
t('los datos del día se guardan, se editan y los días antiguos siguen valiendo', () => {
  const vieja = E.limpiarJornadas([{ fecha: '2027-01-02', turno: 'M', puesto: 'x', zona: 'Hornos' }])[0];
  assert.deepEqual([vieja.horas, vieja.extra, vieja.tpp, vieja.nivel, vieja.escalon], [8, 0, null, null, null]);
  let r = E.guardarJornada({ fecha: '2027-01-03', turno: 'N', puesto: 'Grúa', zona: 'Hornos', nivel: 14, tpp: 1.5, horas: 6, extra: 2 }, []);
  assert.deepEqual([r.lista[0].nivel, r.lista[0].tpp, r.lista[0].horas, r.lista[0].extra], [14, 1.5, 6, 2]);
  r = E.guardarJornada({ id: r.lista[0].id, fecha: '2027-01-03', turno: 'N', puesto: 'Otro', zona: 'Laminación', nivel: 15, tpp: 0, horas: 8, extra: 0, escalon: 12 }, r.lista);
  assert.deepEqual([r.lista[0].zona, r.lista[0].nivel, r.lista[0].tpp, r.lista[0].escalon], ['Laminación', 15, 0, 12]);
});
console.log(`Eventuales: ${n} pruebas correctas`);
