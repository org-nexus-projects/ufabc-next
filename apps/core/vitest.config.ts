import { resolve } from 'node:path';

import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    fileParallelism: false,
    globals: true,
    testTimeout: 60_000,
    hookTimeout: 45_000,
    mockReset: true,
    restoreMocks: true,
    server: {
      deps: {
        inline: ['@fastify/autoload'],
      },
    },
  },
});
