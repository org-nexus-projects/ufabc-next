import { randomInt, randomUUID } from 'node:crypto';

import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { startTestStack, type TestStack } from '@next/testing/containers';
import { moodleMock } from '@next/testing/mocks';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import { buildApp } from '@/app.js';
import {
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_SCOPE,
} from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';
import { SubjectModel } from '@/models/Subject.js';
import { UserModel } from '@/models/User.js';

import { JOB_NAMES } from '../../constants.js';
import { jobManager } from '@/utils/job-manager.js';

const PDF_CONTENT = 'PDF_DATA';

describe('Archive Flow Integration', () => {
  let stack: TestStack;
  let app: FastifyInstance;
  let storage: S3Client;

  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({
      genReqId: () => randomUUID(),
      logger: false,
      requestIdHeader: 'global-trace-id',
    });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();

    storage = new S3Client({
      credentials: {
        accessKeyId: app.config.AWS_ACCESS_KEY_ID,
        secretAccessKey: app.config.AWS_SECRET_ACCESS_KEY,
      },
      endpoint: app.config.LOCALSTACK_ENDPOINT,
      forcePathStyle: true,
      region: app.config.AWS_REGION,
    });
  });

  afterAll(async () => {
    moodleMock.cleanup();
    await app.close();
    await stack.stop();
  });

  it('downloads the moodle pdf and stores its bytes in s3', async () => {
    const componentName = 'Full-Stack-Architecture-101';

    const userEmail = `${randomUUID()}@aluno.ufabc.edu.br`;
    const globalTraceId = randomUUID();

    const user = await UserModel.create({
      email: userEmail,
      ra: randomInt(10_000_000, 99_999_999),
    });
    const subject = await SubjectModel.create({
      creditos: 4,
      name: componentName,
      search: componentName,
      uf_subject_code: ['MCTA001'],
    });
    const component = await ComponentModel.create({
      campus: 'sa',
      codigo: 'MCTA001-24',
      disciplina: componentName,
      quad: 1,
      season: '2024:1',
      subject: subject._id,
      turma: 'A',
      turno: 'diurno',
      uf_cod_turma: `MCTA001-24-${randomUUID()}`,
      vagas: 40,
      year: 2024,
    });

    onTestFinished(async () => {
      await ComponentModel.deleteOne({ _id: component._id });
      await SubjectModel.deleteOne({ _id: subject._id });
      await UserModel.deleteOne({ _id: user._id });
    });

    moodleMock.setupArchiveFlow(101, componentName, userEmail);

    const studentToken = app.jwt.student.sign({
      aud: STUDENT_SESSION_AUDIENCE,
      ra: String(user.ra),
      scope: STUDENT_SESSION_SCOPE,
      src: 'moodle',
      sub: userEmail.split('@')[0] ?? userEmail,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/v2/components/archives',
      headers: {
        authorization: `Bearer ${studentToken}`,
        'global-trace-id': globalTraceId,
        'sess-key': 'mock-key',
        'session-id': 'mock-id',
      },
    });
    expect(res.statusCode).toBe(202);

    const summaryQueue = jobManager
      .get()
      .getQueue(JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_SUMMARY);
    await vi.waitFor(
      async () => {
        const summaryTraceIds = [];
        for (const job of (await summaryQueue?.getCompleted()) ?? []) {
          summaryTraceIds.push(job.returnvalue.data.globalTraceId);
        }
        expect(summaryTraceIds).toContain(globalTraceId);
      },
      { interval: 200, timeout: 15_000 }
    );

    const listed = await storage.send(
      new ListObjectsV2Command({
        Bucket: app.config.AWS_BUCKET,
        Prefix: `/archives/${component._id.toString()}/`,
      })
    );

    const storedKeys = [];
    for (const object of listed.Contents ?? []) {
      if (object.Key?.endsWith('/file.pdf')) {
        storedKeys.push(object.Key);
      }
    }

    expect(storedKeys.length).toBeGreaterThan(0);

    const stored = await storage.send(
      new GetObjectCommand({
        Bucket: app.config.AWS_BUCKET,
        Key: storedKeys[0],
      })
    );

    expect(stored.ContentLength).toBe(Buffer.byteLength(PDF_CONTENT));
    expect(Buffer.concat(await Array.fromAsync(stored.Body)).toString()).toBe(
      PDF_CONTENT
    );
  });
});
