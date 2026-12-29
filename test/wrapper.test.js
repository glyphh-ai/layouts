import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as tick } from 'node:timers/promises';
import { DatabaseSync } from 'node:sqlite';
import { WorkspaceStore } from '../src/model/store.js';
import { start } from '../src/shell/controller.js';

const require = createRequire(import.meta.url);
const channel = 'layouts:storage-status';

function runtime(t) {
  const root = mkdtempSync(join(tmpdir(), 'layouts-app-'));
  const path = join(root, 'layouts.sqlite');
  const windows = [];
  const errors = [];
  const handlers = new Map();
  const app = Object.assign(new EventEmitter(), {
    requestSingleInstanceLock: () => true,
    whenReady: async () => {},
    getPath(key) { assert.equal(key, 'userData'); return root; },
    quit() { this.quitting = true; this.emit('will-quit'); },
    dock: { setMenu(menu) { this.menu = menu; } },
  });
  t.after(() => {
    app.quit();
    rmSync(root, { recursive: true, force: true });
  });
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.webContents = Object.assign(new EventEmitter(), {
        setWindowOpenHandler(fn) { this.open = fn; },
        mainFrame: {},
      });
      this.loading = Promise.withResolvers();
      windows.push(this);
    }
    loadURL(url) {
      this.webContents.mainFrame.url = url;
      return this.loading.promise;
    }
    show() { this.visible = true; }
    isMinimized() { return this.minimized; }
    restore() { this.minimized = false; }
    focus() { this.focused = true; }
    destroy() { this.emit('closed'); }
  }
  const Menu = {
    buildFromTemplate: items => items,
    setApplicationMenu(menu) { this.menu = menu; },
  };
  const ipcMain = {
    handle: (name, fn) => handlers.set(name, fn),
    removeHandler: name => handlers.delete(name),
  };
  const dialog = { showErrorBox: (...args) => errors.push(args) };
  return { app, BrowserWindow, Menu, ipcMain, dialog, path, windows, errors, handlers };
}

function loadWithElectron(t, entry, electron) {
  const key = require.resolve('electron');
  const previous = require.cache[key];
  require.cache[key] = { loaded: true, exports: electron };
  t.after(() => {
    delete require.cache[require.resolve(entry)];
    if (previous) require.cache[key] = previous;
    else delete require.cache[key];
  });
  require(entry);
}

test('main entry starts in background, focuses one window, closes and quits', async t => {
  const r = runtime(t);
  loadWithElectron(t, '../src/main.cjs', r);
  await tick();
  assert.equal(r.windows.length, 0);
  const menu = r.Menu.menu[0].submenu;
  assert.equal(menu.at(-1).role, 'quit');
  menu[0].click();
  const w = r.windows[0];
  assert.equal(w.options.show, false);
  const prefs = w.options.webPreferences;
  assert.ok(prefs.sandbox && prefs.contextIsolation && !prefs.nodeIntegration);
  assert.match(w.webContents.mainFrame.url, /configuration\.html$/);
  w.loading.resolve();
  await tick();
  assert.equal(w.visible, true);
  r.app.emit('activate');
  assert.equal(w.focused, true);
  w.minimized = true;
  r.app.dock.menu[0].click();
  assert.equal(w.minimized, false);
  assert.equal(r.windows.length, 1);
  w.destroy();
  r.app.emit('window-all-closed');
  assert.ok(!r.app.quitting);
  r.app.emit('activate');
  assert.equal(r.windows.length, 2);
  assert.equal(r.handlers.size, 1);
  r.app.quit();
  assert.equal(r.handlers.size, 0);
  const reopened = new WorkspaceStore(r.path);
  assert.ok(reopened.available());
  reopened.close();
  assert.equal(reopened.available(), false);
});

test('a second process quits before storage or menu initialization', async t => {
  const r = runtime(t);
  r.app.requestSingleInstanceLock = () => false;
  await start(r, WorkspaceStore);
  assert.equal(r.app.quitting, true);
  assert.equal(r.Menu.menu, undefined);
  assert.equal(r.handlers.size, 0);
});

test('a blocked storage location causes a clean exit without replacing data', async t => {
  const r = runtime(t);
  writeFileSync(r.path, 'unrelated data');
  await start(r, WorkspaceStore);
  assert.match(r.errors[0][0], /local storage/);
  assert.equal(r.app.quitting, true);
  assert.equal(readFileSync(r.path, 'utf8'), 'unrelated data');
});

test('a missing parent directory never starts a degraded controller', async t => {
  const r = runtime(t);
  r.app.getPath = () => join(r.path, 'missing');
  await start(r, WorkspaceStore);
  assert.equal(r.errors.length, 1);
  assert.equal(r.app.quitting, true);
  assert.equal(r.handlers.size, 0);
});

test('a failed v1 migration keeps v1 and shows a startup error', async t => {
  const r = runtime(t);
  const db = new DatabaseSync(r.path);
  db.exec('PRAGMA application_id=0x4c415954; PRAGMA user_version=1');
  db.close();
  await start(r, WorkspaceStore);
  assert.equal(r.app.quitting, true);
  assert.equal(r.errors.length, 1);
  const check = new DatabaseSync(r.path);
  assert.equal(check.prepare('PRAGMA user_version').get().user_version, 1);
  check.close();
});

test('only the active local top frame can read status without arguments', async t => {
  const r = runtime(t);
  await start(r, WorkspaceStore);
  const request = r.handlers.get(channel);
  assert.throws(() => request({}), /Invalid/);
  r.app.emit('activate');
  const sender = r.windows[0].webContents;
  const event = { sender, senderFrame: sender.mainFrame };
  assert.equal(request(event), true);
  assert.throws(() => request(event, {}), /Invalid/);
  assert.throws(() => request({ ...event, sender: {} }), /Invalid/);
  assert.throws(() => request({ sender }), /Invalid/);
  assert.throws(() => request({ sender, senderFrame: { ...sender.mainFrame } }), /Invalid/);
  sender.mainFrame.url = 'https://example.org';
  assert.throws(() => request(event), /Invalid/);
  assert.deepEqual(sender.open(), { action: 'deny' });
  let blocked = false;
  sender.emit('will-navigate', { preventDefault() { blocked = true; } });
  assert.ok(blocked);
  r.windows[0].destroy();
  assert.throws(() => request(event), /Invalid/);
});

test('late window loads cannot reopen a closed window or destroy its replacement', async t => {
  const r = runtime(t);
  await start(r, WorkspaceStore);
  for (const outcome of ['resolve', 'reject']) {
    r.app.emit('activate');
    const w = r.windows.at(-1);
    w.destroy();
    w.loading[outcome]();
    r.app.emit('activate');
    await tick();
    assert.ok(!w.visible);
    assert.equal(r.errors.length, 0);
    r.windows.at(-1).destroy();
  }
  r.app.emit('activate');
  r.windows.at(-1).loading.reject();
  await tick();
  assert.equal(r.errors.length, 1);
  const count = r.windows.length;
  r.app.emit('activate');
  assert.equal(r.windows.length, count + 1);
});

for (const [value, message] of [
  [true, 'Local storage ready'], [false, 'Local storage unavailable'], [null, 'Unable to check local storage'],
]) {
  test('sandbox preload reports ' + message, async t => {
    const status = {};
    let load;
    globalThis.window = { addEventListener(event, fn) { assert.equal(event, 'DOMContentLoaded'); load = fn; } };
    globalThis.document = { getElementById(id) { assert.equal(id, 'status'); return status; } };
    t.after(() => { delete globalThis.window; delete globalThis.document; });
    loadWithElectron(t, '../src/shell/preload.cjs', {
      ipcRenderer: { async invoke(name) {
        assert.equal(name, channel);
        if (value === null) throw new Error('closed');
        return value;
      } },
    });
    await load();
    assert.equal(status.textContent, message);
  });
}
