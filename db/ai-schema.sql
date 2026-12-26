-- Apply after db/schema.sql. All records are scoped to the owning user.
CREATE TABLE IF NOT EXISTS provider_credentials (
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 provider TEXT NOT NULL CHECK(provider IN ('openai','anthropic','gemini')),
 ciphertext TEXT NOT NULL,
 iv TEXT NOT NULL,
 auth_tag TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,provider)
);
CREATE TABLE IF NOT EXISTS conversations (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL DEFAULT 'New conversation',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversations_user_updated_idx ON conversations(user_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS chat_messages (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN ('user','assistant')),
 content TEXT NOT NULL,
 provider TEXT,
 model TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_conversation_created_idx ON chat_messages(conversation_id,created_at);
CREATE TABLE IF NOT EXISTS usage_daily (
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
 requests INTEGER NOT NULL DEFAULT 0 CHECK(requests >= 0),
 PRIMARY KEY(user_id,usage_date)
);
