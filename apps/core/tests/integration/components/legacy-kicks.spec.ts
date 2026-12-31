import { randomInt, randomUUID } from 'node:crypto';

import { startTestStack, type TestStack } from '@next/testing/containers';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '@/app.js';
import {
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_SCOPE,
} from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';
import { StudentModel } from '@/models/Student.js';

const SEASON = '2024:3';

describe('GET /entities/components/:componentId/kicks', () => {
  const componentId = randomInt(100_000, 999_999);
  const studentId = randomInt(11_000_000, 11_999_999);
  const login = `student.${randomUUID()}`;
  const url = `/entities/components/${componentId}/kicks`;

  let stack: TestStack;
  let app: FastifyInstance;

  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();

    await ComponentModel.create({
      alunos_matriculados: [studentId],
      campus: 'sbc',
      codigo: 'TEST-KICK',
      disciplina: 'Kick Test Subject',
      disciplina_id: componentId,
      obrigatorias: [1],
      quad: 3,
      season: SEASON,
      subject: new Types.ObjectId(),
      turma: 'A',
      turno: 'noturno',
      uf_cod_turma: `KICK-${randomUUID()}`,
      vagas: 40,
      year: 2024,
    });
    await StudentModel.create({
      aluno_id: studentId,
      cursos: [
        {
          cp: 5,
          id_curso: 1,
          ind_afinidade: 10,
          nome_curso: 'Course A',
          turno: 'Noturno',
        },
      ],
      login,
      ra: randomInt(21_000_000, 21_999_999),
      season: SEASON,
    });
  });

  afterAll(async () => {
    await ComponentModel.deleteOne({ disciplina_id: componentId });
    await StudentModel.deleteOne({ aluno_id: studentId });
    await app.close();
    await stack.stop();
  });

  it('rejects a request without a student session', async () => {
    const response = await app.inject({
      query: { season: SEASON, studentId: String(studentId) },
      url,
    });

    expect(response.statusCode).toBe(401);
  });

  it('lists the kicks for a signed-in student', async () => {
    const token = app.jwt.student.sign({
      aud: STUDENT_SESSION_AUDIENCE,
      ra: '21000000',
      scope: STUDENT_SESSION_SCOPE,
      src: 'matricula',
      sub: login,
    });
    const response = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      query: { season: SEASON, studentId: String(studentId) },
      url,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject([{ studentId }]);
  });
});
