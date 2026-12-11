import { readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { unzipSync, zipSync } from 'fflate';

const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
const zipName = `printpilot-full-page-capture-v${pkg.version}.zip`;
const distDir = resolve(process.cwd(), 'dist');
const outZip = resolve(process.cwd(), zipName);

const files = Object.fromEntries(
  readdirSync(distDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = resolve(entry.parentPath, entry.name);
      const name = relative(distDir, path).split(sep).join('/');
      return [name, readFileSync(path)];
    }),
);
const archive = zipSync(files);
const entries = unzipSync(archive);
for (const [name, bytes] of Object.entries(files)) {
  if (!entries[name] || !bytes.equals(entries[name])) {
    throw new Error(`ZIP entry is missing or differs from the build: ${name}`);
  }
}
const manifest = JSON.parse(new TextDecoder().decode(entries['manifest.json']));
const manifestPaths = [
  manifest.background?.service_worker,
  manifest.action?.default_popup,
  manifest.options_ui?.page,
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {}),
].filter(Boolean);
for (const path of manifestPaths) {
  if (!entries[path]) throw new Error(`Manifest path is missing in ZIP: ${path}`);
}

const tempZip = `${outZip}.${process.pid}.tmp`;
try {
  writeFileSync(tempZip, archive);
  renameSync(tempZip, outZip);
} finally {
  rmSync(tempZip, { force: true });
}

console.log(`✓ Packaged and verified ${zipName}`);
