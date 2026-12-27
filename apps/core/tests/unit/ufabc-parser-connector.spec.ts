import { createServer, type Server } from 'node:http';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Config } from '../../src/config.js';
import { UfabcParserConnector } from '../../src/connectors/ufabc-parser.js';
import { UfabcParserError } from '../../src/errors/ufabc-parser.js';
import { AppContext } from '../../src/utils/context.js';

const ORIGINAL_PARSER_URL = Config.UFABC_PARSER_URL;

const IDENTITY = {
  email: ['aluno.teste@aluno.ufabc.edu.br'],
  login: 'aluno.teste',
  metadata: { firstname: 'Aluno', fullname: 'Aluno Teste', lastname: 'Teste' },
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
  login: 'aluno.teste',
  metadata: { firstname: 'Aluno', fullname: 'Aluno Teste', lastname: 'Teste' },
  ras: ['11202012345'],
  studentKey: '11111111-1111-4111-8111-111111111111',
};

let server: Server;
let connector: UfabcParserConnector;
let coursesStatus = 200;

beforeEach(async () => {
  server = createServer((request, response) => {
    response.setHeader('content-type', 'application/json');

    if (request.url === '/v2/students/11202012345?simplified=true') {
      response.writeHead(200);
      response.end(JSON.stringify(IDENTITY));
      return;
    }

    if (request.url === '/v2/students/11202012345/courses') {
      response.writeHead(coursesStatus);
      response.end(
        JSON.stringify(coursesStatus === 200 ? OVERVIEW : { code: 'UFP0015' })
      );
      return;
    }

    response.writeHead(404);
    response.end(JSON.stringify({ code: 'UFP0015' }));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('test server did not bind to a port');
  }
  Config.UFABC_PARSER_URL = `http://127.0.0.1:${address.port}`;
  connector = new UfabcParserConnector(new AppContext());
});

afterEach(async () => {
  coursesStatus = 200;
  Config.UFABC_PARSER_URL = ORIGINAL_PARSER_URL;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
});

describe('UfabcParserConnector signup lookups', () => {
  it('merges the identity e-mails with the vínculos from /courses', async () => {
    const student = await connector.getSignupStudent('11202012345');

    expect(student.email).toEqual(IDENTITY.email);
    expect(student.login).toBe('aluno.teste');
    expect(student.ras).toEqual(['11202012345']);
    expect(student.courses).toHaveLength(1);
    expect(student.courses[0].entryPeriod).toBe('2024.2');
    expect(student.courses[0].campus).toBe('sbc');
  });

  it('keeps the identity payload when the student has no vínculo yet', async () => {
    coursesStatus = 404;

    const student = await connector.getSignupStudent('11202012345');

    expect(student.email).toEqual(IDENTITY.email);
    expect(student.login).toBe('aluno.teste');
    expect(student.ras).toEqual(['11202012345']);
    expect(student.courses).toEqual([]);
  });

  it('maps a missing student on /courses to UFP0015', async () => {
    coursesStatus = 404;

    await expect(
      connector.getStudentCourses('11202012345')
    ).rejects.toBeInstanceOf(UfabcParserError);
  });
});
