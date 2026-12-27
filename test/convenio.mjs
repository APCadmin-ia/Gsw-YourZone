// Pruebas de la versión 2.1: convenio (permisos, temas, búsqueda, artículos), bajas, horario de oficina y copia con bajas.
// Uso: node test/convenio.mjs
import { readFileSync } from 'node:fs';
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL('../' + u, import.meta.url))) });
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const D = await import('../js/datos.js');
await D.cargar();
const O = await import('../js/oficina.js');
const B = await import('../js/bajas.js');
const CV = await import('../js/convenio.js');
const C = await import('../js/copia.js');
const AP = await import('../js/agente-personal.js');
const P = await import('../js/personal.js');

let ok = 0, ko = 0;
const t = (nombre, cond, info = '') => { if (cond) ok++; else { ko++; console.log('✗', nombre, info); } };
const ref = new Date(2027, 2, 10);
const d = (s) => D.deIso(s);
const n = CV.sinTildes;
const txt = (r) => (r ? r.texto : '');

// ---------- Permisos (Anexo 5) ----------
t('permiso: fallece mi padre = 3', /3 días/.test(txt(CV.permisos(n('cuantos dias me dan si muere mi padre')))), txt(CV.permisos(n('cuantos dias me dan si muere mi padre'))));
t('permiso: fallece mi cónyuge = 8', /8 días/.test(txt(CV.permisos(n('si fallece mi mujer cuantos dias tengo')))));
t('permiso: mi boda = 18', /18 días/.test(txt(CV.permisos(n('cuantos dias me corresponden por mi boda')))));
t('permiso: hospitalización de hijo', /3/.test(txt(CV.permisos(n('mi hijo ingresado en el hospital con operacion cuantos dias')))));
t('permiso: operan sin hospitalización = 2 días', /accidente o enfermedad grave.*2 días/.test(txt(CV.permisos(n('operan a mi padre sin hospitalizacion cuantos dias me dan')))), txt(CV.permisos(n('operan a mi padre sin hospitalizacion cuantos dias me dan'))));
t('permiso no retribuido no es retribuido', CV.permisos(n('puedo pedir un permiso no retribuido por hospitalizacion grave de mi padre')) === null && /sin sueldo|no retribuido/.test(txt(CV.tema(n('puedo pedir un permiso no retribuido por hospitalizacion grave de mi padre')))));
t('permiso hospital: avisa del mínimo legal', /Estatuto de los Trabajadores/.test(txt(CV.permisos(n('mi padre hospitalizado con intervencion cuantos dias de permiso me corresponden')))));
t('permiso: pregunta ajena = null', CV.permisos(n('que turno tengo el viernes')) === null);

// ---------- Temas ----------
t('tema: vacaciones 25', /25 días laborables/.test(txt(CV.tema(n('cuantos dias de vacaciones da el convenio')))));
t('tema: preaviso', /15 días/.test(txt(CV.tema(n('cuanto preaviso tengo que dar para dejar la empresa')))));
t('tema: periodo de prueba', /1 mes/.test(txt(CV.tema(n('cual es el periodo de prueba')))));
t('tema: horas extra 75', /75 %/.test(txt(CV.tema(n('cuanto pagan las horas extra')))));
t('tema: cambio de turno', /conformidad por escrito/.test(txt(CV.tema(n('puedo cambiar de turno con un companero')))));
t('tema: fuente citada', /Fuente: Art\. 33/.test(txt(CV.tema(n('cuantos dias de vacaciones da el convenio')))));
t('tema: pausa de la jornada', /20 minutos/.test(txt(CV.tema(n('cuanto dura el descanso de la jornada')))));
t('tema: «días de descanso» va al calendario', CV.tema(n('que dias de descanso tengo en marzo')) === null && CV.tema(n('cuando descanso en marzo')) === null);
t('vista-bajas: días de una baja se pueden filtrar', [...D.dias(d('2027-03-01'), d('2027-03-05'))].filter((x) => x.getDay() > 0).length === 5);
t('tema: pregunta ajena = null', CV.tema(n('quien trabaja de noche el 15 de marzo')) === null);

// ---------- Búsqueda y artículos ----------
const conv = JSON.parse(readFileSync(new URL('../data/convenio.json', import.meta.url)));
CV._cargarDatos(conv);
t('convenio tiene fragmentos', conv.fragmentos.length > 200);
t('artículo 33 existe', /Art\. 33/.test(txt(CV.articulo(33))));
t('artículo 99 no existe', CV.articulo(99) === null || !/Art\. 99/.test(txt(CV.articulo(99))));
t('buscar: "ver el artículo 75"', /Art\. 75/.test(txt(await CV.buscar('Ver el artículo 75 del convenio'))));
t('buscar: preaviso → Art. 75', /Art\. 75/.test(txt(await CV.buscar('preaviso dejar la empresa'))));
t('buscar: periodo prueba → Art. 74', /Art\. 74/.test(txt(await CV.buscar('periodo de prueba contrato'))));
t('buscar: sin sentido = null', (await CV.buscar('qwerty zxcvb asdfg')) === null);
t('buscar: forzar sin resultado da respuesta', /No he encontrado/.test(txt(await CV.buscar('qwerty zxcvb asdfg', { forzar: true }))));
t('pideConvenio', CV.pideConvenio(n('que dice el convenio de las vacaciones')) && !CV.pideConvenio(n('turno del viernes')));

// ---------- Bajas ----------
let r = B.guardarBaja({ desde: '2027-03-01', hasta: '2027-03-12', tipo: 'comun' }, []);
t('baja guardada', r.ok && r.lista.length === 1);
let lista = r.lista;
t('baja: solape rechazado', !B.guardarBaja({ desde: '2027-03-10', hasta: '2027-03-20', tipo: 'comun' }, lista).ok);
t('baja: fin antes del inicio rechazado', !B.guardarBaja({ desde: '2027-03-10', hasta: '2027-03-01', tipo: 'comun' }, []).ok);
t('baja: fecha falsa rechazada', !B.guardarBaja({ desde: '2027-02-30', hasta: '', tipo: 'comun' }, []).ok);
t('baja: día dentro', !!B.enBaja(d('2027-03-05'), lista, ref));
t('baja: día fuera', !B.enBaja(d('2027-03-13'), lista, ref));
const abierta = B.guardarBaja({ desde: '2027-03-08', hasta: '', tipo: 'accidente' }, []).lista;
t('baja abierta cubre hasta hoy', !!B.enBaja(d('2027-03-10'), abierta, ref) && !B.enBaja(d('2027-03-11'), abierta, ref));
const res = B.resumenBajas(2027, O.laborable, lista, ref);
t('resumen: 12 días, 10 laborables, 80 h', res.dias === 12 && res.jornadas === 10 && res.horas === 80, JSON.stringify(res));
t('limpiarBajas descarta basura', B.limpiarBajas([{ desde: 'x' }, null, { desde: '2027-01-01', hasta: '2026-01-01' }, { desde: '2027-01-01', hasta: '', tipo: 'raro' }]).length === 1);
t('quitar baja', B.quitarBaja(lista[0].id, lista).length === 0);

// ---------- Vacaciones y bajas ----------
const vac = O.añadirVacaciones(d('2027-03-01'), d('2027-03-05'), []).lista;
t('vacaciones sin baja: 5 usados', O.resumenVacaciones(2027, vac, []).usados === 5);
t('vacaciones en baja no gastan', O.resumenVacaciones(2027, vac, lista).usados === 0 && O.resumenVacaciones(2027, vac, lista).enBaja === 5);
t('total 25', O.resumenVacaciones(2027, [], []).total === 25);
const mes = O.resumenMesOficina(2027, 2, vac, {}, lista);
t('mes oficina con baja', mes.baja === 10 && mes.trabajo + mes.vacaciones + mes.baja === mes.laborables, JSON.stringify(mes));
const sinBaja = P.resumenMes('A', 2027, 2, true, []);
const conBaja = P.resumenMes('A', 2027, 2, true, lista);
t('relevos: baja resta días trabajados', conBaja.baja > 0 && conBaja.trabajados < sinBaja.trabajados, JSON.stringify([sinBaja.trabajados, conBaja.trabajados, conBaja.baja]));

// ---------- Horario de oficina ----------
const fab = { tipo: 'oficina', zona: 'Mantenimiento' }, gen = { tipo: 'oficina', zona: 'Oficinas' };
t('grupo por zona', O.grupoHorario(fab) === 'fabrica' && O.grupoHorario(gen) === 'generales');
t('grupo manual', O.grupoHorario({ ...gen, horario: 'fabrica' }) === 'fabrica');
t('fábrica en marzo: partida', O.horarioDia(d('2027-03-09'), fab).texto === '8:00 a 13:30 y de 14:30 a 17:00', O.horarioDia(d('2027-03-09'), fab).texto);
t('fábrica en julio: continua 8-16', /8:00 a 16:00/.test(O.horarioDia(d('2027-07-14'), fab).texto) && O.horarioDia(d('2027-07-14'), fab).tipo === 'continua');
t('fábrica viernes de julio 8-14', /8:00 a 14:00/.test(O.horarioDia(d('2027-07-16'), fab).texto));
t('fábrica 14 mayo partida, 17 mayo continua', O.horarioDia(d('2027-05-14'), fab).tipo === 'partida' && O.horarioDia(d('2027-05-17'), fab).tipo === 'continua');
t('fábrica 1 octubre partida', O.horarioDia(d('2027-10-01'), fab).tipo === 'partida');
t('generales en agosto 8-15', /8:00 a 15:00/.test(O.horarioDia(d('2027-08-10'), gen).texto));
t('generales en julio 8-16', /8:00 a 16:00/.test(O.horarioDia(d('2027-07-14'), gen).texto));
t('generales en marzo 15:30-18', /15:30 a 18:00/.test(O.horarioDia(d('2027-03-09'), gen).texto));

// ---------- Agente personal ----------
const q = (s, p, datos = {}) => txt(AP.responderPersonal(s, p, datos, ref));
t('agente: horario fábrica', /8:00 a 13:30 y de 14:30 a 17:00/.test(q('a que hora entro', fab)));
t('agente: horario julio fábrica', /8:00 a 16:00/.test(q('a que hora entro el 14 de julio', fab)));
t('agente: bajas oficina', /12 días de baja/.test(q('cuantos dias de baja llevo', gen, { bajas: lista })), q('cuantos dias de baja llevo', gen, { bajas: lista }));
t('agente: sin bajas', /No tienes bajas/.test(q('cuantos dias de baja llevo', gen, { bajas: [] })));
t('agente: eventual no tiene bajas', !/de baja/.test(q('cuantos dias de baja llevo', { tipo: 'eventual', zona: 'Hornos' }, {})));
t('agente: de baja un día', /estás de baja/.test(q('trabajo el 5 de marzo', gen, { bajas: lista })), q('trabajo el 5 de marzo', gen, { bajas: lista }));
t('agente: preaviso no es "baja"', AP.responderPersonal('cuanto preaviso por baja voluntaria', gen, { bajas: lista }, ref) === null || !/días de baja/.test(q('cuanto preaviso por baja voluntaria', gen, { bajas: lista })));
t('agente: cómo apunto una baja', /Mis bajas/.test(q('como pongo una baja', gen)));

// ---------- Copia con bajas ----------
const perfil = { nombre: 'Luis Prueba', tipo: 'oficina', zona: 'Oficinas', relevo: null, puesto: '', horario: 'fabrica', historialZonas: [] };
const copia = C.validarCopia(JSON.parse(JSON.stringify({ app: 'gsw-yourzone', formato: 'copia-perfil', version: 1, perfil, datos: { notas: [], vacaciones: vac, horasExtra: {}, bajas: [...lista, { desde: 'mal' }] } })));
t('copia: perfil conserva horario', copia.perfil.horario === 'fabrica');
t('copia: bajas válidas', copia.datos.bajas.length === 1);
C.aplicarCopia(copia);
t('copia: bajas aplicadas', B.bajas().length === 1);
t('copia: resumen menciona bajas', /1 baja/.test(C.resumenCopia(copia)));
const antigua = C.validarCopia({ app: 'gsw-yourzone', formato: 'copia-perfil', version: 1, perfil, datos: { notas: [], vacaciones: [] } });
t('copia antigua sin bajas: no trae lista (las actuales se conservan)', antigua.datos.bajas === undefined);
C.aplicarCopia(antigua);
t('cargar una copia antigua no borra las bajas', B.bajas().length === 1);
C.borrarDatosTipo();
t('borrar datos borra bajas', B.bajas().length === 0);

console.log(`${ok}/${ok + ko} correctas`);
process.exit(ko ? 1 : 0);
