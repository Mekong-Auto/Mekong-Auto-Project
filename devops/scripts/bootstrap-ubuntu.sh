#!/usr/bin/env bash
# =============================================================================
# MEKONG AUTO 3S - UBUNTU 24.04 SERVER BOOTSTRAP (SV10 DEVOPS)
# Idempotent setup for Azure VM (Standard_B2as_v2):
#   - Timezone Asia/Ho_Chi_Minh
#   - 2 GiB Swapfile (OOM protection during k6 load tests)
#   - Docker Engine + Docker Compose v2 + log rotation
#   - UFW Firewall (22/tcp, 80/tcp, 443/tcp) + fail2ban
#   - /opt/mekong-auto deployment directory
# =============================================================================
set -euo pipefail

DEPLOY_USER="${DEPLOY_USER:-azureuser}"
DEPLOY_DIR="${DEPLOY_DIR:-/opt/mekong-auto}"
SWAP_SIZE_GB="${SWAP_SIZE_GB:-2}"

echo "=== [1/6] Setting timezone & base packages ==="
sudo timedatectl set-timezone Asia/Ho_Chi_Minh || true
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
  ca-certificates curl gnupg lsb-release jq git ufw fail2ban unzip

echo "=== [2/6] Configuring ${SWAP_SIZE_GB}G swapfile (idempotent) ==="
if ! grep -q '/swapfile' < <(swapon --show); then
  if [ ! -f /swapfile ]; then
    sudo fallocate -l "${SWAP_SIZE_GB}G" /swapfile
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile >/dev/null
  fi
  sudo swapon /swapfile
fi
if ! grep -q '^/swapfile ' /etc/fstab; then
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi
sudo sysctl -w vm.swappiness=10 >/dev/null
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-mekong-swap.conf >/dev/null

echo "=== [3/6] Installing Docker Engine & Compose v2 (idempotent) ==="
if ! command -v docker >/dev/null 2>&1; then
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg
  sudo chmod a+r /etc/apt/keyrings/docker.gpg
  ARCH="$(dpkg --print-architecture)"
  VERSION_CODENAME=""
  # shellcheck source=/dev/null
  . /etc/os-release
  CODENAME="${VERSION_CODENAME:-$(lsb_release -cs)}"
  echo "deb [arch=${ARCH} signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${CODENAME} stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
    docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

echo "=== [4/6] Configuring Docker daemon log rotation & user group ==="
sudo mkdir -p /etc/docker
cat <<'EOF' | sudo tee /etc/docker/daemon.json >/dev/null
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
EOF
sudo systemctl enable --now docker
sudo systemctl restart docker
if id "${DEPLOY_USER}" >/dev/null 2>&1; then
  sudo usermod -aG docker "${DEPLOY_USER}"
fi

echo "=== [5/6] Configuring UFW Firewall (22/80/443) & fail2ban ==="
sudo ufw default deny incoming >/dev/null
sudo ufw default allow outgoing >/dev/null
sudo ufw allow 22/tcp >/dev/null
sudo ufw allow 80/tcp >/dev/null
sudo ufw allow 443/tcp >/dev/null
sudo ufw --force enable >/dev/null
sudo systemctl enable --now fail2ban

echo "=== [6/6] Preparing deployment directory ${DEPLOY_DIR} ==="
sudo mkdir -p "${DEPLOY_DIR}/backups" "${DEPLOY_DIR}/caddy"
sudo chown -R "${DEPLOY_USER}:${DEPLOY_USER}" "${DEPLOY_DIR}"

echo "=== BOOTSTRAP COMPLETE ==="
docker --version
docker compose version
free -h | grep -E 'Mem:|Swap:'
sudo ufw status | head -n 10
df -h / | tail -n 1
