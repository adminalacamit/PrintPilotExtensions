import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
const zipName = `printpilot-full-page-capture-v${pkg.version}.zip`;

execFileSync('zip', ['-r', `../${zipName}`, '.'], {
  cwd: resolve(process.cwd(), 'dist'),
  stdio: 'inherit',
});

console.log(`✓ Packaged ${zipName}`);
