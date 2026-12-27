import { randomUUID } from 'node:crypto';

import {
  redactError,
  redactHeaders,
  redactQuery,
  redactUrl,
} from '@next/logger/redaction';
import { describe, expect, it } from 'vitest';

describe('log redaction', () => {
  const secret = randomUUID();

  it('hides sensitive headers and keeps the others', () => {
    const headers = redactHeaders({
      'X-Internal-Token': secret,
      cookie: `session=${secret}`,
      location: `https://app.test/login?token=${secret}`,
      'user-agent': 'test',
    });

    expect(headers).toEqual({
      'X-Internal-Token': '***',
      cookie: '***',
      location: 'https://app.test/login?token=***',
      'user-agent': 'test',
    });
  });

  it('hides sensitive url params and keeps the others', () => {
    expect(
      redactUrl(`/login/google/callback?state=abc&code=${secret}`)
    ).toBe('/login/google/callback?state=abc&code=***');
    expect(redactQuery({ season: '2026:3', token: secret })).toBe(
      '{"season":"2026:3","token":"***"}'
    );
    expect(redactQuery({})).toBeUndefined();
  });

  it('hides urls inside error messages', () => {
    const error = redactError(new Error(`[GET] "/file?sesskey=${secret}": 500`));

    expect(error.message).toBe('[GET] "/file?sesskey=***": 500');
    expect(error.stack).not.toContain(secret);
    expect(redactError('plain text')).toBe('plain text');
    expect(redactError(null)).toBeNull();
  });
});
