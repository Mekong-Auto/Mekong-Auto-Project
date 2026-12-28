#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - LINUX POST-DEPLOY SMOKE TEST (SV10 DEVOPS)
# Supports two modes:
#   1) --domain <base_domain> (Azure server mode): verifies Docker healthchecks
#      for all 24 containers, live HTTPS/TLS endpoints & security headers, real
#      JWT flow via Caddy, all 10 Prometheus jobs / 24 targets, Blackbox SLA,
#      TLS cert expiry, and nightly backup freshness.
#   2) No --domain (local mode): verifies localhost 127.0.0.1 published ports.
# =============================================================================
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/mekong-auto}"
ENV_FILE="${ENV_FILE:-${APP_ROOT}/devops/docker/.env}"
BACKUP_ROOT="${BACKUP_ROOT:-${APP_ROOT}/backups}"
BASE_DOMAIN=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain)
      BASE_DOMAIN="$2"
      shift 2
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

PASS=0
FAIL=0
WARN=0

check_status() {
  local name="$1"
  local url="$2"
  local expected="$3"
  local extra_header="${4:-}"
  local code="000"
  local attempt
  for attempt in 1 2 3; do
    if [[ -n "$extra_header" ]]; then
      code=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 10 -H "$extra_header" "$url" 2>/dev/null || echo "000")
    else
      code=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 10 "$url" 2>/dev/null || echo "000")
    fi
    if [[ "$code" == "$expected" ]]; then
      break
    fi
    case "$code" in
      000|502|503|504)
        if [[ "$attempt" -lt 3 ]]; then
          sleep 2
          continue
        fi
        ;;
      *)
        break
        ;;
    esac
  done
  if [[ "$code" == "$expected" ]]; then
    echo "  [PASS] $name -> HTTP $code"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] $name -> expected HTTP $expected, got HTTP $code ($url)"
    FAIL=$((FAIL + 1))
  fi
}

fetch_headers() {
  local url="$1"
  local hdrs=""
  local attempt
  for attempt in 1 2; do
    hdrs=$(curl -sSI --max-time 10 "$url" 2>/dev/null | tr -d '\r' || true)
    if [[ -n "$hdrs" ]]; then
      printf '%s\n' "$hdrs"
      return 0
    fi
    if [[ "$attempt" -lt 2 ]]; then
      sleep 2
    fi
  done
  return 0
}

login_get_token() {
  local url="$1"
  local payload="$2"
  local origin_header="${3:-}"
  local raw="" code="000" body="" token="" attempt
  for attempt in 1 2; do
    if [[ -n "$origin_header" ]]; then
      raw=$(curl -sS --max-time 10 -w $'\n%{http_code}' -X POST "$url" \
        -H "$origin_header" \
        -H "Content-Type: application/json" \
        -d "$payload" 2>/dev/null || printf '\n000')
    else
      raw=$(curl -sS --max-time 10 -w $'\n%{http_code}' -X POST "$url" \
        -H "Content-Type: application/json" \
        -d "$payload" 2>/dev/null || printf '\n000')
    fi
    code="${raw##*$'\n'}"
    body="${raw%$'\n'*}"
    token=$(jq -r '.data.accessToken // empty' <<< "$body" 2>/dev/null || true)
    if [[ -n "$token" ]]; then
      printf '%s' "$token"
      return 0
    fi
    case "$code" in
      000|502|503|504)
        if [[ "$attempt" -lt 2 ]]; then
          sleep 3
          continue
        fi
        ;;
      *)
        break
        ;;
    esac
  done
  return 0
}

check_container_healthy() {
  local container="$1"
  local state
  state=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container" 2>/dev/null || echo "missing")
  if [[ "$state" == "healthy" || "$state" == "running" ]]; then
    echo "  [PASS] Container $container -> $state"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] Container $container -> $state"
    FAIL=$((FAIL + 1))
  fi
}

if [[ -n "$BASE_DOMAIN" ]]; then
  echo "=== [1/5] Checking Docker container health (24 server containers) ==="
  for c in \
    mekong-postgres-17 \
    mekong-redis \
    mekong-minio \
    mekong-mockoon-oem \
    mekong-ai-service \
    mekong-identity-service \
    mekong-sales-service \
    mekong-vehicle-service \
    mekong-parts-service \
    mekong-workshop-service \
    mekong-finance-service \
    mekong-api-gateway \
    mekong-customer-portal \
    mekong-staff-portal \
    mekong-admin-portal \
    mekong-mobile-web \
    mekong-caddy \
    mekong-prometheus \
    mekong-grafana \
    mekong-node-exporter \
    mekong-cadvisor \
    mekong-redis-exporter \
    mekong-postgres-exporter \
    mekong-blackbox-exporter; do
    check_container_healthy "$c"
  done

  echo "=== [2/5] Checking live HTTPS endpoints & security headers (*.${BASE_DOMAIN}) ==="
  check_status "HTTPS Root Customer Portal" "https://${BASE_DOMAIN}/" "200"
  check_status "HTTPS Portal Subdomain" "https://portal.${BASE_DOMAIN}/" "200"
  check_status "HTTPS Staff Portal" "https://staff.${BASE_DOMAIN}/" "200"
  check_status "HTTPS Admin Portal" "https://admin.${BASE_DOMAIN}/" "200"
  check_status "HTTPS Mobile Web (iOS PWA)" "https://app.${BASE_DOMAIN}/" "200"
  check_status "HTTPS Mobile Web Manifest" "https://app.${BASE_DOMAIN}/manifest.json" "200"
  check_status "HTTPS Grafana Monitoring /api/health" "https://monitor.${BASE_DOMAIN}/api/health" "200"
  check_status "HTTPS Grafana Auth Enforced (/api/org)" "https://monitor.${BASE_DOMAIN}/api/org" "401"
  check_status "HTTPS API Gateway /health" "https://api.${BASE_DOMAIN}/health" "200"
  check_status "HTTPS Identity /api/v1/auth/health" "https://api.${BASE_DOMAIN}/api/v1/auth/health" "200"
  check_status "HTTPS Identity JWKS" "https://api.${BASE_DOMAIN}/.well-known/jwks.json" "200"
  check_status "HTTPS Parts /api/v1/parts/health" "https://api.${BASE_DOMAIN}/api/v1/parts/health" "200"
  check_status "HTTPS Workshop public recall" "https://api.${BASE_DOMAIN}/api/v1/services/public/recalls/check/RL4BZ3CDX00000001" "200"
  check_status "HTTPS MinIO Workshop demo photo" "https://storage.${BASE_DOMAIN}/mekong-workshop/job-cards/33333333-3333-3333-3333-333333333333/intake/90000000-0000-4000-8000-000000000001.png" "200"
  check_status "HTTPS MinIO Sales private blocked" "https://storage.${BASE_DOMAIN}/mekong-sales-private/" "403"
  check_status "HTTPS MinIO Backups private blocked" "https://storage.${BASE_DOMAIN}/mekong-backups/" "403"
  check_status "HTTPS MinIO Downloads directory blocked" "https://storage.${BASE_DOMAIN}/mekong-downloads/" "403"
  check_status "HTTPS Same-Origin Public Parts Catalog" "https://${BASE_DOMAIN}/api/v1/parts?page=0&size=1" "200" "Origin: https://${BASE_DOMAIN}"
  check_status "HTTPS Same-Origin Customer Recall (with Origin)" "https://${BASE_DOMAIN}/api/public/recall/RL4BZ3CDX00000001" "200" "Origin: https://${BASE_DOMAIN}"
  check_status "HTTPS Same-Origin Parts Inventory blocked (no JWT)" "https://${BASE_DOMAIN}/api/v1/parts/inventory" "401"
  check_status "HTTPS Same-Origin Foreign Origin blocked (/api/v1)" "https://${BASE_DOMAIN}/api/v1/parts/health" "403" "Origin: https://evil.example"
  check_status "HTTPS Same-Origin Foreign Origin blocked (/api/workshop)" "https://${BASE_DOMAIN}/api/workshop/maintenance-packages" "403" "Origin: https://evil.example"
  check_status "HTTPS Staff Foreign Origin blocked" "https://staff.${BASE_DOMAIN}/api/v1/parts/health" "403" "Origin: https://evil.example"
  check_status "HTTPS Admin Foreign Origin blocked" "https://admin.${BASE_DOMAIN}/api/v1/parts/health" "403" "Origin: https://evil.example"

  SEC_HDRS=$(fetch_headers "https://${BASE_DOMAIN}/")
  if grep -qi '^strict-transport-security:' <<< "$SEC_HDRS" \
    && grep -qi '^x-content-type-options:.*nosniff' <<< "$SEC_HDRS" \
    && grep -qi '^x-frame-options:.*SAMEORIGIN' <<< "$SEC_HDRS" \
    && ! grep -qi '^server:' <<< "$SEC_HDRS"; then
    echo "  [PASS] HTTPS Security Headers enforced on https://${BASE_DOMAIN}/"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] HTTPS Security Headers incomplete on https://${BASE_DOMAIN}/"
    FAIL=$((FAIL + 1))
  fi

  STORAGE_HDRS=$(fetch_headers "https://storage.${BASE_DOMAIN}/minio/health/live")
  if grep -qi '^strict-transport-security:' <<< "$STORAGE_HDRS" \
    && grep -qi '^x-content-type-options:.*nosniff' <<< "$STORAGE_HDRS" \
    && ! grep -qi '^server:' <<< "$STORAGE_HDRS"; then
    echo "  [PASS] Storage Security Headers enforced on https://storage.${BASE_DOMAIN}/"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] Storage Security Headers incomplete on https://storage.${BASE_DOMAIN}/"
    FAIL=$((FAIL + 1))
  fi

  echo "=== [3/5] Checking real JWT Auth flow over HTTPS ==="
  ANALYTICS_FROM=$(date -u -d '30 days ago' '+%Y-%m-%dT00:00:00Z' 2>/dev/null || date -u '+%Y-%m-01T00:00:00Z')
  ANALYTICS_TO=$(date -u '+%Y-%m-%dT23:59:59Z')
  HTTPS_TOKEN=$(login_get_token \
    "https://staff.${BASE_DOMAIN}/api/v1/auth/internal/login" \
    '{"identifier":"sales.staff01","password":"MekongAuto@2026","rememberMe":false}' \
    "Origin: https://staff.${BASE_DOMAIN}")
  if [[ -n "$HTTPS_TOKEN" ]]; then
    echo "  [PASS] HTTPS Same-Origin Staff JWT login sales.staff01 -> token issued"
    PASS=$((PASS + 1))
    check_status "HTTPS Staff Same-Origin Sales /leads with JWT" "https://staff.${BASE_DOMAIN}/api/v1/sales/leads" "200" "Authorization: Bearer $HTTPS_TOKEN"
    check_status "HTTPS Staff Same-Origin Parts /parts with JWT" "https://staff.${BASE_DOMAIN}/api/v1/parts?page=0&size=1" "200" "Authorization: Bearer $HTTPS_TOKEN"
    check_status "HTTPS Staff Same-Origin Vehicle catalog via Gateway" "https://staff.${BASE_DOMAIN}/api/v1/vehicles/catalog/models" "200" "Authorization: Bearer $HTTPS_TOKEN"
    check_status "HTTPS Staff Same-Origin Sales -> Vehicle HTTP catalog" "https://staff.${BASE_DOMAIN}/api/v1/sales/vehicle-catalog/models" "200" "Authorization: Bearer $HTTPS_TOKEN"
    check_status "HTTPS Staff blocked on Sales Analytics (403)" "https://staff.${BASE_DOMAIN}/api/v1/sales/analytics/lead-classification?from=${ANALYTICS_FROM}&to=${ANALYTICS_TO}" "403" "Authorization: Bearer $HTTPS_TOKEN"
  else
    echo "  [FAIL] HTTPS Same-Origin Staff JWT login sales.staff01 failed"
    FAIL=$((FAIL + 1))
  fi

  GM_TOKEN=$(login_get_token \
    "https://admin.${BASE_DOMAIN}/api/v1/auth/internal/login" \
    '{"identifier":"gm.director","password":"MekongAuto@2026","rememberMe":false}' \
    "Origin: https://admin.${BASE_DOMAIN}")
  if [[ -n "$GM_TOKEN" ]]; then
    echo "  [PASS] HTTPS Same-Origin GM JWT login gm.director -> token issued"
    PASS=$((PASS + 1))
    check_status "HTTPS GM Vehicle inventory summary" "https://admin.${BASE_DOMAIN}/api/v1/vehicles/inventory/summary" "200" "Authorization: Bearer $GM_TOKEN"
    check_status "HTTPS GM Finance collections report" "https://admin.${BASE_DOMAIN}/api/v1/finance/reports/collections?from=${ANALYTICS_FROM}&to=${ANALYTICS_TO}" "200" "Authorization: Bearer $GM_TOKEN"
    check_status "HTTPS GM Sales Analytics lead classification" "https://admin.${BASE_DOMAIN}/api/v1/sales/analytics/lead-classification?from=${ANALYTICS_FROM}&to=${ANALYTICS_TO}" "200" "Authorization: Bearer $GM_TOKEN"
  else
    echo "  [FAIL] HTTPS Same-Origin GM JWT login gm.director failed"
    FAIL=$((FAIL + 1))
  fi

  ADMIN_TOKEN=$(login_get_token \
    "https://admin.${BASE_DOMAIN}/api/v1/auth/internal/login" \
    '{"identifier":"admin.system","password":"MekongAuto@2026","rememberMe":false}' \
    "Origin: https://admin.${BASE_DOMAIN}")
  if [[ -n "$ADMIN_TOKEN" ]]; then
    echo "  [PASS] HTTPS Same-Origin Admin JWT login admin.system -> token issued"
    PASS=$((PASS + 1))
    check_status "HTTPS Admin Same-Origin Warranty Claims with JWT" "https://admin.${BASE_DOMAIN}/api/v1/services/warranty-claims" "200" "Authorization: Bearer $ADMIN_TOKEN"
  else
    echo "  [FAIL] HTTPS Same-Origin Admin JWT login admin.system failed"
    FAIL=$((FAIL + 1))
  fi

  CUST_TOKEN=$(login_get_token \
    "https://${BASE_DOMAIN}/api/v1/auth/customer/login" \
    '{"identifier":"kh.nguyenvanan","password":"MekongAuto@2026","rememberMe":false}' \
    "Origin: https://${BASE_DOMAIN}")
  if [[ -n "$CUST_TOKEN" ]]; then
    echo "  [PASS] HTTPS Same-Origin Customer JWT login kh.nguyenvanan -> token issued"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] HTTPS Same-Origin Customer JWT login kh.nguyenvanan failed"
    FAIL=$((FAIL + 1))
  fi

  echo "=== [4/5] Checking Prometheus active scrape targets (10 jobs / 24 targets) ==="
  PROM_JOBS=(
    prometheus
    node-exporter
    cadvisor
    redis-exporter
    postgres-exporter
    caddy
    blackbox-exporter
    blackbox-https
    blackbox-internal
    blackbox-internal-auth
  )
  PROM_JOBS_JSON='["prometheus","node-exporter","cadvisor","redis-exporter","postgres-exporter","caddy","blackbox-exporter","blackbox-https","blackbox-internal","blackbox-internal-auth"]'
  PROM_TARGETS=""
  for _attempt in $(seq 1 12); do
    PROM_TARGETS=$(docker exec mekong-prometheus wget -qO- "http://127.0.0.1:9090/api/v1/targets" 2>/dev/null || true)
    ALL_UP=$(jq -r --argjson jobs "$PROM_JOBS_JSON" '
      (.data.activeTargets // []) as $t |
      if ($jobs | all(. as $j | ($t | map(select(.labels.job == $j))) | (length > 0 and all(.health == "up"))))
      then "1" else "0" end
    ' <<< "$PROM_TARGETS" 2>/dev/null || echo "0")
    if [[ "$ALL_UP" == "1" ]]; then
      break
    fi
    sleep 5
  done

  for job in "${PROM_JOBS[@]}"; do
    job_summary=$(jq -r --arg j "$job" '
      [.data.activeTargets[]? | select(.labels.job == $j)] as $items |
      if ($items | length) == 0 then "missing 0/0"
      elif ($items | all(.health == "up")) then "up \($items | length)/\($items | length)"
      else "degraded \([$items[] | select(.health == "up")] | length)/\($items | length)"
      end
    ' <<< "$PROM_TARGETS" 2>/dev/null || echo "missing 0/0")
    if [[ "$job_summary" == up\ * ]]; then
      echo "  [PASS] Prometheus job ${job} -> ${job_summary}"
      PASS=$((PASS + 1))
    else
      echo "  [FAIL] Prometheus job ${job} -> ${job_summary}"
      FAIL=$((FAIL + 1))
    fi
  done

  CADV_COUNT="0"
  for _cadv in $(seq 1 6); do
    CADV_COUNT=$(docker exec mekong-prometheus wget -qO- 'http://127.0.0.1:9090/api/v1/query?query=count(container_memory_working_set_bytes%7Bname%3D~%22mekong-.*%22%7D)' 2>/dev/null | jq -r '.data.result[0].value[1] // "0"' 2>/dev/null || echo "0")
    if [[ "$CADV_COUNT" =~ ^[0-9]+$ && "$CADV_COUNT" -ge 15 ]]; then
      break
    fi
    if [[ "$_cadv" -lt 6 ]]; then
      echo "  [wait ${_cadv}/6] waiting for fresh cAdvisor scrape (count=${CADV_COUNT:-0})..."
      sleep 5
    fi
  done
  if [[ "$CADV_COUNT" =~ ^[0-9]+$ && "$CADV_COUNT" -ge 15 ]]; then
    echo "  [PASS] cAdvisor tracking ${CADV_COUNT} Mekong containers"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] cAdvisor tracking only ${CADV_COUNT:-0} Mekong containers (expected >= 15)"
    FAIL=$((FAIL + 1))
  fi

  if [[ -f "$ENV_FILE" ]]; then
    G_USER=$(grep -E '^GRAFANA_ADMIN_USER=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r"' || echo admin)
    G_PASS=$(grep -E '^GRAFANA_ADMIN_PASSWORD=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r"' || true)
    if [[ -n "$G_PASS" ]]; then
      ALERT_RULES="0"
      for _alert in 1 2 3; do
        ALERT_RULES=$(curl -sS --max-time 10 -u "${G_USER}:${G_PASS}" "https://monitor.${BASE_DOMAIN}/api/v1/provisioning/alert-rules" 2>/dev/null | jq 'length' 2>/dev/null || echo "0")
        if [[ "$ALERT_RULES" =~ ^[0-9]+$ && "$ALERT_RULES" -ge 8 ]]; then
          break
        fi
        if [[ "$_alert" -lt 3 ]]; then
          sleep 3
        fi
      done
      if [[ "$ALERT_RULES" =~ ^[0-9]+$ && "$ALERT_RULES" -ge 8 ]]; then
        echo "  [PASS] Grafana Unified Alerting provisioned (${ALERT_RULES} rules)"
        PASS=$((PASS + 1))
      else
        echo "  [FAIL] Grafana Unified Alerting rules=${ALERT_RULES:-0} (expected >= 8)"
        FAIL=$((FAIL + 1))
      fi
    fi
  fi

  echo "=== [5/5] Checking Blackbox SLA, TLS Cert Expiry & Backup Freshness ==="
  PROBE_TOTAL="0"
  DOWN_PROBES="query_error"
  for _bb in $(seq 1 9); do
    PROBE_TOTAL=$(docker exec mekong-prometheus wget -qO- 'http://127.0.0.1:9090/api/v1/query?query=count(probe_success%7Bjob%3D~%22blackbox-.*%22%7D)' 2>/dev/null | jq -r '.data.result[0].value[1] // "0"' 2>/dev/null || echo "0")
    DOWN_PROBES=$(docker exec mekong-prometheus wget -qO- 'http://127.0.0.1:9090/api/v1/query?query=probe_success%7Bjob%3D~%22blackbox-.*%22%7D%20%3D%3D%200' 2>/dev/null | jq -r '[.data.result[]? | (.metric.service // .metric.instance)] | join(",")' 2>/dev/null || echo "query_error")
    if [[ "$PROBE_TOTAL" =~ ^[0-9]+$ && "$PROBE_TOTAL" -ge 17 && -z "$DOWN_PROBES" ]]; then
      break
    fi
    if [[ "$_bb" -lt 9 ]]; then
      echo "  [wait ${_bb}/9] waiting for fresh Blackbox SLA scrape (total=${PROBE_TOTAL:-0}, down=${DOWN_PROBES:-none})..."
      sleep 5
    fi
  done
  if [[ "$PROBE_TOTAL" =~ ^[0-9]+$ && "$PROBE_TOTAL" -ge 17 && -z "$DOWN_PROBES" ]]; then
    echo "  [PASS] Blackbox SLA probes all UP (${PROBE_TOTAL} endpoints)"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] Blackbox SLA probes degraded (total=${PROBE_TOTAL:-0}, down=${DOWN_PROBES:-none})"
    FAIL=$((FAIL + 1))
  fi

  TLS_MIN_DAYS="none"
  for _tls_q in $(seq 1 6); do
    TLS_MIN_DAYS=$(docker exec mekong-prometheus wget -qO- 'http://127.0.0.1:9090/api/v1/query?query=((probe_ssl_earliest_cert_expiry%7Bjob%3D%22blackbox-https%22%7D%20%3E%200)%20-%20time())%20%2F%2086400' 2>/dev/null | jq -r '[.data.result[]?.value[1] | tonumber] | if length == 0 then "none" else (min | floor | tostring) end' 2>/dev/null || echo "none")
    if [[ "$TLS_MIN_DAYS" =~ ^-?[0-9]+$ ]]; then
      break
    fi
    if [[ "$_tls_q" -lt 6 ]]; then
      sleep 5
    fi
  done
  if ! [[ "$TLS_MIN_DAYS" =~ ^-?[0-9]+$ ]]; then
    echo "  [FAIL] TLS certificate expiry metrics unavailable from blackbox-https"
    FAIL=$((FAIL + 1))
  elif [[ "$TLS_MIN_DAYS" -le 7 ]]; then
    echo "  [FAIL] TLS certificate expires in ${TLS_MIN_DAYS} day(s) (<= 7d critical threshold)"
    FAIL=$((FAIL + 1))
  elif [[ "$TLS_MIN_DAYS" -le 14 ]]; then
    echo "  [WARN] TLS certificate expires in ${TLS_MIN_DAYS} day(s) (8..14d renewal window)"
    WARN=$((WARN + 1))
    PASS=$((PASS + 1))
  else
    echo "  [PASS] TLS certificates valid (min remaining: ${TLS_MIN_DAYS} day(s))"
    PASS=$((PASS + 1))
  fi

  LATEST_BACKUP=""
  if [[ -d "$BACKUP_ROOT" ]]; then
    LATEST_BACKUP=$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9]' | LC_ALL=C sort | tail -n 1 || true)
  fi
  if [[ -n "$LATEST_BACKUP" && -d "$LATEST_BACKUP" ]]; then
    backup_mtime=$(stat -c %Y "$LATEST_BACKUP" 2>/dev/null || echo 0)
    now_ts=$(date +%s)
    age_hours=$(( (now_ts - backup_mtime) / 3600 ))
    if [[ "$age_hours" -lt 26 ]]; then
      echo "  [PASS] Latest DB backup $(basename "$LATEST_BACKUP") is fresh (${age_hours}h ago < 26h)"
      PASS=$((PASS + 1))
    else
      echo "  [WARN] Latest DB backup $(basename "$LATEST_BACKUP") is ${age_hours}h old (>= 26h; non-blocking)"
      WARN=$((WARN + 1))
    fi
  else
    echo "  [WARN] No local DB backup snapshot found in ${BACKUP_ROOT} (non-blocking)"
    WARN=$((WARN + 1))
  fi
else
  echo "=== [1/2] Checking local 127.0.0.1 microservices ==="
  check_status "API Gateway /health" "http://127.0.0.1:8080/health" "200"
  check_status "Identity /api/v1/auth/health" "http://127.0.0.1:8081/api/v1/auth/health" "200"
  check_status "Identity JWKS" "http://127.0.0.1:8081/.well-known/jwks.json" "200"
  check_status "Sales /health" "http://127.0.0.1:8082/health" "200"
  check_status "Vehicle /health" "http://127.0.0.1:8083/health" "200"
  check_status "Parts /api/v1/parts/health" "http://127.0.0.1:8085/api/v1/parts/health" "200"
  check_status "Finance /health" "http://127.0.0.1:8086/health" "200"
  check_status "AI /" "http://127.0.0.1:8000/" "200"
  check_status "Workshop public recall" "http://127.0.0.1:8084/api/v1/services/public/recalls/check/RL4BZ3CDX00000001" "200"
  check_status "Customer Portal :5173" "http://127.0.0.1:5173/" "200"
  check_status "Staff Portal :5174" "http://127.0.0.1:5174/" "200"
  check_status "Admin Portal :5175" "http://127.0.0.1:5175/" "200"
  check_status "MinIO Workshop demo photo" "http://127.0.0.1:9000/mekong-workshop/job-cards/33333333-3333-3333-3333-333333333333/intake/90000000-0000-4000-8000-000000000001.png" "200"
  check_status "MinIO Sales private bucket blocked" "http://127.0.0.1:9000/mekong-sales-private/" "403"

  echo "=== [2/2] Checking real JWT Auth flow through local API Gateway ==="
  TOKEN=$(login_get_token \
    "http://127.0.0.1:8080/api/v1/auth/internal/login" \
    '{"identifier":"sales.staff01","password":"MekongAuto@2026","rememberMe":false}')
  if [[ -n "$TOKEN" ]]; then
    echo "  [PASS] Local JWT login sales.staff01 -> token issued"
    PASS=$((PASS + 1))
    check_status "Local Gateway -> Sales /leads with JWT" "http://127.0.0.1:8080/api/v1/sales/leads" "200" "Authorization: Bearer $TOKEN"
  else
    echo "  [FAIL] Local JWT login sales.staff01 failed"
    FAIL=$((FAIL + 1))
  fi
fi

echo "=== SMOKE TEST SUMMARY: PASS=${PASS}, WARN=${WARN}, FAIL=${FAIL} ==="
if [[ "$FAIL" -gt 0 ]]; then
  exit 1
fi
