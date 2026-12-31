import { randomInt, randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { camelCase, startCase } from 'lodash-es';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { buildApp } from '@/app.js';
import { ComponentModel } from '@/models/Component.js';
import { EnrollmentModel } from '@/models/Enrollment.js';
import { SubjectModel } from '@/models/Subject.js';

const SEASON = '2025:1';

let stack: TestStack;
let app: FastifyInstance;

function buildComponent(overrides: Record<string, unknown> = {}) {
  return {
    UFCode: 'BCN0404-15',
    category: 'mandatory',
    class: '--',
    credits: 4,
    grade: 'A',
    name: `Subject ${randomUUID()}`,
    period: '1',
    status: 'APR',
    year: '2025',
    ...overrides,
  };
}

async function createOffering(overrides: Record<string, unknown> = {}) {
  return await ComponentModel.create({
    campus: 'sa',
    codigo: 'BCN0404-15',
    disciplina: `Subject ${randomUUID()}`,
    disciplina_id: randomInt(1, 1_000_000_000),
    quad: 1,
    season: SEASON,
    subject: new Types.ObjectId(),
    teoria: new Types.ObjectId(),
    turma: 'A1',
    turno: 'diurno',
    uf_cod_turma: `DA1${randomUUID()}SA`,
    vagas: 40,
    year: 2025,
    ...overrides,
  });
}

async function createSubject(name: string) {
  return await SubjectModel.create({
    creditos: 4,
    name,
    search: startCase(camelCase(name)),
    uf_subject_code: [randomUUID().slice(0, 8)],
  });
}

async function deliver(event: string, data: Record<string, unknown>) {
  const deliveryId = randomUUID();
  const timestamp = new Date().toISOString();

  const response = await app.inject({
    headers: {
      'x-api-key': app.config.UFABC_PARSER_WEBHOOK_SECRET,
      'x-webhook-delivery-id': deliveryId,
      'x-webhook-event': event,
      'x-webhook-timestamp': timestamp,
    },
    method: 'POST',
    payload: { data, deliveryId, event, timestamp },
    url: '/v2/webhooks/ufabc-parser',
  });

  expect(response.statusCode).toBe(200);
}

async function syncStudent(ra: number, components: object[]) {
  await deliver('student.synced', {
    coefficients: {
      ca: 4,
      caece: 0,
      caik: 0,
      cp: 0.5,
      cpece: 0,
      cr: 4,
      crece: 0,
      ik: 0,
      ikece: 0,
    },
    components,
    graduations: {
      completedExtensionCredits: 0,
      completedFreeCredits: 0,
      completedLimitedCredits: 0,
      completedMandatoryCredits: 0,
      completedTotalCredits: 0,
      course: 'Course Test',
      extensionCredits: 0,
      freeCredits: 4,
      limitedCredits: 4,
      mandatoryCredits: 12,
      shift: 'd',
      totalCredits: 20,
    },
    login: `student.${ra}`,
    ra: String(ra),
    student: {
      course: 'Course Test',
      name: 'Student Test',
      ra: String(ra),
      shift: 'd',
      startedAt: '2025.1',
    },
    timestamp: new Date().toISOString(),
  });
}

async function waitForEnrollments(ra: number, grades: Array<string | null>) {
  return await vi.waitFor(
    async () => {
      const enrollments = await EnrollmentModel.find({ ra })
        .sort({ season: 1, conceito: 1 })
        .lean();
      const savedGrades = [];
      for (const enrollment of enrollments) {
        savedGrades.push(enrollment.conceito);
      }

      expect(savedGrades).toEqual(grades);
      return enrollments;
    },
    { interval: 100, timeout: 15_000 }
  );
}

describe('enrollments sync', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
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

  it('keeps courses without a class code as separate enrollments', async () => {
    const ra = randomInt(1, 1_000_000_000);

    await syncStudent(ra, [
      buildComponent({ grade: 'A' }),
      buildComponent({ grade: 'B' }),
    ]);

    await waitForEnrollments(ra, ['A', 'B']);
  });

  it('matches the subject by name and never by code alone', async () => {
    const ra = randomInt(1, 1_000_000_000);
    const name = `Álgebra ${randomUUID()}`;
    const subject = await createSubject(name);
    const sameCodeSubject = await createSubject(`Subject ${randomUUID()}`);
    const [code] = sameCodeSubject.uf_subject_code;

    await syncStudent(ra, [
      buildComponent({ UFCode: `${code}-15`, grade: 'A', name }),
      buildComponent({ UFCode: `${code}-15`, grade: 'B' }),
    ]);

    const [known, unknown] = await waitForEnrollments(ra, ['A', 'B']);
    expect(known.subject).toEqual(subject._id);
    expect(unknown.subject).toBeUndefined();
  });

  it('fills the class details of a new enrollment from its offering', async () => {
    const ra = randomInt(1, 1_000_000_000);
    const offering = await createOffering();

    await syncStudent(ra, [
      buildComponent({
        class: offering.uf_cod_turma,
        name: offering.disciplina,
      }),
    ]);

    const [enrollment] = await waitForEnrollments(ra, ['A']);
    expect(enrollment).toMatchObject({
      campus: 'sa',
      disciplina_id: offering.disciplina_id,
      mainTeacher: offering.teoria,
      subject: offering.subject,
      teoria: offering.teoria,
      turno: 'diurno',
    });
  });

  it('saves the coefficients the student had before each term', async () => {
    const ra = randomInt(1, 1_000_000_000);

    await syncStudent(ra, [
      buildComponent({ grade: 'B' }),
      buildComponent({ grade: 'D' }),
      buildComponent({ grade: 'A', period: '2' }),
    ]);

    const [first, , second] = await waitForEnrollments(ra, ['B', 'D', 'A']);
    expect(first.cr_acumulado).toBeNull();
    expect(second).toMatchObject({
      ca_acumulado: 2,
      cp_acumulado: 0.4,
      cr_acumulado: 2,
    });
  });

  it('saves the enrollment when the class code has no known campus', async () => {
    const ra = randomInt(1, 1_000_000_000);

    await syncStudent(ra, [buildComponent({ class: 'DA1NHBQ004-' })]);

    const [enrollment] = await waitForEnrollments(ra, ['A']);
    expect(enrollment.uf_cod_turma).toBe('DA1NHBQ004-');
    expect(enrollment.campus).toBeUndefined();
  });

  it('keeps grade, coefficients and teacher when a class is settled', async () => {
    const ra = randomInt(1, 1_000_000_000);
    const teacherId = new Types.ObjectId();
    const offering = await createOffering({ teoria: null });
    const newOffering = await createOffering();
    await EnrollmentModel.create({
      ca_acumulado: 3,
      conceito: 'B',
      cp_acumulado: 0.4,
      cr_acumulado: 2.5,
      disciplina: offering.disciplina,
      mainTeacher: teacherId,
      quad: 1,
      ra,
      season: SEASON,
      teoria: teacherId,
      uf_cod_turma: offering.uf_cod_turma,
      year: 2025,
    });

    await deliver('class.settled', {
      classes: [offering.uf_cod_turma, newOffering.uf_cod_turma],
      ra: String(ra),
      season: SEASON,
      tenantId: 1,
    });

    const [created, existing] = await waitForEnrollments(ra, [null, 'B']);
    expect(created.mainTeacher).toEqual(newOffering.teoria);
    expect(existing).toMatchObject({
      ca_acumulado: 3,
      cp_acumulado: 0.4,
      cr_acumulado: 2.5,
      disciplina_id: offering.disciplina_id,
      mainTeacher: teacherId,
      subject: offering.subject,
      teoria: teacherId,
    });
  });
});
