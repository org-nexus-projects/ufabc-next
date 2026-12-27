import { FetchError } from 'ofetch';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UfabcParserConnector } from '../../src/connectors/ufabc-parser.js';
import { StudentNotFound } from '../../src/errors/custom-errors.js';
import { UfabcParserError } from '../../src/errors/ufabc-parser.js';
import { AppContext } from '../../src/utils/context.js';
import { startFakeParser, type FakeParser } from './helpers/fake-parser.js';

const RA = '11202012345';
const LOGIN = 'aluno.teste';
const COURSES_URL = `/v2/students/${RA}/courses`;
const IDENTITY_URL = `/v2/students/${RA}?simplified=true`;
const TEACHER_URL = `/v2/teachers/login/${LOGIN}`;

const IDENTITY = {
  email: ['aluno.teste@aluno.ufabc.edu.br'],
  login: LOGIN,
  metadata: null,
  studentKey: '11111111-1111-4111-8111-111111111111',
};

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
  login: LOGIN,
  metadata: null,
  ras: [RA],
  studentKey: '11111111-1111-4111-8111-111111111111',
};

let parser: FakeParser;
let connector: UfabcParserConnector;

async function getRejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return null;
}

beforeEach(async () => {
  parser = await startFakeParser();
  connector = new UfabcParserConnector(new AppContext());
});

afterEach(async () => {
  await parser.stop();
});

describe('UfabcParserConnector errors', () => {
  it('keeps the parser code, status and title', async () => {
    parser.respond('/v2/components?componentKey=unknown', 404, {
      code: 'UFP0012',
      message: 'Component not found',
      statusCode: 404,
      title: 'Component Not Found',
    });

    const error = await getRejection(connector.getComponentByKey('unknown'));

    expect(error).toBeInstanceOf(UfabcParserError);
    expect(error).toMatchObject({
      httpStatus: 502,
      parserCode: 'UFP0012',
      parserStatus: 404,
      parserTitle: 'Component Not Found',
    });
    expect((error as UfabcParserError).cause).toBeInstanceOf(FetchError);
  });

  it('does not expose the parser details over HTTP', async () => {
    parser.respond('/v2/components?componentKey=unknown', 404, {
      code: 'UFP0012',
      title: 'Component Not Found',
    });

    const error = await getRejection(connector.getComponentByKey('unknown'));
    const httpBody = (error as UfabcParserError).toHttp();

    expect(httpBody.additionalData).toBeNull();
    expect(JSON.stringify(httpBody)).not.toContain('UFP0012');
    expect(JSON.stringify(httpBody)).not.toContain('127.0.0.1');
  });

  it('has no parser code when the body is not a parser error', async () => {
    parser.respond(COURSES_URL, 404, '<html>Not Found</html>');

    const error = await getRejection(connector.getStudentCourses(RA));

    expect(error).toBeInstanceOf(UfabcParserError);
    expect(error).toMatchObject({ parserCode: null, parserStatus: 404 });
  });

  it('has no parser code or status when the parser does not answer', async () => {
    const error = await getRejection(connector.getStudentCourses(RA));

    expect(error).toBeInstanceOf(UfabcParserError);
    expect(error).toMatchObject({ parserCode: null, parserStatus: null });
  });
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
      name: 'UfabcParserError',
      parserCode: 'UFP0032',
    });
  });

  it('merges the identity e-mails with the vínculos from /courses', async () => {
    parser.respond(IDENTITY_URL, 200, IDENTITY);
    parser.respond(COURSES_URL, 200, OVERVIEW);

    const student = await connector.getSignupStudent(RA);

    expect(student.email).toEqual(IDENTITY.email);
    expect(student.courses).toEqual(OVERVIEW.courses);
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
        UfabcParserError
      );
    }
  );
});
