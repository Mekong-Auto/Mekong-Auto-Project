#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - AUTOMATED POSTGRESQL 17 BACKUP, MINIO SYNC & RESTORE DRILL
# Runs directly on the Azure Ubuntu VM (cron 23:30 Asia/Ho_Chi_Minh, $0 cost).
# Features:
#   - UTF-8 pg_dump + gzip + SHA256SUMS for all 6 Mekong Auto 3S databases
#   - Off-directory private MinIO sync (bucket: mekong-backups, anonymous=none)
#   - Local & MinIO rolling retention (default 7 days)
#   - Optional --verify-restore drill into temporary DB
#   - Automatic Gmail SMTP failure alert via send-gmail-alert.py
# Usage:
#   ./devops/scripts/backup-db-linux.sh [--retention-days 7] [--verify-restore] [--skip-minio] [--notify-always]
# =============================================================================
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/mekong-auto}"
ENV_FILE="${ENV_FILE:-${APP_ROOT}/devops/docker/.env}"
BACKUP_ROOT="${BACKUP_ROOT:-${APP_ROOT}/backups}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-mekong-postgres-17}"
MINIO_CONTAINER="${MINIO_CONTAINER:-mekong-minio}"
MINIO_BACKUP_BUCKET="${MINIO_BACKUP_BUCKET:-mekong-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
VERIFY_RESTORE=0
SKIP_MINIO=0
NOTIFY_ALWAYS=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --retention-days)
      RETENTION_DAYS="$2"
      shift 2
      ;;
    --verify-restore)
      VERIFY_RESTORE=1
      shift
      ;;
    --skip-minio)
      SKIP_MINIO=1
      shift
      ;;
    --notify-always)
      NOTIFY_ALWAYS=1
      shift
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

send_alert() {
  local subject="$1"
  local body="$2"
  local helper="${APP_ROOT}/devops/scripts/send-gmail-alert.py"
  if [[ -f "$helper" ]] && command -v python3 >/dev/null 2>&1; then
    python3 "$helper" --env-file "$ENV_FILE" --subject "$subject" --body "$body" || true
  fi
}

CURRENT_STEP="init"
on_error() {
  local code="$?"
  local host_name
  host_name="$(hostname 2>/dev/null || echo azure-vm)"
  echo "ERROR: Backup failed at step '${CURRENT_STEP}' (exit=${code})." >&2
  send_alert \
    "[Mekong Auto 3S] [ALERT] Backup PostgreSQL 17 thất bại (${host_name})" \
    "Sao lưu tự động 6 DB PostgreSQL 17 thất bại tại bước: ${CURRENT_STEP} (exit code=${code}).\nThời điểm: $(date '+%Y-%m-%d %H:%M:%S %Z')\nKiểm tra log tại: /opt/mekong-auto/backups/backup.log"
  exit "$code"
}
trap on_error ERR

read_env_val() {
  local key="$1"
  local default_val="$2"
  if [[ -f "$ENV_FILE" ]]; then
    local val
    val=$(grep -E "^${key}=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r"' || true)
    if [[ -n "$val" ]]; then
      printf '%s' "$val"
      return
    fi
  fi
  printf '%s' "$default_val"
}

POSTGRES_USER="$(read_env_val POSTGRES_USER postgres)"
MINIO_ACCESS_KEY="$(read_env_val MINIO_ACCESS_KEY minioadmin)"
MINIO_SECRET_KEY="$(read_env_val MINIO_SECRET_KEY minioadmin)"

CURRENT_STEP="check-postgres-container"
if [[ "$(docker ps --filter "name=^/${CONTAINER_NAME}$" --filter "status=running" --format '{{.Names}}')" != "$CONTAINER_NAME" ]]; then
  echo "ERROR: PostgreSQL container '${CONTAINER_NAME}' is not running." >&2
  exit 1
fi

DATABASES=(
  mekong_identity
  mekong_sales
  mekong_vehicle
  mekong_workshop
  mekong_parts
  mekong_finance
)

STAMP="$(date '+%Y%m%d-%H%M%S')"
DEST_DIR="${BACKUP_ROOT}/${STAMP}"
mkdir -p "$DEST_DIR"

echo "=== [BACKUP START] $(date '+%Y-%m-%d %H:%M:%S %Z') -> ${DEST_DIR} ==="
TOTAL_BYTES=0
for db in "${DATABASES[@]}"; do
  CURRENT_STEP="pg_dump:${db}"
  out_file="${DEST_DIR}/${db}.sql.gz"
  docker exec "$CONTAINER_NAME" pg_dump \
    -U "$POSTGRES_USER" \
    --encoding=UTF8 \
    --clean \
    --if-exists \
    --no-owner \
    --no-privileges \
    "$db" | gzip -9 > "$out_file"

  gzip -t "$out_file"
  size_bytes=$(wc -c < "$out_file")
  if [[ "$size_bytes" -lt 100 ]]; then
    echo "ERROR: Backup file ${out_file} is unexpectedly small (${size_bytes} bytes)." >&2
    exit 1
  fi
  TOTAL_BYTES=$((TOTAL_BYTES + size_bytes))
  echo "  [OK] ${db} -> $(basename "$out_file") (${size_bytes} bytes)"
done

CURRENT_STEP="sha256sum"
(
  cd "$DEST_DIR"
  sha256sum *.sql.gz > SHA256SUMS
)

if [[ "$VERIFY_RESTORE" -eq 1 ]]; then
  CURRENT_STEP="restore-drill"
  DRILL_DB="mekong_restore_drill_tmp"
  echo "=== [RESTORE DRILL] Verifying restore of mekong_identity into ${DRILL_DB} ==="
  docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
    -c "DROP DATABASE IF EXISTS ${DRILL_DB} WITH (FORCE);" \
    -c "CREATE DATABASE ${DRILL_DB} ENCODING 'UTF8';" >/dev/null

  gzip -dc "${DEST_DIR}/mekong_identity.sql.gz" \
    | docker exec -i "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d "$DRILL_DB" -v ON_ERROR_STOP=1 -q >/dev/null

  table_count=$(docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d "$DRILL_DB" -tAc \
    "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';")
  user_count=$(docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d "$DRILL_DB" -tAc \
    "SELECT count(*) FROM public.users;")
  docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
    -c "DROP DATABASE IF EXISTS ${DRILL_DB} WITH (FORCE);" >/dev/null

  if [[ "$table_count" -lt 5 || "$user_count" -lt 1 ]]; then
    echo "ERROR: Restore drill sanity check failed (tables=${table_count}, users=${user_count})." >&2
    exit 1
  fi
  echo "  [PASS] Restore drill verified: ${table_count} tables, ${user_count} users in ${DRILL_DB} (cleaned up)."
fi

MINIO_STATUS="skipped"
if [[ "$SKIP_MINIO" -eq 0 && "$(docker ps --filter "name=^/${MINIO_CONTAINER}$" --filter "status=running" --format '{{.Names}}')" == "$MINIO_CONTAINER" ]]; then
  CURRENT_STEP="minio-sync"
  echo "=== [MINIO SYNC] Uploading snapshot ${STAMP} to private bucket '${MINIO_BACKUP_BUCKET}' ==="
  MINIO_NET=$(docker inspect --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}' "$MINIO_CONTAINER")
  MINIO_IMG=$(docker inspect --format '{{.Config.Image}}' "$MINIO_CONTAINER")

  docker run --rm \
    --network "$MINIO_NET" \
    -v "${DEST_DIR}:/backup-src:ro" \
    -e "MC_USER=${MINIO_ACCESS_KEY}" \
    -e "MC_PASS=${MINIO_SECRET_KEY}" \
    -e "MC_BUCKET=${MINIO_BACKUP_BUCKET}" \
    -e "MC_STAMP=${STAMP}" \
    -e "MC_RETENTION=${RETENTION_DAYS}" \
    --entrypoint /bin/sh \
    "$MINIO_IMG" -c '
      set -eu
      mc alias set local http://mekong-minio:9000 "$MC_USER" "$MC_PASS" >/dev/null
      mc mb --ignore-existing "local/${MC_BUCKET}" >/dev/null
      mc anonymous set none "local/${MC_BUCKET}" >/dev/null
      mc cp --quiet /backup-src/* "local/${MC_BUCKET}/${MC_STAMP}/"
      mc rm --recursive --force --older-than "${MC_RETENTION}d" "local/${MC_BUCKET}/" >/dev/null 2>&1 || true
      COUNT=$(mc ls "local/${MC_BUCKET}/${MC_STAMP}/" | wc -l)
      echo "  [OK] MinIO private bucket ${MC_BUCKET}/${MC_STAMP}/ synced (${COUNT} files, anonymous=none)"
    '
  MINIO_STATUS="synced(${MINIO_BACKUP_BUCKET}/${STAMP})"
fi

# Rotate local backups older than RETENTION_DAYS
CURRENT_STEP="rotate-local-backups"
PRUNED=0
while IFS= read -r old_dir; do
  [[ -n "$old_dir" ]] || continue
  rm -rf "$old_dir"
  PRUNED=$((PRUNED + 1))
done < <(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9]' -mtime "+${RETENTION_DAYS}")

SUMMARY="6/6 DBs backed up (${TOTAL_BYTES} bytes total), minio=${MINIO_STATUS}, pruned=${PRUNED} old snapshot(s), retention=${RETENTION_DAYS}d"
echo "=== [BACKUP DONE] ${SUMMARY} ==="

if [[ "$NOTIFY_ALWAYS" -eq 1 ]]; then
  send_alert \
    "[Mekong Auto 3S] [OK] Backup PostgreSQL 17 thành công (${STAMP})" \
    "Sao lưu tự động 6 database PostgreSQL 17 đã hoàn tất.\nChi tiết: ${SUMMARY}\nThời điểm: $(date '+%Y-%m-%d %H:%M:%S %Z')"
fi
