-- One permanent CEO owner. The singleton constraint prevents a second owner claim.
CREATE TABLE IF NOT EXISTS ceo_ownership (
 singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton = TRUE),
 user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
 claimed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
