-- Owner-scoped AETHER Labs workspace state. Apply after db/platform-schema.sql.
-- JSON state is intentionally bounded by the API; no provider credentials belong here.
CREATE TABLE IF NOT EXISTS labs_workspace_state (
 user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 state JSONB NOT NULL DEFAULT '{}'::jsonb,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS labs_workspace_state_updated_idx
 ON labs_workspace_state(updated_at DESC);
