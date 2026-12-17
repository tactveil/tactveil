-- Tactveil schema v1. Idempotent; applied at startup by lib/db.ts.
-- Every tenant-owned row carries project_id and every query filters on it (see lib/tenancy.ts).

CREATE TABLE IF NOT EXISTS developers (
  id text PRIMARY KEY,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS developer_credentials (
  id text PRIMARY KEY,                -- WebAuthn credential id (base64url)
  developer_id text NOT NULL REFERENCES developers(id) ON DELETE CASCADE,
  public_key bytea NOT NULL,
  counter bigint NOT NULL DEFAULT 0,
  transports text[] NOT NULL DEFAULT '{}',
  alg integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);

CREATE TABLE IF NOT EXISTS developer_sessions (
  token_hash text PRIMARY KEY,
  developer_id text NOT NULL REFERENCES developers(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY,
  developer_id text NOT NULL REFERENCES developers(id) ON DELETE CASCADE,
  name text NOT NULL,
  environment text NOT NULL CHECK (environment IN ('test','live')),
  rp_id text NOT NULL,
  origins text[] NOT NULL DEFAULT '{}',
  pq_credentials text NOT NULL DEFAULT 'prefer' CHECK (pq_credentials IN ('prefer','require')),
  authz_algs text[] NOT NULL DEFAULT '{Ed25519,ML-DSA-65}',
  authz_ttl_seconds integer NOT NULL DEFAULT 120,
  policy_version integer NOT NULL DEFAULT 1,
  device_enabled boolean NOT NULL DEFAULT false,
  device_retention_days integer NOT NULL DEFAULT 30,
  private_enabled boolean NOT NULL DEFAULT false,
  solana_cluster text,
  solana_program_id text,
  demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS projects_developer ON projects(developer_id);
CREATE UNIQUE INDEX IF NOT EXISTS projects_single_demo ON projects(developer_id) WHERE demo;

CREATE TABLE IF NOT EXISTS api_keys (
  id text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('publishable','secret')),
  value text,                          -- publishable keys only (public by design)
  secret_hash text,                    -- sha256 of secret keys; plaintext is shown once
  hint text NOT NULL,                  -- last 4 chars for display
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS api_keys_value ON api_keys(value) WHERE value IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS api_keys_secret ON api_keys(secret_hash) WHERE secret_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,                 -- usr_..., the application-scoped subject
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  webauthn_user_id text NOT NULL,      -- random user handle given to authenticators
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS users_project ON users(project_id);
CREATE UNIQUE INDEX IF NOT EXISTS users_handle ON users(project_id, webauthn_user_id);

CREATE TABLE IF NOT EXISTS credentials (
  id text NOT NULL,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key bytea NOT NULL,
  counter bigint NOT NULL DEFAULT 0,
  transports text[] NOT NULL DEFAULT '{}',
  alg integer NOT NULL,
  device_type text NOT NULL,
  backed_up boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  PRIMARY KEY (project_id, id)
);

CREATE TABLE IF NOT EXISTS challenges (
  id text PRIMARY KEY,
  project_id text NOT NULL,            -- '' for dashboard ceremonies
  kind text NOT NULL,
  challenge text NOT NULL,
  user_id text,
  action text,
  digest text,
  payload jsonb,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS one_time_tokens (
  token_hash text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('auth_code','enrollment')),
  user_id text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}',
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(project_id, user_id);

CREATE TABLE IF NOT EXISTS authorizations (
  jti text PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  action text NOT NULL,
  digest text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);

CREATE TABLE IF NOT EXISTS devices (
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  device_hash text NOT NULL,           -- HMAC(project salt, visitorId): never the raw identifier
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id, device_hash)
);

CREATE TABLE IF NOT EXISTS private_members (
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  commitment text NOT NULL,
  user_id text NOT NULL,
  position integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  PRIMARY KEY (project_id, commitment)
);
CREATE INDEX IF NOT EXISTS private_members_user ON private_members(project_id, user_id);
CREATE UNIQUE INDEX IF NOT EXISTS private_members_position ON private_members(project_id, position);

CREATE TABLE IF NOT EXISTS private_roots (
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version integer NOT NULL,
  root text NOT NULL,
  size integer NOT NULL,
  revocation boolean NOT NULL DEFAULT false, -- roots older than the latest revocation are never accepted
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, version)
);

CREATE TABLE IF NOT EXISTS nullifiers (
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scope text NOT NULL,
  nullifier text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, scope, nullifier)
);

CREATE TABLE IF NOT EXISTS issuer_keys (
  kid text NOT NULL,
  alg text NOT NULL CHECK (alg IN ('Ed25519','ML-DSA-65','SLH-DSA-SHA2-128s')),
  spki bytea NOT NULL,
  private_enc bytea NOT NULL,          -- AES-256-GCM under a key derived from TACTVEIL_MASTER_KEY
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','retired','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kid, alg)
);
-- At most one active key per algorithm, even if two instances race.
CREATE UNIQUE INDEX IF NOT EXISTS issuer_keys_one_active ON issuer_keys(alg) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS events (
  id bigserial PRIMARY KEY,
  project_id text NOT NULL,
  type text NOT NULL,
  subject text,
  outcome text NOT NULL CHECK (outcome IN ('success','failure')),
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_project_time ON events(project_id, created_at DESC);

-- Global ingress quotas shared by all replicas. Bucket IDs are keyed digests.
CREATE TABLE IF NOT EXISTS rate_windows (
  bucket text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  hits integer NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_windows_expiry ON rate_windows(expires_at);
