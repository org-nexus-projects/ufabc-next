import { fastifyJwt } from '@fastify/jwt';
import { fastify } from 'fastify';
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';

import { SESSION_TOKEN_TTL } from '@/constants.js';
import { SessionDomain } from '@/domains/session-domain.js';
import { jwtSigner } from '@/utils/jwt-signer.js';

async function createSession(confirmed: boolean) {
  const app = fastify();
  await app.register(fastifyJwt, { secret: 'test' });
  jwtSigner.register(app.jwt);
  const user = {
    _id: new Types.ObjectId(),
    confirmed,
    email: 'student@aluno.ufabc.edu.br',
    permissions: [],
    ra: 11_202_100_001,
  };

  const token = new SessionDomain().createToken(user);
  const session = app.jwt.decode<Record<string, unknown>>(token);
  const expected = app.jwt.decode<Record<string, number>>(
    app.jwt.sign({}, { expiresIn: SESSION_TOKEN_TTL })
  );

  return { expected, session };
}

describe('session domain', () => {
  it('identifies the student only after the email is confirmed', async () => {
    const confirmed = await createSession(true);
    const unconfirmed = await createSession(false);

    expect(confirmed.session).toMatchObject({
      email: 'student@aluno.ufabc.edu.br',
      ra: 11_202_100_001,
    });
    expect(unconfirmed.session).not.toHaveProperty('ra');
    expect(unconfirmed.session).not.toHaveProperty('email');
  });

  it('always sets an expiration', async () => {
    const { expected, session } = await createSession(true);

    expect(Number(session?.exp) - Number(session?.iat)).toBe(
      Number(expected?.exp) - Number(expected?.iat)
    );
  });
});
