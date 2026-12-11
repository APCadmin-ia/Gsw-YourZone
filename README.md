# GSW YourZone

App web instalable (PWA) con el calendario de relevos de Global Steel Wire: calendario por relevo y mes, agente de preguntas sin IA, documentación y ajustes. Funciona sin conexión y se actualiza sola.

## Estructura
- `index.html`, `css/app.css`, `js/app.js`: interfaz (secciones Calendario, Agente, Documentación, Ajustes).
- `js/datos.js`: carga y consultas del calendario.
- `js/agente.js`: agente por reglas (fechas, relevos, turnos e intenciones). Responde siempre desde el calendario.
- `js/usuario.js` + `js/config.js`: perfil local y registro de uso en Google Sheets (`URL_REGISTRO`).
- `data/calendario_AAAA.json`: transcripción del calendario (formato abajo).
- `apps-script/Code.gs`: script para la hoja de Google de usuarios.
- `sw.js`: caché sin conexión. **Sube `VERSION` en cada publicación.**

## Añadir el calendario de un año nuevo
1. Copia `data/calendario_2027.json` como `data/calendario_2028.json` y cambia `año`, `festivos` y las líneas de turnos.
   Cada relevo tiene una línea por mes (`"01"`…`"12"`) con una letra por día: `M` mañana, `T` tarde, `N` noche, `L` libre, `V` vacaciones.
2. Añade `2028` a `ANIOS` en `js/datos.js` y el archivo a la lista de `sw.js`; sube `VERSION`.
3. La app valida el archivo al cargarlo y avisa si una línea no tiene los días correctos.

## Probar el agente
`node test/prueba.mjs "qué turno tengo el viernes"`
