import type { Plugin } from 'vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { seoFiles } from './src/seo/toolPages';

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

export default defineConfig({
  base: './',
  plugins: [react(), devImageRelay(), seoPages()],
  // Prebundled up front: found later, it makes `vite dev` reload the page mid-task.
  optimizeDeps: { include: ['onnxruntime-web/wasm'] },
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

