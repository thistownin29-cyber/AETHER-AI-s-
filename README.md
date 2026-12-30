# AETHER AI

AETHER AI is an independent-first AI workspace with a self-hosted open-weight model runtime path and optional third-party AI integrations. This repository contains a responsive web app, authentication, encrypted per-user provider connections, chat, and conversation history.

## Included
- Responsive account creation and sign-in.
- A polished, self-hosted visual system with responsive chat, authentication, and navigation layouts, plus a standalone [design showcase](public/showcase.html). DM Sans and Space Grotesk are served locally with their licenses; no third-party font request is required.
- Unified Intelligence task routing for engineering, research, sports analytics, markets/probability, creative work, and execution planning.
- Universal Research Gateway API: authenticated, rate-limited multi-provider search across Brave, Tavily and Exa plus keyless Wikipedia, OpenAlex academic search, and GitHub repository discovery; normalized HTTPS source records, duplicate removal, provider status, and graceful partial failure. Keyless Wikipedia, OpenAlex, and GitHub sources work without API keys; Brave, Tavily, and Exa are optional key-based adapters. Research is automatically invoked for explicit current/source-oriented requests in chat and is available as a dedicated Research Gateway workspace in AETHER Intelligence. Sources are displayed with provider and freshness metadata; provider keys remain server-side.
- Native AETHER Core adapter for a self-hosted OpenAI-compatible model runtime, including a private local Ollama Docker Compose setup, plus optional OpenAI, Anthropic (Claude), Google Gemini, and OpenRouter provider adapters.
- Live model discovery from connected provider accounts. OpenRouter exposes a large multi-vendor model catalog through one API connection.
- Independent-first inference: Auto select routes only to AETHER Core; external OpenAI/Anthropic/Gemini/OpenRouter connections are optional and require explicit selection. A live model-host probe distinguishes configured from reachable.
- Per-user API keys encrypted at rest with AES-256-GCM.
- Private, owner-scoped conversation history with deletion, rename controls, and Markdown export. Retryable submitted drafts are kept in the current browser until a response succeeds; the chat API also stores idempotency receipts so an identical retry returns the original response instead of generating a duplicate. History loading ignores stale responses and malformed entries.
- PostgreSQL-backed account usage events with provider, model, estimated tokens/cost, and latency. Settings includes daily request and estimated-cost budgets, hard/soft limit behavior, and recent account-scoped usage. Costs are estimates until configured token rates are supplied; provider billing remains authoritative.
- Single-use, expiring password-reset and email-verification tokens stored only as SHA-256 hashes. Recovery email delivery is optional and requires explicit Resend configuration; no email credentials are bundled or invented.
- AETHER Coding Studio with account-scoped local projects, a multi-file editor, syntax colors, sandboxed HTML/CSS/JavaScript preview, Python/shell/Rust/SQL-aware editing and syntax colors, AI engineering assistance, security review and test-generation prompts, file deletion, project backup import/export, and client-side secret-file filtering/redaction before AI requests. Non-web languages are editable but do not yet have an execution runtime. Coding projects are stored in the current browser/device rather than synced to PostgreSQL.
- AETHER Decision Engine: deterministic, approval-first stock-candidate ranking using user-entered entry/stop/target, subjective win probability, data age, thesis and catalyst scores; weak or stale setups fail hard gates, and approval only authorizes paper testing.
- Official SEC EDGAR filings lookup: ticker-to-CIK resolution and recent company filing history with original filing links, authenticated and rate-limited. Configure `SEC_USER_AGENT` with an AETHER identifier and monitored contact email. SEC filings are primary-source disclosures, not live market prices or trade signals.
- Optional Finnhub market data: authenticated, server-side US stock quotes and historical daily candles for the Trading workspace. Configure `FINNHUB_API_KEY`; quotes/candles are requested on demand and cached briefly, not streamed.
- Separate Sports Intelligence workspace: provider-backed sport/league discovery, bookmaker odds and selected live/recent scores through The Odds API when `ODDS_API_KEY` is configured. User-triggered requests only; no continuous polling or bet placement. Coverage and credit use depend on the provider plan.
- Searchable AI Tool Directory: indexes the 30 supplied AI assistants, creator/video tools, Markdown knowledge apps and Obsidian plugins by Content Creation, Research and Local PKM workflow. Exact supplied names, URLs, categories and one-line functions are preserved; platform constraints are separately labeled. See [AI Tools Directory](docs/AI-TOOLS-DIRECTORY.md).
- Trading & Betting research lab: local watchlists, paper-trade performance dashboard, journal exports, position-risk sizing, decimal/American odds and expected-value calculations, complete-market bookmaker overround estimates, CSV-based long/cash SMA, RSI mean-reversion and Donchian breakout backtests with fee/slippage assumptions, a hypothetical bet journal with won/lost/push/void settlement and ROI summaries, and local JSON/CSV journal exports. No broker, sportsbook, wallet or real-money order execution is connected. See [Finance Lab](docs/FINANCE-LAB.md).
- JARVIS Mode settings: per-user personality, voice preferences, language, timezone, briefings, quiet hours, update categories, and call-frequency preferences.
- Explicit channel consent records with all external delivery channels disabled by default.
- Scheduled private in-app briefings based on recent AETHER conversations, plus optional Twilio Verify phone verification, consent-gated test calls, and scheduled voice briefings (requires a connected AI provider, explicit consent, and Twilio configuration for calls). Production end-to-end testing remains outstanding.
- No fixed daily message cap for normal use; short-window rate limiting and provider-side limits still apply.
- PostgreSQL-backed accounts, sessions, providers, conversations, messages, and legacy usage records.

## Usage, budgets, and account recovery

- `GET /api/usage` returns the authenticated account's completed/in-flight request counts, token totals, estimated cost, latency aggregates, and recent model events. `PUT /api/usage/budget` accepts `dailyRequestLimit`, `dailyCostLimitUsd`, `hardLimit`, and `softLimitPercent`; use `null` or a blank form field for no cap.
- Chat accepts an optional `Idempotency-Key` header (8–200 safe key characters). The browser sends one automatically. Reusing a key with different content returns `IDEMPOTENCY_CONFLICT`; an active duplicate returns `IDEMPOTENCY_IN_PROGRESS`; a completed retry returns the saved response with `idempotentReplay: true`.
- `POST /api/auth/password-reset` requests a reset link. `POST /api/auth/password-reset/confirm` accepts the single-use token and new password. `POST /api/auth/email-verification` requests verification for the signed-in user, and `POST /api/auth/email-verification/confirm` consumes its token. `GET /api/auth/recovery/status` reports whether email delivery is configured.
- To send real recovery email, set `RECOVERY_EMAIL_API_KEY` and `RECOVERY_EMAIL_FROM` in the server environment. The included adapter uses Resend's HTTPS API; the deployment owner must verify the sender and API permissions. Without those values, registration still works but recovery requests return an explicit configuration error. Tokens expire after `RECOVERY_TOKEN_TTL_MINUTES` (default 30), are single-use, and are never written to logs or browser storage.
- To enforce a hard cost cap, set `AI_COST_RATES_JSON` with per-provider `inputPerMillion` and `outputPerMillion` USD rates. Unknown rates fail closed with `USAGE_COST_RATES_REQUIRED`; they are not silently treated as a verified free provider. Estimates use text-based token approximation and are not a substitute for provider usage/billing records.

## Design and browser tests

The interface uses a unified typography, color, spacing, and responsive component system. Open `/showcase.html` (linked as **Design showcase**) to review the principles, color palette, typography, and reusable components independently of the app.

Playwright provides deterministic browser regression and visual snapshot tests for authentication, the showcase, desktop/mobile chat, navigation, model tools, overflow, and saved-draft retry. See [Browser and visual tests](e2e/README.md) for setup, commands, and screenshot baselines.

## Chat reliability and conversation controls

- A submitted message and its conversation/provider/model/mode context are saved in browser `localStorage` before generation starts. If generation or the response fails, **Retry saved message** restores that context for a manual retry. A successful response clears the draft. If browser storage is blocked or full, the draft remains available only for the current tab and the UI says so.
- Drafts are account-scoped in the browser and do not contain access tokens, session cookies, provider keys, server connection settings, or other credentials. Clearing browser storage removes them. Drafts are not encrypted, so use shared devices cautiously. The browser reuses the draft's idempotency key only while the message and provider/model context are unchanged; editing the request or switching providers creates a new key. If a response is interrupted after a server commit, retrying the same saved request returns the receipt's saved response rather than creating a duplicate exchange.
- Conversation rename uses the authenticated, owner-scoped `PUT /api/conversations/:id` route. Titles are trimmed to 1–80 Unicode characters and reject control characters. Export downloads the user's own conversation as Markdown; exported files can contain private content and should be stored securely.
- This pass does not add streaming, stop-generation, or paid integrations. It does add the platform usage/receipt/recovery migration described above; streaming and stop-generation remain separate work.

## Run locally
Requires Node.js 22+ and PostgreSQL 14+.

1. Copy `.env.example` to `.env` and set the values. Generate `CREDENTIAL_ENCRYPTION_KEY` with `openssl rand -hex 32`.
2. Run `npm run migrate` to apply all six ordered migrations: `db/schema.sql`, `db/ai-schema.sql`, `db/jarvis-schema.sql`, `db/ceo-schema.sql`, `db/intelligence-schema.sql`, and `db/platform-schema.sql`. Set `JARVIS_SCHEDULER_ENABLED=true` only after the JARVIS migration is applied. Back up the database before applying schema changes in an existing deployment.
3. Configure `CEO_EMAIL` and a unique random `CEO_SETUP_TOKEN` (32+ characters) as server environment variables. Create/sign in to the account using the configured email, claim CEO access once in the app, then remove `CEO_SETUP_TOKEN` from the server environment. Never put the token in GitHub or chat.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open `http://localhost:3000`.

Production requires HTTPS, a managed PostgreSQL database, strong secrets, backups, monitoring, and deployment-specific trusted proxy settings.

See [Authentication](docs/AUTHENTICATION.md), [AI engine](docs/AI-ENGINE.md), [Open-model strategy and evaluation](docs/OPEN-MODEL-STRATEGY.md), [self-hosted inference setup](inference/README.md), and [Deployment](docs/DEPLOYMENT.md). Configure AETHER Core with the server-only `AETHER_MODEL_BASE_URL` and related variables described in the AI engine guide.

## Important
AETHER Core and its private Ollama/vLLM runtime configuration are implemented, but model weights are not bundled into the repository. The Intelligence page now includes a free local setup guide and distinguishes a missing model endpoint from an unreachable host. The Render web service is not a GPU inference host, so a separate secured inference machine must be deployed and connected before the live website can answer using AETHER's own model. Auto select does not silently fall back to a commercial AI API. Local inference avoids per-token AI-provider fees but still requires hardware, storage, electricity, and possibly an authenticated HTTPS proxy.

AETHER has no fixed daily message quota, but it is not a promise of infinite compute or guaranteed uninterrupted service. Short-window anti-abuse rate limits, hosting capacity, and provider account quotas still apply. Provider API keys and usage are paid/limited according to each provider's terms. AETHER does not bypass those costs or restrictions. Model availability is account-, region-, and provider-dependent. OpenRouter provides a broad catalog across many AI labs, but does not mean every model ever released is accessible. Users still need an authorized API key and provider billing/credits. OAuth, MFA, real-money billing, and production deployment remain future work. The new usage migration and recovery email adapter still require deployment-specific migration and credential configuration; this repository does not claim they are active in production. Never commit real keys or secrets.
