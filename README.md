# GSW YourZone

App web instalable (PWA) con el calendario de relevos de Global Steel Wire: calendario por relevo y mes, agente de preguntas sin IA, documentación y ajustes. Funciona sin conexión y se actualiza sola.

## Estructura
- `index.html`, `css/app.css`, `js/app.js`: interfaz (menú lateral con Calendario, Mi nómina, Agente, Documentación, Ajustes). `js/ui.js`: utilidades comunes.
- `js/economico.js`, `js/vista-nomina.js`, `data/economico.json`: sección «Mi nómina» (tablas con fecha de vigencia; pruebas en `test/economico.mjs`). `data/puestos.json` + `js/puestos.js` + `js/campos-economicos.js`: puestos por zona con su escalón y categoría de quinquenios..
- Perfiles (v2): Relevos, H. oficina y Eventual. `js/zonas.js` (lista interna de zonas y tipos), `js/usuario.js` (perfil y registro de uso).
- `js/personal.js` (relevos: cambios, notas, nóminas), `js/oficina.js` + `js/vista-oficina.js` (vacaciones y horas extra), `js/bajas.js` + `js/vista-bajas.js` (bajas), `js/convenio.js` + `data/convenio.json` (agente y convenio; se regenera con `tools/extraer_convenio.py`), `js/eventual.js` + `js/vista-eventual.js` (días trabajados o asignados), `js/eventual-reglas.js` (escalón y antigüedad), `js/eventual-nomina.js` (cálculo) y `js/eventual-contratos.js`.
- `js/informe.js` + `js/pdf.js` (informe del mes en PDF).
- `js/equipo.js` + `js/vista-equipo.js` (sección «Mi equipo» de mandos; datos de ejemplo hasta que haya conexiones).
- `js/vista-previa.js`: «App por tipo de registro» (administrador): la app como otra persona, con lo guardado aparte y sin enviar nada. Debe importarse la primera en `js/app.js`.
- `js/sugerencias.js` (modelo y base de datos), `js/sugerencias-envio.js` (único que conoce el destino), `js/vista-sugerencias.js`: sección «Sugerencias de mejora» de la fábrica. El buzón está en `apps-script/Code.gs` (tras pegarlo: ejecutar `prepararSugerencias` y publicar versión nueva de la implementación).
- `js/copia.js` + `js/excel.js`: descargar y cargar los datos del perfil en Excel.
- `js/agente.js` (calendario) y `js/agente-personal.js` (datos de la persona y dudas de la app): agente por reglas, sin IA.
- `js/recorrido.js` + `js/ayuda.js`: ayuda guiada «?» por sección.
- `js/asignaciones.js`: PREPARADO para la futura interfaz del jefe (no se carga todavía).
- `js/config.js`: versión, URL de la hoja, horario y vacaciones de oficina, límites.
- `data/calendario_AAAA.json`: transcripción del calendario (formato abajo).
- `apps-script/Code.gs`: script para la hoja de Google de usuarios.
- `sw.js`: caché sin conexión. **Sube `VERSION` en cada publicación** (y en `js/config.js`).

## Añadir el calendario de un año nuevo
1. Copia `data/calendario_2027.json` como `data/calendario_2028.json` y cambia `año`, `festivos` y las líneas de turnos.
   Cada relevo tiene una línea por mes (`"01"`…`"12"`) con una letra por día: `M` mañana, `T` tarde, `N` noche, `L` libre, `V` vacaciones.
2. Añade `2028` a `ANIOS` en `js/datos.js` y el archivo a la lista de `sw.js`; sube `VERSION`.
3. La app valida el archivo al cargarlo y avisa si una línea no tiene los días correctos.

## Pruebas
- `npm test`: batería del agente y pruebas de perfiles, Excel y asignaciones.
- Probar una pregunta: `node test/prueba.mjs "qué turno tengo el viernes"`
