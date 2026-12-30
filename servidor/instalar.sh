#!/usr/bin/env bash
# Instalación de PRUEBA de GSW YourZone en un servidor Ubuntu que ya tiene otros proyectos.
# Solo crea cosas propias (usuario, carpetas, dos servicios y dos órdenes «gsw-…»). No abre puertos,
# no instala paquetes del sistema y no toca la configuración de nada más.
# Se puede ejecutar otra vez para actualizar: conserva los datos y la dirección.
#
# Con «fija» al final (sudo bash instalar.sh fija) pone además una dirección que no cambia,
# https://<IP-con-guiones>.sslip.io, con certificado gratuito. Eso SÍ abre los puertos 80 y 443.
set -euo pipefail

principal() {
  local REF='d7e418d7cefd2a204f9d19d87d5e984805121051'
  local NODE_V='v22.24.0' NODE_SHA='041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463'
  local TUNEL_V='2026.12.2' TUNEL_SHA='758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2'
  local WEB_V='2.11.9' WEB_SHA='5b8cb7faf8726a2028ad96a66e54e6e81e8f361bc6175e5d22bbd997cc5177fb'
  local R="${GSW_RAIZ:-}" U='gsw-yourzone'   # GSW_RAIZ solo se usa para probar este archivo
  local APP="$R/opt/gsw-yourzone" DATOS="$R/var/lib/gsw-yourzone" UNID="$R/etc/systemd/system" ORD="$R/usr/local/bin"

  [ -n "$R" ] || [ "$(id -u)" = 0 ] || { echo 'Ejecútalo como administrador: sudo bash ...'; exit 1; }
  [ "$(uname -m)" = x86_64 ] || { echo 'Este instalador es para servidores de 64 bits (x86_64).'; exit 1; }
  for c in curl tar sha256sum systemctl runuser ss; do command -v "$c" >/dev/null || { echo "Falta «$c» en el servidor. No se ha cambiado nada."; exit 1; }; done
  local ESCUCHA
  ESCUCHA="$(ss -ltnH)" || { echo 'No se ha podido ver qué puertos están ocupados. No se ha cambiado nada.'; exit 1; }
  ESCUCHA="$(awk '{print $4}' <<<"$ESCUCHA")"
  if ! systemctl is-active --quiet gsw-prueba.service && grep -q ':18900$' <<<"$ESCUCHA"; then
    echo 'Otro programa ya usa el puerto 18900. No se ha cambiado nada.'; exit 1
  fi

  # dirección fija: se pide con «fija» y, una vez puesta, se mantiene en las siguientes ejecuciones
  local FIJA=0 NOMBRE=''
  [ "${1:-}" != fija ] && [ ! -f "$APP/direccion-fija" ] || FIJA=1
  if [ "$FIJA" = 1 ]; then
    local IP
    IP="$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n 1)"
    case "$IP" in
      ''|10.*|127.*|192.168.*|169.254.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*|100.6[4-9].*|100.[7-9][0-9].*|100.1[01][0-9].*|100.12[0-7].*)
        echo 'Este servidor no tiene una dirección pública propia. No se ha cambiado nada.'; exit 1 ;;
    esac
    NOMBRE="${IP//./-}.sslip.io"
    if ! systemctl is-active --quiet gsw-web.service && grep -Eq ':(80|443)$' <<<"$ESCUCHA"; then
      echo 'Otro programa del servidor ya usa el puerto 80 o el 443. No se ha cambiado nada.'; exit 1
    fi
  fi

  # Solo se sigue si lo que ya exista con estos nombres lo puso este mismo instalador
  local MARCA="$APP/.instalado-por-gsw"
  if [ ! -f "$MARCA" ]; then
    if [ -e "$APP" ] || [ -e "$DATOS" ] || [ -e "$UNID/gsw-prueba.service" ] || [ -e "$UNID/gsw-tunel.service" ] \
      || [ -e "$UNID/gsw-web.service" ] || [ -e "$ORD/gsw-direccion" ] || [ -e "$ORD/gsw-quitar" ] || [ -e "$ORD/gsw-restaurar" ] || id "$U" >/dev/null 2>&1; then
      echo 'En el servidor ya hay algo con el nombre gsw que no ha puesto este instalador. No se ha cambiado nada.'; exit 1
    fi
  fi

  # además, cada archivo suelto que exista tiene que llevar nuestro nombre dentro
  local f
  for f in "$UNID/gsw-prueba.service" "$UNID/gsw-tunel.service" "$UNID/gsw-web.service" "$ORD/gsw-direccion" "$ORD/gsw-quitar" "$ORD/gsw-restaurar"; do
    [ ! -e "$f" ] || grep -q 'GSW YourZone' "$f" || { echo "El archivo $f no es de este instalador. No se ha cambiado nada."; exit 1; }
  done

  echo '1/5 Descargando (Node y el túnel de Cloudflare, de sus páginas oficiales)...'
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
  curl -fsSL -o "$TMP/node.tar.gz" "https://nodejs.org/dist/$NODE_V/node-$NODE_V-linux-x64.tar.gz"
  curl -fsSL -o "$TMP/cloudflared" "https://github.com/cloudflare/cloudflared/releases/download/$TUNEL_V/cloudflared-linux-amd64"
  curl -fsSL -o "$TMP/app.tar.gz" "https://codeload.github.com/APCadmin-ia/Gsw-YourZone/tar.gz/$REF"
  printf '%s  %s\n%s  %s\n' "$NODE_SHA" "$TMP/node.tar.gz" "$TUNEL_SHA" "$TMP/cloudflared" | sha256sum -c --quiet \
    || { echo 'Una descarga no es la esperada. No se ha instalado nada.'; exit 1; }
  if [ "$FIJA" = 1 ]; then
    curl -fsSL -o "$TMP/caddy.tar.gz" "https://github.com/caddyserver/caddy/releases/download/v$WEB_V/caddy_${WEB_V}_linux_amd64.tar.gz"
    printf '%s  %s\n' "$WEB_SHA" "$TMP/caddy.tar.gz" | sha256sum -c --quiet \
      || { echo 'Una descarga no es la esperada. No se ha instalado nada.'; exit 1; }
  fi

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
if systemctl is-active --quiet gsw-web.service; then cat /opt/gsw-yourzone/direccion-fija; exit; fi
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
if grep -q 'GSW YourZone' /etc/systemd/system/gsw-web.service 2>/dev/null; then
  systemctl disable --now gsw-web.service; rm -f /etc/systemd/system/gsw-web.service
fi
# las reglas del cortafuegos no se borran solas: así nunca se quita una ajena
if command -v ufw >/dev/null && LC_ALL=C ufw status | grep -q '# GSW YourZone'; then
  echo 'En el cortafuegos quedan reglas marcadas «GSW YourZone» (puertos 80/443, ya sin nada detrás).'
fi
rm -f /etc/systemd/system/gsw-tunel.service /etc/systemd/system/gsw-prueba.service
systemctl daemon-reload
rm -rf /opt/gsw-yourzone /var/lib/gsw-yourzone
userdel gsw-yourzone
rm -f /usr/local/bin/gsw-direccion /usr/local/bin/gsw-quitar /usr/local/bin/gsw-restaurar
echo 'Quitado. El resto del servidor no se ha tocado.'
ORDEN
  cat > "$ORD/gsw-restaurar" <<'ORDEN'
#!/bin/sh
# GSW YourZone · vuelve a los datos de una copia diaria
[ "$(id -u)" = 0 ] || { echo 'Ejecútalo como administrador: sudo gsw-restaurar'; exit 1; }
D=/var/lib/gsw-yourzone
como() { runuser -u gsw-yourzone -- "$@"; }
echo 'Copias guardadas:'
como ls "$D/copias" | sed -n 's/^gsw-\(....-..-..\)\.db$/  \1/p'
printf 'Escribe la fecha de la copia (como sale arriba): '
read -r f
case "$f" in [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]) ;; *) echo 'No se ha cambiado nada.'; exit 0 ;; esac
como test -f "$D/copias/gsw-$f.db" || { echo 'No hay copia de ese día. No se ha cambiado nada.'; exit 1; }
printf 'Se perderá lo posterior a esa copia (también bloqueos y bajas de personas). Escribe RESTAURAR para seguir: '
read -r r; [ "$r" = RESTAURAR ] || { echo 'No se ha cambiado nada.'; exit 0; }
# antes de tocar nada se comprueba que la copia está entera
como /opt/gsw-yourzone/node/bin/node --no-warnings -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1],{readOnly:true});if(d.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')process.exit(1);d.prepare('SELECT COUNT(*) FROM personas').get()" "$D/copias/gsw-$f.db" 2>/dev/null \
  || { echo 'Esa copia está dañada. No se ha cambiado nada.'; exit 1; }
systemctl stop gsw-prueba.service || { echo 'No se ha podido parar el programa. No se ha cambiado nada.'; exit 1; }
# lo que había se guarda aparte, por si hiciera falta
previo="$D/antes-de-restaurar-$(date +%Y%m%d-%H%M%S)"
# los móviles que ya no tenían acceso no lo recuperan: solo siguen los que están conectados ahora
LIMPIAR="const {DatabaseSync}=require('node:sqlite');const [n,a]=process.argv.slice(1);const d=new DatabaseSync(n);d.exec('DELETE FROM admin_sesiones; DELETE FROM codigos');try{d.prepare('ATTACH ? AS antes').run(a);d.exec('DELETE FROM sesiones WHERE hash NOT IN (SELECT hash FROM antes.sesiones)')}catch(e){d.exec('DELETE FROM sesiones')}d.close()"
fallo=1
if como mkdir -m 700 "$previo" && como sh -c 'cp -p "$1"/gsw.db* "$2"/' x "$D" "$previo" && como cp "$D/copias/gsw-$f.db" "$D/gsw.db.nueva" \
  && como /opt/gsw-yourzone/node/bin/node --no-warnings -e "$LIMPIAR" "$D/gsw.db.nueva" "$previo/gsw.db"; then
  if como rm -f "$D/gsw.db-wal" "$D/gsw.db-shm" && como mv "$D/gsw.db.nueva" "$D/gsw.db"; then
    fallo=0; echo "Hecho. Los datos de antes están en $previo"
  else
    como sh -c 'cp -p "$2"/gsw.db* "$1"/' x "$D" "$previo"
    echo "Algo ha fallado y se ha vuelto a lo que había. Manda captura de esto."
  fi
else
  echo 'No se ha podido. Los datos siguen como estaban.'
fi
systemctl start gsw-prueba.service
exit "$fallo"
ORDEN
  chmod 755 "$ORD/gsw-direccion" "$ORD/gsw-quitar" "$ORD/gsw-restaurar"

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
  systemctl enable --quiet gsw-prueba.service
  systemctl restart gsw-prueba.service
  if [ "$FIJA" = 0 ]; then
    systemctl enable --quiet gsw-tunel.service
    systemctl start gsw-tunel.service   # si ya estaba en marcha se deja: así no cambia la dirección
  fi
  sleep 3
  curl -fsS -o /dev/null http://127.0.0.1:18900/v1/salud \
    || { echo 'El programa no ha arrancado. Copia lo que salga con: journalctl -u gsw-prueba -n 30'; exit 1; }

  if [ "$FIJA" = 1 ]; then
    direccion_fija
    return
  fi

  echo '5/5 Esperando la dirección de prueba...'
  local d=''
  for _ in $(seq 1 30); do d="$("$ORD/gsw-direccion" 2>/dev/null)" && break; d=''; sleep 2; done
  echo
  if [ -n "$d" ]; then echo "LISTO. Abre en el móvil:  $d"; else echo 'Instalado. La dirección tarda un poco: escribe  gsw-direccion  en un minuto.'; fi
  echo 'Para volver a verla:  gsw-direccion      Para quitarlo todo:  sudo gsw-quitar'
}
# Usa las variables de «principal». Si no consigue el certificado, lo deja todo como estaba.
direccion_fija() {
  echo '5/5 Poniendo la dirección fija (pide el certificado; puede tardar unos minutos)...'
  tar -xzf "$TMP/caddy.tar.gz" -C "$TMP" caddy
  install -m 755 "$TMP/caddy" "$APP/bin/caddy"
  cat > "$APP/web.conf" <<CONF
{
	admin off
	persist_config off
	storage file_system /var/lib/gsw-yourzone/web
	servers {
		protocols h1 h2
		timeouts {
			read_header 10s
			read_body 30s
		}
	}
}
$NOMBRE {
	reverse_proxy 127.0.0.1:18900 {
		# la dirección de quien entra la pone siempre este programa, nunca el visitante
		header_up CF-Connecting-IP {remote_host}
	}
}
CONF
  cat > "$UNID/gsw-web.service" <<UNIDAD
[Unit]
Description=GSW YourZone (dirección fija)
After=network-online.target gsw-prueba.service
Wants=network-online.target

[Service]
User=$U
Environment=HOME=/var/lib/gsw-yourzone
ExecStart=/opt/gsw-yourzone/bin/caddy run --config /opt/gsw-yourzone/web.conf --adapter caddyfile
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
MemoryMax=200M
CPUQuota=50%
$CERRADO

[Install]
WantedBy=multi-user.target
UNIDAD
  # si el servidor tiene cortafuegos propio, se permiten estos dos puertos (quedan marcados; nunca se borra ninguna regla)
  local p
  if command -v ufw >/dev/null && LC_ALL=C ufw status | grep -q '^Status: active'; then
    for p in 80 443; do
      LC_ALL=C ufw status | grep -Eq "^$p(/tcp)? +ALLOW" && continue
      ufw allow "$p/tcp" comment 'GSW YourZone' >/dev/null || echo "    No se ha podido abrir el puerto $p en el cortafuegos."
    done
  fi
  local bien=0
  # si se corta a medias (Ctrl+C o se cierra la consola), no se deja el servidor web puesto
  trap '[ -f "$APP/direccion-fija" ] || systemctl disable --now --quiet gsw-web.service; rm -rf "$TMP"; exit 1' INT TERM HUP
  if systemctl daemon-reload && systemctl enable --quiet gsw-web.service && systemctl restart gsw-web.service; then
    for _ in $(seq 1 60); do
      curl -fsS -m 5 -o /dev/null "https://$NOMBRE/v1/salud" 2>/dev/null && { bien=1; break; }
      sleep 3
    done
  fi
  echo
  if [ "$bien" = 1 ]; then
    echo "https://$NOMBRE" > "$APP/direccion-fija"
    systemctl disable --now --quiet gsw-tunel.service 2>/dev/null || true   # la dirección provisional ya no hace falta
    echo "LISTO. Abre en el móvil:  https://$NOMBRE"
    echo 'Esta dirección ya no cambia.      Para quitarlo todo:  sudo gsw-quitar'
    return 0
  fi
  echo 'No se ha podido poner la dirección fija. Lo que dice el programa:'
  journalctl -u gsw-web.service --no-pager -o cat -n 200 2>/dev/null | grep -Ei 'error|warn' | tail -n 6 | cut -c1-400 || true
  if [ -f "$APP/direccion-fija" ]; then
    echo 'Se deja en marcha para que lo siga intentando. Manda captura de esto.'
  else
    systemctl disable --now --quiet gsw-web.service 2>/dev/null || true
    echo 'Se ha dejado como estaba. Manda captura de esto.'
  fi
  return 1
}

# todo va dentro de una función: si la descarga de este archivo se corta, no se ejecuta a medias
principal "$@"
