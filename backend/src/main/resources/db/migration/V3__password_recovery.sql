ALTER TABLE users ADD COLUMN token_version integer NOT NULL DEFAULT 0;
CREATE TABLE password_resets (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 token_hash text UNIQUE NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL
);
CREATE INDEX refresh_tokens_expiry ON refresh_tokens(expires_at);
