import { afterEach, describe, expect, it, vi } from 'vitest';

import { UfabcParserConnector } from '../../src/connectors/ufabc-parser.js';
import { Config } from '@/config.js';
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

  it('sends the client credentials when reading student courses', async () => {
    const { connector, request } = captureRequest();

    await connector.getStudentCourses('11202000000');

    const headers = getSentHeaders(request);
    expect(headers.get('requester-key')).toBe(
      Config.UFABC_PARSER_REQUESTER_KEY
    );
    expect(headers.get('x-api-key')).toBe(Config.UFABC_PARSER_API_KEY);
  });
});
