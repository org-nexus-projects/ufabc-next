import { describe, expect, it } from 'vitest';

import { StudentSessionDomain } from '@/domains/student-session-domain.js';

describe('student session domain', () => {
  it('creates a short-lived student token with the authenticated identity', () => {
    const domain = new StudentSessionDomain();
    const token = domain.createToken({
      login: 'aluno.teste',
      provider: 'sigaa',
      ra: '11202332364',
    });
    const claims = domain.verifyToken(token);

    expect(claims).toMatchObject({
      aud: 'ufabc-next-student',
      ra: '11202332364',
      scope: 'student',
      src: 'sigaa',
      sub: 'aluno.teste',
    });
    expect(Number(claims?.exp) - Number(claims?.iat)).toBe(30 * 60);
  });

  it('rejects tampered and expired tokens', () => {
    const domain = new StudentSessionDomain();
    const token = domain.createToken({
      login: 'aluno.teste',
      provider: 'matricula',
      ra: null,
    });

    expect(domain.verifyToken(`${token}tampered`)).toBeNull();

    const expired = domain.createToken(
      { login: 'aluno.teste', provider: 'moodle', ra: null },
      -1
    );
    expect(domain.verifyToken(expired)).toBeNull();
  });
});
