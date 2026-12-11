import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
const zipName = `printpilot-full-page-capture-v${pkg.version}.zip`;
const distDir = resolve(process.cwd(), 'dist');
const outZip = resolve(process.cwd(), zipName);

if (existsSync(outZip)) {
  rmSync(outZip, { force: true });
}

if (process.platform === 'win32') {
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${distDir}\\*' -DestinationPath '${outZip}' -Force`,
    ],
    { stdio: 'inherit' },
  );
} else {
  execFileSync('zip', ['-r', outZip, '.'], {
    cwd: distDir,
    stdio: 'inherit',
  });
}

console.log(`✓ Packaged ${zipName}`);
