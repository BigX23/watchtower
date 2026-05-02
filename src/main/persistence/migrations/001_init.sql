-- Ops Deck v1 — initial schema.
-- Layout YAML is stored on disk (see design doc §7.1); SQLite holds metadata only.

CREATE TABLE IF NOT EXISTS systems (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  hostname TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 22,
  username TEXT NOT NULL,
  auth_kind TEXT NOT NULL CHECK (auth_kind IN ('agent', 'keyfile', 'password')),
  auth_keyfile_path TEXT,
  jump_host_id TEXT REFERENCES systems(id) ON DELETE SET NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_systems_display_name ON systems(display_name);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  color TEXT,
  created_at TEXT NOT NULL,
  last_opened_at TEXT
);

CREATE TABLE IF NOT EXISTS shelf_items (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  local_filename TEXT NOT NULL,
  source_host TEXT,
  source_path TEXT,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recent_connections (
  system_id TEXT NOT NULL REFERENCES systems(id) ON DELETE CASCADE,
  connected_at TEXT NOT NULL,
  PRIMARY KEY (system_id, connected_at)
);

CREATE TABLE IF NOT EXISTS command_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  system_id TEXT NOT NULL REFERENCES systems(id) ON DELETE CASCADE,
  command TEXT NOT NULL,
  ran_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_command_history_system ON command_history(system_id, ran_at);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
