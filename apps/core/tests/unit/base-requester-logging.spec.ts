import { BaseRequester } from '@next/connectors/base-requester';
import { CommunicationsConnector } from '@next/connectors/communications';
import { afterEach, expect, it, vi } from 'vitest';

const { info, error, warn } = vi.hoisted(() => ({
  info: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
}));

vi.mock('@next/logger/server', () => ({
  createServerLogger: () => ({ child: () => ({ info, error, warn }) }),
}));

class RawRequester extends BaseRequester {
  async send(token: string) {
    return await this.requestRaw('https://example.test', {
      method: 'POST',
      headers: [['X-Internal-Token', token]],
      body: { text: 'test request body' },
    });
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(['default headers', 'raw headers'])(
  'masks internal tokens in logs and preserves them on the wire (%s)',
  async (mode) => {
    const requestToken = 'synthetic-request-token';
    const responseToken = 'synthetic-response-token';
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementation(async () =>
        Response.json(
          { ok: true },
          { headers: { 'X-Internal-Token': responseToken } }
        )
      );
    vi.stubGlobal('fetch', fetch);

    if (mode === 'default headers') {
      const connector = new CommunicationsConnector({
        COMMUNICATIONS_URL: 'https://example.test',
        INTERNAL_TOKEN: requestToken,
      });
      await connector.sendDirectMessage({
        idempotencyKey: 'smoke-test',
        whatsapp: '5511999990000',
        text: 'test request body',
      });
    } else {
      await new RawRequester().send(requestToken);
    }

    const requestOptions = fetch.mock.calls[0]?.[1];
    expect(new Headers(requestOptions?.headers).get('x-internal-token')).toBe(
      requestToken
    );
    expect(requestOptions?.body).toContain('test request body');
    for (const [entry] of info.mock.calls) {
      expect(entry.headers['x-internal-token']).toBe('[REDACTED]');
    }
    expect(info).toHaveBeenCalledTimes(2);
    const logs = JSON.stringify(info.mock.calls);
    expect(logs).not.toContain(requestToken);
    expect(logs).not.toContain(responseToken);
    expect(logs).not.toContain('test request body');
  }
);
