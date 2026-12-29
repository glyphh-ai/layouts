import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { reposition } from '../src/model/model.js';
import { WorkspaceStore } from '../src/model/store.js';

// Windows locks open SQLite files. Remove the suite directory only after
// all per-test hooks have closed their database connections.
const root = mkdtempSync(join(tmpdir(), 'layouts-'));
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));

function file() {
  return join(mkdtempSync(join(root, 'case-')), 'layouts.sqlite');
}

function store(t, path = ':memory:') {
  const db = new WorkspaceStore(path);
  t.after(() => db.close());
  return db;
}

function development(platform = 'darwin') {
  const mac = platform === 'darwin';
  return {
    id: 'dev', name: 'Development', platform, display_id: 'display-1',
    mode: mac ? 'full' : 'custom', x: -1200, y: -20, width: 1200, height: 800, gap: 8,
    panels: [
      { id: 'editor', x: 0, y: 0, width: 800, height: 800, kind: 'app',
        app_ref: mac ? 'com.microsoft.VSCode' : String.raw`C:\Apps\Code.exe`,
        config_version: 1, config: {} },
      { id: 'docs', x: 808, y: 0, width: 392, height: 396, kind: 'browser',
        app_ref: mac ? 'com.apple.Safari' : String.raw`C:\Program Files\Chrome\chrome.exe`,
        config_version: 1, config: { url: 'https://example.org/?a=1&b=2', tab_mode: mac ? 'current' : 'new' } },
      { id: 'shell', x: 808, y: 404, width: 392, height: 396, kind: 'terminal',
        app_ref: null, config_version: 1, config: { start_command: 'agent resume "saved session"' } },
    ],
  };
}

for (const platform of ['darwin', 'win32']) {
  test(platform + ' keeps complete settings across restart, including cleared command', t => {
    const path = file();
    const w = development(platform);
    const first = new WorkspaceStore(path);
    try {
      first.save(w);
    } finally {
      first.close();
    }
    const db = store(t, path);
    assert.deepEqual(db.get(' DEVELOPMENT '), w);
    delete w.panels[2].config.start_command;
    db.save(w);
    assert.equal(db.get(w.name).panels[2].config.start_command, undefined);
  });
}

test('independent workspaces, normalized names, rename, removal and cascade', t => {
  const path = file();
  const db = store(t, path);
  const w = development();
  assert.deepEqual(db.list(), []);
  db.save(w);
  const other = { ...development(), id: 'other', name: '  Café  ' };
  other.panels[2].config.start_command = "echo 'test'; --";
  db.save(other);
  assert.deepEqual(db.list(), [{ id: 'other', name: 'Café' }, { id: 'dev', name: w.name }]);
  assert.throws(() => db.save({ ...w, name: 'CAFE\u0301' }), /UNIQUE/);
  assert.deepEqual(db.get(w.name), w);
  db.save({ ...other, name: "Dev's tools", panels: [other.panels[2]] });
  assert.equal(db.get('Café'), undefined);
  assert.deepEqual(db.get("Dev's tools").panels, [other.panels[2]]);
  assert.equal(db.delete('other'), true);
  assert.equal(db.delete('other'), false);
  const inspect = new DatabaseSync(path);
  try {
    assert.equal(inspect.prepare('SELECT count(*) AS n FROM panels').get().n, 3);
    assert.deepEqual(inspect.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(inspect.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  } finally {
    inspect.close();
  }
});

test('atomic swap, cancellation, unequal size move, and persistence', t => {
  const db = store(t);
  const w = development();
  const preview = reposition(w, [{ id: 'docs', x: 808, y: 404 }, { id: 'shell', x: 808, y: 0 }]);
  assert.deepEqual(w, development());
  db.save(preview);
  assert.deepEqual(db.get(w.name).panels, [w.panels[0], { ...w.panels[2], y: 0 }, { ...w.panels[1], y: 404 }]);
  const moved = reposition(w, [
    { id: 'editor', x: 400, y: 0 }, { id: 'shell', x: 0, y: 404 }, { id: 'docs', x: 0, y: 0 },
  ]);
  db.save(moved);
  assert.deepEqual(db.get(w.name), { ...w, panels: [
    { ...w.panels[1], x: 0 }, { ...w.panels[0], x: 400 }, { ...w.panels[2], x: 0 },
  ] });
  assert.throws(() => reposition(w, [{ id: 'unknown' }]), /Unknown/);
  assert.throws(() => reposition(w, [{ id: 'docs', x: 808, y: 404 }]), /gap/);
  assert.deepEqual(w, development());
});

test('accepts exact gaps in both directions and rejects a single missing pixel', t => {
  const db = store(t);
  const w = development();
  w.panels.reverse();
  db.save(w);
  assert.deepEqual(db.get(w.name), development());
  for (const patch of [{ x: 807 }, { y: 403 }, { x: 809 }, { y: 405 }]) {
    assert.throws(() => reposition(w, [{ ...w.panels[0], ...patch }]), /gap|Outside/);
  }
});

for (const [field, value] of Object.entries({
  id: '', name: '  ', platform: 'linux', display_id: 1, mode: 'fit', x: -2147483649,
  y: 0.5, width: 0, height: 2147483648, gap: 0, panels: [],
})) {
  test('invalid workspace ' + field, t => {
    const db = store(t);
    assert.throws(() => db.save({ ...development(), [field]: value }));
    assert.deepEqual(db.list(), []);
  });
}

for (const [index, patch] of [
  [0, { x: -1 }], [0, { width: -1 }], [0, { height: NaN }], [0, { app_ref: null }],
  [0, { kind: 'builtin' }], [0, { start_command: 'ignored?' }], [0, { id: 3 }],
  [1, { url: 'file:///tmp' }], [1, { url: 'bad url' }], [1, { url: null }],
  [1, { tab_mode: null }], [1, { tab_mode: 'other' }], [1, { app_ref: '  ' }],
  [1, { start_command: 'ignored?' }], [2, { start_command: 'abc\0xyz' }],
  [2, { app_ref: 'custom' }], [2, { id: 'editor' }], [2, { tab_mode: 'current' }],
]) {
  test('invalid panel ' + index + ' ' + JSON.stringify(patch) + ' preserves saved rows', t => {
    const db = store(t);
    const w = development();
    db.save(w);
    w.name = 'Changed';
    const panel = w.panels[index];
    const setting = ['url', 'tab_mode', 'start_command'].includes(Object.keys(patch)[0]);
    Object.assign(setting ? panel.config : panel, patch);
    assert.throws(() => db.save(w));
    assert.deepEqual(db.get('Development'), development());
    assert.equal(db.get('Changed'), undefined);
  });
}

test('reads reject externally damaged geometry', t => {
  const path = file();
  const db = store(t, path);
  db.save(development());
  const external = new DatabaseSync(path);
  external.exec('UPDATE workspaces SET width=1');
  external.close();
  assert.throws(() => db.get('Development'), /Outside/);
});

for (const version of [0, 1, 2, 3]) {
  test('refuses unrelated or unsupported database v' + version, t => {
    const path = file();
    const external = new DatabaseSync(path);
    external.exec('CREATE TABLE unrelated (a TEXT); PRAGMA user_version=' + version);
    external.close();
    assert.throws(() => new WorkspaceStore(path), /Unsupported|Unexpected SQLite/);
    const check = new DatabaseSync(path);
    assert.equal(check.prepare('SELECT name FROM sqlite_schema').get().name, 'unrelated');
    check.close();
  });
}

test('failed workspace shrink leaves the previous extents intact', t => {
  const db = store(t);
  const w = development();
  db.save(w);
  assert.throws(() => db.save({ ...w, height: 799 }), /Outside/);
  assert.deepEqual(db.get(w.name), w);
});

test('two saved custom sizes keep separate bounds and gaps across connections', t => {
  const path = file();
  const db = store(t, path);
  const a = development('win32');
  const b = { ...a, id: 'b', name: 'Compact', x: 100, y: 40, width: 800, height: 800,
    gap: 4, panels: [a.panels[0]] };
  db.save(a);
  db.save(b);
  const reader = store(t, path);
  assert.deepEqual(reader.get(a.name), a);
  assert.deepEqual(reader.get(b.name), b);
});

test('v2 schema exposes the reviewed columns and enforces foreign keys and types', t => {
  const path = file();
  const db = store(t, path);
  db.save(development());
  const inspect = new DatabaseSync(path, { enableForeignKeyConstraints: true });
  try {
    assert.equal(inspect.prepare('PRAGMA user_version').get().user_version, 2);
    assert.equal(inspect.prepare('PRAGMA application_id').get().application_id, 0x4c415954);
    const columns = table => inspect.prepare('SELECT name FROM pragma_table_info(?) ORDER BY cid')
      .all(table).map(r => r.name).join(' ');
    assert.equal(columns('workspaces'), 'id name name_key platform display_id mode x y width height gap');
    assert.equal(columns('panels'), 'workspace_id id x y width height kind app_ref config_version config');
    assert.throws(() => inspect.exec("UPDATE panels SET workspace_id='missing'"), /FOREIGN KEY/);
    assert.throws(() => inspect.exec('UPDATE panels SET width=0'), /CHECK/);
    assert.throws(() => inspect.exec('UPDATE panels SET height=0.5'), /INTEGER/);
    assert.throws(() => inspect.exec('UPDATE workspaces SET gap=0'), /CHECK/);
  } finally {
    inspect.close();
  }
});

for (const [platform, ref] of [
  ['darwin', '/Applications/Visual Studio Code.app'],
  ['darwin', "/Users/Zoë/Applications/Editor's Tools.app"],
  ['darwin', 'org.example.Editor-2'],
  ['win32', String.raw`D:\Program Files\Zoë\Code.EXE`],
  ['win32', 'C:/Apps/Editor.exe'],
]) {
  test('single application reference survives restart: ' + ref, t => {
    const path = file();
    const w = development(platform);
    w.panels[0].app_ref = ref;
    const db = new WorkspaceStore(path);
    try {
      db.save(w);
    } finally {
      db.close();
    }
    assert.deepEqual(store(t, path).get(w.name), w);
  });
}

for (const [platform, refs] of [
  ['darwin', ['Applications/X.app', '/../X.app', '/./X.app', '/Applications/X', '/Applications/../X.app', 'C:/App.exe', 'bad id', 'file:///X.app']],
  ['win32', ['X.exe', 'C:Tool.exe', '/Apps/X.app', 'com.example.app', 'C:/../X.exe', 'C:/X.exe -a', 'C:/X.bat', 'C:/foo*/X.exe']],
]) {
  test(platform + ' rejects malformed or foreign paths', t => {
    const db = store(t);
    const w = development(platform);
    for (const ref of refs) {
      w.panels[0].app_ref = ref;
      assert.throws(() => db.save(w), /app_ref/, ref);
    }
  });
}

test('rejects unversioned, ambiguous, inherited and non-JSON settings', t => {
  const db = store(t);
  for (const patch of [
    { config: undefined }, { config: null }, { config: [] }, { config: '{}' },
    { config: Object.create({ url: 'https://bad.example' }) },
    { config: { get start_command() { return 'bad'; } } },
    { config: Object.defineProperty({}, 'start_command', { value: 'hidden' }) },
    { config: { start_command: undefined } }, { config: { start_command: null } },
    { config: { start_command: 17 } }, { config: { version: 1 } },
    { config: JSON.parse('{"__proto__":{}}') }, { config: { app_ref: 'x' } },
    { config_version: '1' }, { config_version: 2 }, { config_version: undefined },
    { config: { x: 3 } }, { start_command: 'legacy' }, { kind: 'constructor' },
  ]) {
    const w = development();
    Object.assign(w.panels[2], patch);
    assert.throws(() => db.save(w), TypeError);
  }
  assert.deepEqual(db.list(), []);
});

test('rejects alternate identity fields and incomplete browser configuration', t => {
  const db = store(t);
  for (const patch of [
    { app_path: '/Applications/Other.app' }, { url: 'https://alternate.example' },
    { config: { app_path: '/Applications/Other.app' } },
    { config: { tab_mode: 'new' } }, { config: { url: 'https://example.org' } },
    { config: { tab_mode: 'current', url: 42 } }, { config_version: 0 },
  ]) {
    const w = development();
    Object.assign(w.panels[1], patch);
    assert.throws(() => db.save(w), TypeError);
  }
  const w = development();
  w.panels[0].config.app_ref = w.panels[0].app_ref;
  assert.throws(() => db.save(w), TypeError);
});

test('two placements of the same browser and shared input objects remain independent', t => {
  const db = store(t);
  const w = development();
  const browser = w.panels[1];
  w.panels[2] = { ...browser, id: 'second', y: 404 };
  db.save(w);
  db.save({ ...w, id: 'copy', name: 'Copy' });
  const edit = db.get('Copy');
  edit.panels[1].config.url = 'https://example.net';
  edit.panels[1].app_ref = '/Applications/Other Browser.app';
  assert.deepEqual(edit.panels[2].config, browser.config);
  assert.deepEqual(db.get('Copy').panels, w.panels);
  db.save(edit);
  assert.deepEqual(db.get('Copy'), edit);
  assert.deepEqual(db.get(w.name), w);
});

function legacy(path, workspaces) {
  const db = new DatabaseSync(path);
  try {
    db.exec(readFileSync(new URL('./fixtures/v1.sql', import.meta.url), 'utf8'));
    for (const w of workspaces) {
      db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(w.id, w.name, w.name.toLowerCase(), w.platform, w.display_id, w.mode, w.x, w.y, w.width, w.height, w.gap);
      for (const p of w.panels) {
        db.prepare('INSERT INTO panels VALUES (?,?,?,?,?,?,?,?,?,?,?)')
          .run(w.id, p.id, p.x, p.y, p.width, p.height, p.kind, p.app_ref,
            p.config.url ?? null, p.config.tab_mode ?? null, p.config.start_command ?? null);
      }
    }
  } finally {
    db.close();
  }
}

test('v1 upgrades both platforms, escaped commands and absent commands exactly once', t => {
  const path = file();
  const mac = development();
  const win = { ...development('win32'), name: 'Windows', id: 'win' };
  win.panels[2].config = {};
  legacy(path, [mac, win]);
  const db = new WorkspaceStore(path);
  try {
    assert.deepEqual(db.get(mac.name), mac);
    assert.deepEqual(db.get(win.name), win);
    win.panels[2].config.start_command = 'resume "session 2"';
    db.save(win);
  } finally {
    db.close();
  }
  assert.deepEqual(store(t, path).get(win.name), win);
});

test('one invalid legacy placement rolls back the whole migration', t => {
  const path = file();
  const bad = { ...development(), name: 'Other', id: 'other' };
  bad.panels[1].config.url = 'file:///bad';
  legacy(path, [development(), bad]);
  assert.throws(() => new WorkspaceStore(path), /HTTP/);
  const check = new DatabaseSync(path);
  try {
    assert.equal(check.prepare('PRAGMA user_version').get().user_version, 1);
    assert.equal(check.prepare('SELECT COUNT(*) AS n FROM panels').get().n, 6);
    assert.equal(check.prepare("SELECT url FROM panels WHERE workspace_id='other' AND id='docs'").get().url, 'file:///bad');
  } finally {
    check.close();
  }
});

test('SQL guards JSON shape and version, store validates externally edited keys on read', t => {
  const path = file();
  const db = store(t, path);
  db.save(development());
  const sql = new DatabaseSync(path);
  try {
    const update = sql.prepare("UPDATE panels SET config=? WHERE kind='browser'");
    for (const config of ['{', '[]', 'null', '{}', '{"url":"x"}', '{"url":"x","tab_mode":"invalid"}']) {
      assert.throws(() => update.run(config));
    }
    assert.throws(() => sql.exec('UPDATE panels SET config_version=2'), /CHECK/);
    update.run('{"url":"https://example.org","tab_mode":"new","extra":true}');
    assert.throws(() => db.get('Development'), /Unexpected configuration/);
  } finally {
    sql.close();
  }
});

test('editing and swapping a browser placement preserves its sibling after restart', t => {
  const path = file();
  const w = development();
  w.panels[2] = { ...w.panels[2], kind: 'browser', app_ref: w.panels[1].app_ref,
    config: { url: 'https://mail.example.org', tab_mode: 'new' } };
  const db = new WorkspaceStore(path);
  try {
    db.save(w);
    const edit = reposition(db.get(w.name), [{ id: 'docs', x: 808, y: 404 }, { id: 'shell', x: 808, y: 0 }]);
    edit.panels[1].config.url = 'https://docs.example.org';
    db.save(edit);
    edit.panels[1].config_version = 99;
    assert.throws(() => db.save(edit), /config_version/);
  } finally {
    db.close();
  }
  assert.deepEqual(store(t, path).get(w.name).panels, [
    w.panels[0], { ...w.panels[2], y: 0 },
    { ...w.panels[1], y: 404, config: { url: 'https://docs.example.org', tab_mode: 'current' } },
  ]);
});
