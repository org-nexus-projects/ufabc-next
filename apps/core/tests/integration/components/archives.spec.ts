import { randomUUID } from 'node:crypto';

import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { startTestStack, type TestStack } from '@next/testing/containers';
import { parserMock } from '@next/testing/mocks';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { buildApp } from '@/app.js';
import { Config } from '@/config.js';
import {
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_SCOPE,
} from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';
import { ComponentArchiveModel } from '@/models/ComponentArchive.js';

const EVENT = 'parser.component_file.status_change';
const LOGIN = 'aluno.teste';
const SEASON = '2027:1';

type FileChange = {
  checksum?: string;
  componentFileKey: string;
  componentKey: string;
  fileUrl?: string;
  occurredAt: string;
  status: 'removed' | 'replaced' | 'stored';
};

describe('component archives', () => {
  let stack: TestStack;
  let app: FastifyInstance;
  let storage: S3Client;

  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
    await ComponentArchiveModel.init();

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
    parserMock.cleanup();
    await ComponentModel.deleteMany({ season: SEASON });
    await app.close();
    await stack.stop();
  });

  async function createComponent() {
    const componentKey = randomUUID();
    const component = await ComponentModel.create({
      campus: 'sa',
      codigo: 'MCTA001-24',
      disciplina: 'Algoritmos',
      origin_key: componentKey,
      quad: 1,
      season: SEASON,
      subject: new Types.ObjectId(),
      turma: 'A',
      turno: 'diurno',
      uf_cod_turma: `DAMCTA001-24SA-${componentKey}`,
      vagas: 40,
      year: 2027,
    });

    return { componentId: component._id, componentKey };
  }

  async function requestArchives(sessionId: string) {
    const studentToken = app.jwt.student.sign({
      aud: STUDENT_SESSION_AUDIENCE,
      ra: '11202300000',
      scope: STUDENT_SESSION_SCOPE,
      src: 'moodle',
      sub: LOGIN,
    });

    return await app.inject({
      headers: {
        authorization: `Bearer ${studentToken}`,
        'sess-key': 'sess-key',
        'session-id': sessionId,
      },
      method: 'POST',
      url: '/v2/components/archives',
    });
  }

  async function deliverChange(change: FileChange) {
    const response = await app.inject({
      headers: {
        'x-api-key': app.config.UFABC_PARSER_WEBHOOK_SECRET,
        'x-webhook-delivery-id': randomUUID(),
        'x-webhook-event': EVENT,
        'x-webhook-timestamp': new Date().toISOString(),
      },
      method: 'POST',
      payload: {
        componentFileKey: change.componentFileKey,
        data: {
          checksum: change.checksum ?? 'checksum',
          componentKey: change.componentKey,
          fileUrl: change.fileUrl ?? 'https://moodle.test/file.pdf',
          linkUrl: 'https://moodle.test/view?id=1',
          name: 'lista 1.pdf',
          origin: 'moodle',
          previousStatus: null,
          reason: null,
          season: SEASON,
          status: change.status,
          ufClassroomCode: 'DAMCTA001-24SA',
        },
        eventKey: randomUUID(),
        eventType: EVENT,
        occurredAt: change.occurredAt,
      },
      url: '/v2/webhooks/ufabc-parser',
    });

    expect(response.statusCode).toBe(200);
  }

  async function waitForArchive(
    componentFileKey: string,
    expected: Record<string, unknown>
  ) {
    return await vi.waitFor(
      async () => {
        const archive = await ComponentArchiveModel.findOne({
          component_file_key: componentFileKey,
        }).lean();
        expect(archive).toMatchObject(expected);
        return archive;
      },
      { interval: 100, timeout: 15_000 }
    );
  }

  it('starts the sync on the parser with the login of the student', async () => {
    const sessionId = randomUUID();
    const sync = parserMock.setupFilesSync(
      Config.UFABC_PARSER_URL,
      {
        credentials: { sessKey: 'sess-key', sessionId },
        login: LOGIN,
        provider: 'moodle',
      },
      { status: 202 }
    );

    const response = await requestArchives(sessionId);

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({ status: 'success' });
    expect(sync.isDone()).toBe(true);
  });

  it('answers 401 when the session expired', async () => {
    const sessionId = randomUUID();
    parserMock.setupFilesSync(
      Config.UFABC_PARSER_URL,
      {
        credentials: { sessKey: 'sess-key', sessionId },
        login: LOGIN,
        provider: 'moodle',
      },
      { code: 'UFP0056', status: 401 }
    );

    const response = await requestArchives(sessionId);

    expect(response.statusCode).toBe(401);
  });

  it('copies a stored file to s3 and hides it once removed', async () => {
    const { componentId, componentKey } = await createComponent();
    const componentFileKey = randomUUID();
    parserMock.setupFileDownload(Config.UFABC_PARSER_URL, {
      componentFileKey,
      componentKey,
      content: 'PDF_DATA',
    });

    await deliverChange({
      componentFileKey,
      componentKey,
      occurredAt: '2027-01-02T10:00:00.000Z',
      status: 'stored',
    });

    const archive = await waitForArchive(componentFileKey, {
      component: componentId,
      file_name: 'lista 1.pdf',
      source: 'moodle',
      status: 'stored',
    });
    const stored = await storage.send(
      new GetObjectCommand({
        Bucket: app.config.AWS_BUCKET,
        Key: archive?.s3_key ?? '',
      })
    );
    expect(await stored.Body?.transformToString()).toBe('PDF_DATA');

    await deliverChange({
      componentFileKey,
      componentKey,
      occurredAt: '2027-01-02T11:00:00.000Z',
      status: 'removed',
    });
    await waitForArchive(componentFileKey, { status: 'deleted' });

    await deliverChange({
      componentFileKey,
      componentKey,
      occurredAt: '2027-01-02T10:00:00.000Z',
      status: 'stored',
    });
    await deliverChange({
      componentFileKey,
      componentKey,
      occurredAt: '2027-01-02T12:00:00.000Z',
      status: 'removed',
    });
    const removedArchive = await waitForArchive(componentFileKey, {
      last_event_at: new Date('2027-01-02T12:00:00.000Z'),
      status: 'deleted',
    });
    const statuses = [];
    for (const event of removedArchive?.timeline ?? []) {
      statuses.push(event.status);
    }
    expect(statuses).toEqual(['created', 'stored', 'deleted', 'deleted']);
  });

  it('links a file that was already saved without downloading it', async () => {
    const { componentId, componentKey } = await createComponent();
    const componentFileKey = randomUUID();
    const savedArchive = await ComponentArchiveModel.create({
      checksum: 'saved-checksum',
      component: componentId,
      original_url: 'https://moodle.test/old.pdf',
      s3_key: '/archives/old.pdf',
      source: 'moodle',
      status: 'stored',
    });

    await deliverChange({
      checksum: 'saved-checksum',
      componentFileKey,
      componentKey,
      occurredAt: '2027-01-02T10:00:00.000Z',
      status: 'stored',
    });

    await waitForArchive(componentFileKey, {
      _id: savedArchive._id,
      s3_key: '/archives/old.pdf',
      status: 'stored',
    });
  });

  it('keeps the new file when the replaced one had the same url', async () => {
    const { componentId, componentKey } = await createComponent();
    const oldFileKey = randomUUID();
    const newFileKey = randomUUID();
    await ComponentArchiveModel.create({
      checksum: 'old-checksum',
      component: componentId,
      component_file_key: oldFileKey,
      last_event_at: new Date('2027-01-01T10:00:00.000Z'),
      original_url: 'https://moodle.test/file.pdf',
      s3_key: '/archives/old.pdf',
      source: 'moodle',
      status: 'stored',
    });
    parserMock.setupFileDownload(Config.UFABC_PARSER_URL, {
      componentFileKey: newFileKey,
      componentKey,
      content: 'NEW_PDF',
    });

    await deliverChange({
      componentFileKey: oldFileKey,
      componentKey,
      occurredAt: '2027-01-02T10:00:01.000Z',
      status: 'replaced',
    });
    await waitForArchive(oldFileKey, { status: 'deleted' });

    await deliverChange({
      checksum: 'new-checksum',
      componentFileKey: newFileKey,
      componentKey,
      occurredAt: '2027-01-02T10:00:00.000Z',
      status: 'stored',
    });
    await waitForArchive(newFileKey, {
      checksum: 'new-checksum',
      status: 'stored',
    });
    expect(
      await ComponentArchiveModel.countDocuments({ component: componentId })
    ).toBe(1);
  });
});
