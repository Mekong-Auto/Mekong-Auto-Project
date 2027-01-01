#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - POSTGRESQL 17 DISASTER RECOVERY RESTORE & VERIFICATION DRILL
# Supports restoring 1 or all 6 databases from local backup snapshots or from the
# private MinIO bucket ('mekong-backups'), plus non-destructive --drill testing.
# Usage:
#   ./devops/scripts/restore-db-linux.sh --drill [--stamp latest|YYYYMMDD-HHMMSS] [--from-minio] [--db <name>]
#   ./devops/scripts/restore-db-linux.sh --yes [--stamp latest|YYYYMMDD-HHMMSS] [--from-minio] [--db <name>] [--stop-apps]
# =============================================================================
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/mekong-auto}"
ENV_FILE="${ENV_FILE:-${APP_ROOT}/devops/docker/.env}"
BACKUP_ROOT="${BACKUP_ROOT:-${APP_ROOT}/backups}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-mekong-postgres-17}"
MINIO_CONTAINER="${MINIO_CONTAINER:-mekong-minio}"
MINIO_BACKUP_BUCKET="${MINIO_BACKUP_BUCKET:-mekong-backups}"

STAMP="latest"
BACKUP_DIR=""
FROM_MINIO=0
TARGET_DB=""
DRILL=0
STOP_APPS=0
YES=0

ALL_DATABASES=(
  mekong_identity
  mekong_sales
  mekong_vehicle
  mekong_workshop
  mekong_parts
  mekong_finance
)

APP_CONTAINERS=(
  mekong-identity-service
  mekong-sales-service
  mekong-vehicle-service
  mekong-workshop-service
  mekong-parts-service
  mekong-finance-service
)

usage() {
  cat <<'EOF'
Usage: restore-db-linux.sh [options]
  --stamp <YYYYMMDD-HHMMSS|latest>  Snapshot timestamp to restore (default: latest)
  --backup-dir <dir>                Explicit local snapshot directory (overrides --stamp/--backup-root)
  --from-minio                      Download snapshot from private MinIO bucket before verifying/restoring
  --db <name>                       Restore/drill a single database (default: all 6 Mekong DBs)
  --drill                           Non-destructive restore verification into temporary DB(s)
  --stop-apps                       Stop Java app containers before live restore and restart on exit
  --yes                             Non-interactive confirmation for live database overwrite
  -h, --help                        Show this help message
EOF
}

require_arg() {
  local flag="$1"
  local remaining="$2"
  if [[ "$remaining" -lt 2 ]]; then
    echo "ERROR: Option '${flag}' requires a value." >&2
    exit 2
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --stamp)
      require_arg "$1" "$#"
      STAMP="$2"
      shift 2
      ;;
    --backup-dir)
      require_arg "$1" "$#"
      BACKUP_DIR="$2"
      shift 2
      ;;
    --from-minio)
      FROM_MINIO=1
      shift
      ;;
    --db)
      require_arg "$1" "$#"
      TARGET_DB="$2"
      shift 2
      ;;
    --drill)
      DRILL=1
      shift
      ;;
    --stop-apps)
      STOP_APPS=1
      shift
      ;;
    --yes)
      YES=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ "$STAMP" != "latest" && ! "$STAMP" =~ ^20[0-9]{6}-[0-9]{6}$ ]]; then
  echo "ERROR: Invalid --stamp '${STAMP}'. Expected 'latest' or 'YYYYMMDD-HHMMSS'." >&2
  exit 2
fi

if [[ -n "$BACKUP_DIR" && "$FROM_MINIO" -eq 1 ]]; then
  echo "ERROR: --backup-dir and --from-minio cannot be used together." >&2
  exit 2
fi

if [[ -n "$TARGET_DB" ]]; then
  valid_db=0
  for db in "${ALL_DATABASES[@]}"; do
    if [[ "$db" == "$TARGET_DB" ]]; then
      valid_db=1
      break
    fi
  done
  if [[ "$valid_db" -ne 1 ]]; then
    echo "ERROR: Unsupported database '${TARGET_DB}'. Valid options: ${ALL_DATABASES[*]}" >&2
    exit 2
  fi
  TARGET_DBS=("$TARGET_DB")
else
  TARGET_DBS=("${ALL_DATABASES[@]}")
fi

WORK_DIR=""
DRILL_DBS=()
STOPPED_APPS=()
CURRENT_STEP="init"

is_container_running() {
  local cname="$1"
  local found
  found=$(docker ps --filter "name=^/${cname}$" --filter "status=running" --format '{{.Names}}' 2>/dev/null || true)
  [[ "$found" == "$cname" ]]
}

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

send_alert() {
  local subject="$1"
  local body="$2"
  local helper="${APP_ROOT}/devops/scripts/send-gmail-alert.py"
  if [[ -f "$helper" ]] && command -v python3 >/dev/null 2>&1; then
    python3 "$helper" --env-file "$ENV_FILE" --subject "$subject" --body "$body" || true
  fi
}

POSTGRES_USER="$(read_env_val POSTGRES_USER postgres)"
MINIO_ACCESS_KEY="$(read_env_val MINIO_ACCESS_KEY minioadmin)"
MINIO_SECRET_KEY="$(read_env_val MINIO_SECRET_KEY minioadmin)"

cleanup() {
  local exit_code="$?"
  local ddb app

  for ddb in "${DRILL_DBS[@]}"; do
    if [[ -n "$ddb" ]] && is_container_running "$CONTAINER_NAME"; then
      docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
        -c "DROP DATABASE IF EXISTS ${ddb} WITH (FORCE);" >/dev/null 2>&1 || true
    fi
  done

  if [[ "${#STOPPED_APPS[@]}" -gt 0 ]]; then
    echo "=== [RESTORE CLEANUP] Restarting previously stopped app containers ==="
    for app in "${STOPPED_APPS[@]}"; do
      docker start "$app" >/dev/null 2>&1 || echo "WARN: Failed to restart container '${app}'." >&2
    done
  fi

  if [[ -n "$WORK_DIR" && -d "$WORK_DIR" ]]; then
    rm -rf "$WORK_DIR"
  fi

  return "$exit_code"
}

on_error() {
  local code="$?"
  local host_name mode_label
  host_name="$(hostname 2>/dev/null || echo azure-vm)"
  if [[ "$DRILL" -eq 1 ]]; then
    mode_label="Diễn tập khôi phục (DR Drill)"
  else
    mode_label="Khôi phục dữ liệu (Live Restore)"
  fi
  echo "ERROR: ${mode_label} failed at step '${CURRENT_STEP}' (exit=${code})." >&2
  send_alert \
    "[Mekong Auto 3S] [ALERT] ${mode_label} thất bại (${host_name})" \
    "${mode_label} thất bại tại bước: ${CURRENT_STEP} (exit code=${code}).\nSnapshot: ${STAMP}\nThời điểm: $(date '+%Y-%m-%d %H:%M:%S %Z')"
  exit "$code"
}

trap cleanup EXIT
trap on_error ERR

CURRENT_STEP="check-postgres-container"
if ! is_container_running "$CONTAINER_NAME"; then
  echo "ERROR: PostgreSQL container '${CONTAINER_NAME}' is not running." >&2
  exit 1
fi

WORK_DIR="$(mktemp -d)"

if [[ "$FROM_MINIO" -eq 1 ]]; then
  CURRENT_STEP="check-minio-container"
  if ! is_container_running "$MINIO_CONTAINER"; then
    echo "ERROR: MinIO container '${MINIO_CONTAINER}' is not running." >&2
    exit 1
  fi

  MINIO_NET=$(docker inspect --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$MINIO_CONTAINER" | awk '{print $1}')
  MINIO_IMG=$(docker inspect --format '{{.Config.Image}}' "$MINIO_CONTAINER")
  if [[ -z "$MINIO_NET" || -z "$MINIO_IMG" ]]; then
    echo "ERROR: Failed to inspect network/image of MinIO container '${MINIO_CONTAINER}'." >&2
    exit 1
  fi

  if [[ "$STAMP" == "latest" ]]; then
    CURRENT_STEP="resolve-minio-latest-stamp"
    STAMP=$(docker run --rm \
      --network "$MINIO_NET" \
      -e "MC_USER=${MINIO_ACCESS_KEY}" \
      -e "MC_PASS=${MINIO_SECRET_KEY}" \
      -e "MC_BUCKET=${MINIO_BACKUP_BUCKET}" \
      --entrypoint /bin/sh \
      "$MINIO_IMG" -c '
        set -eu
        mc alias set local http://mekong-minio:9000 "$MC_USER" "$MC_PASS" >/dev/null
        mc ls "local/${MC_BUCKET}/" | awk "{print \$NF}" | tr -d "/" | grep -E "^20[0-9]{6}-[0-9]{6}$" | sort -r | head -n 1 || true
      ')
    if [[ -z "$STAMP" ]]; then
      echo "ERROR: No valid backup snapshot found in MinIO bucket '${MINIO_BACKUP_BUCKET}'." >&2
      exit 1
    fi
    echo "Resolved latest MinIO snapshot: ${STAMP}"
  fi

  CURRENT_STEP="download-minio-snapshot:${STAMP}"
  echo "=== [MINIO DOWNLOAD] Fetching snapshot ${STAMP} from private bucket '${MINIO_BACKUP_BUCKET}' ==="
  DOWNLOAD_LIST="SHA256SUMS"
  for db in "${TARGET_DBS[@]}"; do
    DOWNLOAD_LIST="${DOWNLOAD_LIST} ${db}.sql.gz"
  done

  docker run --rm \
    --network "$MINIO_NET" \
    -v "${WORK_DIR}:/restore-dst" \
    -e "MC_USER=${MINIO_ACCESS_KEY}" \
    -e "MC_PASS=${MINIO_SECRET_KEY}" \
    -e "MC_BUCKET=${MINIO_BACKUP_BUCKET}" \
    -e "MC_STAMP=${STAMP}" \
    -e "MC_FILES=${DOWNLOAD_LIST}" \
    --entrypoint /bin/sh \
    "$MINIO_IMG" -c '
      set -eu
      mc alias set local http://mekong-minio:9000 "$MC_USER" "$MC_PASS" >/dev/null
      for fname in $MC_FILES; do
        mc cp --quiet "local/${MC_BUCKET}/${MC_STAMP}/${fname}" "/restore-dst/${fname}"
      done
    '
  SRC_DIR="$WORK_DIR"
else
  if [[ -n "$BACKUP_DIR" ]]; then
    SRC_DIR="$BACKUP_DIR"
  else
    if [[ "$STAMP" == "latest" ]]; then
      CURRENT_STEP="resolve-local-latest-stamp"
      STAMP=$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9]' -printf '%f\n' 2>/dev/null | sort -r | head -n 1 || true)
      if [[ -z "$STAMP" ]]; then
        echo "ERROR: No local backup snapshot found under '${BACKUP_ROOT}'." >&2
        exit 1
      fi
      echo "Resolved latest local snapshot: ${STAMP}"
    fi
    SRC_DIR="${BACKUP_ROOT}/${STAMP}"
  fi

  if [[ ! -d "$SRC_DIR" ]]; then
    echo "ERROR: Backup snapshot directory '${SRC_DIR}' does not exist." >&2
    exit 1
  fi
fi

CURRENT_STEP="verify-integrity"
echo "=== [INTEGRITY CHECK] Verifying SHA256SUMS & gzip archives in ${SRC_DIR} ==="
if [[ ! -f "${SRC_DIR}/SHA256SUMS" ]]; then
  echo "ERROR: Missing SHA256SUMS in '${SRC_DIR}'." >&2
  exit 1
fi

FILTERED_SUMS="${WORK_DIR}/SHA256SUMS.filtered"
: > "$FILTERED_SUMS"
for db in "${TARGET_DBS[@]}"; do
  gz_path="${SRC_DIR}/${db}.sql.gz"
  if [[ ! -f "$gz_path" ]]; then
    echo "ERROR: Missing dump file '${gz_path}'." >&2
    exit 1
  fi
  line=$(grep -E "[[:space:]]+${db}\.sql\.gz$" "${SRC_DIR}/SHA256SUMS" || true)
  if [[ -z "$line" ]]; then
    echo "ERROR: Checksum entry for '${db}.sql.gz' not found in SHA256SUMS." >&2
    exit 1
  fi
  printf '%s\n' "$line" >> "$FILTERED_SUMS"
done

(
  cd "$SRC_DIR"
  sha256sum -c "$FILTERED_SUMS"
)

for db in "${TARGET_DBS[@]}"; do
  gzip -t "${SRC_DIR}/${db}.sql.gz"
  echo "  [OK] gzip integrity verified: ${db}.sql.gz"
done

if [[ "$DRILL" -eq 0 ]]; then
  if [[ "$YES" -ne 1 ]]; then
    if [[ -t 0 ]]; then
      printf "WARNING: Live restore will overwrite database(s): %s\n" "${TARGET_DBS[*]}"
      printf "Type 'yes' to continue: "
      read -r answer
      if [[ "$answer" != "yes" ]]; then
        echo "Aborted by user."
        exit 1
      fi
    else
      echo "ERROR: Live restore requires --yes in non-interactive mode (or use --drill)." >&2
      exit 2
    fi
  fi

  if [[ "$STOP_APPS" -eq 1 ]]; then
    CURRENT_STEP="stop-apps"
    echo "=== [STOP APPS] Stopping running application services before live restore ==="
    for app in "${APP_CONTAINERS[@]}"; do
      if is_container_running "$app"; then
        docker stop "$app" >/dev/null
        STOPPED_APPS+=("$app")
        echo "  [STOPPED] ${app}"
      fi
    done
  fi
fi

psql_scalar() {
  local db="$1"
  local sql="$2"
  docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d "$db" -v ON_ERROR_STOP=1 -tAc "$sql"
}

verify_seeded_utf8_table() {
  local target_db="$1"
  local table_name="$2"
  local utf8_col="$3"
  local row_count utf8_count

  row_count=$(psql_scalar "$target_db" "SELECT count(*) FROM public.${table_name};")
  if [[ "$row_count" -lt 1 ]]; then
    echo "ERROR: Seed check failed on ${target_db}.${table_name}: expected >= 1 row, got ${row_count}." >&2
    exit 1
  fi

  if [[ -n "$utf8_col" ]]; then
    utf8_count=$(psql_scalar "$target_db" "SELECT count(*) FROM public.${table_name} WHERE octet_length(${utf8_col}) > char_length(${utf8_col});")
    if [[ "$utf8_count" -lt 1 ]]; then
      echo "ERROR: UTF-8 multi-byte verification failed on ${target_db}.${table_name}.${utf8_col}." >&2
      exit 1
    fi
    echo "    [UTF-8 OK] ${table_name}: ${row_count} rows (${utf8_count} multi-byte Vietnamese values in '${utf8_col}')"
  else
    echo "    [SEED OK] ${table_name}: ${row_count} rows"
  fi
}

verify_restored_db() {
  local source_db="$1"
  local target_db="$2"
  local table_count wp_count parts_count

  table_count=$(psql_scalar "$target_db" \
    "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';")
  if [[ "$table_count" -lt 5 ]]; then
    echo "ERROR: Table count check failed on ${source_db} (${target_db}): expected >= 5, got ${table_count}." >&2
    exit 1
  fi

  case "$source_db" in
    mekong_identity)
      verify_seeded_utf8_table "$target_db" "roles" "role_name"
      ;;
    mekong_sales)
      verify_seeded_utf8_table "$target_db" "customers" "full_name"
      ;;
    mekong_vehicle)
      verify_seeded_utf8_table "$target_db" "vehicle_models" "description"
      verify_seeded_utf8_table "$target_db" "vehicle_variants" "variant_name"
      ;;
    mekong_workshop)
      verify_seeded_utf8_table "$target_db" "service_bays" ""
      wp_count=$(psql_scalar "$target_db" "SELECT count(*) FROM public.workshop_personnel;")
      if [[ "$wp_count" -ge 1 ]]; then
        verify_seeded_utf8_table "$target_db" "workshop_personnel" "full_name"
      else
        echo "    [SKIP] workshop_personnel is empty (APP_ENV=production mode)"
      fi
      ;;
    mekong_parts)
      parts_count=$(psql_scalar "$target_db" "SELECT count(*) FROM public.parts;")
      if [[ "$parts_count" -ge 1 ]]; then
        verify_seeded_utf8_table "$target_db" "parts" "part_name"
      else
        echo "    [INFO] parts table has 0 rows (APP_ENV=production schema-only mode); UTF-8 row check skipped."
      fi
      ;;
    mekong_finance)
      echo "    [SCHEMA OK] mekong_finance has ${table_count} tables (row check skipped: schema-only base SQL)"
      ;;
  esac

  echo "  [PASS] ${source_db} verified (${table_count} public base tables)"
}

VERIFIED_COUNT=0
for db in "${TARGET_DBS[@]}"; do
  gz_file="${SRC_DIR}/${db}.sql.gz"

  if [[ "$DRILL" -eq 1 ]]; then
    CURRENT_STEP="drill:${db}"
    drill_db="mekong_drill_${db}_$$"
    DRILL_DBS+=("$drill_db")
    echo "=== [DRILL] Restoring ${db} into temporary database '${drill_db}' ==="

    docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
      -c "DROP DATABASE IF EXISTS ${drill_db} WITH (FORCE);" \
      -c "CREATE DATABASE ${drill_db} ENCODING 'UTF8';" >/dev/null

    gzip -dc "$gz_file" \
      | docker exec -i "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d "$drill_db" -v ON_ERROR_STOP=1 -q >/dev/null

    verify_restored_db "$db" "$drill_db"

    docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
      -c "DROP DATABASE IF EXISTS ${drill_db} WITH (FORCE);" >/dev/null
  else
    CURRENT_STEP="restore:${db}"
    echo "=== [LIVE RESTORE] Restoring ${db} from ${gz_file} ==="

    db_exists=$(psql_scalar postgres "SELECT count(*) FROM pg_database WHERE datname = '${db}';")
    if [[ "$db_exists" -eq 0 ]]; then
      docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
        -c "CREATE DATABASE ${db} ENCODING 'UTF8';" >/dev/null
    else
      docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
        -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${db}' AND pid <> pg_backend_pid();" >/dev/null
    fi

    gzip -dc "$gz_file" \
      | docker exec -i "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d "$db" -v ON_ERROR_STOP=1 -q >/dev/null

    verify_restored_db "$db" "$db"
  fi

  VERIFIED_COUNT=$((VERIFIED_COUNT + 1))
done

if [[ "$DRILL" -eq 1 ]]; then
  echo "=== [RESTORE DRILL DONE] ${VERIFIED_COUNT}/${#TARGET_DBS[@]} DB(s) passed drill (snapshot=${STAMP}, from_minio=${FROM_MINIO}) ==="
else
  echo "=== [LIVE RESTORE DONE] ${VERIFIED_COUNT}/${#TARGET_DBS[@]} DB(s) restored cleanly (snapshot=${STAMP}, from_minio=${FROM_MINIO}) ==="
fi
