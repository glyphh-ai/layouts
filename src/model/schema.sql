CREATE TABLE IF NOT EXISTS workspaces (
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
  config_version INTEGER NOT NULL CHECK (config_version = 1),
  config TEXT NOT NULL CHECK (json_valid(config) AND json_type(config) = 'object'),
  PRIMARY KEY (workspace_id, id),
  CHECK (CASE kind
    WHEN 'app' THEN app_ref IS NOT NULL AND config = '{}'
    WHEN 'browser' THEN app_ref IS NOT NULL
      AND json_type(config, '$.url') IS 'text'
      AND coalesce(json_extract(config, '$.tab_mode') IN ('new', 'current'), 0)
      AND json_type(config, '$.start_command') IS NULL
    WHEN 'terminal' THEN app_ref IS NULL
      AND json_type(config, '$.url') IS NULL AND json_type(config, '$.tab_mode') IS NULL
      AND coalesce(json_type(config, '$.start_command'), 'text') = 'text'
  END)
) STRICT;

PRAGMA application_id = 0x4c415954; -- LAYT
PRAGMA user_version = 2;
