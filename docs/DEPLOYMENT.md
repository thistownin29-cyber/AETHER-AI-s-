# Deploy AETHER AI

## Railway deployment checklist
1. Connect the Railway app to your ChatGPT session, then create a project from the GitHub repository `thistownin29-cyber/AETHER-AI-s-` on branch `main`.
2. Add a PostgreSQL service to the same Railway project.
3. Configure the web service variables:
   - `NODE_ENV=production`
   - `PORT` should be supplied by Railway.
   - `DATABASE_URL` should reference the Railway PostgreSQL service's private connection URL.
   - `APP_ORIGIN` must be the final public HTTPS origin of the web app (no trailing slash).
   - `JWT_SECRET` must be a newly generated random secret of at least 32 characters.
   - `JWT_ISSUER` should be a stable HTTPS issuer identifier for this deployment.
   - `JWT_AUDIENCE=aether-ai`
   - `CREDENTIAL_ENCRYPTION_KEY` must be generated with `openssl rand -hex 32` and kept only in Railway variables.
   - `TRUST_PROXY_HOPS` must match the trusted proxy topology. Verify it against the hosting platform before setting a nonzero value.
4. Run the SQL files against PostgreSQL in order: `db/schema.sql`, `db/ai-schema.sql`, then `db/jarvis-schema.sql`.
5. Keep `JARVIS_SCHEDULER_ENABLED=false` until the migration is confirmed. Then set it to `true` to activate scheduled in-app briefings; voice briefings also require `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`, `TWILIO_VERIFY_SERVICE_SID`, and `TWILIO_CALLER_ID` as server-side secrets. The global daily call cap defaults to 50 and can be adjusted with `JARVIS_GLOBAL_CALLS_PER_DAY`.
6. Deploy and wait for `GET /health` to return HTTP 200.
7. Open the public HTTPS URL, create an account, then connect your own provider API key in the app.

## Security notes
- Never put JWT, database, encryption, or provider secrets in GitHub source files.
- Keep a secure backup of the encryption key. If it is lost, saved provider credentials cannot be decrypted.
- Do not share provider keys between users. Each account has separate encrypted credentials.
- Confirm HTTPS and secure cookies before inviting other users.
- Run a database backup and restore test before production use.

Railway's project connection and environment variables require the owner's account authorization. Do not paste secrets into chat.
