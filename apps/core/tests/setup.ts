import { randomUUID } from 'node:crypto';
import { devNull } from 'node:os';

import { startTestDatabases } from '@next/testing/containers';
import { createEmulator } from 'emulate';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { sigaaDefinition } from './emulators/sigaa.ts';
import { ufabcParserDefinition } from './emulators/ufabc-parser.ts';
import { ClientRequest } from './tools/client-request.ts';

const UNUSED_SERVICE_URL = 'http://127.0.0.1:1';

const databases = await startTestDatabases();

export const sigaa = await createEmulator({
  port: 4601,
  service: sigaaDefinition,
});
export const ufabcParser = await createEmulator({
  port: 4602,
  service: ufabcParserDefinition,
});

export const webhookSecret = randomUUID();

Object.assign(process.env, databases, {
  CMCC_URL: UNUSED_SERVICE_URL,
  ENV_FILE: devNull,
  EXTRACTOR_URL: UNUSED_SERVICE_URL,
  LOG_LEVEL: 'silent',
  MOODLE_URL: UNUSED_SERVICE_URL,
  NEXT_AGENT_URL: UNUSED_SERVICE_URL,
  NODE_ENV: 'test',
  OAUTH_GOOGLE_CLIENT_ID: randomUUID(),
  OAUTH_GOOGLE_SECRET: randomUUID(),
  RATE_LIMIT_MAX: '10000',
  SIGAA_URL: sigaa.url,
  UFABC_MATRICULA_URL: UNUSED_SERVICE_URL,
  UFABC_PARSER_REQUESTER_KEY: randomUUID(),
  UFABC_PARSER_URL: ufabcParser.url,
  UFABC_PARSER_WEBHOOK_SECRET: webhookSecret,
});

const { buildApp } = await import('@/app.js');

export const app = fastify();
await app.register(fp(buildApp));
await app.ready();
await app.rawMongoose.model('subjects').createIndexes();

export const api = new ClientRequest(app);
