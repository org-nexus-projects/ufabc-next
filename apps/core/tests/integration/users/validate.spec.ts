import { startTestStack, type TestStack } from '@next/testing/containers';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../../../src/app.js';
import { UserModel } from '../../../src/models/User.js';

const EXISTING_RA = 11202020777;
const UNKNOWN_RA = 11202020000;

describe('GET /users/validate/:ra', () => {
  let stack: TestStack;
  let app: FastifyInstance;

  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify();
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();

    await UserModel.create({
      ra: EXISTING_RA,
      email: `validate.${EXISTING_RA}@aluno.ufabc.edu.br`,
      active: true,
      confirmed: true,
    });
  });

  afterAll(async () => {
    await app.close();
    await stack.stop();
  });

  it('answers without the internal token, as external integrators call it', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/users/validate/${EXISTING_RA}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      ra: EXISTING_RA,
      active: true,
      confirmed: true,
    });
  });

  it('returns 400 when the RA has no account', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/users/validate/${UNKNOWN_RA}`,
    });

    expect(response.statusCode).toBe(400);
  });
});
