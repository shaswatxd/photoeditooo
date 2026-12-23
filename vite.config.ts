import type { Plugin } from 'vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { seoFiles } from './src/seo/toolPages.ts';
import { buildId, precacheList, renderServiceWorker } from './src/pwa/precache.ts';
import { librawNoEval } from './scripts/librawNoEval.mjs';

/**
 * `vite dev` does not run edge functions, so the same-origin image relay is
 * mounted here. "Open from URL" then behaves locally exactly as in production.
 */
const devImageRelay = (): Plugin => ({
  name: 'photoeditooo-dev-image-relay',
  apply: 'serve',
  async configureServer(server) {
    const { default: relay } = await import('./scripts/dev-image-relay.mjs');
    server.middlewares.use(relay());
  },
});

/**
 * Writes the static tool landing pages and the sitemap into the build, and
 * serves the same pages in `vite dev` so they can be checked locally.
 */
const seoPages = (): Plugin => ({
  name: 'photoeditooo-seo-pages',
  generateBundle() {
    for (const [fileName, source] of Object.entries(seoFiles())) {
      this.emitFile({ type: 'asset', fileName, source });
    }
  },
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? '').split('?')[0].replace(/^\//, '');
      const files = seoFiles();
      const file = path === 'sitemap.xml' ? path : `${path}.html`;
      if (!path || !(file in files)) return next();
      res.setHeader('Content-Type', file.endsWith('.xml') ? 'application/xml' : 'text/html; charset=utf-8');
      res.end(files[file]);
    });
  },
});

/** PDF.js data files it fetches only for some PDFs (CJK text, standard fonts, colour profiles, JPEG 2000). */
const PDFJS_DATA_DIRS = ['cmaps', 'standard_fonts', 'iccs', 'wasm'];
const PDFJS_ROOT = 'node_modules/pdfjs-dist';

/** Copies those files to /pdfjs/ in the build and serves them from node_modules in `vite dev`. */
const pdfjsData = (): Plugin => ({
  name: 'photoeditooo-pdfjs-data',
  generateBundle() {
    for (const dir of PDFJS_DATA_DIRS) {
      // QuickJS only runs scripts inside PDFs, which PhotoEditooo never does.
      for (const name of readdirSync(join(PDFJS_ROOT, dir)).filter((n) => !n.startsWith('quickjs'))) {
        this.emitFile({ type: 'asset', fileName: `pdfjs/${dir}/${name}`, source: readFileSync(join(PDFJS_ROOT, dir, name)) });
      }
    }
  },
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const match = /^\/pdfjs\/([a-z_]+)\/([\w.-]+)$/.exec((req.url ?? '').split('?')[0]);
      if (!match || !PDFJS_DATA_DIRS.includes(match[1])) return next();
      try {
        res.end(readFileSync(join(PDFJS_ROOT, match[1], match[2])));
      } catch {
        next();
      }
    });
  },
});

/**
 * Writes `sw.js` with this build's file list, so the editor opens offline after
 * the first visit, even the parts that load later (dialogs, workers, fonts).
 */
const serviceWorker = (): Plugin => ({
  name: 'photoeditooo-service-worker',
  apply: 'build',
  generateBundle(_options, bundle) {
    const built = Object.values(bundle).map((file) => ({
      fileName: file.fileName,
      size: file.type === 'chunk' ? Buffer.byteLength(file.code) : Buffer.byteLength(file.source),
    }));
    const templates = ['/templates', '/templates/thumbs'].flatMap((dir) =>
      readdirSync(`public${dir}`)
        .filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
        .map((name) => `${dir}/${name}`)
    );
    const allAssets = built.filter((f) => f.fileName.startsWith('assets/')).map((f) => `/${f.fileName}`);
    const source = renderServiceWorker(
      readFileSync('src/pwa/sw.template.js', 'utf8'),
      buildId(allAssets),
      precacheList(built, templates),
      allAssets
    );
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
});

export default defineConfig({
  base: './',
  plugins: [librawNoEval(), react(), devImageRelay(), seoPages(), pdfjsData(), serviceWorker()],
  // libraw-wasm's worker is bundled separately, so it needs the patch too.
  worker: { plugins: () => [librawNoEval()] },
  // Prebundled up front: found later, it makes `vite dev` reload the page mid-task.
  // libraw-wasm starts its own worker and finds its wasm next to it: keep it unbundled.
  optimizeDeps: { include: ['onnxruntime-web/wasm'], exclude: ['libraw-wasm'] },
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('ag-psd')) return 'vendor-psd';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('@mediapipe')) return 'vendor-ai';
            if (id.includes('react') || id.includes('zustand')) return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 3000,
  },
});

