import sensible from '@fastify/sensible';
import { fastify, type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserModel } from '../../src/models/User.js';
import contextPlugin from '../../src/plugins/custom/context.js';
import zodPlugin from '../../src/plugins/external/zod.js';
import errorHandlerPlugin from '../../src/plugins/v2/error-handler.js';
import usersRoutes from '../../src/routes/users/index.js';
import { startFakeParser, type FakeParser } from './helpers/fake-parser.js';

const RA = '11202012345';
const LOGIN = 'aluno.teste';
const EMAIL = 'aluno.teste@aluno.ufabc.edu.br';
const COURSES_URL = `/v2/students/${RA}/courses`;
const TEACHER_URL = `/v2/teachers/login/${LOGIN}`;

const STUDENT = {
  courses: [],
  email: [EMAIL],
  login: LOGIN,
  metadata: null,
  ras: [RA],
  studentKey: '11111111-1111-4111-8111-111111111111',
};

const UNAVAILABLE_MESSAGE =
  'Um serviço externo falhou. Tente novamente mais tarde.';

let app: FastifyInstance;
let parser: FakeParser;

function respondStudent(status: number, body: unknown) {
  parser.respond(COURSES_URL, status, body);
}

const signupRoutes = [
  {
    name: 'PUT /complete',
    send: () =>
      app.inject({
        method: 'PUT',
        payload: { email: EMAIL, ra: RA },
        url: '/complete',
      }),
  },
  {
    name: 'GET /check-email',
    send: () => app.inject({ method: 'GET', url: `/check-email?ra=${RA}` }),
  },
];

beforeEach(async () => {
  parser = await startFakeParser();
  app = fastify();
  app.decorate('cache', (() => new Map()) as never);
  app.decorateRequest('user');
  app.addHook('onRequest', async (request) => {
    request.user = { _id: 'user-id' } as never;
  });
  await app.register(sensible);
  await app.register(zodPlugin);
  await app.register(contextPlugin);
  await app.register(errorHandlerPlugin);
  await app.register(usersRoutes);
});

afterEach(async () => {
  await app.close();
  await parser.stop();
});

describe.each(signupRoutes)('$name', ({ send }) => {
  it('answers 400 when the RA does not exist', async () => {
    respondStudent(404, { code: 'UFP0015' });

    const response = await send();

    expect(response.statusCode).toBe(400);
    expect(response.json().message).toBe('O RA digitado não existe.');
  });

  it('answers 502 when the student lookup fails with another code', async () => {
    respondStudent(404, {
      code: 'UFP0032',
      title: 'Student History Not Found',
    });

    const response = await send();

    expect(response.statusCode).toBe(502);
    expect(response.json().message).toBe(UNAVAILABLE_MESSAGE);
    expect(response.body).not.toContain('UFP0032');
    expect(response.body).not.toContain('/v2/students');
    expect(response.body).not.toContain('127.0.0.1');
  });

  it('answers 502 without the parser URL when the parser is down', async () => {
    const response = await send();

    expect(response.statusCode).toBe(502);
    expect(response.json().message).toBe(UNAVAILABLE_MESSAGE);
    expect(response.body).not.toContain('127.0.0.1');
  });

  it('answers 502 when the teacher lookup fails with another 404', async () => {
    respondStudent(200, STUDENT);
    parser.respond(TEACHER_URL, 404, { code: 'UFP0000' });

    const response = await send();

    expect(response.statusCode).toBe(502);
  });
});

describe('PUT /complete', () => {
  it('answers 403 when the student has a contract', async () => {
    respondStudent(200, STUDENT);
    parser.respond(TEACHER_URL, 200, { name: 'Aluno Teste' });
    const updateUser = vi.spyOn(UserModel, 'findByIdAndUpdate');

    const response = await signupRoutes[0].send();

    expect(response.statusCode).toBe(403);
    expect(response.json().message).toBe(
      'O aluno não pode ter contrato com a UFABC.'
    );
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('saves the user when the student has no contract', async () => {
    respondStudent(200, STUDENT);
    parser.respond(TEACHER_URL, 404, { code: 'UFP0031' });
    const updateUser = vi
      .spyOn(UserModel, 'findByIdAndUpdate')
      .mockResolvedValue(null);

    const response = await signupRoutes[0].send();

    expect(updateUser).toHaveBeenCalledOnce();
    expect(response.json().message).toBe('Malformed token');
  });
});

describe('GET /check-email', () => {
  it('returns the student e-mail', async () => {
    respondStudent(200, STUDENT);
    parser.respond(TEACHER_URL, 404, { code: 'UFP0031' });

    const response = await signupRoutes[1].send();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ email: EMAIL });
  });
});
