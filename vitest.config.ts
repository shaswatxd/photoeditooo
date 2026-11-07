import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Only the real suite. Stray copies under .zwork/ (tool artifacts) must not
    // be collected — they would fail to resolve project-relative imports.
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
