CREATE TABLE IF NOT EXISTS accounts (
  id text PRIMARY KEY, email text NOT NULL UNIQUE, value jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS credentials (
  id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, sealed text NOT NULL
);
CREATE TABLE IF NOT EXISTS rules (
  id text PRIMARY KEY, value jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id text PRIMARY KEY, account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  received_at bigint NOT NULL, value jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_account_received ON messages (account_id, received_at DESC);
CREATE TABLE IF NOT EXISTS activity_logs (
  id text PRIMARY KEY, time bigint NOT NULL, event text NOT NULL, detail text NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_time ON activity_logs (time DESC);
CREATE TABLE IF NOT EXISTS settings (
  id text PRIMARY KEY, value jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS email_groups (
  name text PRIMARY KEY
);
