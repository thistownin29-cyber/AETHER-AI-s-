-- AETHER JARVIS MODE foundation. Apply after db/ai-schema.sql.
CREATE TABLE IF NOT EXISTS assistant_preferences (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 assistant_name TEXT NOT NULL DEFAULT 'AETHER' CHECK(length(assistant_name) BETWEEN 1 AND 40),
 personality TEXT NOT NULL DEFAULT 'friendly' CHECK(personality IN ('professional','friendly','concise','humorous','futuristic','custom')),
 custom_personality TEXT NOT NULL DEFAULT '' CHECK(length(custom_personality) <= 1000),
 voice_provider TEXT NOT NULL DEFAULT 'none' CHECK(voice_provider IN ('none','elevenlabs','openai','google','twilio')),
 voice_id TEXT NOT NULL DEFAULT '',
 language TEXT NOT NULL DEFAULT 'en' CHECK(length(language) BETWEEN 2 AND 20),
 locale TEXT NOT NULL DEFAULT 'en-US' CHECK(length(locale) BETWEEN 2 AND 20),
 speaking_rate NUMERIC(3,2) NOT NULL DEFAULT 1.00 CHECK(speaking_rate BETWEEN 0.70 AND 1.30),
 tone TEXT NOT NULL DEFAULT 'warm' CHECK(tone IN ('warm','neutral','energetic','calm','formal')),
 timezone TEXT NOT NULL DEFAULT 'UTC',
 briefing_enabled BOOLEAN NOT NULL DEFAULT false,
 briefing_time TIME NOT NULL DEFAULT '08:00',
 briefing_days SMALLINT[] NOT NULL DEFAULT ARRAY[1,2,3,4,5]::SMALLINT[],
 quiet_hours_enabled BOOLEAN NOT NULL DEFAULT true,
 quiet_start TIME NOT NULL DEFAULT '21:00',
 quiet_end TIME NOT NULL DEFAULT '08:00',
 max_calls_per_day SMALLINT NOT NULL DEFAULT 1 CHECK(max_calls_per_day BETWEEN 0 AND 5),
 max_calls_per_week SMALLINT NOT NULL DEFAULT 3 CHECK(max_calls_per_week BETWEEN 0 AND 20),
 categories TEXT[] NOT NULL DEFAULT ARRAY['reminders','project_updates','important_alerts']::TEXT[],
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS notification_channel_consents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK(channel IN ('in_app','push','email','sms','voice')),
 enabled BOOLEAN NOT NULL DEFAULT false,
 destination_encrypted TEXT,
 verified_at TIMESTAMPTZ,
 consented_at TIMESTAMPTZ,
 revoked_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(user_id,channel)
);
CREATE INDEX IF NOT EXISTS notification_channel_user_idx ON notification_channel_consents(user_id,channel);
CREATE TABLE IF NOT EXISTS notification_jobs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK(channel IN ('in_app','push','email','sms','voice')),
 category TEXT NOT NULL,
 title TEXT NOT NULL,
 body TEXT NOT NULL,
 scheduled_at TIMESTAMPTZ NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','sent','failed','cancelled')),
 idempotency_key TEXT NOT NULL UNIQUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 sent_at TIMESTAMPTZ,
 claimed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS notification_jobs_due_idx ON notification_jobs(scheduled_at) WHERE status='pending';
CREATE INDEX IF NOT EXISTS notification_jobs_user_idx ON notification_jobs(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS notification_delivery_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 job_id UUID NOT NULL REFERENCES notification_jobs(id) ON DELETE CASCADE,
 provider TEXT NOT NULL,
 provider_message_id TEXT,
 status TEXT NOT NULL,
 error_code TEXT,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Explicit, revocable consent before any provider key is stored or used.
ALTER TABLE provider_credentials DROP CONSTRAINT IF EXISTS provider_credentials_provider_check;
ALTER TABLE provider_credentials ADD CONSTRAINT provider_credentials_provider_check
 CHECK(provider IN ('openai','anthropic','gemini','openrouter'));
CREATE TABLE IF NOT EXISTS provider_connection_consents (
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 provider TEXT NOT NULL CHECK(provider IN ('openai','anthropic','gemini','openrouter')),
 disclosure_version TEXT NOT NULL,
 accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 revoked_at TIMESTAMPTZ,
 PRIMARY KEY(user_id,provider)
);
CREATE INDEX IF NOT EXISTS provider_connection_consents_active_idx
 ON provider_connection_consents(user_id,provider) WHERE revoked_at IS NULL;
