import { randomInt, randomUUID } from 'node:crypto';

import { currentQuad } from '@next/utils';
import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '@/app.js';
import { HistoryModel } from '@/models/History.js';
import { StudentModel } from '@/models/Student.js';
import { UserModel } from '@/models/User.js';

let stack: TestStack;
let app: FastifyInstance;
const testRas: number[] = [];

describe('Students v2', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    await HistoryModel.deleteMany({ ra: { $in: testRas } });
    await StudentModel.deleteMany({ ra: { $in: testRas } });
    await UserModel.deleteMany({ ra: { $in: testRas } });
    await app.close();
    await stack.stop();
  });

  it('updates matricula data and returns trimmed history components', async () => {
    const ra = randomInt(11_000_000, 19_999_999);
    testRas.push(ra);
    const login = `student.${randomUUID()}`;
    const season = currentQuad();
    const graduationId = randomInt(100, 999);

    await UserModel.create({
      confirmed: true,
      email: `${login}@aluno.ufabc.edu.br`,
      ra,
    });
    await StudentModel.create({
      aluno_id: 111,
      cursos: [
        {
          cp: 1,
          cr: 1,
          id_curso: 999,
          ind_afinidade: 0.5,
          nome_curso: 'Course Test',
          turno: 'Matutino',
        },
      ],
      login,
      ra,
      season,
    });
    await HistoryModel.create({
      curso: 'course test',
      disciplinas: [
        {
          ano: 2025,
          categoria: 'Obrigatória',
          codigo: 'TEST001',
          conceito: 'A',
          creditos: 4,
          disciplina: 'Subject A',
          periodo: '1',
          situacao: 'Aprovado',
          turma: 'A',
        },
        {
          ano: 2025,
          categoria: 'Obrigatória',
          codigo: 'TEST002',
          conceito: 'F',
          creditos: 4,
          disciplina: 'Subject B',
          periodo: '2',
          situacao: 'Reprovado',
          turma: 'B',
        },
      ],
      ra,
    });

    const response = await app.inject({
      headers: { 'session-id': randomUUID() },
      method: 'PUT',
      payload: {
        graduationId,
        login,
        studentId: 222,
      },
      url: '/v2/students',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      components: [
        { conceito: 'A', disciplina: 'Subject A' },
        { conceito: 'F', disciplina: 'Subject B' },
      ],
      studentId: 222,
    });

    const updatedStudent = await StudentModel.findOne({ ra, season }).lean();
    expect(updatedStudent?.aluno_id).toBe(222);
    expect(updatedStudent?.cursos[0].id_curso).toBe(graduationId);

    const getResponse = await app.inject({
      headers: {
        login,
        'session-id': randomUUID(),
      },
      method: 'GET',
      url: '/v2/students',
    });

    expect(getResponse.statusCode).toBe(200);
    expect(getResponse.json()).toMatchObject({
      graduations: [
        {
          affinity: 0.5,
          cp: 1,
          cr: 1,
          name: 'Course Test',
          shift: 'Matutino',
        },
      ],
      ra,
    });
  });

  it('returns not found when the student record is missing', async () => {
    const response = await app.inject({
      headers: { 'session-id': randomUUID() },
      method: 'PUT',
      payload: {
        graduationId: 123,
        login: `missing.${randomUUID()}`,
        studentId: 333,
      },
      url: '/v2/students',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      code: 'NEX0037',
      statusCode: 404,
    });
  });
});
