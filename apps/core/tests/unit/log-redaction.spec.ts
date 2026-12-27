import { randomUUID } from 'node:crypto';

import { redactSecrets } from '@next/logger/sanitize';
import { describe, expect, it } from 'vitest';

describe('redactSecrets', () => {
  const secret = randomUUID();
  const jwt = `eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MX0.${secret}`;

  it.each([
    ['redirect with a session', { location: `https://app.test/login?token=${jwt}` }],
    ['login callback', { url: `/login/google/callback?state=abc&code=${secret}` }],
    ['session key', { url: `https://moodle.test/service.php?sesskey=${secret}&info=1` }],
    ['nested header', { config: { headers: { Authorization: `Bearer ${secret}` } } }],
    ['serialized query', { queryParams: JSON.stringify({ token: secret }) }],
    ['error message', { error: { message: `[GET] "https://app.test?token=${secret}": 500` } }],
  ])('removes the secret from a %s', (_name, entry) => {
    const redacted = redactSecrets(JSON.stringify(entry));

    expect(redacted).not.toContain(secret);
    expect(() => JSON.parse(redacted)).not.toThrow();
  });

  it('keeps ordinary fields', () => {
    const line = JSON.stringify({
      code: 'UF404',
      status: 200,
      url: '/v2/components?season=2026:3',
    });

    expect(redactSecrets(line)).toBe(line);
  });
});
