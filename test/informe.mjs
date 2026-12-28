// Informe en PDF, historial de relevos, días anulados y límite de horas.
import assert from 'node:assert';
const almacen = new Map();
globalThis.localStorage = { getItem: (k) => (almacen.has(k) ? almacen.get(k) : null), setItem: (k, v) => almacen.set(k, String(v)), removeItem: (k) => almacen.delete(k) };
const { crearPdf, partir } = await import('../js/pdf.js');
const I = await import('../js/informe.js');
const E = await import('../js/eventual.js');
const U = await import('../js/usuario.js');
let n = 0; const t = (nombre, f) => { f(); n++; };

t('el PDF tiene páginas, tabla de posiciones correcta y el símbolo del euro', () => {
  const bytes = crearPdf(Array.from({ length: 90 }, (_, i) => ({ texto: `Línea ${i} (año) 10,00 €` })));
  const s = Buffer.from(bytes).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4') && s.trimEnd().endsWith('%%EOF'));
  assert.match(s, /\/Count 2 /);
  assert.ok(s.includes('\\(año\\) 10,00 \x80'));
  const xref = +s.match(/startxref\n(\d+)/)[1];
  assert.ok(s.slice(xref).startsWith('xref'));
  [...s.slice(xref).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => assert.ok(s.slice(+m[1]).startsWith(`${i + 1} 0 obj`)));
});
t('las líneas largas se parten sin perder texto', () => {
  const l = partir('palabra '.repeat(60) + 'x'.repeat(200), 10);
  assert.ok(l.length > 3 && l.every((x) => x.length <= 96));
  assert.equal(l.join('').replace(/\s/g, ''), 'palabra'.repeat(60) + 'x'.repeat(200));
});
t('el informe recoge las diferencias y los días', () => {
  I.guardarComparacion('2027-02', 'eventual', [{ concepto: 'Horas de noche', estado: 'amarillo', texto: 'No coincide.', nomina: 0, unidad: 'horas' }]);
  assert.equal(I.comparacionDe('2027-02', 'relevos'), null);
  const b = I.bloquesInforme({ nombre: 'Ana', tipo: 'eventual', zona: 'Hornos', mes: 'febrero de 2027', euros: (x) => `${x} €`, hoy: '2027-03-01',
    r: { lineas: [{ concepto: 'Salario', importe: 10, texto: 'x' }], bruto: 10, neto: null, avisos: [] },
    dias: [{ fecha: '2027-02-01', turno: 'N', zona: 'Hornos', puesto: 'Grúa', escalonCalc: 9, horas: 8, extra: 0, estado: 'anulado' }], comparacion: I.comparacionDe('2027-02', 'eventual') }).map((x) => x.texto).join('\n');
  assert.match(b, /Horas de noche: No coincide\. \(nómina: 0 horas\)/);
  assert.match(b, /01\/02\/2027 · Noche · Grúa · Hornos · escalón 9 · 8 h · ANULADO/);
});
t('no caben más de 16 horas en un día y un día anulado no cuenta', () => {
  let r = E.guardarJornada({ fecha: '2027-01-04', turno: 'M', horas: 8, extra: 4 }, []);
  assert.equal(E.guardarJornada({ fecha: '2027-01-04', turno: 'N', horas: 8, extra: 0 }, r.lista).ok, false);
  const anulada = E.anularJornada(r.lista[0].id, true, r.lista);
  assert.equal(E.limpiarJornadas(anulada)[0].anulado, true);
  assert.equal(E.guardarJornada({ fecha: '2027-01-04', turno: 'N', horas: 12, extra: 0 }, anulada).ok, true);
  assert.equal(E.contador(2027, 0, anulada).total, 0);
});
t('cambio de relevo: los días anteriores siguen con el de antes', () => {
  const p = { relevo: 'A', historialRelevos: [] };
  const h = U.historialTrasCambio(p, 'C', '2027-03-10');
  const p2 = { relevo: 'C', historialRelevos: h };
  assert.deepEqual([U.relevoEn(p2, '2027-03-09'), U.relevoEn(p2, '2027-03-10')], ['A', 'C']);
  assert.deepEqual(U.historialTrasCambio(p2, 'B', ''), []);
  assert.equal(U.relevoEn({ relevo: 'B', historialRelevos: [] }, '2027-01-01'), 'B');
});
t('un día anulado no se recupera si el día pasaría de 16 horas', () => {
  let l = E.guardarJornada({ fecha: '2027-01-05', turno: 'M', horas: 12, extra: 0 }, []).lista;
  const id = l[0].id;
  l = E.anularJornada(id, true, l);
  l = E.guardarJornada({ fecha: '2027-01-05', turno: 'N', horas: 12, extra: 0 }, l).lista;
  assert.equal(E.anularJornada(id, false, l), null);
});
const P = await import('../js/personal.js');
t('tras cambiar de relevo, las salidas ya gastadas siguen contando', () => {
  localStorage.setItem('gsw2.cambios', JSON.stringify({ '2027-03-02': { relevo: 'A', tipo: 'salida' }, '2027-03-12': { relevo: 'C', tipo: 'salida' }, '2027-03-03': { relevo: 'C', tipo: 'salida' } }));
  const p = { relevo: 'C', historialRelevos: [{ desde: '2000-01-01', relevo: 'A' }, { desde: '2027-03-10', relevo: 'C' }] };
  assert.equal(P.salidasMes((k) => U.relevoEn(p, k), 2027, 2), 2);
});
const D = await import('../js/datos.js');
const { readFile } = await import('node:fs/promises');
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(await readFile(new URL('../' + u, import.meta.url))) });
await D.cargar();
const A = await import('../js/agente.js');
const hist = { nombre: 'Ana', relevo: 'C', historialRelevos: [{ desde: '2000-01-01', relevo: 'A' }, { desde: '2027-03-10', relevo: 'C' }] };
t('el asistente cuenta cada día con el relevo de entonces', () => {
  const noches = [...D.dias(new Date(2027, 2, 1), new Date(2027, 2, 31))].filter((d) => D.turno(U.relevoEn(hist, D.iso(d)), d) === 'N').length;
  assert.match(A.responder('cuantas noches hago en marzo', hist, new Date(2027, 2, 15)).texto, new RegExp(`\\b${noches}\\b`));
});
console.log(`Informe y varios: ${n} pruebas correctas`);
