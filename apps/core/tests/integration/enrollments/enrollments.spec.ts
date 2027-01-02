import { randomInt, randomUUID } from 'node:crypto';

import { currentQuad } from '@next/utils';
import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '@/app.js';
import { CommentModel } from '@/models/Comment.js';
import { ComponentModel } from '@/models/Component.js';
import { EnrollmentModel } from '@/models/Enrollment.js';
import { StudentModel } from '@/models/Student.js';
import { SubjectModel } from '@/models/Subject.js';
import { TeacherModel } from '@/models/Teacher.js';

let stack: TestStack;
let app: FastifyInstance;

function signIn(ra: number) {
  return app.jwt.sign({
    _id: randomUUID(),
    permissions: [],
    ra,
  });
}

describe('Enrollments and courses', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    await CommentModel.deleteMany({});
    await ComponentModel.deleteMany({});
    await EnrollmentModel.deleteMany({});
    await StudentModel.deleteMany({});
    await SubjectModel.deleteMany({});
    await TeacherModel.deleteMany({});
    await app.close();
    await stack.stop();
  });

  it('lists graded enrollments and returns detail comments', async () => {
    const ra = randomInt(11_501_000_000, 11_509_999_999);
    const teacher = await TeacherModel.create({ name: 'Teacher Test' });
    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'Subject Test',
      search: 'Subject Test',
      uf_subject_code: ['TEST101'],
    });
    const enrollment = await EnrollmentModel.create({
      ca_acumulado: 3.5,
      conceito: 'A',
      cp_acumulado: 0.8,
      cr_acumulado: 3.4,
      creditos: 4,
      disciplina: 'Subject Test',
      identifier: 'TEST101-A',
      quad: 1,
      ra,
      season: '2026:1',
      subject: subject._id,
      teoria: teacher._id,
      uf_cod_turma: 'TEST101-A',
      year: 2026,
    });
    const header = { authorization: `Bearer ${signIn(ra)}` };

    const listResponse = await app.inject({
      headers: header,
      method: 'GET',
      url: '/v2/enrollments',
    });

    expect(listResponse.statusCode).toBe(200);
    expect(listResponse.json()).toEqual([
      {
        _id: enrollment._id.toString(),
        ca_acumulado: 3.5,
        conceito: 'A',
        comments: [],
        cp_acumulado: 0.8,
        cr_acumulado: 3.4,
        creditos: 4,
        disciplina: 'Subject Test',
        identifier: 'TEST101-A',
        pratica: null,
        quad: 1,
        season: '2026:1',
        subject: {
          _id: subject._id.toString(),
          creditos: 4,
          name: 'Subject Test',
        },
        teoria: {
          _id: teacher._id.toString(),
          name: 'Teacher Test',
        },
        uf_cod_turma: 'TEST101-A',
        updatedAt: enrollment.updatedAt.toISOString(),
        year: 2026,
      },
    ]);

    const comment = await CommentModel.create({
      comment: 'Comentário de teste',
      enrollment: enrollment._id,
      ra: String(ra),
      subject: subject._id,
      teacher: teacher._id,
      type: 'teoria',
    });

    const detailResponse = await app.inject({
      headers: header,
      method: 'GET',
      url: `/v2/enrollments/${enrollment._id}`,
    });

    expect(detailResponse.statusCode).toBe(200);
    expect(detailResponse.json()).toMatchObject({
      _id: enrollment._id.toString(),
      teoria: {
        _id: teacher._id.toString(),
        name: 'Teacher Test',
        comment: {
          _id: comment._id.toString(),
          comment: 'Comentário de teste',
        },
      },
    });
  });

  it('lists the components of the signed-in user season', async () => {
    const ra = randomInt(11_501_000_000, 11_509_999_999);
    const season = '2026:1';
    const teacher = await TeacherModel.create({ name: 'Teacher Test' });
    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'Subject Test',
      search: 'Subject Test',
      uf_subject_code: ['TEST102'],
    });
    await EnrollmentModel.create({
      campus: 'sbc',
      disciplina: 'Subject Test',
      disciplina_id: 12345,
      quad: 1,
      ra,
      season,
      subject: subject._id,
      teoria: teacher._id,
      turno: 'diurno',
      turma: 'A',
      uf_cod_turma: 'TEST102-A',
      year: 2026,
    });
    await ComponentModel.create({
      after_kick: [],
      alunos_matriculados: [],
      before_kick: [],
      campus: 'sbc',
      codigo: 'TEST102-A',
      disciplina: 'Subject Test',
      disciplina_id: 12345,
      groupURL: 'https://chat.whatsapp.com/test',
      quad: 1,
      season,
      subject: subject._id,
      teoria: teacher._id,
      turma: 'A',
      turno: 'diurno',
      uf_cod_turma: 'TEST102-A',
      vagas: 40,
      year: 2026,
    });

    const response = await app.inject({
      headers: { authorization: `Bearer ${signIn(ra)}` },
      method: 'GET',
      query: { season },
      url: '/v2/enrollments/components',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        campus: 'sbc',
        codigo: 'TEST102-A',
        groupURL: 'https://chat.whatsapp.com/test',
        pratica: 'N/A',
        season,
        subject: 'Subject Test',
        teoria: 'Teacher Test',
        turma: 'A',
        turno: 'diurno',
        uf_cod_turma: 'TEST102-A',
      },
    ]);
  });

  it('lists course names for the current season', async () => {
    const season = currentQuad();
    const courseId = randomInt(1_000, 999_999);
    const name = `Course ${randomUUID()}`;
    await StudentModel.create({
      cursos: [
        {
          id_curso: courseId,
          ind_afinidade: 1,
          nome_curso: name,
          turno: 'Matutino',
        },
      ],
      login: `student.${randomUUID()}`,
      ra: randomInt(11_501_000_000, 11_509_999_999),
      season,
    });

    const response = await app.inject({
      headers: { authorization: `Bearer ${signIn(11_501_000_000)}` },
      method: 'GET',
      url: '/v2/courses',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toContainEqual({
      curso_id: courseId,
      name,
    });
  });
});
