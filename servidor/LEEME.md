# Servidor de GSW YourZone

Programa propio, sin paquetes de terceros: Node 22.13 o posterior y SQLite (incluida en Node).
**Aún no está instalado en ningún sitio.** La app no lo usa mientras `URL_SERVIDOR` esté vacía en `js/config.js`.

## Qué hace
Alta con código de invitación de un solo uso, aprobación, permisos de mando, código para móvil nuevo,
uso de la app y panel del administrador (contraseña + código del móvil). Días libres y salidas, turnos de eventuales,
notas entre mandos y sugerencias con fotos. Los permisos se deciden siempre aquí.

## Archivos
`principal.mjs` arranque · `app.mjs` peticiones y reglas · `base.mjs` datos · `seguridad.mjs` claves y límites ·
`solicitudes.mjs`, `turnos.mjs`, `mensajes.mjs` reglas de cada parte · `configurar-admin.mjs` contraseña del panel
(se ejecuta en el servidor). Usa también `js/zonas.js` y los calendarios de `data/`.

## Probar
`node test/servidor.mjs` (también dentro de `npm test`).

## Para instalarlo (pendiente, con el visto bueno del propietario)
- Servicio propio con usuario, carpeta y límite de memoria; escucha solo en `127.0.0.1` (puerto 18900).
- Túnel de Cloudflare propio hacia ese puerto; no se comparte nada con otros proyectos del servidor.
- Variables: `GSW_BASE` (archivo de datos), `GSW_PUERTO`, `GSW_ORIGENES` (dirección de la app).
- Copia diaria cifrada fuera del servidor, probando que se recupera. **Pendiente de hacer.**
- En la app: poner `URL_SERVIDOR`, añadir esa dirección a `connect-src` en `index.html` y subir `VERSION`.

## Pendiente
Avisos al móvil, publicación de calendarios desde el panel, copias fuera del servidor e instalación.
El registro antiguo en la hoja de Google sigue activo hasta que se estrene la conexión.
