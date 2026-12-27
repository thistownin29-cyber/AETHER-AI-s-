#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
ENV_FILE="inference/.env"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker was not found. Install Docker Desktop/Engine with Compose and retry." >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Docker is installed but its engine is not running. Start Docker and retry." >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]] || ! grep -Eq '^AETHER_TUNNEL_TOKEN=[0-9a-fA-F]{64}$' "$ENV_FILE"; then
  if command -v openssl >/dev/null 2>&1; then
    TOKEN="$(openssl rand -hex 32)"
  else
    TOKEN="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"
  fi
  printf 'AETHER_TUNNEL_TOKEN=%s\n' "$TOKEN" > "$ENV_FILE"
  unset TOKEN
  echo "Created inference/.env with a random 256-bit tunnel token."
else
  echo "Using the existing inference/.env token."
fi

echo "Starting private Ollama..."
docker compose -f inference/compose.yaml up -d ollama
echo "Downloading the default Qwen3.5 4B model (about 4 GB)..."
docker exec aether-ollama ollama pull qwen3.5:4b

echo "Starting authenticated Caddy and Cloudflare Quick Tunnel..."
docker compose --env-file "$ENV_FILE" \
  -f inference/compose.yaml \
  -f inference/remote-tunnel.compose.yaml up -d

echo
echo "Open inference/.env locally and copy AETHER_TUNNEL_TOKEN into Render's AETHER_MODEL_API_KEY."
echo "Set AETHER_MODEL_BASE_URL to the temporary trycloudflare HTTPS URL plus /v1."
echo "Keep this computer awake and connected while using AETHER."
echo
echo "Following Cloudflare logs (Ctrl+C stops log viewing, not the containers)..."
docker compose --env-file "$ENV_FILE" \
  -f inference/compose.yaml \
  -f inference/remote-tunnel.compose.yaml logs -f cloudflared
