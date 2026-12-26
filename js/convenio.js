// Agente y convenio colectivo (IX Convenio de Global Steel Wire, S.A., 2024-2026, prorrogado).
// Sin IA: tres capas, de más a menos precisa.
//   1. Permisos retribuidos (Anexo 5): tabla por parentesco y causa.
//   2. TEMAS: respuestas cortas ya redactadas sobre las dudas más habituales, con su artículo.
//   3. Búsqueda: encuentra los fragmentos del convenio (data/convenio.json) que más se parecen a la pregunta y los
//      muestra tal cual, con su artículo. Si cambia el convenio: tools/extraer_convenio.py y revisar TEMAS y PERMISOS.
// Las funciones reciben el texto ya sin mayúsculas ni tildes (normalizar) y devuelven { texto, sugerencias? } o null.

const has = (s, re) => re.test(s);
export const sinTildes = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.;:"'()]/g, ' ').replace(/,/g, ' , ').replace(/\s+/g, ' ').trim();

// ================= 1. Permisos retribuidos (Anexo 5) =================
// Días de permiso por parentesco. null = no hay permiso. Orden de columnas: fallecimiento, hospitalización con intervención,
// hospitalización sin intervención, accidente o enfermedad grave / intervención sin hospitalización, boda del familiar.
const COL = ['fallecimiento', 'hospcon', 'hospsin', 'grave', 'boda'];
const PERMISOS = {
  conyuge: { nombre: 'cónyuge o pareja de hecho', v: ['8', 'hasta 4', 'hasta 4', '2', null] },
  hijo: { nombre: 'hijo o hija', v: ['8', 'hasta 3', 'hasta 3', '2', '1'] },
  hijopol: { nombre: 'hijo o hija político (yerno o nuera)', v: ['2', '2', '2', '2', null] },
  padre: { nombre: 'padre o madre', v: ['3', 'hasta 3', '2', '2', '1'] },
  padrepol: { nombre: 'padre o madre político (suegros)', v: ['2', '2', '2', '2', null] },
  hermano: { nombre: 'hermano o hermana', v: ['3', '2', '2', '2 si precisa reposo domiciliario', '1'] },
  hermanopol: { nombre: 'hermano o hermana político (cuñados)', v: ['2', '2', '2', '2 si precisa reposo domiciliario', '1'] },
  abuelo: { nombre: 'abuelo o abuela', v: ['2', '2', '2', '2 si precisa reposo domiciliario', null] },
  abuelopol: { nombre: 'abuelo o abuela político', v: ['2', '2', '2', '2 si precisa reposo domiciliario', null] },
  nieto: { nombre: 'nieto o nieta', v: ['2', '2', '2', '2 si precisa reposo domiciliario', null] },
  tio: { nombre: 'tío o tía', v: ['1', '0', '0', '0', null] },
  concunado: { nombre: 'concuñado o concuñada', v: ['1', '0', '0', '0', null] },
  sobrino: { nombre: 'sobrino o sobrina', v: ['1', '0', '0', '0', null] },
};
const PARENTESCOS = [ // el orden importa: primero los «políticos»
  ['hijopol', / (yerno|nuera|hijo politico|hija politica|hijos politicos) /],
  ['padrepol', / (suegro|suegra|suegros|padre politico|madre politica|padres politicos) /],
  ['abuelopol', / (abuelo politico|abuela politica|abuelos politicos) /],
  ['hermanopol', / (cunado|cunada|cunados|hermano politico|hermana politica) /],
  ['concunado', / (concunado|concunada) /],
  ['conyuge', / (conyuge|esposa|esposo|mujer|marido|pareja|novia|novio) /],
  ['hijo', / (hijo|hija|hijos|hijas|nino|nina|bebe) /],
  ['padre', / (padre|madre|papa|mama|padres) /],
  ['hermano', / (hermano|hermana|hermanos|hermanas) /],
  ['abuelo', / (abuelo|abuela|abuelos|abuelas) /],
  ['nieto', / (nieto|nieta|nietos|nietas) /],
  ['tio', / (tio|tia|tios|tias) /],
  ['sobrino', / (sobrino|sobrina|sobrinos|sobrinas) /],
];
const NOTAS_PERMISO = {
  fallecimiento: 'Cuenta desde el día del fallecimiento (inclusive), salvo que ese día hayas trabajado la jornada completa. En tíos y concuñados puedes elegir el día del entierro.',
  hospital: 'Cuenta desde el día de la intervención, o desde el ingreso si fue urgente (salvo que ese día hayas trabajado la jornada completa). Se puede disfrutar en los 15 días siguientes mientras siga hospitalizado.',
  grave: 'Se puede disfrutar en los 15 días siguientes al hecho, mientras la persona siga en reposo domiciliario.',
};
const LEY = 'Ojo: el Anexo 5 remite al Estatuto de los Trabajadores cuando da más. La ley (art. 37.3) fija 5 días por accidente, enfermedad grave, hospitalización o intervención de un familiar hasta segundo grado (o de quien conviva contigo); si son más que los de arriba, se aplican los de la ley. Consulta a Recursos Humanos.';
const FUERA = 'Si hay que desplazarse fuera de Cantabria, los permisos de familiares de primer y segundo grado se amplían 2 días más.';
const LISTA_CAUSAS = [
  ['fallecimiento', 'fallecimiento'], ['hospcon', 'hospitalización con intervención'], ['hospsin', 'hospitalización sin intervención'],
  ['grave', 'accidente o enfermedad grave, o intervención sin hospitalización'],
];
const diasTxt = (v) => (v === '0' ? 'no hay permiso' : v === '1' ? '1 día' : /^hasta/.test(v) || /^\d+$/.test(v) ? `${v} días` : v.replace(/^(\d+)/, '$1 días'));

export function permisos(s) {
  s = ` ${s.trim()} `;
  if (has(s, / (no retribuid\w*|sin sueldo|sin retribuir|sin retribucion|licencia sin sueldo) /)) return null; // lo explica el tema de permisos no retribuidos (art. 37)
  const causaMuerte = has(s, / (fallece|fallecio|fallecimiento|muere|murio|muerte|defuncion|entierro|funeral|falleciera) /);
  const sinHosp = has(s, / sin (hospitalizacion|hospitalizar|ingreso|ingresar|ingresado|ingresada|hospital) /);
  const causaHosp = !sinHosp && has(s, / (hospital|hospitalizado|hospitalizada|hospitalizacion|ingreso|ingresado|ingresada|ingresan|ingresa|ingresar) /);
  const causaInterv = has(s, / (operan|operar|operacion|operado|operada|interviene|intervienen|intervencion|intervenido|cirugia) /);
  const causaGrave = has(s, / (grave|accidente|enfermedad|enferma|enfermo|reposo) /);
  const boda = has(s, / (boda|bodas|casa|se casa|casarse|matrimonio|pareja de hecho) /);
  const propiaBoda = boda && has(s, / (me caso|mi boda|mi matrimonio|casarme|me voy a casar|me casare|contraer) /);
  const otros = {
    mudanza: has(s, / (mudanza|mudo|mudarme|traslado|cambio de domicilio|cambio de casa) /),
    medico: has(s, / (medico|medicos|cita medica|especialista|cabecera|consulta) /),
    urgencias: has(s, / (urgencias|urgencia) /),
    examen: has(s, / (examen|examenes|oposicion|exames) /),
  };
  const pidePermiso = has(s, / (permiso|permisos|dias libres por|me corresponden|me dan|me tocan|cuantos dias) /) || causaMuerte || causaHosp || causaInterv || propiaBoda || Object.values(otros).some(Boolean);
  if (!pidePermiso) return null;
  if (propiaBoda) return { texto: 'Por contraer matrimonio o registrarte como pareja de hecho tienes 18 días de permiso retribuido, contados desde el primer día laborable (Anexo 5).' };
  if (otros.urgencias) return { texto: 'Para acompañar a urgencias a tu cónyuge o a un familiar de primer grado (hijos, padres y, si conviven, los de afinidad) tienes permiso el tiempo necesario, hasta 3 veces al año. Si pasas en urgencias más de la mitad de tu jornada, se te da la jornada por justificada; si es menos, tienes que ir a trabajar el resto (Anexo 5, punto 2).' };
  if (otros.medico && !causaMuerte && !causaHosp) return { texto: 'Médico especialista: el tiempo necesario, con la cita y el justificante de asistencia, más una hora antes. Médico de cabecera: hasta 16 horas al año. Atender a un familiar de primer grado reconocido por la Ley de Dependencia o que conviva contigo: 16 horas al año. El justificante debe llevar la hora de llegada y de salida del centro (Anexo 5 y art. 35).' };
  if (otros.mudanza && !causaMuerte) return { texto: 'Por traslado del domicilio habitual tienes 1 día de permiso retribuido (Anexo 5).' };
  if (otros.examen && !causaMuerte) return { texto: 'Por exámenes de estudios oficiales tienes permiso el tiempo necesario (Anexo 5).' };
  let par = null;
  for (const [k, re] of PARENTESCOS) if (re.test(s)) { par = k; break; }
  if (!par) {
    if (!(causaMuerte || causaHosp || causaInterv || boda)) return null;
    return { texto: 'Dime de qué familiar se trata (cónyuge, hijo, padre o madre, hermano, abuelo, nieto, tío, sobrino, suegros, cuñados…) y te digo los días de permiso. Por ejemplo: «cuántos días tengo si fallece mi abuelo».', sugerencias: ['¿Cuántos días me corresponden si fallece mi padre?', '¿Cuántos días tengo si ingresan a mi hijo?', '¿Qué permisos retribuidos tengo?'] };
  }
  const x = PERMISOS[par];
  const f = (i) => x.v[i];
  const pie = (...notas) => '\n\n' + [...notas, FUERA, ...(notas.includes(NOTAS_PERMISO.fallecimiento) ? [] : [LEY]), 'Es un permiso con sueldo, antigüedad y pluses. Consulta a Recursos Humanos si tienes dudas (Anexo 5, punto 7).'].join(' ');
  if (causaMuerte) return { texto: `Por el fallecimiento de un ${x.nombre} tienes ${diasTxt(f(0))} de permiso retribuido (Anexo 5).` + pie(NOTAS_PERMISO.fallecimiento) };
  if (boda && !causaHosp) {
    return { texto: f(4) ? `Por la boda de un ${x.nombre} tienes ${diasTxt(f(4))} de permiso retribuido (Anexo 5).` : `Por la boda de un ${x.nombre} el convenio no da permiso propio (Anexo 5).` };
  }
  if (causaHosp && causaInterv) {
    const sin = has(s, / (sin intervencion|sin operar|sin operacion) /);
    const i = sin ? 2 : 1;
    return { texto: `Por hospitalización ${sin ? 'sin' : 'con'} intervención de un ${x.nombre}: ${diasTxt(f(i))} de permiso retribuido (Anexo 5).` + pie(NOTAS_PERMISO.hospital) };
  }
  if (causaHosp) {
    return { texto: `Por hospitalización de un ${x.nombre}: con intervención, ${diasTxt(f(1))}; sin intervención, ${diasTxt(f(2))} (Anexo 5).` + pie(NOTAS_PERMISO.hospital) };
  }
  if (causaInterv || causaGrave) return { texto: `Por accidente o enfermedad grave de un ${x.nombre}, o intervención sin hospitalización: ${diasTxt(f(3))} de permiso retribuido (Anexo 5).` + pie(NOTAS_PERMISO.grave) };
  const lineas = LISTA_CAUSAS.map(([c, n], i) => `• ${n[0].toUpperCase() + n.slice(1)}: ${diasTxt(f(i))}`).join('\n');
  return { texto: `Permisos retribuidos por un ${x.nombre} (Anexo 5):\n${lineas}${f(4) ? `\n• Boda: ${diasTxt(f(4))}` : ''}` + pie(), sugerencias: [`¿Y si fallece mi ${x.nombre.split(' ')[0]}?`] };
}
export { COL, PERMISOS };

// ================= 2. Temas con respuesta redactada =================
// claves: se prueba contra la pregunta normalizada. refs: artículos del convenio de los que sale.
export const TEMAS = [
  { id: 'vigencia', claves: [/ (vigencia|vigente|caduca|termina|hasta cuando|prorroga|prorrogado|denuncia|denunciado) .*convenio | convenio .*(vigencia|vigente|caduca|termina|hasta cuando|prorroga|prorrogado|denuncia|denunciado) /], refs: ['Art. 5', 'Disposición final octava'],
    texto: 'El IX Convenio vale del 1 de enero de 2024 al 31 de diciembre de 2026. Está denunciado desde el 1 de noviembre de 2026, pero sigue en vigor (prorrogado) hasta que entre en vigor el siguiente. Hasta entonces, las condiciones se mantienen.' },
  { id: 'vacaciones', claves: [/ (cuantos|cuantas|cuanto) .*(dias|dia) .*vacaciones .*(corresponden|ano|anuales|derecho|da el|tienen|hay)/, / vacaciones .*(convenio|derecho|corresponden|al ano|anuales|minimo|seguidos|ininterrumpid)/, / (dias|dia) de vacaciones .*(ano|anual|convenio)/], refs: ['Art. 33', 'Art. 26'],
    texto: 'Tienes derecho a 25 días laborables de vacaciones al año (o la parte proporcional al tiempo trabajado), calculados sobre 200 horas. El personal de cinco relevos las disfruta según su calendario laboral. El resto debe coger al menos 16 días seguidos, preferentemente en verano, y el resto fraccionado, de acuerdo con la empresa. Si coinciden con una baja, puedes disfrutarlas en otra fecha aunque haya terminado el año.' },
  { id: 'jornada', claves: [/ (jornada|horas) .*(anual|ano|anuales|convenio) /, / (cuantas|cuantos) .*horas .*(ano|anual|trabajo|jornada) /], refs: ['Art. 28'],
    texto: 'La jornada efectiva anual es de 1.696 horas (212 días) durante toda la vigencia del convenio.' },
  { id: 'descanso', claves: [/ (bocadillo|pausa|desayuno) /, / (descanso|descansos) (de|del|de la|en la|durante la) (jornada|trabajo|turno|veinte|20) /, / minutos de descanso /], refs: ['Art. 30'],
    texto: 'Si trabajas más de 6 horas seguidas, tienes un descanso de 20 minutos que cuenta como tiempo de trabajo efectivo.' },
  { id: 'horarios', claves: [/ (horarios|horario) .*(convenio|jornada partida|verano|flexib|agosto) /, / (jornada partida|jornada continua|jornada continuada|flexibilidad|flexible) /], refs: ['Art. 29'],
    texto: 'Turnos: de 6:00 a 14:00, de 14:00 a 22:00 y de 22:00 a 6:00. Jornada partida de fábrica: de 8:00 a 13:30 y de 14:30 a 17:00. Oficinas generales: de 8:00 a 13:30 y de 15:30 a 18:00. Se puede entrar entre las 8:00 y las 9:00 si se cumplen 8 horas, y las horas que falten se recuperan en los 7 días siguientes. En fábrica, del 15 de mayo al 30 de septiembre, jornada continua de 8:00 a 16:00 (viernes hasta las 14:00). En agosto, oficinas generales de 8:00 a 15:00.' },
  { id: 'extras', claves: [/ (horas? extras?|extraordinarias?|horas de mas) .*(pagan|paga|recargo|cobr|compens|descanso|obligatori|convenio|cuanto|voluntari|aceptar|cuatro meses|4 meses)/, / (pagan|cobr|compens|recargo|descanso por).* horas? extras?/], refs: ['Art. 23'],
    texto: 'Las horas extra se pagan con un recargo del 75 % sobre la hora ordinaria (con antigüedad). A petición tuya, se pueden compensar con descanso: 1 hora extra da 2 horas de descanso retribuido, que se disfruta en los 4 meses siguientes. Hacerlas es voluntario, salvo fuerza mayor (reparar averías o siniestros). Los domingos y festivos que marca el calendario son horas ordinarias, no extra.' },
  { id: 'nocturno', claves: [/ (plus|pluses) .*(nocturn|noche)/, / (nocturnidad|nocturno) /, / que (es|se considera) .*(noche|nocturno) /], refs: ['Art. 17'],
    texto: 'Es nocturno el trabajo entre las 22:00 y las 6:00, y el plus de nocturnidad se paga por cada jornada nocturna trabajada. Si la jornada se fracciona: con más de 1 hora y hasta 4 en ese periodo, se cobra solo por las horas trabajadas; con más de 4, se cobra toda la jornada con la bonificación.' },
  { id: 'sdf', claves: [/ (plus|pluses) .*(festivo|sabado|domingo|sdf)/, / plus sdf /, / (cobro|cobrar|pagan|paga) .*(festivo|sabado|domingo)/], refs: ['Art. 18'],
    texto: 'Por cada sábado, domingo o festivo trabajado (en jornada ordinaria o extra) se cobra un único «Plus SDF». Los domingos y festivos que marca el calendario de relevos son jornada ordinaria. En fraccionamientos de jornada se aplican los mismos criterios de cómputo que en el plus nocturno.' },
  { id: 'ppt', claves: [/ (plus|pluses) .*(toxic|penos|peligros|ppt|puesto de trabajo)/, / ppt /, / (toxico|penoso|peligroso) /], refs: ['Art. 19'],
    texto: 'El plus de puesto de trabajo (PPT) complementa la valoración de los puestos excepcionalmente tóxicos, penosos o peligrosos, y se paga por cada hora trabajada en ellos según el grado del puesto.' },
  { id: 'antiguedad', claves: [/ (antiguedad|quinquenio|quinquenios) /], refs: ['Art. 20'],
    texto: 'La antigüedad se paga por quinquenios (cada 5 años). Se cuenta desde el inicio de la relación laboral, incluido el aprendizaje, y no cuentan los periodos de 6 meses o más sin trabajar ni los servicios en otra empresa. Se devenga desde el día 1 del mes en que se cumple si es del 1 al 15, y desde el mes siguiente si es del 16 en adelante. Si reingresas tras una baja voluntaria o una sanción, se cuenta desde el último ingreso.' },
  { id: 'pagas', claves: [/ (pagas?|extras?) .*(extraordinarias?|marzo|julio|octubre|diciembre|devenga|abonan|cobro|cuando se cobra)/, / paga extra /], refs: ['Art. 21'],
    texto: 'Hay pagas extraordinarias en marzo, julio, octubre y diciembre, que se incrementan con el importe de los quinquenios y se abonan el día 15 de cada mes. Se devengan en proporción al tiempo trabajado: marzo (1 oct–31 mar), julio (1 ene–30 jun), octubre (1 abr–30 sep) y diciembre (1 jul–31 dic). No cuentan las ausencias por sanción, huelga, permiso no retribuido ni faltas sin justificar.' },
  { id: 'cambioturno', claves: [/ cambi(o|ar|arme|ame|amos) (de )?(turno|turnos|el turno) /, / (permutar|permuta|intercambiar|intercambio) .*turno /], refs: ['Art. 31'],
    texto: 'Para cambiar el turno con un compañero tenéis que avisar juntos a la jefatura del departamento y tener su conformidad por escrito. Luego cada uno es responsable del turno que ha cambiado. El sueldo del día se paga a quien tiene el turno, y los pluses de nocturno, festivo y PPT a quien lo trabaja de verdad.' },
  { id: 'ausentarse', claves: [/ (ausentar|ausentarme|irme|marcharme|abandonar|sustituto|reemplazo|relevo no llega|no viene mi relevo|no llega el relevo) .*(puesto|relevo|turno|sustitut)/, / (abandono|abandonar) .*puesto /], refs: ['Art. 31', 'Art. 32'],
    texto: 'En trabajos a relevos no puedes dejar tu puesto si no ha llegado tu sustituto, salvo autorización por escrito o aviso a la jefatura de relevo con más de 12 horas de antelación. Si pasada una hora no llega, se avisa al superior, y la empresa debe llevar a casa a quien salga si no tiene medio propio. Abandonar el puesto sin cumplirlo es falta grave.' },
  { id: 'exceso', claves: [/ (dias|dia) .*(exceso|compensacion|libre disposicion|libres por) /, / (exceso de jornada|compensacion de jornada) /], refs: ['Art. 34'],
    texto: 'Los días de exceso de jornada del personal a relevos son de libre disposición durante el año. No se puede dejar más de 1 para diciembre y hay que programarlos antes del 1 de noviembre. Se piden por escrito a la jefatura, que contesta en 7 días laborables, por orden de petición, con un límite de 3 personas por día (ampliable) y siempre que haya recursos para suplirte.' },
  { id: 'salidas', claves: [/ (permiso|permisos) no retribuid/, / (media jornada|salida|salidas) .*(permiso|sin sueldo|descuenta|descuento)/, / licencia sin sueldo /], refs: ['Art. 37'],
    texto: 'Con aviso previo y acuerdo con tu responsable puedes tener un permiso no retribuido de hasta media jornada. Como máximo, dos de media jornada al mes o uno de jornada completa. Si te lo deniegan, tienen que justificarlo por escrito. En casos extraordinarios acreditados hay licencias sin sueldo de hasta un mes (por ejemplo, hospitalización grave de un familiar de primer grado).' },
  { id: 'baja', claves: [/ (baja|bajas|incapacidad temporal|it) .*(cobro|cobras|cobrar|paga|pagan|complemento|100|sueldo|enfermedad|convenio)/, / (cobro|cobrar|complemento|paga) .*(baja|enfermedad|incapacidad)/, / (enfermedad comun|accidente no laboral|accidente de trabajo|accidente laboral) /], refs: ['Art. 86'],
    texto: 'Accidente de trabajo o enfermedad profesional: la empresa complementa hasta el 100 % de lo que cobrarías trabajando. Enfermedad común o accidente no laboral: complementa hasta el 100 %, pero solo las horas de baja y descontando las 40 primeras de cada baja, y solo si el absentismo anual por esos motivos no pasa del 3 %. Mientras eso no se confirme, paga el 60 % de la base reguladora los 3 primeros días. Si hay ingreso hospitalario, se complementa al 100 % mientras dure.' },
  { id: 'prueba', claves: [/ (periodo|tiempo) de prueba /], refs: ['Art. 74'],
    texto: 'El periodo de prueba no puede pasar de 1 mes para especialistas, oficiales y administrativos, 2 meses para técnicos no titulados y 6 meses para técnicos titulados. Solo vale si consta por escrito. Durante el periodo de prueba, cualquiera de las partes puede terminar el contrato sin preaviso.' },
  { id: 'preaviso', claves: [/ (preaviso|dejar la empresa|dejar el trabajo|despedirme|cesar|baja voluntaria|marcharme de la empresa) /], refs: ['Art. 75'],
    texto: 'Para dejar la empresa voluntariamente hay que avisar con: 15 días (especialistas, oficiales y administrativos), 1 mes (técnicos no titulados) o 2 meses (técnicos titulados). Si avisas tarde, la empresa puede descontar de tu liquidación un salario diario por cada día de retraso.' },
  { id: 'excedencia', claves: [/ excedencia /], refs: ['Art. 36'],
    texto: 'La excedencia puede ser voluntaria o forzosa. La voluntaria no se paga y no se puede usar para trabajar en empresas similares o de la competencia sin permiso escrito, porque se perdería el contrato y los derechos. Los requisitos son los que marca la ley.' },
  { id: 'cambiopuesto', claves: [/ (cambio|cambiar|cambian|cambiarme|mover|trasladar) .*(puesto|departamento|seccion) /, / (categoria superior|trabajos de categoria|consolidar|consolidacion|escalon) /], refs: ['Art. 38', 'Art. 39', 'Art. 42', 'Art. 43'],
    texto: 'La empresa puede cambiarte de puesto siguiendo las reglas del convenio. Es provisional si dura hasta 3 meses (con indemnización por mes) y definitivo si dura más. El trabajo de categoría superior no puede pasar de 4 meses seguidos; pasado ese tiempo se respeta tu salario de escalón. El escalón se consolida tras 4 meses en el puesto (si no cubres una baja), y tras 12 meses alternos en categoría superior se consolida su escalón.' },
  { id: 'viaje', claves: [/ (viaje|viajes|desplazamiento|kilometr|kilometraje|dietas|gastos de viaje) /], refs: ['Art. 88'],
    texto: 'Si la empresa te manda a otra localidad, te paga la manutención, el alojamiento y el transporte justificados. Con vehículo propio autorizado, al menos 0,35 € por kilómetro.' },
  { id: 'navidad', claves: [/ (nochebuena|nochevieja|24 de diciembre|31 de diciembre|navidad|ano nuevo|1 de enero|25 de diciembre) .*(trabajo|libro|vacaciones|permiso|guardia|descanso|convenio|festivo|pagan)/, / (guardia|guardias) .*(navidad|nochebuena|nochevieja|diciembre) /], refs: ['Art. 31', 'Art. 33'],
    texto: 'Para el personal de relevos, desde las 18:00 de los días 24 y 31 de diciembre hasta las 18:00 del día siguiente se consideran vacaciones. Quien tiene que trabajar el 25 de diciembre y el 1 de enero de 18:00 a 22:00, o el 24 y el 31 de 14:00 a 18:00, disfruta de un permiso especial de Navidad retribuido. Quien hace guardia esas noches y las mañanas del 25 y el 1 tiene un día de descanso alternativo (media jornada de guardia, descanso equivalente), previo acuerdo con su jefatura.' },
  { id: 'eventual', claves: [/ (contrato|contratos) (eventual|eventuales|temporal) /, / (eventual|eventuales) .*(indefinido|conversion|convertir|bolsa|plantilla|fijo)/, / (pasar|paso|pasan) a (indefinido|fijo) /], refs: ['Art. 73 bis', 'Disposición final quinta'],
    texto: 'El contrato eventual es por circunstancias de la producción (art. 15 del Estatuto de los Trabajadores), con la duración extendida que permita el convenio del sector. Para pasar a indefinido, la empresa tiene en cuenta la antigüedad en el departamento y exige haber cotizado 18 meses en GSW. Si rechazas el puesto que te ofrecen, pierdes la antigüedad acumulada a esos efectos.' },
  { id: 'registro', claves: [/ (registro de jornada|fichar|fichaje|ficha|marcaje|marcar entrada|registrar la jornada) /], refs: ['Anexo 6'],
    texto: 'La empresa garantiza el registro diario de jornada con terminales de fichaje (con la tarjeta personal) o con la aplicación del Grupo Celsa. Hay que registrar cada día la hora de inicio y de fin. Los 30 minutos de antes y de después que se tardan en llegar y salir no cuentan como exceso de jornada. GSW YourZone es un apunte personal y no sustituye a ese registro.' },
  { id: 'salario', claves: [/ (salario|sueldo|escalon|escalones|tabla salarial|tablas salariales|subida salarial|ipc|cuanto se cobra|cuanto cobro) .*(convenio|escalon|tabla|subida|ipc|base)/, / (tablas|subida) salarial/], refs: ['Art. 14', 'Art. 15', 'Art. 27'],
    texto: 'El sueldo se fija por escalones (del 6 al 21 según la puntuación del puesto) y se calcula con el sistema de «salario hora». Las tablas suben cada año el IPC real (con un 0,5 % a cuenta al inicio de 2025 y 2026). En «Mi nómina» tienes el cálculo de cada mes con tu escalón, y en Documentación puedes subir tu nómina para comprobarla.' },
];

/** Respuesta redactada para las dudas más habituales, o null */
export function tema(s) {
  for (const t of TEMAS) {
    if (t.claves.some((re) => re.test(` ${s} `))) {
      return { texto: `${t.texto}\n\nFuente: ${t.refs.join(', ')} del convenio.`, sugerencias: t.refs.slice(0, 2).map((r) => `Ver ${r.startsWith('Art.') ? 'el ' : ''}${r.replace('Art. ', 'artículo ')} del convenio`) };
    }
  }
  return null;
}

// ================= 3. Búsqueda en el texto del convenio =================
let datos = null;
let cargando = null;
let indice = null;

export function cargarConvenio(cargador = defecto) {
  cargando ||= cargador().then((d) => { datos = d; indice = construirIndice(d.fragmentos); return d; }).catch((e) => { cargando = null; throw e; });
  return cargando;
}
const defecto = () => fetch('data/convenio.json').then((r) => { if (!r.ok) throw new Error('No se pudo cargar el convenio'); return r.json(); });

const VACIAS = new Set(('que como cual cuales cuanto cuantos cuanta cuantas donde cuando quien quienes para por con sin los las del una unos unas este esta esto estos estas ese esa eso mis tus sus mio mia mias tuyo ' +
  'segun dice dicen hay pone puede puedo pueden tengo tiene tienen tener ser son esta estan sobre entre desde hasta como pero porque convenio colectivo articulo cuando mas muy algo todo todos toda todas ' +
  'quiero saber necesito dime decir explica explicame hablame cosas info informacion duda pregunta si no ya lo le les se me te nos hay haya').split(' '));
const stem = (w) => { w = w.replace(/(es|s)$/, ''); return w.length > 5 ? w.slice(0, 5) : w; };
export const tokens = (t) => sinTildes(t).replace(/[^a-z0-9ñ ]/g, ' ').split(' ').filter((w) => w.length > 2 && !VACIAS.has(w)).map(stem);

function construirIndice(frags) {
  const df = new Map();
  const docs = frags.map((f) => {
    const tt = tokens(f.titulo + ' ' + f.ref), tx = tokens(f.texto);
    const set = new Set([...tt, ...tx]);
    set.forEach((w) => df.set(w, (df.get(w) || 0) + 1));
    const cuenta = new Map();
    tx.forEach((w) => cuenta.set(w, (cuenta.get(w) || 0) + 1));
    return { f, tt: new Set(tt), cuenta };
  });
  return { docs, df, n: frags.length };
}

/** Fragmentos más parecidos a la pregunta: [{ f, puntos }] */
export function buscarFragmentos(q, max = 3) {
  if (!indice) return [];
  const qs = [...new Set(tokens(q))];
  if (!qs.length) return [];
  const { docs, df, n } = indice;
  const res = [];
  for (const d of docs) {
    let p = 0, aciertos = 0;
    for (const w of qs) {
      const idf = Math.log(1 + n / (1 + (df.get(w) || 0)));
      const c = d.cuenta.get(w) || 0;
      if (c) { p += idf * (1 + Math.log(c)); aciertos++; }
      if (d.tt.has(w)) { p += idf * 2.5; aciertos += c ? 0 : 1; }
    }
    if (!aciertos) continue;
    p *= aciertos / qs.length + 0.3; // premia los fragmentos que contienen más palabras de la pregunta
    res.push({ f: d.f, puntos: p });
  }
  res.sort((a, b) => b.puntos - a.puntos);
  const minimo = res.length ? Math.max(res[0].puntos * 0.45, 2.2) : 0;
  const out = [];
  for (const r of res) {
    if (r.puntos < minimo) break;
    if (out.some((o) => o.f.id === r.f.id)) continue;
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
}

const ARTICULO = / (articulo|art) ?(\d{1,2})( bis)?( parte (\d+))? /;
/** Fragmentos de un artículo por su número (para «ver el artículo 33») */
export function articulo(num, bis = false, parte = 1) {
  if (!datos) return null;
  const ref = `Art. ${num}${bis ? ' bis' : ''}`;
  const todos = datos.fragmentos.filter((f) => f.ref === ref);
  if (!todos.length) return null;
  const tam = 1800;
  const trozos = [];
  let cur = '';
  for (const f of todos) { if (cur && cur.length + f.texto.length > tam) { trozos.push(cur); cur = ''; } cur += (cur ? '\n\n' : '') + f.texto; }
  if (cur) trozos.push(cur);
  const i = Math.min(Math.max(parte, 1), trozos.length) - 1;
  const sig = i + 1 < trozos.length ? [`Artículo ${num}, parte ${i + 2}`] : [];
  return { texto: `${ref}. ${todos[0].titulo}${trozos.length > 1 ? ` (parte ${i + 1} de ${trozos.length})` : ''}\n\n${trozos[i]}`, sugerencias: sig };
}

/** Respuesta con fragmentos del convenio. Carga el archivo la primera vez. */
export async function buscar(q, { forzar = false, cargador } = {}) {
  const s = sinTildes(q);
  try { await cargarConvenio(cargador); } catch { return forzar ? { texto: 'No he podido abrir el texto del convenio ahora mismo. Si no tienes conexión, inténtalo cuando la recuperes.' } : null; }
  const m = ARTICULO.exec(` ${s} `);
  if (m) {
    const r = articulo(+m[2], !!m[3], m[5] ? +m[5] : 1);
    return r || { texto: `No encuentro el artículo ${m[2]} en el convenio (tiene 89 artículos y varias disposiciones).` };
  }
  const hits = buscarFragmentos(q, 3);
  if (!hits.length) return forzar ? { texto: 'No he encontrado nada parecido en el convenio. Prueba con otras palabras, por ejemplo «permisos retribuidos», «horas extra» o «periodo de prueba».', sugerencias: ['¿Cuántos días de vacaciones da el convenio?', '¿Cuánto se paga la hora extra?', '¿Cuál es el periodo de prueba?'] } : null;
  const trozo = (t) => (t.length > 700 ? t.slice(0, 680).replace(/\s\S*$/, '') + '…' : t);
  const texto = 'Esto es lo que dice el convenio:\n\n' + hits.map((h) => `${h.f.ref}${h.f.titulo ? '. ' + h.f.titulo : ''}\n«${trozo(h.f.texto)}»`).join('\n\n');
  const refs = [...new Set(hits.map((h) => h.f.ref))].filter((r) => r.startsWith('Art.')).slice(0, 2);
  return { texto, sugerencias: refs.map((r) => `Ver el ${r.replace('Art. ', 'artículo ')} del convenio`) };
}

/** ¿La pregunta pide explícitamente el convenio o un artículo? */
export const pideConvenio = (s) => / (convenio|articulo|art \d|anexo 5) /.test(` ${s} `);

/** Para pruebas: carga datos desde un objeto */
export const _cargarDatos = (d) => { datos = d; indice = construirIndice(d.fragmentos); cargando = Promise.resolve(d); };
