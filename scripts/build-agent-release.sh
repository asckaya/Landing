#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST="${ROOT_DIR}/apps/agent/Cargo.toml"
OUT_DIR="${ROOT_DIR}/dist/releases"
TARGETS=("x86_64-unknown-linux-musl" "aarch64-unknown-linux-musl")
PUBLISH_GH="0"

usage() {
  cat <<'EOF'
Usage: build-agent-release.sh [--native] [--publish]

Builds stripped static landing-agent release archives (.tar.gz + .sha256)
matching both scripts/install-agent.sh and cargo-binstall.

Options:
  --native    Build only for the current host target (no zigbuild required)
  --publish   Upload artifacts to GitHub Releases via `gh release create`
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --native) TARGETS=("$(rustc -vV | awk '/host:/ { print $2 }')"); shift ;;
    --publish) PUBLISH_GH="1"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'unknown option: %s\n' "$1" >&2; exit 1 ;;
  esac
done

VERSION="$(awk -F '"' '/^version = / { print $2; exit }' "$MANIFEST")"
TAG="agent-v${VERSION}"
mkdir -p "$OUT_DIR"

USE_ZIGBUILD="0"
if command -v cargo-zigbuild >/dev/null 2>&1; then
  USE_ZIGBUILD="1"
fi

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" > "$1.sha256"
  else
    shasum -a 256 "$1" > "$1.sha256"
  fi
}

ARTIFACTS=()
for TARGET in "${TARGETS[@]}"; do
  printf '[release] building landing-agent %s for %s\n' "$VERSION" "$TARGET"
  rustup target add "$TARGET" >/dev/null 2>&1 || true

  if [ "$USE_ZIGBUILD" = "1" ] && [[ "$TARGET" == *linux-musl ]]; then
    cargo zigbuild --release --manifest-path "$MANIFEST" --target "$TARGET"
  else
    cargo build --release --manifest-path "$MANIFEST" --target "$TARGET"
  fi

  BIN="${ROOT_DIR}/apps/agent/target/${TARGET}/release/landing-agent"
  ARCHIVE="${OUT_DIR}/landing-agent-${TARGET}.tar.gz"
  tar -C "$(dirname "$BIN")" -czf "$ARCHIVE" "$(basename "$BIN")"
  (cd "$OUT_DIR" && sha256_file "$(basename "$ARCHIVE")")
  ARTIFACTS+=("$ARCHIVE" "${ARCHIVE}.sha256")
  printf '[release] packed %s\n' "$ARCHIVE"
done

if [ "$PUBLISH_GH" = "1" ]; then
  command -v gh >/dev/null 2>&1 || { printf 'gh CLI is required for --publish\n' >&2; exit 1; }
  gh release create "$TAG" "${ARTIFACTS[@]}" \
    --title "Landing Agent ${TAG}" \
    --notes "Static Linux binaries for landing-agent ${VERSION}."
fi

printf '[release] done -> %s\n' "$OUT_DIR"
