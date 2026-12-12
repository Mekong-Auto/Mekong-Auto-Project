#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - LINUX POST-DEPLOY SMOKE TEST (SV10 DEVOPS)
# Supports two modes:
#   1) --domain <base_domain> (Azure server mode): verifies Docker healthchecks
#      for all containers + live HTTPS/TLS endpoints & real JWT flow via Caddy.
#   2) No --domain (local mode): verifies localhost 127.0.0.1 published ports.
# =============================================================================
set -euo pipefail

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

check_status() {
  local name="$1"
  local url="$2"
  local expected="$3"
  local extra_header="${4:-}"
  local code
  if [[ -n "$extra_header" ]]; then
    code=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 10 -H "$extra_header" "$url" || echo "000")
  else
    code=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 10 "$url" || echo "000")
  fi
  if [[ "$code" == "$expected" ]]; then
    echo "  [PASS] $name -> HTTP $code"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] $name -> expected HTTP $expected, got HTTP $code ($url)"
    FAIL=$((FAIL + 1))
  fi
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
  echo "=== [1/3] Checking Docker container health (server mode) ==="
  for c in \
    mekong-postgres-17 \
    mekong-redis \
    mekong-minio \
    mekong-mockoon-oem \
    mekong-ai-service \
    mekong-identity-service \
    mekong-sales-service \
    mekong-parts-service \
    mekong-workshop-service \
    mekong-api-gateway \
    mekong-customer-portal \
    mekong-staff-portal \
    mekong-mobile-web \
    mekong-caddy \
    mekong-prometheus \
    mekong-grafana \
    mekong-node-exporter \
    mekong-cadvisor \
    mekong-redis-exporter \
    mekong-postgres-exporter; do
    check_container_healthy "$c"
  done

  echo "=== [2/3] Checking live HTTPS endpoints (*.${BASE_DOMAIN}) ==="
  check_status "HTTPS Root Customer Portal" "https://${BASE_DOMAIN}/" "200"
  check_status "HTTPS Portal Subdomain" "https://portal.${BASE_DOMAIN}/" "200"
  check_status "HTTPS Staff Portal" "https://staff.${BASE_DOMAIN}/" "200"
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
  check_status "HTTPS Same-Origin Public Parts Catalog" "https://${BASE_DOMAIN}/api/v1/parts?page=0&size=1" "200" "Origin: https://${BASE_DOMAIN}"
  check_status "HTTPS Same-Origin Customer Recall (with Origin)" "https://${BASE_DOMAIN}/api/public/recall/RL4BZ3CDX00000001" "200" "Origin: https://${BASE_DOMAIN}"
  check_status "HTTPS Same-Origin Parts Inventory blocked (no JWT)" "https://${BASE_DOMAIN}/api/v1/parts/inventory" "401"
  check_status "HTTPS Same-Origin Foreign Origin blocked (/api/v1)" "https://${BASE_DOMAIN}/api/v1/parts/health" "403" "Origin: https://evil.example"
  check_status "HTTPS Same-Origin Foreign Origin blocked (/api/workshop)" "https://${BASE_DOMAIN}/api/workshop/maintenance-packages" "403" "Origin: https://evil.example"
  check_status "HTTPS Staff Foreign Origin blocked" "https://staff.${BASE_DOMAIN}/api/v1/parts/health" "403" "Origin: https://evil.example"

  SEC_HDRS=$(curl -sSI --max-time 10 "https://${BASE_DOMAIN}/" 2>/dev/null | tr -d '\r' || true)
  if echo "$SEC_HDRS" | grep -qi '^strict-transport-security:' \
    && echo "$SEC_HDRS" | grep -qi '^x-content-type-options:.*nosniff' \
    && echo "$SEC_HDRS" | grep -qi '^x-frame-options:.*SAMEORIGIN' \
    && ! echo "$SEC_HDRS" | grep -qi '^server:'; then
    echo "  [PASS] HTTPS Security Headers enforced (HSTS, nosniff, SAMEORIGIN, Server hidden)"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] HTTPS Security Headers incomplete on https://${BASE_DOMAIN}/"
    FAIL=$((FAIL + 1))
  fi

  echo "=== [3/3] Checking real JWT Auth flow over HTTPS ==="
  HTTPS_LOGIN=$(curl -sS --max-time 10 -X POST "https://staff.${BASE_DOMAIN}/api/v1/auth/internal/login" \
    -H "Origin: https://staff.${BASE_DOMAIN}" \
    -H "Content-Type: application/json" \
    -d '{"identifier":"sales.staff01","password":"MekongAuto@2026","rememberMe":false}' || true)
  HTTPS_TOKEN=$(echo "$HTTPS_LOGIN" | jq -r '.data.accessToken // empty' 2>/dev/null || true)
  if [[ -n "$HTTPS_TOKEN" ]]; then
    echo "  [PASS] HTTPS Same-Origin Staff JWT login sales.staff01 -> token issued"
    PASS=$((PASS + 1))
    check_status "HTTPS Staff Same-Origin Sales /leads with JWT" "https://staff.${BASE_DOMAIN}/api/v1/sales/leads" "200" "Authorization: Bearer $HTTPS_TOKEN"
    check_status "HTTPS Staff Same-Origin Parts /parts with JWT" "https://staff.${BASE_DOMAIN}/api/v1/parts?page=0&size=1" "200" "Authorization: Bearer $HTTPS_TOKEN"
  else
    echo "  [FAIL] HTTPS Same-Origin Staff JWT login sales.staff01 failed"
    FAIL=$((FAIL + 1))
  fi

  CUST_LOGIN=$(curl -sS --max-time 10 -X POST "https://${BASE_DOMAIN}/api/v1/auth/customer/login" \
    -H "Origin: https://${BASE_DOMAIN}" \
    -H "Content-Type: application/json" \
    -d '{"identifier":"kh.nguyenvanan","password":"MekongAuto@2026","rememberMe":false}' || true)
  CUST_TOKEN=$(echo "$CUST_LOGIN" | jq -r '.data.accessToken // empty' 2>/dev/null || true)
  if [[ -n "$CUST_TOKEN" ]]; then
    echo "  [PASS] HTTPS Same-Origin Customer JWT login kh.nguyenvanan -> token issued"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] HTTPS Same-Origin Customer JWT login kh.nguyenvanan failed"
    FAIL=$((FAIL + 1))
  fi

  echo "=== [4/4] Checking Prometheus active scrape targets ==="
  PROM_JOBS=(prometheus node-exporter cadvisor redis-exporter postgres-exporter caddy)
  PROM_TARGETS=""
  for attempt in $(seq 1 6); do
    PROM_TARGETS=$(docker exec mekong-prometheus wget -qO- "http://127.0.0.1:9090/api/v1/targets" 2>/dev/null || true)
    UP_COUNT=$(echo "$PROM_TARGETS" | jq '[.data.activeTargets[] | select(.health == "up")] | length' 2>/dev/null || echo 0)
    if [[ "$UP_COUNT" -ge "${#PROM_JOBS[@]}" ]]; then
      break
    fi
    sleep 5
  done
  for job in "${PROM_JOBS[@]}"; do
    job_health=$(echo "$PROM_TARGETS" | jq -r --arg j "$job" '[.data.activeTargets[] | select(.labels.job == $j) | .health][0] // "missing"' 2>/dev/null || echo "missing")
    if [[ "$job_health" == "up" ]]; then
      echo "  [PASS] Prometheus target ${job} -> up"
      PASS=$((PASS + 1))
    else
      echo "  [FAIL] Prometheus target ${job} -> ${job_health}"
      FAIL=$((FAIL + 1))
    fi
  done

  CADV_COUNT=$(docker exec mekong-prometheus wget -qO- 'http://127.0.0.1:9090/api/v1/query?query=count(container_memory_working_set_bytes%7Bname%3D~%22mekong-.*%22%7D)' 2>/dev/null | jq -r '.data.result[0].value[1] // "0"' 2>/dev/null || echo "0")
  if [[ "$CADV_COUNT" -ge 15 ]]; then
    echo "  [PASS] cAdvisor tracking ${CADV_COUNT} Mekong containers"
    PASS=$((PASS + 1))
  else
    echo "  [FAIL] cAdvisor tracking only ${CADV_COUNT} Mekong containers (expected >= 15)"
    FAIL=$((FAIL + 1))
  fi

  if [[ -f devops/docker/.env ]]; then
    G_USER=$(grep -E '^GRAFANA_ADMIN_USER=' devops/docker/.env | tail -n 1 | cut -d= -f2- | tr -d '\r"' || echo admin)
    G_PASS=$(grep -E '^GRAFANA_ADMIN_PASSWORD=' devops/docker/.env | tail -n 1 | cut -d= -f2- | tr -d '\r"' || true)
    if [[ -n "$G_PASS" ]]; then
      ALERT_RULES=$(curl -sS --max-time 10 -u "${G_USER}:${G_PASS}" "https://monitor.${BASE_DOMAIN}/api/v1/provisioning/alert-rules" 2>/dev/null | jq 'length' 2>/dev/null || echo 0)
      if [[ "$ALERT_RULES" -ge 5 ]]; then
        echo "  [PASS] Grafana Unified Alerting provisioned (${ALERT_RULES} rules)"
        PASS=$((PASS + 1))
      else
        echo "  [FAIL] Grafana Unified Alerting rules=${ALERT_RULES} (expected >= 5)"
        FAIL=$((FAIL + 1))
      fi
    fi
  fi
else
  echo "=== [1/2] Checking local 127.0.0.1 microservices ==="
  check_status "API Gateway /health" "http://127.0.0.1:8080/health" "200"
  check_status "Identity /api/v1/auth/health" "http://127.0.0.1:8081/api/v1/auth/health" "200"
  check_status "Identity JWKS" "http://127.0.0.1:8081/.well-known/jwks.json" "200"
  check_status "Sales /health" "http://127.0.0.1:8082/health" "200"
  check_status "Parts /api/v1/parts/health" "http://127.0.0.1:8085/api/v1/parts/health" "200"
  check_status "AI /health" "http://127.0.0.1:8000/health" "200"
  check_status "Workshop public recall" "http://127.0.0.1:8084/api/v1/services/public/recalls/check/RL4BZ3CDX00000001" "200"
  check_status "Customer Portal :5173" "http://127.0.0.1:5173/" "200"
  check_status "Staff Portal :5174" "http://127.0.0.1:5174/" "200"
  check_status "MinIO Workshop demo photo" "http://127.0.0.1:9000/mekong-workshop/job-cards/33333333-3333-3333-3333-333333333333/intake/90000000-0000-4000-8000-000000000001.png" "200"
  check_status "MinIO Sales private bucket blocked" "http://127.0.0.1:9000/mekong-sales-private/" "403"

  echo "=== [2/2] Checking real JWT Auth flow through local API Gateway ==="
  LOGIN_JSON=$(curl -sS --max-time 10 -X POST "http://127.0.0.1:8080/api/v1/auth/internal/login" \
    -H "Content-Type: application/json" \
    -d '{"identifier":"sales.staff01","password":"MekongAuto@2026","rememberMe":false}' || true)
  TOKEN=$(echo "$LOGIN_JSON" | jq -r '.data.accessToken // empty' 2>/dev/null || true)
  if [[ -n "$TOKEN" ]]; then
    echo "  [PASS] Local JWT login sales.staff01 -> token issued"
    PASS=$((PASS + 1))
    check_status "Local Gateway -> Sales /leads with JWT" "http://127.0.0.1:8080/api/v1/sales/leads" "200" "Authorization: Bearer $TOKEN"
  else
    echo "  [FAIL] Local JWT login sales.staff01 failed"
    FAIL=$((FAIL + 1))
  fi
fi

echo "=== SMOKE TEST SUMMARY: PASS=${PASS}, FAIL=${FAIL} ==="
if [[ "$FAIL" -gt 0 ]]; then
  exit 1
fi
