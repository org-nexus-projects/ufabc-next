import { randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { buildApp } from '@/app.js';
import { JOB_NAMES } from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';
import { jobManager } from '@/utils/job-manager.js';

const SEASON = '2027:1';
const EVENT = 'component.enrollments_updated';

type Enrollments = {
  capturedAt: string;
  componentKey: string;
  studentIds: number[];
};

let stack: TestStack;
let app: FastifyInstance;

async function createComponent() {
  const componentKey = randomUUID();
  await ComponentModel.create({
    campus: 'sa',
    codigo: 'BCM0504-15',
    disciplina: 'Natureza da Informação',
    origin_key: componentKey,
    quad: 1,
    season: SEASON,
    subject: new Types.ObjectId(),
    turma: 'A1',
    turno: 'diurno',
    uf_cod_turma: `DA1BCM0504-15SA-${componentKey}`,
    vagas: 40,
    year: 2027,
  });

  return componentKey;
}

async function deliverEnrollments(enrollments: Enrollments) {
  const deliveryId = randomUUID();
  const timestamp = new Date().toISOString();

  return await app.inject({
    headers: {
      'x-api-key': app.config.UFABC_PARSER_WEBHOOK_SECRET,
      'x-webhook-delivery-id': deliveryId,
      'x-webhook-event': EVENT,
      'x-webhook-timestamp': timestamp,
    },
    method: 'POST',
    payload: {
      data: { ...enrollments, season: SEASON },
      deliveryId,
      event: EVENT,
      timestamp,
    },
    url: '/v2/webhooks/ufabc-parser',
  });
}

async function waitForJob({ capturedAt, componentKey }: Enrollments) {
  return await vi.waitFor(
    async () => {
      const queue = jobManager
        .get()
        .getQueue(JOB_NAMES.UPDATE_COMPONENT_ENROLLMENTS);
      const jobs = (await queue?.getJobs(['completed', 'delayed'])) ?? [];

      for (const job of jobs) {
        const isSameComponent = job.data.componentKey === componentKey;
        if (isSameComponent && job.data.capturedAt === capturedAt) {
          return job;
        }
      }

      throw new Error('Job has not run yet');
    },
    { interval: 100, timeout: 15_000 }
  );
}

describe('component.enrollments_updated webhook', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    await ComponentModel.deleteMany({ season: SEASON });
    await app.close();
    await stack.stop();
  });

  it('replaces the enrolled students of the component', async () => {
    const componentKey = await createComponent();
    const first = {
      capturedAt: '2026-12-27T02:00:00.000Z',
      componentKey,
      studentIds: [1001, 1002],
    };
    const second = {
      capturedAt: '2026-12-27T02:01:00.000Z',
      componentKey,
      studentIds: [1002, 1003, 1004],
    };

    const response = await deliverEnrollments(first);
    expect(response.statusCode).toBe(200);
    await waitForJob(first);
    await deliverEnrollments(second);
    await waitForJob(second);

    const component = await ComponentModel.findOne({
      origin_key: componentKey,
    }).lean();
    expect(component?.alunos_matriculados).toEqual([1002, 1003, 1004]);
  });

  it('ignores a delivery older than the saved list', async () => {
    const componentKey = await createComponent();
    const newer = {
      capturedAt: '2026-12-27T02:01:00.000Z',
      componentKey,
      studentIds: [1001],
    };
    const older = {
      capturedAt: '2026-12-27T02:00:00.000Z',
      componentKey,
      studentIds: [1001, 1002],
    };

    await deliverEnrollments(newer);
    await waitForJob(newer);
    await deliverEnrollments(older);
    const job = await waitForJob(older);

    expect(job.returnvalue).toEqual({ componentKey, updated: false });
    const component = await ComponentModel.findOne({
      origin_key: componentKey,
    }).lean();
    expect(component?.alunos_matriculados).toEqual([1001]);
  });

  it('retries later when the component does not exist yet', async () => {
    const enrollments = {
      capturedAt: '2026-12-27T02:00:00.000Z',
      componentKey: randomUUID(),
      studentIds: [1001],
    };

    await deliverEnrollments(enrollments);
    const job = await waitForJob(enrollments);

    expect(await job.getState()).toBe('delayed');
    expect(job.failedReason).toContain('not found');
  });
});
