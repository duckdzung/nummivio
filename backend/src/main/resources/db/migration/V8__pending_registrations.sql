-- Sign-ups waiting for an emailed code. An account exists only after the code is confirmed.
-- Several rows may share an email, so nobody can replace or reserve another person's sign-up.
CREATE TABLE pending_registrations (
    id uuid PRIMARY KEY,
    email text NOT NULL,
    password_hash text NOT NULL,
    display_name text NOT NULL,
    code_hash text NOT NULL,
    attempts smallint NOT NULL DEFAULT 0,
    expires_at timestamptz NOT NULL
);
CREATE INDEX pending_registrations_email ON pending_registrations(email);
CREATE INDEX pending_registrations_expiry ON pending_registrations(expires_at);
