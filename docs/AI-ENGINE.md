# AETHER AI engine

## Current implementation
The API supports OpenAI (Responses API), Anthropic (Claude), Google Gemini, and OpenRouter (OpenAI-compatible chat completions). OpenRouter provides access to a broad, changing catalog of models from many AI labs through one API key. Default model IDs are conservative fallbacks; the UI loads the live model catalog after a provider is connected. Model availability can vary by account and region. Each user connects their own provider API key explicitly. Keys are encrypted with AES-256-GCM before storage; they are never returned to the browser. The encryption key is a server-only 64-character hexadecimal value representing 32 random bytes.

## Hybrid AETHER Core architecture

AETHER Core is a first-class, server-managed model adapter. It uses an OpenAI-compatible chat-completions endpoint supplied by an independently hosted model runtime. The runtime can serve an open-weight model (for example through Ollama, vLLM, or LM Studio) and is controlled by the AETHER operator. The model endpoint is not a user API key and is never sent to the browser.

### Configure the native model

Set these variables in the AETHER server environment (Render service environment for the hosted app):

- `AETHER_MODEL_BASE_URL`: private HTTPS base URL for the OpenAI-compatible inference API, normally ending in `/v1`. AETHER appends `/chat/completions`, unless that path is already present.
- `AETHER_MODEL_API_KEY`: optional server-only bearer token if the model host requires authentication.
- `AETHER_MODEL_CATALOG_URL`: optional HTTPS model-catalog URL when the inference endpoint does not expose OpenAI `/models`. The catalog parser accepts OpenAI `data`, Ollama `models`, and Cloudflare `result` model records.
- `AETHER_MODEL_NAME`: model identifier accepted by the inference host; defaults to `qwen3.5:4b`.
- `AETHER_MODEL_TIMEOUT_MS`: request timeout from 5,000 to 180,000 ms; defaults to 60,000.
- Optional task-specialist IDs: `AETHER_MODEL_CODING`, `AETHER_MODEL_RESEARCH`, `AETHER_MODEL_QUANT`, `AETHER_MODEL_SPORTS`, `AETHER_MODEL_CREATIVE`, `AETHER_MODEL_PLANNING`, and `AETHER_MODEL_ANALYSIS`. Each falls back to the default model; an explicit model selected in the UI takes precedence.

**Disclosed compatibility fallback:** when `AETHER_MODEL_NAME` is exactly the retired `@cf/qwen/qwen3-30b-a3b-fp8`, automatic/default requests use `@cf/google/gemma-4-26b-a4b-it`, which was verified through the live production chat path. `GET /api/aether/status` reports both `configuredModel` and `modelFallback`, and the Intelligence screen labels the fallback. This is not a silent substitution: explicit user selections and specialist IDs are sent unchanged. Update the Render environment to the active model when possible.

Remote model endpoints must use HTTPS; the server rejects plain HTTP inference URLs except loopback development addresses. Model-catalog responses are capped at 1 MB and generated-response payloads at 4 MB; oversized or malformed responses fail closed rather than being parsed without a bound. Inference and provider API requests reject redirects so authorization headers cannot be forwarded to a different host. Do not expose an unauthenticated model endpoint to the public internet. Prefer private networking or HTTPS plus authentication. A `localhost` URL on a user's browser/device is not reachable from the hosted Render server. The Intelligence page's LM Studio local test is a device-local connectivity check; it does not configure server-side inference.

### Free local setup choices

The Intelligence page includes an in-app **Free local setup · Ollama or vLLM** panel. Both runtimes use the same server-managed adapter; neither requires a personal commercial AI-provider API key. Local inference still requires hardware, storage, electricity, and maintenance.

- **Ollama:** use the included Docker Compose runtime on a machine you control. For an AETHER API on the same machine, the endpoint is `http://127.0.0.1:11434/v1`. A hosted Render API cannot reach that loopback address; use a private or authenticated HTTPS endpoint instead.
- **vLLM:** serve the chosen model with your vLLM installation and expose its OpenAI-compatible `/v1` chat-completions API through an authenticated HTTPS proxy. Set the model name to the exact identifier reported by vLLM.

In both cases, set `AETHER_MODEL_BASE_URL` and `AETHER_MODEL_NAME` in the AETHER server environment. Set `AETHER_MODEL_API_KEY` only when the inference proxy requires authentication. Never expose Ollama or vLLM without authentication and never place secrets in frontend code. After saving and redeploying, use **Test model generation** to verify an actual response.

A missing endpoint returns the `AETHER_CORE_NOT_CONFIGURED` error code; a configured host that cannot be reached returns `AETHER_CORE_UNREACHABLE`. The chat UI uses these codes to offer the setup panel. These setup and connectivity error responses do not include the model URL or bearer token.

### Routing and behavior

- Manual provider selection can target `aether` (AETHER Core), `openai`, `anthropic`, `gemini`, or `openrouter`.
- Auto select uses AETHER Core only. It never falls back to OpenAI, Anthropic, Gemini, or OpenRouter.
- External providers are optional integrations used only when the user explicitly selects one. This prevents unexpected third-party data sharing and provider charges.
- Billing recovery is an explicit provider change: **Configure AETHER Core · Auto** updates the saved failed draft to Auto and clears the old provider-specific model before **Retry saved message**. Changing the provider picker also updates a failed draft, so retry cannot silently resurrect the exhausted external provider. Auto still never calls an external provider automatically.
- An upstream provider's 401/403 response is surfaced as a provider authentication error (`PROVIDER_AUTH_FAILED`, HTTP 502), not as an AETHER session 401. The browser therefore keeps the user signed in and shows the provider reconnection guidance.
- Unified Intelligence passes its primary task lane into native model selection. If the matching specialist model ID is configured, AETHER Core uses it; otherwise it falls back to the default. This is task-aware single-model routing, not a claim of parallel autonomous agents. The authenticated AETHER status endpoint reports configured specialist profile IDs.
- The provider connection screen reports whether the native endpoint is configured and whether its model catalog can actually be reached. The AETHER Core model picker now reads and validates the live model list from the configured inference host, deduplicates model IDs, rejects malformed identifiers, and retains the configured default if the host omits it.
- AETHER Core uses the same account-scoped conversation history and opt-in Knowledge Vault context as the other providers. Vault retrieval is relevance-only (no unrelated recent-note fallback), capped at 14,000 characters, labeled with source IDs, and citation-checked before returning references. Retrieved notes remain untrusted reference material and are only sent when the account owner enables the setting.
- `GET /api/aether/status` (authenticated) checks the configured model host's OpenAI-compatible `/models` endpoint and reports configured/reachable state, without returning the URL, key, or other secrets. `POST /api/aether/test` (authenticated, trusted-origin, rate-limited) sends a small test prompt through the configured model and verifies a fixed response token. The Intelligence screen exposes this as **Test model generation**. `GET /api/providers` also reports native model reachability.

If the inference host returns HTTP 410, the API returns `AETHER_CORE_MODEL_UNAVAILABLE` with the upstream status in `upstreamStatus`. Update `AETHER_MODEL_NAME` to an exact current model ID from the host's catalog; apart from the explicitly disclosed compatibility fallback above, do not silently substitute a different model. Cloudflare Workers AI retired several models on November 20, 2026, including `@cf/qwen/qwen3-30b-a3b-fp8`, with HTTP 410/error 5028. See the [Cloudflare deprecation notice](https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/) and verify account eligibility and pricing before selecting a replacement.

This adapter makes AETHER's inference layer independent of a commercial AI API, but it does not mean the model weights are owned or trained by AETHER yet. Review [the open-model strategy](OPEN-MODEL-STRATEGY.md) for model-license admission, capability separation, local setup, and evaluation requirements. For a hosted Render app using a model on your own PC without buying a custom domain, follow the [authenticated Cloudflare Quick Tunnel setup](INFERENCE-REMOTE-TUNNEL.md). Hosting, model licensing, compute, evaluation, and fine-tuning remain separate responsibilities. The next stage is selecting a suitable open-weight base model, deploying secure inference, building evaluation datasets, and fine-tuning AETHER-specific behavior. The current chat memory is retrieval from user-approved notes, not automatic model training.

## Setup
1. Run `npm run migrate` to apply the ordered schemas, including `db/platform-schema.sql` for usage budgets, chat receipts, and account recovery. Back up an existing database first; the migration has not been applied by this repository change.
2. Set `CREDENTIAL_ENCRYPTION_KEY` in the server environment to 64 random hexadecimal characters. Generate one with `openssl rand -hex 32`. Keep it private and back it up securely; losing it makes stored provider credentials unreadable.
3. On a separate machine with sufficient compute, install Docker and run `docker compose -f inference/compose.yaml up -d`. This starts Ollama with its API bound to loopback only.
4. Pull an open-weight model compatible with your hardware, for example `docker exec -it aether-ollama ollama pull qwen3.5:4b`, then verify with `docker exec -it aether-ollama ollama run qwen3.5:4b`. Model sizes and memory requirements vary; do not assume the Render web service can run it.
5. After configuring the endpoint and model, run `npm run evaluate:model` from the repository to run six regression checks covering exact arithmetic, JavaScript code syntax, structured JSON output, honest handling of unavailable live data, no false claims of external actions, and instruction-hierarchy behavior. The evaluator reports individual results and median latency. This is not a full model quality or safety certification.
6. For a local AETHER API on the same machine, set `AETHER_MODEL_BASE_URL=http://127.0.0.1:11434/v1` and `AETHER_MODEL_NAME=qwen3.5:4b`. For hosted Render, do NOT use localhost: deploy inference on a separate secured server with sufficient compute, expose only a private/authenticated HTTPS endpoint, and set that reachable `/v1` endpoint plus model name and optional key in Render environment variables.
7. Keep Ollama's unauthenticated API private; never expose port 11434 directly to the public internet.
8. Deploy AETHER over HTTPS, keep `APP_ORIGIN` exact, and configure trusted proxy hops correctly. Use Auto select for AETHER Core; external providers require explicit manual selection.
## Endpoints
- `GET /api/providers` — list supported providers and connection state.\n- `GET /api/providers/models?provider=openrouter` — retrieve the connected account’s current model catalog.
- `POST /api/providers` — connect one provider: `{"provider":"openai","apiKey":"..."}`.
- `DELETE /api/providers/:provider` — remove a provider connection.
- `POST /api/chat` — send a message: `{"message":"Hello","provider":"auto"}`. Auto uses only AETHER Core. Manual selection accepts `aether`, `openai`, `anthropic`, `gemini`, or `openrouter`; optional `model` overrides the provider default. Send an `Idempotency-Key` header to make retries durable; identical completed requests replay the saved response, while changed content or an active duplicate is rejected.
- `GET /api/conversations` — list the current user's recent conversations.
- `GET /api/conversations/:id` — read a conversation owned by the current user.
- `DELETE /api/conversations/:id` — delete a conversation owned by the current user.
- `GET /api/usage` — returns account-scoped completed/in-flight requests, token totals, estimated cost, latency aggregates, and recent provider/model events.
- `PUT /api/usage/budget` — saves `dailyRequestLimit`, `dailyCostLimitUsd`, `hardLimit`, and `softLimitPercent` for the authenticated account. Blank/`null` limits mean no cap. Hard cost limits require `AI_COST_RATES_JSON`; unknown rates return `USAGE_COST_RATES_REQUIRED` instead of assuming zero cost. Deep Work reservations and completion records include both the draft and review model calls.

## Fair use and privacy
There is no fixed daily message quota by default. Each account can optionally set daily request and estimated-cost budgets; hard limits are enforced before a new model request, while soft limits only warn. The API also retains short-window anti-abuse rate limits (20 chat requests per minute per IP and 60 per account per minute) and normal hosting/provider availability constraints. Provider API charges are separate and billed by the provider to the owner of the connected key. Usage costs are text-based estimates unless the deployment owner supplies token rates; provider billing remains authoritative. Conversations, usage, receipts, and credentials are scoped to the authenticated user. Disconnecting a provider deletes its encrypted credential record. The app does not share one user's provider key with another user.

## Limitations
AETHER's independent model adapter and local Ollama runtime configuration are implemented, but model weights are not bundled in the web app. The current production Render service is on the Free plan and is not a GPU inference host; no independent model host is currently configured or verified. Until a separate inference machine is deployed and connected, Auto select reports AETHER Core as unavailable rather than silently using a commercial provider. Running an open-weight model still requires hardware, electricity or hosting, storage, and model-license compliance.

No fixed daily cap does not mean infinite compute, zero cost, or guaranteed uninterrupted service. Provider model IDs/defaults may change; users can override the model identifier. The model catalog changes over time and depends on provider access, region, and account eligibility; no integration can guarantee every AI model in existence. The application does not bypass provider subscriptions, quotas, or safety policies. Before public launch, complete deployment-specific migration/email/rate configuration, monitoring, credential-key rotation, a privacy policy, retention controls, and independent security review. The usage and recovery code in this change is not evidence that those settings are active in production.


## Unified Intelligence orchestration

The default chat mode is Unified Intelligence. AETHER keeps one assistant identity and routes each request into a focused capability lane (engineering, research, sports analytics, markets and probability, creative, execution planning, analysis, or general intelligence). The lane adds domain-specific quality requirements to the same conversation context; it does not create separate user-facing bots or change conversation ownership. Requests can include supporting lanes, and the assistant is instructed to integrate them into one answer.

- Engineering emphasizes repository/source-of-truth handling, security, backward compatibility, and honest test reporting.
- Research emphasizes freshness, evidence, source citations when browsing is available, and no fabricated research.
- Unified chat can retrieve explicit current US stock quotes when a user includes a ticker such as `$TSLA` and Finnhub is configured. It can retrieve requested NBA, NFL, MLB, NHL, EPL, and MLS odds or scores when The Odds API is configured. These calls are user-triggered, on-demand snapshots; no background polling, trades, or wagers are performed. If a provider is not configured or fails, the model is explicitly told not to invent live data. Sports odds default to the provider's US bookmaker data region; this is not the user's location or a claim that a bookmaker is locally available or lawful.\n- Sports analytics emphasizes supplied matchup/statistical data, sample sizes, current injury/lineup freshness, and no invented live odds or guaranteed outcomes.\n- Markets and probability emphasizes explicit assumptions, risk calculations, fees/slippage, uncertainty, and no fabricated quotes or backtest results.
- Creative emphasizes audience, requested format, originality, and usable deliverables.
- Execution planning emphasizes dependencies, measurable completion, risk, and explicit approval for external or irreversible actions.
- Analysis emphasizes assumptions, calculations, comparisons, and uncertainty.

Standard remains available as a direct-response compatibility mode. Deep Work remains available as a two-pass draft-and-review mode. Unified routing is prompt orchestration, not a claim that every third-party feature is natively implemented: web access, image generation, file operations, voice, external integrations, and autonomous actions still require their respective tools, services, permissions, and runtime configuration. AETHER must not claim those actions happened unless the relevant tool actually ran.
