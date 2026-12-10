#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - AZURE VM REMOTE SMART DEPLOY RUNNER (SV10 DEVOPS)
# Invoked by devops/scripts/deploy-azure-local.ps1 via SSH ($0.00 cost).
# Builds ONLY changed services directly on the Azure VM SSD, tags unchanged
# local images to the atomic release tag, reloads Caddy, runs smoke tests,
# and automatically rolls back to the previous verified tag on any failure.
# =============================================================================
set -euo pipefail

APP_ROOT="/opt/mekong-auto"
TARBALL=""
NEW_TAG=""
CHANGED_SERVICES=""
UNCHANGED_SERVICES=""
SQL_CHANGED="0"
BASE_DOMAIN="mekongauto3s.id.vn"
GHCR_REGISTRY="ghcr.io/mekong-auto"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --tarball) TARBALL="$2"; shift 2 ;;
    --new-tag) NEW_TAG="$2"; shift 2 ;;
    --changed-services) CHANGED_SERVICES="$2"; shift 2 ;;
    --unchanged-services) UNCHANGED_SERVICES="$2"; shift 2 ;;
    --sql-changed) SQL_CHANGED="$2"; shift 2 ;;
    --base-domain) BASE_DOMAIN="$2"; shift 2 ;;
    *) echo "ERROR: Unknown option: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "$TARBALL" || ! -f "$TARBALL" || -z "$NEW_TAG" ]]; then
  echo "ERROR: --tarball (existing file) and --new-tag are required." >&2
  exit 2
fi

cd "$APP_ROOT"
if [[ ! -f devops/docker/.env ]]; then
  echo "ERROR: ${APP_ROOT}/devops/docker/.env is missing on server." >&2
  exit 1
fi

STAGE_DIR="/tmp/mekong-stage-$$"
cleanup() {
  rm -rf "$STAGE_DIR" "$TARBALL" /tmp/mekong-bootstrap 2>/dev/null || true
}
trap cleanup EXIT

mkdir -p "$STAGE_DIR"
tar -xzf "$TARBALL" -C "$STAGE_DIR"

echo "=== [1/6] Syncing updated descriptors & changed source directories ==="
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

for src_dir in ai-service backend frontend mobile-app; do
  if [[ -d "${STAGE_DIR}/${src_dir}" ]]; then
    echo "  Syncing source: ${src_dir}/"
    mkdir -p "${APP_ROOT}/${src_dir}"
    rsync -a --delete "${STAGE_DIR}/${src_dir}/" "${APP_ROOT}/${src_dir}/"
  fi
done

sed -i 's/\r$//' devops/caddy/Caddyfile devops/docker/database-init.sh devops/scripts/*.sh devops/scripts/*.py devops/monitoring/prometheus/prometheus.yml 2>/dev/null || true
chmod +x devops/docker/database-init.sh devops/scripts/*.sh devops/scripts/*.py 2>/dev/null || true

PREV_TAG=""
if [[ -f .current_image_tag ]]; then
  PREV_TAG="$(tr -d '\r\n' < .current_image_tag)"
fi
echo "Deploying IMAGE_TAG=${NEW_TAG} (previous_verified=${PREV_TAG:-none})..."

echo "=== [2/6] Tagging unchanged local images -> ${NEW_TAG} ==="
for svc in $UNCHANGED_SERVICES; do
  img="${GHCR_REGISTRY}/mekong-${svc}"
  if [[ -n "$PREV_TAG" ]] && docker image inspect "${img}:${PREV_TAG}" >/dev/null 2>&1; then
    docker tag "${img}:${PREV_TAG}" "${img}:${NEW_TAG}"
    echo "  [REUSE] ${svc} (${PREV_TAG} -> ${NEW_TAG})"
  elif docker image inspect "${img}:develop" >/dev/null 2>&1; then
    docker tag "${img}:develop" "${img}:${NEW_TAG}"
    echo "  [REUSE] ${svc} (develop -> ${NEW_TAG})"
  else
    echo "ERROR: Local image missing for unchanged service '${svc}'. Re-run with -Services '${svc}' or -ForceRebuildAll." >&2
    exit 1
  fi
done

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

export IMAGE_TAG="$NEW_TAG"
export DOCKER_BUILDKIT=1

if [[ -n "$CHANGED_SERVICES" ]]; then
  echo "=== [3/6] Building changed service(s) on Azure VM: ${CHANGED_SERVICES} ==="
  # shellcheck disable=SC2086
  "${COMPOSE_BUILD_CMD[@]}" build $CHANGED_SERVICES
  for svc in $CHANGED_SERVICES; do
    img="${GHCR_REGISTRY}/mekong-${svc}"
    docker tag "${img}:${NEW_TAG}" "${img}:develop"
  done
else
  echo "=== [3/6] No service images changed (config/SQL-only deploy) ==="
fi

if [[ "$SQL_CHANGED" == "1" ]]; then
  echo "=== [4/6] Applying updated PostgreSQL 17 scripts via database-init ==="
  "${COMPOSE_RUN_CMD[@]}" run --rm --no-deps database-init
else
  echo "=== [4/6] No SQL changes detected (skipping database-init) ==="
fi

echo "=== [5/6] Starting updated containers & reloading Caddy ==="
# Clear any expired GitHub Actions GHCR token so public ghcr.io images (e.g., cadvisor) pull cleanly
docker logout ghcr.io >/dev/null 2>&1 || true
"${COMPOSE_RUN_CMD[@]}" up -d --no-build --remove-orphans

if docker ps --format '{{.Names}}' | grep -qx 'mekong-caddy'; then
  docker exec mekong-caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
fi

if docker ps --format '{{.Names}}' | grep -qx 'mekong-prometheus'; then
  docker exec mekong-prometheus wget -qO- --post-data='' http://127.0.0.1:9090/-/reload >/dev/null 2>&1 || true
fi

if docker ps --format '{{.Names}}' | grep -qx 'mekong-grafana'; then
  G_U=$(grep -E '^GRAFANA_ADMIN_USER=' devops/docker/.env | tail -n 1 | cut -d= -f2- | tr -d '\r"' || echo admin)
  G_P=$(grep -E '^GRAFANA_ADMIN_PASSWORD=' devops/docker/.env | tail -n 1 | cut -d= -f2- | tr -d '\r"' || true)
  if [[ -n "$G_P" ]]; then
    curl -sS -o /dev/null -X POST --max-time 8 -u "${G_U}:${G_P}" "https://monitor.${BASE_DOMAIN}/api/admin/provisioning/alerting/reload" || true
    curl -sS -o /dev/null -X POST --max-time 8 -u "${G_U}:${G_P}" "https://monitor.${BASE_DOMAIN}/api/admin/provisioning/dashboards/reload" || true
  fi
fi

echo "=== [6/6] Waiting for services & running live HTTPS smoke test ==="
READY=0
for i in $(seq 1 36); do
  c_gw=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "https://api.${BASE_DOMAIN}/health" || echo 000)
  c_id=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "https://api.${BASE_DOMAIN}/api/v1/auth/health" || echo 000)
  c_pt=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "https://api.${BASE_DOMAIN}/api/v1/parts/health" || echo 000)
  c_ws=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "https://api.${BASE_DOMAIN}/api/v1/services/public/recalls/check/RL4BZ3CDX00000001" || echo 000)
  c_fe=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "https://${BASE_DOMAIN}/" || echo 000)
  c_mw=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "https://app.${BASE_DOMAIN}/" || echo 000)
  c_gr=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "https://monitor.${BASE_DOMAIN}/api/health" || echo 000)
  h_sl=$(docker inspect --format '{{.State.Health.Status}}' mekong-sales-service 2>/dev/null || echo missing)
  h_ws=$(docker inspect --format '{{.State.Health.Status}}' mekong-workshop-service 2>/dev/null || echo missing)
  h_pt=$(docker inspect --format '{{.State.Health.Status}}' mekong-parts-service 2>/dev/null || echo missing)
  h_ai=$(docker inspect --format '{{.State.Health.Status}}' mekong-ai-service 2>/dev/null || echo missing)
  h_pr=$(docker inspect --format '{{.State.Health.Status}}' mekong-prometheus 2>/dev/null || echo missing)
  h_gr=$(docker inspect --format '{{.State.Health.Status}}' mekong-grafana 2>/dev/null || echo missing)
  if [[ "$c_gw" == "200" && "$c_id" == "200" && "$c_pt" == "200" && "$c_ws" == "200" && "$c_fe" == "200" && "$c_mw" == "200" && "$c_gr" == "200" && "$h_sl" == "healthy" && "$h_ws" == "healthy" && "$h_pt" == "healthy" && "$h_ai" == "healthy" && "$h_pr" == "healthy" && "$h_gr" == "healthy" ]]; then
    echo "All services, HTTPS & Monitoring ready after $((i * 5))s."
    READY=1
    break
  fi
  echo "  [wait ${i}/36] gw=${c_gw} id=${c_id} parts=${c_pt}/${h_pt} ws=${c_ws}/${h_ws} fe=${c_fe} app=${c_mw} mon=${c_gr}/${h_gr} sales=${h_sl} ai=${h_ai} prom=${h_pr}"
  sleep 5
done

if [[ "$READY" == "1" ]] && ./devops/scripts/smoke-test-linux.sh --domain "$BASE_DOMAIN"; then
  echo "$NEW_TAG" > .current_image_tag
  if grep -q '^IMAGE_TAG=' devops/docker/.env; then
    sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=${NEW_TAG}/" devops/docker/.env
  else
    echo "IMAGE_TAG=${NEW_TAG}" >> devops/docker/.env
  fi
  echo "DEPLOY VERIFIED: ${NEW_TAG} (built on Azure VM - \$0.00 Actions)"
  docker image prune -f --filter "until=48h" >/dev/null 2>&1 || true
else
  echo "SMOKE TEST FAILED for ${NEW_TAG}!" >&2
  "${COMPOSE_RUN_CMD[@]}" ps || true
  if [[ -f devops/scripts/send-gmail-alert.py ]] && command -v python3 >/dev/null 2>&1; then
    python3 devops/scripts/send-gmail-alert.py \
      --env-file devops/docker/.env \
      --subject "[Mekong Auto 3S] [ROLLBACK] Deploy Azure VM bị hoàn tác (${NEW_TAG})" \
      --body "Deploy bản ${NEW_TAG} không vượt qua HTTPS smoke test và đang tự động rollback về ${PREV_TAG:-none}. Thời điểm: $(date '+%Y-%m-%d %H:%M:%S %Z')" || true
  fi
  if [[ -n "$PREV_TAG" && "$PREV_TAG" != "$NEW_TAG" ]]; then
    echo "Rolling back to previous verified tag: ${PREV_TAG}..." >&2
    export IMAGE_TAG="$PREV_TAG"
    "${COMPOSE_RUN_CMD[@]}" up -d --no-build --remove-orphans
    if docker ps --format '{{.Names}}' | grep -qx 'mekong-caddy'; then
      docker exec mekong-caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile || true
    fi
    if grep -q '^IMAGE_TAG=' devops/docker/.env; then
      sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=${PREV_TAG}/" devops/docker/.env || true
    fi
  fi
  exit 1
fi
