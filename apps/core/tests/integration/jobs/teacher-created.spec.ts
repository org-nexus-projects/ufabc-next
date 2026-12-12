import { randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../../../src/app.js';
import { teacherCreatedJob } from '../../../src/jobs/teacher-created.js';
import { TeacherModel } from '../../../src/models/Teacher.js';

type TeacherCreatedPayload = {
  teacherKey: string;
  name: string;
  siape: string;
};

type TeacherCreatedJobContext = {
  job: { data: Record<string, unknown> };
  app: FastifyInstance;
};

let stack: TestStack;
let app: FastifyInstance;
const previousJobsEnabled = process.env.NEXT_JOBS_ENABLED;

function buildTeacherCreatedJobData(payload: TeacherCreatedPayload) {
  return {
    data: payload,
    deliveryId: randomUUID(),
    event: 'teacher.created',
    timestamp: new Date().toISOString(),
  };
}

/**
 * The codebase has no precedent for dispatching a job inside an integration
 * spec, so the exported handler is called directly instead of polling a
 * BullMQ queue.
 */
async function runTeacherCreatedJob(payload: TeacherCreatedPayload) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- config.handler is generic; the spec only needs the fields the job reads.
  const handler = teacherCreatedJob.config.handler as unknown as
    | ((context: TeacherCreatedJobContext) => Promise<unknown>)
    | undefined;

  if (!handler) {
    throw new Error('teacher.created job has no handler');
  }

  return await handler({
    app,
    job: { data: buildTeacherCreatedJobData(payload) },
  });
}

async function captureJobError(payload: TeacherCreatedPayload) {
  try {
    await runTeacherCreatedJob(payload);
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }

  return null;
}

describe('teacher.created job', () => {
  beforeAll(async () => {
    process.env.NEXT_JOBS_ENABLED = 'false';
    stack = await startTestStack();
    app = fastify({ logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    if (previousJobsEnabled === undefined) {
      delete process.env.NEXT_JOBS_ENABLED;
    } else {
      process.env.NEXT_JOBS_ENABLED = previousJobsEnabled;
    }
    await TeacherModel.deleteMany({});
    await app.close();
    await stack.stop();
  });

  beforeEach(async () => {
    await TeacherModel.deleteMany({});
  });

  it('updates a teacher already linked by the same externalKey', async () => {
    const teacherKey = randomUUID();
    const teacher = await TeacherModel.create({
      externalKey: teacherKey,
      name: 'Professor Teste Um',
    });

    await runTeacherCreatedJob({
      name: 'Professor Teste Um Atualizado',
      siape: '1000001',
      teacherKey,
    });

    const updated = await TeacherModel.findById(teacher._id).lean();
    expect(updated?.name).toBe('Professor Teste Um Atualizado');
    expect(updated?.siape).toBe('1000001');
    expect(updated?.externalKey).toBe(teacherKey);
  });

  it('links an unlinked teacher that matches by siape', async () => {
    const teacherKey = randomUUID();
    const teacher = await TeacherModel.create({
      name: 'Professor Teste Dois',
      siape: '1000002',
    });

    await runTeacherCreatedJob({
      name: 'Professor Teste Dois',
      siape: '1000002',
      teacherKey,
    });

    const updated = await TeacherModel.findById(teacher._id).lean();
    expect(updated?.externalKey).toBe(teacherKey);
    expect(updated?.siape).toBe('1000002');
    expect(updated?.alias).toContain('professor teste dois');
  });

  it('fails when the siape belongs to a teacher linked to another externalKey', async () => {
    const teacherKey = randomUUID();
    const otherTeacherKey = randomUUID();
    const teacher = await TeacherModel.create({
      externalKey: otherTeacherKey,
      name: 'Professor Teste Tres',
      siape: '1000003',
    });

    const error = await captureJobError({
      name: 'Professor Teste Tres',
      siape: '1000003',
      teacherKey,
    });

    expect(error?.message).toBe(
      `Teacher link conflict (externalKey) for teacherKey ${teacherKey}`
    );
    expect(error?.message).not.toContain('Professor');
    expect(error?.message).not.toContain('1000003');

    const unchanged = await TeacherModel.findById(teacher._id).lean();
    expect(unchanged?.externalKey).toBe(otherTeacherKey);
    expect(unchanged?.name).toBe('professor teste tres');
    expect(unchanged?.alias).toEqual([]);
    expect(await TeacherModel.countDocuments()).toBe(1);
  });

  it('links an unlinked teacher matched by alias', async () => {
    const teacherKey = randomUUID();
    const teacher = await TeacherModel.create({
      alias: ['professor teste quatro apelido'],
      name: 'Professor Teste Quatro',
    });

    await runTeacherCreatedJob({
      name: 'Professor Teste Quatro Apelido',
      siape: '1000004',
      teacherKey,
    });

    const updated = await TeacherModel.findById(teacher._id).lean();
    expect(updated?.externalKey).toBe(teacherKey);
    expect(updated?.siape).toBe('1000004');
    expect(updated?.name).toBe('Professor Teste Quatro Apelido');
  });

  it('fails when two unlinked teachers share the same normalized name', async () => {
    const teacherKey = randomUUID();
    const firstTeacher = await TeacherModel.create({
      name: 'Professor Teste Cinco',
    });
    const secondTeacher = await TeacherModel.create({
      name: 'PROFESSOR TESTE CINCO',
    });

    const error = await captureJobError({
      name: 'Professor Teste Cinco',
      siape: '1000005',
      teacherKey,
    });

    expect(error?.message).toBe(
      `Teacher link conflict (duplicate name) for teacherKey ${teacherKey}`
    );

    for (const teacher of [firstTeacher, secondTeacher]) {
      const unchanged = await TeacherModel.findById(teacher._id).lean();
      expect(unchanged?.externalKey).toBeUndefined();
      expect(unchanged?.alias).toEqual([]);
    }
    expect(await TeacherModel.countDocuments()).toBe(2);
  });

  it('does not link a teacher whose name is only similar', async () => {
    const teacherKey = randomUUID();
    const existingTeacher = await TeacherModel.create({
      name: 'Professor Teste Seis',
    });

    await runTeacherCreatedJob({
      name: 'Professor Teste Seix',
      siape: '1000006',
      teacherKey,
    });

    const unchanged = await TeacherModel.findById(existingTeacher._id).lean();
    expect(unchanged?.externalKey).toBeUndefined();
    expect(unchanged?.alias).toEqual([]);

    const created = await TeacherModel.findOne({
      externalKey: teacherKey,
    }).lean();
    expect(created?.name).toBe('professor teste seix');
    expect(created?.siape).toBe('1000006');
    expect(await TeacherModel.countDocuments()).toBe(2);
  });

  it('creates a teacher when nothing matches', async () => {
    const teacherKey = randomUUID();

    await runTeacherCreatedJob({
      name: 'Professor Teste Sete',
      siape: '1000007',
      teacherKey,
    });

    const created = await TeacherModel.findOne({
      externalKey: teacherKey,
    }).lean();
    expect(created?.name).toBe('professor teste sete');
    expect(created?.siape).toBe('1000007');
    expect(created?.externalKey).toBe(teacherKey);
  });
});
