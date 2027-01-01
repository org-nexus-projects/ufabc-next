import { afterEach, describe, expect, it, vi } from 'vitest';

import { UfabcParserConnector } from '../../src/connectors/ufabc-parser.js';
import { Config } from '@/config.js';
import { InvalidStudentSession } from '@/errors/custom-errors.js';
import { AppContext } from '@/utils/context.js';

function captureRequest() {
  const connector = new UfabcParserConnector(new AppContext());
  const request = vi
    .spyOn(connector as never, 'request')
    .mockResolvedValue({} as never);
  return { connector, request };
}

function getSentHeaders(request: ReturnType<typeof captureRequest>['request']) {
  const [, options] = request.mock.calls[0] as unknown as [
    string,
    { headers: Headers },
  ];
  return options.headers;
}

describe('UfabcParserConnector', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends the client credentials with the student session', async () => {
    const { connector, request } = captureRequest();

    await connector.syncStudent({ sessionId: 'session', viewId: 'view' });

    const headers = getSentHeaders(request);
    expect(headers.get('requester-key')).toBe(
      Config.UFABC_PARSER_REQUESTER_KEY
    );
    expect(headers.get('x-api-key')).toBe(Config.UFABC_PARSER_API_KEY);
    expect(headers.get('session-id')).toBe('session');
    expect(headers.get('view-state')).toBe('view');
  });

  it('validates a UFABC session with the unified parser contract', async () => {
    const { connector, request } = captureRequest();
    request.mockResolvedValue({
      identity: { email: null, login: 'aluno.teste', ra: '11202332364' },
      provider: 'sigaa',
    } as never);

    const session = await connector.validateSession('sigaa', {
      sessionId: 'session',
      viewId: 'view',
    });

    expect(session).toMatchObject({ provider: 'sigaa' });
    const [url, options] = request.mock.calls[0] as unknown as [
      string,
      { body: unknown; headers: Headers; method: string },
    ];
    expect(url).toBe('/auth/session/validate');
    expect(options.method).toBe('POST');
    expect(options.body).toEqual({
      credentials: { sessionId: 'session', viewId: 'view' },
      provider: 'sigaa',
    });
    expect(options.headers.get('requester-key')).toBe(
      Config.UFABC_PARSER_REQUESTER_KEY
    );
  });

  it('maps the parser invalid-session error to InvalidStudentSession', async () => {
    const { connector, request } = captureRequest();
    request.mockRejectedValue(
      Object.assign(new Error('invalid session'), {
        data: { code: 'UFP0056' },
      })
    );

    await expect(
      connector.validateSession('matricula', { sessionId: 'session' })
    ).rejects.toBeInstanceOf(InvalidStudentSession);
  });

  it('sends the client credentials when reading student courses', async () => {
    const { connector, request } = captureRequest();

    await connector.getStudentCourses('11202000000');

    const headers = getSentHeaders(request);
    expect(headers.get('requester-key')).toBe(
      Config.UFABC_PARSER_REQUESTER_KEY
    );
    expect(headers.get('x-api-key')).toBe(Config.UFABC_PARSER_API_KEY);
  });

  it('sends the client credentials when listing components by season', async () => {
    const { connector, request } = captureRequest();

    await connector.getComponentsBySeason('2027:1');

    const [url, options] = request.mock.calls[0] as unknown as [
      string,
      { query: { season: string } },
    ];
    const headers = getSentHeaders(request);
    expect(url).toBe('/v2/components');
    expect(options.query).toEqual({ season: '2027:1' });
    expect(headers.get('requester-key')).toBe(
      Config.UFABC_PARSER_REQUESTER_KEY
    );
    expect(headers.get('x-api-key')).toBe(Config.UFABC_PARSER_API_KEY);
  });

  it('sends the client credentials when reading a component by key', async () => {
    const { connector, request } = captureRequest();

    await connector.getComponentByKey('component-key');

    const headers = getSentHeaders(request);
    expect(headers.get('requester-key')).toBe(
      Config.UFABC_PARSER_REQUESTER_KEY
    );
    expect(headers.get('x-api-key')).toBe(Config.UFABC_PARSER_API_KEY);
  });

  it('sends the client credentials when reading a component by classroom code', async () => {
    const { connector, request } = captureRequest();

    await connector.getComponentByClassroomCode('2027:1', 'NA1TST0001-24SA');

    const headers = getSentHeaders(request);
    expect(headers.get('requester-key')).toBe(
      Config.UFABC_PARSER_REQUESTER_KEY
    );
    expect(headers.get('x-api-key')).toBe(Config.UFABC_PARSER_API_KEY);
  });
});
