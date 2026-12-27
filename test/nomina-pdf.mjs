// Pruebas de la v2.8: lectura y comprobación de una nómina en PDF (la parte que no necesita el navegador).
// Los textos de prueba son inventados: no llevan nombre, DNI ni dirección de nadie.
// Uso: node test/nomina-pdf.mjs
import { readFileSync } from 'node:fs';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const X = await import('../js/economico.js');
const N = await import('../js/nomina-pdf.js');
const datos = JSON.parse(readFileSync(new URL('../data/economico.json', import.meta.url)));
await X.cargarEconomico(async () => datos);

let ok = 0, ko = 0;
const t = (nombre, cond, info = '') => { if (cond) ok++; else { ko++; console.log('✗', nombre, info); } };

const cabecera = (periodo) => `Global Steel Wire, S.A.
Centro:Santander
Contrato Alta:01.01.2020 PRUEBA PRUEBA, PERSONA 00000
NºAfiliación S.S. Gr.Cot. N.I.F. 000000000000 08 00000000T
Grupo/Cat.Prof:Oficial de Primera DEFINITIVO
Subgrupo Prof:ESC. 18 25
Antigüedad:05.07.2017
Conceptos Unidad Precio Devengos Deducciones`;
const pie = (periodo, irpf = '24,56') => `Remun. Total 3639,32
Prorrata PE 1.196,22 4835,54
Base IRPF ${irpf} 6.293,69 48.379,23 11.750,66
Período de liquidación: ${periodo} Días: 30 1 de 2`;
const normal = (periodo, extra = '') => `${cabecera()}
Fijo mes sueldo 30,00 93,66 2809,79
Fijo mes antigüedad 30,00 2,04 61,13
Plus PPT presencia 152,00 0,33 50,16
Plus nocturno presencia 56,00 4,46 249,76
Plus SDF presencia 48,00 9,76 468,48
${extra}Trab.cont.comunes 4,85 4.835,54 234,52
Trab.desempleo 1,55 4.835,54 74,95
Trab.formac.profesional 0,10 4.835,54 4,84
Retención a cta. IRPF 1.509,23
${pie(periodo)}`;

// ---------- Utilidades ----------
t('aNumero: miles y decimales', N.aNumero('2.809,79') === 2809.79 && N.aNumero('93,66') === 93.66);
t('aNumero: negativo con guion final', N.aNumero('856,32-') === -856.32);
t('categoría: Oficial de Primera → Oficial 1', N.categoriaApp('Oficial de Primera') === 'Oficial 1');
t('categoría: Oficial de Segunda → Oficial 2', N.categoriaApp('Oficial de Segunda') === 'Oficial 2');
t('categoría: Especialista', N.categoriaApp('Especialista') === 'Especialista');
t('categoría rara → null (no se inventa)', N.categoriaApp('Jefe de algo raro') === null);
const tabla = datos.tablas[0].tpp;
t('TPP: 0,33 → 1 punto', N.puntosTPP(0.33, tabla) === 1);
t('TPP: 0,32 (precio de 2025) → 1 punto', N.puntosTPP(0.32, tabla) === 1);
t('TPP: 1,63 → 3 puntos', N.puntosTPP(1.63, tabla) === 3);
t('TPP: precio absurdo → null', N.puntosTPP(9, tabla) === null && N.puntosTPP(0, tabla) === null);

// ---------- Lectura de una nómina de 2026 ----------
const a = N.analizarTexto(normal('01.10.26 a 31.10.26'));
t('lee el mes', a.ym === '2026-10', a.ym);
t('lee el escalón', a.escalon === 18);
t('lee y traduce la categoría', a.categoria === 'Oficial de Primera' && a.categoriaApp === 'Oficial 1', a.categoria);
t('lee la fecha de antigüedad', a.antiguedad === '2017-07-05', a.antiguedad);
t('lee el IRPF (porcentaje)', a.irpfPct === 24.56 && a.irpfImporte === 1509.23, `${a.irpfPct} ${a.irpfImporte}`);
t('suma la Seguridad Social (6,50 %)', a.ssPct === 6.5 && a.baseCot === 4835.54, `${a.ssPct}`);
t('lee noches, festivos y TPP', a.noct.unidades === 56 && a.sdf.precio === 9.76 && a.tpp.importe === 50.16);
t('sin baja → no avisa de baja', a.hayBaja === false);
t('no guarda nombre, DNI ni datos personales en el resultado', !/PRUEBA|00000000T|0000000000|Santander/i.test(JSON.stringify(a)));

// ---------- Comprobación ----------
const c = N.comprobar(a, datos);
t('hay tablas para 2026', c.tablaOk === true);
t('todo coincide → todo en verde', c.filas.length === 7 && c.filas.every((f) => f.estado === 'verde'), JSON.stringify(c.filas.map((f) => [f.id, f.estado])));
t('propuesta de datos: escalón, categoría, antigüedad, TPP e IRPF', c.propuesta.escalon === 18 && c.propuesta.categoria === 'Oficial 1' && c.propuesta.antiguedad === '2017-07-05' && c.propuesta.tpp === 1 && c.propuesta.irpfPct === 24.56);
t('cuenta los quinquenios de la antigüedad', c.nq === 1, String(c.nq));

// Un importe mal pagado se detecta
const mal = N.comprobar(N.analizarTexto(normal('01.10.26 a 31.10.26').replace('249,76', '220,00')), datos);
t('nocturnidad pagada de menos → rojo', mal.filas.find((f) => f.id === 'nocturno').estado === 'rojo');
t('el aviso explica la diferencia', /220,00 € .* 249,76 €/.test(mal.filas.find((f) => f.id === 'nocturno').texto), mal.filas.find((f) => f.id === 'nocturno').texto);
const poco = N.comprobar(N.analizarTexto(normal('01.10.26 a 31.10.26').replace('468,48', '466,00')), datos);
t('diferencia pequeña → amarillo', poco.filas.find((f) => f.id === 'festivo').estado === 'amarillo');
const ss = N.comprobar(N.analizarTexto(normal('01.10.26 a 31.10.26').replace('Trab.desempleo 1,55', 'Trab.desempleo 1,60')), datos);
t('Seguridad Social distinta → rojo', ss.filas.find((f) => f.id === 'ss').estado === 'rojo');

// Meses con baja o ausencias
const baja = N.analizarTexto(normal('01.09.26 a 30.09.26', 'Reten. Ausencias Sueldo 44,00- 17,84 784,96-\nPrestac.IT Enf. 60% Empre 4,00 100,67 402,68\nCompl. IT por EC y ANL 302,00\n'));
t('detecta bajas y ausencias', baja.hayBaja === true);
t('con baja avisa de que solo compara precios', N.comprobar(baja, datos).avisos.some((x) => /bajas o ausencias/.test(x)));
t('los precios siguen comprobándose con baja', N.comprobar(baja, datos).filas.find((f) => f.id === 'sueldo').estado === 'verde');

// ---------- Nómina de 2025: no hay tablas, pero se leen los datos ----------
const v25 = N.analizarTexto(normal('01.09.25 a 30.09.25').replace('0,33', '0,32'));
const c25 = N.comprobar(v25, datos);
t('2025: sin tablas no compara', c25.tablaOk === false && c25.filas.length === 0);
t('2025: aun así propone tus datos', c25.propuesta.escalon === 18 && c25.propuesta.tpp === 1 && c25.propuesta.irpfPct === 24.56);

// ---------- Entradas raras ----------
t('texto vacío → todo null, sin errores', (() => { const r = N.analizarTexto(''); return r.ym === null && r.escalon === null && r.sueldo === null; })());
t('texto que no es una nómina → sin mes ni escalón', (() => { const r = N.analizarTexto('Hola mundo\nEsto no es una nómina 12,50'); return r.ym === null && r.escalon === null; })());
t('texto enorme y basura no revienta', (() => { try { N.analizarTexto('x '.repeat(200000) + '\n' + '1,00 '.repeat(5000)); return true; } catch { return false; } })());
t('comprobar sin mes no revienta', N.comprobar(N.analizarTexto('nada'), datos).tablaOk === false);
t('comprobar sin escalón avisa', N.comprobar(N.analizarTexto(normal('01.10.26 a 31.10.26').replace('ESC. 18', 'ESC. xx')), datos).avisos.length > 0);

// Mes parcial sin línea de antigüedad: se calcula en proporción a los días
const parcial = N.analizarTexto(normal('01.10.26 a 31.10.26'));
parcial.sueldo.unidades = 15; parcial.antig = null;
t('antigüedad en mes parcial sin su línea: en proporción', N.comprobar(parcial, datos).filas.find((f) => f.id === 'antiguedad').calculo === 30.57, String(N.comprobar(parcial, datos).filas.find((f) => f.id === 'antiguedad')?.calculo));

// ---------- IRPF: se guarda de qué nómina viene ----------
const u = X.ponerDato(X.ponerDato(null, 'irpf', { desde: '2026-10', pct: 23.98, origen: 'nomina' }), 'irpf', { desde: '2026-08', pct: 24.31, origen: 'nomina' });
t('el origen «nomina» se conserva', u.irpf.every((x) => x.origen === 'nomina'));
t('una nómina más antigua no pisa a la más reciente', X.vigente(u.irpf, '2027-03').pct === 23.98);
t('un origen raro no se guarda', X.limpiarUsuario({ irpf: [{ desde: '2026-10', pct: 20, origen: '<x>' }] }).irpf[0].origen === undefined);

console.log(`${ok} correctas, ${ko} fallos`);
process.exit(ko ? 1 : 0);
