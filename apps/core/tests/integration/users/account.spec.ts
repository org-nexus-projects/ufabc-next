import { randomInt, randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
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
import { Config } from '@/config.js';
import { AccountTokenDomain } from '@/domains/account-token-domain.js';
import { UserModel } from '@/models/User.js';

const mocks = vi.hoisted(() => ({ sendTemplate: vi.fn() }));

vi.mock('@/connectors/email-connector.js', () => ({
  EmailConnector: class {
    sendTemplate = mocks.sendTemplate;
  },
}));

let stack: TestStack;
let app: FastifyInstance;

function createRa() {
  return randomInt(11_301_000_000, 11_309_999_999);
}

function createToken(userId: string) {
  return app.jwt.sign({ _id: userId } as never);
}

function getConfirmationToken(url: string) {
  return new URL(url).searchParams.get('token') ?? '';
}

describe('Users account', () => {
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
    mocks.sendTemplate.mockReset();
  });

  it('returns the signed-in account with a masked email', async () => {
    const login = `aluna.${randomUUID()}`;
    const user = await UserModel.create({
      email: `${login}@aluno.ufabc.edu.br`,
    });

    const response = await app.inject({
      headers: { authorization: `Bearer ${createToken(user._id.toString())}` },
      method: 'GET',
      url: '/v2/users/me',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      _id: user._id.toString(),
      active: true,
      confirmed: false,
      email: 'al***@aluno.ufabc.edu.br',
      isSynced: false,
    });
  });

  it('finds an account by RA with the internal token', async () => {
    const ra = createRa();
    const user = await UserModel.create({
      confirmed: true,
      email: `${randomUUID()}@aluno.ufabc.edu.br`,
      ra,
    });

    const response = await app.inject({
      headers: { 'x-internal-token': Config.INTERNAL_TOKEN },
      method: 'GET',
      url: `/v2/users/by-ra/${ra}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      active: true,
      confirmed: true,
      ra,
    });
    await UserModel.deleteOne({ _id: user._id });
  });

  it('creates a google link token for the signed-in account', async () => {
    const user = await UserModel.create({});

    const response = await app.inject({
      headers: { authorization: `Bearer ${createToken(user._id.toString())}` },
      method: 'POST',
      url: '/v2/users/me/google-link',
    });

    expect(response.statusCode).toBe(200);
    expect(
      new AccountTokenDomain().readGoogleLinkUserId(response.json().linkToken)
    ).toBe(user._id.toString());
  });

  it('confirms the account from the emailed token', async () => {
    const email = `${randomUUID()}@aluno.ufabc.edu.br`;
    const user = await UserModel.create({ email });
    const authorization = `Bearer ${createToken(user._id.toString())}`;

    const resendResponse = await app.inject({
      headers: { authorization },
      method: 'POST',
      url: '/v2/users/me/confirmation-email',
    });

    expect(resendResponse.statusCode).toBe(200);
    await vi.waitFor(() => {
      expect(mocks.sendTemplate).toHaveBeenCalled();
    });
    const sentEmail = mocks.sendTemplate.mock.calls[0]?.[0];
    const confirmationToken = getConfirmationToken(sentEmail.data.url);

    const confirmResponse = await app.inject({
      headers: { authorization },
      method: 'POST',
      payload: { token: confirmationToken },
      url: '/v2/users/me/confirmation',
    });

    expect(confirmResponse.statusCode).toBe(200);
    expect(app.jwt.verify(confirmResponse.json().token)).toMatchObject({
      _id: user._id.toString(),
      confirmed: true,
      email,
    });

    const infoResponse = await app.inject({
      headers: { authorization },
      method: 'GET',
      url: '/v2/users/me',
    });
    expect(infoResponse.json()).toMatchObject({
      confirmed: true,
      email,
    });
  });

  it('rejects an invalid confirmation token', async () => {
    const user = await UserModel.create({});

    const response = await app.inject({
      headers: { authorization: `Bearer ${createToken(user._id.toString())}` },
      method: 'POST',
      payload: { token: 'not-a-token' },
      url: '/v2/users/me/confirmation',
    });

    expect(response.statusCode).toBe(400);
  });

  it('deactivates the signed-in account', async () => {
    const user = await UserModel.create({});
    const authorization = `Bearer ${createToken(user._id.toString())}`;

    const deleteResponse = await app.inject({
      headers: { authorization },
      method: 'DELETE',
      url: '/v2/users/me',
    });

    expect(deleteResponse.statusCode).toBe(200);

    const infoResponse = await app.inject({
      headers: { authorization },
      method: 'GET',
      url: '/v2/users/me',
    });
    expect(infoResponse.json()).toMatchObject({ active: false });
  });
});
