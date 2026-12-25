import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DATA_DIR } from "./config";

type Row = Record<string, any>;
type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Row[] }> };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY, email text UNIQUE NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS login_links (hash text PRIMARY KEY, email text NOT NULL, next text NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash text PRIMARY KEY, user_id text NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS accounts (id text PRIMARY KEY, user_id text NOT NULL REFERENCES users ON DELETE CASCADE, platform text NOT NULL, handle text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS posts (
  id text PRIMARY KEY, user_id text NOT NULL REFERENCES users ON DELETE CASCADE,
  account_id text NOT NULL REFERENCES accounts ON DELETE CASCADE,
  content text NOT NULL, scheduled_at timestamptz, status text NOT NULL DEFAULT 'waiting',
  version int NOT NULL DEFAULT 1, source text NOT NULL, error text,
  published_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS posts_due ON posts (status, scheduled_at);
CREATE TABLE IF NOT EXISTS demo_feed (post_id text PRIMARY KEY REFERENCES posts ON DELETE CASCADE, content text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS oauth_clients (id text PRIMARY KEY, name text NOT NULL, redirect_uris jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS oauth_codes (hash text PRIMARY KEY, client_id text NOT NULL REFERENCES oauth_clients ON DELETE CASCADE, user_id text NOT NULL REFERENCES users ON DELETE CASCADE, redirect_uri text NOT NULL, challenge text NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS oauth_tokens (hash text PRIMARY KEY, kind text NOT NULL, client_id text NOT NULL REFERENCES oauth_clients ON DELETE CASCADE, user_id text NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS rate_limits (key text PRIMARY KEY, count int NOT NULL, resets_at timestamptz NOT NULL);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS external_id text, ADD COLUMN IF NOT EXISTS access_enc text, ADD COLUMN IF NOT EXISTS refresh_enc text,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz, ADD COLUMN IF NOT EXISTS checked_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS locked_until timestamptz, ADD COLUMN IF NOT EXISTS reconnect boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS media (id text PRIMARY KEY, user_id text NOT NULL, mime text NOT NULL, size bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE posts ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'post', ADD COLUMN IF NOT EXISTS target_id text, ADD COLUMN IF NOT EXISTS target_text text,
  ADD COLUMN IF NOT EXISTS options jsonb NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS media_id text, ADD COLUMN IF NOT EXISTS external_url text;
ALTER TABLE users ALTER COLUMN email DROP NOT NULL, ADD COLUMN IF NOT EXISTS username text UNIQUE, ADD COLUMN IF NOT EXISTS pass_hash text,
  ADD COLUMN IF NOT EXISTS recovery_hash text, ADD COLUMN IF NOT EXISTS is_owner boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS one_owner ON users (is_owner) WHERE is_owner;
CREATE TABLE IF NOT EXISTS media_files (id text PRIMARY KEY REFERENCES media ON DELETE CASCADE, data bytea NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value_enc text NOT NULL);
CREATE TABLE IF NOT EXISTS app_servers (host text PRIMARY KEY, client_id text NOT NULL, secret_enc text NOT NULL);
ALTER TABLE posts ADD COLUMN IF NOT EXISTS external_ref text, ADD COLUMN IF NOT EXISTS stats jsonb, ADD COLUMN IF NOT EXISTS stats_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS queue jsonb;
CREATE TABLE IF NOT EXISTS oauth_states (hash text PRIMARY KEY, purpose text NOT NULL, user_id text, verifier text NOT NULL, next text NOT NULL, expires_at timestamptz NOT NULL);
ALTER TABLE oauth_states ADD COLUMN IF NOT EXISTS server text;
ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_user_id_platform_key;
CREATE UNIQUE INDEX IF NOT EXISTS accounts_once ON accounts (user_id, platform, (COALESCE(external_id, '')));
CREATE TABLE IF NOT EXISTS saved (id text PRIMARY KEY, user_id text NOT NULL REFERENCES users ON DELETE CASCADE, kind text NOT NULL, name text NOT NULL, value jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS saved_mine ON saved (user_id, kind);
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS bridge_profiles (name text PRIMARY KEY, user_id text NOT NULL REFERENCES users ON DELETE CASCADE);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS insights jsonb, ADD COLUMN IF NOT EXISTS insights_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_tester boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS up_key_enc text;
ALTER TABLE bridge_profiles ADD COLUMN IF NOT EXISTS own boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS login_codes (hash text PRIMARY KEY, email text NOT NULL, code_hash text NOT NULL, next text NOT NULL, tries int NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL);
`;

const VERSION = createHash("sha256").update(SCHEMA).digest("hex");

async function open(): Promise<Db> {
  // START_DATABASE_URL is only a starter; a DATABASE_URL added later takes over.
  const url = process.env.DATABASE_URL || process.env.START_DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 5 });
    // Many copies of the server can start at once, so only one changes the tables, and only when needed.
    const known = await pool.query("SELECT version FROM schema_version").catch(() => ({ rows: [] as Row[] }));
    if (known.rows[0]?.version !== VERSION) await pool.query(`SELECT pg_advisory_xact_lock(47110815); ${SCHEMA}
      CREATE TABLE IF NOT EXISTS schema_version (one boolean PRIMARY KEY DEFAULT true, version text NOT NULL);
      INSERT INTO schema_version (version) VALUES ('${VERSION}') ON CONFLICT (one) DO UPDATE SET version = excluded.version;`);
    return pool as unknown as Db;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = `${DATA_DIR}/postgres`;
  mkdirSync(dir, { recursive: true });
  const db = await PGlite.create(dir);
  await db.exec(SCHEMA);
  return db as unknown as Db;
}

const store = globalThis as unknown as { __db?: Promise<Db> };
export async function q<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  store.__db ??= open().catch((e) => { store.__db = undefined; throw e; });
  return (await (await store.__db).query(sql, params)).rows as T[];
}

/** Returns true while the caller is still within the limit. */
export async function withinLimit(key: string, max: number, seconds: number) {
  const [r] = await q<{ count: number }>(
    `INSERT INTO rate_limits VALUES ($1, 1, now() + $2::int * interval '1 second')
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits.resets_at < now() THEN 1 ELSE rate_limits.count + 1 END,
       resets_at = CASE WHEN rate_limits.resets_at < now() THEN excluded.resets_at ELSE rate_limits.resets_at END
     RETURNING count`, [key, seconds]);
  return r.count <= max;
}
