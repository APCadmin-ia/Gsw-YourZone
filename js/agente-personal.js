// Agente, parte personal: responde con los datos guardados en el móvil según el tipo de trabajador
// (días libres y salidas de relevos; vacaciones y horas extra de oficina; días trabajados del eventual)
// y resuelve dudas sobre cómo usar la app. Funciones puras: reciben los datos, no leen el móvil.
import * as D from './datos.js';
import * as O from './oficina.js';
import * as E from './eventual.js';
import { normalizar, extraerFechas, extraerRelevos, extraerTurno } from './agente.js';
import * as B from './bajas.js';
import { VACACIONES_OFICINA } from './config.js';
import { TIPOS, ZONAS } from './zonas.js';
import { relevoEn } from './usuario.js';

const has = (s, re) => re.test(s);
const num = (n) => String(n).replace('.', ',');
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const TURNO = { M: 'mañana', T: 'tarde', N: 'noche' };
const anioDe = (ref) => (D.ANIOS.includes(ref.getFullYear()) ? ref.getFullYear() : D.ANIOS[0]);
const plural = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;

/** Periodo pedido: un mes, el año o (por defecto) el mes actual */
function periodo(s, ref) {
  const f = extraerFechas(s, ref);
  const a = anioDe(ref);
  if (f?.mes || (f && f.desde.getDate() === 1 && f.hasta.getDate() === new Date(f.hasta.getFullYear(), f.hasta.getMonth() + 1, 0).getDate() && f.desde.getMonth() === f.hasta.getMonth()))
    return { anio: f.desde.getFullYear(), mes: f.desde.getMonth(), texto: `${D.MESES[f.desde.getMonth()]} de ${f.desde.getFullYear()}` };
  if (f && f.desde.getMonth() === 0 && f.desde.getDate() === 1 && f.hasta.getMonth() === 11 && f.hasta.getDate() === 31) return { anio: f.desde.getFullYear(), mes: null, texto: String(f.desde.getFullYear()) };
  if (has(s, / (este ano|en el ano|todo el ano|al ano|anual|en total|total) /)) return { anio: a, mes: null, texto: String(a) };
  const m = D.ANIOS.includes(ref.getFullYear()) ? ref.getMonth() : 0;
  return { anio: a, mes: m, texto: `${D.MESES[m]} de ${a}` };
}
const unDia = (s, ref) => { const f = extraerFechas(s, ref); return f && D.mismoDia(f.desde, f.hasta) ? f.desde : null; };

// ================= Bajas (relevos y oficina) =================
function bajas(s, p, datos, ref) {
  if (p.tipo === 'eventual') return null;
  if (!has(s, / (baja|bajas|de baja|incapacidad|enfermo|enferma|it) /)) return null;
  if (has(s, / (como|donde|puedo|se puede|quiero) /) && has(s, / (pongo|poner|anadir|apunto|apuntar|marcar|registrar|meto|empezar) /)) return null; // lo explica la FAQ
  const lista = datos.bajas || [];
  if (has(s, / (cobro|cobrar|pagan|pago|complemento|dinero|sueldo|salario|descuentan|descuento) /)) return null; // lo contesta el convenio
  if (has(s, / (preaviso|voluntaria|dimision|dimitir|despido|permiso) /)) return null;
  const per = periodo(s + ' en el ano ', ref);
  const lab = p.tipo === 'relevos' ? (d) => D.trabaja(D.turno(relevoEn(p, D.iso(d)), d)) : (d) => O.laborable(d);
  const r = B.resumenBajas(per.anio, lab, lista, ref);
  if (!r.dias) return { texto: `No tienes bajas apuntadas en ${per.anio}. Puedes añadirlas en Calendario > Mis bajas.` };
  const nombres = r.bajas.map((b) => `• ${B.periodoTexto(b)} · ${B.TIPOS_BAJA[b.tipo].corto}`).join('\n');
  return { texto: `En ${per.anio} llevas ${plural(r.dias, 'día', 'días')} de baja, que son ${plural(r.jornadas, 'jornada', 'jornadas')} de trabajo (unas ${num(r.horas)} horas).\n\n${nombres}\n\nEs un apunte personal; lo que vale es el parte oficial. Sobre el complemento de la baja, pregúntame «complemento de baja del convenio».` };
}

// ================= Relevos =================
function relevos(s, p, datos, ref) {
  const anio = anioDe(ref);
  const cambios = datos.cambios || {};
  if (/ (quedan|queda|exceso|me faltan|cuantos dias libres tengo|dias de exceso) /.test(s) && !/ (salida|salidas) /.test(s)) {
    const total = D.diasLibres(relevoEn(p, `${anio}-12-31`), anio) ?? 0;
    const lista = Object.entries(cambios).filter(([k, c]) => c.relevo === relevoEn(p, k) && (c.tipo === 'libre' || c.tipo === 'medio') && k.startsWith(String(anio))).sort(([a], [b]) => a.localeCompare(b));
    const usados = lista.reduce((t, [, c]) => t + (c.tipo === 'libre' ? 1 : 0.5), 0);
    return { texto: `Te quedan ${num(Math.max(0, total - usados))} de ${num(total)} días libres por exceso de jornada en ${anio} (relevo ${p.relevo}).` + (lista.length ? '\n\nYa marcados:\n' + lista.map(([k, c]) => `• ${D.fechaLarga(D.deIso(k))}${c.tipo === 'medio' ? ' (medio día)' : ''}`).join('\n') : '\n\nMárcalos tocando el día en el calendario.') };
  }
  if (/ (salida|salidas) /.test(s) && / (cuantas|llevo|tengo|quedan|me quedan|cuales|mis) /.test(s)) {
    const per = periodo(s, ref);
    const m = per.mes ?? (D.ANIOS.includes(ref.getFullYear()) ? ref.getMonth() : 0);
    const pref = `${per.anio}-${String(m + 1).padStart(2, '0')}`;
    const n = Object.entries(cambios).filter(([k, c]) => c.relevo === relevoEn(p, k) && c.tipo === 'salida' && k.startsWith(pref)).length;
    return { texto: `En ${D.MESES[m]} llevas ${n} de 2 salidas.` };
  }
  return null;
}

// ================= Horario de oficina =================
function oficina(s, p, datos, ref, original) {
  const vac = datos.vacaciones || [];
  const horas = datos.horas || {};
  const conRelevo = extraerRelevos(original, s).length > 0;
  if (conRelevo) return null;
  // Horas extra
  if (has(s, / (horas? extras?|extras|horas de mas) /)) {
    const per = periodo(s, ref);
    const r = O.horasPeriodo(per.anio, per.mes, horas);
    if (!r.dias.length) return { texto: `No tienes horas extra apuntadas en ${per.texto}. Para apuntarlas, toca el día en el calendario o usa «Horas extra».` };
    return { texto: `En ${per.texto} llevas ${plural(r.total, 'hora extra', 'horas extra')}:\n` + r.dias.slice(0, 31).map((x) => `• ${D.fechaLarga(x.fecha)}: ${O.fmtHoras(x.horas)}${x.nota ? ' (' + x.nota + ')' : ''}`).join('\n') };
  }
  // Vacaciones
  if (has(s, / (vacaciones|vacas) /)) {
    const per = periodo(s, ref);
    const anio = per.anio;
    const r = O.resumenVacaciones(anio, vac, datos.bajas || []);
    const lista = r.bloques.map((b) => `• ${D.rangoTexto(b)} (${plural(b.n, 'día', 'días')})`).join('\n');
    return { texto: `Te quedan ${r.quedan} de ${r.total} días laborables de vacaciones en ${anio} (has elegido ${r.usados}).${r.enBaja ? ` ${r.enBaja} de tus días elegidos coinciden con una baja y no se descuentan.` : ''}` + (lista ? `\n\nTus vacaciones:\n${lista}` : '\n\nAún no has elegido ninguna. Puedes añadirlas en Calendario > Añadir vacaciones.') };
  }
  // Horario
  if (has(s, / (a que hora|que hora|horario|entro|salgo|hora de entrada|hora de salida) /)) {
    const d0 = unDia(s, ref) || ref, hd = O.horarioDia(d0, p), cuando = unDia(s, ref) ? `El ${D.fechaLarga(d0)}` : 'Hoy';
    const bj0 = O.laborable(d0) && B.enBaja(d0, datos.bajas || [], ref);
    const hoy = bj0 ? `${cuando} estás de baja (${B.periodoTexto(bj0)}).` : O.laborable(d0) && vac.includes(D.iso(d0)) ? `${cuando} estás de vacaciones.`
      : O.laborable(d0) ? `${cuando} tu horario es de ${hd.texto}.` : `${cuando} no trabajas (fin de semana o festivo).`;
    return { texto: `${hoy}\n\nHorario ${O.HORARIOS_NOMBRE[hd.grupo].toLowerCase()}: de lunes a viernes, de ${O.horarioResumen(p)}; en verano jornada continua (se aplica solo según la fecha). ${hd.nota}\n\nPuedes cambiarlo en Ajustes > Mi perfil > Horario de oficina.` };
  }
  // ¿Trabajo / libro tal día?
  const d = unDia(s, ref);
  if (d && has(s, / (trabajo|tengo|libro|me toca|curro|hago|estoy|voy) /) && !has(s, / (relevo|relevos|quien|quienes) /)) {
    const k = D.iso(d), hx = horas[k];
    const extra = hx ? ` Tienes apuntadas ${O.fmtHoras(hx.horas)} extra.` : '';
    const bj = B.enBaja(d, datos.bajas || [], ref);
    if (bj && O.laborable(d)) return { texto: `El ${D.fechaLarga(d)} estás de baja (${B.periodoTexto(bj)}).${extra}` };
    if (vac.includes(k)) return { texto: `El ${D.fechaLarga(d)} estás de vacaciones.${extra}` };
    if (O.laborable(d)) return { texto: `El ${D.fechaLarga(d)} trabajas, de ${O.horarioDia(d, p).texto}.${extra}` };
    const f = D.festivo(d);
    return { texto: `El ${D.fechaLarga(d)} libras: es ${f ? D.TIPO_FESTIVO[f].toLowerCase() : 'fin de semana'}.${extra}` };
  }
  // ¿Cuántos días trabajo en un mes?
  if (has(s, / (cuantos|cuantas|numero de) /) && has(s, / (dias|laborables|trabajo|trabajados) /) && !has(s, / (noches|festivos|libres) /)) {
    const per = periodo(s, ref);
    if (per.mes === null) {
      let lab = 0, tr = 0;
      for (let m = 0; m < 12; m++) { const x = O.resumenMesOficina(per.anio, m, vac, horas, datos.bajas || []); lab += x.laborables; tr += x.trabajo; }
      return { texto: `En ${per.anio} hay ${lab} días laborables; quitando tus vacaciones, trabajas ${tr}.` };
    }
    const x = O.resumenMesOficina(per.anio, per.mes, vac, horas, datos.bajas || []);
    return { texto: `En ${per.texto} hay ${x.laborables} días laborables. Quitando tus vacaciones (${x.vacaciones}), trabajas ${x.trabajo}.` };
  }
  return null;
}

// ================= Eventual =================
function eventual(s, p, datos, ref, original) {
  const lista = datos.jornadas || [];
  if (extraerRelevos(original, s).length) return null;
  const cuenta = has(s, / (cuantos|cuantas|numero de|total de|llevo|he hecho|he trabajado|hice|hecho|contador|resumen) /);
  const cosas = has(s, / (dias|dia|noches|noche|festivos|festivo|mananas|tardes|turnos|jornadas|trabajado|trabajados|pendientes) /);
  if (cuenta && cosas) {
    const per = periodo(s, ref);
    const c = E.contador(per.anio, per.mes, lista, ref);
    if (!c.total) return { texto: `No tienes días apuntados en ${per.texto}. Apúntalos con «Añadir día trabajado» en el calendario.` };
    const t = extraerTurno(s);
    let cab;
    if (has(s, / (festivos|festivo) /)) cab = `En ${per.texto} tienes ${plural(c.festivos, 'festivo', 'festivos')} (${c.festivosTrabajados} ya trabajados).`;
    else if (t === 'N') cab = `En ${per.texto} tienes ${plural(c.N, 'noche', 'noches')} (${c.nochesTrabajadas} ya trabajadas).`;
    else if (t === 'M') cab = `En ${per.texto} tienes ${plural(c.M, 'mañana', 'mañanas')}.`;
    else if (t === 'T') cab = `En ${per.texto} tienes ${plural(c.T, 'tarde', 'tardes')}.`;
    else cab = `En ${per.texto} tienes ${plural(c.total, 'día apuntado', 'días apuntados')}: ${c.trabajados} trabajados y ${c.pendientes} pendientes.`;
    return { texto: `${cab}\n\nMañanas ${c.M} · Tardes ${c.T} · Noches ${c.N}\nFestivos ${c.festivos} (sábados, domingos y festivos oficiales)` };
  }
  const d = unDia(s, ref);
  if (d && has(s, / (trabajo|tengo|me toca|curro|hago|voy|turno|apuntado) /) && !has(s, / (quien|quienes) /)) {
    const js = E.jornadasDia(d, lista).map((j) => E.detalle(j, ref));
    if (!js.length) return { texto: `No tienes nada apuntado el ${D.fechaLarga(d)}.` };
    return { texto: `El ${D.fechaLarga(d)} tienes apuntado:\n` + js.map((x) => `• Turno de ${TURNO[x.turno]}${x.relevos.length ? ' con el relevo ' + x.relevos.join(' y ') : ''}${x.festivo ? ' (festivo)' : ''} · ${x.estado}${x.puesto ? ' · ' + x.puesto : ''}`).join('\n'), items: js.map((x) => ({ etiqueta: `${x.relevo || '—'} · ${cap(TURNO[x.turno])}`, turno: x.turno })) };
  }
  if (has(s, / (cuando trabajo|cuando vuelvo|cuando me toca|proximo dia|proximos dias|proxima jornada|que dias trabajo|mis dias|pendientes|tengo que trabajar|cuando tengo que ir) /) || (has(s, / (proximo|proximos|siguiente) /) && has(s, / (dia|dias|turno|turnos) /) && !has(s, / (libre|libres|vacaciones) /))) {
    const ps = E.proximas(lista, ref, 8);
    if (!ps.length) return { texto: 'No tienes días pendientes apuntados. Cuando te asignen días, apúntalos con «Añadir día trabajado».' };
    return { texto: 'Tus próximos días:\n' + ps.map((x) => `• ${cap(D.fechaLarga(x.d))}: ${TURNO[x.turno]}${x.relevos.length ? ' (relevo ' + x.relevos.join(' y ') + ')' : ''}`).join('\n') };
  }
  return null;
}

// ================= Dudas sobre la app =================
const AJ = 'Ajustes > Mi perfil > Cambio de puesto';
const FAQ = [
  { re: / (cambiar|cambio|cambiarme|paso|pasar|me cambio) (de )?(relevo) /, texto: () => `Ve a ${AJ} > Cambiar de relevo y elige la letra. Tus datos se mantienen.` },
  { re: / (cambiar|cambio|cambiarme|paso|pasar|soy ahora|ahora soy) .*(tipo|perfil|eventual|oficina|relevos|fijo) /, texto: () => `Ve a ${AJ} > Cambiar tipo de trabajador. Antes de cambiar puedes descargar tus datos en Excel; al cambiar empiezas de cero (las notas se conservan).` },
  { re: / (cambiar|cambio|cambiarme|paso|pasar) .*(zona|puesto|seccion) /, texto: () => `Ve a ${AJ} > Cambiar de puesto o zona. Si eres eventual, el puesto se pone en cada día que apuntas.` },
  { re: / (zonas|que zona|cual es mi zona|mi zona) /, texto: (p) => `Zonas de la fábrica: ${ZONAS.join(', ')}.${p ? ` La tuya es ${p.zona}.` : ''}` },
  { re: / (descargar|exportar|guardar|bajar|copia|excel|copia de seguridad) .*(datos|excel|copia|informacion)?/, solo: / (excel|copia|descargar mis datos|exportar|guardar mis datos|copia de seguridad) /, texto: () => 'En Ajustes > Mis datos > Descargar Excel. Se descarga un archivo con tu perfil y tus días. Para recuperarlo, usa «Cargar datos» en el mismo sitio.' },
  { re: / (cargar|recuperar|restaurar|importar|subir) .*(datos|copia|excel)/, texto: () => 'En Ajustes > Mis datos > Cargar datos, elige el Excel que descargaste de la app. Antes de cargar te dice qué contiene.' },
  { re: / (instalar|instalo|instalarla|pantalla de inicio|icono) /, texto: () => 'En Ajustes > Aplicación > Instalar. En iPhone se hace desde Safari: Compartir > Añadir a pantalla de inicio.' },
  { re: / (oscuro|tema|modo noche|claro|colores) /, texto: () => 'En Ajustes > Apariencia > Tema: automático, claro u oscuro.' },
  { re: / (letra|texto mas grande|tamano|grande|pequeno|zoom) /, texto: () => 'En Ajustes > Apariencia > Tamaño del texto: pequeño, mediano o grande.' },
  { re: / (nota|notas|recordatorio|recordatorios|apunte|avisame|aviso) /, texto: () => 'En Calendario > Mis notas, o tocando un día. Si la nota tiene fecha, te avisamos al abrir la app el día antes y ese mismo día.' },
  { re: / (nomina|nominas) /, texto: () => 'En Documentación > Mis nóminas subes el PDF: se guarda solo en tu móvil, se lee solo y se compara con las tablas. En Mi nómina ves la previsión de cada mes.' },
  { re: / (documentacion|documento|documentos|pdf) /, texto: () => 'En Documentación tienes el calendario oficial, el convenio colectivo y tus nóminas.' },
  { re: / (vista|lista|cuadricula) .*(calendario)?/, solo: / (vista lista|en lista|como lista|cuadricula) /, texto: () => 'En Calendario, arriba, puedes cambiar entre «Calendario» (cuadrícula) y «Lista».' },
  { re: / (sin conexion|sin internet|offline|sin datos|sin cobertura) /, texto: () => 'Sí: la app funciona sin conexión. El calendario, tus días y el agente están guardados en el móvil.' },
  { re: / (actualizar|actualizacion|version nueva|nueva version) /, texto: () => 'La app se actualiza sola. Si quieres comprobarlo, Ajustes > Aplicación > Buscar actualizaciones.' },
  { re: / (error|fallo|falla|reportar) |(sugerencia|sugerencias|mejora|mejorar) .*(app|aplicacion) /, texto: () => 'Para fallos o ideas sobre la app, ve a Ajustes > «Errores y mejoras de la app», escribe y pulsa Enviar.' },
  { re: / (sugerencia|sugerencias|sugerir|proponer|propongo|propuesta|mejora|mejorar|quejarme) /, texto: () => 'En el menú, «Sugerencias de mejora» > «Crear sugerencia». Elige el tipo, pon título, situación actual y tu propuesta, y si quieres fotos. El envío se activará en una próxima actualización; de momento quedan como borrador en «Mis sugerencias».' },
  { re: / (tutorial|ayuda de la seccion|interrogacion|explicacion|como funciona la app|como se usa) /, texto: () => 'Toca el botón «?» arriba a la derecha y te explicamos la sección en la que estés.' },
  { re: / (quien ve|quien puede ver|privad|mis datos se|donde se guardan|se guardan) /, texto: () => 'Tus días, vacaciones, horas, notas, contactos y nóminas se guardan solo en este móvil. Se envían tu nombre, tipo de trabajador, zona y fecha de uso, para saber quién usa la app; las sugerencias de mejora que envíes (con sus fotos, tu relevo y tu puesto) y los avisos sobre la app que escribas. Si el agente no entiende una pregunta, solo se envía si pulsas el botón para mejorarlo.' },
  { re: / (reiniciar|borrar todo|empezar de cero|resetear) /, texto: () => 'Si quieres cambiar de tipo de trabajador y empezar de cero, ve a Ajustes > Mi perfil > Cambio de puesto. Para borrar todo, desinstala la app o borra los datos del navegador.' },
  // Por perfil
  { tipo: 'eventual', re: / (apunto|apuntar|anadir|anado|añadir|marco|marcar|meto|meter|registro|registrar) .*(dia|dias|turno|jornada|trabajado|asignado)/, texto: () => 'Pulsa «Añadir día trabajado» en el calendario (o toca el día). Elige la fecha (puedes añadir varias), el turno, la zona y el puesto que cubres. El escalón, el relevo, la noche y el festivo se ponen solos; los puntos TPP se recuerdan por puesto.' },
  { tipo: 'eventual', re: / (cambiar|cambio|editar|modificar|borrar|quitar) .*(dia|turno|jornada)/, texto: () => 'Toca el día en el calendario (o en Próximos días) y pulsa el lápiz: puedes cambiar fecha, turno, puesto, escalón, TPP y horas, o borrarlo.' },
  { tipo: 'eventual', re: / (escalon|antiguedad|quinquenio|contrato|contratos|tramo) /, texto: () => 'De nuevo ingreso cobras el escalón 6; desde el 7º mes el 9; desde el 13º el 12; desde el 19º uno menos que el puesto (mínimo 12) y con más de 24 meses el del puesto (art. 24). Se pasa de tramo por 6 meses de contrato o 120 días trabajados. Apunta tus contratos en Mi nómina > Mis contratos.' },
  { tipo: 'eventual', re: / (pendiente|trabajado|rayas|discontinuo|relleno) /, texto: () => 'Un día pasado cuenta como trabajado (relleno). Hoy y los días que vienen están pendientes (borde de rayas). Cambia solo con la fecha.' },
  { tipo: 'oficina', re: / (pongo|poner|anadir|añadir|marco|marcar|cojo|coger|pedir|apunto|apuntar) .*(vacaciones)/, texto: () => `Pulsa «Añadir vacaciones» en el calendario y elige un día o un periodo. Tienes ${VACACIONES_OFICINA.dias} días ${VACACIONES_OFICINA.computo} al año (convenio, art. 33); los fines de semana y festivos no se descuentan.` },
  { tipo: 'oficina', re: / (pongo|poner|anadir|añadir|marco|marcar|apunto|apuntar|meto) .*(horas|extra)/, texto: () => 'Pulsa «Horas extra» en el calendario, o toca el día. Elige las horas (enteras o medias) y, si quieres, añade una nota.' },
  { tipo: 'relevos', re: / (marco|marcar|pongo|poner|pedir|cojo|coger|apunto) .*(libre|salida|cambio|medio)/, texto: () => 'Toca el día en el calendario y elige: día libre, medio día libre, salida o cambio de turno.' },
  { tipo: 'relevos', re: / (pongo|poner|anadir|añadir|marco|marcar|apunto|apuntar|registro|registrar|meto|empiezo) .*(baja)/, texto: () => 'En Calendario > Mis bajas > Añadir baja (o toca un día y «Empezar una baja»). Pon el inicio y el fin, o marca «Sigue de baja» hasta que tengas el alta. Esos días no cuentan como trabajados.' },
  { tipo: 'oficina', re: / (pongo|poner|anadir|añadir|marco|marcar|apunto|apuntar|registro|registrar|meto|empiezo) .*(baja)/, texto: () => 'En Calendario > Mis bajas > Añadir baja (o toca un día y «Empezar una baja»). Pon el inicio y el fin, o marca «Sigue de baja» hasta que tengas el alta. Esos días no cuentan como trabajados ni gastan vacaciones.' },
  { tipo: 'relevos', re: / (que es una salida|salida que es|que son las salidas) /, texto: () => 'Una salida es media jornada en cualquier turno. Puedes hacer hasta 2 al mes y no cuenta como día libre.' },
];
const PREGUNTA_APP = / (como|donde|puedo|se puede|quiero|para que|que es|que significa|sirve) /;

export function ayudaApp(s, p) {
  for (const f of FAQ) {
    if (f.tipo && f.tipo !== p?.tipo) continue;
    if (f.re.test(s) && (!f.solo || f.solo.test(s))) return { texto: f.texto(p) };
  }
  return null;
}

export const SUGERENCIAS_PERFIL = {
  relevos: ['¿Qué turno tengo el viernes?', '¿Cuántos días libres me quedan?', '¿Quién trabaja de noche el 15 de marzo?', '¿Cuándo son mis vacaciones?', '¿Cuántas noches y festivos trabajo en marzo?', '¿Cuántos días de baja llevo?', '¿Cuántos días me dan si muere mi padre?', '¿Cuánto preaviso tengo que dar para irme?'],
  oficina: ['¿Cuántas vacaciones me quedan?', '¿Cuántas horas extra llevo este mes?', '¿Trabajo el viernes?', '¿Qué turno tiene el relevo C el sábado?', '¿Qué festivos hay?', '¿A qué hora entro el viernes?', '¿Cuántos días de baja llevo este año?', '¿Cuántos días de permiso tengo por mi boda?'],
  eventual: ['¿Cuántos días he trabajado este mes?', '¿Cuántas noches llevo este año?', '¿Cuándo trabajo?', '¿Quién trabaja de noche el sábado?', '¿Cómo apunto un día?', '¿Qué festivos hay?'],
};

export function textoAyuda(p) {
  const t = p?.tipo || 'relevos';
  const comun = 'qué turno tiene cualquier relevo un día, quién trabaja de mañana, tarde o noche, festivos, vacaciones de los relevos tu nómina (cuánto cobrarás y el precio de cada plus), los números de Contactos y cómo usar la app';
  if (t === 'oficina') return `Puedo decirte tus vacaciones y las que te quedan, tus horas extra por mes, si trabajas un día concreto, y también ${comun}.`;
  if (t === 'eventual') return `Puedo contarte los días, noches y festivos que llevas (por mes o en el año), tus próximos días y lo que tienes apuntado un día, y también ${comun}.`;
  return `Puedo decirte tus turnos, libres, vacaciones, días libres por exceso y salidas, cuántas noches o festivos haces, cuándo libras a la vez que otro relevo, y también ${comun}.`;
}

/**
 * Respuesta personal o de ayuda de la app. Devuelve null si la pregunta es del calendario general.
 * datos = { cambios, vacaciones, horas, jornadas }
 */
export function responderPersonal(q, p, datos = {}, ref = D.hoy()) {
  if (!p) return null;
  const s = normalizar(q);
  if (has(s, / (ayuda|que puedes|que sabes|que haces|ejemplos|que te puedo preguntar) /) && !has(s, / (seccion|tutorial|interrogacion) /))
    return { texto: textoAyuda(p) + ' Prueba con:', sugerencias: SUGERENCIAS_PERFIL[p.tipo] };
  if (PREGUNTA_APP.test(s)) { const r = ayudaApp(s, p); if (r) return r; }
  const bj = bajas(s, p, datos, ref); if (bj) return bj;
  return p.tipo === 'oficina' ? oficina(s, p, datos, ref, q) : p.tipo === 'eventual' ? eventual(s, p, datos, ref, q) : relevos(s, p, datos, ref);
}

/** Último recurso antes de «no entendido»: dudas sobre la app aunque no empiecen por «cómo» */
export const ayudaFinal = (q, p) => ayudaApp(normalizar(q), p);

export { TIPOS };
