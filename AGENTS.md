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
- **Codex** (OpenAI): revisor independiente y analista. Asume el análisis pesado: revisiones con foco (`@codex review for <objetivo>`: pruebas que faltan, casos límite, regresiones, rendimiento; `@codex security review`) y segundas opiniones de diseño. No integra en `main`.
- Punto de encuentro: GitHub (PR y sus comentarios). Sin copia/pega manual entre agentes.

### Flujo
1. Claude trabaja en rama `claude/<tarea>` → PR contra `main` con: qué cambia, riesgo, pruebas ejecutadas.
2. Cambio funcional → Claude comenta `@codex review` (con foco si procede). Cambios triviales (texto, estilo, docs) no se revisan.
3. Claude verifica cada hallazgo de Codex: corrige lo justificado; lo que descarte, lo explica con evidencia en el hilo.
4. Integra en `main` solo con comprobaciones en verde y sin hallazgos P0/P1 abiertos. Después actualiza `.ai/ESTADO.md`.

### Normas
- Nunca empujar directamente a `main`. No tocar ramas de otros (p. ej. `noche/*`) salvo petición.
- No exponer secretos. No añadir servicios de pago, despliegues ni publicaciones sin autorización del propietario.

### Code Review Rules
- Prioriza: errores funcionales, casos límite, pérdida o corrupción de datos del usuario, seguridad y privacidad, regresiones, pruebas que faltan.
- Formato por hallazgo: `[P0|P1] archivo:línea — problema — impacto — evidencia o caso que falla — arreglo sugerido`.
- Indica qué no pudiste verificar. Si no hay hallazgos, dilo en una línea.
- No comentes estilo ni preferencias salvo que causen un fallo.
