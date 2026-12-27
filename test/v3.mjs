// Pruebas de la versión 3.0: contactos, agente (contactos y nómina), administrador y ajustes del cálculo.
// Uso: node test/v3.mjs
import { readFileSync } from 'node:fs';
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const X = await import('../js/economico.js');
const C = await import('../js/contactos.js');
const AG = await import('../js/agente-datos.js');
const A = await import('../js/admin-datos.js');
const D = await import('../js/datos.js');
const N = await import('../js/nomina-pdf.js');
const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const datos = leer('economico.json');
await X.cargarEconomico(async () => datos);

let ok = 0, ko = 0;
const t = (nombre, cond, info = '') => { if (cond) ok++; else { ko++; console.log('✗', nombre, info); } };
const casi = (a, b, tol = 0.011) => Math.abs(a - b) <= tol;

// ---------- Contactos ----------
t('número corto válido', C.limpiarNumero('9150') === '9150');
t('móvil con espacios y prefijo', C.limpiarNumero('+34 600 123 456') === '+34 600 123 456');
t('texto no es número', C.limpiarNumero('abc') === '' && C.limpiarNumero('1') === '' && C.limpiarNumero('javascript:alert(1)') === '');
t('guardar y ordenar', C.guardarContacto({ nombre: 'Zoe', numero: '600000001' }) && C.guardarContacto({ nombre: 'Ana', numero: '600000002' }) && C.propios()[0].nombre === 'Ana');
t('sin nombre o número no se guarda', !C.guardarContacto({ nombre: '', numero: '1234' }) && !C.guardarContacto({ nombre: 'X', numero: '' }));
C.borrarContacto(C.propios()[0].id);
t('borrar', C.propios().length === 1);
C.ponerOficiales([{ nombre: 'Mantenimiento eléctrico', numero: '9150', grupo: 'Mantenimiento' }, { nombre: 'Recursos Humanos', numero: '9000', grupo: 'RRHH' }, { nombre: 'mal', numero: 'x' }]);
t('la lista oficial se limpia', C.oficiales().length === 2);
t('buscar sin tildes', C.buscar('electrico', C.oficiales()).length === 1);
t('buscar por número', C.buscar('9000', C.oficiales())[0].nombre === 'Recursos Humanos');
t('enlace de llamada', C.enlaceTel('600 12 34#') === 'tel:6001234%23');
t('la lista publicada es válida', leer('contactos.json').formato === 'contactos');

// ---------- Agente: contactos ----------
const tel = (q) => AG.contactos(q)?.texto || '';
t('teléfono de mantenimiento eléctrico', /9150/.test(tel('¿Cuál es el número de mantenimiento eléctrico?')), tel('¿Cuál es el número de mantenimiento eléctrico?'));
t('extensión de recursos humanos', /9000/.test(tel('extensión de recursos humanos')));
t('número que no hay', /No tengo ningún número/.test(tel('teléfono de la enfermería')));
t('cómo añadir un contacto', /Añadir contacto/.test(tel('¿cómo añado un contacto?')));
t('«número de noches» no es un contacto', AG.contactos('número de noches en marzo') === null);

// ---------- Agente: nómina ----------
const u = X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 18, categoria: 'Oficial 1', antiguedad: '2017-07-05', tpp: 1 }], irpf: [{ desde: '2026-01', pct: 24, origen: 'nomina' }] });
const ctx = (extra = {}) => ({ datos, usuario: u, anios: [2027], ref: new Date(2026, 11, 26), tipo: 'relevos', calcular: (ym) => X.calcularMes(ym, { tipo: 'relevos', trabajados: 20, noches: 5, festivos: 4 }, u, datos), ...extra });
const nom = (q, extra) => AG.nomina(q, ctx(extra))?.texto || '';
t('precio hora nocturna', /4,46 €/.test(nom('¿cuánto se paga la hora nocturna?')), nom('¿cuánto se paga la hora nocturna?'));
t('precio hora festiva', /9,76 €/.test(nom('precio de la hora en festivo')));
t('precio hora extra con antigüedad', /3[0-9],\d\d €/.test(nom('¿cuánto me pagan la hora extra?')), nom('¿cuánto me pagan la hora extra?'));
t('cuánto cobro en marzo', /marzo de 2027/.test(nom('¿cuánto voy a cobrar en marzo?')) && /netos/.test(nom('¿cuánto voy a cobrar en marzo?')) && /Paga extra/.test(nom('¿cuánto voy a cobrar en marzo?')), nom('¿cuánto voy a cobrar en marzo?'));
t('paga extra de julio', /julio de 2027/.test(nom('¿cuánto es mi paga extra de julio?')), nom('¿cuánto es mi paga extra de julio?'));
t('cuándo se cobran las pagas', /día 15/.test(nom('¿cuándo se cobra la paga extra?')));
t('mi escalón', /escalón 18/.test(nom('¿qué escalón tengo?')));
t('mis quinquenios', /1 quinquenio/.test(nom('¿cuántos quinquenios tengo?')) && /julio de 2027/.test(nom('¿cuántos quinquenios tengo?')), nom('¿cuántos quinquenios tengo?'));
t('mi IRPF', /24 %/.test(nom('¿qué irpf tengo?')));
t('cómo subo la nómina', /Subir nómina/.test(nom('¿cómo subo mi nómina?')));
t('sin datos explica qué hacer', /Mis nóminas/.test(AG.nomina('cuánto cobro en marzo', ctx({ usuario: X.limpiarUsuario(null) })).texto));
for (const q of ['¿Qué turno tengo el viernes?', '¿Cuántos días libres me quedan?', '¿Cuántos días me dan si muere mi padre?', '¿Cuántas noches y festivos trabajo en marzo?', '¿Qué dice el convenio de la antigüedad?', '¿cuánto se cobra de baja?', '¿Quién trabaja de noche el 15 de marzo?']) {
  t(`no se mete en: ${q}`, AG.nomina(q, ctx()) === null && AG.contactos(q) === null, JSON.stringify(AG.nomina(q, ctx()) || AG.contactos(q)));
}

// ---------- Administrador ----------
const sube = A.tablaNueva(datos.tablas[0], '2028-01', 2);
t('tabla nueva sube un 2 %', casi(sube.escalones[0].mes_y_pagas, datos.tablas[0].escalones[0].mes_y_pagas * 1.02) && casi(sube.tpp[0].euros_hora, datos.tablas[0].tpp[0].euros_hora * 1.02));
const con = A.ponerTabla(datos, sube);
t('la anterior se cierra en diciembre', con.tablas[0].hasta === '2027-12' && X.validarDatos(con).length === 0, X.validarDatos(con).join('|'));
t('cada mes usa su tabla', X.tablaEn('2027-12', con).id === datos.tablas[0].id && X.tablaEn('2028-01', con).id === '2028-01');
t('repetir la misma fecha sustituye', A.ponerTabla(con, A.tablaNueva(datos.tablas[0], '2028-01', 3)).tablas.length === 2);
t('el original no cambia', datos.tablas.length === 1 && datos.tablas[0].hasta === null);
const pub = { a: 1 };
t('cambio vigente mientras no se publique nada', A.vigente({ datos: { a: 2 }, base: A.huella(pub) }, pub).datos.a === 2);
t('se descarta al publicarse igual', A.vigente({ datos: { a: 2 }, base: A.huella(pub) }, { a: 2 }).descartar);
t('se descarta si se publica otra cosa', A.vigente({ datos: { a: 2 }, base: A.huella(pub) }, { a: 3 }).descartar);

// Calendario cargado por el administrador
const cal = leer('calendario_2027.json');
D.publicados[2027] = cal;
const c28 = JSON.parse(JSON.stringify(cal)); c28['año'] = 2028; c28.festivos = [];
for (const r of Object.keys(c28.relevos)) c28.relevos[r]['02'] += 'L';
t('plantilla 2028 válida', D.validar(c28, 2028).length === 0, D.validar(c28, 2028)[0]);
A.guardar({ calendarios: { 2028: { datos: c28, base: A.huella(undefined) } }, economico: null, contactos: null });
D.aplicar();
t('al cargarlo aparece el año', D.ANIOS.join() === '2027,2028' && D.turno('A', new Date(2028, 1, 29)) === 'L');
A.guardar({ calendarios: {}, economico: null, contactos: null }); D.aplicar();
t('al quitarlo desaparece', D.ANIOS.join() === '2027');
t('el índice publicado lista los calendarios', leer('indice.json').calendarios.includes(2027));

// ---------- Cálculo: ajustes de la 3.0 ----------
const params = { params: [{ desde: '2026-01', escalon: 18, categoria: 'Oficial 1', antiguedad: '2017-07-05', tpp: 1 }] };
const ux = X.limpiarUsuario(params);
{
  const r = X.calcularMes('2027-02', { tipo: 'relevos', trabajados: 0, noches: 0, festivos: 0, bajas: 20, it: { d13: 3, d415: 12, d16: 13, naturales: 28, otros: 0 } }, ux, datos);
  const it = r.lineas.find((x) => x.id === 'it');
  t('baja sin mes anterior: la base sale de un mes normal', it && it.importe > 700, it?.importe);
}
{
  const r = X.calcularMes('2026-03', { tipo: 'relevos', trabajados: 20, noches: 0, festivos: 0 }, ux, datos);
  t('paga sin datos suficientes: total marcado como incompleto', r.incompleto === 'la paga extra');
}
{
  const r = X.calcularMes('2027-02', { tipo: 'oficina', trabajados: 20, horasExtra: 5, horasSdfExtra: 8 }, ux, datos);
  t('oficina: horas extra en sábado llevan plus SDF', casi(r.lineas.find((x) => x.id === 'festivo').importe, 8 * 9.76));
}
{
  const r = X.calcularMes('2027-02', { tipo: 'relevos', trabajados: 10, diasTpp: 16, vacaciones: 6 }, ux, datos);
  t('TPP incluye las vacaciones', casi(r.lineas.find((x) => x.id === 'tpp').importe, 16 * 8 * 0.33));
}
{
  const sinCat = X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 18, categoria: 'Inventada' }] });
  const r = X.calcularMes('2027-02', { tipo: 'relevos', trabajados: 10 }, sinCat, datos);
  t('categoría desconocida: avisa', r.avisos.some((a) => /categoría/.test(a)));
}

// ---------- Nómina en PDF ----------
{
  const texto = 'Período de liquidación: 01.10.26 a 31.10.26\nSubgrupo Prof:ESC. 18 25\nPlus nocturno presencia 8,00 4,46 35,68\nPlus nocturno presencia 8,00 4,46 35,68';
  const a = N.analizarTexto(texto);
  t('un concepto en dos líneas se suma', a.noct.unidades === 16 && casi(a.noct.importe, 71.36), JSON.stringify(a.noct));
  t('mes incompleto: el sueldo se compara en proporción', N.comprobar(N.analizarTexto(texto + '\nFijo mes sueldo 15,00 93,66 1404,90'), datos).filas.find((f) => f.id === 'sueldo').estado === 'verde');
}
const cats = datos.tablas[0].quinquenios.map((x) => x.categoria);
t('reconoce las categorías de las tablas', cats.every((c) => N.categoriaApp(c, cats) === c));

// ---------- Revisión de Codex ----------
t('festivos con formato malo: no válido', D.validar({ ...cal, festivos: {} }, 2027).length > 0);
t('horarios incompletos o con código: no válido', D.validar({ ...cal, horarios: {} }, 2027).length > 0 && D.validar({ ...cal, horarios: { M: ['<b>', '1'], T: ['14:00', '22:00'], N: ['22:00', '06:00'] } }, 2027).length > 0);
t('días libres con texto: no válido', D.validar({ ...cal, dias_libres: { A: '<img>' } }, 2027).length > 0);
t('el calendario publicado sigue siendo válido', D.validar(cal, 2027).length === 0);
A.guardar({ calendarios: { 2027: { datos: cal, base: 'otra-huella' } }, economico: null, contactos: null });
delete D.publicados[2027]; D.aplicar();
t('si no se descarga el publicado, el cambio local no se borra', !!A.cambios().calendarios[2027]);
D.publicados[2027] = cal; A.guardar({ calendarios: {}, economico: null, contactos: null }); D.aplicar();

{
  const mal = JSON.parse(JSON.stringify(datos)); delete mal.reglas.pagas_extra;
  t('tablas sin pagas extra: no válidas', X.validarDatos(mal).length > 0);
  const txt = JSON.parse(JSON.stringify(datos)); txt.tablas[0].escalones[0].mes_y_pagas = '2000';
  t('importe como texto: no válido', X.validarDatos(txt).length > 0);
  const cero = JSON.parse(JSON.stringify(datos)); cero.reglas.pagas_extra = { '07': cero.reglas.pagas_extra['7'] };
  t('mes de paga «07»: no válido', X.validarDatos(cero).length > 0);
  const ss = JSON.parse(JSON.stringify(datos)); ss.tablas[0].ss_trabajador = {};
  t('Seguridad Social vacía: no válida', X.validarDatos(ss).length > 0);
  t('las tablas publicadas siguen siendo válidas', X.validarDatos(datos).length === 0, X.validarDatos(datos)[0]);
}

t('las tablas importadas quedan ordenadas', X.ordenar({ tablas: [{ desde: '2028-01' }, { desde: '2026-01' }] }).tablas[0].desde === '2026-01');
t('el agente respeta mi Seguridad Social', /8 %/.test(AG.nomina('¿cuánto me quitan de seguridad social?', ctx({ usuario: X.limpiarUsuario({ ...u, ss: [{ desde: '2026-01', pct: 8 }] }) })).texto));

{
  const sin = JSON.parse(JSON.stringify(datos)); delete sin.tablas[0].ss_trabajador;
  const sinT = JSON.parse(JSON.stringify(datos)); delete sinT.tablas[0].tpp;
  t('tabla sin Seguridad Social o sin TPP: no válida', X.validarDatos(sin).length > 0 && X.validarDatos(sinT).length > 0);
  const u8 = X.limpiarUsuario({ ...params, ss: [{ desde: '2027-01', pct: 8 }, { desde: '2027-03', auto: true }] });
  const uso = { tipo: 'relevos', trabajados: 20 };
  t('Seguridad Social: vuelve a automática desde marzo sin tocar febrero', X.calcularMes('2027-02', uso, u8, datos).pctSs === 8 && X.calcularMes('2027-04', uso, u8, datos).ssAuto === true);
  t('un mes 13 en el PDF no se acepta', N.analizarTexto('Período de liquidación: 01.13.26 a 31.13.26\nSubgrupo Prof:ESC. 18 25').ym === null);
}

{
  const P = await import('../js/personal.js');
  t('un HTML no pasa como nómina', (await P.tipoSeguro(new Blob(['<html><script>1</script>']))) === null && (await P.tipoSeguro(new Blob(['%PDF-1.4']))) === 'application/pdf');
  t('festivo de otro año: no válido', D.validar({ ...cal, festivos: [{ fecha: '2028-01-01', tipo: 'nacional' }] }, 2027).length > 0 && D.validar({ ...cal, festivos: [{ fecha: '2027-02-30', tipo: 'nacional' }] }, 2027).length > 0);
  const poco = JSON.parse(JSON.stringify(datos)); poco.tablas[0].tpp = poco.tablas[0].tpp.slice(0, 2);
  t('tabla sin todos los puntos TPP: no válida', X.validarDatos(poco).length > 0);
}

{
  t('mes pasado y mes que viene', AG.mesPreguntado(' cuanto cobre el mes pasado ', new Date(2027, 7, 10), [2027]) === '2027-07' && AG.mesPreguntado(' el mes que viene ', new Date(2027, 7, 10), [2027]) === '2027-09');
  const tarde = X.limpiarUsuario({ params: [{ desde: '2027-07', escalon: 18, categoria: 'Oficial 1', antiguedad: '2017-07-05', tpp: 1 }] });
  t('no usa datos futuros para un mes anterior', !/3[0-9],\d\d €/.test(AG.nomina('cuánto vale mi hora extra en enero', ctx({ usuario: tarde })).texto));
  const P = await import('../js/personal.js');
  D.aplicar();
  let dia = null;
  for (let i = 1; i <= 31 && !dia; i++) if (D.trabaja(D.turno('A', new Date(2027, 0, i)))) dia = i;
  localStorage.setItem('gsw2.cambios', JSON.stringify({ [`2027-01-${String(dia).padStart(2, '0')}`]: { relevo: 'A', tipo: 'salida' } }));
  const con = P.resumenMes('A', 2027, 0, true, []), sin = P.resumenMes('A', 2027, 0, true, [], () => true);
  t('salida anulada por accidente: se cuenta el día entero', con.salidas === 1 && sin.salidas === 0 && sin.trabajados === con.trabajados + 0.5);
}

{
  const dic = new Date(2026, 11, 26);
  t('«este mes» es el mes real', AG.mesPreguntado(' cuanto cobro este mes ', dic, [2027]) === '2026-12' && AG.mesPreguntado(' cuanto cobro ', dic, [2027]) === '2027-01');
  t('cobrar un domingo: precio, no el sueldo del mes', /9,76 €/.test(nom('cuánto cobro por trabajar un domingo')) && !/brutos/.test(nom('cuánto cobro por trabajar un domingo')));
  t('precio del TPP', /0,33 €/.test(nom('cuánto me pagan el tóxico')));
  for (const q of ['¿cuánto cobro en vacaciones?', '¿cuánto cobro si me voy de la empresa?', '¿cuánto cobro por matrimonio?']) t(`no responde con el sueldo a: ${q}`, AG.nomina(q, ctx()) === null, JSON.stringify(AG.nomina(q, ctx())));
  t('eventual: paga extra sin calcular', /no calcula/.test(nom('cuánto es mi paga extra de julio', { tipo: 'eventual' })));
  t('quinquenios a la fecha pedida', /2 quinquenios/.test(nom('cuántos quinquenios tengo en agosto de 2027')), nom('cuántos quinquenios tengo en agosto de 2027'));
  for (const q of ['¿cuánto voy a cobrar en marzo?', 'mi sueldo de este mes de enero', 'cuánto me queda neto el mes que viene']) t(`sí es de un mes: ${q}`, AG.nomina(q, ctx({ ref: new Date(2027, 0, 5) })) !== null);
}

t('«cuándo se paga la hora extra» no habla de las pagas', !/marzo, julio/.test(AG.nomina('cuándo se paga la hora extra', ctx())?.texto || ''));
t('quinquenios: mes anterior y siguiente mes', /junio de 2027 tienes 1/.test(nom('cuántos quinquenios tengo el mes anterior', { ref: new Date(2027, 6, 10) })) && /julio de 2027 tienes 2/.test(nom('cuántos quinquenios tengo el siguiente mes', { ref: new Date(2027, 5, 10) })), nom('cuántos quinquenios tengo el mes anterior', { ref: new Date(2027, 6, 10) }) + nom('cuántos quinquenios tengo el siguiente mes', { ref: new Date(2027, 5, 10) }));
t('tabla con escalones que no son lista: no rompe', X.validarDatos({ ...datos, tablas: [{ ...datos.tablas[0], escalones: {} }] }).length > 0);

t('«cuánto se paga una hora extra» da mi precio', /Tu hora extra/.test(nom('cuánto se paga una hora extra')), nom('cuánto se paga una hora extra'));
t('hora extra en sábado suma el plus', /en total/.test(nom('cuánto cobro por una hora extra el sábado')) && !/en total/.test(nom('cuánto cobro por una hora extra')));
{
  const r = X.calcularMes('2027-02', { tipo: 'relevos', trabajados: 0, noches: 0, festivos: 0, bajas: 20, it: { naturales: 28, d13: 0, d415: 0, d16: 28 } }, u, datos);
  t('febrero entero de baja: sin prorrata ni base', r.baseCot === 0, JSON.stringify([r.baseCot, r.bruto, r.neto]));
}

t('fin de semana = sábado', nom('cuánto cobro por una hora extra el fin de semana') === nom('cuánto cobro por una hora extra el sábado'));
t('nómina y paga: el mes entero', /brutos/.test(nom('cuánto cobro de nómina y paga extra en marzo')) && /Salario/.test(nom('cuánto cobro de nómina y paga extra en marzo')), nom('cuánto cobro de nómina y paga extra en marzo'));
t('mes próximo y mes siguiente', AG.mesPreguntado(' cuanto cobro el mes proximo ', new Date(2027, 1, 10), [2027]) === '2027-03' && AG.mesPreguntado(' el mes siguiente ', new Date(2027, 1, 10), [2027]) === '2027-03');
t('un año sin mes no da otro periodo', /dime de qué mes/.test(nom('cuánto cobro en 2026')), nom('cuánto cobro en 2026'));

t('«de extra» es la paga', AG.nomina('cuánto cobro de extra en marzo', ctx()).texto === AG.nomina('cuánto cobro de paga extra en marzo', ctx()).texto, nom('cuánto cobro de extra en marzo'));
t('hora extra en bruto el domingo', /Tu hora extra/.test(nom('cuánto cobro por una hora extra en bruto el domingo')), nom('cuánto cobro por una hora extra en bruto el domingo'));
t('«cobré en diciembre» es el pasado', AG.mesPreguntado(' cuanto cobre en diciembre ', new Date(2027, 0, 10), [2027]) === '2026-12' && AG.mesPreguntado(' cuanto cobro en diciembre ', new Date(2027, 0, 10), [2027]) === '2027-12');
{
  const V = await import('../js/vista-nomina.js');
  localStorage.setItem('gsw2.bajas', JSON.stringify([{ id: 'b1', desde: '2027-02-27', hasta: '2027-03-05', tipo: 'comun' }]));
  localStorage.setItem('gsw2.horasExtra', JSON.stringify({ '2027-02-27': { horas: 5 } }));
  const p = { tipo: 'oficina', zona: 'Hornos' };
  const feb = V.calcularConContexto(p, '2027-02', u, datos), mar = V.calcularConContexto(p, '2027-03', u, datos);
  t('la base de la baja no cambia al cruzar de mes', feb.baseRegDia > 0 && feb.baseRegDia === mar.baseRegDia, JSON.stringify([feb.baseRegDia, mar.baseRegDia]));
  const O = await import('../js/oficina.js');
  t('sin horas extra en días de baja', !feb.lineas.some((x) => x.id === 'extras' || x.id === 'festivo'), JSON.stringify([O.horasExtra(), V.usoDelMes(p, '2027-02')]));
  t('la prueba de horas tiene datos', Object.keys(O.horasExtra()).length === 1);
}

t('«con la extra» es el mes entero', /brutos/.test(nom('cuánto cobro en marzo con la extra')) && /Salario/.test(nom('cuánto cobro en marzo con la extra')), nom('cuánto cobro en marzo con la extra'));
t('«el próximo enero» en noviembre es el del año siguiente', AG.mesPreguntado(' cuanto cobro el proximo enero ', new Date(2027, 10, 5), [2027]) === '2028-01');
t('hora extra neta: avisa que es en bruto', /en bruto/.test(nom('cuánto vale mi hora extra neta')), nom('cuánto vale mi hora extra neta'));
t('supuesto raro: no da precio', AG.nomina('cuánto cobro por noche si estoy en el paro', ctx()) === null);
for (const q of ['cuánto me pagan el plus tóxico', 'cuál es el precio de la hora de festivo', '¿Cuánto se paga la hora nocturna?']) t(`sigue dando precio: ${q}`, /€/.test(nom(q)), nom(q));
{
  const V = await import('../js/vista-nomina.js');
  const p = { tipo: 'oficina', zona: 'Hornos' };
  localStorage.setItem('gsw2.horasExtra', JSON.stringify({ '2027-02-03': { horas: 10 } }));
  localStorage.setItem('gsw2.bajas', JSON.stringify([{ id: 'b1', desde: '2027-02-27', hasta: '2027-03-05', tipo: 'comun' }]));
  const una = V.calcularConContexto(p, '2027-03', u, datos).baseRegDia;
  localStorage.setItem('gsw2.bajas', JSON.stringify([{ id: 'b1', desde: '2027-02-27', hasta: '2027-03-05', tipo: 'comun' }, { id: 'b2', desde: '2027-03-15', hasta: '2027-03-17', tipo: 'comun' }]));
  const feb = V.calcularConContexto(p, '2027-02', u, datos);
  const r = V.calcularConContexto(p, '2027-03', u, datos);
  const cobra = r.lineas.filter((x) => x.id === 'it' || x.id === 'itc').reduce((v, x) => v + x.importe, 0);
  const de2 = Math.round(feb.baseCot / 30 * 100) / 100, unit = (br) => Math.round(br * 60) / 100;
  t('cada baja con su base', Math.abs(cobra - (5 * unit(una) + 3 * unit(de2))) < 0.011 && de2 !== una, JSON.stringify([una, de2, cobra]));
}

t('sin decir mes, el precio es el de hoy', nom('cuánto vale mi hora extra') === nom('cuánto vale mi hora extra este mes'), nom('cuánto vale mi hora extra') + ' | ' + nom('cuánto vale mi hora extra este mes'));
t('domingo de noche: los dos pluses', /se suman/.test(nom('cuánto cobro un domingo de noche')) && /9,76/.test(nom('cuánto cobro un domingo de noche')) && /4,46/.test(nom('cuánto cobro un domingo de noche')), nom('cuánto cobro un domingo de noche'));
t('«mi extra» es la paga', AG.nomina('cuánto cobro de mi extra en julio', ctx()).texto === AG.nomina('cuánto cobro de paga extra en julio', ctx()).texto, nom('cuánto cobro de mi extra en julio'));

t('año sin mes en un precio: pide el mes', /dime de qué mes/.test(nom('cuánto vale mi hora extra en 2026')), nom('cuánto vale mi hora extra en 2026'));
t('noche o festivo: los dos por separado', /35,68/.test(nom('cuánto cobro de noche o en festivo')) && /78,08/.test(nom('cuánto cobro de noche o en festivo')), nom('cuánto cobro de noche o en festivo'));
{
  const conAnt = X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 18, categoria: 'Oficial 1', antiguedad: '2017-07-05', tpp: 0 }] });
  const cero = X.calcularMes('2027-02', { tipo: 'eventual', trabajados: 0, noches: 0, festivos: 0 }, conAnt, datos);
  const diez = X.calcularMes('2027-02', { tipo: 'eventual', trabajados: 10, noches: 0, festivos: 0 }, conAnt, datos);
  t('eventual: antigüedad por horas trabajadas', !cero.lineas.some((x) => x.id === 'antiguedad') && Math.abs(diez.lineas.find((x) => x.id === 'antiguedad').importe - 0.39 * 80) < 0.01);
}

t('«cobraré en enero» en diciembre es el siguiente', AG.mesPreguntado(' cuanto cobrare en enero ', new Date(2027, 11, 5), [2027]) === '2028-01' && AG.mesPreguntado(' cuanto voy a cobrar en marzo ', new Date(2026, 11, 26), [2027]) === '2027-03');
t('«las extras»: pide aclarar', /horas extra o a las pagas/.test(nom('cuánto me pagan las extras')), nom('cuánto me pagan las extras'));
t('dos meses: que elija uno', /dime de qué mes/.test(nom('cuánto cobro en marzo y abril')), nom('cuánto cobro en marzo y abril'));

t('«¿cuánto cobré?» sin mes: que diga cuál', /dime de qué mes/.test(nom('cuánto cobré')), nom('cuánto cobré'));

{
  const alta = X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 18, categoria: 'Oficial 1', antiguedad: '2027-04-16', tpp: 0 }] });
  const r = X.calcularMes('2027-04', { tipo: 'relevos', trabajados: 20, noches: 0, festivos: 0 }, alta, datos);
  t('entrada a mitad de mes: aviso claro', /no reparte por fecha de entrada/.test(r.avisos[0] || ''), r.avisos[0]);
}

t('«marzo pasado» en marzo es el año anterior', AG.mesPreguntado(' cuanto cobre en marzo pasado ', new Date(2027, 2, 20), [2027]) === '2026-03');
t('siguiente paga en febrero es marzo; en abril, julio', AG.mesPreguntado(' cuanto cobro en la siguiente paga extra ', new Date(2027, 1, 10), [2027]) === '2027-03' && AG.mesPreguntado(' mi proxima paga ', new Date(2027, 3, 10), [2027]) === '2027-07' && /julio de 2027/i.test(nom('cuánto cobro en la próxima paga extra', { ref: new Date(2027, 3, 10) })), nom('cuánto cobro en la próxima paga extra', { ref: new Date(2027, 3, 10) }));
{
  const r = AG.contactos('teléfono de mantenimiento eléctrico', [{ nombre: 'Mantenimiento mecánico', numero: '9140' }]);
  t('contacto parecido: lo avisa', /Lo más parecido/.test(r.texto), r.texto);
  const x = X.calcularMes('2027-02', { tipo: 'oficina', trabajados: 20, diasTpp: 20, noches: 0, festivos: 0, horasExtra: 5 }, X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 18, categoria: 'Oficial 1', antiguedad: '2017-07-05', tpp: 3 }] }), datos);
  const p3 = datos.tablas[0].tpp.find((y) => y.puntos === 3).euros_hora;
  t('TPP también en horas extra', Math.abs(x.lineas.find((y) => y.id === 'tpp').importe - (165 * p3)) < 0.011);
}

t('«paga extra que viene» en abril es julio', AG.mesPreguntado(' cuanto cobro en la paga extra que viene ', new Date(2027, 3, 10), [2027]) === '2027-07' && AG.mesPreguntado(' la paga siguiente ', new Date(2027, 3, 10), [2027]) === '2027-07');
{
  const u3 = X.limpiarUsuario({ params: [{ desde: '2026-01', escalon: 18, categoria: 'Oficial 1', antiguedad: '2017-07-05', tpp: 3 }] });
  const r = nom('cuánto cobro por una hora extra', { usuario: u3 });
  t('hora extra con TPP', /35,02 €/.test(r), r);
  const C = await import('../js/copia.js'), CO = await import('../js/contactos.js');
  localStorage.setItem('gsw2.contactos', JSON.stringify([{ id: 'c1', nombre: 'Taller', numero: '9150' }]));
  C.aplicarCopia({ datos: { notas: [], economico: X.limpiarUsuario(null), contactos: [{ id: 'z1', nombre: 'Taller', numero: '9150', nota: 'turno de noche' }] } });
  t('la nota del contacto no se pierde al restaurar', CO.propios().length === 1 && CO.propios()[0].nota === 'turno de noche', JSON.stringify(CO.propios()));
}

{
  const V = await import('../js/vista-nomina.js');
  localStorage.removeItem('gsw2.bajas');
  localStorage.removeItem('gsw2.cambios');
  const v = [...Array(12).keys()].map((i) => V.calcularConContexto({ tipo: 'relevos', relevo: 'A', zona: 'Hornos' }, `2027-${String(i + 1).padStart(2, '0')}`, u, datos).lineas.find((x) => x.id === 'vacaciones')).find(Boolean);
  t('plus de vacaciones 2027 según el art. 26 (12 festivos entre semana)', !v || /2,55 h de festivo/.test(v.texto), v?.texto);
  t('hay día de vacaciones en la prueba', !!v);
}

t('plus: avisa del mínimo de una hora', /más de 1 hora/.test(nom('cuánto cobro si hago una hora de noche') || nom('cuánto vale la hora de domingo')), nom('cuánto vale la hora de domingo'));
t('«en total con la próxima paga» es el mes entero', /Salario/.test(nom('cuánto cobro en total con la próxima paga extra', { ref: new Date(2027, 2, 10) })), nom('cuánto cobro en total con la próxima paga extra', { ref: new Date(2027, 2, 10) }));
t('«cuánto cobré en la última paga» responde', !/dime de qué mes/.test(nom('cuánto cobré en la última paga extra', { ref: new Date(2027, 7, 10) })), nom('cuánto cobré en la última paga extra', { ref: new Date(2027, 7, 10) }));

t('«total de paga extra» es solo la paga', /Paga extra: [\d.,]+ € brutos\. Resto/.test(nom('cuánto cobro en total de paga extra en julio')), nom('cuánto cobro en total de paga extra en julio'));
{
  const V = await import('../js/vista-nomina.js');
  localStorage.setItem('gsw2.jornadas', JSON.stringify([{ id: 'j1', fecha: '2026-12-20', turno: 'M' }, { id: 'j2', fecha: '2026-12-20', turno: 'T' }]));
  const E = await import('../js/eventual.js');
  const uso = V.usoDelMes({ tipo: 'eventual' }, '2026-12');
  t('dos turnos un domingo: un solo plus', E.jornadas().length === 2 && uso.festivos === 1, JSON.stringify([E.jornadas().length, uso.festivos]));
}

t('«la paga de marzo» y «cuál es mi sueldo» tienen respuesta', /Paga extra: 2870,92 €/.test(nom('cuánto es la paga de marzo')) && /brutos/.test(nom('cuál es mi sueldo')) && /brutos/.test(nom('cuánto cobro al mes')), nom('cuánto es la paga de marzo'));

t('PDF con dos meses: no se mezclan importes', (() => { const r = N.analizarTexto('Liquidación: 01.03.26 a 31.03.26\nFijo mes sueldo 30,00 93,66 2.809,79\nLiquidación: 01.04.26 a 30.04.26\nFijo mes sueldo 30,00 93,66 2.809,79'); return r.ym === null && r.varios && !r.sueldo; })());
t('«este diciembre» es el de este año', AG.mesPreguntado(' cuanto cobro este diciembre ', new Date(2026, 11, 27), [2027]) === '2026-12');

t('«menos la extra» enseña lo que queda sin ella', /sin la paga\): [\d.,]+ €/.test(nom('cuánto cobro en marzo menos la extra')), nom('cuánto cobro en marzo menos la extra'));
t('«la última paga de diciembre» es pasada', AG.mesPreguntado(' cuanto cobro en la ultima paga de diciembre ', new Date(2027, 2, 10), [2027]) === '2026-12');

t('última paga de marzo antes del día 15 es la del año anterior', AG.mesPreguntado(' cuanto cobre en la ultima paga de marzo ', new Date(2027, 2, 5), [2027]) === '2026-03');
t('«de más» pide aclaración', !/€/.test(nom('cuánto cobro de más en marzo')), nom('cuánto cobro de más en marzo'));
t('«más o menos» sigue respondiendo', /€/.test(nom('cuánto cobro más o menos en marzo')));

t('«cobré la paga de marzo» el 5 de marzo es la del año anterior', AG.mesPreguntado(' cuanto cobre en la paga de marzo ', new Date(2027, 2, 5), [2027]) === '2026-03' && AG.mesPreguntado(' cuanto cobro en la proxima paga de marzo ', new Date(2027, 2, 5), [2027]) === '2027-03');
t('«de menos» pide aclaración', !/€/.test(nom('cuánto cobro de menos en marzo')), nom('cuánto cobro de menos en marzo'));

t('«de extra en mi nómina» es la paga', /Paga extra: 2870,92 €/.test(nom('cuánto cobro de extra en mi nómina de marzo')), nom('cuánto cobro de extra en mi nómina de marzo'));
{
  const V = await import('../js/vista-nomina.js'), P = await import('../js/personal.js');
  localStorage.removeItem('gsw2.bajas'); localStorage.removeItem('gsw2.cambios');
  const p = { tipo: 'relevos', relevo: 'A', zona: 'Hornos' };
  let vac = 0; for (let m = 1; m <= 12; m++) vac += V.usoDelMes(p, `2027-${String(m).padStart(2, '0')}`).vacaciones;
  t('al año se pagan unas 25 jornadas de vacaciones', Math.abs(vac - 25) <= 2, vac);
  localStorage.setItem('gsw2.bajas', JSON.stringify([{ id: 'bv1', desde: '2027-01-01', hasta: '2027-12-31', tipo: 'comun' }]));
  let b = 0; for (let m = 1; m <= 12; m++) { const x = V.usoDelMes(p, `2027-${String(m).padStart(2, '0')}`); b += x.vacaciones; }
  t('de baja no hay vacaciones pagadas', b === 0);
  localStorage.removeItem('gsw2.bajas');
}

t('paga y nómina en cualquier orden', nom('cuánto cobro de paga extra y nómina en marzo') === nom('cuánto cobro de nómina y paga extra en marzo') && /Salario/.test(nom('cuánto cobro de paga extra y nómina en marzo')), nom('cuánto cobro de paga extra y nómina en marzo'));
t('buscar teléfono con guiones', C.buscar('91-50', [{ nombre: 'Taller', numero: '9150' }]).length === 1);
{
  const V = await import('../js/vista-nomina.js');
  localStorage.removeItem('gsw2.bajas'); localStorage.removeItem('gsw2.cambios');
  for (const relevo of ['A', 'B', 'C', 'D', 'E']) {
    let vac = 0; for (let m = 1; m <= 12; m++) vac += V.usoDelMes({ tipo: 'relevos', relevo }, `2027-${String(m).padStart(2, '0')}`).vacaciones;
    t(`relevo ${relevo}: 25 jornadas de vacaciones al año`, vac === 25, vac);
  }
}

t('paga en marzo y la nómina: el mes entero', /Salario/.test(nom('cuánto cobro de paga extra en marzo y la nómina')), nom('cuánto cobro de paga extra en marzo y la nómina'));
t('«sin la extra»: enseña lo que queda', /sin la paga\): [\d.,]+ €/.test(nom('cuánto cobro en marzo sin la extra')), nom('cuánto cobro en marzo sin la extra'));
{
  const V = await import('../js/vista-nomina.js');
  const p = { tipo: 'relevos', relevo: 'A', zona: 'Hornos' };
  localStorage.removeItem('gsw2.bajas'); localStorage.removeItem('gsw2.cambios');
  const dic0 = V.usoDelMes(p, '2027-12');
  localStorage.setItem('gsw2.bajas', JSON.stringify([{ id: 'b06', desde: '2027-04-06', hasta: '2027-04-06', tipo: 'comun' }]));
  const dic1 = V.usoDelMes(p, '2027-12');
  t('una baja en abril no descuenta nada en diciembre', dic1.bajas === dic0.bajas && dic1.vacaciones === dic0.vacaciones, JSON.stringify([dic0, dic1]));
  const br = (dia) => { localStorage.setItem('gsw2.bajas', JSON.stringify([{ id: 'b01', desde: dia, hasta: dia, tipo: 'comun' }])); return V.calcularConContexto(p, '2027-01', u, datos).baseRegDia; };
  t('la base estimada no baja porque la baja caiga en día trabajado', br('2027-01-01') === br('2027-01-03'), JSON.stringify([br('2027-01-01'), br('2027-01-03')]));
  localStorage.removeItem('gsw2.bajas');
}

t('«este mes de marzo» es marzo', AG.mesPreguntado(' cuanto cobro este mes de marzo ', new Date(2027, 1, 10), [2027]) === '2027-03');
t('este mes y el que viene: de uno en uno', !/€/.test(nom('cuánto cobro este mes y el que viene', { ref: new Date(2027, 1, 10) })), nom('cuánto cobro este mes y el que viene', { ref: new Date(2027, 1, 10) }));
{
  const V = await import('../js/vista-nomina.js'), P = await import('../js/personal.js');
  localStorage.removeItem('gsw2.cambios');
  const mal = [];
  for (const relevo of ['A', 'B', 'C', 'D', 'E']) for (let m = 0; m < 12; m++) {
    const fin = new Date(2027, m + 1, 0).getDate(), mm = String(m + 1).padStart(2, '0');
    localStorage.setItem('gsw2.bajas', JSON.stringify([{ id: 'bm1', desde: `2027-${mm}-01`, hasta: `2027-${mm}-${fin}`, tipo: 'comun' }]));
    const u1 = V.usoDelMes({ tipo: 'relevos', relevo }, `2027-${mm}`);
    if (u1.vacaciones !== 0) mal.push([relevo, mm, u1.vacaciones]);
  }
  t('un mes entero de baja no deja vacaciones pagadas', !mal.length, JSON.stringify(mal));
  localStorage.removeItem('gsw2.bajas');
}

t('en el día 15, «la última paga» en pasado es la de ese día', AG.mesPreguntado(' cuanto cobre en la ultima paga ', new Date(2027, 6, 15), [2027]) === '2027-07');
t('«este mes y en agosto»: de uno en uno', !/€/.test(nom('cuánto cobro este mes y en agosto', { ref: new Date(2027, 1, 10) })));

t('«qué IRPF tenía en marzo» es el marzo pasado', AG.mesPreguntado(' que irpf tenia en marzo ', new Date(2026, 11, 27), [2027]) === '2026-03');

t('«marzo del año pasado»', AG.mesPreguntado(' que irpf tenia en marzo del ano pasado ', new Date(2027, 5, 10), [2027]) === '2026-03' && AG.mesPreguntado(' en marzo del ano que viene ', new Date(2026, 5, 10), [2027]) === '2027-03');
t('«el año pasado» sin mes: pide el mes', /dime de qué mes/.test(nom('qué irpf tenía el año pasado')), nom('qué irpf tenía el año pasado'));
t('«el mes que viene y este mes»: de uno en uno', !/€/.test(nom('cuánto cobro el mes que viene y este mes', { ref: new Date(2027, 1, 10) })), nom('cuánto cobro el mes que viene y este mes', { ref: new Date(2027, 1, 10) }));

t('«paga de marzo pasado» el 23 de marzo es la del año anterior', AG.mesPreguntado(' cuanto cobre en la paga de marzo pasado ', new Date(2027, 2, 23), [2027]) === '2026-03');
for (const q of ['qué irpf tenía en la nómina anterior', 'cuánto cobro en mi próxima nómina']) t(`pide el mes: ${q}`, /dime de qué mes/.test(nom(q)), nom(q));
{
  const C = await import('../js/copia.js');
  X.guardarUsuario(u);
  C.aplicarCopia({ datos: { notas: [], contactos: [], economico: X.limpiarUsuario(null) } });
  t('copia sin datos de nómina guardados: sustituye', X.usuario().params.length === 0);
  X.guardarUsuario(u);
  C.aplicarCopia({ datos: { notas: [], contactos: [] } });
  t('copia antigua sin apartado de nómina: conserva', X.usuario().params.length === 1);
}

t('«tendré en enero» en diciembre es el enero que viene', AG.mesPreguntado(' cuantos quinquenios tendre en enero ', new Date(2027, 11, 10), [2027]) === '2028-01');
{
  let n = X.ponerDato(null, 'params', { desde: '2027-01', escalon: 18, tpp: 1 });
  n = X.ponerDato(n, 'params', { desde: '2027-03', escalon: 18, tpp: 1, tppHeredado: true });
  n = X.ponerDato(n, 'params', { desde: '2027-02', escalon: 18, tpp: 2 });
  t('la paga extra no fija los puntos TPP', X.vigente(n.params, '2027-03').tpp === 2 && X.vigente(n.params, '2027-01').tpp === 1);
}

{
  let n = X.ponerDato(null, 'params', { desde: '2027-01', escalon: 18, tpp: 1 });
  n = X.ponerDato(n, 'params', { desde: '2027-02', escalon: 18, tpp: 3 });
  n = X.ponerDato(n, 'params', { desde: '2027-03', escalon: 18, tpp: 3, tppHeredado: true });
  n.params = n.params.filter((x) => x.desde !== '2027-02');
  t('al borrar un cambio, los puntos copiados se recalculan', X.vigente(X.limpiarUsuario(n).params, '2027-03').tpp === 1);
}

t('«qué escalón tenía en 2026» pide el mes', /dime de qué mes/.test(nom('qué escalón tenía en 2026')), nom('qué escalón tenía en 2026'));

console.log(`${ok} correctas, ${ko} fallos`);
process.exit(ko ? 1 : 0);
