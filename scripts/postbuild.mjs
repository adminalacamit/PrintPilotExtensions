import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
  'ocr/worker.min.js',
  'ocr/tesseract-core-simd-lstm.wasm.js',
  'ocr/eng.traineddata',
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

// Edge Add-ons rejects packages that contain a gzip or ZIP file.
for (const entry of readdirSync(distDir, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const start = readFileSync(resolve(entry.parentPath, entry.name)).subarray(0, 2).toString('latin1');
  if (start === '\x1f\x8b' || start === 'PK') throw new Error(`Compressed file in the package: ${entry.name}`);
}

// The stores reject packages that can load code from elsewhere. Only the address of the language data may stay.
for (const entry of readdirSync(distDir, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
  const code = readFileSync(resolve(entry.parentPath, entry.name), 'utf8');
  const cdn = code.match(/https:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\/(?!npm\/@tesseract\.js-data\/\$\{model\}@)[^\s'"`]*/);
  if (cdn) throw new Error(`Remote address in ${entry.name}: ${cdn[0]}`);
}

console.log('✓ Post-build validation passed: all MV3 assets verified.');
