import { randomInt, randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '@/app.js';
import {
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_SCOPE,
} from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';
import { StudentModel } from '@/models/Student.js';
import { SubjectModel } from '@/models/Subject.js';
import { TeacherModel } from '@/models/Teacher.js';

const SEASON = '2031:1';
const disciplinaId = randomInt(100_000, 999_999);
const studentId = randomInt(50_000, 99_999);
const studentA = randomInt(11_000_000, 11_999_999);
const studentB = randomInt(12_000_000, 12_999_999);
const studentC = randomInt(13_000_000, 13_999_999);
const enrolledStudentRa = randomInt(21_000_000, 21_999_999);
const viewerRa = randomInt(24_000_000, 24_999_999);
const studentIds = [studentA, studentB, studentC, studentId];
const teacherIds: string[] = [];
const subjectIds: string[] = [];

let stack: TestStack;
let app: FastifyInstance;

function signInStudent(ra = studentId) {
  return app.jwt.student.sign({
    aud: STUDENT_SESSION_AUDIENCE,
    ra: String(ra),
    scope: STUDENT_SESSION_SCOPE,
    src: 'matricula',
    sub: 'student.kicks',
  });
}

describe('Student components v2', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();

    const teoria = await TeacherModel.create({ name: 'Theory Teacher' });
    const pratica = await TeacherModel.create({ name: 'Practice Teacher' });
    teacherIds.push(teoria._id.toString(), pratica._id.toString());

    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'Student Components Subject',
      search: 'Student Components Subject',
      uf_subject_code: [`STU${randomInt(1000, 9999)}`],
    });
    subjectIds.push(subject._id.toString());

    await ComponentModel.create({
      after_kick: [],
      alunos_matriculados: [studentA, studentB, studentC],
      before_kick: [],
      campus: 'sbc',
      codigo: 'STU001-A',
      disciplina: 'Student Components Subject',
      disciplina_id: disciplinaId,
      groupURL: 'https://chat.whatsapp.com/student-test',
      obrigatorias: [1, 2],
      pratica: pratica._id,
      quad: 1,
      season: SEASON,
      subject: subject._id,
      teoria: teoria._id,
      turma: 'A',
      turno: 'noturno',
      uf_cod_turma: 'STU001-A',
      vagas: 40,
      year: 2031,
    });

    await StudentModel.create([
      {
        aluno_id: studentA,
        cursos: [
          {
            cp: 5,
            cr: 8,
            id_curso: 1,
            ind_afinidade: 10,
            nome_curso: 'Course A',
            turno: 'Noturno',
          },
        ],
        login: `student.a.${randomUUID()}`,
        ra: enrolledStudentRa,
        season: SEASON,
      },
      {
        aluno_id: studentB,
        cursos: [
          {
            cp: 7,
            cr: 6,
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
            cr: 7,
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
        ra: viewerRa,
        season: SEASON,
      },
    ]);
  });

  afterAll(async () => {
    await ComponentModel.deleteOne({
      disciplina_id: disciplinaId,
      season: SEASON,
    });
    await StudentModel.deleteMany({ aluno_id: { $in: studentIds } });
    await TeacherModel.deleteMany({ _id: { $in: teacherIds } });
    await SubjectModel.deleteMany({ _id: { $in: subjectIds } });
    await app.close();
    await stack.stop();
  });

  it('lists components for the student session', async () => {
    const response = await app.inject({
      headers: { authorization: `Bearer ${signInStudent()}` },
      method: 'GET',
      query: { season: SEASON },
      url: '/v2/student/components',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        disciplina_id: disciplinaId,
        pratica: 'practice teacher',
        praticaId: teacherIds[1],
        subjectId: subjectIds[0],
        teoria: 'theory teacher',
        teoriaId: teacherIds[0],
      },
    ]);
  });

  it('rejects student components without a student token', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { season: SEASON },
      url: '/v2/student/components',
    });

    expect(response.statusCode).toBe(401);
  });

  it('lists the component requests for an enrolled student', async () => {
    const response = await app.inject({
      headers: {
        authorization: `Bearer ${signInStudent(enrolledStudentRa)}`,
      },
      method: 'GET',
      query: { season: SEASON },
      url: '/v2/students/components',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { disciplina_id: disciplinaId, isEnrolled: true, requisicoes: 3 },
    ]);
  });

  it('lists the component requests for a student who is not enrolled', async () => {
    const response = await app.inject({
      headers: { authorization: `Bearer ${signInStudent(viewerRa)}` },
      method: 'GET',
      query: { season: SEASON },
      url: '/v2/students/components',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { disciplina_id: disciplinaId, isEnrolled: false, requisicoes: 3 },
    ]);
  });

  it('rejects component requests without a student token', async () => {
    const response = await app.inject({
      method: 'GET',
      query: { season: SEASON },
      url: '/v2/students/components',
    });

    expect(response.statusCode).toBe(401);
  });

  it('returns sorted kick projections for the component', async () => {
    const response = await app.inject({
      headers: { authorization: `Bearer ${signInStudent()}` },
      method: 'GET',
      query: { season: SEASON, studentId },
      url: `/v2/student/components/${disciplinaId}/kicks`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        cp: 5,
        cr: 8,
        curso: 'Course A',
        ik: 10,
        reserva: true,
        studentId: studentA,
        turno: 'Noturno',
      },
      {
        cp: 7,
        cr: 6,
        curso: 'Course B',
        ik: 2,
        reserva: true,
        studentId: studentB,
        turno: 'Noturno',
      },
      {
        cp: 9,
        cr: 7,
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
      headers: { authorization: `Bearer ${signInStudent()}` },
      method: 'GET',
      query: { season: SEASON, studentId: 999_999 },
      url: `/v2/student/components/${disciplinaId}/kicks`,
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      code: 'NEX0028',
      statusCode: 403,
    });
  });

  it('returns not found when the component does not exist', async () => {
    const response = await app.inject({
      headers: { authorization: `Bearer ${signInStudent()}` },
      method: 'GET',
      query: { season: SEASON, studentId },
      url: '/v2/student/components/999999/kicks',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      code: 'NEX0015',
      statusCode: 404,
    });
  });
});
