import assert from 'node:assert/strict';
import { execFileSync, execFile } from 'node:child_process';
import { mkdtempSync, realpathSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { _electron } from 'playwright-core';

const contents = resolve('dist/Layouts-darwin-' + process.arch, 'Layouts.app/Contents');
const executablePath = join(contents, 'MacOS/Layouts');
const icon = execFileSync('plutil', ['-extract', 'CFBundleIconFile', 'raw', join(contents, 'Info.plist')], { encoding: 'utf8' }).trim();
assert.deepEqual(readFileSync(join(contents, 'Resources', icon)), readFileSync('dist/Layouts.icns'));
const root = mkdtempSync(join(realpathSync(tmpdir()), 'layouts-smoke-'));
const args = ['--user-data-dir=' + root];
const dbFile = join(root, 'layouts.sqlite');
async function run(first) {
  const client = await _electron.launch({ executablePath, args, timeout: 15000 });
  const child = client.process();
  try {
    const info = await client.evaluate(({ app, BrowserWindow }) => [
      app.isPackaged, app.name, app.getPath('userData'), BrowserWindow.getAllWindows().length,
    ]);
    console.log('Startup', info);
    assert.deepEqual(info, [true, 'Layouts', root, 0]);
    const open = () => client.evaluate(({ Menu }) =>
      Menu.getApplicationMenu().getMenuItemById('configure').click());
    if (first) {
      await promisify(execFile)(executablePath, args, { timeout: 10000 });
      assert.equal(client.windows().length, 0);
      console.log('Second launch exited without opening a window');
    }
    for (let i = 0; i < (first ? 2 : 1); i++) {
      const ready = client.waitForEvent('window', { timeout: 8000 });
      if (i === 0) await open();
      else await client.evaluate(({ app }) => { app.emit('activate'); });
      const win = await ready;
      await win.getByText('Local storage ready').waitFor({ timeout: 8000 });
      assert.equal(await win.evaluate(() => typeof window.require), 'undefined');
      await open();
      assert.equal(client.windows().length, 1);
      await win.screenshot({ path: 'dist/configuration.png' });
      await win.close();
      assert.equal(await client.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 0);
      console.log('Opened, focused and closed configuration. Controller remains available.');
    }
  } finally {
    await client.close();
  }
  assert.equal(child.exitCode, 0);
}
try {
  await run(true);
  const db = new DatabaseSync(dbFile, { open: true, readOnly: true });
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 2);
  db.close();
  await run(false);
  console.log('Packaged launch, local storage, quit and restart passed.');
} finally {
  rmSync(root, { recursive: true, force: true });
}
