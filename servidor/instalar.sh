#!/usr/bin/env bash
# Instalación de PRUEBA de GSW YourZone en un servidor Ubuntu que ya tiene otros proyectos.
# Solo crea cosas propias (usuario, carpetas, dos servicios y dos órdenes «gsw-…»). No abre puertos,
# no instala paquetes del sistema y no toca la configuración de nada más.
# Se puede ejecutar otra vez para actualizar: conserva los datos y la dirección.
set -euo pipefail

principal() {
  local REF='664c122f3022607187c860477e204fda2c5ecefe'
  local NODE_V='v22.24.0' NODE_SHA='041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463'
  local TUNEL_V='2026.12.2' TUNEL_SHA='758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2'
  local R="${GSW_RAIZ:-}" U='gsw-yourzone'   # GSW_RAIZ solo se usa para probar este archivo
  local APP="$R/opt/gsw-yourzone" DATOS="$R/var/lib/gsw-yourzone" UNID="$R/etc/systemd/system" ORD="$R/usr/local/bin"

  [ -n "$R" ] || [ "$(id -u)" = 0 ] || { echo 'Ejecútalo como administrador: sudo bash ...'; exit 1; }
  [ "$(uname -m)" = x86_64 ] || { echo 'Este instalador es para servidores de 64 bits (x86_64).'; exit 1; }
  for c in curl tar sha256sum systemctl runuser ss; do command -v "$c" >/dev/null || { echo "Falta «$c» en el servidor. No se ha cambiado nada."; exit 1; }; done
  if ! systemctl is-active --quiet gsw-prueba.service && ss -ltnH | awk '{print $4}' | grep -q ':18900$'; then
    echo 'Otro programa ya usa el puerto 18900. No se ha cambiado nada.'; exit 1
  fi

  # Solo se sigue si lo que ya exista con estos nombres lo puso este mismo instalador
  local MARCA="$APP/.instalado-por-gsw"
  if [ ! -f "$MARCA" ]; then
    if [ -e "$APP" ] || [ -e "$DATOS" ] || [ -e "$UNID/gsw-prueba.service" ] || [ -e "$UNID/gsw-tunel.service" ] \
      || [ -e "$ORD/gsw-direccion" ] || [ -e "$ORD/gsw-quitar" ] || id "$U" >/dev/null 2>&1; then
      echo 'En el servidor ya hay algo con el nombre gsw que no ha puesto este instalador. No se ha cambiado nada.'; exit 1
    fi
  fi

  # además, cada archivo suelto que exista tiene que llevar nuestro nombre dentro
  local f
  for f in "$UNID/gsw-prueba.service" "$UNID/gsw-tunel.service" "$ORD/gsw-direccion" "$ORD/gsw-quitar"; do
    [ ! -e "$f" ] || grep -q 'GSW YourZone' "$f" || { echo "El archivo $f no es de este instalador. No se ha cambiado nada."; exit 1; }
  done

  echo '1/5 Descargando (Node y el túnel de Cloudflare, de sus páginas oficiales)...'
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
  curl -fsSL -o "$TMP/node.tar.gz" "https://nodejs.org/dist/$NODE_V/node-$NODE_V-linux-x64.tar.gz"
  curl -fsSL -o "$TMP/cloudflared" "https://github.com/cloudflare/cloudflared/releases/download/$TUNEL_V/cloudflared-linux-amd64"
  curl -fsSL -o "$TMP/app.tar.gz" "https://codeload.github.com/APCadmin-ia/Gsw-YourZone/tar.gz/$REF"
  printf '%s  %s\n%s  %s\n' "$NODE_SHA" "$TMP/node.tar.gz" "$TUNEL_SHA" "$TMP/cloudflared" | sha256sum -c --quiet \
    || { echo 'Una descarga no es la esperada. No se ha instalado nada.'; exit 1; }

  echo '2/5 Colocando los archivos...'
  umask 022
  mkdir -p "$APP"; touch "$MARCA"
  id "$U" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /var/lib/gsw-yourzone --shell /usr/sbin/nologin "$U"
  mkdir -p "$APP" "$DATOS" "$UNID" "$ORD"
  rm -rf "$APP/app.nueva" "$APP/node.nueva"; mkdir -p "$APP/app.nueva" "$APP/node.nueva" "$APP/bin"
  tar -xzf "$TMP/app.tar.gz" -C "$APP/app.nueva" --strip-components=1
  tar -xzf "$TMP/node.tar.gz" -C "$APP/node.nueva" --strip-components=1
  rm -rf "$APP/app" "$APP/node"; mv "$APP/app.nueva" "$APP/app"; mv "$APP/node.nueva" "$APP/node"
  install -m 755 "$TMP/cloudflared" "$APP/bin/cloudflared"
  # configuración propia y vacía: así no lee la de ningún otro túnel del servidor
  echo 'no-autoupdate: true' > "$APP/tunel.yml"
  chown "$U:$U" "$DATOS"; chmod 700 "$DATOS"

  local CERRADO="NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ReadWritePaths=/var/lib/gsw-yourzone
Restart=on-failure
RestartSec=5"
  cat > "$UNID/gsw-prueba.service" <<UNIDAD
[Unit]
Description=GSW YourZone (prueba)
After=network.target

[Service]
User=$U
WorkingDirectory=/opt/gsw-yourzone/app
Environment=GSW_BASE=/var/lib/gsw-yourzone/gsw.db GSW_PUERTO=18900 GSW_APP=/opt/gsw-yourzone/app GSW_MARCA=${REF:0:7}
ExecStart=/opt/gsw-yourzone/node/bin/node servidor/principal.mjs
MemoryMax=300M
CPUQuota=50%
$CERRADO

[Install]
WantedBy=multi-user.target
UNIDAD
  cat > "$UNID/gsw-tunel.service" <<UNIDAD
[Unit]
Description=GSW YourZone (dirección de prueba)
After=network-online.target gsw-prueba.service
Wants=network-online.target

[Service]
User=$U
Environment=HOME=/var/lib/gsw-yourzone
ExecStart=/opt/gsw-yourzone/bin/cloudflared --config /opt/gsw-yourzone/tunel.yml tunnel --url http://127.0.0.1:18900
InaccessiblePaths=-/etc/cloudflared -/usr/local/etc/cloudflared
MemoryMax=200M
CPUQuota=50%
$CERRADO

[Install]
WantedBy=multi-user.target
UNIDAD

  cat > "$ORD/gsw-direccion" <<'ORDEN'
#!/bin/sh
# GSW YourZone
# solo la del arranque actual: una dirección vieja ya no sirve
systemctl is-active --quiet gsw-tunel.service || { echo 'El túnel está parado: sudo systemctl start gsw-tunel' >&2; exit 1; }
n=$(systemctl show -p InvocationID --value gsw-tunel.service)
d=$(journalctl _SYSTEMD_INVOCATION_ID="$n" --no-pager 2>/dev/null | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | grep -v '//api\.' | tail -n 1)
[ -n "$d" ] && echo "$d" || { echo 'Todavía no hay dirección. Espera un minuto y vuelve a probar.' >&2; exit 1; }
ORDEN
  cat > "$ORD/gsw-quitar" <<'ORDEN'
#!/bin/sh
# GSW YourZone
[ "$(id -u)" = 0 ] || { echo 'Ejecútalo como administrador: sudo gsw-quitar'; exit 1; }
printf 'Se borrará la prueba de GSW YourZone CON SUS DATOS. Escribe BORRAR para seguir: '
read -r r; [ "$r" = BORRAR ] || { echo 'No se ha borrado nada.'; exit 0; }
systemctl disable --now gsw-tunel.service gsw-prueba.service
rm -f /etc/systemd/system/gsw-tunel.service /etc/systemd/system/gsw-prueba.service
systemctl daemon-reload
rm -rf /opt/gsw-yourzone /var/lib/gsw-yourzone
userdel gsw-yourzone
rm -f /usr/local/bin/gsw-direccion /usr/local/bin/gsw-quitar
echo 'Quitado. El resto del servidor no se ha tocado.'
ORDEN
  chmod 755 "$ORD/gsw-direccion" "$ORD/gsw-quitar"

  echo '3/5 Contraseña del panel (la escribes aquí, no se ve al teclear)...'
  # 0 = ya hay contraseña · 1 = no la hay · otro = no se ha podido saber (y entonces no se toca nada)
  local HAY_ADMIN="const f=process.argv[1];if(!require('node:fs').existsSync(f))process.exit(1);const {DatabaseSync}=require('node:sqlite');try{const db=new DatabaseSync(f,{readOnly:true});db.exec('PRAGMA busy_timeout=5000');process.exit(db.prepare('SELECT 1 FROM admin').get()?0:1)}catch(e){process.exit(/no such table/.test(e.message)?1:2)}"
  local hay=0
  runuser -u "$U" -- "$APP/node/bin/node" --no-warnings -e "$HAY_ADMIN" "$DATOS/gsw.db" || hay=$?
  if [ "$hay" = 0 ]; then
    echo '    Ya estaba puesta: no se cambia.'
  elif [ "$hay" != 1 ]; then
    echo 'No se han podido leer los datos guardados. No se cambia la contraseña. Avisa antes de seguir.'; exit 1
  else
    local intentos=0
    # se lee siempre del teclado, aunque este archivo haya llegado por una tubería
    until (cd "$APP/app" && runuser -u "$U" -- env GSW_BASE="$DATOS/gsw.db" "$APP/node/bin/node" --no-warnings servidor/configurar-admin.mjs </dev/tty); do
      intentos=$((intentos + 1))
      [ "$intentos" -lt 5 ] || { echo 'No se ha puesto la contraseña. Vuelve a ejecutar el instalador.'; exit 1; }
      echo 'Vamos a intentarlo otra vez (Ctrl+C para salir).'
    done
  fi

  echo '4/5 Arrancando...'
  systemctl daemon-reload
  systemctl enable --quiet gsw-prueba.service gsw-tunel.service
  systemctl restart gsw-prueba.service
  systemctl start gsw-tunel.service   # si ya estaba en marcha se deja: así no cambia la dirección
  sleep 3
  curl -fsS -o /dev/null http://127.0.0.1:18900/v1/salud \
    || { echo 'El programa no ha arrancado. Copia lo que salga con: journalctl -u gsw-prueba -n 30'; exit 1; }

  echo '5/5 Esperando la dirección de prueba...'
  local d=''
  for _ in $(seq 1 30); do d="$("$ORD/gsw-direccion" 2>/dev/null)" && break; d=''; sleep 2; done
  echo
  if [ -n "$d" ]; then echo "LISTO. Abre en el móvil:  $d"; else echo 'Instalado. La dirección tarda un poco: escribe  gsw-direccion  en un minuto.'; fi
  echo 'Para volver a verla:  gsw-direccion      Para quitarlo todo:  sudo gsw-quitar'
}
# todo va dentro de una función: si la descarga de este archivo se corta, no se ejecuta a medias
principal "$@"
