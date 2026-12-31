# Deploy AETHER AI

## Railway deployment checklist

1. Connect the Railway project to GitHub and deploy repository `thistownin29-cyber/AETHER-AI-s-` from branch `main`.
2. Add a PostgreSQL service to the same Railway project. Wait until it is provisioned.
3. In the web service, add these variables. Generate secrets in a password manager or secure terminal; never paste them into chat or commit them:
   - `NODE_ENV=production`
   - `DATABASE_URL=${{Postgres.DATABASE_URL}}` (use the actual PostgreSQL service name if it is not `Postgres`; choose its private connection URL).
   - `APP_ORIGIN=https://YOUR-AETHER-DOMAIN` (exact public HTTPS origin, no trailing slash).
   - `JWT_SECRET`: a new random value of at least 32 characters.
   - `JWT_ISSUER=https://YOUR-AETHER-DOMAIN`
   - `JWT_AUDIENCE=aether-ai`
   - `CREDENTIAL_ENCRYPTION_KEY`: exactly 64 hexadecimal characters, generated with `openssl rand -hex 32`.
   - Optional `RECOVERY_EMAIL_API_KEY` and `RECOVERY_EMAIL_FROM`: set both to enable password-reset and email-verification delivery through Resend. Verify the sender and domain permissions before deployment.
   - Optional `RECOVERY_TOKEN_TTL_MINUTES`: recovery-token lifetime from 5 to 1440 minutes; defaults to 30.
   - Optional `AI_COST_RATES_JSON`: a JSON object of per-provider `inputPerMillion` and `outputPerMillion` USD rates. Configure it before enabling a hard estimated-cost cap, and verify current provider pricing.
   - `CEO_EMAIL=aethermedia.business@gmail.com`
   - `CEO_SETUP_TOKEN`: a unique random value of at least 32 characters. Remove it after the CEO account has claimed ownership.
   - `TRUST_PROXY_HOPS=1` only if the hosting platform's current proxy topology confirms one trusted proxy; otherwise verify the value before changing it from `0`.
   - Optional `SEC_USER_AGENT=AETHER AI contact your-monitored-email@example.com` to enable SEC EDGAR filing lookups. Use a contact email you monitor; do not use the example address.
   - Optional `FINNHUB_API_KEY` to enable on-demand US stock quotes and historical daily candles in Trading & Betting. Obtain the key from Finnhub and keep it server-side; do not paste it into browser code.
   - Optional `ODDS_API_KEY` to enable the separate Sports Intelligence workspace for provider-listed schedules, selected scores and bookmaker odds. Obtain a key from The Odds API and keep it server-side. Odds/score calls consume plan credits; no continuous polling is enabled.
4. In the Railway web service Settings → Deploy, set **Pre-deploy Command** to `npm run migrate`. This runs the ordered, idempotent SQL migrations before the web process starts. It applies `db/schema.sql`, `db/ai-schema.sql`, `db/jarvis-schema.sql`, `db/ceo-schema.sql`, `db/intelligence-schema.sql`, `db/platform-schema.sql`, and `db/canva-schema.sql`. The platform migration adds usage budgets/events, chat receipts, recovery tokens, and security events; the Canva migration adds optional encrypted OAuth connection state. A failed migration stops deployment.
5. Set the health check path to `/health`. Keep `JARVIS_SCHEDULER_ENABLED=false` initially.
6. Deploy. Confirm the deployment is healthy and `GET /health` returns HTTP 200 with `{"status":"ok","database":"connected"}`. Database failures intentionally keep `/health` at 503; server logs include a bounded, credential-redacted error code/message for diagnosis.
7. Open the public HTTPS URL, create the CEO account using the configured email and a strong password, then claim CEO access with the one-time setup token. Remove `CEO_SETUP_TOKEN` from Railway variables immediately afterward and redeploy.
8. Connect an AI provider using an API key you own. Test a new conversation and reload the page to verify session restoration and saved history.

## Render launch and reproduction

The hosted AETHER service uses Node.js 24 and PostgreSQL. For a new Render deployment, connect repository `main`, configure the production environment, run the database migrations before startup when Render supports a pre-deploy command, and use `npm start` as the start command. Set `/health` as the health-check path.

Required settings include `NODE_ENV=production`, `DATABASE_URL`, `APP_ORIGIN`, `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, and `CREDENTIAL_ENCRYPTION_KEY`. Generate secrets securely and never paste them into chat or commit them. Configure AETHER Core with a reachable `AETHER_MODEL_BASE_URL`, a current `AETHER_MODEL_NAME`, and, when required by the provider, a separate `AETHER_MODEL_CATALOG_URL`. A model on a user's computer is not reachable through Render's `localhost`; use a secured inference endpoint instead. Optional Canva connections additionally require `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET`, an exactly registered `CANVA_REDIRECT_URI` (or the `APP_ORIGIN` default), and the credential encryption key. See [Canva connections](CANVA-CONNECTIONS.md); no production Canva grant is created by deployment alone.

For a local launch, follow [Run locally](../README.md#run-locally): copy `.env.example` to `.env`, configure it securely, then run `npm install`, `npm run migrate`, and `npm run dev`. Open `http://localhost:3000`.

After a deployment, reproduce the production audits with:

```sh
gh workflow run live-audit.yml --ref main
gh workflow run live-auth-audit.yml --ref main
```

Use `gh run list --limit 5` to find the new run IDs and `gh run watch <run-id> --exit-status` to watch one. Each audit workflow accepts an optional `base_url` input containing the public HTTPS origin to test; leave it empty for the Render default, or provide the Railway public app URL for a separate Railway run. Do not use the Railway dashboard URL as the app origin.

The authenticated audit creates a random temporary account; credentials are not written to its report, and the app has no account-deletion route. Logout and conversation cleanup are best-effort.

A launch is fully verified only when health, signed-out checks, authenticated UI checks, and real AI generation all pass. A `blocked` AI result is not a pass and must remain visible in the report. Each report includes an explicit `auditPassed` result and exits nonzero for unhealthy health checks, failed or blocked checks, unexpected browser/HTTP/request errors, missing required AI proof, or failed cleanup. Intentional signed-out refresh and invalid-login `401` responses are recorded separately as expected errors only when matched to that exact response; later authenticated refresh or reload failures remain failures. The authenticated audit also requires a conversation ID, verifies conversation deletion and protected endpoints after logout, and includes cleanup results in its report. AI-audit passes require both conversation deletion and logout cleanup.

## Optional JARVIS phone calls

Scheduled in-app briefings and voice calls are separate from the core chat workspace. Keep the scheduler disabled until the migrations and app are verified. In-app scheduled briefings require an enabled schedule, explicit in-app channel consent, and a configured, reachable AETHER Core model (Auto select; external providers are not used automatically). Outbound calls additionally require explicit voice consent, a verified destination, and Twilio server-side configuration: `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`, `TWILIO_VERIFY_SERVICE_SID`, and `TWILIO_CALLER_ID`. Never enable calling without the account owner's explicit authorization. The global daily call cap defaults to 50.

## Security and operating notes

- Never put database, JWT, encryption, CEO setup, Twilio, or provider secrets in GitHub source files or chat.
- Back up the encryption key securely. If it is lost, stored provider credentials cannot be decrypted.
- Confirm HTTPS and secure cookies before inviting users.
- Run and verify a database backup/restore test before production use.
- AETHER has no fixed daily message cap, but hosting capacity, provider quotas/charges, and short-window anti-abuse limits still apply.
- SEC EDGAR's public submissions data does not require an API key, but automated requests must identify the application/contact in `SEC_USER_AGENT` and comply with SEC fair-access rules.
- This repository does not bypass provider subscriptions or API charges.
- Full production end-to-end testing, real recovery-email delivery, MFA, and disaster-recovery testing remain outstanding. The recovery endpoints and platform migration are implemented, but they are not active until the migration and deployment credentials are configured.

Railway project creation, database provisioning, and secret entry require authorization in the owner's Railway account. Do not share those secrets with anyone.
