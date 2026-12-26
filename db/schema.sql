CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 email TEXT NOT NULL,
 email_normalized TEXT GENERATED ALWAYS AS (lower(trim(email))) STORED,
 password_hash TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 disabled_at TIMESTAMPTZ,
 CONSTRAINT users_email_normalized_unique UNIQUE(email_normalized)
);
CREATE TABLE IF NOT EXISTS refresh_sessions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 token_hash CHAR(64) NOT NULL UNIQUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 expires_at TIMESTAMPTZ NOT NULL,
 revoked_at TIMESTAMPTZ,
 replaced_by UUID REFERENCES refresh_sessions(id),
 user_agent TEXT,
 ip_address INET
);
CREATE INDEX IF NOT EXISTS refresh_sessions_user_active_idx ON refresh_sessions(user_id,expires_at) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS refresh_sessions_expiry_idx ON refresh_sessions(expires_at);
