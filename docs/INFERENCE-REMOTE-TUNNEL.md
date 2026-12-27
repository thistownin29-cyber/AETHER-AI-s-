# Connect a local Ollama model to hosted AETHER

This is an optional no-custom-domain bridge for a machine you control. Ollama stays on the machine running the model; Cloudflare Quick Tunnel provides a temporary HTTPS address; Caddy requires a secret bearer token on every request. AETHER's Render server sends that token as `AETHER_MODEL_API_KEY`.

The tunnel is public-facing, so **never skip the bearer-token check and never expose Ollama directly**. The quick-tunnel hostname can change when the tunnel restarts. This is a development/early-use bridge, not a high-availability production setup.

## 1. Prepare the local inference machine

Install Docker Desktop (or Docker Engine with Compose). On Windows, macOS, and Linux, the repository includes setup scripts that generate a cryptographically random token, download the default model, start the protected tunnel, and follow its logs. From PowerShell at the repository root, run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\\inference\\start-aether-inference.ps1
```

The script does not print the token; open `inference/.env` locally when you need to copy it into Render. On macOS/Linux, run this from the repository root instead:

```sh
bash inference/start-aether-inference.sh
```

For manual setup, continue below. From the repository root, copy the template:

```sh
cp inference/.env.example inference/.env
```

Generate a strong token locally:

```sh
openssl rand -hex 32
```

Put the generated 64-character value after `AETHER_TUNNEL_TOKEN=` in `inference/.env`. Keep this file private. It is ignored by Git. Do not paste the token into ChatGPT, commit it, or put it in frontend code.

## 2. Download the starter model

Start Ollama only:

```sh
docker compose -f inference/compose.yaml up -d ollama
docker exec -it aether-ollama ollama pull qwen3.5:4b
```

The starter model download is about 4 GB. Larger models need substantially more memory. The current default AETHER model is `qwen3.5:4b`.

## 3. Start the authenticated tunnel

From the repository root:

```sh
docker compose --env-file inference/.env \
  -f inference/compose.yaml \
  -f inference/remote-tunnel.compose.yaml up -d
```

Read the Cloudflare tunnel log:

```sh
docker compose --env-file inference/.env \
  -f inference/compose.yaml \
  -f inference/remote-tunnel.compose.yaml logs -f cloudflared
```

Find the temporary hostname ending in `.trycloudflare.com`. Keep this terminal/machine running. The hostname is temporary and may change after a restart.

## 4. Verify the protection before connecting AETHER

The model catalog endpoint must reject a request with no token (HTTP 401). A request with the bearer token from your local `inference/.env` should return the model list. Do not disable Caddy's authorization matcher if either check fails.

Caddy is not published on a host port. Ollama is bound only to `127.0.0.1:11434` on the local machine, and Cloudflare forwards to the authenticated Caddy service inside the Docker network.

## 5. Configure the hosted AETHER server

In Render → AETHER service → Environment, set:

- `AETHER_MODEL_BASE_URL`: `https://YOUR-TEMPORARY-HOST.trycloudflare.com/v1`
- `AETHER_MODEL_API_KEY`: the exact same secret token stored in `inference/.env`
- `AETHER_MODEL_NAME`: `qwen3.5:4b`

Save the changes and let Render redeploy. Never send the token in a chat message or store it in the browser.

Open AETHER → Intelligence → **Test model generation**. A successful result verifies a real prompt/response through the hosted API, not merely that the model catalog is reachable. Then choose **Auto select · AETHER first** in Chat.

## 6. Keep it running and understand the limits

- The local computer must stay powered on, connected to the internet, and running Ollama, Caddy, and cloudflared.
- If the Quick Tunnel hostname changes, update `AETHER_MODEL_BASE_URL` in Render.
- The model runs on your hardware. Render handles the AETHER web/API app; it does not host the model weights.
- The token protects the tunnel, but it is still an internet-reachable endpoint. Rotate it if exposed: change the local token and the Render `AETHER_MODEL_API_KEY` together.
- Quick Tunnels are temporary and have no uptime guarantee. A named Cloudflare Tunnel with a stable hostname is a later hardening step; it may require a domain.
- This bridge does not enable external AI fallback, broker execution, sportsbook wagers, or background monitoring.
