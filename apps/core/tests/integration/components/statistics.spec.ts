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
import { SubjectModel } from '@/models/Subject.js';
import { TeacherModel } from '@/models/Teacher.js';

const season = `test:${randomUUID()}`;
const interCourseIds = [11, 16];
const csCourseId = 30;

let stack: TestStack;
let app: FastifyInstance;

function buildComponentData(overrides: Record<string, unknown>) {
  return {
    campus: 'sa',
    quad: 1,
    season,
    uf_cod_turma: overrides.codigo,
    year: 2026,
    ...overrides,
  };
}

describe('Component statistics', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();

    const subject = await SubjectModel.create({
      creditos: 4,
      name: `Statistics Subject ${randomUUID()}`,
      search: `Statistics Subject ${randomUUID()}`,
      uf_subject_code: [`STAT${randomInt(1, 999_999)}`],
    });
    const theoryTeacher = await TeacherModel.create({
      name: `Theory Teacher ${randomUUID()}`,
    });
    const practiceTeacher = await TeacherModel.create({
      name: `Practice Teacher ${randomUUID()}`,
    });

    await ComponentModel.create([
      buildComponentData({
        alunos_matriculados: [1, 2, 3, 4, 5],
        codigo: 'TEST001',
        disciplina: 'Subject A',
        obrigatorias: interCourseIds,
        pratica: practiceTeacher._id,
        subject: subject._id,
        teoria: theoryTeacher._id,
        turma: 'A1',
        turno: 'diurno',
        vagas: 10,
      }),
      buildComponentData({
        alunos_matriculados: [1, 2, 3, 4, 5, 6],
        codigo: 'TEST001',
        disciplina: 'Subject A',
        obrigatorias: [11],
        pratica: theoryTeacher._id,
        subject: subject._id,
        teoria: theoryTeacher._id,
        turma: 'A2',
        turno: 'noturno',
        vagas: 20,
      }),
      buildComponentData({
        alunos_matriculados: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        codigo: 'TEST002',
        disciplina: 'Subject B',
        obrigatorias: [csCourseId],
        pratica: practiceTeacher._id,
        subject: subject._id,
        teoria: practiceTeacher._id,
        turma: 'B1',
        turno: 'diurno',
        vagas: 10,
      }),
      buildComponentData({
        alunos_matriculados: [1, 2, 3],
        codigo: 'TEST003',
        disciplina: 'Zero Vacancies',
        obrigatorias: [csCourseId],
        pratica: practiceTeacher._id,
        subject: subject._id,
        teoria: practiceTeacher._id,
        turma: 'Z1',
        turno: 'diurno',
        vagas: 0,
      }),
    ]);

    await StudentModel.create([
      {
        cursos: [
          {
            id_curso: 11,
            ind_afinidade: 1,
            nome_curso: 'Bacharelado em Ciência e Tecnologia',
            turno: 'Noturno',
          },
          {
            id_curso: csCourseId,
            ind_afinidade: 1,
            nome_curso: 'Bacharelado em Ciência da Computação',
            turno: 'Noturno',
          },
        ],
        login: `login-${randomUUID()}`,
        ra: randomInt(11_701_000_000, 11_709_999_999),
        season,
      },
      {
        cursos: [
          {
            id_curso: 16,
            ind_afinidade: 1,
            nome_curso: 'Bacharelado em Ciências e Humanidades',
            turno: 'Matutino',
          },
        ],
        login: `login-${randomUUID()}`,
        ra: randomInt(11_701_000_000, 11_709_999_999),
        season,
      },
    ]);
  });

  afterAll(async () => {
    await ComponentModel.deleteMany({ season });
    await StudentModel.deleteMany({ season });
    await app.close();
    await stack.stop();
  });

  it('returns usage statistics for the season', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { season },
      url: '/v2/components/statistics/usage',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      comments: expect.any(Number),
      currentAlunos: 2,
      enrollments: expect.any(Number),
      subjects: 4,
      teachers: 2,
      totalAlunos: 10,
      users: expect.any(Number),
    });
  });

  it('returns the overview deficit', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { season },
      url: '/v2/components/statistics/overview',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ deficit: -19 });
  });

  it('lists sorted and paginated classes', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { limit: '2', season, sort: 'ratio' },
      url: '/v2/components/statistics/classes',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      data: [
        {
          deficit: 0,
          disciplina: 'Subject B',
          ratio: 1,
          requisicoes: 10,
          turma: 'B1',
          turno: 'diurno',
          vagas: 10,
        },
        {
          deficit: -5,
          disciplina: 'Subject A',
          ratio: 0.5,
          requisicoes: 5,
          turma: 'A1',
          turno: 'diurno',
          vagas: 10,
        },
      ],
      total: 3,
    });

    const secondPage = await app.inject({
      method: 'GET',
      query: { limit: '2', page: '1', season, sort: 'ratio' },
      url: '/v2/components/statistics/classes',
    });

    expect(secondPage.statusCode).toBe(200);
    expect(secondPage.json().data).toHaveLength(1);
    expect(secondPage.json().data[0].turma).toBe('A2');
    expect(secondPage.json().total).toBe(3);
  });

  it('filters classes by shift and course', async () => {
    const shiftResponse = await app.inject({
      method: 'GET',
      query: { season, turno: 'noturno' },
      url: '/v2/components/statistics/classes',
    });

    expect(shiftResponse.statusCode).toBe(200);
    expect(shiftResponse.json().total).toBe(1);
    expect(shiftResponse.json().data[0].turma).toBe('A2');

    const interCourseResponse = await app.inject({
      method: 'GET',
      query: { courseId: '11', season },
      url: '/v2/components/statistics/classes',
    });

    expect(interCourseResponse.statusCode).toBe(200);
    expect(interCourseResponse.json().total).toBe(2);

    const specificCourseResponse = await app.inject({
      method: 'GET',
      query: { courseId: String(csCourseId), season },
      url: '/v2/components/statistics/classes',
    });

    expect(specificCourseResponse.statusCode).toBe(200);
    expect(specificCourseResponse.json().total).toBe(1);
    expect(specificCourseResponse.json().data[0].disciplina).toBe('Subject B');
  });

  it('groups subjects and courses', async () => {
    const subjectsResponse = await app.inject({
      method: 'GET',
      query: { season },
      url: '/v2/components/statistics/subjects',
    });

    expect(subjectsResponse.statusCode).toBe(200);
    expect(subjectsResponse.json()).toEqual({
      data: [
        {
          deficit: 0,
          disciplina: 'Subject B',
          ratio: 1,
          requisicoes: 10,
          vagas: 10,
        },
        {
          deficit: -19,
          disciplina: 'Subject A',
          ratio: 11 / 30,
          requisicoes: 11,
          vagas: 30,
        },
      ],
      total: 2,
    });

    const coursesResponse = await app.inject({
      method: 'GET',
      query: { season },
      url: '/v2/components/statistics/courses',
    });

    expect(coursesResponse.statusCode).toBe(200);
    expect(coursesResponse.json()).toEqual({
      data: [
        {
          _id: csCourseId,
          deficit: 0,
          ratio: 1,
          requisicoes: 10,
          vagas: 10,
        },
        {
          _id: 16,
          deficit: -5,
          ratio: 0.5,
          requisicoes: 5,
          vagas: 10,
        },
        {
          _id: 11,
          deficit: -19,
          ratio: 11 / 30,
          requisicoes: 11,
          vagas: 30,
        },
      ],
      total: 3,
    });
  });

  it('uses before_kick data when the season was already kicked', async () => {
    const kickedSeason = `test-kicked:${randomUUID()}`;
    const subjectId = new Types.ObjectId();
    const teacherId = new Types.ObjectId();

    await ComponentModel.create(
      buildComponentData({
        alunos_matriculados: [1, 2],
        before_kick: [1, 2, 3, 4],
        codigo: 'KICK001',
        disciplina: 'Kicked Subject',
        obrigatorias: [csCourseId],
        season: kickedSeason,
        subject: subjectId,
        teoria: teacherId,
        turma: 'K1',
        turno: 'diurno',
        vagas: 5,
      })
    );

    const response = await app.inject({
      method: 'GET',
      query: { season: kickedSeason },
      url: '/v2/components/statistics/classes',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().data[0]).toMatchObject({
      disciplina: 'Kicked Subject',
      requisicoes: 4,
    });

    await ComponentModel.deleteMany({ season: kickedSeason });
  });

  it('rejects invalid query parameters', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { season, sort: 'invalid' },
      url: '/v2/components/statistics/classes',
    });

    expect(response.statusCode).toBe(400);
  });

  it('rate limits public statistics requests', async () => {
    let rateLimited = false;

    for (let attempt = 0; attempt < 30; attempt++) {
      const response = await app.inject({
        method: 'GET',
        query: { season },
        url: '/v2/components/statistics/usage',
      });

      if (response.statusCode === 429) {
        rateLimited = true;
        break;
      }
    }

    expect(rateLimited).toBe(true);
  });
});
