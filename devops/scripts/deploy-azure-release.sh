#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - UNIFIED AZURE VM RELEASE DEPLOY RUNNER (SV10 DEVOPS)
# Single source of truth used by both GitHub Actions CD (--mode ghcr) and
# local Windows -> VM SSH deploys (--mode local-build).
#
# Key guarantees:
#   - Snapshots live devops/{caddy,docker,monitoring} BEFORE syncing stage files
#   - Normalizes LF & permissions, computes .last_sql_checksum (excl. upgrades/)
#   - Keeps GHCR token out of CLI args (--ghcr-token-stdin) & logs out in EXIT
#   - Waits for all 12 app + 3 monitoring containers healthy, auto-heals cAdvisor
#   - Reloads Caddy, Prometheus, Blackbox Exporter & Grafana provisioning
#   - Runs smoke-test-linux.sh; on FAIL alerts via Gmail & rolls back configs + tag
# =============================================================================
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/mekong-auto}"
MODE=""
STAGE_DIR=""
NEW_TAG=""
BASE_DOMAIN="mekongauto3s.id.vn"
GHCR_USER=""
GHCR_TOKEN_STDIN=0
CHANGED_SERVICES=""
UNCHANGED_SERVICES=""
SQL_CHANGED="auto"
GHCR_REGISTRY="${GHCR_REGISTRY:-ghcr.io/mekong-auto}"

usage() {
  cat <<'EOF'
Usage: deploy-azure-release.sh --mode <ghcr|local-build> --stage-dir <dir> --new-tag <tag> [options]
  --mode <ghcr|local-build>      Deployment mode (required)
  --stage-dir <dir>              Staged deployment directory (required)
  --new-tag <tag>                Target Docker image tag (required)
  --base-domain <domain>         Base domain (default: mekongauto3s.id.vn)
  --ghcr-user <user>             GHCR username (required for --mode ghcr)
  --ghcr-token-stdin             Read GHCR token from stdin (used with --mode ghcr)
  --changed-services <list>      Space-separated changed services (local-build mode)
  --unchanged-services <list>    Space-separated unchanged services (local-build mode)
  --sql-changed <0|1|auto>       Run database-init override (default: auto)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)
      MODE="$2"
      shift 2
      ;;
    --stage-dir)
      STAGE_DIR="$2"
      shift 2
      ;;
    --new-tag)
      NEW_TAG="$2"
      shift 2
      ;;
    --base-domain)
      BASE_DOMAIN="$2"
      shift 2
      ;;
    --ghcr-user)
      GHCR_USER="$2"
      shift 2
      ;;
    --ghcr-token-stdin)
      GHCR_TOKEN_STDIN=1
      shift
      ;;
    --changed-services)
      CHANGED_SERVICES="$2"
      shift 2
      ;;
    --unchanged-services)
      UNCHANGED_SERVICES="$2"
      shift 2
      ;;
    --sql-changed)
      SQL_CHANGED="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "ERROR: Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

case "$MODE" in
  ghcr|local-build) ;;
  *)
    echo "ERROR: --mode must be 'ghcr' or 'local-build'." >&2
    exit 2
    ;;
esac

if [[ -z "$STAGE_DIR" || ! -d "$STAGE_DIR" || -z "$NEW_TAG" ]]; then
  echo "ERROR: --stage-dir (existing directory) and --new-tag are required." >&2
  exit 2
fi

if [[ "$MODE" == "ghcr" && ( -z "$GHCR_USER" || "$GHCR_TOKEN_STDIN" -ne 1 ) ]]; then
  echo "ERROR: --mode ghcr requires --ghcr-user and --ghcr-token-stdin." >&2
  exit 2
fi

case "$SQL_CHANGED" in
  true) SQL_CHANGED="1" ;;
  false) SQL_CHANGED="0" ;;
  0|1|auto) ;;
  *)
    echo "ERROR: --sql-changed must be 0, 1, or auto." >&2
    exit 2
    ;;
esac

ENV_FILE="${APP_ROOT}/devops/docker/.env"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: ${ENV_FILE} is missing on server." >&2
  exit 1
fi

ROLLBACK_DIR="/tmp/mekong-rollback-cfg-$$"
CONFIG_SYNCED=0
ROLLBACK_DONE=0
DEPLOY_SUCCEEDED=0

cleanup() {
  if [[ "$CONFIG_SYNCED" -eq 1 && "$DEPLOY_SUCCEEDED" -eq 0 && "$ROLLBACK_DONE" -eq 0 ]]; then
    echo "WARN: Unexpected failure before deploy verification; restoring live devops/{caddy,docker,monitoring} config..." >&2
    restore_live_config || true
    ROLLBACK_DONE=1
  fi
  docker logout ghcr.io >/dev/null 2>&1 || true
  rm -rf "$ROLLBACK_DIR" 2>/dev/null || true
  if [[ "$STAGE_DIR" == /tmp/mekong-cd-stage-* ]]; then
    rm -rf "$STAGE_DIR" 2>/dev/null || true
  fi
}
trap cleanup EXIT

cd "$APP_ROOT"

is_container_running() {
  local name="$1"
  local found
  found=$(docker ps --filter "name=^/${name}$" --filter "status=running" --format '{{.Names}}' 2>/dev/null || true)
  [[ "$found" == "$name" ]]
}

container_health() {
  local name="$1"
  docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$name" 2>/dev/null || echo "missing"
}

read_env_val() {
  local key="$1"
  local default_val="$2"
  local val
  val=$(grep -E "^${key}=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r"' || true)
  if [[ -n "$val" ]]; then
    printf '%s' "$val"
  else
    printf '%s' "$default_val"
  fi
}

update_env_var() {
  local key="$1"
  local value="$2"
  if grep -q "^${key}=" "$ENV_FILE"; then
    sed -i "s|^${key}=.*|${key}=${value}|" "$ENV_FILE"
  else
    printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  fi
}

normalize_devops_tree() {
  sed -i 's/\r$//' \
    devops/caddy/Caddyfile \
    devops/docker/database-init.sh \
    devops/scripts/*.sh \
    devops/scripts/*.py \
    2>/dev/null || true

  if [[ -d devops/monitoring ]]; then
    while IFS= read -r yml_file; do
      [[ -n "$yml_file" ]] || continue
      sed -i 's/\r$//' "$yml_file" 2>/dev/null || true
    done < <(find devops/monitoring -type f \( -name '*.yml' -o -name '*.yaml' \) 2>/dev/null || true)
  fi

  chmod +x devops/docker/database-init.sh devops/scripts/*.sh devops/scripts/*.py 2>/dev/null || true
}

compute_sql_checksum() {
  local files_list
  files_list=$(
    {
      [[ -f devops/docker/database-init.sh ]] && printf '%s\n' "devops/docker/database-init.sh"
      if [[ -d "Data Mekong-Auto/postgresql" ]]; then
        find "Data Mekong-Auto/postgresql" -type f ! -path '*/upgrades/*' | LC_ALL=C sort
      fi
    } | awk 'NF'
  )
  if [[ -z "$files_list" ]]; then
    printf '%s' "empty"
    return
  fi
  local tmp_manifest
  tmp_manifest=$(mktemp)
  while IFS= read -r f; do
    [[ -f "$f" ]] || continue
    sha256sum "$f" >> "$tmp_manifest"
  done <<< "$files_list"
  local digest
  digest=$(sha256sum "$tmp_manifest" | awk '{print $1}')
  rm -f "$tmp_manifest"
  printf '%s' "$digest"
}

reload_services_configs() {
  for fe_c in mekong-customer-portal mekong-staff-portal mekong-admin-portal mekong-mobile-web; do
    if is_container_running "$fe_c"; then
      docker exec "$fe_c" nginx -s reload >/dev/null 2>&1 || true
    fi
  done
  if is_container_running "mekong-caddy"; then
    docker exec mekong-caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile || true
  fi
  if is_container_running "mekong-prometheus"; then
    docker exec mekong-prometheus wget -qO- --post-data='' http://127.0.0.1:9090/-/reload >/dev/null 2>&1 || true
  fi
  if is_container_running "mekong-blackbox-exporter"; then
    docker exec mekong-blackbox-exporter wget -qO- --post-data='' http://127.0.0.1:9115/-/reload >/dev/null 2>&1 || true
  fi
  if is_container_running "mekong-mockoon-oem"; then
    docker restart mekong-mockoon-oem >/dev/null 2>&1 || true
    for _m in $(seq 1 15); do
      if [[ "$(container_health "mekong-mockoon-oem")" == "healthy" ]]; then
        break
      fi
      sleep 2
    done
  fi
  if is_container_running "mekong-grafana"; then
    local g_user g_pass
    g_user=$(read_env_val GRAFANA_ADMIN_USER admin)
    g_pass=$(read_env_val GRAFANA_ADMIN_PASSWORD "")
    if [[ -n "$g_pass" ]]; then
      curl -sS -o /dev/null -X POST --max-time 8 --retry 2 --retry-delay 2 --retry-connrefused -u "${g_user}:${g_pass}" \
        "https://monitor.${BASE_DOMAIN}/api/admin/provisioning/alerting/reload" || true
      curl -sS -o /dev/null -X POST --max-time 8 --retry 2 --retry-delay 2 --retry-connrefused -u "${g_user}:${g_pass}" \
        "https://monitor.${BASE_DOMAIN}/api/admin/provisioning/dashboards/reload" || true
    fi
  fi
}

snapshot_live_config() {
  mkdir -p "$ROLLBACK_DIR"
  local subdir
  for subdir in caddy docker mockoon monitoring; do
    if [[ -d "${APP_ROOT}/devops/${subdir}" ]]; then
      mkdir -p "${ROLLBACK_DIR}/${subdir}"
      rsync -a --exclude='.env' --exclude='backups/' \
        "${APP_ROOT}/devops/${subdir}/" "${ROLLBACK_DIR}/${subdir}/"
    fi
  done
}

restore_live_config() {
  local subdir
  for subdir in caddy docker mockoon monitoring; do
    if [[ -d "${ROLLBACK_DIR}/${subdir}" ]]; then
      mkdir -p "${APP_ROOT}/devops/${subdir}"
      rsync -a --delete --exclude='.env' --exclude='backups/' \
        "${ROLLBACK_DIR}/${subdir}/" "${APP_ROOT}/devops/${subdir}/"
    fi
  done
  normalize_devops_tree
}

GHCR_TOKEN=""
if [[ "$MODE" == "ghcr" ]]; then
  IFS= read -r GHCR_TOKEN || true
  if [[ -z "$GHCR_TOKEN" ]]; then
    echo "ERROR: Empty GHCR token received from stdin." >&2
    exit 1
  fi
fi

PREV_TAG=""
if [[ -f .current_image_tag ]]; then
  PREV_TAG="$(tr -d '\r\n' < .current_image_tag)"
fi

echo "=== [1/7] Snapshotting live devops/{caddy,docker,mockoon,monitoring} for atomic rollback ==="
snapshot_live_config

echo "=== [2/7] Syncing staged deployment descriptors & SQL scripts ==="
CONFIG_SYNCED=1
if [[ -d "${STAGE_DIR}/devops" ]]; then
  mkdir -p "${APP_ROOT}/devops"
  rsync -a --delete --exclude='.env' --exclude='backups/' \
    "${STAGE_DIR}/devops/" "${APP_ROOT}/devops/"
fi

if [[ -d "${STAGE_DIR}/Data Mekong-Auto/postgresql" ]]; then
  mkdir -p "${APP_ROOT}/Data Mekong-Auto/postgresql"
  rsync -a --delete \
    "${STAGE_DIR}/Data Mekong-Auto/postgresql/" "${APP_ROOT}/Data Mekong-Auto/postgresql/"
fi

normalize_devops_tree

COMPOSE_RUN_CMD=(docker compose
  -f devops/docker/docker-compose.yml
  -f devops/docker/docker-compose.server.yml
  -f devops/docker/docker-compose.monitoring.yml
  --profile frontend
  --profile monitoring
  --env-file devops/docker/.env)

COMPOSE_BUILD_CMD=(docker compose
  -f devops/docker/docker-compose.yml
  -f devops/docker/docker-compose.server.yml
  -f devops/docker/docker-compose.server-build.yml
  --profile frontend
  --env-file devops/docker/.env)

echo "Deploying IMAGE_TAG=${NEW_TAG} (mode=${MODE}, previous_verified=${PREV_TAG:-none})..."

echo "=== [3/7] Checking PostgreSQL 17 SQL checksum (excluding upgrades/) ==="
SQL_CHECKSUM_FILE="${APP_ROOT}/.last_sql_checksum"
NEW_SQL_CHECKSUM="$(compute_sql_checksum)"
OLD_SQL_CHECKSUM=""
if [[ -f "$SQL_CHECKSUM_FILE" ]]; then
  OLD_SQL_CHECKSUM="$(tr -d '\r\n' < "$SQL_CHECKSUM_FILE")"
fi

SHOULD_RUN_DB_INIT=0
if [[ "$SQL_CHANGED" == "1" ]]; then
  SHOULD_RUN_DB_INIT=1
elif [[ "$SQL_CHANGED" == "auto" && "$NEW_SQL_CHECKSUM" != "$OLD_SQL_CHECKSUM" ]]; then
  SHOULD_RUN_DB_INIT=1
fi

if [[ "$SHOULD_RUN_DB_INIT" -eq 1 ]]; then
  if is_container_running "mekong-postgres-17"; then
    echo "Applying updated PostgreSQL 17 scripts via database-init..."
    "${COMPOSE_RUN_CMD[@]}" run --rm --no-deps database-init
    printf '%s\n' "$NEW_SQL_CHECKSUM" > "$SQL_CHECKSUM_FILE"
  else
    echo "Postgres not running yet; database-init will execute during compose up."
  fi
else
  echo "No SQL changes detected (checksum=${NEW_SQL_CHECKSUM:0:12}; skipping database-init)."
fi

export IMAGE_TAG="$NEW_TAG"

if [[ "$MODE" == "ghcr" ]]; then
  echo "=== [4/7] Authenticating to GHCR & pulling ${NEW_TAG} images ==="
  LOGGED_IN=0
  for attempt in 1 2 3; do
    if printf '%s\n' "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin; then
      LOGGED_IN=1
      break
    fi
    echo "GHCR login attempt ${attempt}/3 failed; retrying in 5s..." >&2
    sleep 5
  done
  if [[ "$LOGGED_IN" -ne 1 ]]; then
    echo "ERROR: docker login ghcr.io failed after 3 attempts." >&2
    restore_live_config
    ROLLBACK_DONE=1
    exit 1
  fi

  PULLED=0
  for attempt in 1 2 3; do
    if "${COMPOSE_RUN_CMD[@]}" pull; then
      PULLED=1
      break
    fi
    echo "Pull attempt ${attempt}/3 failed; retrying in 5s..."
    sleep 5
  done
  if [[ "$PULLED" -ne 1 ]]; then
    echo "ERROR: docker compose pull failed after 3 attempts." >&2
    restore_live_config
    ROLLBACK_DONE=1
    exit 1
  fi
else
  echo "=== [4/7] Building changed services & tagging unchanged images locally ==="
  docker logout ghcr.io >/dev/null 2>&1 || true

  if [[ -n "$UNCHANGED_SERVICES" ]]; then
    read -ra unchanged_arr <<< "$UNCHANGED_SERVICES"
    for svc in "${unchanged_arr[@]}"; do
      [[ -n "$svc" ]] || continue
      img="${GHCR_REGISTRY}/mekong-${svc}"
      if [[ -n "$PREV_TAG" ]] && docker image inspect "${img}:${PREV_TAG}" >/dev/null 2>&1; then
        docker tag "${img}:${PREV_TAG}" "${img}:${NEW_TAG}"
        echo "  [REUSE] ${svc} (${PREV_TAG} -> ${NEW_TAG})"
      elif docker image inspect "${img}:develop" >/dev/null 2>&1; then
        docker tag "${img}:develop" "${img}:${NEW_TAG}"
        echo "  [REUSE] ${svc} (develop -> ${NEW_TAG})"
      else
        echo "ERROR: Local image missing for unchanged service '${svc}'." >&2
        restore_live_config
        ROLLBACK_DONE=1
        exit 1
      fi
    done
  fi

  if [[ -n "$CHANGED_SERVICES" ]]; then
    read -ra changed_arr <<< "$CHANGED_SERVICES"
    export DOCKER_BUILDKIT=1
    "${COMPOSE_BUILD_CMD[@]}" build "${changed_arr[@]}"
    for svc in "${changed_arr[@]}"; do
      [[ -n "$svc" ]] || continue
      img="${GHCR_REGISTRY}/mekong-${svc}"
      docker tag "${img}:${NEW_TAG}" "${img}:develop"
    done
  else
    echo "No service images changed (config/SQL-only deploy)."
  fi
fi

echo "=== [5/7] Starting containers with IMAGE_TAG=${NEW_TAG} ==="
if ! "${COMPOSE_RUN_CMD[@]}" up -d --no-build --remove-orphans; then
  echo "=== Diagnostic: last 80 lines of mekong-database-init logs ===" >&2
  docker logs --tail 80 mekong-database-init 2>&1 || true
  exit 1
fi

if [[ "$SHOULD_RUN_DB_INIT" -eq 1 && ! -f "$SQL_CHECKSUM_FILE" ]] || [[ "$SHOULD_RUN_DB_INIT" -eq 1 && "$NEW_SQL_CHECKSUM" != "$(tr -d '\r\n' < "$SQL_CHECKSUM_FILE" 2>/dev/null || true)" ]]; then
  printf '%s\n' "$NEW_SQL_CHECKSUM" > "$SQL_CHECKSUM_FILE"
fi

echo "=== [6/7] Waiting for all app & monitoring containers healthy (max 240s) ==="
REQUIRED_HEALTHY_CONTAINERS=(
  mekong-api-gateway
  mekong-identity-service
  mekong-sales-service
  mekong-vehicle-service
  mekong-parts-service
  mekong-workshop-service
  mekong-finance-service
  mekong-ai-service
  mekong-customer-portal
  mekong-staff-portal
  mekong-admin-portal
  mekong-mobile-web
  mekong-prometheus
  mekong-grafana
  mekong-blackbox-exporter
)

READY=0
for i in $(seq 1 48); do
  not_ready=()
  for c in "${REQUIRED_HEALTHY_CONTAINERS[@]}"; do
    st=$(container_health "$c")
    if [[ "$st" != "healthy" ]]; then
      not_ready+=("${c}=${st}")
    fi
  done

  if [[ "${#not_ready[@]}" -eq 0 ]]; then
    echo "All 12 app + 3 monitoring containers healthy after $((i * 5))s."
    READY=1
    break
  fi
  echo "  [wait ${i}/48] pending: ${not_ready[*]}"
  sleep 5
done

cadv_status=$(container_health "mekong-cadvisor")
if [[ "$cadv_status" == "unhealthy" ]]; then
  echo "WARN: mekong-cadvisor is unhealthy; restarting and waiting for healthy..."
  docker restart mekong-cadvisor >/dev/null 2>&1 || true
  for i in $(seq 1 18); do
    cadv_status=$(container_health "mekong-cadvisor")
    if [[ "$cadv_status" == "healthy" ]]; then
      echo "mekong-cadvisor recovered to healthy after $((i * 5))s."
      break
    fi
    sleep 5
  done
fi

reload_services_configs

# Warm up all 7 public HTTPS endpoints so Caddy finishes any reload or
# Let's Encrypt TLS issuance before Blackbox SLA & live smoke checks begin.
PUBLIC_TLS_URLS=(
  "https://${BASE_DOMAIN}/"
  "https://staff.${BASE_DOMAIN}/"
  "https://admin.${BASE_DOMAIN}/"
  "https://app.${BASE_DOMAIN}/"
  "https://api.${BASE_DOMAIN}/health"
  "https://monitor.${BASE_DOMAIN}/api/health"
  "https://storage.${BASE_DOMAIN}/minio/health/live"
)
for _tls in $(seq 1 15); do
  tls_pending=0
  for tls_url in "${PUBLIC_TLS_URLS[@]}"; do
    if ! curl -fsS -o /dev/null --max-time 5 "$tls_url" 2>/dev/null; then
      tls_pending=1
    fi
  done
  if [[ "$tls_pending" -eq 0 ]]; then
    break
  fi
  sleep 2
done

echo "=== [7/7] Running live HTTPS & Observability smoke test (${BASE_DOMAIN}) ==="
if [[ "$READY" -eq 1 ]] && ./devops/scripts/smoke-test-linux.sh --domain "$BASE_DOMAIN"; then
  DEPLOY_SUCCEEDED=1
  printf '%s\n' "$NEW_TAG" > .current_image_tag
  update_env_var "IMAGE_TAG" "$NEW_TAG"
  if [[ -x ./devops/scripts/vm-maintenance.sh ]]; then
    ./devops/scripts/vm-maintenance.sh --install-cron || true
  fi
  echo "DEPLOY VERIFIED: ${NEW_TAG}"
  docker image prune -f --filter "until=48h" >/dev/null 2>&1 || true
else
  echo "SMOKE TEST FAILED for ${NEW_TAG}!" >&2
  "${COMPOSE_RUN_CMD[@]}" ps || true

  if [[ -f devops/scripts/send-gmail-alert.py ]] && command -v python3 >/dev/null 2>&1; then
    python3 devops/scripts/send-gmail-alert.py \
      --env-file "$ENV_FILE" \
      --subject "[Mekong Auto 3S] [ROLLBACK] Deploy Azure VM bị hoàn tác (${NEW_TAG})" \
      --body "Deploy bản ${NEW_TAG} (${MODE}) không vượt qua kiểm tra sẵn sàng / HTTPS smoke test và đang tự động hoàn tác về ${PREV_TAG:-none}. Thời điểm: $(date '+%Y-%m-%d %H:%M:%S %Z')" || true
  fi

  echo "Restoring previous devops/{caddy,docker,mockoon,monitoring} configuration..." >&2
  restore_live_config
  ROLLBACK_DONE=1

  if [[ -n "$PREV_TAG" && "$PREV_TAG" != "$NEW_TAG" ]]; then
    echo "Rolling back IMAGE_TAG to ${PREV_TAG}..." >&2
    export IMAGE_TAG="$PREV_TAG"
    update_env_var "IMAGE_TAG" "$PREV_TAG"
    if [[ "$MODE" == "ghcr" ]]; then
      "${COMPOSE_RUN_CMD[@]}" pull || true
    fi
    "${COMPOSE_RUN_CMD[@]}" up -d --no-build --remove-orphans || true
    reload_services_configs
  else
    echo "No previous verified tag available; re-applying restored configuration..." >&2
    "${COMPOSE_RUN_CMD[@]}" up -d --no-build --remove-orphans || true
    reload_services_configs
  fi
  exit 1
fi
