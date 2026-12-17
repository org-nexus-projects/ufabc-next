import { randomInt, randomUUID } from 'node:crypto';

import { Types } from 'mongoose';
import type { Connection } from 'mongoose';

import type { TestUser } from './client-request.ts';

const GRADES = ['A', 'B', 'C', 'D', 'F', 'O'];

export class Generator {
  constructor(private readonly connection: Connection) {}

  word() {
    return randomUUID().slice(0, 8);
  }

  user({ permissions = [] }: { permissions?: string[] } = {}): TestUser {
    const ra = randomInt(10_000_000, 99_999_999);
    return {
      _id: new Types.ObjectId().toString(),
      confirmed: true,
      email: `aluno.${ra}@aluno.ufabc.edu.br`,
      permissions,
      ra,
    };
  }

  grades(amount = randomInt(3, 9)) {
    return Array.from(
      { length: amount },
      () => GRADES[randomInt(0, GRADES.length)] ?? 'A'
    );
  }

  async teacher() {
    const teacher = {
      _id: new Types.ObjectId(),
      alias: [],
      name: `docente ${this.word()}`,
    };
    await this.collection('teachers').insertOne(teacher);
    return teacher;
  }

  async subject() {
    const name = `disciplina ${this.word()}`;
    const subject = {
      _id: new Types.ObjectId(),
      name,
      search: name,
      uf_subject_code: [`EX${randomInt(1000, 9999)}-15`],
    };
    await this.collection('subjects').insertOne(subject);
    return subject;
  }

  async summary(teacherId: Types.ObjectId) {
    const summary = {
      _id: new Types.ObjectId(),
      commentsCount: randomInt(1, 80),
      createdAt: new Date(),
      didacticQuality: randomInt(0, 6),
      status: 'active',
      subject: null,
      summary: `resumo ${this.word()}`,
      teacher: teacherId,
    };
    await this.collection('summaries').insertOne(summary);
    return summary;
  }

  async enrollments(
    teacherId: Types.ObjectId,
    subjectId: Types.ObjectId,
    grades: string[]
  ) {
    await this.collection('enrollments').insertMany(
      grades.map((conceito) => ({
        conceito,
        cr_acumulado: randomInt(0, 5),
        mainTeacher: teacherId,
        season: '2025:1',
        subject: subjectId,
      }))
    );
  }

  async plan(teacherId: Types.ObjectId, subjectId: Types.ObjectId) {
    const component = {
      _id: new Types.ObjectId(),
      pratica: null,
      quad: 1,
      season: '2026:1',
      subject: subjectId,
      teoria: teacherId,
      year: 2026,
    };
    await this.collection('disciplinas').insertOne(component);

    const plan = {
      component: component._id,
      extractedAt: new Date(),
      planning: {
        assessment: `avaliação ${this.word()}`,
        methodology: `metodologia ${this.word()}`,
        objectives: `objetivos ${this.word()}`,
        syllabus: `ementa ${this.word()}`,
      },
      schedule: Array.from({ length: randomInt(1, 6) }, (_, index) => ({
        date: `${String(index + 10)}/03/2026`,
        lesson: `aula ${this.word()}`,
      })),
      timetable: [],
    };
    await this.collection('component_plans').insertOne(plan);
    return { component, plan };
  }

  async teacherWithPlan() {
    const teacher = await this.teacher();
    const subject = await this.subject();
    const summary = await this.summary(teacher._id);
    const grades = this.grades();
    await this.enrollments(teacher._id, subject._id, grades);
    const { component, plan } = await this.plan(teacher._id, subject._id);
    return { component, grades, plan, subject, summary, teacher };
  }

  private collection(name: string) {
    return this.connection.collection(name);
  }
}
