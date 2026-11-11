import type { Plugin } from 'vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const buildId = Date.now().toString(36);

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

export default defineConfig({
  base: './',
  plugins: [react(), devImageRelay()],
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        entryFileNames: `assets/[name]-[hash]-${buildId}.js`,
        chunkFileNames: `assets/[name]-[hash]-${buildId}.js`,
        assetFileNames: `assets/[name]-[hash]-${buildId}.[ext]`,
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
    // Tooling state (browser profiles, logs, probes) lives inside the project on
    // some machines; watching it crashes the dev server with EBUSY on Windows.
    watch: { ignored: ['**/.zwork/**'] },
  },
});

