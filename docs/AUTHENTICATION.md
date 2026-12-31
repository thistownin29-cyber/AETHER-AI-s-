# AETHER AI authentication

## Components
- Express API (`src/server.js`): routes, CORS allowlist, Helmet headers, JSON body limit, rate limits, and trusted-origin checks.
- Auth service (`src/auth.js`): Argon2id password verification, JWT issuance/verification, refresh rotation, logout, and profile lookup.
- PostgreSQL (`db/schema.sql`): users and revocable refresh-session records.
- Validated configuration (`src/config.js`): refuses to start when required secrets or URLs are missing.
- Browser cookie: refresh token is HttpOnly, SameSite=Strict, scoped to `/api/auth`, Secure in production.

## Request flow
1. Register: validate origin/body, Argon2id-hash password, insert user and refresh-session hash in a transaction, return a short-lived access token and set refresh cookie.
2. Login: look up normalized email, verify Argon2id hash, create a refresh session, return access token. Unknown email and wrong password share the same 401 response.
3. Protected request: client sends `Authorization: Bearer <access-token>`; middleware checks signature, algorithm, issuer, audience, expiry, and that the account remains active.
4. Refresh: browser sends cookie to `POST /api/auth/refresh`; API locks the old session row, creates a replacement, revokes the old row, and sets a new cookie.
5. Logout: current refresh session is revoked and cookie cleared. If that request fails, the browser keeps the authenticated workspace visible and shows an error instead of falsely claiming that the session was signed out.

## Origin and proxy behavior

Protected mutation routes always accept the exact configured `APP_ORIGIN`. In non-production development and preview environments, they also accept the normalized origin derived from the request's own protocol and `Host` header, keeping same-origin browser mutations working when a preview or proxy uses a different public hostname. Production requires the exact configured origin. The fallback does not allow an arbitrary cross-origin `Origin`; missing and malformed origins are still rejected. Configure `TRUST_PROXY_HOPS` to match the actual proxy topology so `req.protocol` is derived from trusted forwarding information rather than blindly trusting headers.

## Credential/token storage
- Passwords: Argon2id hash only; plaintext is transient and never stored.
- Access JWT: HS256, 15-minute default, subject plus standard claims. Returned in JSON; frontend should keep it in memory, not localStorage.
- Refresh token: 48 random bytes. Raw value exists only in the HttpOnly cookie; PostgreSQL stores its SHA-256 hash and expiry.
- Password-reset and email-verification tokens: 32 random bytes, single-use and expiring. PostgreSQL stores only their SHA-256 hashes; raw tokens appear only in the emailed URL and are never logged or stored in browser local storage.
- Recovery email: optional Resend HTTPS adapter configured by `RECOVERY_EMAIL_API_KEY` and `RECOVERY_EMAIL_FROM`. Both are required for delivery. Without them, registration remains available but recovery requests return an explicit configuration error; no credentials are invented or committed.
- OAuth and AI-provider secrets: not configured in code. The optional Canva adapter stores its client secret only in the hosting secret manager and encrypts user tokens at rest; never put credentials in browser bundles or Git. Social-login OAuth remains unimplemented.
- Logs: never log request bodies, passwords, cookies, bearer headers, or tokens.

## Setup
1. Install Node.js 22+ and PostgreSQL 14+.
2. Copy `.env.example` to `.env`, generate a random JWT secret of at least 32 bytes, and configure DATABASE_URL, JWT_ISSUER, JWT_AUDIENCE, and exact APP_ORIGIN.
3. Run `npm run migrate` to apply all seven ordered migrations, including `db/platform-schema.sql` for recovery tokens and security events and `db/canva-schema.sql` for optional Canva connections. Back up an existing database before applying it.
4. Run `npm install && npm run dev`. API defaults to port 3000.

## Endpoints
- `POST /api/auth/register` and `POST /api/auth/login`: JSON `{email,password}`; password must be 12-128 characters.
- `POST /api/auth/refresh`: send browser credentials; returns new access token and rotated cookie.
- `POST /api/auth/logout`: revoke current refresh session.
- `GET /api/auth/me`: requires Bearer access token; includes `emailVerified`.
- `POST /api/auth/password-reset`: JSON `{email}`; returns the same generic response for known and unknown addresses when delivery is configured.
- `POST /api/auth/password-reset/confirm`: JSON `{token,password}`; consumes a single-use reset token, hashes the new Argon2id password, and revokes existing refresh sessions.
- `POST /api/auth/email-verification`: requires Bearer access token and requests a verification link.
- `POST /api/auth/email-verification/confirm`: JSON `{token}`; consumes a single-use verification token.
- `GET /api/auth/recovery/status`: reports whether recovery email delivery is configured.
- `GET /health`: database health.

Browser refresh example: `fetch(API_URL + "/api/auth/refresh", {method:"POST",credentials:"include"})`.

## Production work still required
This is an initial backend foundation, not a security certification or complete product. Email verification and password reset are implemented in code but require the platform migration and real recovery-email configuration before use. Before public launch also add MFA, security event monitoring, integration tests, dependency scanning, backups, secret rotation, and independent security review. Deploy behind HTTPS, set production APP_ORIGIN exactly, and use managed PostgreSQL.

Social OAuth (Google/GitHub) is deliberately not enabled until real provider apps and callback URLs exist. The separate optional Canva integration already uses authorization-code flow with PKCE, one-time state, exact redirect URI matching, and server-side client secrets; see [Canva connections](CANVA-CONNECTIONS.md). Authentication identifies a user; separate authorization rules must govern model quotas, paid features, and access to integrations.
