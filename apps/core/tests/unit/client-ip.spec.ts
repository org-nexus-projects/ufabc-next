import fastifyRateLimit from '@fastify/rate-limit';
import { fastify } from 'fastify';
import { describe, expect, it } from 'vitest';

import { TRUSTED_PROXIES } from '@/constants.js';

const PROXY_IP = '172.17.0.1';
const CLIENT_IP = '198.51.100.7';

async function buildServer() {
  const app = fastify({ trustProxy: TRUSTED_PROXIES });
  await app.register(fastifyRateLimit, { max: 1, timeWindow: '1 minute' });
  app.get('/ip', (request) => ({ ip: request.ip }));

  return app;
}

function requestIp(
  app: Awaited<ReturnType<typeof buildServer>>,
  forwardedFor: string,
  remoteAddress = PROXY_IP
) {
  return app.inject({
    headers: { 'x-forwarded-for': forwardedFor },
    remoteAddress,
    url: '/ip',
  });
}

describe('client ip', () => {
  it('uses the address added by the proxy', async () => {
    const app = await buildServer();
    const response = await requestIp(app, CLIENT_IP);

    expect(response.json()).toEqual({ ip: CLIENT_IP });
  });

  it('ignores addresses sent by the client', async () => {
    const app = await buildServer();
    const response = await requestIp(app, `203.0.113.50, ${CLIENT_IP}`);

    expect(response.json()).toEqual({ ip: CLIENT_IP });
  });

  it('ignores the header when the request skips the proxy', async () => {
    const app = await buildServer();
    const response = await requestIp(app, '203.0.113.50', CLIENT_IP);

    expect(response.json()).toEqual({ ip: CLIENT_IP });
  });

  it('keeps one rate limit when the client changes the header', async () => {
    const app = await buildServer();
    const first = await requestIp(app, `203.0.113.50, ${CLIENT_IP}`);
    const second = await requestIp(app, `203.0.113.51, ${CLIENT_IP}`);
    const otherClient = await requestIp(app, '198.51.100.8');

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(429);
    expect(otherClient.statusCode).toBe(200);
  });
});
