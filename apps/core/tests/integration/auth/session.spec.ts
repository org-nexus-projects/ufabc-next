import { randomUUID } from 'node:crypto';

import { startTestStack, type TestStack } from '@next/testing/containers';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { buildApp } from '@/app.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import { StudentSessionDomain } from '@/domains/student-session-domain.js';
import { InvalidStudentSession } from '@/errors/custom-errors.js';

describe('POST /v2/auth/session', () => {
  let stack: TestStack;
  let app: FastifyInstance;

  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await stack.stop();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns a verifiable student token for a valid session', async () => {
    vi.spyOn(
      UfabcParserConnector.prototype,
      'validateSession'
    ).mockResolvedValue({
      identity: {
        email: 'aluno.teste@aluno.ufabc.edu.br',
        login: 'aluno.teste',
        ra: '11202332364',
      },
      provider: 'sigaa',
    });

    const response = await app.inject({
      method: 'POST',
      payload: {
        credentials: {
          sessionId: randomUUID(),
          viewId: 'view-state',
        },
        provider: 'sigaa',
      },
      url: '/v2/auth/session',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{ token: string }>();
    expect(new StudentSessionDomain().verifyToken(body.token)).toMatchObject({
      src: 'sigaa',
      sub: 'aluno.teste',
    });
  });

  it('returns 401 for an invalid UFABC session', async () => {
    vi.spyOn(
      UfabcParserConnector.prototype,
      'validateSession'
    ).mockRejectedValue(new InvalidStudentSession());

    const response = await app.inject({
      method: 'POST',
      payload: {
        credentials: { sessionId: randomUUID() },
        provider: 'matricula',
      },
      url: '/v2/auth/session',
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ code: 'NEX0037' });
  });

  it('validates provider-specific credentials before calling the parser', async () => {
    const response = await app.inject({
      method: 'POST',
      payload: {
        credentials: { sessionId: randomUUID() },
        provider: 'moodle',
      },
      url: '/v2/auth/session',
    });

    expect(response.statusCode).toBe(400);
  });
});
