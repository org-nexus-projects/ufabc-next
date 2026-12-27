import { FetchError } from 'ofetch';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UfabcParserConnector } from '../../src/connectors/ufabc-parser.js';
import { StudentNotFound } from '../../src/errors/custom-errors.js';
import { AppContext } from '../../src/utils/context.js';
import { startFakeParser, type FakeParser } from './helpers/fake-parser.js';

const RA = '11202012345';
const LOGIN = 'aluno.teste';
const COURSES_URL = `/v2/students/${RA}/courses`;
const TEACHER_URL = `/v2/teachers/login/${LOGIN}`;

const OVERVIEW = {
  courses: [
    {
      campus: 'sbc',
      course: 'Bacharelado em Ciência e Tecnologia',
      curriculumKey: '22222222-2222-4222-8222-222222222222',
      entryPeriod: '2024.2',
      modality: 'in_person',
      season: '2026:3',
      shift: 'night',
      studentCourseKey: '33333333-3333-4333-8333-333333333333',
      studentHistoryKey: '44444444-4444-4444-8444-444444444444',
    },
  ],
  email: ['aluno.teste@aluno.ufabc.edu.br'],
  login: LOGIN,
  metadata: null,
  ras: [RA],
  studentKey: '11111111-1111-4111-8111-111111111111',
};

let parser: FakeParser;
let connector: UfabcParserConnector;

beforeEach(async () => {
  parser = await startFakeParser();
  connector = new UfabcParserConnector(new AppContext());
});

afterEach(async () => {
  await parser.stop();
});

describe('UfabcParserConnector student lookup', () => {
  it('throws StudentNotFound for UFP0015', async () => {
    parser.respond(COURSES_URL, 404, { code: 'UFP0015' });

    await expect(connector.getStudentCourses(RA)).rejects.toBeInstanceOf(
      StudentNotFound
    );
  });

  it('propagates a 404 with another code', async () => {
    parser.respond(COURSES_URL, 404, { code: 'UFP0032' });

    await expect(connector.getStudentCourses(RA)).rejects.toMatchObject({
      data: { code: 'UFP0032' },
    });
  });

  it('returns the e-mails and the vínculos from /courses only', async () => {
    parser.respond(COURSES_URL, 200, OVERVIEW);

    await expect(connector.getStudentCourses(RA)).resolves.toEqual(OVERVIEW);
    expect(parser.requests).toEqual([COURSES_URL]);
  });
});

describe('UfabcParserConnector teacher lookup', () => {
  it('returns null for UFP0031', async () => {
    parser.respond(TEACHER_URL, 404, { code: 'UFP0031' });

    await expect(connector.getTeacher(LOGIN)).resolves.toBeNull();
  });

  it.each([{ code: 'UFP0000' }, { message: 'Not Found' }])(
    'does not read another 404 as "not a teacher"',
    async (body) => {
      parser.respond(TEACHER_URL, 404, body);

      await expect(connector.getTeacher(LOGIN)).rejects.toBeInstanceOf(
        FetchError
      );
    }
  );
});
