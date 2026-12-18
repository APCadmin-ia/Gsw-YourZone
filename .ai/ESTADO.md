# Estado del proyecto

PWA del calendario de relevos (GitHub Pages, repositorio público). Rama principal: `main`.

## Preparación Codex
- Revisión de Codex en GitHub (`@codex review`): activa, verificada el 16-dic-2026.
- Entorno de Codex Cloud (necesario para encargarle programación): PENDIENTE. Pedírselo al propietario en el mensaje inicial si se va a delegar programación.

## Comandos
- Pruebas: `npm test` → 92/92 batería del agente + 79/79 perfiles + 61/61 convenio/bajas/horario (18-dic).

## Estado actual
- Versión 2.1.0 EN PR (rama `claude/project-thread-qp1h28`), pendiente de OK de Adrián para integrar: vacaciones de oficina 25 días laborables; horario de oficina por zona (fábrica / oficinas generales, verano y agosto automáticos, editable en Ajustes); bajas (IT) para relevos y oficina (`js/bajas.js`, `js/vista-bajas.js`, entran en la copia Excel); agente que contesta con el convenio sin IA (`js/convenio.js` + `data/convenio.json` generado con `tools/extraer_convenio.py`: permisos del Anexo 5, ~25 temas redactados y búsqueda de fragmentos); avisos de horas extra, cambio de turno (art. 31) y exceso de jornada (art. 34). `Code.gs` NO cambia. El PDF del convenio NO se ha añadido a Documentación (pendiente de confirmar con Adrián).
- Versión 2.0.2 (perfiles Relevos / H. oficina / Eventual) PUBLICADA el 18-dic (PR #8). Empieza de cero: no migra datos de la v1.
- Apps Script desplegado por el propietario (18-dic) y `URL_REGISTRO` configurada en v2.0.1. Falta comprobar que llegan registros a la hoja. Opcional futuro: sección de administrador con clave comprobada en Apps Script.

## Pendiente (para más adelante)
- Quitar el botón temporal «Reiniciar la app» de Ajustes cuando acaben las pruebas.
- Próxima actualización «económica»: nóminas, lista de puestos con escalón, tablas salariales, contador por puesto (ya preparado `porPuesto()`), análisis del convenio (confirmar si las vacaciones de oficina son laborables o naturales: `VACACIONES_OFICINA` en `js/config.js`).
- Interfaz del jefe para asignar días a eventuales (modelo en `js/asignaciones.js`).
- Comprobación automática de PR y revisión de seguridad periódica.

## Siguiente paso acordado
1. Sección de administrador oculta con clave comprobada en Apps Script (usuarios, contadores por tipo y zona, sugerencias y errores).
2. Mapa económico en conjunto: archivo de datos editable (escalones 6-21, nocturno, SDF, PPT, horas extra, antigüedad, pagas; tablas 2025-26 por aportar). Lista de puestos y zonas (Anexo 4).
3. Quitar el botón temporal «Reiniciar la app».

## Historial (más reciente arriba, máx. 10 líneas)
- 2026-12-18: v2.1.0 preparada (convenio, bajas, 25 días, horario por zona).
- 2026-12-18: versión 2 (perfiles) publicada (PR #8); 3 revisiones de Codex, 6 fallos corregidos.
- 2026-12-16: añadido protocolo de coordinación Claude + Codex.
