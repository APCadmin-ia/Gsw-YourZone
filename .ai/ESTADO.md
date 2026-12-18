# Estado del proyecto

PWA del calendario de relevos (GitHub Pages, repositorio público). Rama principal: `main`.

## Preparación Codex
- Revisión de Codex en GitHub (`@codex review`): activa, verificada el 16-dic-2026.
- Entorno de Codex Cloud (necesario para encargarle programación): PENDIENTE. Pedírselo al propietario en el mensaje inicial si se va a delegar programación.

## Comandos
- Pruebas: `npm test` → 92/92 correctas (16-dic).

## Estado actual
- Versión 1.3 (versión para ordenador) publicada.

## Pendiente (para más adelante)
- Comprobación automática de PR y revisión de seguridad periódica.
- Seguridad (auditoría 18-dic, sin hallazgos críticos): `main` protegida con ruleset (sin borrar, sin force push, PR obligatoria con 0 aprobaciones). Pendiente, lo hace el propietario en el chat del proyecto: limitar tamaño y neutralizar textos que empiezan por `=` en el script de la hoja de Google (`apps-script/Code.gs`), y añadir una CSP en `index.html`.

## Historial (más reciente arriba, máx. 10 líneas)
- 2026-12-16: añadido protocolo de coordinación Claude + Codex.
