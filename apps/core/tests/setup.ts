import assert from 'node:assert';
import { randomUUID } from 'node:crypto';

import { startTestStack } from '@next/testing/containers';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { buildApp } from '@/app.js';

import { TamanduaiEmulator } from './emulators/tamanduai.ts';
import { ClientRequest } from './tools/client-request.ts';
import { Generator } from './tools/generators.ts';

export const TEST_CHAT_DAILY_LIMIT = 3;

export const tamanduaiEmulator = new TamanduaiEmulator();
await tamanduaiEmulator.start();

const stack = await startTestStack();
const localHosts = ['localhost', '127.0.0.1'];
assert(
  localHosts.includes(new URL(stack.config.MONGODB_CONNECTION_URL).hostname) &&
    localHosts.includes(new URL(stack.config.REDIS_CONNECTION_URL).hostname),
  'Tests only run against local MongoDB and Redis'
);

const mongoUrl = new URL(stack.config.MONGODB_CONNECTION_URL);
mongoUrl.pathname = `/test-${randomUUID()}`;
mongoUrl.searchParams.set('directConnection', 'true');
process.env.MONGODB_CONNECTION_URL = mongoUrl.toString();
process.env.REDIS_CONNECTION_URL = stack.config.REDIS_CONNECTION_URL;
process.env.NODE_ENV = 'test';
process.env.NEXT_JOBS_ENABLED = 'false';
process.env.NEXT_AGENT_URL = tamanduaiEmulator.url;
process.env.CHAT_DAILY_LIMIT = String(TEST_CHAT_DAILY_LIMIT);

const app = fastify({ logger: false });
await app.register(fp(buildApp), {
  config: { ...stack.config, NODE_ENV: 'test' },
});
await app.ready();

export const api = new ClientRequest(app);
export const generate = new Generator(app.mongoose.connection);
