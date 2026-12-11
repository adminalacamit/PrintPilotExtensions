import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const distDir = resolve(process.cwd(), 'dist');
const manifestPath = resolve(distDir, 'manifest.json');

if (!existsSync(manifestPath)) {
  throw new Error('Missing dist/manifest.json after Vite build.');
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

const requiredFiles = [
  manifest.action?.default_popup,
  manifest.background?.service_worker,
  manifest.options_ui?.page,
  'content/capture-content.js',
  'src/viewer/viewer.html',
  'src/offscreen/offscreen.html',
  ...Object.values(manifest.icons ?? {}),
].filter(Boolean);

for (const rel of requiredFiles) {
  const full = resolve(distDir, rel);
  if (!existsSync(full)) {
    throw new Error(`Missing required build output: ${rel}`);
  }
}

const contentScript = readFileSync(resolve(distDir, 'content/capture-content.js'), 'utf8');
if (/^\s*import\s+/m.test(contentScript) || /^\s*export\s+/m.test(contentScript)) {
  throw new Error(
    'content/capture-content.js must be a self-contained classic script with no ES import/export statements.',
  );
}

console.log('✓ Post-build validation passed: all MV3 assets verified.');
