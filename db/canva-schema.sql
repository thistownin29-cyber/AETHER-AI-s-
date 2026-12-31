-- Optional, account-scoped Canva Connect integration.
-- Apply after db/platform-schema.sql. Tokens and PKCE verifiers are encrypted
-- by the server before they are written; this file contains no credentials.
CREATE TABLE IF NOT EXISTS canva_connections (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 canva_user_id TEXT,
 canva_team_id TEXT,
 ciphertext TEXT NOT NULL,
 iv TEXT NOT NULL,
 auth_tag TEXT NOT NULL,
 scope TEXT NOT NULL CHECK(length(scope) BETWEEN 1 AND 500),
 token_expires_at TIMESTAMPTZ NOT NULL,
 connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 last_verified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS canva_oauth_states (
 state_hash CHAR(64) PRIMARY KEY,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 ciphertext TEXT NOT NULL,
 iv TEXT NOT NULL,
 auth_tag TEXT NOT NULL,
 redirect_uri TEXT NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS canva_oauth_states_user_idx
 ON canva_oauth_states(user_id,created_at);
CREATE INDEX IF NOT EXISTS canva_oauth_states_expiry_idx
 ON canva_oauth_states(expires_at);

-- Sharing Canva metadata with an AI provider is a separate, revocable choice.
CREATE TABLE IF NOT EXISTS canva_preferences (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 context_enabled BOOLEAN NOT NULL DEFAULT false,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
