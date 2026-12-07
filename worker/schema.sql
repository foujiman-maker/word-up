-- Word Up leaderboard (Cloudflare D1 / SQLite). Apply with:
--   npx wrangler d1 execute wordup --remote --file=worker/schema.sql
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  device TEXT NOT NULL,
  week TEXT NOT NULL,
  state TEXT NOT NULL,            -- JSON: step, hearts, used, times, current question (with its answer)
  over INTEGER NOT NULL DEFAULT 0,
  flagged INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS runs_device ON runs(device, over);
CREATE INDEX IF NOT EXISTS runs_created ON runs(created_at);

CREATE TABLE IF NOT EXISTS devices (
  device TEXT PRIMARY KEY,
  name_key TEXT,
  renamed_at INTEGER,
  best INTEGER NOT NULL DEFAULT 0,   -- all-time ranked best
  banned INTEGER NOT NULL DEFAULT 0,
  active_run TEXT                    -- unused (kept so old databases match)
);

CREATE TABLE IF NOT EXISTS names (
  name_key TEXT PRIMARY KEY,         -- lower case, no spaces/_/-
  display TEXT NOT NULL,
  device TEXT,
  last_used INTEGER NOT NULL,
  banned INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS scores (
  week TEXT NOT NULL,                -- Monday (Bangkok) as YYYY-MM-DD
  device TEXT NOT NULL,
  best INTEGER NOT NULL,
  reached_at INTEGER NOT NULL,
  climber TEXT,
  flagged INTEGER NOT NULL DEFAULT 0,
  run_id TEXT,
  PRIMARY KEY (week, device)
);
CREATE INDEX IF NOT EXISTS scores_rank ON scores(week, best DESC, reached_at ASC);

CREATE TABLE IF NOT EXISTS rate (
  key TEXT NOT NULL,
  hour INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (key, hour)
);
