import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';

/**
 * Packs the text recognition engine. Tesseract.js falls back to a CDN for its own code when no path is given. We always
 * give the packaged paths, and these fallback addresses are removed so that no remote code address is in the package.
 */
function packageTesseract(): Plugin {
  const withoutCdn = (code: string) =>
    code.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/(@tesseract\.js-data\/|tesseract\.js(-core)?@v)/g, '/missing/');
  const read = (path: string) => readFileSync(resolve(__dirname, 'node_modules', path));
  return {
    name: 'package-tesseract',
    transform(code, id) {
      return id.includes('tesseract.esm.min.js') ? { code: withoutCdn(code), map: null } : null;
    },
    generateBundle() {
      const emit = (fileName: string, source: string | Uint8Array) => this.emitFile({ type: 'asset', fileName, source });
      // Tesseract.js 7.0.0 joins the model data instead of the model names when models are handed over as bytes.
      const workerCode = read('tesseract.js/dist/worker.min.js').toString('utf8');
      const faulty = '"string"==typeof t?t:t.data})).join("+")';
      if (workerCode.split(faulty).length !== 2) throw new Error('Tesseract.js changed: review the model name fix.');
      emit('ocr/worker.min.js', withoutCdn(workerCode.replace(faulty, faulty.replace('t.data', 't.code')))
        .replace(/\n\/\/# sourceMappingURL=.*/, ''));
      emit('ocr/tesseract-core-simd-lstm.wasm.js', read('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'));
      // Unpacked, because Edge Add-ons rejects packages that contain a compressed file.
      emit('ocr/eng.traineddata', gunzipSync(read('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')));
      emit('ocr/LICENSE-tesseract.txt', read('tesseract.js/LICENSE.md'));
      emit('ocr/LICENSE-tesseract-core.txt', read('tesseract.js-core/LICENSE'));
      emit('ocr/LICENSE-worker.txt', read('tesseract.js/dist/worker.min.js.LICENSE.txt'));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [packageTesseract()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    minify: false,
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'src/popup/popup.html'),
        viewer: resolve(__dirname, 'src/viewer/viewer.html'),
        options: resolve(__dirname, 'src/options/options.html'),
        offscreen: resolve(__dirname, 'src/offscreen/offscreen.html'),
        'service-worker': resolve(__dirname, 'src/background/service-worker.ts'),
        'capture-content': resolve(__dirname, 'src/content/capture-content.ts'),
      },
      output: {
        entryFileNames: (chunk) => {
          if (chunk.name === 'service-worker') return 'background/service-worker.js';
          if (chunk.name === 'capture-content') return 'content/capture-content.js';
          return 'assets/[name].js';
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
