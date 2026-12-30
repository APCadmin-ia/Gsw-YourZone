# Servidor de GSW YourZone

Programa propio, sin paquetes de terceros: Node 22.13 o posterior y SQLite (incluida en Node).
**Aún no está instalado en ningún sitio** (el instalador de prueba está listo). La app no lo usa mientras `URL_SERVIDOR` esté vacía en `js/config.js`.

## Qué hace
Alta con código de invitación de un solo uso, aprobación, permisos de mando, código para móvil nuevo,
uso de la app y panel del administrador (contraseña + código del móvil). Días libres y salidas, turnos de eventuales,
notas entre mandos y sugerencias con fotos. Avisos que suenan en el móvil, publicación de calendarios desde el panel y
copias de seguridad. Los permisos se deciden siempre aquí.

## Copias
El servidor hace una al día en `/var/lib/gsw-yourzone/copias` y guarda 14. Para volver a una: `sudo gsw-restaurar`.
Desde el panel («Bajar una copia») se descarga otra **sin** contraseña del panel, códigos, claves ni móviles conectados (al usarla, cada persona necesita un código de recuperación); tiene datos de
personas, guárdala con cuidado. Para usarla: parar `gsw-prueba`, ponerla como `gsw.db` (borrando `gsw.db-wal` y
`-shm`, con dueño `gsw-yourzone`), arrancar y volver a ejecutar el instalador para poner la contraseña del panel.
Las copias del servidor no protegen si se pierde el servidor: para eso, baja una de vez en cuando.

## Avisos
Web Push sin terceros en el programa (`avisos.mjs`); los entregan los servicios del navegador (Google, Apple,
Mozilla, Microsoft) y el texto va cifrado hasta el móvil. En iPhone solo con la app añadida a la pantalla de inicio.

## Archivos
`principal.mjs` arranque · `app.mjs` peticiones y reglas · `base.mjs` datos · `seguridad.mjs` claves y límites ·
`solicitudes.mjs`, `turnos.mjs`, `mensajes.mjs`, `calendarios.mjs` reglas de cada parte · `avisos.mjs`, `copias.mjs` · `configurar-admin.mjs` contraseña del panel
(se ejecuta en el servidor). Usa también `js/zonas.js` y los calendarios de `data/`.

## Probar
`node test/servidor.mjs` (también dentro de `npm test`).

## Instalación de prueba (`instalar.sh`)
El propio servidor entrega la app ya conectada (`estatico.mjs`), así no se publica nada. Dirección gratuita de
Cloudflare («quick tunnel»): **cambia si el túnel se reinicia** y no tiene garantía; solo para pruebas con personas
inventadas. Crea el usuario `gsw-yourzone`, `/opt/gsw-yourzone`, `/var/lib/gsw-yourzone`, los servicios
`gsw-prueba` y `gsw-tunel` y las órdenes `gsw-direccion`, `gsw-restaurar` y `gsw-quitar`. Para actualizar, poner el nuevo commit en
`REF` y volver a ejecutarlo (conserva datos y dirección).

### Dirección fija (`sudo bash instalar.sh fija`)
La dirección gratuita de Cloudflare puede no llegar a publicarse (pasó el 30-dic: el túnel conecta y el nombre no existe).
Con `fija`, el servidor atiende en `https://<IP-con-guiones>.sslip.io` con un servidor web propio (Caddy, usuario
`gsw-yourzone`, servicio `gsw-web`) y certificado gratuito de Let's Encrypt. No cambia al reiniciar. **Abre los puertos
80 y 443** y se niega a seguir si otro programa los usa. Si no consigue el certificado, deja todo como estaba.
Depende de un tercero (sslip.io): vale para pruebas, no para el uso real. `gsw-quitar` no borra reglas del cortafuegos.

## Para usarlo de verdad (pendiente, con el visto bueno del propietario)
- Dominio propio con túnel propio, `URL_SERVIDOR` en `js/config.js`, `connect-src` en `index.html` y subir `VERSION`.
- Copia diaria cifrada fuera del servidor, probando que se recupera.

## Pendiente
Jefe de zona, dominio propio, copias automáticas fuera del servidor y ver más de 100 sugerencias en el panel.
El registro antiguo en la hoja de Google sigue activo hasta que se estrene la conexión.
