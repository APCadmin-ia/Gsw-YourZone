# Estado del proyecto

PWA del calendario de relevos (GitHub Pages, repositorio público). Rama principal: `main`.

## Preparación Codex
- Revisión de Codex en GitHub (`@codex review`): activa, verificada el 16-dic-2026.
- Entorno de Codex Cloud (necesario para encargarle programación): PENDIENTE. Pedírselo al propietario en el mensaje inicial si se va a delegar programación.

## Comandos
- Pruebas: `npm test` (batería, perfiles, convenio, económico, nómina en PDF, v3, sugerencias, eventuales e informe; todas en verde).
- Publicar un paquete del administrador: `node tools/aplicar_paquete.mjs <paquete.json>`, revisar el diff, subir VERSION y abrir PR.

## Estado actual
- Versión 3.6.2 (30-dic), publicación aprobada por el propietario: en ordenador, los desplegables de Ajustes y Documentación ya no se montan unos sobre otros (`grid-auto-rows: max-content`; solo estilo, sin revisión de Codex).
- Versión 3.6.1 (30-dic), pedida por el propietario: en ordenador, el menú lateral es algo más ancho y «Sugerencias de mejora» cabe en una línea (solo estilo; sin revisión de Codex).
- Versión 3.6.0 (29-dic), pedida por el propietario: «Hoy» con desplegables cerrados; «Solicitudes» con calendario, filtro de zona (el adjunto solo responde las suyas) y lista desplegable; «Eventuales» con lista (disponibilidad y días del mes); ficha de cada empleado (saldo de días libres y salidas, de ejemplo); sin textos explicativos. Comprobado que adjunto y jefe piden sus días libres y salidas desde su Calendario como cualquier persona a relevos (sin envío todavía). Siguiente: conexiones; NO empezar sin el OK del propietario.
- Versión 3.5.0 (29-dic), pedida por el propietario: «Mi equipo» con menú desplegable de secciones, «Hoy» (día a elegir, casillas pulsables, eventuales con puesto, notas entre mandos solo en el móvil), calendario para asignar eventuales (tocar un día; mantener 450 ms y arrastrar para seleccionar o quitar varios), adjunto y jefe de relevo como opciones de registro, y administrador → «App por tipo de registro» (`js/vista-previa.js`: claves `vp.<tipo>.*` y bases de datos aparte, sin envíos; `vp.equipo` común a adjunto y jefe). Se han quitado «Probar como» y «Ver lo que ve la persona». Sigue con personas inventadas; no hay todavía vista del empleado o eventual de lo que asigna el mando.
- Versión 3.4.0 PUBLICADA (28-dic, PR #24): sección «Mi equipo» para jefes de relevo y adjuntos («Soy mando» en el registro o en Ajustes → Mi perfil). Personas INVENTADAS y todo local (`gsw2.equipo`): las conexiones (solicitudes reales, avisos, eventuales) van juntas en una actualización posterior. Antes de usar datos reales hace falta validar quién es mando. Acceso de pruebas: administrador → Estado de la app → «Mi equipo». Queda fuera: jefes de zona; el flujo real de pedir días del empleado.
- Versión 3.3.0 PUBLICADA (28-dic, PR #23), con el OK del propietario. Codex sin P0/P1 en f457b51; 609 pruebas en verde.
  - Informe del mes en PDF (`js/pdf.js`, `js/informe.js`), aviso de lo que la nómina no trae, anular día (eventual) y tope de 16 h, historial de relevos por fecha (`relevoEn`), novedades y recordatorio de copia, retoques visuales.
  - No hecho: calendario 2026 (la app arranca en 2027; el propietario debe pasar PDF o imagen y hay que leerlo sin errores), prorrateo por fecha de entrada y horas extra de oficina frente a nómina (faltan nóminas de ejemplo). Los PDF de nóminas no van en la copia Excel.
- Versión 3.2.0 PUBLICADA (27-dic, PR #22): app adaptada a EVENTUALES. Sin puesto ni escalón fijos: se apuntan en cada día (zona, puesto, TPP, horas, extra); el escalón sale del puesto y del tramo (`js/eventual-reglas.js`, art. 24; meses naturales o 120 días, lo que llegue antes); antigüedad por contratos (`gsw2.eventual`, art. 20). Mi nómina por horas (`js/eventual-nomina.js`, salario-hora art. 14); pagas extra y vacaciones aparte, sin sumar.
  - **SIN COMPROBAR con ninguna nómina real de eventual** (pedir una al propietario): pago por hora, pagas, vacaciones y lectura del PDF. Dudas de convenio: la disposición novena clasifica a «eventuales y apoyo» en nivel 9; la app sigue la escala de nuevo ingreso del art. 24. No está claro cómo se combinan meses y 120 días.
  - Los puntos TPP por puesto no están en el convenio: se recuerdan los que ponga la persona. El calendario solo tiene 2027: no se pueden apuntar días anteriores.
- Versión 3.1.0 PUBLICADA (27-dic, PR #21): sección «Sugerencias de mejora» (fábrica) SIN ENVÍO (`URL_SUGERENCIAS` vacía: Enviar guarda un borrador) y corrección de antigüedad en mes parcial.
  - **SIGUIENTE ACTUALIZACIÓN (recordárselo al propietario): activar el envío.** Desde un ordenador: pegar `apps-script/Code.gs`, ejecutar `prepararSugerencias` (llega un correo de prueba con PDF), publicar versión nueva de la implementación; poner `URL_SUGERENCIAS = URL_REGISTRO`, probar de principio a fin y restaurar en los textos (cabecera, ayuda, agente) que ya se envía.
  - P2 pendientes: reintento periódico del correo, agrupar el autoguardado, conflicto entre pestañas. La copia en Excel no incluye las sugerencias.
  - Futuro (no hacer aún): mandos con acceso propio y contraseñas comprobadas en servidor; correo y almacenamiento internos de la fábrica.
- Versión 3.0.0 PUBLICADA el 27-dic (PR #20). El propietario autorizó publicar sin el visto bueno final de Codex (sin cupo); quedan sin revisar por Codex los últimos cambios:
  - Ajustes en apartados plegados; fuera el cuadro de Calendario y el de Ayuda.
  - Sección Contactos: propios en el móvil (`gsw2.contactos`, van en la copia Excel) y lista oficial `data/contactos.json` VACÍA. **Pendiente: recordar al propietario que consiga la lista de números internos.**
  - Las nóminas se suben en Documentación y se leen solas; Mi nómina ya no tiene tarjeta de subida.
  - Sección oculta de administrador (tocar 5 veces la versión al final de Ajustes; clave vacía, `CLAVE_ADMIN_SHA256`). Sin Drive: lo cargado vale solo en ese móvil hasta publicar el paquete. Calendarios nuevos: `data/calendario_AAAA.json` + `data/indice.json`.
  - Económico (auditoría de Codex): líneas repetidas del PDF, mes incompleto, importe de Seguridad Social, accidente de trabajo al 100 %, TPP en vacaciones, plus SDF en horas extra de fin de semana (oficina), base de baja sin mes anterior, total marcado como incompleto si falta la paga.
  - Agente: responde sobre contactos y sobre la nómina propia (`js/agente-datos.js`).
  - Límites conocidos (avisados o a propósito): no se reparte sueldo ni pagas por fecha de entrada (sale un aviso); el agente solo da importes a preguntas claras; vacaciones con 2,67 h de nocturnidad por día (nóminas reales) y festivo según el art. 26 con el calendario del año.
  - Pendiente tras las revisiones de Codex (siguiente versión): puntos TPP de vacaciones que cruzan de mes según el inicio (art. 26).
  - Fuera a propósito: paga de beneficios (decisión del propietario) y complemento de baja del art. 86 (se avisa).
- Versiones 2.4.0 a 2.9.0 PUBLICADAS (25 y 26-dic).
- Versión 2.3.0 PUBLICADA (22 dic): los datos de nómina se piden UNA vez en el registro (puesto de una lista por zona, antigüedad, puntos TPP) y se cambian en Ajustes → «Mis datos de nómina» (y en «Cambiar de puesto o zona»). Al elegir el puesto se rellenan solos el escalón y la categoría de quinquenios (`data/puestos.json` sale de la disposición novena del convenio: nivel + categoría; las marcadas `revisar` son propuestas). Los quinquenios se cuentan solos por la antigüedad. TPP solo con el número. PDF del convenio en Documentación (`docs/convenio_colectivo_gsw_2024_2026.pdf`). Mi nómina ya no pide datos: avisa si faltan.
- Versión 2.2.0 PUBLICADA el 22-dic (PR #12): menú lateral y «Mi nómina» (`js/economico.js` motor puro, `js/vista-nomina.js`, `data/economico.json` con vigencias). Confirmado con nómina real: salario, antigüedad y paga extra. «Estimación»: nocturnidad, plus festivo, TPP, horas extra. No incluido: descuento de salidas, pago en baja (art. 86).
- Versión 2.1.0 PUBLICADA el 18-dic (PR #11): 25 días de oficina, horario por zona, bajas, agente con convenio sin IA, avisos arts. 23/31/34. El PDF del convenio NO se ha añadido a Documentación (pendiente de confirmar con el propietario).
- Versión 2.0.2 (perfiles Relevos / H. oficina / Eventual) PUBLICADA el 18-dic (PR #8). Empieza de cero: no migra datos de la v1.
- Apps Script desplegado por el propietario (18-dic) y `URL_REGISTRO` configurada en v2.0.1. Falta comprobar que llegan registros a la hoja. Opcional futuro: sección de administrador con clave comprobada en Apps Script.

## Pendiente (para más adelante)
- Lista oficial de números internos (la consigue el propietario).
- Clave del administrador (ahora vacía).
- Nómina real de un eventual para validar el cálculo; puntos TPP por puesto; paga de beneficios.

## Falta para cerrar lo económico
1. Nómina MENSUAL real (con noches y festivos) para confirmar nocturnidad y plus festivo (¿por hora o por día?), horas extra y descuento de salidas/bajas.
2. Lista de puestos con puntos TPP y categoría de quinquenios de cada uno (hasta entonces el usuario los elige).
3. Escala de eventuales (art. 24) a validar.
4. Sistema sencillo para actualizar las tablas (cuando todo esté cerrado; hoy basta añadir una tabla con «desde» en `data/economico.json`).
5. Automatizar retención de IRPF y Seguridad Social (hoy las pone el usuario). Otros: sección de administrador (aplazada), quitar «Reiniciar la app», lectura de PDF de nómina (aparcada).

## Historial (más reciente arriba, máx. 10 líneas)
- 2026-12-25: v2.4.0 PUBLICADA (PR 14; solo visual, sin cambios de datos): bloque «Tema visual 2.4» al final de `css/app.css` (relieve, sombras, degradados, calendario con bisel, menú en cascada, hoja con desenfoque, total de Mi nómina destacado con cuenta animada, entrada de secciones, reduced-motion) + accesibilidad tras Codex (contraste T/V/N, foco y Escape en la hoja, paneles inactivos `inert`, scroll que respeta reducir movimiento, selectores de archivo con teclado). Auditoría en `.ai/AUDITORIA_VISUAL.md`. Pendiente económico (recordar el 26 dic): nómina mensual real, cobro en baja, puntos TPP por puesto, escala de eventuales, IRPF/SS automáticos, sistema de actualizar tablas.
- 2026-12-22: v2.3.0 preparada (datos de nómina en el registro, puestos con escalón y categoría, convenio en Documentación).
- 2026-12-22: v2.2.0 preparada (menú lateral y «Mi nómina»); plan en `.ai/PLAN_2_2.md`.
- 2026-12-18: v2.1.0 publicada (convenio, bajas, 25 días, horario por zona).
- 2026-12-18: versión 2 (perfiles) publicada (PR #8); 3 revisiones de Codex, 6 fallos corregidos.
- 2026-12-16: añadido protocolo de coordinación Claude + Codex.

- 2026-12-25: v2.5.0 PUBLICADA (26 dic): calendario con cuadro «Filtros» (cajas Relevo y Mes que abren una hoja con ruedas deslizables, `rueda()` en `js/ui.js`), textos explicativos quitados de desplegables y cabeceras (ya están en el «?» de cada sección), fondo con profundidad y movimiento sutil (`.fondo-vivo` en `index.html` + final de `css/app.css`).

- 2026-12-26: v2.6.0 PUBLICADA (26 dic, PR 16): «Mi nómina» con lo aprendido de 7 nóminas reales (2025-26): descuento por ausencias (bajas y salidas, por hora: sueldo÷157,5), plus medio de vacaciones, baja por enfermedad común (60 % de la base reguladora = cotización del mes anterior ÷ 30, días 1-15), descuento de paga (1/120 por día de baja; salidas reducen la paga), Seguridad Social automática (6,50 % en 2026 sobre remuneración + prorrata de 5 pagas + días de baja al 100 %). IRPF lo sigue poniendo el usuario. Contrastado al céntimo en `test/economico.mjs` (104 pruebas). Hallazgos en `/mnt/project-files/economico/hallazgos_nominas.md` (fuera del repo; sin datos personales). Falta: horas de TPP en meses con vacaciones, accidentes de trabajo (100 %), escala de eventuales (art. 24), sistema para actualizar tablas.
- 2026-12-26: v2.7.0 PUBLICADA (26 dic, PR 17): «Mi nómina» más visual. Cuadros plegables «Bruto» y «Neto» (cerrados por defecto, solo se ve el total; al abrir, desglose con el total resaltado al final), cada concepto con flechita que despliega su explicación, avisos plegados, IRPF editable y Seguridad Social (automática, con opción de cambiarla) dentro del Neto, etiqueta «estimación» más pequeña y solo en previsiones. Sin cambios de cálculo. Siguiente: v2.8 = subir la nómina (PDF leído en el móvil, sin guardar datos personales) para rellenar escalón, quinquenios, TPP e IRPF y comparar con el cálculo de la app.
- 2026-12-26: v2.8.0 PUBLICADA (26 dic, PR 18): «Comprobar mi nómina». Se sube el PDF en Mi nómina; se lee en el móvil con pdf.js (`vendor/pdfjs/`, se carga solo al usarlo; no se envía ni se guarda). `js/nomina-pdf.js`: `analizarTexto` saca mes, escalón, categoría, antigüedad, TPP, IRPF % y Seguridad Social (solo números); `comprobar` compara sueldo, antigüedad, nocturnidad, festivo, TPP y % de Seguridad Social con las tablas (verde ≤0,50 €, amarillo ≤5 €, rojo más) y propone los datos; el usuario pulsa «Usar estos datos». Probada con las 7 nóminas reales (fuera del repo) y con textos inventados en `test/nomina-pdf.mjs`. Limitaciones: solo hay tablas desde 2026 (en 2025 solo rellena datos); con bajas/ausencias solo compara precios; no se compara con el calendario porque solo hay calendario de 2027. Pendiente: comparar cantidades con el calendario cuando haya calendario del año de la nómina.
- 2026-12-26: v2.9.0 EN PR (pendiente de OK del propietario): la nómina pasa a ser la forma principal de rellenar datos (botón «Rellenar con mi nómina» en `js/campos-economicos.js`: registro, cambio de puesto y «Mis datos»; en Mi nómina sin datos sale primero «Empieza con tu nómina»); el IRPF leído se guarda con origen `nomina` y se muestra de qué mes es; aviso «Previsión con las tablas de 2026» mientras no haya tablas del año. Siguiente: modo administrador para subir tablas y calendarios nuevos (pendiente de decidir: vía Drive/Apps Script con clave, o pasando los archivos a Claude).
