# AETHER AI engine

## Current implementation
The API supports a first provider set: OpenAI (Responses API, default `gpt-6-luna`), Anthropic (Claude, default `claude-sonnet-5-6`), and Google Gemini (default `gemini-3.8-flash`). Model availability can vary by account and region. Each user connects their own provider API key explicitly. Keys are encrypted with AES-256-GCM before storage; they are never returned to the browser. The encryption key is a server-only 64-character hexadecimal value representing 32 random bytes.

## Setup
1. Apply `db/schema.sql`, then `db/ai-schema.sql` to PostgreSQL.
2. Set `CREDENTIAL_ENCRYPTION_KEY` in the server environment to 64 random hexadecimal characters. Generate one with `openssl rand -hex 32`. Keep it private and back it up securely; losing it makes stored provider credentials unreadable.
3. Deploy the API over HTTPS. Keep `APP_ORIGIN` set to the exact website origin and configure trusted proxy hops correctly.
4. Sign in, connect a provider in the AETHER chat settings, then send a message.

## Endpoints
- `GET /api/providers` — list supported providers and connection state.
- `POST /api/providers` — connect one provider: `{"provider":"openai","apiKey":"..."}`.
- `DELETE /api/providers/:provider` — remove a provider connection.
- `POST /api/chat` — send a message: `{"message":"Hello","provider":"auto"}`. Manual selection accepts `openai`, `anthropic`, or `gemini`; optional `model` overrides the provider default.
- `GET /api/conversations` — list the current user's recent conversations.
- `GET /api/conversations/:id` — read a conversation owned by the current user.
- `DELETE /api/conversations/:id` — delete a conversation owned by the current user.
- `GET /api/usage` — reports that there is no fixed daily message cap.

## Fair use and privacy
There is no fixed daily message quota. The API retains a short-window anti-abuse rate limit (currently 20 chat requests per minute per IP) and normal hosting/provider availability constraints. Provider API charges are separate and billed by the provider to the owner of the connected key. Conversations and credentials are scoped to the authenticated user. Disconnecting a provider deletes its encrypted credential record. The app does not share one user's provider key with another user.

## Limitations
No fixed daily cap does not mean infinite compute, zero cost, or guaranteed uninterrupted service. Provider model IDs/defaults may change; users can override the model identifier. This is an initial adapter set, not every AI model in existence. The application does not bypass provider subscriptions, quotas, or safety policies. Before public launch, add integration tests, monitoring, credential-key rotation, token-weighted cost controls, a privacy policy, retention controls, and independent security review.
