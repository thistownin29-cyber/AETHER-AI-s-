-- User-owned Knowledge Vault records. All reads and writes are scoped by user_id.
CREATE TABLE IF NOT EXISTS knowledge_notes (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
 content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 8000),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS knowledge_notes_user_updated_idx
 ON knowledge_notes(user_id, updated_at DESC);
ALTER TABLE provider_credentials DROP CONSTRAINT IF EXISTS provider_credentials_provider_check;
ALTER TABLE provider_credentials ADD CONSTRAINT provider_credentials_provider_check
 CHECK(provider IN ('openai','anthropic','gemini','openrouter'));


-- Shared AI context is disabled until each user explicitly enables it.
CREATE TABLE IF NOT EXISTS knowledge_preferences (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 enabled BOOLEAN NOT NULL DEFAULT false,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
