# AETHER AI

AETHER AI is a model-independent AI workspace. This repository now contains a secure authentication API and a responsive browser sign-in/workspace shell.

## Included
- Responsive AETHER sign-in and account-creation screens.
- Browser session restoration, authenticated profile, and sign-out.
- Email/password registration and login with Argon2id password hashing.
- 15-minute signed access JWTs and rotating refresh tokens in HttpOnly cookies.
- PostgreSQL session storage (only refresh-token hashes are stored).
- CORS allowlist, trusted-origin checks, rate limiting, input validation, and security headers.
- Static web app served by the same Express service as the API.

## Run locally
Requires Node.js 22+ and PostgreSQL 14+.

1. Copy `.env.example` to `.env` and set secure values.
2. Create a PostgreSQL database and apply `psql "$DATABASE_URL" -f db/schema.sql`.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open `http://localhost:3000`.

For production, set `APP_ORIGIN` to the exact HTTPS site origin, use a strong random JWT secret, and configure `TRUST_PROXY_HOPS` only to match your hosting proxy topology. Secure cookies are enabled automatically in production.

See [Authentication documentation](docs/AUTHENTICATION.md) for request flows, endpoints, deployment, and security notes.

## Not yet included
AI provider routing, model integrations, chat/conversation storage, OAuth, email verification, password reset, MFA, usage metering, and production deployment still need implementation and real provider/deployment configuration. Provider access is subject to each provider's own pricing and limits. Never commit secrets or expose AI-provider keys in browser code.
