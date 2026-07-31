#!/usr/bin/env bash
# ÆON.IO — idempotent single-VPS deploy (MASTER_PROMPT_v5.md line 1001-1008:
# single VPS, Caddy 2, systemd, no Docker/Kubernetes).
#
# Usage: ./deploy.sh <host> [domain]
#   host   - SSH-reachable host (user@host or an entry in ~/.ssh/config)
#   domain - public domain name for Caddy's auto-HTTPS (default: same as host)
#
# Every step below is guarded so a re-run is safe: package installs check
# for existing binaries first, service/config installs are idempotent
# renders, and enable/reload calls are themselves idempotent systemctl ops.

set -euo pipefail

# ---------------------------------------------------------------------------
# Args
# ---------------------------------------------------------------------------

if [[ $# -lt 1 ]]; then
  echo "usage: $0 <host> [domain]" >&2
  exit 1
fi

HOST="$1"
DOMAIN="${2:-$1}"
REMOTE_DIR="/opt/aeon"

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &>/dev/null && pwd)"
cd "$SCRIPT_DIR"

echo "==> ÆON.IO deploy: host=$HOST domain=$DOMAIN"

# ---------------------------------------------------------------------------
# 1. Ensure local build exists (build first if missing).
# ---------------------------------------------------------------------------

NEED_BUILD=0
[[ -d "shared/dist" ]] || NEED_BUILD=1
[[ -d "server/dist" ]] || NEED_BUILD=1
[[ -d "client/dist" ]] || NEED_BUILD=1

if [[ "$NEED_BUILD" -eq 1 ]]; then
  echo "==> local build artifacts missing, running pnpm build"
  pnpm build
else
  echo "==> local build artifacts present, skipping local build"
fi

# ---------------------------------------------------------------------------
# 2. rsync the repo to the host, excluding node_modules/.git/dist junk that
#    the remote build will regenerate (dist dirs ARE synced since they were
#    just verified/built above and the remote build below is idempotent
#    regardless — rsync just needs a consistent tree, not pre-trimmed dist).
# ---------------------------------------------------------------------------

echo "==> rsyncing repo to $HOST:$REMOTE_DIR"
ssh "$HOST" "mkdir -p $REMOTE_DIR"
rsync -az --delete \
  --exclude 'node_modules' \
  --exclude '.git' \
  --exclude '.env' \
  --exclude 'data' \
  ./ "$HOST:$REMOTE_DIR/"

# ---------------------------------------------------------------------------
# 3. Remote provisioning + build + service install. Single ssh heredoc,
#    every step idempotent.
# ---------------------------------------------------------------------------

echo "==> provisioning + building on $HOST"
# shellcheck disable=SC2087
ssh "$HOST" DOMAIN="$DOMAIN" REMOTE_DIR="$REMOTE_DIR" bash -s <<'REMOTE_SCRIPT'
set -euo pipefail

echo "----> checking node 20"
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | sed -E 's/^v([0-9]+).*/\1/')" -lt 20 ]]; then
  echo "----> installing node 20 via apt (NodeSource)"
  if [[ ! -f /etc/apt/sources.list.d/nodesource.list ]]; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  fi
  sudo apt-get update -y
  sudo apt-get install -y nodejs
else
  echo "----> node $(node -v) already present"
fi

echo "----> checking corepack/pnpm"
sudo corepack enable
corepack prepare pnpm@9.15.9 --activate

echo "----> creating aeon system user if missing"
if ! id -u aeon >/dev/null 2>&1; then
  sudo useradd -r -s /usr/sbin/nologin -d "$REMOTE_DIR" aeon
else
  echo "----> user 'aeon' already exists"
fi

sudo mkdir -p "$REMOTE_DIR/data"
sudo chown -R aeon:aeon "$REMOTE_DIR/data"

echo "----> pnpm install + build (as current ssh user, dist owned by deploy, readable by aeon)"
cd "$REMOTE_DIR"
pnpm install --prod=false
pnpm build

echo "----> installing aeon.service"
export DOMAIN
sudo bash -c "envsubst '\${DOMAIN}' < $REMOTE_DIR/aeon.service.template > /etc/systemd/system/aeon.service"

echo "----> installing Caddyfile"
if ! command -v caddy >/dev/null 2>&1; then
  echo "----> installing caddy via apt"
  sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg 2>/dev/null || true
  if [[ ! -f /etc/apt/sources.list.d/caddy-stable.list ]]; then
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
    sudo apt-get update -y
  fi
  sudo apt-get install -y caddy
else
  echo "----> caddy already installed"
fi

sudo mkdir -p /etc/caddy
sudo bash -c "envsubst '\${DOMAIN}' < $REMOTE_DIR/Caddyfile.template > /etc/caddy/Caddyfile"

echo "----> reloading systemd + enabling aeon + reloading caddy"
sudo systemctl daemon-reload
sudo systemctl enable --now aeon
sudo systemctl reload caddy 2>/dev/null || sudo systemctl restart caddy

echo "----> firewall (ufw allow 80,443 if ufw active)"
if command -v ufw >/dev/null 2>&1 && sudo ufw status | grep -q "Status: active"; then
  sudo ufw allow 80/tcp || true
  sudo ufw allow 443/tcp || true
else
  echo "----> ufw not active, skipping firewall rules"
fi

echo "----> remote provisioning complete"
REMOTE_SCRIPT

# ---------------------------------------------------------------------------
# 4. Health check.
# ---------------------------------------------------------------------------

echo "==> health check"
if curl -fsS "https://$DOMAIN/healthz" >/dev/null 2>&1; then
  echo "==> OK: https://$DOMAIN/healthz"
elif ssh "$HOST" "curl -fsS http://localhost:8787/healthz" >/dev/null 2>&1; then
  echo "==> OK (local only, DNS/HTTPS may still be propagating): http://localhost:8787/healthz on $HOST"
else
  echo "==> HEALTH CHECK FAILED — inspect: ssh $HOST 'sudo systemctl status aeon --no-pager'" >&2
  exit 1
fi

echo "==> deploy complete: $HOST ($DOMAIN)"
