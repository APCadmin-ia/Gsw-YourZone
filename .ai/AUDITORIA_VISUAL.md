# Auditoría visual 2.4 (borrador, ciclo 1)

Objetivo (Adrián, 25-dic): que la app tenga un diseño y un branding mucho más trabajados (relieves, sombras, animaciones, deslizamientos) manteniendo la paleta (azul `#1D335C` sobre blanco; blanco sobre negro; colores fijos de turno). Dos ciclos: auditoría → lista → aplicar → comprobar.

## Cómo se ve hoy (capturas móvil 412 px y escritorio 1280 px, claro y oscuro, 3 perfiles)
- Limpia y coherente, pero plana: casi todo son rectángulos `--superficie` sin profundidad (solo `box-shadow: 0 1px 0`).
- Calendario: celdas de color liso, mes en una tarjeta gris sin relieve; sin animación al cambiar de mes o de relevo.
- Desplegables (`.grupo`): cabecera plana, icono azul liso, la flecha cambia sin transición suave y el contenido aparece de golpe.
- Hoja inferior de detalle: funcional; la ventana no destaca sobre el fondo (sombra débil) y las 4 acciones son tarjetas planas.
- Agente: burbujas sin sombra, sin indicador de «escribiendo», botón de enviar plano.
- Mi nómina: el total es una línea más; no destaca el importe.
- Menú lateral: bien, pero sin sensación de capa (sombra, desenfoque del fondo, entrada escalonada).
- Modo oscuro: tarjetas casi invisibles sobre negro (`#131316` sobre `#000`), sin borde de luz.

## Propuestas (para valorar y priorizar)
**A. Sistema de elevación (tokens)**
1. Tres niveles de sombra en capas (`--sombra-1/2/3`) más un brillo interior superior (`inset 0 1px 0`) en claro; en oscuro, borde de luz fino y sombra más profunda.
2. Degradados muy suaves en superficies (`--superficie` → un tono más claro/oscuro) y en el azul de acento.
3. Estados `:active` con hundimiento y `:focus-visible` con anillo del acento.
**B. Componentes**
4. `.tarjeta`/`.grupo` con relieve; icono del grupo con degradado y sombra; `.grupo[open]` se eleva; flecha que gira con transición; cuerpo que se despliega animado (alto) y respeta `prefers-reduced-motion`.
5. `.chip`, `.boton`, segmentados: relieve y pulsación; chip activo con degradado y resplandor.
6. Hoja inferior y ventanas: sombra grande, fondo con desenfoque ligero, entrada con muelle.
7. Barra superior con sombra al desplazar el contenido; título que se desliza al cambiar de sección.
**C. Calendario (la pieza principal)**
8. Celdas con bisel (luz arriba, sombra abajo) y degradado por turno; hoy con halo; festivo con punto con brillo.
9. Tarjeta del mes con cabecera propia, sombra y esquinas más marcadas; contadores (noches/festivos/salidas) como mosaicos con relieve.
10. Animación de entrada escalonada de las celdas y deslizamiento lateral al cambiar de mes.
**D. Resto de pantallas**
11. Menú lateral: capa con sombra y fondo desenfocado; entradas que aparecen en cascada; elemento activo con píldora y brillo.
12. Agente: burbujas con sombra suave, indicador de «escribiendo» con puntos, botón de enviar con degradado.
13. Mi nómina: tarjeta del total destacada (degradado azul, importe grande con cuenta animada); líneas con separadores más finos.
14. Registro/bienvenida: fondo con degradado y entrada animada del logo y de los campos.
15. Documentación: miniaturas con sombra y marco; botones con relieve.
**E. Calidad**
16. Todo en `rem`, probar viewport 980 táctil y escritorio 1280/1600; contraste AA; `prefers-reduced-motion` desactiva movimiento; sin librerías ni imágenes nuevas; no penalizar móviles modestos (sin `backdrop-filter` en listas largas, animar solo `transform`/`opacity`).

## Lo que pedimos a Codex
Revisar el CSS y los JS de pantalla (`css/app.css`, `index.html`, `js/app.js`, `js/ui.js`, `js/vista-*.js`) y devolver: (a) incoherencias visuales o de espaciado, (b) problemas de contraste/accesibilidad (foco, tamaños táctiles, movimiento), (c) riesgos de rendimiento o de romper el carrusel/hoja con estas propuestas, (d) ideas de mejora de estética que falten en la lista. Solo comentarios; el código lo cambia Claude.
