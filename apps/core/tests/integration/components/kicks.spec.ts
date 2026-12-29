import { randomInt, randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '@/app.js';
import { ComponentModel } from '@/models/Component.js';
import { StudentModel } from '@/models/Student.js';

const SEASON = '2024:3';

let stack: TestStack;
let app: FastifyInstance;

describe('GET /v2/components/:componentId/kicks', () => {
  const disciplinaId = randomInt(100_000, 999_999);
  const studentId = randomInt(50_000, 99_999);
  const studentA = randomInt(11_000_000, 11_999_999);
  const studentB = randomInt(12_000_000, 12_999_999);
  const studentC = randomInt(13_000_000, 13_999_999);

  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();

    await ComponentModel.create({
      alunos_matriculados: [studentA, studentB, studentC],
      before_kick: [],
      after_kick: [],
      campus: 'sbc',
      codigo: 'TEST-KICK',
      disciplina: 'Kick Test Subject',
      disciplina_id: disciplinaId,
      obrigatorias: [1, 2],
      quad: 1,
      season: SEASON,
      subject: new Types.ObjectId(),
      teoria: null,
      turma: 'A',
      turno: 'noturno',
      uf_cod_turma: 'KICK-A',
      vagas: 40,
      year: 2025,
    });

    await StudentModel.create([
      {
        aluno_id: studentA,
        cursos: [
          {
            cp: 5,
            id_curso: 1,
            ind_afinidade: 10,
            nome_curso: 'Course A',
            turno: 'Noturno',
          },
        ],
        login: `student.a.${randomUUID()}`,
        ra: randomInt(21_000_000, 21_999_999),
        season: SEASON,
      },
      {
        aluno_id: studentB,
        cursos: [
          {
            cp: 7,
            id_curso: 2,
            ind_afinidade: 2,
            nome_curso: 'Course B',
            turno: 'Noturno',
          },
        ],
        login: `student.b.${randomUUID()}`,
        ra: randomInt(22_000_000, 22_999_999),
        season: SEASON,
      },
      {
        aluno_id: studentC,
        cursos: [
          {
            cp: 9,
            id_curso: 3,
            ind_afinidade: 5,
            nome_curso: 'Course C',
            turno: 'Matutino',
          },
        ],
        login: `student.c.${randomUUID()}`,
        ra: randomInt(23_000_000, 23_999_999),
        season: SEASON,
      },
      {
        aluno_id: studentId,
        cursos: [
          {
            cp: 6,
            id_curso: 1,
            ind_afinidade: 4,
            nome_curso: 'Viewer Course',
            turno: 'Matutino',
          },
        ],
        login: `viewer.${randomUUID()}`,
        ra: randomInt(24_000_000, 24_999_999),
        season: SEASON,
      },
    ]);
  });

  afterAll(async () => {
    await ComponentModel.deleteMany({ disciplina_id: disciplinaId });
    await StudentModel.deleteMany({
      aluno_id: { $in: [studentA, studentB, studentC, studentId] },
    });
    await app.close();
    await stack.stop();
  });

  it('returns sorted kick projections for the component', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { season: SEASON, studentId },
      url: `/v2/components/${disciplinaId}/kicks`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        cp: 5,
        cr: '-',
        curso: 'Course A',
        ik: 10,
        reserva: true,
        studentId: studentA,
        turno: 'Noturno',
      },
      {
        cp: 7,
        cr: '-',
        curso: 'Course B',
        ik: 2,
        reserva: true,
        studentId: studentB,
        turno: 'Noturno',
      },
      {
        cp: 9,
        cr: '-',
        curso: 'Course C',
        ik: 0,
        reserva: false,
        studentId: studentC,
        turno: 'Matutino',
      },
    ]);
  });

  it('rejects a missing student with forbidden', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { season: SEASON, studentId: 999_999 },
      url: `/v2/components/${disciplinaId}/kicks`,
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      code: 'NEX0028',
      statusCode: 403,
    });
  });

  it('returns not found when the component does not exist', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { season: SEASON, studentId },
      url: '/v2/components/999999/kicks',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      code: 'NEX0015',
      statusCode: 404,
    });
  });
});
