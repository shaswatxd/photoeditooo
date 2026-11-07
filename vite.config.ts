import type { Plugin } from 'vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const buildId = Date.now().toString(36);

/**
 * `vite dev` does not run Vercel functions, so the same-origin image relay is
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
    rollupOptions: {
      output: {
        entryFileNames: `assets/[name]-[hash]-${buildId}.js`,
        chunkFileNames: `assets/[name]-[hash]-${buildId}.js`,
        assetFileNames: `assets/[name]-[hash]-${buildId}.[ext]`,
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

