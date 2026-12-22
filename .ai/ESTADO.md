# Estado del proyecto

PWA del calendario de relevos (GitHub Pages, repositorio público). Rama principal: `main`.

## Preparación Codex
- Revisión de Codex en GitHub (`@codex review`): activa, verificada el 16-dic-2026.
- Entorno de Codex Cloud (necesario para encargarle programación): PENDIENTE. Pedírselo al propietario en el mensaje inicial si se va a delegar programación.

## Comandos
- Pruebas: `npm test` → 92/92 batería del agente + 79/79 perfiles + 66/66 convenio/bajas/horario + 75/75 económico (22-dic).

## Estado actual
- Versión 2.2.0 EN PR (rama `claude/project-thread-qp1h28`), pendiente de OK de Adrián para integrar: menú lateral desplegable en móvil (3 rayas arriba a la izquierda; se abre también deslizando desde el borde izquierdo; ya NO se pasa de sección deslizando; en escritorio el menú sigue fijo) y sección nueva «Mi nómina» (`js/economico.js` motor puro, `js/vista-nomina.js` pantalla, `data/economico.json` tablas con vigencia). Los datos de la persona (escalón, categoría de quinquenios, fecha de antigüedad, puntos TPP, % IRPF y Seguridad Social opcionales) se guardan con «desde qué mes» y entran en la copia Excel. Confirmado con nómina real: salario del mes, antigüedad y paga extra. Marcado «estimación»: nocturnidad (noches × 8 h), plus festivo (días × 8 h), TPP, horas extra. NO incluido: descuento de salidas, pago en baja (art. 86), comparación con nómina subida (descartada por Adrián).
- Versión 2.1.0 PUBLICADA el 18-dic (PR #11): 25 días de oficina, horario por zona, bajas, agente con convenio sin IA, avisos arts. 23/31/34. El PDF del convenio NO se ha añadido a Documentación (pendiente de confirmar con Adrián).
- Versión 2.0.2 (perfiles Relevos / H. oficina / Eventual) PUBLICADA el 18-dic (PR #8). Empieza de cero: no migra datos de la v1.
- Apps Script desplegado por el propietario (18-dic) y `URL_REGISTRO` configurada en v2.0.1. Falta comprobar que llegan registros a la hoja. Opcional futuro: sección de administrador con clave comprobada en Apps Script.

## Pendiente (para más adelante)
- Quitar el botón temporal «Reiniciar la app» de Ajustes cuando acaben las pruebas.
- Próxima actualización «económica»: nóminas, lista de puestos con escalón, tablas salariales, contador por puesto (ya preparado `porPuesto()`), análisis del convenio (confirmar si las vacaciones de oficina son laborables o naturales: `VACACIONES_OFICINA` en `js/config.js`).
- Interfaz del jefe para asignar días a eventuales (modelo en `js/asignaciones.js`).
- Comprobación automática de PR y revisión de seguridad periódica.

## Falta para cerrar lo económico
1. Nómina MENSUAL real (con noches y festivos) para confirmar nocturnidad y plus festivo (¿por hora o por día?), horas extra y descuento de salidas/bajas.
2. Lista de puestos con puntos TPP y categoría de quinquenios de cada uno (hasta entonces el usuario los elige).
3. Escala de eventuales (art. 24) a validar.
4. Sistema sencillo para actualizar las tablas (cuando todo esté cerrado; hoy basta añadir una tabla con «desde» en `data/economico.json`).
5. Otros: sección de administrador (aplazada), quitar «Reiniciar la app», PDF del convenio en Documentación, lectura de PDF de nómina (aparcada).

## Historial (más reciente arriba, máx. 10 líneas)
- 2026-12-22: v2.2.0 preparada (menú lateral y «Mi nómina»); plan en `.ai/PLAN_2_2.md`.
- 2026-12-18: v2.1.0 publicada (convenio, bajas, 25 días, horario por zona).
- 2026-12-18: versión 2 (perfiles) publicada (PR #8); 3 revisiones de Codex, 6 fallos corregidos.
- 2026-12-16: añadido protocolo de coordinación Claude + Codex.
