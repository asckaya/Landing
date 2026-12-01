#!/usr/bin/env bash
set -euo pipefail

REPO="${LANDING_REPO:-asckaya/Landing}"
VERSION="latest"
ENDPOINT=""
TOKEN=""
NODE_ID="$(hostname -s 2>/dev/null || hostname)"
NODE_NAME="$NODE_ID"
IATA=""
LOCATION="Self-Hosted"
REGION_GROUP="apac"
BILLING_MODE="both"
QUOTA_GB="2048"
ALERT_THRESHOLD="85"
RESET_DAY="1"
INTERVAL_SECS="20"
FORCE_CONFIG="0"
UNINSTALL="0"

BIN_PATH="/usr/local/bin/landing-agent"
CONFIG_DIR="/etc/landing-agent"
CONFIG_PATH="${CONFIG_DIR}/config.toml"
STATE_DIR="/var/lib/landing-agent"
SERVICE_PATH="/etc/systemd/system/landing-agent.service"

log() { printf '[landing-agent] %s\n' "$*"; }
die() { printf '[landing-agent] error: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Usage: install-agent.sh [options]

Options:
  --repo <owner/repo>        GitHub repository hosting Releases (env: LANDING_REPO)
  --version <ver|latest>     Agent version without prefix (e.g. 0.1.0) or "latest"
  --endpoint <url>           Landing Worker URL (required on fresh install)
  --token <secret>           AGENT_TOKEN matching Cloudflare Worker secret
  --id <node-id>             Unique node ID (default: hostname)
  --name <label>             Display name (default: node-id)
  --iata <code3>             3-letter region code (e.g. NRT, SIN, FRA)
  --location <text>          Location label (e.g. "Japan · Tokyo")
  --region-group <apac|euus> Region filter group (default: apac)
  --billing-mode <both|out|in> Traffic quota billing mode (default: both)
  --quota-gb <number>        Monthly traffic quota in GB (default: 2048)
  --reset-day <1-28>         Monthly billing reset day (default: 1)
  --alert-threshold <50-99>  Warning threshold percentage (default: 85)
  --interval <secs>          Reporting interval in seconds (default: 20)
  --force-config             Overwrite existing /etc/landing-agent/config.toml
  --uninstall                Stop service and remove binary/unit (keeps state unless removed manually)
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="$2"; shift 2 ;;
    --version) VERSION="$2"; shift 2 ;;
    --endpoint) ENDPOINT="$2"; shift 2 ;;
    --token) TOKEN="$2"; shift 2 ;;
    --id) NODE_ID="$2"; shift 2 ;;
    --name) NODE_NAME="$2"; shift 2 ;;
    --iata) IATA="$2"; shift 2 ;;
    --location) LOCATION="$2"; shift 2 ;;
    --region-group) REGION_GROUP="$2"; shift 2 ;;
    --billing-mode) BILLING_MODE="$2"; shift 2 ;;
    --quota-gb) QUOTA_GB="$2"; shift 2 ;;
    --reset-day) RESET_DAY="$2"; shift 2 ;;
    --alert-threshold) ALERT_THRESHOLD="$2"; shift 2 ;;
    --interval) INTERVAL_SECS="$2"; shift 2 ;;
    --force-config) FORCE_CONFIG="1"; shift ;;
    --uninstall) UNINSTALL="1"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown option: $1" ;;
  esac
done

[ "$(id -u)" -eq 0 ] || die "please run as root (or via sudo)"

if [ "$UNINSTALL" = "1" ]; then
  if command -v systemctl >/dev/null 2>&1; then
    systemctl disable --now landing-agent 2>/dev/null || true
    rm -f "$SERVICE_PATH"
    systemctl daemon-reload 2>/dev/null || true
  fi
  rm -f "$BIN_PATH"
  log "uninstalled binary and systemd unit (config kept in $CONFIG_DIR, state in $STATE_DIR)"
  exit 0
fi

[ -n "$REPO" ] || die "pass --repo <owner/repo> or set LANDING_REPO"

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) TARGET="x86_64-unknown-linux-musl" ;;
  aarch64|arm64) TARGET="aarch64-unknown-linux-musl" ;;
  *) die "unsupported architecture: $ARCH" ;;
esac

[ "$(uname -s)" = "Linux" ] || die "this installer targets Linux VPS hosts"
command -v curl >/dev/null 2>&1 || die "curl is required"
command -v tar >/dev/null 2>&1 || die "tar is required"

if [ "$VERSION" = "latest" ]; then
  TAG="$(curl -fsSL "https://api.github.com/repos/${REPO}/releases" \
    | sed -n 's/.*"tag_name": *"\(agent-v[^"]*\)".*/\1/p' | head -n 1)"
  [ -n "$TAG" ] || die "could not find an agent-v* release in ${REPO}"
else
  TAG="agent-v${VERSION#agent-v}"
fi

ARCHIVE="landing-agent-${TARGET}.tar.gz"
BASE_URL="https://github.com/${REPO}/releases/download/${TAG}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

log "downloading ${ARCHIVE} (${TAG}) from ${REPO}"
curl -fsSL "${BASE_URL}/${ARCHIVE}" -o "${TMP_DIR}/${ARCHIVE}"

if curl -fsSL "${BASE_URL}/${ARCHIVE}.sha256" -o "${TMP_DIR}/${ARCHIVE}.sha256" 2>/dev/null; then
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$TMP_DIR" && sha256sum -c "${ARCHIVE}.sha256")
  fi
fi

tar -xzf "${TMP_DIR}/${ARCHIVE}" -C "$TMP_DIR"
install -m 0755 "${TMP_DIR}/landing-agent" "$BIN_PATH"
log "installed binary to ${BIN_PATH}"

mkdir -p "$CONFIG_DIR" "$STATE_DIR"
chown nobody:nogroup "$STATE_DIR" 2>/dev/null || chown nobody:nobody "$STATE_DIR" 2>/dev/null || true

if [ ! -f "$CONFIG_PATH" ] || [ "$FORCE_CONFIG" = "1" ]; then
  [ -n "$ENDPOINT" ] || die "--endpoint is required on first install"
  if [ -z "$IATA" ]; then
    IATA="$(printf '%s' "$NODE_ID" | tr '[:lower:]' '[:upper:]' | cut -c1-3)"
  fi
  umask 077
  cat >"$CONFIG_PATH" <<EOF
endpoint = "${ENDPOINT}"
token = "${TOKEN}"

[node]
id = "${NODE_ID}"
iata = "${IATA}"
name = "${NODE_NAME}"
region_group = "${REGION_GROUP}"
location = "${LOCATION}"

[telemetry]
interval_secs = ${INTERVAL_SECS}
state_file = "${STATE_DIR}/state.json"

[traffic]
billing_mode = "${BILLING_MODE}"
quota_limit_gb = ${QUOTA_GB}
alert_threshold = ${ALERT_THRESHOLD}
reset_day = ${RESET_DAY}
include_nics = []
exclude_nics = ["lo", "docker0", "veth", "br-", "virbr", "tailscale", "wg"]
EOF
  chmod 0640 "$CONFIG_PATH"
  chgrp nogroup "$CONFIG_PATH" 2>/dev/null || chgrp nobody "$CONFIG_PATH" 2>/dev/null || true
  log "wrote configuration to ${CONFIG_PATH}"
else
  log "kept existing configuration at ${CONFIG_PATH} (pass --force-config to overwrite)"
fi

if command -v systemctl >/dev/null 2>&1; then
  RUN_GROUP="nogroup"
  getent group nogroup >/dev/null 2>&1 || RUN_GROUP="nobody"

  cat >"$SERVICE_PATH" <<EOF
[Unit]
Description=Landing Lightweight Telemetry Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=${BIN_PATH} --config ${CONFIG_PATH}
Restart=always
RestartSec=5
User=nobody
Group=${RUN_GROUP}
StateDirectory=landing-agent
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=${STATE_DIR}
PrivateTmp=true
MemoryMax=32M

[Install]
WantedBy=multi-user.target
EOF

  systemctl daemon-reload
  systemctl enable --now landing-agent
  systemctl restart landing-agent
  log "systemd service active — check logs with: journalctl -u landing-agent -f"
else
  log "systemd not detected; run manually: ${BIN_PATH} --config ${CONFIG_PATH}"
fi
