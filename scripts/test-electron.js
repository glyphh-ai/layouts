import { spawnSync } from 'node:child_process';
import electron from 'electron';

// Run the same suite with Electron's bundled Node, without opening windows.
const result = spawnSync(electron, ['--test', 'test/*.test.js'], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
