import { randomInt, randomUUID } from 'node:crypto';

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
import {
  UfabcParserConnector,
  type StudentOverview,
} from '@/connectors/ufabc-parser.js';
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
  return randomInt(11_201_000_000, 11_209_999_999);
}

function mockStudent(login: string) {
  const student = {
    email: [`${login}@ufabc.edu.br`, `${login}@aluno.ufabc.edu.br`],
    login,
  } as StudentOverview;
  vi.spyOn(
    UfabcParserConnector.prototype,
    'getStudentCourses'
  ).mockResolvedValue(student);
  vi.spyOn(UfabcParserConnector.prototype, 'getTeacher').mockResolvedValue(
    null
  );
}

async function signUp(userId: string, ra: number) {
  const token = app.jwt.sign({ _id: userId });

  return await app.inject({
    headers: { authorization: `Bearer ${token}` },
    method: 'POST',
    payload: { ra: String(ra) },
    url: '/v2/accounts/sign-up',
  });
}

describe('Accounts', () => {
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
    mocks.sendTemplate.mockReset();
  });

  it('emails the student and returns only a masked address', async () => {
    const login = `aluna.${randomUUID()}`;
    const ra = createRa();
    mockStudent(login);
    const user = await UserModel.create({
      oauth: { email: 'other@ufabc.edu.br' },
    });

    const response = await signUp(String(user._id), ra);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      maskedEmail: 'al***@aluno.ufabc.edu.br',
    });
    await vi.waitFor(() => {
      expect(mocks.sendTemplate).toHaveBeenCalledWith(
        expect.objectContaining({
          recipient: `${login}@aluno.ufabc.edu.br`,
          template: 'Confirmation',
        })
      );
    });

    const pendingUser = await UserModel.findById(user._id);
    expect(pendingUser?.confirmed).toBe(false);
    expect(pendingUser?.expiresAt).not.toBeNull();
  });

  it('confirms the account when the google email is the student email', async () => {
    const login = `aluna.${randomUUID()}`;
    const ra = createRa();
    mockStudent(login);
    const user = await UserModel.create({
      oauth: { email: `${login}@aluno.ufabc.edu.br` },
    });

    const response = await signUp(String(user._id), ra);

    expect(response.statusCode).toBe(200);
    expect(app.jwt.verify(response.json().token)).toMatchObject({
      confirmed: true,
      ra,
    });
  });

  it('does not let a confirmed account change its ra', async () => {
    mockStudent(`aluna.${randomUUID()}`);
    const ra = createRa();
    const user = await UserModel.create({
      confirmed: true,
      email: `${randomUUID()}@aluno.ufabc.edu.br`,
      ra,
    });

    const response = await signUp(String(user._id), createRa());

    expect(response.statusCode).toBe(409);
    const unchangedUser = await UserModel.findById(user._id);
    expect(unchangedUser?.ra).toBe(ra);
  });

  it('does not take an ra that belongs to another account', async () => {
    mockStudent(`aluna.${randomUUID()}`);
    const ra = createRa();
    await UserModel.create({
      confirmed: true,
      email: `${randomUUID()}@aluno.ufabc.edu.br`,
      ra,
    });
    const user = await UserModel.create({
      oauth: { email: 'other@ufabc.edu.br' },
    });

    const response = await signUp(String(user._id), ra);

    expect(response.statusCode).toBe(409);
  });

  it('gives the same recovery answer for an unknown ra', async () => {
    const response = await app.inject({
      method: 'POST',
      payload: { ra: String(createRa()) },
      url: '/v2/accounts/recover',
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({ status: 'success' });
    expect(mocks.sendTemplate).not.toHaveBeenCalled();
  });
});
