import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';

import { REDACT_OPTIONS } from '@next/logger/redaction';
import { pino, stdSerializers } from 'pino';
import { describe, expect, it } from 'vitest';

function writeLog(entry: Record<string, unknown>, message = 'test') {
  let output = '';
  const destination = new Writable({
    write(chunk, _encoding, callback) {
      output += String(chunk);
      callback();
    },
  });
  const logger = pino(
    {
      messageKey: 'message',
      redact: REDACT_OPTIONS,
      serializers: { error: stdSerializers.err },
    },
    destination
  );

  logger.info(entry, message);

  return JSON.parse(output);
}

describe('log redaction', () => {
  const secret = randomUUID();

  it('hides sensitive headers and keeps the originals untouched', () => {
    const headers = {
      'requester-key': secret,
      'x-internal-token': secret,
      cookie: `session=${secret}`,
      location: `https://app.test/login?token=${secret}`,
      'user-agent': 'test',
    };
    const originalHeaders = structuredClone(headers);

    expect(writeLog({ headers }).headers).toEqual({
      'requester-key': '***',
      'x-internal-token': '***',
      cookie: '***',
      location: 'https://app.test/login?token=***',
      'user-agent': 'test',
    });
    expect(headers).toEqual(originalHeaders);
  });

  it('hides sensitive url params and keeps the others', () => {
    const url = `/login/google/callback?state=abc&code=${secret}`;
    const query = { season: '2026:3', token: secret };
    const redactedUrl = '/login/google/callback?state=abc&code=***';
    const redactedQuery = '{"season":"2026:3","token":"***"}';

    const log = writeLog({
      path: url,
      queryParams: query,
      request: { query, url },
      url,
    });

    expect(log.url).toBe(redactedUrl);
    expect(log.path).toBe(redactedUrl);
    expect(log.queryParams).toBe(redactedQuery);
    expect(log.request).toEqual({ query: redactedQuery, url: redactedUrl });
    expect(writeLog({ queryParams: {} })).not.toHaveProperty('queryParams');
  });

  it('hides urls inside errors and log messages', () => {
    const error = new Error(`[GET] "/file?sesskey=${secret}": 500`, {
      cause: new Error(`/other?token=${secret}`),
    });

    const log = writeLog({ error }, error.message);

    expect(log.message).toBe('[GET] "/file?sesskey=***": 500');
    expect(log.error.message).toContain('[GET] "/file?sesskey=***": 500');
    expect(JSON.stringify(log)).not.toContain(secret);
  });
});
