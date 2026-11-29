import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { startTestStack, type TestStack } from '@next/testing/containers';
import { waitForJobCompletion } from '@next/testing/methods';
import { moodleMock } from '@next/testing/mocks';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

import { buildApp } from '../../../src/app.js';
import { JOB_NAMES } from '../../constants.js';

const PDF_CONTENT = 'PDF_DATA';

describe('Archive Flow Integration', () => {
  let stack: TestStack;
  let app: FastifyInstance;
  let storage: S3Client;

  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ logger: true });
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
  });

  afterAll(async () => {
    moodleMock.cleanup();
    await app.close();
    await stack.stop();
  });

  it('downloads the moodle pdf and stores its bytes in s3', async () => {
    const componentName = 'Full-Stack-Architecture-101';

    moodleMock.setupArchiveFlow(101, componentName);

    const res = await app.inject({
      method: 'POST',
      url: '/v2/components/archives',
      headers: { 'session-id': 'mock-id', 'sess-key': 'mock-key' },
    });
    expect(res.statusCode).toBe(202);

    const summaryQueue = app.manager.getQueue(
      JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_SUMMARY
    );
    await waitForJobCompletion(summaryQueue);

    const listed = await storage.send(
      new ListObjectsV2Command({
        Bucket: stack.config.AWS_BUCKET,
        Prefix: '/archives/',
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
        Bucket: stack.config.AWS_BUCKET,
        Key: storedKeys[0],
      })
    );

    expect(stored.ContentLength).toBe(Buffer.byteLength(PDF_CONTENT));
    expect(Buffer.concat(await Array.fromAsync(stored.Body)).toString()).toBe(
      PDF_CONTENT
    );
  });
});
