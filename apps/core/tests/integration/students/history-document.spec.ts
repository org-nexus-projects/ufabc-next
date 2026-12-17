import { startTestStack, type TestStack } from '@next/testing/containers';
import { ufabcParserMock } from '@next/testing/mocks';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { Types } from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../../../src/app.js';

const TEST_LOGIN = 'test.student';
const TEST_RA = '11202012345';
const URL = '/v2/students/history-document';

function buildMultipartBody(
  filename: string,
  content: string,
  mimetype = 'application/pdf'
) {
  const boundary = '----history-document-test-boundary';
  const body = [
    `--${boundary}`,
    `Content-Disposition: form-data; name="file"; filename="${filename}"`,
    `Content-Type: ${mimetype}`,
    '',
    content,
    `--${boundary}--`,
    '',
  ].join('\r\n');

  return {
    body,
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

describe('Student History Document Upload', () => {
  let stack: TestStack;
  let app: FastifyInstance;

  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify();

    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });

    await app.manager.start();
    await app.ready();
  });

  afterEach(async () => {
    ufabcParserMock.cleanup();
    await app.db.StudentSync.deleteMany({});
  });

  afterAll(async () => {
    await app.close();
    await stack.stop();
  });

  function getToken(
    user: { ra?: number; email?: string } = {
      ra: Number(TEST_RA),
      email: `${TEST_LOGIN}@aluno.ufabc.edu.br`,
    }
  ) {
    return app.jwt.sign({
      _id: new Types.ObjectId().toString(),
      confirmed: true,
      permissions: [],
      ...user,
    } as Parameters<typeof app.jwt.sign>[0]);
  }

  async function upload(
    payload: { body: string; contentType: string },
    token?: string
  ) {
    return app.inject({
      method: 'POST',
      url: URL,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        'content-type': payload.contentType,
      },
      payload: payload.body,
    });
  }

  it('rejects unauthenticated uploads', async () => {
    const res = await upload(buildMultipartBody('historico.pdf', 'PDF_BYTES'));

    expect(res.statusCode).toBe(401);
  });

  it('forwards the PDF to ufabc-parser and leaves the sync awaiting the webhook', async () => {
    const token = getToken();
    const scope = ufabcParserMock.syncStudent(TEST_LOGIN, {
      createdAt: new Date().toISOString(),
      studentKey: 'student-key-123',
      studentHistoryKey: 'history-key-123',
      result: {},
    });

    const res = await upload(
      buildMultipartBody('historico.pdf', 'PDF_BYTES'),
      token
    );

    expect(res.statusCode).toBe(202);
    expect(JSON.parse(res.body)).toEqual({ status: 'processing' });
    expect(scope.isDone()).toBe(true);

    const studentSync = await app.db.StudentSync.findOne({ ra: TEST_RA });
    expect(studentSync?.status).toBe('awaiting');
    // student-sync-processing reads the login from the first timeline event
    expect(studentSync?.timeline[0]?.metadata).toMatchObject({
      login: TEST_LOGIN,
    });
  });

  it('returns 400 and marks the sync failed when ufabc-parser rejects the PDF', async () => {
    const token = getToken();
    ufabcParserMock.syncStudentFailure(TEST_LOGIN, 400, {
      code: 'UFPP022',
    });

    const res = await upload(
      buildMultipartBody('historico.pdf', 'PDF_BYTES'),
      token
    );

    expect(res.statusCode).toBe(400);
    const studentSync = await app.db.StudentSync.findOne({ ra: TEST_RA });
    expect(studentSync?.status).toBe('failed');
  });

  it('returns 403 for users without a UFABC email or RA', async () => {
    const scope = ufabcParserMock.syncStudent(TEST_LOGIN, {});

    for (const token of [
      getToken({ ra: Number(TEST_RA), email: 'someone@gmail.com' }),
      getToken({ ra: 0, email: `${TEST_LOGIN}@aluno.ufabc.edu.br` }),
    ]) {
      const res = await upload(
        buildMultipartBody('historico.pdf', 'PDF_BYTES'),
        token
      );
      expect(res.statusCode).toBe(403);
    }
    expect(scope.isDone()).toBe(false);
    expect(await app.db.StudentSync.countDocuments()).toBe(0);
  });

  it('marks the sync failed when ufabc-parser is unreachable', async () => {
    const token = getToken();
    ufabcParserMock.syncStudentFailure(TEST_LOGIN, 502, {});

    const res = await upload(
      buildMultipartBody('historico.pdf', 'PDF_BYTES'),
      token
    );

    expect(res.statusCode).toBeGreaterThanOrEqual(500);
    const studentSync = await app.db.StudentSync.findOne({ ra: TEST_RA });
    expect(studentSync?.status).toBe('failed');
  });

  it('returns 503 when ufabc-parser rejects the requester key', async () => {
    const token = getToken();
    ufabcParserMock.syncStudentFailure(TEST_LOGIN, 401, {
      code: 'UFP0001',
    });

    const res = await upload(
      buildMultipartBody('historico.pdf', 'PDF_BYTES'),
      token
    );

    expect(res.statusCode).toBe(503);
  });

  it('returns 400 when the request is not multipart', async () => {
    const token = getToken();

    const res = await app.inject({
      method: 'POST',
      url: URL,
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });

    expect(res.statusCode).toBe(400);
  });

  it('returns 400 for non-PDF files without calling ufabc-parser', async () => {
    const token = getToken();
    const scope = ufabcParserMock.syncStudent(TEST_LOGIN, {});

    const res = await upload(
      buildMultipartBody('historico.png', 'PNG_BYTES', 'image/png'),
      token
    );

    expect(res.statusCode).toBe(400);
    expect(scope.isDone()).toBe(false);
  });

  it('rejects files larger than 10 MB', async () => {
    const token = getToken();

    const res = await upload(
      buildMultipartBody('historico.pdf', 'A'.repeat(11 * 1024 * 1024)),
      token
    );

    expect(res.statusCode).toBe(413);
  });
});
