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
import { CONFIRMATION_TOKEN_TTL_SECONDS } from '@/constants.js';
import { AccountTokenDomain } from '@/domains/account-token-domain.js';
import { UserModel } from '@/models/User.js';

const mocks = vi.hoisted(() => ({ ofetch: vi.fn() }));

vi.mock('ofetch', async (importOriginal) => {
  const original = await importOriginal<typeof import('ofetch')>();
  const ofetch = Object.assign(mocks.ofetch, {
    create: original.ofetch.create,
  });
  return { ...original, ofetch };
});

const SEVEN_DAYS_IN_SECONDS = 7 * 24 * 60 * 60;

let stack: TestStack;
let app: FastifyInstance;

async function createUser(login: string, permissions: string[] = []) {
  return await UserModel.create({
    confirmed: true,
    email: `${login}@aluno.ufabc.edu.br`,
    permissions,
    ra: randomInt(11_201_000_000, 11_209_999_999),
  });
}

async function loginWithGoogle(email: string, state: Record<string, string>) {
  mocks.ofetch.mockResolvedValue({
    emails: [{ value: email }],
    id: randomUUID(),
  });

  const encodedState = Buffer.from(
    JSON.stringify({ requesterKey: 'ufabc-next', ...state })
  ).toString('base64url');

  return await app.inject({
    method: 'GET',
    query: { code: 'google-code', state: encodedState },
    url: '/login/google/callback',
  });
}

function readSession(location: string | undefined) {
  const token = new URL(location ?? '').searchParams.get('token') ?? '';
  return app.jwt.verify<{ _id: string; exp: number; iat: number }>(token);
}

describe('Google login', () => {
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
    vi.spyOn(
      app.google,
      'getAccessTokenFromAuthorizationCodeFlow'
    ).mockResolvedValue({ token: { access_token: 'google-token' } } as never);
  });

  it('ignores a user id sent in the state', async () => {
    const otherUser = await createUser(randomUUID(), ['admin']);
    const currentUser = await createUser(randomUUID());

    const response = await loginWithGoogle(String(currentUser.email), {
      userId: otherUser._id.toString(),
    });

    expect(response.statusCode).toBe(302);
    const session = readSession(response.headers.location);
    expect(session._id).toBe(currentUser._id.toString());
  });

  it('does not copy a user id from the login url to the state', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { requesterKey: 'ufabc-next', userId: 'some-user' },
      url: '/login/google',
    });

    expect(response.statusCode).toBe(302);
    const location = new URL(response.headers.location ?? '');
    const state = Buffer.from(
      location.searchParams.get('state') ?? '',
      'base64url'
    ).toString();
    expect(JSON.parse(state)).toStrictEqual({ requesterKey: 'ufabc-next' });
  });

  it('rejects link tokens that the api did not issue for this purpose', async () => {
    const otherUser = await createUser(randomUUID(), ['admin']);
    const invalidTokens = [
      otherUser._id.toString(),
      'not-a-token',
      new AccountTokenDomain().createToken(
        JSON.stringify({ userId: otherUser._id }),
        CONFIRMATION_TOKEN_TTL_SECONDS
      ),
      new AccountTokenDomain().createToken(
        JSON.stringify({ email: otherUser.email }),
        CONFIRMATION_TOKEN_TTL_SECONDS
      ),
    ];

    for (const linkToken of invalidTokens) {
      const response = await loginWithGoogle('someone@ufabc.edu.br', {
        linkToken,
      });
      expect(response.statusCode).toBe(400);
    }
  });

  it('rejects an expired link token', async () => {
    const otherUser = await createUser(randomUUID());
    const linkToken = new AccountTokenDomain().createGoogleLinkToken(
      otherUser._id.toString()
    );
    const twoHoursFromNow = Date.now() + 2 * 60 * 60 * 1000;
    vi.spyOn(Date, 'now').mockReturnValue(twoHoursFromNow);

    const response = await loginWithGoogle('someone@ufabc.edu.br', {
      linkToken,
    });

    expect(response.statusCode).toBe(400);
  });

  it('links a google account with a token requested by the signed-in user', async () => {
    const user = await createUser(randomUUID());
    const sessionToken = app.jwt.sign({ _id: user._id } as never);
    const linkResponse = await app.inject({
      headers: { authorization: `Bearer ${sessionToken}` },
      method: 'POST',
      url: '/v2/users/me/google-link',
    });
    expect(linkResponse.statusCode).toBe(200);

    const googleEmail = `${randomUUID()}@ufabc.edu.br`;
    const response = await loginWithGoogle(googleEmail, linkResponse.json());

    expect(response.statusCode).toBe(302);
    const session = readSession(response.headers.location);
    expect(session._id).toBe(user._id.toString());
    const linkedUser = await UserModel.findById(user._id);
    expect(linkedUser?.oauth?.emailGoogle).toBe(googleEmail);
  });

  it('requires a session to request a link token', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v2/users/me/google-link',
    });

    expect(response.statusCode).toBe(401);
  });

  it('does not accept a link token as an email confirmation', async () => {
    const user = await createUser(randomUUID());

    const response = await app.inject({
      method: 'POST',
      payload: {
        token: new AccountTokenDomain().createGoogleLinkToken(
          user._id.toString()
        ),
      },
      url: '/v2/users/me/confirmation',
    });
    const signedInResponse = await app.inject({
      headers: {
        authorization: `Bearer ${app.jwt.sign({ _id: user._id } as never)}`,
      },
      method: 'POST',
      payload: {
        token: new AccountTokenDomain().createGoogleLinkToken(
          user._id.toString()
        ),
      },
      url: '/v2/users/me/confirmation',
    });

    expect(response.statusCode).not.toBe(200);
    expect(signedInResponse.statusCode).toBe(400);
  });

  it('matches a staff email to the exact student login only', async () => {
    const suffix = randomUUID();
    await createUser(`anaxsilva${suffix}`);
    const student = await createUser(`ana.silva${suffix}`);

    const response = await loginWithGoogle(
      `ana.silva${suffix}@ufabc.edu.br`,
      {}
    );

    const session = readSession(response.headers.location);
    expect(session._id).toBe(student._id.toString());
  });

  it('expires the session after seven days', async () => {
    const user = await createUser(randomUUID());

    const response = await loginWithGoogle(String(user.email), {});

    const session = readSession(response.headers.location);
    expect(session.exp - session.iat).toBe(SEVEN_DAYS_IN_SECONDS);
  });
});
