#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - RESILIENT MAVEN CI WRAPPER (SV10 DEVOPS)
# Uses Google Maven Central mirror (<id>central</id> for full ~/.m2 cache
# compatibility with actions/setup-java), clears stale *.lastUpdated markers,
# and retries ONLY on transient network/429/5xx transfer failures.
# Real compilation errors and unit/integration test failures fail immediately
# on Attempt 1 (Fail-Fast).
# =============================================================================
set -euo pipefail

MVN_BIN="${MVN_BIN:-mvn}"
M2_REPO="${M2_REPO:-${HOME}/.m2/repository}"
MIRROR_URL="${MVN_MIRROR_URL:-https://maven-central.storage-download.googleapis.com/maven2}"
RETRY_DELAY_1="${MVN_RETRY_DELAY_1:-4}"
RETRY_DELAY_2="${MVN_RETRY_DELAY_2:-8}"

MIRROR_SETTINGS="$(mktemp)"
LOG_FILE="$(mktemp)"

cleanup() {
  rm -f "${MIRROR_SETTINGS:-}" "${LOG_FILE:-}"
}
trap cleanup EXIT

cat <<EOF > "$MIRROR_SETTINGS"
<settings>
  <mirrors>
    <mirror>
      <id>central</id>
      <name>Google Maven Central Mirror</name>
      <url>${MIRROR_URL}</url>
      <mirrorOf>central</mirrorOf>
    </mirror>
  </mirrors>
</settings>
EOF

clean_stale() {
  if [[ -d "$M2_REPO" ]]; then
    find "$M2_REPO" -name '*.lastUpdated' -delete 2>/dev/null || true
  fi
}

MVN_OPTS=(
  -B
  -ntp
  -Dmaven.artifact.threads=2
  -Daether.connector.http.retryHandler.count=5
  -Daether.transport.http.connectTimeout=30000
  -Daether.transport.http.requestTimeout=120000
)

run_mvn_once() {
  local settings_arg="$1"
  shift
  : > "$LOG_FILE"
  local rc=0
  if [[ -n "$settings_arg" ]]; then
    "$MVN_BIN" "${MVN_OPTS[@]}" -s "$settings_arg" "$@" 2>&1 | tee "$LOG_FILE" || rc=$?
  else
    "$MVN_BIN" "${MVN_OPTS[@]}" "$@" 2>&1 | tee "$LOG_FILE" || rc=$?
  fi
  return "$rc"
}

is_transient_maven_error() {
  # Never retry genuine compilation or unit/integration test failures.
  if grep -Eq 'COMPILATION ERROR|There are test failures|Tests run:.*Failures: [1-9]|Tests run:.*Errors: [1-9]' "$LOG_FILE"; then
    return 1
  fi
  # Retry only on transient artifact transfer / rate-limit / network errors.
  grep -Eiq 'status code: (429|500|502|503|504)|Too Many Requests|Could not transfer (artifact|metadata)|Transfer failed for|Non-resolvable parent POM|Could not find artifact|Failed to read artifact descriptor|Connection reset|Read timed out|Connect timed out|Connection timed out|UnknownHostException|Premature end of Content-Length|Remote host terminated the handshake' "$LOG_FILE"
}

clean_stale
rc=0
run_mvn_once "$MIRROR_SETTINGS" "$@" || rc=$?
if [[ "$rc" -eq 0 ]]; then
  exit 0
fi

if ! is_transient_maven_error; then
  exit "$rc"
fi

echo "WARN: Maven hit a transient registry/network error via Google mirror (exit=${rc}); retrying against official Maven Central in ${RETRY_DELAY_1}s..." >&2
sleep "$RETRY_DELAY_1"
clean_stale
rc=0
run_mvn_once "" "$@" || rc=$?
if [[ "$rc" -eq 0 ]]; then
  exit 0
fi

if ! is_transient_maven_error; then
  exit "$rc"
fi

echo "WARN: Maven Central fallback also hit a transient network error (exit=${rc}); final retry via Google mirror in ${RETRY_DELAY_2}s..." >&2
sleep "$RETRY_DELAY_2"
clean_stale
run_mvn_once "$MIRROR_SETTINGS" "$@"
