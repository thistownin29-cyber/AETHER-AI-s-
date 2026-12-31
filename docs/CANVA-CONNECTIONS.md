# Canva and connection awareness

AETHER can optionally connect a user's Canva account through the server-side Canva Connect OAuth 2.0 authorization-code flow with PKCE. This is a real web-server integration, not a bridge to an Arena or other chat-host connector session.

## Deployment setup

1. Apply the ordered migrations, including `db/canva-schema.sql`. Back up an existing database first.
2. Create a public or private app in the [Canva Developer Portal](https://www.canva.dev/docs/connect/creating-integrations/). Enable only the read scopes AETHER requests:
   - `design:meta:read` for design metadata.
   - `design:content:read` for the design-pages metadata endpoint.
3. Register the exact callback URL in the app's authorized redirects. The default is `APP_ORIGIN + /api/canva/callback`; set `CANVA_REDIRECT_URI` explicitly when a different public URL is required. Canva local development requires an allowed `127.0.0.1` callback rather than `localhost`.
4. Set `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET`, and `CREDENTIAL_ENCRYPTION_KEY` in the server environment. Do not put them in `public/`, Git, chat, or browser storage.
5. Restart/redeploy and open **AI Connections → Canva**. The status endpoint reports missing or incomplete server configuration without exposing credentials.

Canva's documentation: [authentication](https://www.canva.dev/docs/apps/rest-apis/authentication/), [scopes](https://www.canva.dev/docs/apps/rest-apis/scopes/), [list designs](https://www.canva.dev/docs/apps/rest-apis/reference/designs/list-designs/), and [design pages](https://www.canva.dev/docs/apps/rest-apis/reference/designs/get-design-pages/).

## Permissions and data flow

- **Connection consent** is required before AETHER starts OAuth. AETHER requests only the two read scopes above; it does not request design write, asset write, folder write, or export scopes.
- **Metadata sharing is a separate optional choice.** The first authorization records the user's choice. They can change it later with the **Share Canva metadata in AI chats** control or revoke the local connection.
- OAuth `state` is random, hashed in PostgreSQL, single-use, and expires after 10 minutes. Authorization uses PKCE `S256`; the PKCE verifier and OAuth tokens are encrypted with AES-256-GCM before storage. The browser never receives a verifier, access token, refresh token, client secret, or raw Canva response. Refresh responses must rotate the refresh token, and omitted refresh scopes retain the prior granted scope.
- The callback is intentionally not behind the bearer-token middleware because Canva redirects the browser there. The one-time state and exact stored redirect URI bind the callback to the initiating AETHER account.
- Design reads are authenticated, owner-scoped to the AETHER account, rate-limited, and normalized before display. Temporary Canva view links are returned only when they are HTTPS Canva links. Thumbnail signatures and preview URLs are not included in AI context.
- Disconnect deletes AETHER's saved tokens, OAuth states, and metadata-sharing permission. It does not revoke the grant inside Canva; use Canva's account settings for that separate action.

## What AETHER knows about connections

The main chat path adds a server-derived connection-awareness system message. It lists:

- AETHER Core's server configuration and task-aware text-generation role. A saved configuration is **not** represented as a live reachable model.
- OpenAI, Claude, Gemini, and OpenRouter saved-key/consent state, capabilities, and defaults. Live provider health is checked only by the existing explicit provider/catalog operations, not inferred from a saved key.
- The provider selected for the current request. Auto continues to use AETHER Core only; external providers are not automatic fallbacks.
- Canva's server configuration, connection, metadata-sharing choice, and any successfully retrieved recent design metadata.
- The boundary that chat-host/Arena connector sessions are separate and are not available to the AETHER backend.

No browser-supplied connection summary, API key, or client-provided Canva content is trusted as AI context. If connection records or Canva retrieval fail, the prompt says so and the chat can continue without inventing access.

## Canva content limitation

The Canva endpoints used here return design metadata and page metadata/previews. They do not provide a general raw-text transcript through this adapter. Consequently:

- Chat context can contain recent design titles, design types, page counts, and update dates when the user opted in.
- It does **not** contain design text, thumbnail images, or temporary preview URLs.
- The UI labels page results as preview metadata only. Canva's pages endpoint is a preview API; Canva notes that public apps using preview APIs cannot pass its review process, so availability depends on the app's Canva plan/review status.
- AETHER must not claim to have read, edited, exported, or verified a design's contents. If the user needs text analysis, they must supply an exported/text version separately.
- An empty design list is a valid authenticated result, not evidence of a failed connection.

## Routes

- `POST /api/canva/authorize` — authenticated, origin-checked, consent-gated PKCE authorization start.
- `GET /api/canva/callback` — state-validated OAuth callback; redirects to a clean connections URL without tokens.
- `GET /api/canva/status` — authenticated, sanitized server/connection/capability status.
- `GET /api/canva/designs` — authenticated read-only design metadata list.
- `GET /api/canva/designs/:id/pages` — authenticated read-only page metadata list.
- `PUT /api/canva/context` — authenticated metadata-sharing preference.
- `DELETE /api/canva` — authenticated local token/permission removal.

No production Canva connection, migration, or live API verification is claimed by the repository or tests. Deployment-specific credentials, Canva app review/plan capabilities, database migration, and an end-to-end OAuth test account are still required.
