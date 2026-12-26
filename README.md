# AETHER AI

AETHER AI is a model-independent AI workspace. This repository now contains the first backend authentication foundation.

## Included
- Email/password registration and login with Argon2id password hashing.
- 15-minute signed access JWTs.
- Random refresh tokens in HttpOnly cookies; only SHA-256 hashes are stored in PostgreSQL.
- Refresh-token rotation, session revocation, logout, and authenticated profile endpoint.
- CORS allowlist, trusted-origin checks, rate limiting, input validation, and security headers.

## Setup
Requires Node.js 22+ and PostgreSQL 14+.

1. Copy `.env.example` to `.env` and set secure values.
2. Create a PostgreSQL database and apply `psql "$DATABASE_URL" -f db/schema.sql`.
3. Run `npm install`.
4. Run `npm run dev`.

See [Authentication documentation](docs/AUTHENTICATION.md) for request flows, endpoints, deployment, and security notes.

## Not yet included
Frontend login screens, Google/GitHub OAuth, email verification, password reset, MFA, and production monitoring still need implementation and real provider/deployment configuration. Never commit secrets or expose AI-provider keys in browser code.
