#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - AZURE VM WEEKLY MAINTENANCE & HEALTH REPORT
# Runs on Azure Ubuntu VM (cron: Sunday 23:00 Asia/Ho_Chi_Minh, $0.00 cost).
# Tasks:
#   1. Prune BuildKit cache older than 7 days (168h)
#   2. Prune dangling images
#   3. Safely prune old sha-* GHCR tags per repository (keeping :develop,
#      .current_image_tag, .env IMAGE_TAG, and top 2 newest sha-* tags)
#   4. Rotate backup.log (and maintenance.log) if > 5 MiB (5,242,880 bytes)
#   5. Send Vietnamese HTML Weekly Health Report via send-gmail-alert.py
# Usage:
#   ./devops/scripts/vm-maintenance.sh [--install-cron] [--dry-run]
# =============================================================================
set -euo pipefail

APP_ROOT="${APP_ROOT:-/opt/mekong-auto}"
ENV_FILE="${ENV_FILE:-${APP_ROOT}/devops/docker/.env}"
BACKUP_ROOT="${BACKUP_ROOT:-${APP_ROOT}/backups}"
MAX_LOG_BYTES=5242880
KEEP_LOG_LINES=2000
CRON_MARKER="# mekong-vm-maintenance"

INSTALL_CRON=0
DRY_RUN=0

usage() {
  cat <<'EOF'
Usage: vm-maintenance.sh [options]
  --install-cron   Idempotently install/update Sunday 23:00 VN weekly cron job and exit
  --dry-run        Preview actions without removing Docker images/cache, truncating logs, or sending email
  -h, --help       Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --install-cron)
      INSTALL_CRON=1
      shift
      ;;
    --dry-run)
      DRY_RUN=1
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

if [[ "$INSTALL_CRON" -eq 1 ]]; then
  cron_line="0 23 * * 0 ${APP_ROOT}/devops/scripts/vm-maintenance.sh >> ${BACKUP_ROOT}/maintenance.log 2>&1 ${CRON_MARKER}"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[DRY-RUN] Would ensure crontab entry: ${cron_line}"
    exit 0
  fi
  mkdir -p "$BACKUP_ROOT"
  existing_cron="$(crontab -l 2>/dev/null || true)"
  filtered_cron="$(printf '%s\n' "$existing_cron" | grep -v "$CRON_MARKER" || true)"
  {
    if [[ -n "$filtered_cron" ]]; then
      printf '%s\n' "$filtered_cron"
    fi
    printf '%s\n' "$cron_line"
  } | crontab -
  echo "[CRON] Installed weekly maintenance schedule (Sunday 23:00): ${cron_line}"
  exit 0
fi

echo "=== [VM MAINTENANCE START] $(date '+%Y-%m-%d %H:%M:%S %Z') (dry_run=${DRY_RUN}) ==="

CURRENT_TAG=""
if [[ -f "${APP_ROOT}/.current_image_tag" ]]; then
  CURRENT_TAG="$(tr -d '\r\n' < "${APP_ROOT}/.current_image_tag")"
fi
ENV_IMAGE_TAG="$(read_env_val IMAGE_TAG "")"

# 1. Prune BuildKit cache older than 7 days (168h)
if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[DRY-RUN] docker builder prune -f --filter \"until=168h\""
else
  echo "[1/5] Pruning BuildKit cache older than 168h..."
  docker builder prune -f --filter "until=168h" || true
fi

# 2. Prune dangling images
if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[DRY-RUN] docker image prune -f"
else
  echo "[2/5] Pruning dangling images..."
  docker image prune -f || true
fi

# 3. Safe sha-* tag pruning per GHCR repository
echo "[3/5] Pruning old sha-* GHCR tags (keep :develop, :${CURRENT_TAG:-none}, and top 2 newest sha-*)..."
REMOVED_TAGS=0
mapfile -t REPOS < <(docker images --format '{{.Repository}}' 2>/dev/null | grep -E '^ghcr\.io/mekong-auto/mekong-' | sort -u || true)
for repo in "${REPOS[@]}"; do
  [[ -n "$repo" ]] || continue
  sha_kept=0
  mapfile -t TAG_ROWS < <(docker images "$repo" --format '{{.CreatedAt}}\t{{.Tag}}' 2>/dev/null | sort -r || true)
  for row in "${TAG_ROWS[@]}"; do
    tag="${row##*$'\t'}"
    [[ -n "$tag" && "$tag" != "<none>" ]] || continue

    if [[ "$tag" == "develop" || "$tag" == "$CURRENT_TAG" || "$tag" == "$ENV_IMAGE_TAG" ]]; then
      continue
    fi

    if [[ "$tag" == sha-* ]]; then
      if [[ "$sha_kept" -lt 2 ]]; then
        sha_kept=$((sha_kept + 1))
        continue
      fi
      if [[ "$DRY_RUN" -eq 1 ]]; then
        echo "  [DRY-RUN] Would remove ${repo}:${tag}"
      else
        if docker image rm "${repo}:${tag}" >/dev/null 2>&1; then
          echo "  [PRUNED] ${repo}:${tag}"
          REMOVED_TAGS=$((REMOVED_TAGS + 1))
        else
          echo "  [SKIP] ${repo}:${tag} (in use)"
        fi
      fi
    fi
  done
done

# 4. Rotate backup.log (and maintenance.log) if > 5 MiB
echo "[4/5] Checking log sizes (threshold=${MAX_LOG_BYTES} bytes)..."
ROTATED_LOGS=0
for log_file in "${BACKUP_ROOT}/backup.log" "${BACKUP_ROOT}/maintenance.log"; do
  [[ -f "$log_file" ]] || continue
  log_size=$(wc -c < "$log_file" | tr -d '[:space:]')
  if [[ "$log_size" -gt "$MAX_LOG_BYTES" ]]; then
    if [[ "$DRY_RUN" -eq 1 ]]; then
      echo "  [DRY-RUN] Would rotate ${log_file} (${log_size} bytes -> last ${KEEP_LOG_LINES} lines)"
    else
      tail -n "$KEEP_LOG_LINES" "$log_file" > "${log_file}.tmp"
      mv "${log_file}.tmp" "$log_file"
      echo "  [ROTATED] ${log_file} (${log_size} bytes -> ${KEEP_LOG_LINES} lines)"
      ROTATED_LOGS=$((ROTATED_LOGS + 1))
    fi
  fi
done

# 5. Collect VM health summary & send Vietnamese HTML Weekly Health Report
echo "[5/5] Collecting VM health summary..."
HOST_NAME="$(hostname 2>/dev/null || echo azure-vm)"
DISK_SUMMARY="$(df -h / | awk 'NR==2 {printf "%s / %s (%s đã dùng, còn trống %s)", $3, $2, $5, $4}')"
RAM_SUMMARY="$(free -m | awk '/^Mem:/ {printf "%s MiB / %s MiB", $3, $2}')"
SWAP_SUMMARY="$(free -m | awk '/^Swap:/ {printf "%s MiB / %s MiB", $3, $2}')"
RUNNING_COUNT="$(docker ps --filter "name=^/mekong-" --filter "status=running" --format '{{.Names}}' 2>/dev/null | wc -l | tr -d '[:space:]')"
UNHEALTHY_LIST="$(docker ps --filter "name=^/mekong-" --filter "health=unhealthy" --format '{{.Names}}' 2>/dev/null | paste -sd ', ' - || true)"
LATEST_BACKUP_DIR="$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9]' -printf '%f\n' 2>/dev/null | sort -r | head -n 1 || true)"
LATEST_BACKUP_INFO="Chưa có"
if [[ -n "$LATEST_BACKUP_DIR" && -d "${BACKUP_ROOT}/${LATEST_BACKUP_DIR}" ]]; then
  latest_size="$(du -sh "${BACKUP_ROOT}/${LATEST_BACKUP_DIR}" | awk '{print $1}')"
  LATEST_BACKUP_INFO="${LATEST_BACKUP_DIR} (${latest_size})"
fi

REPORT_BODY="Báo cáo bảo trì định kỳ hàng tuần Azure VM (${HOST_NAME}).
Thời điểm: $(date '+%Y-%m-%d %H:%M:%S %Z')
Phiên bản IMAGE_TAG đang chạy: ${CURRENT_TAG:-${ENV_IMAGE_TAG:-develop}}
Dung lượng đĩa (/): ${DISK_SUMMARY}
Bộ nhớ RAM: ${RAM_SUMMARY} | Swap: ${SWAP_SUMMARY}
Container đang chạy: ${RUNNING_COUNT} container Mekong (unhealthy: ${UNHEALTHY_LIST:-không có})
Bản sao lưu PostgreSQL gần nhất: ${LATEST_BACKUP_INFO}
Kết quả dọn dẹp: đã gỡ ${REMOVED_TAGS} tag sha-* cũ, xoay vòng ${ROTATED_LOGS} tệp log."

REPORT_SUBJECT="[Mekong Auto 3S] [REPORT] Báo cáo sức khỏe tuần Azure VM (${HOST_NAME})"
if [[ -n "$UNHEALTHY_LIST" ]]; then
  REPORT_SUBJECT="[Mekong Auto 3S] [CẢNH BÁO] Sức khỏe tuần Azure VM (${HOST_NAME}) - ${UNHEALTHY_LIST}"
fi

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[DRY-RUN] Would send report:"
  echo "Subject: ${REPORT_SUBJECT}"
  printf '%s\n' "$REPORT_BODY"
else
  helper="${APP_ROOT}/devops/scripts/send-gmail-alert.py"
  if [[ -f "$helper" ]] && command -v python3 >/dev/null 2>&1; then
    python3 "$helper" --env-file "$ENV_FILE" --subject "$REPORT_SUBJECT" --body "$REPORT_BODY" || true
  fi
fi

echo "=== [VM MAINTENANCE DONE] removed_sha_tags=${REMOVED_TAGS}, rotated_logs=${ROTATED_LOGS} ==="
