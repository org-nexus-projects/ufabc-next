import { fastify } from 'fastify';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { RedisConnector } from '@/connectors/redis.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import {
  INVALID_STUDENT_SESSION_CACHE_TTL,
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_CACHE_TTL,
  STUDENT_SESSION_SCOPE,
} from '@/constants.js';
import { InvalidStudentSession } from '@/errors/custom-errors.js';
import configPlugin from '@/plugins/external/config.js';
import jwtAuthPlugin from '@/plugins/external/jwt.js';
import { AuthSessionService } from '@/services/auth-session-service.js';
import { AppContext } from '@/utils/context.js';

describe('AuthSessionService', () => {
  let app: ReturnType<typeof fastify>;

  beforeAll(async () => {
    app = fastify();
    await app.register(configPlugin);
    await app.register(jwtAuthPlugin);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const identity = {
    email: 'aluno.teste@aluno.ufabc.edu.br',
    login: 'aluno.teste',
    ra: '11202332364',
  };

  it('returns a verifiable student token for a valid session', async () => {
    vi.spyOn(
      UfabcParserConnector.prototype,
      'validateSession'
    ).mockResolvedValue({
      identity,
      provider: 'sigaa',
    });
    vi.spyOn(RedisConnector.prototype, 'getJSON').mockResolvedValue(null);
    const setJSON = vi
      .spyOn(RedisConnector.prototype, 'setJSON')
      .mockResolvedValue('OK');

    const service = new AuthSessionService(new AppContext(), app.jwt);
    const result = await service.createSession({
      credentials: { sessionId: 'session', viewId: 'view' },
      provider: 'sigaa',
    });
    const claims = app.jwt.student.verify<Record<string, unknown>>(
      result.token
    );

    expect(claims).toMatchObject({
      aud: STUDENT_SESSION_AUDIENCE,
      ra: '11202332364',
      scope: STUDENT_SESSION_SCOPE,
      src: 'sigaa',
      sub: 'aluno.teste',
    });
    expect(setJSON).toHaveBeenCalledWith(
      expect.any(String),
      { identity, valid: true },
      STUDENT_SESSION_CACHE_TTL
    );
  });

  it('reuses a cached valid session without calling the parser', async () => {
    vi.spyOn(RedisConnector.prototype, 'getJSON').mockResolvedValue({
      identity,
      valid: true,
    });
    const validateSession = vi.spyOn(
      UfabcParserConnector.prototype,
      'validateSession'
    );

    const service = new AuthSessionService(new AppContext(), app.jwt);
    const result = await service.createSession({
      credentials: { sessionId: 'session' },
      provider: 'matricula',
    });

    expect(result.token.length).toBeGreaterThan(0);
    expect(validateSession).not.toHaveBeenCalled();
  });

  it('rejects a cached invalid session', async () => {
    vi.spyOn(RedisConnector.prototype, 'getJSON').mockResolvedValue({
      valid: false,
    });

    const service = new AuthSessionService(new AppContext(), app.jwt);

    await expect(
      service.createSession({
        credentials: { sessionId: 'session' },
        provider: 'moodle',
      })
    ).rejects.toBeInstanceOf(InvalidStudentSession);
  });

  it('caches invalid sessions returned by the parser', async () => {
    vi.spyOn(RedisConnector.prototype, 'getJSON').mockResolvedValue(null);
    const setJSON = vi
      .spyOn(RedisConnector.prototype, 'setJSON')
      .mockResolvedValue('OK');
    vi.spyOn(
      UfabcParserConnector.prototype,
      'validateSession'
    ).mockRejectedValue(new InvalidStudentSession());

    const service = new AuthSessionService(new AppContext(), app.jwt);

    await expect(
      service.createSession({
        credentials: { sessionId: 'session' },
        provider: 'moodle',
      })
    ).rejects.toBeInstanceOf(InvalidStudentSession);
    expect(setJSON).toHaveBeenCalledWith(
      expect.any(String),
      { valid: false },
      INVALID_STUDENT_SESSION_CACHE_TTL
    );
  });
});
