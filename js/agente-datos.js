// Agente: preguntas sobre contactos y sobre tu nómina (importes, precios, pagas, antigüedad). Sin IA.
// Es puro: la app le pasa los datos y la función de cálculo de «Mi nómina», así que se puede probar en Node.
// Devuelve null si la pregunta no va de esto (y contesta otra parte del agente).
import * as X from './economico.js';
import * as C from './contactos.js';

const has = (s, re) => re.test(s);
const limpiar = (t) => ' ' + C.sinTildes(t).replace(/[¿?¡!.,;:"'()]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const num = (n) => String(n).replace('.', ',');
const plural = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;

// ================= Contactos =================
const VACIAS = new Set(('que cual cuales es el la los las de del al a en mi me un una y o por para con se numero numeros telefono telefonos tlf movil extension extensiones ' +
  'contacto contactos llamar llamo marco marcar tengo puedo dame dime sabes cuando donde como quien hay interno internos empresa fabrica necesito quiero busco ' +
  'anado anadir anade guardo guardar apunto apuntar pongo poner nuevo agrego agregar borro borrar edito editar cambio cambiar').split(' '));

export function contactos(q, listaTotal = [...C.propios(), ...C.oficiales()]) {
  const s = limpiar(q);
  const pide = has(s, / (telefono|telefonos|tlf|extension|extensiones|contacto|contactos|llamar|llamo) /) ||
    (has(s, / (numero|numeros) /) && !has(s, / numeros? de (dias|noches|horas|festivos|turnos|vacaciones|salidas|quinquenios|pagas) /));
  if (!pide) return null;
  if (has(s, / (como|donde) .*(anado|anadir|guardo|guardar|apunto|apuntar|pongo|poner|agrego|agregar|borro|borrar|edito|editar|cambio|cambiar) /))
    return { texto: 'Abre Contactos en el menú y pulsa «Añadir contacto»: nombre, número y, si quieres, una nota. Para editarlo o borrarlo usa el lápiz. Solo se guardan en tu móvil.' };
  const palabras = s.trim().split(' ').filter((w) => w.length > 1 && !VACIAS.has(w));
  if (!palabras.length) {
    return { texto: listaTotal.length
      ? `Tienes ${plural(listaTotal.length, 'número', 'números')} en Contactos. Dime a quién buscas, por ejemplo «teléfono de mantenimiento».`
      : 'En la sección Contactos puedes guardar tus números. La lista oficial de números internos todavía no está disponible.' };
  }
  // Primero los que coinciden con todo; si no hay, con alguna palabra
  let l = C.buscar(palabras.join(' '), listaTotal);
  const exacto = l.length > 0;
  if (!l.length) l = listaTotal.filter((c) => palabras.some((w) => w.length > 3 && C.buscar(w, [c]).length));
  if (!l.length) return { texto: `No tengo ningún número de «${palabras.join(' ')}». La lista oficial de la empresa todavía no está completa; si lo consigues, guárdalo en Contactos > Añadir contacto.` };
  const aviso = exacto ? '' : `No tengo «${palabras.join(' ')}» tal cual. Lo más parecido (comprueba que es el que buscas):\n`;
  return { texto: aviso + l.slice(0, 8).map((c) => `• ${c.nombre}: ${c.numero}${c.nota ? ` (${c.nota})` : ''}`).join('\n') + (l.length > 8 ? `\n…y ${l.length - 8} más en Contactos.` : '') };
}

// ================= Nómina =================
const MESES = X.MESES;
const SIN_DATOS = 'Todavía no tengo tus datos de nómina. Sube tu nómina en Documentación > Mis nóminas (se rellenan solos) o ponlos en Ajustes > Mis datos de nómina.';

/** Mes del que se habla. ref = hoy; anios = años con calendario */
export function mesPreguntado(s, ref, anios) {
  const porDefecto = anios.includes(ref.getFullYear()) ? X.ymDe(ref.getFullYear(), ref.getMonth()) : X.ymDe(anios[0], 0);
  // Referencias relativas: siempre respecto a hoy (si ese año no tiene calendario, se dirá)
  const relativo = (n) => { const d = new Date(ref.getFullYear(), ref.getMonth() + n, 1); return X.ymDe(d.getFullYear(), d.getMonth()); };
  if (has(s, / (mes pasado|pasado mes|mes anterior|ultimo mes) /)) return relativo(-1);
  // «este mes» es el mes real, aunque no tenga calendario; si además se nombra un mes, manda el nombrado
  if (has(s, / este mes /) && !MESES.some((x) => s.includes(` ${x} `))) return relativo(0);
  // «del año pasado», «el año que viene», «este año»: valen igual que decir el número del año
  const relAnio = has(s, / (ano pasado|pasado ano|ano anterior) /) ? -1 : has(s, / (ano que viene|proximo ano|ano proximo|siguiente ano|ano siguiente) /) ? 1 : has(s, / este ano /) ? 0 : null;
  const anio = (s.match(/ (20\d\d) /) || [])[1] || (relAnio === null ? undefined : String(ref.getFullYear() + relAnio));
  const m = MESES.findIndex((x) => s.includes(` ${x} `));
  // «la siguiente paga» o «la última paga»: la que toca según la fecha (marzo, julio, octubre, diciembre; se abonan el día 15)
  const PAGAS = [2, 6, 9, 11];
  if (m < 0 && has(s, / (proxima|siguiente) (paga|extra)| (paga|extra) (extra )?(que viene|siguiente|proxima) /)) {
    const sig = PAGAS.find((x) => x > ref.getMonth() || (x === ref.getMonth() && ref.getDate() <= 15));
    return sig === undefined ? X.ymDe(ref.getFullYear() + 1, PAGAS[0]) : X.ymDe(ref.getFullYear(), sig);
  }
  if (m < 0 && has(s, / (ultima|anterior|pasada) (paga|extra)| (paga|extra) (extra )?(anterior|pasada) /)) {
    const ant = [...PAGAS].reverse().find((x) => x < ref.getMonth() || (x === ref.getMonth() && ref.getDate() >= 15));
    return ant === undefined ? X.ymDe(ref.getFullYear() - 1, PAGAS[3]) : X.ymDe(ref.getFullYear(), ant);
  }
  // «marzo pasado», aunque estemos en marzo, es el del año anterior (y manda sobre la fecha de cobro de la paga)
  if (m >= 0 && !anio && has(s, new RegExp(` (${MESES[m]} pasado|pasado ${MESES[m]}) `))) return X.ymDe(ref.getFullYear() - (m >= ref.getMonth() ? 1 : 0), m);
  // Una paga con su mes («la paga de marzo»): se abona el día 15, así que se sabe si ya pasó o está por llegar
  if (m >= 0 && !anio && has(s, / (paga|extra) /) && !has(s, CON_PAGA)) {
    const enPasado = has(s, / (tenia|tenian|era|aplicaban|aplicaron|retenian|retuvieron|quitaban|quitaron|pagaban|cobraba|ganaba|cobre|gane|ingrese|cobrado|pagaron|ultima|anterior|pasada|pasado) /);
    const pagada = m < ref.getMonth() || (m === ref.getMonth() && ref.getDate() >= (enPasado ? 15 : 16));
    if (has(s, / (tenia|tenian|era|aplicaban|aplicaron|retenian|retuvieron|quitaban|quitaron|pagaban|cobraba|ganaba|cobre|gane|ingrese|cobrado|pagaron|ultima|anterior|pasada|pasado) /)) return X.ymDe(ref.getFullYear() - (pagada ? 0 : 1), m);
    if (has(s, / (proxima|proximo|siguiente|que viene|cobrare|voy a cobrar|tendre|tendra) /)) return X.ymDe(ref.getFullYear() + (pagada ? 1 : 0), m);
  }
  if (m >= 0 && !anio && has(s, / pasado /)) return X.ymDe(ref.getFullYear() - (m >= ref.getMonth() ? 1 : 0), m);
  // En pasado («cuánto cobré en diciembre») es el último diciembre, no el que viene
  if (m >= 0 && !anio && has(s, / (tenia|tenian|era|aplicaban|aplicaron|retenian|retuvieron|quitaban|quitaron|pagaban|cobraba|ganaba|cobre|gane|ingrese|cobrado|pagaron) /)) return X.ymDe(ref.getFullYear() - (m > ref.getMonth() ? 1 : 0), m);
  // en futuro («cobraré en enero») es el siguiente que llegue
  if (m >= 0 && !anio && m < ref.getMonth() && has(s, / (cobrare|cobraremos|ganare|ingresare|voy a cobrar|voy a ganar|voy a tener|vas a cobrar|cobraria|tendre|tendras|tendra|tendremos|cumplire|llevare|sera|seran|pagaran|pagara|aplicaran|retendran) /)) return X.ymDe(ref.getFullYear() + 1, m);
  // «el próximo enero» o «enero que viene»: el siguiente que llegue
  if (m >= 0 && !anio && has(s, / (proximo|proxima|siguiente|que viene) /)) return X.ymDe(ref.getFullYear() + (m > ref.getMonth() ? 0 : 1), m);
  // «este diciembre», «este año» o el mes en el que estamos son de este año, haya o no calendario
  if (m >= 0 && !anio && (m === ref.getMonth() || has(s, / este /))) return X.ymDe(ref.getFullYear(), m);
  if (m >= 0) return X.ymDe(anio ? +anio : (anios.includes(ref.getFullYear()) ? ref.getFullYear() : anios[0]), m);
  if (has(s, / (mes que viene|proximo mes|mes proximo|siguiente mes|mes siguiente) /)) return relativo(1);
  return porDefecto;
}

/** Si la pregunta nombra un mes (por su nombre o «el que viene», «el anterior»…) */
const RELATIVO = / (este mes|mes pasado|pasado mes|mes anterior|ultimo mes|mes que viene|proximo mes|mes proximo|siguiente mes|mes siguiente) /;
const POR_PAGA = / (proxima|siguiente|ultima|anterior|pasada) (paga|extra)| (paga|extra) (extra )?(que viene|siguiente|proxima|anterior|pasada) /;
const RELANIO = / (ano pasado|pasado ano|ano anterior|ano que viene|proximo ano|ano proximo|siguiente ano|ano siguiente|este ano) /;
const nombraMes = (s) => RELANIO.test(s) || POR_PAGA.test(s) || MESES.some((m) => s.includes(` ${m} `)) || RELATIVO.test(s) || / 20\d\d /.test(s);

/** «con la paga», «nómina y extra», «extra más sueldo»: se pide el mes entero, en cualquier orden */
const CON_PAGA = / (y|con|mas) (la |mi )?((proxima|siguiente|ultima) )?(paga|extra) | (paga|extra)( extra)?( (en|de) \w+)? (y|con|mas) (la |mi |el )?(nomina|sueldo|salario) /;

const PRECIOS = [
  { re: / (nocturn\w*|noche|noches) /, campo: 'nocturno_hora', nombre: 'La hora de nocturnidad', art: 17 },
  { re: / (festivo|festivos|sabado|sabados|domingo|domingos|sdf|finde|fin de semana|fines de semana) /, campo: 'plus_sdf_hora', nombre: 'El plus de sábado, domingo y festivo, por hora,', art: 18 },
];

// Palabras que puede llevar una pregunta sobre «cuánto cobro un mes». Si hay alguna más, se pregunta otra cosa
// (un permiso, las vacaciones, un supuesto…) y es mejor no contestar con el sueldo del mes.
const DE_UN_MES = new Set((`cuanto cuanta que voy vas a cobrar cobro cobrare cobre cobraria gano ganare ganar ingreso ingresare me toca corresponde
  mi mis la el de del en para este ese mes que viene pasado anterior proximo siguiente ultimo nomina sueldo neto bruto salario paga extra con proxima ultima pasada
  es cual al sera seria va y aproximadamente sin quitando excepto salvo mas o menos tengo limpio sale saldra queda quedara dinero total ${MESES.join(' ')}`).split(/\s+/));
const soloCon = (lista, s) => s.trim().split(' ').every((w) => lista.has(w) || /^20\d\d$/.test(w));
const esDeUnMes = (s) => soloCon(DE_UN_MES, s);
// Igual para los precios: ante una palabra que no se espera (un supuesto, un permiso…) es mejor no dar una cifra
const DE_PRECIO = new Set((`cuanto cuanta cual precio valor vale valen pagan pagara paga pago cobro cobra cobrare cobrar gano que es son a me se voy
  mi mis la el los las un una de del por en hora horas extra extras trabajar trabajo trabajando hago hacer turno plus jornada dia mes este ese
  nocturnidad nocturno nocturna nocturnas noche noches festivo festivos sabado sabados domingo domingos sdf finde fin fines semana
  toxico toxicidad penoso penosidad peligroso peligrosidad tpp bruto brutos neto neta netos netas y o si ahora ${MESES.join(' ')}`).split(/\s+/));

/**
 * ctx = { datos, usuario, calcular(ym) -> resultado de Mi nómina, anios, ref, tipo }
 */
export function nomina(q, ctx) {
  const s = limpiar(q);
  const { datos, usuario: u, calcular, anios, ref, tipo } = ctx;
  if (!datos) return null;
  // Subir nómina
  if (has(s, / (nomina|nominas) /) && has(s, / (subo|subir|sube|anado|anadir|guardo|guardar|compruebo|comprobar|comprueba|reviso|revisar|leer|lee|analiza\w*) /))
    return { texto: 'Ve a Documentación > Mis nóminas y pulsa «Subir nómina» con el PDF original. Se guarda solo en tu móvil, la app la lee, compara los precios con las tablas y te deja usar esos datos para calcular.' };

  const ym = mesPreguntado(s, ref, anios);
  const hoyYm = X.ymDe(ref.getFullYear(), ref.getMonth());
  // Nunca se usan datos ni tablas de después para un mes anterior
  // Un precio o un dato «mío» sin mes es el de hoy, aunque este año no tenga calendario todavía
  const ymDatos = nombraMes(s) ? ym : hoyYm;
  const tabla = X.tablaEn(ymDatos, datos);
  const p = X.vigente(u.params, ymDatos);
  const esc = p && tabla ? tabla.escalones.find((e) => e.escalon === p.escalon) : null;

  // ¿Cuándo se cobran las pagas extra?
  if (has(s, / (pagas? extras?|paga extraordinaria|pagas extraordinarias|la paga|las pagas|mi paga) /) && has(s, / (cuando|que dia|que meses|fechas?) /) && !has(s, / (beneficios|horas?) /))
    return { texto: 'Las pagas extra son en marzo, julio, octubre y diciembre, y se abonan el día 15 (convenio, art. 21).' };

  const sinDatos = u.params.length ? `Para ${X.nombreMes(ymDatos)} no tengo tus datos: los que has guardado empiezan después.` : SIN_DATOS;
  const sinTabla = { texto: `Todavía no tengo las tablas de sueldos de ${X.nombreMes(ymDatos)}.` };

  // Un año sin mes («en 2026») no se contesta con el dato de otro periodo
  const meses = MESES.filter((m) => s.includes(` ${m} `)).length;
  const sinMes = ((/ 20\d\d /.test(s) || RELANIO.test(s)) && !meses && !RELATIVO.test(s)) || meses > 1
    // «la nómina anterior» o «la próxima nómina» pueden ser dos meses distintos según cuándo se cobre: se pregunta
    || (!meses && / (anterior|pasada|ultima|proxima|siguiente) nomina | nomina (anterior|pasada|que viene|siguiente|proxima) /.test(s)) || / y (el )?(mes )?(que viene|siguiente|proximo|anterior|pasado) | y (este|el) mes /.test(s); // y con dos meses, que elija uno
  const pideMes = { texto: 'Lo miro mes a mes: dime de qué mes, por ejemplo «en marzo de 2027».' };

  // «las extras» sin decir horas ni paga: puede ser cualquiera de las dos
  if (has(s, / extras /) && !has(s, / (hora|horas|paga|pagas|nomina) /) && has(s, / (cuanto|precio|valor|vale|valen|pagan|cobro|cobrare) /) && soloCon(DE_PRECIO, s))
    return { texto: '¿Te refieres a las horas extra o a las pagas extra? Pregúntame, por ejemplo, «cuánto vale una hora extra» o «cuánto cobro de paga extra en julio».' };

  // Precio de una hora o de un plus (no de un mes entero)
  // «se paga la hora» es el verbo: solo «la paga», «mi paga»… hablan de la paga
  const pagaMes = has(s, / (pagas|nomina|sueldo|neto|bruto|salario) | (la|mi|mis|de|una) paga /);
  // «hora extra en bruto» sigue siendo la hora extra
  const extraH = (has(s, / horas? extras? /) && !has(s, / (nomina|sueldo|salario) /)) || (has(s, / extras /) && !pagaMes);
  const tox = has(s, / (tpp|toxico\w*|penos\w*|peligros\w*) /);
  const conceptos = PRECIOS.filter((x) => x.re.test(s));
  const concepto = conceptos[0];
  if ((concepto || extraH || tox) && has(s, / (cuanto|precio|valor|vale|pagan|paga|cobro|cobra) /) && soloCon(DE_PRECIO, s)) {
    if (sinMes) return pideMes;
    if (!tabla) return sinTabla;
    if (!esc) return { texto: sinDatos };
    const jornada = datos.reglas.horas_jornada;
    // arts. 17 y 18: una hora o menos no genera el plus; con más de 4 se cobra la jornada entera
    const umbral = ' Solo se cobra si trabajas más de 1 hora en ese tramo; con más de 4 horas se paga toda la jornada que hagas.';
    const enBruto = has(s, / (neto|neta|netos|netas) /) ? ' Es en bruto: el neto depende de tu IRPF y tu Seguridad Social.' : '';
    if (extraH) {
      const cat = tabla.quinquenios.find((x) => x.categoria === p.categoria);
      const nq = cat ? X.quinquenios(p.antiguedad, ymDatos, datos.reglas.años_por_quinquenio) : 0;
      const valor = (esc.calculo_horas_extra_mes + nq * (cat?.fijo_mes || 0)) * datos.reglas.pagas_al_año / datos.reglas.horas_año * (1 + datos.reglas.recargo_hora_extra);
      // con puntos TPP, la hora extra en el puesto también lleva el plus (art. 19), igual que en Mi nómina
      const tppH = tabla.tpp.find((x) => x.puntos === p.tpp)?.euros_hora || 0;
      const conTpp = tppH ? ` Si la haces en tu puesto se suma el plus tóxico, ${X.euros(tppH)}: unos ${X.euros(valor + tppH)}.` : '';
      const finde = has(s, PRECIOS[1].re) ? ` Si en sábado, domingo o festivo haces más de 1 hora, se suma el plus de ${X.euros(esc.plus_sdf_hora)} la hora: unos ${X.euros(valor + tppH + esc.plus_sdf_hora)} en total (con más de 4 h, el plus se cobra por toda la jornada que hagas).` : '';
      const noche = has(s, PRECIOS[0].re) ? ' Si es de noche, la app no calcula ningún recargo de nocturnidad sobre las horas extra: confírmalo en tu nómina.' : '';
      return { texto: `Tu hora extra (escalón ${p.escalon}${nq ? `, con ${plural(nq, 'quinquenio', 'quinquenios')}` : ''}) sale a unos ${X.euros(valor)}, con el recargo del 75 % (art. 23).${conTpp}${finde}${noche} También puedes compensarla: 1 hora extra da 2 horas de descanso.${enBruto}` };
    }
    if (tox) {
      const t = tabla.tpp.find((x) => x.puntos === p.tpp);
      return { texto: t ? `Tu plus tóxico, penoso y peligroso (${num(p.tpp)} ${p.tpp === 1 ? 'punto' : 'puntos'}) es de ${X.euros(t.euros_hora)} por hora: ${X.euros(t.euros_hora * jornada)} por jornada (art. 19).${enBruto}` : 'No tienes puntos TPP guardados. Si los cobras, ponlos en Ajustes > Mis datos de nómina.' };
    }
    if (conceptos.length > 1) {
      // puede preguntar por los dos por separado o por una jornada que reúne ambos: se dan las dos cosas
      const total = conceptos.reduce((v, x) => v + esc[x.campo], 0);
      return { texto: `En tu escalón ${p.escalon}, por hora: nocturnidad ${X.euros(esc.nocturno_hora)} y sábado, domingo o festivo ${X.euros(esc.plus_sdf_hora)} (por jornada de ${jornada} h: ${X.euros(esc.nocturno_hora * jornada)} y ${X.euros(esc.plus_sdf_hora * jornada)}). Si la jornada es a la vez de noche y en sábado, domingo o festivo se suman los dos: ${X.euros(total)} la hora, ${X.euros(total * jornada)} la jornada (arts. 17 y 18, tabla ${tabla.id}).${umbral}${enBruto}` };
    }
    return { texto: `${concepto.nombre} en tu escalón ${p.escalon} es de ${X.euros(esc[concepto.campo])}: ${X.euros(esc[concepto.campo] * jornada)} por una jornada de ${jornada} h (art. ${concepto.art}, tabla ${tabla.id}).${umbral}${enBruto}` };
  }

  // Lo mío
  if (has(s, / (mi|que|tengo|estoy) /) && has(s, / escalon /) && !has(s, / (convenio|tabla|consolid\w*|cambi\w*|sube|subir) /))
    return sinMes ? pideMes :  { texto: p ? `Tienes guardado el escalón ${p.escalon}${p.categoria ? ` (${p.categoria})` : ''}. Se cambia en Ajustes > Mis datos de nómina.` : SIN_DATOS };
  if (has(s, / (cuantos|cuando|mis|mi) /) && has(s, / (quinquenio|quinquenios) /)) {
    if (sinMes) return pideMes;
    if (!p?.antiguedad) return { texto: 'No tengo tu fecha de antigüedad. Ponla en Ajustes > Mis datos de nómina, o sube tu nómina.' };
    // Si se nombra un mes, se cuenta a esa fecha; si no, a día de hoy
    const conMes = nombraMes(s);
    const cuando = conMes ? ym : hoyYm;
    const cada = datos.reglas.años_por_quinquenio, n = X.quinquenios(p.antiguedad, cuando, cada);
    let sig = cuando;
    for (let i = 0; i < cada * 12 + 2 && X.quinquenios(p.antiguedad, sig, cada) === n; i++) { const d = new Date(+sig.slice(0, 4), +sig.slice(5), 1); sig = X.ymDe(d.getFullYear(), d.getMonth()); }
    return { texto: `Con antigüedad del ${p.antiguedad.split('-').reverse().join('/')}, ${conMes ? `en ${X.nombreMes(cuando)} tienes` : 'ahora tienes'} ${plural(n, 'quinquenio', 'quinquenios')}. El siguiente empieza en ${X.nombreMes(sig)} (art. 20).` };
  }
  if (has(s, / (irpf|retencion|seguridad social|cotizacion) /) && has(s, / (mi|tengo|me|cuanto|que) /)) {
    if (sinMes) return pideMes;
    const irpf = X.vigente(u.irpf, ymDatos);
    const ss = tabla?.ss_trabajador ? Object.values(tabla.ss_trabajador).reduce((a, v) => a + v, 0) + (tipo === 'eventual' ? (tabla.ss_desempleo_temporal ?? tabla.ss_trabajador.desempleo) - tabla.ss_trabajador.desempleo : 0) : null;
    const t = [];
    if (irpf) t.push(`IRPF: ${num(irpf.pct)} %${irpf.origen === 'nomina' ? ' (leído de tu nómina)' : ''}.`);
    else t.push('No tengo tu IRPF: sube tu nómina o ponlo en Mi nómina > Neto. Lo fija la empresa según tu situación y puede cambiar de un mes a otro.');
    const mia = X.vigente(u.ss, ymDatos); // el porcentaje puesto a mano manda, como en Mi nómina
    if (mia && !mia.auto) t.push(`Seguridad Social: ${num(mia.pct)} % (el porcentaje que has puesto tú) sobre la base de cotización.`);
    else if (ss !== null) t.push(`Seguridad Social del trabajador: ${num(Math.round(ss * 100) / 100)} % sobre la base de cotización.`);
    return { texto: t.join(' ') };
  }

  // Cuánto voy a cobrar
  const cuanto = has(s, / (cuanto|cuanta|que) .*(cobro|cobrare|cobrar|cobre|gano|ganare|ingreso|ingresare) /) || has(s, / (mi|la) nomina (de|del) /) ||
    has(s, / (cuanto|cuanta) .*(neto|bruto|sueldo|paga extra|de paga|la paga|mi paga) /) || has(s, / (mi) (sueldo|neto|bruto|salario|paga extra) /);
  if (!cuanto || !esDeUnMes(s)) return null;
  // «cuánto cobro de más» pregunta por una diferencia, no por el total
  if ((has(s, / mas /) || has(s, / menos /)) && !has(s, / (mas o menos|(mas|menos) (la |mi |las )?((proxima|siguiente|ultima) )?(paga|extra)) /)) return { texto: '¿Más o menos respecto a qué? Puedo decirte lo que sale un mes («cuánto cobro en marzo») o una paga («cuánto cobro de paga extra en marzo») y los comparas.' };
  // Un año sin mes («cuánto cobro en 2026») no se contesta con la previsión de otro periodo
  if (/ 20\d\d /.test(s) && !MESES.some((m) => s.includes(` ${m} `)) && !RELATIVO.test(s)) return { texto: 'Calculo mes a mes: dime de qué mes, por ejemplo «cuánto cobro en marzo».' };
  // «¿cuánto cobré?» sin decir cuándo: no se responde con una previsión
  if ((meses && RELATIVO.test(s) && / y /.test(s)) || meses > 1 || (sinMes && !/ 20\d\d /.test(s)) || (!meses && !nombraMes(s) && has(s, / (tenia|tenian|era|aplicaban|aplicaron|retenian|retuvieron|quitaban|quitaron|pagaban|cobraba|ganaba|cobre|gane|ingrese|cobrado|pagaron) /))) return pideMes;
  if (tipo !== 'eventual' && !u.params.length) return { texto: SIN_DATOS };
  if (!anios.includes(+ym.slice(0, 4))) return { texto: `Solo puedo calcular los meses con calendario cargado (${anios.join(', ')}).` };
  const r = calcular(ym);
  if (r.faltan === 'calendario') return { texto: 'No se ha podido cargar el calendario de ese año. Conéctate y vuelve a abrir la app.' };
  if (r.faltan === 'contratos') return { texto: 'Para calcular lo de un eventual necesito saber cuándo empezaste: ponlo en Mi nómina > Poner mis contratos.' };
  if (r.faltan) return { texto: r.faltan === 'tabla' ? `Todavía no tengo las tablas de sueldos de ${X.nombreMes(ym)}.` : `Para ${X.nombreMes(ym)} no tengo tus datos. Revisa Ajustes > Mis datos de nómina.` };
  // Una sola forma de contestar, se pregunte como se pregunte (solo la paga, sin ella o todo junto):
  // siempre se ven por separado la paga extra, el resto de la nómina y el total. Así no hay que adivinar cuál se pide.
  const paga = r.lineas.find((x) => x.id === 'paga');
  const extra = paga && paga.importe !== null ? paga.importe + (r.lineas.find((x) => x.id === 'descpaga')?.importe || 0) : null;
  let aparte = '';
  if (tipo === 'eventual') { if (has(s, / (paga|extra) /)) { const g = r.generado?.find((x) => x.concepto === 'Pagas extra'); aparte = `\nPagas extra: no están sumadas${g ? `; este mes generas unos ${X.euros(g.importe)}` : ''}. Se cobran en marzo, julio, octubre y diciembre o en el finiquito.`; } }
  else if (extra !== null) aparte = `\nPaga extra: ${X.euros(extra)} brutos. Resto de la nómina (sin la paga): ${X.euros(r.bruto - extra)} brutos.`;
  else if (has(s, / (paga|extra) /)) {
    aparte = paga ? `\n${paga.texto}` : `\nEn ${X.nombreMes(ym)} no hay paga extra: son en marzo, julio, octubre y diciembre.`;
  }
  const lineas = r.lineas.filter((x) => x.importe !== null).map((x) => `• ${x.concepto}: ${X.euros(x.importe)}`).join('\n');
  const delMes = X.tablaEn(ym, datos);
  const tablaDe = delMes && delMes.desde.slice(0, 4) < ym.slice(0, 4) ? ` Con las tablas de ${delMes.desde.slice(0, 4)}, hasta que haya convenio nuevo.` : '';
  // los mismos avisos que en «Mi nómina» (entrada a mitad de periodo, complementos no incluidos…)
  const avisos = r.avisos.length ? `\n\nA tener en cuenta:\n${r.avisos.map((x) => `• ${x}`).join('\n')}` : '';
  return { texto: `${tipo === 'eventual' ? 'Con los días apuntados, en' : 'Previsión de'} ${X.nombreMes(ym)}, en total: ${X.euros(r.bruto)} brutos${r.neto !== null ? ` y unos ${X.euros(r.neto)} netos` : ''}${r.incompleto ? ` (falta ${r.incompleto})` : ''}.${aparte}\n\n${lineas}${avisos}\n\nEs una estimación según tu calendario y tus datos.${r.neto === null ? ' Para ver el neto falta tu IRPF.' : ''}${tablaDe}` };
}
