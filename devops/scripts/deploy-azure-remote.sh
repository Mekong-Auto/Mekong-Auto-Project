#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - AZURE VM REMOTE SMART DEPLOY WRAPPER (SV10 DEVOPS)
# Invoked by devops/scripts/deploy-azure-local.ps1 via SSH ($0.00 cost).
# Extracts the staged tarball, syncs changed app source directories only
# (leaving live devops/ untouched for snapshot), and delegates execution to
# deploy-azure-release.sh --mode local-build.
# =============================================================================
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/mekong-auto}"
TARBALL=""
NEW_TAG=""
CHANGED_SERVICES=""
UNCHANGED_SERVICES=""
SQL_CHANGED="0"
BASE_DOMAIN="mekongauto3s.id.vn"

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

echo "=== [PRE] Syncing changed application source directories to ${APP_ROOT} ==="
for src_dir in ai-service backend frontend mobile-app; do
  if [[ -d "${STAGE_DIR}/${src_dir}" ]]; then
    echo "  Syncing source: ${src_dir}/"
    mkdir -p "${APP_ROOT}/${src_dir}"
    rsync -a --delete "${STAGE_DIR}/${src_dir}/" "${APP_ROOT}/${src_dir}/"
  fi
done

RELEASE_SCRIPT="${STAGE_DIR}/devops/scripts/deploy-azure-release.sh"
if [[ ! -f "$RELEASE_SCRIPT" ]]; then
  echo "ERROR: Missing ${RELEASE_SCRIPT} inside staged deployment archive." >&2
  exit 1
fi

sed -i 's/\r$//' "$RELEASE_SCRIPT"
chmod +x "$RELEASE_SCRIPT"

APP_ROOT="$APP_ROOT" bash "$RELEASE_SCRIPT" \
  --mode local-build \
  --stage-dir "$STAGE_DIR" \
  --new-tag "$NEW_TAG" \
  --changed-services "$CHANGED_SERVICES" \
  --unchanged-services "$UNCHANGED_SERVICES" \
  --sql-changed "$SQL_CHANGED" \
  --base-domain "$BASE_DOMAIN"
