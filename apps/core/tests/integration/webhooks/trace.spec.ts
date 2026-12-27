import { randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { buildApp } from '@/app.js';
import { JOB_NAMES } from '@/constants.js';
import { jobManager } from '@/utils/job-manager.js';

let stack: TestStack;
let app: FastifyInstance;

async function findJobByDeliveryId(queueName: string, deliveryId: string) {
  const jobs = (await jobManager.get().getQueue(queueName)?.getJobs()) ?? [];

  for (const job of jobs) {
    if (job?.data.deliveryId === deliveryId) {
      return job;
    }
  }

  return null;
}

describe('UFABC Parser webhook trace', () => {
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
  });

  afterAll(async () => {
    await app.close();
    await stack.stop();
  });

  it('carries the trace id of the request to the last job of the flow', async () => {
    const globalTraceId = randomUUID();
    const deliveryId = randomUUID();
    const timestamp = new Date().toISOString();

    const response = await app.inject({
      headers: {
        'global-trace-id': globalTraceId,
        'x-api-key': app.config.UFABC_PARSER_WEBHOOK_SECRET,
        'x-webhook-delivery-id': deliveryId,
        'x-webhook-event': 'teacher.created',
        'x-webhook-timestamp': timestamp,
      },
      method: 'POST',
      payload: {
        data: {
          name: `Docente ${deliveryId}`,
          siape: deliveryId,
          teacherKey: randomUUID(),
        },
        deliveryId,
        event: 'teacher.created',
        timestamp,
      },
      url: '/v2/webhooks/ufabc-parser',
    });

    expect(response.statusCode).toBe(200);

    const teacherJob = await vi.waitFor(
      async () => {
        const job = await findJobByDeliveryId(
          JOB_NAMES.TEACHER_CREATED,
          deliveryId
        );
        expect(job).not.toBeNull();
        return job;
      },
      { interval: 100, timeout: 15_000 }
    );

    expect(teacherJob?.data.globalTraceId).toBe(globalTraceId);
  });
});
