#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - AUTOMATED POSTGRESQL 17 BACKUP & RESTORE DRILL (SV10 DEVOPS)
# Runs directly on the Azure Ubuntu VM (cron 23:30 Asia/Ho_Chi_Minh, $0 cost).
# Usage:
#   ./devops/scripts/backup-db-linux.sh [--retention-days 7] [--verify-restore]
# =============================================================================
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/mekong-auto}"
ENV_FILE="${ENV_FILE:-${APP_ROOT}/devops/docker/.env}"
BACKUP_ROOT="${BACKUP_ROOT:-${APP_ROOT}/backups}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-mekong-postgres-17}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
VERIFY_RESTORE=0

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
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

POSTGRES_USER="postgres"
if [[ -f "$ENV_FILE" ]]; then
  env_user=$(grep -E '^POSTGRES_USER=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r"' || true)
  if [[ -n "$env_user" ]]; then
    POSTGRES_USER="$env_user"
  fi
fi

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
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

(
  cd "$DEST_DIR"
  sha256sum *.sql.gz > SHA256SUMS
)

if [[ "$VERIFY_RESTORE" -eq 1 ]]; then
  DRILL_DB="mekong_restore_drill_tmp"
  echo "=== [RESTORE DRILL] Verifying restore of mekong_identity into ${DRILL_DB} ==="
  docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
    -c "DROP DATABASE IF EXISTS ${DRILL_DB} WITH (FORCE);" \
    -c "CREATE DATABASE ${DRILL_DB} ENCODING 'UTF8';" >/dev/null
  trap 'docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS ${DRILL_DB} WITH (FORCE);" >/dev/null 2>&1 || true' EXIT

  gzip -dc "${DEST_DIR}/mekong_identity.sql.gz" \
    | docker exec -i "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d "$DRILL_DB" -v ON_ERROR_STOP=1 -q >/dev/null

  table_count=$(docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d "$DRILL_DB" -tAc \
    "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';")
  user_count=$(docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d "$DRILL_DB" -tAc \
    "SELECT count(*) FROM public.users;")
  docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
    -c "DROP DATABASE IF EXISTS ${DRILL_DB} WITH (FORCE);" >/dev/null
  trap - EXIT

  if [[ "$table_count" -lt 5 || "$user_count" -lt 1 ]]; then
    echo "ERROR: Restore drill sanity check failed (tables=${table_count}, users=${user_count})." >&2
    exit 1
  fi
  echo "  [PASS] Restore drill verified: ${table_count} tables, ${user_count} users in ${DRILL_DB} (cleaned up)."
fi

# Rotate backups older than RETENTION_DAYS
PRUNED=0
while IFS= read -r old_dir; do
  [[ -n "$old_dir" ]] || continue
  rm -rf "$old_dir"
  PRUNED=$((PRUNED + 1))
done < <(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9]' -mtime "+${RETENTION_DAYS}")

echo "=== [BACKUP DONE] 6/6 DBs backed up (${TOTAL_BYTES} bytes total), pruned=${PRUNED} old snapshot(s), retention=${RETENTION_DAYS}d ==="
