import { setTimeout as sleep } from 'node:timers/promises';

import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Types } from 'mongoose';
import { startTestStack, type TestStack } from '@next/testing/containers';
import {
  MOODLE_ARCHIVE_TEST_EMAIL,
  moodleMock,
} from '@next/testing/mocks';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../../../src/app.js';
import { ComponentArchiveModel } from '../../../src/models/ComponentArchive.js';
import { ComponentModel } from '../../../src/models/Component.js';
import { SubjectModel } from '../../../src/models/Subject.js';
import { UserModel } from '../../../src/models/User.js';

const PDF_CONTENT = 'PDF_DATA';

const SINGLE_SEASON = '2024:1';
const MULTI_SEASON = '2026:2';

function applyTestEnvironment(config: TestStack['config']) {
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_CONNECTION_URL = config.MONGODB_CONNECTION_URL;
  process.env.REDIS_CONNECTION_URL = config.REDIS_CONNECTION_URL;
  process.env.LOCALSTACK_ENDPOINT = config.LOCALSTACK_ENDPOINT;
  process.env.AWS_BUCKET = config.AWS_BUCKET;
  process.env.AWS_REGION = config.AWS_REGION;
  process.env.AWS_ACCESS_KEY_ID = config.AWS_ACCESS_KEY_ID;
  process.env.AWS_SECRET_ACCESS_KEY = config.AWS_SECRET_ACCESS_KEY;
  process.env.USE_LOCALSTACK = String(config.USE_LOCALSTACK);
  process.env.CMCC_URL = 'http://localhost:9999/cmcc';
  process.env.EXTRACTOR_URL = 'http://localhost:9999/extractor';
  process.env.NEXT_AGENT_URL = 'http://localhost:9999/agent';
  process.env.OAUTH_GOOGLE_CLIENT_ID = 'test-client-id';
  process.env.OAUTH_GOOGLE_SECRET = 'test-client-secret-value';
  process.env.UFABC_PARSER_REQUESTER_KEY = 'test-requester-key';
  process.env.UFABC_PARSER_WEBHOOK_SECRET = 'test-webhook-secret';
}

async function waitForStoredArchives(
  componentIds: Types.ObjectId[],
  expected: number
) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < 20_000) {
    const stored = await ComponentArchiveModel.countDocuments({
      component: { $in: componentIds },
      status: 'stored',
    });

    if (stored >= expected) {
      return stored;
    }

    await sleep(500);
  }

  throw new Error(`timeout waiting for ${expected} stored archives`);
}

async function readStoredObject(storage: S3Client, key: string) {
  const stored = await storage.send(
    new GetObjectCommand({ Bucket: 'ufabc-next', Key: key })
  );

  return Buffer.concat(await Array.fromAsync(stored.Body ?? [])).toString();
}

describe('Archive Flow Integration', () => {
  let stack: TestStack;
  let app: FastifyInstance;
  let storage: S3Client;
  let subjectId: Types.ObjectId;

  beforeAll(async () => {
    stack = await startTestStack();
    applyTestEnvironment(stack.config);

    app = fastify({ logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();

    storage = new S3Client({
      credentials: {
        accessKeyId: stack.config.AWS_ACCESS_KEY_ID,
        secretAccessKey: stack.config.AWS_SECRET_ACCESS_KEY,
      },
      endpoint: stack.config.LOCALSTACK_ENDPOINT,
      forcePathStyle: true,
      region: stack.config.AWS_REGION,
    });

    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'Archive Subject',
      search: 'Archive Subject',
      uf_subject_code: ['ARC001'],
    });
    subjectId = subject._id;

    await UserModel.findOneAndUpdate(
      { email: MOODLE_ARCHIVE_TEST_EMAIL },
      { $set: { active: true, confirmed: true, ra: 990_001 } },
      { upsert: true }
    );
  });

  afterAll(async () => {
    moodleMock.cleanup();
    await ComponentArchiveModel.deleteMany({});
    await ComponentModel.deleteMany({
      season: { $in: [SINGLE_SEASON, MULTI_SEASON] },
    });
    await SubjectModel.deleteOne({ _id: subjectId });
    await UserModel.deleteMany({ email: MOODLE_ARCHIVE_TEST_EMAIL });
    await app.close();
    await stack.stop();
  });

  it('matches one component by code and stores the pdf bytes in s3', async () => {
    const component = await ComponentModel.create({
      alunos_matriculados: [],
      campus: 'sa',
      codigo: 'MCTA001-24',
      disciplina: 'Test Component',
      disciplina_id: 101,
      quad: 1,
      season: SINGLE_SEASON,
      subject: subjectId,
      turma: 'A1',
      turno: 'diurno',
      uf_cod_turma: 'DA1MCTA001-24SA',
      vagas: 40,
      year: 2024,
    });

    moodleMock.setupArchiveFlow(101, 'Full-Stack-Architecture-101 2024.1');

    const response = await app.inject({
      headers: { 'sess-key': 'mock-key', 'session-id': 'mock-id' },
      method: 'POST',
      url: '/v2/components/archives',
    });

    expect(response.statusCode).toBe(202);

    await waitForStoredArchives([component._id], 1);

    const key = `/archives/${component._id}/file.pdf`;
    expect(await readStoredObject(storage, key)).toBe(PDF_CONTENT);
  });

  it('replicates one archive per turma of a multi-turma shell', async () => {
    const componentIds: Types.ObjectId[] = [];
    const turmas = ['A4', 'A5', 'A6'];

    for (const turma of turmas) {
      const component = await ComponentModel.create({
        alunos_matriculados: [],
        campus: 'sa',
        codigo: 'BCJ0203-15',
        disciplina: 'Fenômenos Térmicos',
        disciplina_id: 202,
        quad: 2,
        season: MULTI_SEASON,
        subject: subjectId,
        turma,
        turno: 'diurno',
        uf_cod_turma: `DA${turma.slice(1)}BCJ0203-15SA`,
        vagas: 40,
        year: 2026,
      });
      componentIds.push(component._id);
    }

    moodleMock.setupArchiveFlow(
      202,
      'BCJ0203 - 2026.2 - Turmas DA4, DA5 e DA6'
    );

    const response = await app.inject({
      headers: { 'sess-key': 'mock-key', 'session-id': 'mock-id' },
      method: 'POST',
      url: '/v2/components/archives',
    });

    expect(response.statusCode).toBe(202);

    await waitForStoredArchives(componentIds, 3);

    const listed = await storage.send(
      new ListObjectsV2Command({
        Bucket: stack.config.AWS_BUCKET,
        Prefix: '/archives/',
      })
    );

    const keys: string[] = [];
    for (const object of listed.Contents ?? []) {
      keys.push(object.Key ?? '');
    }

    for (const componentId of componentIds) {
      const key = `/archives/${componentId}/file.pdf`;
      expect(keys).toContain(key);
      expect(await readStoredObject(storage, key)).toBe(PDF_CONTENT);
    }
  });
});
