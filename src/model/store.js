import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { nameKey, text, validate } from './model.js';

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

function transaction(db, begin, action) {
  db.exec(begin);
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function readPanels(db, id) {
  return db.prepare(`SELECT id, x, y, width, height, kind, app_ref, config_version, config
    FROM panels WHERE workspace_id=? ORDER BY y, x`).all(id)
    .map(p => ({ ...p, config: JSON.parse(p.config) }));
}

function migrate(db) {
  db.exec('ALTER TABLE panels RENAME TO panels_v1');
  db.exec(schema);
  db.exec(readFileSync(new URL('./migrate-v1.sql', import.meta.url), 'utf8'));
  // Validate every migrated placement before committing the schema change.
  for (const row of db.prepare('SELECT * FROM workspaces').all()) {
    validate({ ...row, panels: readPanels(db, row.id) });
  }
}

export class WorkspaceStore {
  #db;

  constructor(path) {
    const db = this.#db = new DatabaseSync(path, { enableForeignKeyConstraints: true });
    try {
      transaction(db, 'BEGIN IMMEDIATE', () => {
        const { user_version } = db.prepare('PRAGMA user_version').get();
        const { application_id } = db.prepare('PRAGMA application_id').get();
        if (user_version === 0 && application_id === 0 && !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()) {
          db.exec(schema);
        } else if (![1, 2].includes(user_version)) {
          throw new Error('Unsupported database version: ' + user_version);
        } else if (application_id !== 0x4c415954) {
          throw new Error('Unexpected SQLite application ID');
        } else if (user_version === 1) {
          migrate(db);
        }
      });
    } catch (error) {
      db.close();
      throw error;
    }
  }

  save(w) {
    validate(w);
    const db = this.#db;
    transaction(db, 'BEGIN IMMEDIATE', () => {
      db.prepare(`INSERT INTO workspaces
        (id, name, name_key, platform, display_id, mode, x, y, width, height, gap)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name, name_key=excluded.name_key,
          platform=excluded.platform, display_id=excluded.display_id, mode=excluded.mode,
          x=excluded.x, y=excluded.y, width=excluded.width, height=excluded.height, gap=excluded.gap`)
        .run(w.id, w.name.trim(), nameKey(w.name), w.platform, w.display_id, w.mode,
          w.x, w.y, w.width, w.height, w.gap);
      db.prepare('DELETE FROM panels WHERE workspace_id=?').run(w.id);
      const insert = db.prepare(`INSERT INTO panels
        (workspace_id, id, x, y, width, height, kind, app_ref, config_version, config)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const p of w.panels) {
        insert.run(w.id, p.id, p.x, p.y, p.width, p.height, p.kind,
          p.app_ref ?? null, p.config_version, JSON.stringify(p.config));
      }
    });
  }

  available() {
    try {
      this.#db.prepare('SELECT id FROM workspaces LIMIT 1').get();
      return true;
    } catch {
      return false;
    }
  }

  list() {
    return this.#db.prepare('SELECT id, name FROM workspaces ORDER BY name_key').all()
      .map(row => ({ ...row }));
  }

  get(name) {
    const db = this.#db;
    return transaction(db, 'BEGIN', () => {
      const row = db.prepare(`SELECT id, name, platform, display_id, mode, x, y, width, height, gap
        FROM workspaces WHERE name_key=?`).get(nameKey(name));
      if (!row) return undefined;
      const panels = readPanels(db, row.id);
      const workspace = { ...row, panels };
      validate(workspace);
      return workspace;
    });
  }

  delete(id) {
    return this.#db.prepare('DELETE FROM workspaces WHERE id=?').run(text(id)).changes === 1;
  }

  close() {
    this.#db.close();
  }
}
