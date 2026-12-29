import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const icons = resolve('dist/Layouts.iconset');
const icon = resolve('dist/Layouts.icns');
mkdirSync(icons, { recursive: true });
for (const size of [16, 32, 128, 256, 512]) {
  for (const scale of [1, 2]) {
    const pixels = String(size * scale);
    const output = icons + '/icon_' + size + 'x' + size + (scale === 2 ? '@2x' : '') + '.png';
    execFileSync('sips', ['-z', pixels, pixels, 'src/brand/glyphh.png', '--out', output]);
  }
}
execFileSync('iconutil', ['-c', 'icns', icons, '-o', icon]);

const [folder] = await packager({
  dir: '.', out: 'dist', platform: 'darwin', arch: process.arch, overwrite: true,
  name: 'Layouts', appBundleId: 'ai.glyphh.layouts', icon,
  ignore: /^\/(?!src(?:\/|$)|package\.json$)/,
  prune: false,
});
const bundle = folder + '/Layouts.app';
// Local review build only. No distribution identity or notarization.
execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle]);
execFileSync('codesign', ['--verify', '--deep', '--strict', bundle]);
console.log(bundle);
