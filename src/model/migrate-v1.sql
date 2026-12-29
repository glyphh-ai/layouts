INSERT INTO panels (workspace_id, id, x, y, width, height, kind, app_ref, config_version, config)
SELECT workspace_id, id, x, y, width, height, kind, app_ref, 1,
  CASE
    WHEN kind = 'browser' THEN json_object('url', url, 'tab_mode', tab_mode)
    WHEN kind = 'terminal' AND start_command IS NOT NULL THEN json_object('start_command', start_command)
    ELSE '{}'
  END
FROM panels_v1;
DROP TABLE panels_v1;
