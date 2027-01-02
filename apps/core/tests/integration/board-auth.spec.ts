import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

import { buildApp } from '../../src/app.js';

describe('Bull Board Security (Blackbox)', () => {
  let app: FastifyInstance;
  const BOARD_PATH = '/v2/board/ui/';

  beforeAll(async () => {
    app = fastify();

    await app.register(fp(buildApp));

    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  async function getAdminToken() {
    const res = await app.inject({
      method: 'POST',
      url: '/_test/token',
    });
    return JSON.parse(res.body).token;
  }

  it('should return 401 when accessing board without a token', async () => {
    const res = await app.inject({ method: 'GET', url: BOARD_PATH });
    expect(res.statusCode).toBe(401);
  });

  it('should allow access when using a token provided by the app itself', async () => {
    const token = await getAdminToken();

    const res = await app.inject({
      method: 'GET',
      url: BOARD_PATH,
      query: { token },
    });

    expect([200, 302, 303]).toContain(res.statusCode);
  });
});
