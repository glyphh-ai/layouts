CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('darwin', 'win32')),
  display_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('full', 'custom')),
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  gap INTEGER NOT NULL CHECK (gap > 0)
) STRICT;

CREATE TABLE panels (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  x INTEGER NOT NULL CHECK (x >= 0),
  y INTEGER NOT NULL CHECK (y >= 0),
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  kind TEXT NOT NULL CHECK (kind IN ('app', 'browser', 'terminal')),
  app_ref TEXT,
  url TEXT,
  tab_mode TEXT,
  start_command TEXT,
  PRIMARY KEY (workspace_id, id),
  CHECK (
    (kind = 'app' AND app_ref IS NOT NULL AND url IS NULL
      AND tab_mode IS NULL AND start_command IS NULL)
    OR (kind = 'browser' AND app_ref IS NOT NULL AND url IS NOT NULL
      AND tab_mode IS NOT NULL AND tab_mode IN ('current', 'new') AND start_command IS NULL)
    OR (kind = 'terminal' AND app_ref IS NULL AND url IS NULL AND tab_mode IS NULL)
  )
) STRICT;

PRAGMA application_id = 0x4c415954; -- LAYT
PRAGMA user_version = 1;
