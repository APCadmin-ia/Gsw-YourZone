// Textos de la ayuda guiada («?») de cada sección.
// Clave: sección o sección-tipo (calendario-relevos, calendario-oficina, calendario-eventual...).
// Cada paso: { sel: selector del bloque (vacío = tarjeta centrada), t: título, x: texto }.
// Los bloques se señalan con atributos data-id estables en el HTML.
const D = (id) => `[data-id="${id}"]`;

const comunesCal = [
  { sel: D('cal-meses'), t: 'Elige el mes', x: 'Toca «Mes» y desliza la rueda hasta el mes que quieras. Con «Todos» ves el año entero.' },
  { sel: D('cal-vista'), t: 'Calendario o lista', x: 'Cambia entre la cuadrícula del mes y una lista día a día.' },
];
const notas = { sel: D('cal-notas'), t: 'Mis notas', x: 'Apunta recordatorios. Si les pones fecha, te avisamos el día antes y ese mismo día.' };

export const RECORRIDOS = {
  inicio: [
    { sel: '', t: 'Bienvenido a GSW YourZone', x: 'Te enseñamos lo básico en unos pocos pasos. Toca la pantalla para seguir.' },
    { sel: D('menu-btn'), t: 'El menú', x: 'Toca las tres rayas para abrir el menú con las secciones: Calendario, Mi nómina, Agente, Documentación, Contactos, Sugerencias de mejora y Ajustes (los mandos ven además Mi equipo). También puedes abrirlo deslizando el dedo desde el borde izquierdo de la pantalla.' },
    { sel: D('nav'), t: 'Las secciones', x: 'Calendario, Mi nómina, Agente, Documentación, Contactos, Sugerencias de mejora y Ajustes. Toca una para ir a ella.' },
    { sel: D('ayuda-btn'), t: 'Ayuda en cada sección', x: 'Si tienes dudas, toca este botón y te explicamos la sección en la que estés.' },
  ],
  equipo: [
    { sel: '', t: 'Mi equipo', x: 'La sección de adjuntos y jefes de relevo. De momento con personas de ejemplo: no se envía nada a otros móviles.' },
    { sel: D('eq-menu'), t: 'Las secciones', x: 'Toca aquí para pasar de Hoy a Solicitudes, Eventuales o Empleados.' },
    { sel: D('eq-dia'), t: 'El día', x: 'Con las flechas miras otro día.' },
    { sel: D('eq-cifras'), t: 'De un vistazo', x: 'Toca una casilla para ver quién trabaja, quién falta o lo que queda por responder.' },
    { sel: D('eq-cal'), t: 'El calendario', x: 'Toca un día para ver el detalle. En eventuales, para varios días mantén pulsado uno y arrastra; si empiezas en uno ya seleccionado, se quitan.' },
    { sel: D('eq-eventuales'), t: 'Desplegables', x: 'Toca cada cuadro para abrirlo.' },
    { sel: D('eq-notas'), t: 'Notas', x: 'Mensajes entre adjuntos y jefes de relevo. Por ahora solo se guardan en este móvil.' },
  ],
  'calendario-relevos': [
    { sel: '', t: 'Tu calendario de relevos', x: 'Aquí ves qué turno tiene cada relevo cada día del año.' },
    { sel: D('cal-relevos'), t: 'Elige el relevo', x: 'Toca «Relevo» y desliza la rueda hasta la letra que quieras, o «Todos» para verlos juntos.' },
    ...comunesCal,
    { sel: D('rel-mes'), t: 'Tu mes', x: 'Arriba tienes tus noches, festivos y salidas del mes. Toca un día para ver quién trabaja y marcar un día libre, una salida o un cambio de turno.' },
    { sel: D('rel-libres'), t: 'Mis días libres', x: 'Los días libres por exceso de jornada que te quedan este año y los cambios que has marcado.' },
    { sel: D('bajas'), t: 'Mis bajas', x: 'Apunta cuándo empieza y termina una baja: esos días no cuentan como trabajados.' },
    notas,
  ],
  'calendario-oficina': [
    { sel: '', t: 'Tu calendario de oficina', x: 'Trabajas de lunes a viernes, con el horario de tu zona (se puede cambiar en Ajustes). Aquí apuntas tus vacaciones, tus horas extra y tus bajas.' },
    { sel: D('cal-modo'), t: 'Tu calendario o los relevos', x: '«Mi calendario» es el tuyo. En «Relevos» puedes consultar qué turno hace cada relevo.' },
    { sel: D('of-acciones'), t: 'Vacaciones y horas extra', x: 'Añade vacaciones (un día o un periodo) o apunta las horas extra de un día.' },
    ...comunesCal,
    { sel: D('of-mes'), t: 'Tu mes', x: 'Laborables, vacaciones y horas extra del mes. Toca un día para marcarlo de vacaciones o apuntar horas.' },
    { sel: D('of-vacaciones'), t: 'Mis vacaciones', x: 'Cuántos días te quedan este año y los periodos que ya has elegido.' },
    { sel: D('of-horas'), t: 'Horas extra', x: 'El total de horas extra del mes que elijas y la lista de días.' },
    { sel: D('bajas'), t: 'Mis bajas', x: 'Apunta cuándo empieza y termina una baja: esos días no cuentan como trabajados ni gastan vacaciones.' },
    notas,
  ],
  'calendario-eventual': [
    { sel: '', t: 'Tus días de trabajo', x: 'Apunta los días que te asignan o que ya has trabajado. La app sabe sola el relevo, si es noche y si es festivo.' },
    { sel: D('cal-modo'), t: 'Tus días o los relevos', x: '«Mis días» es tu calendario. En «Relevos» ves qué turno hace cada relevo.' },
    { sel: D('ev-anadir'), t: 'Añadir día trabajado', x: 'Elige la fecha (o varias), el turno, la zona y el puesto que cubres: el escalón se pone solo. También puedes tocar un día del calendario.' },
    ...comunesCal,
    { sel: D('ev-mes'), t: 'Tu mes', x: 'Los días con borde de rayas están pendientes; los rellenos, ya trabajados. Cambia solo según pasan los días.' },
    { sel: D('ev-contador'), t: 'Mi contador', x: 'Elige un mes y ve cuántos días, mañanas, tardes, noches y festivos llevas.' },
    { sel: D('ev-proximos'), t: 'Próximos días', x: 'Los días que tienes por delante. Toca el lápiz para cambiar la fecha o el turno si te lo cambian.' },
    notas,
  ],
  nomina: [
    { sel: '', t: 'Mi nómina', x: 'Aquí ves lo que te correspondería cobrar cada mes, concepto a concepto, y por qué.' },
    { sel: D('nom-mes'), t: 'Elige el mes', x: 'Cambia de mes para ver su desglose. Los meses que aún no han llegado son una previsión.' },
    { sel: D('nom-total'), t: 'El desglose', x: 'Toca el cuadro para ver el desglose. En cada línea, la flechita junto al título explica cómo se ha calculado. Las que ponen «estimación» son previsión.' },
    { sel: D('nom-irpf'), t: 'Neto', x: 'Abre el cuadro y escribe el IRPF que te retienen: verás lo que te queda. La Seguridad Social se calcula sola.' },
    { sel: D('nom-subir'), t: 'Comprueba tu nómina', x: 'Sube tu nómina en Documentación > Mis nóminas: se lee en tu móvil, se guarda solo ahí, te rellena tus datos y te dice si los precios coinciden con las tablas.' },
    { sel: D('nom-datos'), t: 'Mis datos', x: 'Con qué datos se ha calculado. Se piden una sola vez al registrarte; si cambian, los cambias en Ajustes.' },
  ],
  agente: [
    { sel: '', t: 'El agente', x: 'Pregunta con tus palabras sobre el calendario, tus días o cómo usar la app. Responde al momento, sin conexión.' },
    { sel: D('ag-sugerencias'), t: 'Ejemplos', x: 'Toca una pregunta de ejemplo para probar.' },
    { sel: D('ag-entrada'), t: 'Escribe aquí', x: 'Por ejemplo: «qué turno tiene el C el sábado» o «cómo cambio de relevo».' },
  ],
  documentacion: [
    { sel: '', t: 'Documentación', x: 'Documentos importantes de la fábrica, disponibles aunque no tengas conexión.' },
    { sel: D('doc-calendarios'), t: 'Calendarios', x: 'El calendario oficial de relevos. Puedes ampliarlo o descargar el PDF.' },
    { sel: D('doc-nominas'), t: 'Mis nóminas', x: 'Pulsa «Subir nómina» con el PDF original: se guarda solo en este móvil, se lee sola y se compara con las tablas. Con el botón de la marca la vuelves a comprobar cuando quieras.' },
  ],
  ajustes: [
    { sel: '', t: 'Ajustes', x: 'Tu perfil, tus datos y cómo se ve la app.' },
    { sel: D('aj-perfil'), t: 'Mi perfil', x: 'Toca para abrirlo: nombre, tipo de trabajador, zona y puesto. En «Cambio de puesto» cambias de relevo, de zona o de tipo.' },
    { sel: D('aj-nomina'), t: 'Mis datos de nómina', x: 'Tu puesto, escalón, antigüedad y puntos TPP. Si cambian, cámbialos aquí desde el mes que toque.' },
    { sel: D('aj-datos'), t: 'Mis datos', x: 'Descarga una copia en Excel de tus datos o cárgala de nuevo cuando la necesites.' },
    { sel: D('aj-apariencia'), t: 'Apariencia', x: 'Tema claro u oscuro y tamaño del texto.' },
  ],
  sugerencias: [
    { sel: '', t: 'Sugerencias de mejora', x: 'Propón mejoras para la fábrica. Tus datos se rellenan solos.' },
    { sel: D('su-crear'), t: 'Crear sugerencia', x: 'Elige el tipo y cuenta qué pasa y qué propones. Se guarda sola como borrador mientras escribes.' },
    { sel: D('su-mias'), t: 'Mis sugerencias', x: 'Aquí ves la fecha, el título y el estado de cada una. El envío se activará en una próxima actualización.' },
  ],
  contactos: [
    { sel: '', t: 'Contactos', x: 'Los números internos de la empresa y los tuyos, a un toque.' },
    { sel: D('co-buscar'), t: 'Buscar', x: 'Escribe un nombre o un número.' },
    { sel: D('co-nuevo'), t: 'Añadir contacto', x: 'Guarda nombre y número. Solo se quedan en tu móvil.' },
    { sel: D('co-oficial'), t: 'Números de la empresa', x: 'La lista oficial aparecerá aquí cuando la tengamos.' },
  ],
};
