-- AETHER platform foundation. Apply after db/intelligence-schema.sql.
-- All user-owned records are scoped by user_id. No provider secrets are stored here.
CREATE TABLE IF NOT EXISTS usage_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
 provider TEXT NOT NULL,
 model TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('processing','completed')),
 usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
 input_tokens INTEGER NOT NULL DEFAULT 0 CHECK(input_tokens >= 0),
 output_tokens INTEGER NOT NULL DEFAULT 0 CHECK(output_tokens >= 0),
 estimated_output_tokens INTEGER NOT NULL DEFAULT 0 CHECK(estimated_output_tokens >= 0),
 estimated_cost_usd NUMERIC(20,8) NOT NULL DEFAULT 0 CHECK(estimated_cost_usd >= 0),
 latency_ms INTEGER CHECK(latency_ms IS NULL OR latency_ms >= 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ
);
-- Additive upgrades for databases that already contain an earlier usage_events draft.
ALTER TABLE usage_events ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed';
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
 status TEXT NOT NULL DEFAULT 'processing' CHECK(status IN ('processing','completed','failed')),
 response_json JSONB,
 error_code TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ,
 PRIMARY KEY(user_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS chat_request_receipts_processing_idx ON chat_request_receipts(status,updated_at);

CREATE TABLE IF NOT EXISTS assistant_profiles (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(char_length(name) BETWEEN 1 AND 60),
 instructions TEXT NOT NULL CHECK(char_length(instructions) BETWEEN 1 AND 4000),
 default_provider TEXT NOT NULL DEFAULT 'auto' CHECK(default_provider IN ('auto','aether','openai','anthropic','gemini','openrouter')),
 default_model TEXT,
 default_mode TEXT NOT NULL DEFAULT 'unified' CHECK(default_mode IN ('standard','unified','deep')),
 response_style TEXT NOT NULL DEFAULT 'balanced' CHECK(response_style IN ('concise','balanced','detailed')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(user_id,name)
);

CREATE TABLE IF NOT EXISTS workspace_preferences (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 theme TEXT NOT NULL DEFAULT 'system' CHECK(theme IN ('system','dark','light')),
 accent TEXT NOT NULL DEFAULT 'aether' CHECK(accent IN ('aether','violet','ocean','amber')),
 density TEXT NOT NULL DEFAULT 'comfortable' CHECK(density IN ('compact','comfortable')),
 locale TEXT NOT NULL DEFAULT 'en-US',
 timezone TEXT NOT NULL DEFAULT 'UTC',
 reduced_motion BOOLEAN NOT NULL DEFAULT false,
 high_contrast BOOLEAN NOT NULL DEFAULT false,
 default_provider TEXT NOT NULL DEFAULT 'auto' CHECK(default_provider IN ('auto','aether','openai','anthropic','gemini','openrouter')),
 default_model TEXT,
 default_mode TEXT NOT NULL DEFAULT 'unified' CHECK(default_mode IN ('standard','unified','deep')),
 default_instructions TEXT NOT NULL DEFAULT '' CHECK(char_length(default_instructions) <= 2000),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS folder TEXT;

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

CREATE TABLE IF NOT EXISTS mfa_secrets (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 secret_encrypted TEXT NOT NULL,
 enabled BOOLEAN NOT NULL DEFAULT false,
 backup_code_hashes TEXT[] NOT NULL DEFAULT '{}',
 backup_codes_updated_at TIMESTAMPTZ,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mfa_challenges (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 challenge_hash CHAR(64) NOT NULL UNIQUE,
 expires_at TIMESTAMPTZ NOT NULL,
 used_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS security_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID REFERENCES users(id) ON DELETE SET NULL,
 event_type TEXT NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS security_events_user_idx ON security_events(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS library_files (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(char_length(name) BETWEEN 1 AND 255),
 mime_type TEXT NOT NULL,
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 5242880),
 content BYTEA NOT NULL,
 text_content TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS library_files_user_idx ON library_files(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS knowledge_documents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 library_file_id UUID REFERENCES library_files(id) ON DELETE SET NULL,
 title TEXT NOT NULL CHECK(char_length(title) BETWEEN 1 AND 200),
 source_url TEXT,
 source_provider TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS knowledge_chunks (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 knowledge_document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 chunk_index INTEGER NOT NULL CHECK(chunk_index >= 0),
 content TEXT NOT NULL CHECK(char_length(content) BETWEEN 1 AND 12000),
 source_label TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(knowledge_document_id,chunk_index)
);
CREATE INDEX IF NOT EXISTS knowledge_chunks_user_idx ON knowledge_chunks(user_id,knowledge_document_id,chunk_index);

CREATE TABLE IF NOT EXISTS privacy_preferences (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 conversation_retention_days INTEGER CHECK(conversation_retention_days IS NULL OR conversation_retention_days BETWEEN 30 AND 3650),
 usage_retention_days INTEGER CHECK(usage_retention_days IS NULL OR usage_retention_days BETWEEN 30 AND 3650),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS model_evaluations (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 model TEXT NOT NULL,
 provider TEXT NOT NULL,
 results JSONB NOT NULL,
 passed INTEGER NOT NULL,
 total INTEGER NOT NULL,
 median_latency_ms INTEGER NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plugin_installs (
 plugin_id TEXT NOT NULL,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 version TEXT NOT NULL,
 manifest JSONB NOT NULL,
 permissions JSONB NOT NULL,
 status TEXT NOT NULL DEFAULT 'approved' CHECK(status IN ('approved','revoked','disabled')),
 installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,plugin_id)
);
CREATE TABLE IF NOT EXISTS plugin_audit_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 plugin_id TEXT NOT NULL,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 action TEXT NOT NULL,
 details JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS plugin_audit_user_idx ON plugin_audit_events(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS message_feedback (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 rating INTEGER NOT NULL CHECK(rating IN (-1,0,1)),
 comment TEXT NOT NULL DEFAULT '' CHECK(char_length(comment) <= 2000),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(message_id,user_id)
);

CREATE TABLE IF NOT EXISTS coding_projects (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(char_length(name) BETWEEN 1 AND 60),
 files JSONB NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS coding_projects_user_idx ON coding_projects(user_id,updated_at DESC);

CREATE TABLE IF NOT EXISTS oauth_states (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID REFERENCES users(id) ON DELETE CASCADE,
 provider TEXT NOT NULL CHECK(provider IN ('google','github')),
 state_hash CHAR(64) NOT NULL UNIQUE,
 code_verifier_encrypted TEXT NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 used_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS oauth_accounts (
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 provider TEXT NOT NULL CHECK(provider IN ('google','github')),
 provider_account_id TEXT NOT NULL,
 email TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,provider)
);
