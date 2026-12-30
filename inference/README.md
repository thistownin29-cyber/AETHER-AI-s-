# Run AETHER's own model server

This starts a private Ollama model on a computer you control and connects it to the AETHER web app. The Render web service remains the application/API server; it does not have a GPU and should not be treated as the model host.

## What this installs

- Ollama in Docker, bound to `127.0.0.1` only.
- Qwen3.5 4B as the starter model (the image/model download is several GB).
- Caddy as an internal reverse proxy that requires a random 256-bit bearer token.
- Cloudflare Quick Tunnel to provide temporary HTTPS access to the private proxy.
- Persistent Docker volume storage for model weights.

The model runs on the computer where you execute the setup. Keep that computer powered on, connected to the internet, and running Docker while using AETHER. CPU-only inference works but may be slow; available RAM and model context length affect performance.

## Windows

1. Install Docker Desktop and start it. Make sure Docker Desktop is using Linux containers.
2. Download or clone this repository onto that Windows computer.
3. Open PowerShell in the repository folder.
4. Run:

   `powershell -ExecutionPolicy Bypass -File .\\inference\\start-aether-inference.ps1`

5. Wait for the model download and the Cloudflare tunnel to start. The script follows tunnel logs. Find the generated `https://....trycloudflare.com` URL in those logs.
6. In a separate PowerShell window, open `inference/.env` locally. Copy the value after `AETHER_TUNNEL_TOKEN=` without sharing it in chat or committing it to Git.

## macOS / Linux

1. Install Docker Engine or Docker Desktop with the Compose plugin.
2. Clone this repository and open a terminal in its root folder.
3. Run:

   `bash inference/start-aether-inference.sh`

4. Wait for the model download and tunnel startup. Copy the generated `https://....trycloudflare.com` URL from the tunnel logs.
5. Read `inference/.env` locally and copy the value after `AETHER_TUNNEL_TOKEN=`. Keep it secret.

## Connect the model to Render

In the Render dashboard, open the existing AETHER web service and add these environment variables (do not replace or delete the other variables):

| Variable | Value |
|---|---|
| `AETHER_MODEL_BASE_URL` | The current Cloudflare URL followed by `/v1`, e.g. `https://example.trycloudflare.com/v1` |
| `AETHER_MODEL_API_KEY` | The secret `AETHER_TUNNEL_TOKEN` value from your local `inference/.env` |
| `AETHER_MODEL_NAME` | `qwen3.5:4b` |
| `AETHER_MODEL_TIMEOUT_MS` | `60000` |

Save the variables and allow Render to deploy. Do not put the tunnel token in GitHub, source code, screenshots, or chat. The token is sent as an Authorization bearer header; the proxy rejects requests without it.

After the deploy finishes, sign in to AETHER and open its AETHER Core status. Confirm that the host is reachable, then run the AETHER Core test. Finally, run `npm run evaluate:model` from a trusted environment configured with the same endpoint and model to execute the regression checks.

## Important operating limits

- A Cloudflare Quick Tunnel URL is temporary and can change after the tunnel is restarted. If it changes, update `AETHER_MODEL_BASE_URL` in Render and redeploy.
- If your computer sleeps, shuts down, loses internet, or Docker stops, AETHER Core becomes unavailable. The AETHER website may remain online.
- The existing Render web service is on the Free plan. It is not a GPU inference server. This setup intentionally runs the model on your own computer instead of silently switching to a paid external AI provider.
- Model weights are downloaded by Ollama and stored in the Docker volume `aether_ollama_models`; they are not committed to this repository.
- Check the model publisher's current license and model card before using it commercially. Open weights are not automatically equivalent to an OSI-approved open-source license.
- Never expose Ollama's port 11434 directly to the public internet. The provided Compose setup binds it to loopback and exposes only the authenticated tunnel proxy.
- Do not enable third-party AI providers unless you explicitly choose to connect and use them.


## vLLM alternative

vLLM can serve an open-weight model through the same AETHER Core adapter. Use a machine with sufficient GPU memory or RAM for your chosen model and quantization. Start vLLM using the server command for your installed version, then place its OpenAI-compatible `/v1` endpoint behind an authenticated HTTPS proxy. Do not expose an unauthenticated model API to the internet.

In the AETHER server environment, set:

| Variable | Value |
|---|---|
| `AETHER_MODEL_BASE_URL` | The authenticated HTTPS URL ending in `/v1` |
| `AETHER_MODEL_NAME` | The exact model identifier reported by vLLM |
| `AETHER_MODEL_API_KEY` | The proxy bearer token, only if authentication is required |
| `AETHER_MODEL_TIMEOUT_MS` | `60000` |

Save and redeploy, then run **Test model generation** in AETHER Intelligence. vLLM avoids per-token commercial AI-provider fees, but model weights, GPU/RAM, storage, electricity, and hosting still have costs. No paid service is enabled by this setup.

## No-GPU alternative: Cloudflare Workers AI

If you do not have a computer to run Ollama, you can use Cloudflare's hosted open-weight inference instead. This is not a self-owned physical server, but it avoids deploying or maintaining a GPU machine and keeps AETHER Core as the provider in the app.

1. Create or sign in to a Cloudflare account and open Workers AI.
2. Find your Cloudflare Account ID in the dashboard.
3. Create an API token with the `Workers AI Read` permission for this account. Cloudflare documents this permission for the model catalog and inference endpoints. Store it as a secret; do not commit it or send it in chat.
4. Check the account's text-generation catalog at `https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/models/search?task=Text%20Generation`. Choose a currently available model and verify availability, eligibility, and pricing in your account before configuring it. A current candidate is `@cf/google/gemma-4-26b-a4b-it`; do not use the retired `@cf/qwen/qwen3-30b-a3b-fp8` model. Cloudflare retired that model on November 20, 2026, and requests to it return HTTP 410 with error code 5028.
5. In the Render AETHER web service, add these server environment variables without replacing existing variables:

| Variable | Value |
|---|---|
| `AETHER_MODEL_BASE_URL` | `https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/v1` |
| `AETHER_MODEL_CATALOG_URL` | `https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/models/search?task=Text%20Generation` |
| `AETHER_MODEL_API_KEY` | Your Cloudflare API token |
| `AETHER_MODEL_NAME` | The exact model ID returned by the catalog, e.g. `@cf/google/gemma-4-26b-a4b-it` |
| `AETHER_MODEL_TIMEOUT_MS` | `60000` |

6. Save and deploy. In AETHER, check AETHER Core reachability and run its model test. If it fails, verify the token permissions, model ID, account ID, and current model access.

Cloudflare Workers AI currently includes 10,000 Neurons per day at no charge on the Free plan. Usage beyond that requires a paid Workers plan and is billed; exceeding the free limit on Free causes inference requests to fail. Some model IDs require a paid billing method even before the general allowance is exhausted. This is a limited free tier, not unlimited free compute. Review [current pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [the OpenAI-compatible endpoint guide](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/) before enabling it.

Cloudflare's OpenAI-compatible endpoint does not expose a conventional `/v1/models` listing route; the separate account AI catalog URL above is why AETHER supports `AETHER_MODEL_CATALOG_URL`. Chat requests use Cloudflare's documented `/v1/chat/completions` route.

## Stop / restart

Stop the containers from the repository root:

`docker compose --env-file inference/.env -f inference/compose.yaml -f inference/remote-tunnel.compose.yaml down`

Restart them with the platform's setup script. The model download is retained in the named Docker volume.
