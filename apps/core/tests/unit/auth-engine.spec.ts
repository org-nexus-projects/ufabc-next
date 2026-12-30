import { fastify } from 'fastify';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppContext } from '@/utils/context.js';
import { AuthFactory } from '@/engines/auth-factory.js';
import { studentAuth } from '@/hooks/auth.js';
import configPlugin from '@/plugins/external/config.js';
import jwtAuthPlugin from '@/plugins/external/jwt.js';
import {
  SESSION_TOKEN_TTL_SECONDS,
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_SCOPE,
} from '@/constants.js';

describe('student auth engine', () => {
  let app: ReturnType<typeof fastify>;

  beforeAll(async () => {
    app = fastify();
    await app.register(configPlugin);
    await app.register(jwtAuthPlugin);
    app.get('/me', { preHandler: [studentAuth] }, (request) => {
      return request.student;
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  function createToken(identity: {
    login: string;
    provider: 'sigaa' | 'matricula' | 'moodle';
    ra: string | null;
  }) {
    return new AuthFactory(new AppContext(), app.jwt)
      .getEngine('student')
      .issueToken(identity);
  }

  it('issues a short-lived student token with the authenticated identity', () => {
    const token = createToken({
      login: 'aluno.teste',
      provider: 'sigaa',
      ra: '11202332364',
    });
    const claims = app.jwt.student.verify<Record<string, unknown>>(token);

    expect(claims).toMatchObject({
      aud: STUDENT_SESSION_AUDIENCE,
      ra: '11202332364',
      scope: STUDENT_SESSION_SCOPE,
      src: 'sigaa',
      sub: 'aluno.teste',
    });
    expect(Number(claims.exp) - Number(claims.iat)).toBe(30 * 60);
  });

  it('authenticates a student request from the bearer token', async () => {
    const token = createToken({
      login: 'aluno.teste',
      provider: 'matricula',
      ra: null,
    });

    const response = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'GET',
      url: '/me',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      login: 'aluno.teste',
      provider: 'matricula',
      ra: null,
    });
  });

  it('issues web session tokens with the existing claim rules', () => {
    const engine = new AuthFactory(new AppContext(), app.jwt).getEngine('web');
    const confirmedToken = engine.issueToken({
      _id: new Types.ObjectId(),
      confirmed: true,
      email: 'aluno.teste@aluno.ufabc.edu.br',
      permissions: [],
      ra: 11202332364,
    });
    const unconfirmedToken = engine.issueToken({
      _id: new Types.ObjectId(),
      confirmed: false,
      email: 'aluno.teste@aluno.ufabc.edu.br',
      permissions: [],
      ra: 11202332364,
    });
    const confirmed = app.jwt.verify<Record<string, unknown>>(confirmedToken);
    const unconfirmed =
      app.jwt.verify<Record<string, unknown>>(unconfirmedToken);

    expect(confirmed).toMatchObject({
      email: 'aluno.teste@aluno.ufabc.edu.br',
      ra: 11202332364,
    });
    expect(unconfirmed).not.toHaveProperty('email');
    expect(unconfirmed).not.toHaveProperty('ra');
    expect(Number(confirmed.exp) - Number(confirmed.iat)).toBe(
      SESSION_TOKEN_TTL_SECONDS
    );
  });

  it('rejects missing, tampered, expired and wrong-audience tokens', async () => {
    const token = createToken({
      login: 'aluno.teste',
      provider: 'moodle',
      ra: null,
    });
    const tokens = [
      undefined,
      `${token}tampered`,
      app.jwt.student.sign(
        {
          aud: STUDENT_SESSION_AUDIENCE,
          ra: null,
          scope: STUDENT_SESSION_SCOPE,
          src: 'moodle',
          sub: 'aluno.teste',
        },
        { expiresIn: -1 }
      ),
      app.jwt.student.sign({
        aud: 'wrong-audience',
        ra: null,
        scope: STUDENT_SESSION_SCOPE,
        src: 'moodle',
        sub: 'aluno.teste',
      }),
    ];

    for (const invalidToken of tokens) {
      const headers =
        invalidToken === undefined
          ? {}
          : { authorization: `Bearer ${invalidToken}` };
      const response = await app.inject({
        headers,
        method: 'GET',
        url: '/me',
      });

      expect(response.statusCode).toBe(401);
    }
  });
});
