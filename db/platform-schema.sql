-- AETHER platform foundation for account budgets, chat receipts, and recovery.
-- Apply after db/intelligence-schema.sql. All account-owned rows are scoped by user_id.
CREATE TABLE IF NOT EXISTS usage_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
 provider TEXT NOT NULL,
 model TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'processing' CHECK(status IN ('processing','completed')),
 usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
 input_tokens INTEGER NOT NULL DEFAULT 0 CHECK(input_tokens >= 0),
 output_tokens INTEGER NOT NULL DEFAULT 0 CHECK(output_tokens >= 0),
 estimated_output_tokens INTEGER NOT NULL DEFAULT 0 CHECK(estimated_output_tokens >= 0),
 estimated_cost_usd NUMERIC(20,8) NOT NULL DEFAULT 0 CHECK(estimated_cost_usd >= 0),
 latency_ms INTEGER CHECK(latency_ms IS NULL OR latency_ms >= 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ
);
-- Rerunnable upgrades for an earlier uncommitted usage_events draft.
ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS status TEXT;
UPDATE usage_events SET status='completed' WHERE status IS NULL;
ALTER TABLE usage_events ALTER COLUMN status SET DEFAULT 'processing';
ALTER TABLE usage_events ALTER COLUMN status SET NOT NULL;
ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS estimated_output_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS latency_ms INTEGER;
ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE usage_events ALTER COLUMN estimated_cost_usd TYPE NUMERIC(20,8);
CREATE INDEX IF NOT EXISTS usage_events_user_date_idx ON usage_events(user_id,usage_date,created_at DESC);
CREATE INDEX IF NOT EXISTS usage_events_processing_idx ON usage_events(user_id,created_at) WHERE status='processing';

CREATE TABLE IF NOT EXISTS usage_budgets (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 daily_request_limit INTEGER CHECK(daily_request_limit IS NULL OR daily_request_limit BETWEEN 1 AND 100000),
 daily_cost_limit_usd NUMERIC(14,2) CHECK(daily_cost_limit_usd IS NULL OR daily_cost_limit_usd >= 0),
 hard_limit BOOLEAN NOT NULL DEFAULT true,
 soft_limit_percent INTEGER NOT NULL DEFAULT 80 CHECK(soft_limit_percent BETWEEN 1 AND 100),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_request_receipts (
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 idempotency_key TEXT NOT NULL,
 request_hash CHAR(64) NOT NULL,
 claim_token UUID,
 status TEXT NOT NULL DEFAULT 'processing' CHECK(status IN ('processing','completed','failed')),
 response_json JSONB,
 error_code TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ,
 PRIMARY KEY(user_id,idempotency_key)
);
ALTER TABLE chat_request_receipts ADD COLUMN IF NOT EXISTS claim_token UUID;
CREATE INDEX IF NOT EXISTS chat_request_receipts_processing_idx ON chat_request_receipts(status,updated_at);

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
-- A display title is account-scoped profile metadata, never an authorization role.
-- New accounts are initialized by the register handler; legacy rows use the API fallback.
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_title TEXT;
ALTER TABLE users ALTER COLUMN display_title DROP DEFAULT;
ALTER TABLE users ALTER COLUMN display_title DROP NOT NULL;

CREATE TABLE IF NOT EXISTS auth_recovery_tokens (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL CHECK(purpose IN ('password_reset','email_verification')),
 token_hash CHAR(64) NOT NULL UNIQUE,
 expires_at TIMESTAMPTZ NOT NULL,
 used_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_recovery_tokens_user_idx ON auth_recovery_tokens(user_id,purpose,created_at DESC);

CREATE TABLE IF NOT EXISTS security_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID REFERENCES users(id) ON DELETE SET NULL,
 event_type TEXT NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS security_events_user_idx ON security_events(user_id,created_at DESC);
