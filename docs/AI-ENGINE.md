# AETHER AI engine

## Current implementation
The API supports OpenAI (Responses API), Anthropic (Claude), Google Gemini, and OpenRouter (OpenAI-compatible chat completions). OpenRouter provides access to a broad, changing catalog of models from many AI labs through one API key. Default model IDs are conservative fallbacks; the UI loads the live model catalog after a provider is connected. Model availability can vary by account and region. Each user connects their own provider API key explicitly. Keys are encrypted with AES-256-GCM before storage; they are never returned to the browser. The encryption key is a server-only 64-character hexadecimal value representing 32 random bytes.

## Hybrid AETHER Core architecture

AETHER Core is a first-class, server-managed model adapter. It uses an OpenAI-compatible chat-completions endpoint supplied by an independently hosted model runtime. The runtime can serve an open-weight model (for example through Ollama, vLLM, or LM Studio) and is controlled by the AETHER operator. The model endpoint is not a user API key and is never sent to the browser.

### Configure the native model

Set these variables in the AETHER server environment (Render service environment for the hosted app):

- `AETHER_MODEL_BASE_URL`: private HTTPS base URL for the OpenAI-compatible inference API, normally ending in `/v1`. AETHER appends `/chat/completions`, unless that path is already present.
- `AETHER_MODEL_API_KEY`: optional server-only bearer token if the model host requires authentication.
- `AETHER_MODEL_NAME`: model identifier accepted by the inference host; defaults to `aether-core`.
- `AETHER_MODEL_TIMEOUT_MS`: request timeout from 5,000 to 180,000 ms; defaults to 60,000.

Do not expose an unauthenticated model endpoint to the public internet. Prefer private networking or HTTPS plus authentication. A `localhost` URL on a user's browser/device is not reachable from the hosted Render server. The Intelligence page's LM Studio local test is a device-local connectivity check; it does not configure server-side inference.

### Routing and behavior

- Manual provider selection can target `aether` (AETHER Core), `openai`, `anthropic`, `gemini`, or `openrouter`.
- Auto select tries configured AETHER Core first, then the user's explicitly connected external providers.
- If AETHER Core is not configured, Auto select skips it. If its host fails, Auto select can continue to an external provider. Manual AETHER Core selection reports the native host error rather than silently switching.
- AETHER Core uses the same account-scoped conversation history and opt-in Knowledge Vault context as the other providers.
- `GET /api/aether/status` (authenticated) checks the configured model host's OpenAI-compatible `/models` endpoint and reports configured/reachable state, without returning the URL, key, or other secrets. `GET /api/providers` also reports native model reachability.

This adapter makes AETHER's inference layer independent of a commercial AI API, but it does not mean the model weights are owned or trained by AETHER yet. Hosting, model licensing, compute, evaluation, and fine-tuning remain separate responsibilities. The next stage is selecting a suitable open-weight base model, deploying secure inference, building evaluation datasets, and fine-tuning AETHER-specific behavior. The current chat memory is retrieval from user-approved notes, not automatic model training.

## Setup
1. Apply `db/schema.sql`, then `db/ai-schema.sql` to PostgreSQL.
2. Set `CREDENTIAL_ENCRYPTION_KEY` in the server environment to 64 random hexadecimal characters. Generate one with `openssl rand -hex 32`. Keep it private and back it up securely; losing it makes stored provider credentials unreadable.
3. Deploy the API over HTTPS. Keep `APP_ORIGIN` set to the exact website origin and configure trusted proxy hops correctly.
4. Sign in, connect a provider in the AETHER chat settings, then send a message.

## Endpoints
- `GET /api/providers` — list supported providers and connection state.\n- `GET /api/providers/models?provider=openrouter` — retrieve the connected account’s current model catalog.
- `POST /api/providers` — connect one provider: `{"provider":"openai","apiKey":"..."}`.
- `DELETE /api/providers/:provider` — remove a provider connection.
- `POST /api/chat` — send a message: `{"message":"Hello","provider":"auto"}`. Auto uses only AETHER Core. Manual selection accepts `aether`, `openai`, `anthropic`, `gemini`, or `openrouter`; optional `model` overrides the provider default.
- `GET /api/conversations` — list the current user's recent conversations.
- `GET /api/conversations/:id` — read a conversation owned by the current user.
- `DELETE /api/conversations/:id` — delete a conversation owned by the current user.
- `GET /api/usage` — reports that there is no fixed daily message cap.

## Fair use and privacy
There is no fixed daily message quota. The API retains a short-window anti-abuse rate limit (currently 20 chat requests per minute per IP) and normal hosting/provider availability constraints. Provider API charges are separate and billed by the provider to the owner of the connected key. Conversations and credentials are scoped to the authenticated user. Disconnecting a provider deletes its encrypted credential record. The app does not share one user's provider key with another user.

## Limitations
No fixed daily cap does not mean infinite compute, zero cost, or guaranteed uninterrupted service. Provider model IDs/defaults may change; users can override the model identifier. The model catalog changes over time and depends on provider access, region, and account eligibility; no integration can guarantee every AI model in existence. The application does not bypass provider subscriptions, quotas, or safety policies. Before public launch, add integration tests, monitoring, credential-key rotation, token-weighted cost controls, a privacy policy, retention controls, and independent security review.


## Unified Intelligence orchestration

The default chat mode is Unified Intelligence. AETHER keeps one assistant identity and routes each request into a focused capability lane (engineering, research, sports analytics, markets and probability, creative, execution planning, analysis, or general intelligence). The lane adds domain-specific quality requirements to the same conversation context; it does not create separate user-facing bots or change conversation ownership. Requests can include supporting lanes, and the assistant is instructed to integrate them into one answer.

- Engineering emphasizes repository/source-of-truth handling, security, backward compatibility, and honest test reporting.
- Research emphasizes freshness, evidence, source citations when browsing is available, and no fabricated research.\n- Sports analytics emphasizes supplied matchup/statistical data, sample sizes, current injury/lineup freshness, and no invented live odds or guaranteed outcomes.\n- Markets and probability emphasizes explicit assumptions, risk calculations, fees/slippage, uncertainty, and no fabricated quotes or backtest results.
- Creative emphasizes audience, requested format, originality, and usable deliverables.
- Execution planning emphasizes dependencies, measurable completion, risk, and explicit approval for external or irreversible actions.
- Analysis emphasizes assumptions, calculations, comparisons, and uncertainty.

Standard remains available as a direct-response compatibility mode. Deep Work remains available as a two-pass draft-and-review mode. Unified routing is prompt orchestration, not a claim that every third-party feature is natively implemented: web access, image generation, file operations, voice, external integrations, and autonomous actions still require their respective tools, services, permissions, and runtime configuration. AETHER must not claim those actions happened unless the relevant tool actually ran.
