#!/bin/sh
# XyonWork — copias de seguridad automáticas, cifradas e incrementales.
#
# Qué copia: la base de datos (pg_dump -Fc) y los ficheros de /uploads (nóminas, justificantes,
# logos…). Usa restic: incremental con deduplicación y cifrado AES-256 en el propio repositorio.
# Las nóminas y justificantes ya van cifradas en reposo por la app (ENCRYPTION_KEY): para poder
# usarlas tras restaurar hacen falta TAMBIÉN los secretos de la instancia (ver
# docs/compliance/06-backup-dr.md, «Paquete de secretos»).
#
# Uso (comando del contenedor):
#   loop                 por defecto: copia cada BACKUP_INTERVAL_HOURS (la primera tras BACKUP_START_DELAY)
#   once                 una copia ahora
#   snapshots            lista las copias
#   check                verifica la integridad del repositorio (lee un 10 % de los datos)
#   restore [snapshot]   restaura BD + ficheros (requiere RESTORE_CONFIRM=SI; ver 06-backup-dr.md)
#
# Variables:
#   PGHOST PGUSER PGPASSWORD PGDATABASE          conexión a PostgreSQL
#   RESTIC_PASSWORD                              obligatoria: clave de cifrado del repositorio
#   RESTIC_REPOSITORY                            repositorio local (por defecto /backups/restic)
#   BACKUP_OFFSITE_REPOSITORY                    opcional: copia fuera del servidor (p. ej. s3:https://…/bucket/cliente)
#   BACKUP_OFFSITE_PASSWORD                      opcional: clave del offsite (por defecto RESTIC_PASSWORD)
#   AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY      credenciales S3 compatibles (B2, Wasabi, MinIO, Hetzner…)
#   BACKUP_INTERVAL_HOURS (24) BACKUP_START_DELAY (300 s)
#   BACKUP_KEEP_DAILY (7) BACKUP_KEEP_WEEKLY (4) BACKUP_KEEP_MONTHLY (12)
#   BACKUP_HEALTHCHECK_URL                       opcional: ping estilo healthchecks.io (URL, URL/start, URL/fail)
set -eu

RESTIC_REPOSITORY="${RESTIC_REPOSITORY:-/backups/restic}"
export RESTIC_REPOSITORY
export RESTIC_CACHE_DIR="${RESTIC_CACHE_DIR:-/backups/cache}"
INTERVAL_HOURS="${BACKUP_INTERVAL_HOURS:-24}"
START_DELAY="${BACKUP_START_DELAY:-300}"
KEEP_DAILY="${BACKUP_KEEP_DAILY:-7}"
KEEP_WEEKLY="${BACKUP_KEEP_WEEKLY:-4}"
KEEP_MONTHLY="${BACKUP_KEEP_MONTHLY:-12}"
HOST_TAG="${BACKUP_HOST_TAG:-xyonempleados}"
WORK="${BACKUP_WORK_DIR:-/tmp/xyon-backup}"
UPLOADS="${BACKUP_UPLOADS_DIR:-/uploads}"
# Volumen compartido con la app: la app escribe /request (copia bajo demanda) y lee /status.json
CONTROL_DIR="${BACKUP_CONTROL_DIR:-/control}"
STATUS_FILE="$CONTROL_DIR/status.json"
REQUEST_FILE="$CONTROL_DIR/request"

log() { echo "[backup] $(date '+%Y-%m-%d %H:%M:%S') $*"; }
fail() { log "❌ $*"; write_status fail "$*"; ping_hc /fail; exit 1; }

ping_hc() {
    [ -n "${BACKUP_HEALTHCHECK_URL:-}" ] || return 0
    curl -fsS -m 10 --retry 3 "${BACKUP_HEALTHCHECK_URL}$1" >/dev/null 2>&1 || log "⚠️ no se pudo avisar al healthcheck ($1)"
}

require_password() {
    if [ -z "${RESTIC_PASSWORD:-}" ]; then
        log "❌ BACKUP_PASSWORD (RESTIC_PASSWORD) no está definida: NO se están haciendo copias de seguridad."
        return 1
    fi
}

# restic con otro repositorio/clave sin tocar las variables globales
restic_repo() {
    repo="$1"; pass="$2"; shift 2
    RESTIC_REPOSITORY="$repo" RESTIC_PASSWORD="$pass" restic "$@"
}

ensure_repo() {
    repo="$1"; pass="$2"
    if ! restic_repo "$repo" "$pass" cat config >/dev/null 2>&1; then
        log "inicializando repositorio $(echo "$repo" | sed 's#//[^@]*@#//***@#')"
        restic_repo "$repo" "$pass" init >/dev/null || return 1
    fi
}

dump_database() {
    rm -rf "$WORK"
    mkdir -p "$WORK"
    chmod 700 "$WORK"
    pg_dump --format=custom --no-owner --file "$WORK/db.dump" || return 1
    # Comprobación rápida: el dump se puede leer y tiene tablas
    tables=$(pg_restore --list "$WORK/db.dump" | grep -c ' TABLE ' || true)
    [ "$tables" -gt 0 ] || return 1
    migrations=$(psql -At -c 'SELECT string_agg("name", $$,$$ ORDER BY "name") FROM "_AppMigrations"' 2>/dev/null || echo "")
    users=$(psql -At -c 'SELECT count(*) FROM "User"' 2>/dev/null || echo "?")
    cat > "$WORK/manifest.json" <<EOF
{
  "createdAt": "$(date -u '+%Y-%m-%dT%H:%M:%SZ')",
  "host": "$HOST_TAG",
  "database": "${PGDATABASE:-}",
  "tables": $tables,
  "users": "$users",
  "migrations": "$migrations",
  "dumpBytes": $(wc -c < "$WORK/db.dump"),
  "dumpSha256": "$(sha256sum "$WORK/db.dump" | cut -d' ' -f1)",
  "note": "Ficheros privados cifrados con ENCRYPTION_KEY de la instancia: restaurar también el paquete de secretos."
}
EOF
}

# Cada paso comprueba su resultado: se llama desde "|| fail", donde set -e no actúa
backup_to() {
    repo="$1"; pass="$2"; label="$3"
    ensure_repo "$repo" "$pass" || return 1
    # uploads/backups = dumps previos a migraciones (ya incluidos en el dump actual)
    restic_repo "$repo" "$pass" backup --host "$HOST_TAG" --tag xyon --exclude "$UPLOADS/backups" "$WORK" "$UPLOADS" >/dev/null || return 1
    restic_repo "$repo" "$pass" forget --host "$HOST_TAG" --tag xyon \
        --keep-daily "$KEEP_DAILY" --keep-weekly "$KEEP_WEEKLY" --keep-monthly "$KEEP_MONTHLY" --prune >/dev/null || return 1
    # Verificación semanal (domingo) de una muestra de los datos
    if [ "$(date +%u)" = "7" ]; then
        restic_repo "$repo" "$pass" check --read-data-subset=5% >/dev/null || return 1
    fi
    log "✅ copia $label: $(restic_repo "$repo" "$pass" snapshots --host "$HOST_TAG" --latest 1 --compact | grep -Eo '^[0-9a-f]{8}' | tail -1)"
}

# Numero de snapshots del repositorio (solo informativo para el panel)
snapshot_count() {
    restic_repo "$RESTIC_REPOSITORY" "$RESTIC_PASSWORD" snapshots --host "$HOST_TAG" --tag xyon --compact 2>/dev/null \
        | grep -cE '^[0-9a-f]{8}' || true
}

# Deja el estado de la ultima copia donde la app pueda leerlo (volumen /control)
write_status() {
    ok="$1"; err="${2:-}"
    [ -n "$CONTROL_DIR" ] && [ -d "$CONTROL_DIR" ] || return 0
    repo_bytes=$(du -sb "$RESTIC_REPOSITORY" 2>/dev/null | awk '{print $1}') || repo_bytes=0
    snaps=$(snapshot_count) || snaps=0
    msg=$(printf '%s' "$err" | tr -d '\r\n' | sed 's/\\/\\\\/g; s/"/\\"/g')
    now="$(date +%s)000"
    printf '{"at":%s,"lastAt":%s,"ok":%s,"kind":"restic","sizeBytes":%s,"count":%s,"totalBytes":%s,"keep":%s,"error":"%s"}' \
        "$now" "$now" "$([ "$ok" = ok ] && echo true || echo false)" \
        "${DUMP_BYTES:-0}" "${snaps:-0}" "${repo_bytes:-0}" "$KEEP_DAILY" "$msg" \
        > "$STATUS_FILE.tmp" 2>/dev/null && mv "$STATUS_FILE.tmp" "$STATUS_FILE" || true
}

# Espera N segundos salvo que la app pida una copia (crea /control/request)
wait_or_trigger() {
    end=$(( $(date +%s) + $1 ))
    while [ "$(date +%s)" -lt "$end" ]; do
        [ -f "$REQUEST_FILE" ] && { log "copia solicitada desde el panel"; return 0; }
        sleep 15
    done
    return 1
}

run_once() {
    require_password || { write_status fail "sin BACKUP_PASSWORD"; ping_hc /fail; return 1; }
    ping_hc /start
    log "inicio de copia"
    dump_database || { rm -rf "$WORK"; fail "pg_dump ha fallado: no se ha guardado nada"; }
    DUMP_BYTES=$(wc -c < "$WORK/db.dump" 2>/dev/null || echo 0)
    backup_to "$RESTIC_REPOSITORY" "$RESTIC_PASSWORD" local || { rm -rf "$WORK"; fail "copia local fallida"; }
    if [ -n "${BACKUP_OFFSITE_REPOSITORY:-}" ]; then
        backup_to "$BACKUP_OFFSITE_REPOSITORY" "${BACKUP_OFFSITE_PASSWORD:-$RESTIC_PASSWORD}" offsite \
            || { rm -rf "$WORK"; fail "copia offsite fallida (la local sí se hizo)"; }
    else
        log "⚠️ sin BACKUP_OFFSITE_REPOSITORY: la copia solo está en este servidor"
    fi
    rm -rf "$WORK"
    ping_hc ""
    log "fin de copia"
    write_status ok ""
}

restore() {
    snap="${1:-latest}"
    require_password || exit 1
    [ "${RESTORE_CONFIRM:-}" = "SI" ] || { echo "Define RESTORE_CONFIRM=SI para restaurar (borra los datos actuales de la BD)."; exit 1; }
    target="${RESTORE_UPLOADS_DIR:-/restore-uploads}"
    log "copia de seguridad previa a la restauración"
    { dump_database && restic backup --host "$HOST_TAG" --tag pre-restore "$WORK" >/dev/null; } \
        || fail "no se pudo hacer la copia previa: restauración cancelada"
    rm -rf "$WORK"
    out=/tmp/xyon-restore
    rm -rf "$out"; mkdir -p "$out"; chmod 700 "$out"
    log "extrayendo snapshot $snap"
    # "latest" = última copia normal (tag xyon), nunca la copia pre-restore que se acaba de hacer
    if [ "$snap" = "latest" ]; then
        restic restore latest --host "$HOST_TAG" --tag xyon --target "$out" >/dev/null || fail "no se pudo extraer la copia"
    else
        restic restore "$snap" --target "$out" >/dev/null || fail "no se pudo extraer la copia $snap"
    fi
    [ -f "$out$WORK/db.dump" ] || fail "el snapshot no contiene db.dump"
    log "restaurando base de datos (pg_restore --clean)"
    pg_restore --clean --if-exists --no-owner --single-transaction --dbname "${PGDATABASE}" "$out$WORK/db.dump" \
        || fail "pg_restore ha fallado (transacción única: la BD queda como estaba)"
    if [ -d "$target" ] && [ -w "$target" ]; then
        log "restaurando ficheros en $target"
        cp -a "$out$UPLOADS/." "$target/" || fail "no se pudieron copiar los ficheros"
    else
        log "⚠️ $target no está montado con escritura: ficheros NO restaurados (ver 06-backup-dr.md)"
    fi
    rm -rf "$out"
    log "✅ restauración terminada. Arranca la app con los MISMOS ENCRYPTION_KEY y JWT_SECRET."
}

cmd="${1:-loop}"
case "$cmd" in
    once) run_once ;;
    snapshots) require_password && restic snapshots --host "$HOST_TAG" ;;
    check) require_password && restic check --read-data-subset=10% ;;
    restore) shift; restore "${1:-latest}" ;;
    loop)
        log "copias cada ${INTERVAL_HOURS} h; la primera en ${START_DELAY} s"
        wait_or_trigger "$START_DELAY" || true
        while true; do
            rm -f "$REQUEST_FILE"
            # Un fallo no detiene el bucle: se avisa y se reintenta en el siguiente ciclo
            ( run_once ) || log "la copia ha fallado; se reintentará en ${INTERVAL_HOURS} h"
            # Espera al siguiente ciclo, pero si el panel pide una copia se hace ya
            wait_or_trigger $((INTERVAL_HOURS * 3600)) || true
        done
        ;;
    *) echo "Comando desconocido: $cmd (loop|once|snapshots|check|restore [snapshot])"; exit 2 ;;
esac
