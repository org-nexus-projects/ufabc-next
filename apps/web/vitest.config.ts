/* eslint-disable @typescript-eslint/no-explicit-any */
/// <reference types="vitest" />
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [vue() as any],
  test: {
    globals: true,
    environment: 'jsdom',
    env: {
      VITE_API_BASE_URL: 'http://localhost:5000',
      VITE_APP_BASE_URL: '/',
      VITE_APP_ENV: 'local',
      VITE_PARSER_API_BASE_URL: 'https://ufabc-parser.com/v2',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,vue}'],
      exclude: [
        '**/dist/**',
        '**/node_modules/**',
        '**/test-utils.ts',
        '**/mocks/**',
        'eslint.config.js',
        'mf.config.js',
        'remotes.hosts.local.js',
        'remotes.hosts.production.js',
        'remotes.hosts.staging.js',
        'vue.config.js',
        'src/bootstrap.ts',
        'src/main.ts',
        '**/*.d.ts',
      ],
      reportOnFailure: true,
    },
    alias: {
      '@': '/src',
    },
    server: {
      deps: {
        inline: ['vuetify'],
      },
    },
    setupFiles: ['./setup-tests.ts'],
  },
});
