import { randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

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
const testRun = randomUUID();
const testTeacherIds: string[] = [];
const testTeacherKeys: string[] = [];

async function createTeacher(teacher: {
  alias?: string[];
  externalKey?: string;
  name: string;
  siape?: string;
}) {
  const created = await TeacherModel.create(teacher);
  testTeacherIds.push(created._id.toString());
  return created;
}

function createTeacherKey() {
  const teacherKey = randomUUID();
  testTeacherKeys.push(teacherKey);
  return teacherKey;
}

function buildTeacherCreatedJobData(payload: TeacherCreatedPayload) {
  return {
    data: payload,
    deliveryId: randomUUID(),
    event: 'teacher.created',
    timestamp: new Date().toISOString(),
  };
}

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
    await app.close();
    await stack.stop();
  });

  afterEach(async () => {
    await TeacherModel.deleteMany({
      $or: [
        { _id: { $in: testTeacherIds } },
        { externalKey: { $in: testTeacherKeys } },
      ],
    });
  });

  it('updates a teacher already linked by the same externalKey', async () => {
    const teacherKey = createTeacherKey();
    const teacher = await createTeacher({
      externalKey: teacherKey,
      name: `Professor Teste Um ${testRun}`,
    });

    await runTeacherCreatedJob({
      name: `Professor Teste Um Atualizado ${testRun}`,
      siape: `1000001-${testRun}`,
      teacherKey,
    });

    const updated = await TeacherModel.findById(teacher._id).lean();
    expect(updated?.name).toBe(`Professor Teste Um Atualizado ${testRun}`);
    expect(updated?.siape).toBe(`1000001-${testRun}`);
    expect(updated?.externalKey).toBe(teacherKey);
  });

  it('links an unlinked teacher that matches by siape', async () => {
    const teacherKey = createTeacherKey();
    const teacher = await createTeacher({
      name: `Professor Teste Dois ${testRun}`,
      siape: `1000002-${testRun}`,
    });

    await runTeacherCreatedJob({
      name: `Professor Teste Dois ${testRun}`,
      siape: `1000002-${testRun}`,
      teacherKey,
    });

    const updated = await TeacherModel.findById(teacher._id).lean();
    expect(updated?.externalKey).toBe(teacherKey);
    expect(updated?.siape).toBe(`1000002-${testRun}`);
    expect(updated?.alias).toContain(`professor teste dois ${testRun}`);
  });

  it('fails when the siape belongs to a teacher linked to another externalKey', async () => {
    const teacherKey = createTeacherKey();
    const otherTeacherKey = createTeacherKey();
    const teacher = await createTeacher({
      externalKey: otherTeacherKey,
      name: `Professor Teste Tres ${testRun}`,
      siape: `1000003-${testRun}`,
    });

    const error = await captureJobError({
      name: `Professor Teste Tres ${testRun}`,
      siape: `1000003-${testRun}`,
      teacherKey,
    });

    expect(error?.message).toBe(
      `Teacher link conflict (externalKey) for teacherKey ${teacherKey}`
    );
    expect(error?.message).not.toContain('Professor');
    expect(error?.message).not.toContain('1000003');

    const unchanged = await TeacherModel.findById(teacher._id).lean();
    expect(unchanged?.externalKey).toBe(otherTeacherKey);
    expect(unchanged?.name).toBe(`professor teste tres ${testRun}`);
    expect(unchanged?.alias).toEqual([]);
    expect(await TeacherModel.countDocuments({ externalKey: teacherKey })).toBe(
      0
    );
  });

  it('links an unlinked teacher matched by alias', async () => {
    const teacherKey = createTeacherKey();
    const teacher = await createTeacher({
      alias: [`professor teste quatro apelido ${testRun}`],
      name: `Professor Teste Quatro ${testRun}`,
    });

    await runTeacherCreatedJob({
      name: `Professor Teste Quatro Apelido ${testRun}`,
      siape: `1000004-${testRun}`,
      teacherKey,
    });

    const updated = await TeacherModel.findById(teacher._id).lean();
    expect(updated?.externalKey).toBe(teacherKey);
    expect(updated?.siape).toBe(`1000004-${testRun}`);
    expect(updated?.name).toBe(`Professor Teste Quatro Apelido ${testRun}`);
  });

  it('fails when two unlinked teachers share the same normalized name', async () => {
    const teacherKey = createTeacherKey();
    const firstTeacher = await createTeacher({
      name: `Professor Teste Cinco ${testRun}`,
    });
    const secondTeacher = await createTeacher({
      name: `PROFESSOR TESTE CINCO ${testRun}`,
    });

    const error = await captureJobError({
      name: `Professor Teste Cinco ${testRun}`,
      siape: `1000005-${testRun}`,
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
    expect(await TeacherModel.countDocuments({ externalKey: teacherKey })).toBe(
      0
    );
  });

  it('does not link a teacher whose name is only similar', async () => {
    const teacherKey = createTeacherKey();
    const existingTeacher = await createTeacher({
      name: `Professor Teste Seis ${testRun}`,
    });

    await runTeacherCreatedJob({
      name: `Professor Teste Seix ${testRun}`,
      siape: `1000006-${testRun}`,
      teacherKey,
    });

    const unchanged = await TeacherModel.findById(existingTeacher._id).lean();
    expect(unchanged?.externalKey).toBeUndefined();
    expect(unchanged?.alias).toEqual([]);

    const created = await TeacherModel.findOne({
      externalKey: teacherKey,
    }).lean();
    expect(created?.name).toBe(`professor teste seix ${testRun}`);
    expect(created?.siape).toBe(`1000006-${testRun}`);
  });

  it('creates a teacher when nothing matches', async () => {
    const teacherKey = createTeacherKey();

    await runTeacherCreatedJob({
      name: `Professor Teste Sete ${testRun}`,
      siape: `1000007-${testRun}`,
      teacherKey,
    });

    const created = await TeacherModel.findOne({
      externalKey: teacherKey,
    }).lean();
    expect(created?.name).toBe(`professor teste sete ${testRun}`);
    expect(created?.siape).toBe(`1000007-${testRun}`);
    expect(created?.externalKey).toBe(teacherKey);
  });
});
