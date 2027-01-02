import { join } from 'node:path';

import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths()],
  resolve: {
    alias: { '@': join(import.meta.dirname, 'src') },
  },
  test: {
    env: {
      CMCC_URL: 'https://cds2.cmcc.ufabc.edu.br/planoensino/',
      EXTRACTOR_URL: 'http://extractor.test',
      NEXT_AGENT_URL: 'http://agent.test',
      OAUTH_GOOGLE_CLIENT_ID: 'test-client-id',
      OAUTH_GOOGLE_SECRET: 'test-client-secret',
      UFABC_PARSER_API_KEY: 'test-parser-api-key',
      UFABC_PARSER_REQUESTER_KEY: 'test-requester-key',
      ASSISTANT_INTERNAL_TOKEN: 'test-assistant-internal-token',
      EXTRACTOR_INTERNAL_TOKEN: 'test-extractor-internal-token',
      INTERNAL_TOKEN: 'test-internal-token',
      JWT_SECRET: 'test-jwt-secret',
      STUDENT_JWT_SECRET: 'test-student-jwt-secret',
      UFABC_PARSER_WEBHOOK_SECRET: 'test-webhook-secret',
      WHATSAPP_AUTH_SECRET: 'test-whatsapp-secret',
    },
    environment: 'node',
    globals: true,
    testTimeout: 60_000,
    hookTimeout: 45_000,
    mockReset: true,
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.spec.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.spec.ts'],
          globalSetup: ['./tests/global-setup.ts'],
          setupFiles: ['./tests/setup.ts'],
        },
      },
    ],
  },
});
