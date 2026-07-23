import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
      'server-only': fileURLToPath(
        new URL('./tests/helpers/server-only.ts', import.meta.url)
      ),
    },
  },
  test: {
    environment: 'node',
    // Each integration suite provisions an isolated database and applies the
    // complete migration chain. Parallel full-suite runs can legitimately
    // exceed Vitest's 10s hook default as the chain grows.
    hookTimeout: 30_000,
  },
});
