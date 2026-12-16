# AGENTS.md

GSW YourZone: PWA estática (HTML/CSS/JS, sin build) con el calendario de relevos. Ver `README.md`. Estado y continuidad: `.ai/ESTADO.md`.

**Producción:** repositorio público publicado con GitHub Pages; cada push o merge a `main` publica la app. Integrar en `main` = desplegar: requiere OK explícito del propietario. No incluir datos personales en el repositorio (es público).

## Comandos
- Pruebas: `npm test` (batería del agente, sin dependencias).
- Probar una pregunta: `node test/prueba.mjs "qué turno tengo el viernes"`.
- Al publicar: subir `VERSION` en `sw.js`.

## Protocolo Claude + Codex

Propietario no técnico; no lee estos archivos. Comunicación en PR, comentarios y commits: español, conciso.

### Roles
- **Claude** (Anthropic): cerebro y responsable principal. Diseña, implementa, prueba, abre PR, evalúa revisiones, integra en `main`.
- **Codex** (OpenAI): revisor independiente y analista. Asume el análisis pesado: revisiones con foco (`@codex review for <objetivo>`: pruebas que faltan, casos límite, regresiones, rendimiento; `@codex security review`) y segundas opiniones de diseño. También ejecuta encargos de programación que Claude le lanza con `codex exec --cloud`: trabaja en ramas `codex/<tarea>`, respeta el alcance indicado, ejecuta las comprobaciones y abre PR. No integra en `main`.
- Punto de encuentro: GitHub (PR y sus comentarios). Sin copia/pega manual entre agentes.

### Flujo
1. Claude trabaja en rama `claude/<tarea>` → PR contra `main` con: qué cambia, riesgo, pruebas ejecutadas.
2. Cambio funcional → Claude comenta `@codex review` (con foco si procede). Cambios triviales (texto, estilo, docs) no se revisan.
3. Claude verifica cada hallazgo de Codex: corrige lo justificado; lo que descarte, lo explica con evidencia en el hilo.
4. Integra en `main` solo tras la «Verificación obligatoria» de abajo. Después actualiza `.ai/ESTADO.md`.

### Normas
- Nunca empujar directamente a `main`. No tocar ramas de otros (p. ej. `noche/*`) salvo petición.
- No exponer secretos. No añadir servicios de pago, despliegues ni publicaciones sin autorización del propietario.

### Verificación obligatoria antes de integrar en `main`
Objetivo: que ninguna actualización rompa la app ni borre o sustituya contenido sin querer. Antes de cada merge, sin excepciones:
1. **Base actual:** la rama parte del `main` vigente justo antes de integrar (si `main` avanzó, actualizar la rama y repetir las comprobaciones). Nunca pisar cambios ajenos.
2. **Archivos existentes:** revisar el diff completo contra `main`. Cada archivo existente modificado, sustituido, renombrado o borrado debe estar justificado en el PR; nada se pierde sin querer (contenido, configuración, datos, recursos).
3. **Ediciones sobre el original:** modificar siempre sobre la versión actual del archivo; nunca sustituirlo por una versión reconstruida, parcial o de memoria.
4. **Comprobaciones del proyecto** (build, tipos, pruebas; ver cabecera o estado) sobre la versión exacta que se integra, en verde.
5. **Revisión de Codex** en cambios funcionales sobre ese mismo commit, sin P0/P1 abiertos; commits posteriores a la revisión se revisan según su riesgo.
6. **Después de integrar:** confirmar que la compilación o el despliegue terminó bien y que la app o web arranca. Si algo falla: revertir de inmediato (PR de reversión) y avisar al propietario.
Cambios solo de documentación para agentes: aplican 1–3; 4–5 no son necesarios.

### Code Review Rules
- Prioriza: errores funcionales, casos límite, pérdida o corrupción de datos del usuario, seguridad y privacidad, regresiones, pruebas que faltan.
- Formato por hallazgo: `[P0|P1] archivo:línea — problema — impacto — evidencia o caso que falla — arreglo sugerido`.
- Señala cualquier archivo existente borrado, sustituido o recortado sin justificación en el PR (P1 si puede romper la app o perder contenido).
- Indica qué no pudiste verificar. Si no hay hallazgos, dilo en una línea.
- No comentes estilo ni preferencias salvo que causen un fallo.
