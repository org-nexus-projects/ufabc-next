import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { currentQuad } from '@next/utils';
import { fastify, type FastifyInstance } from 'fastify';
import {
  GenericContainer,
  type StartedTestContainer,
  Wait,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { buildApp } from '../../src/app.js';
import { startCommunicationsEmulator } from '../emulators/communications.js';

const fixtureDatabase = 'campaign_tests';
const webhookUrl = '/v2/webhooks/communications';
const signupUrl = (slug: string) => `/v2/campaigns/${slug}/leads`;
const csvUrl = (slug: string) => `/v2/backoffice/campaigns/${slug}/leads.csv`;

describe('campaign leads through the Core app', () => {
  let mongo: StartedTestContainer | undefined;
  let redis: StartedTestContainer | undefined;
  let app: FastifyInstance | undefined;
  let communications: Awaited<ReturnType<typeof startCommunicationsEmulator>>;
  let scheduledUpstreams: FastifyInstance | undefined;
  let adminAuthorization: string;
  let requestAddress = 0;

  beforeAll(async () => {
    mongo = await new GenericContainer('mongo:8.2')
      .withExposedPorts(27017)
      .withWaitStrategy(Wait.forLogMessage(/Waiting for connections/))
      .start();
    redis = await new GenericContainer('redis:7-alpine')
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
      .start();
    communications = await startCommunicationsEmulator();
    scheduledUpstreams = fastify();
    scheduledUpstreams.get('/v2/components/enrolled', async () => ({}));
    scheduledUpstreams.get('/files', async (_request, reply) =>
      reply
        .type('text/html')
        .send(
          `<table id="tabelaplanos${currentQuad().replace(':', '')}"><tbody><tr><td></td></tr></tbody></table>`
        )
    );
    const scheduledUpstreamsUrl = await scheduledUpstreams.listen({
      host: '127.0.0.1',
      port: 0,
    });

    const setupFile = fileURLToPath(
      new URL(
        '../../../../scripts/docker/mongo/mongosh/setup-campaigns.js',
        import.meta.url
      )
    );
    await mongo.copyFilesToContainer([
      { source: setupFile, target: '/tmp/setup-campaigns.js' },
    ]);
    const setup = await mongo.exec([
      'mongosh',
      '--quiet',
      `mongodb://127.0.0.1:27017/${fixtureDatabase}`,
      '--file',
      '/tmp/setup-campaigns.js',
    ]);
    expect(setup.exitCode, setup.output).toBe(0);

    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('NEXT_JOBS_ENABLED', 'true');
    vi.stubEnv(
      'MONGODB_CONNECTION_URL',
      `mongodb://${mongo.getHost()}:${mongo.getMappedPort(27017)}/${fixtureDatabase}`
    );
    vi.stubEnv(
      'REDIS_CONNECTION_URL',
      `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`
    );
    vi.stubEnv('COMMUNICATIONS_URL', communications.url);
    vi.stubEnv('INTERNAL_TOKEN', communications.token);
    vi.stubEnv('CMCC_URL', scheduledUpstreamsUrl);
    vi.stubEnv('EXTRACTOR_URL', 'http://127.0.0.1');
    vi.stubEnv('NEXT_AGENT_URL', 'http://127.0.0.1');
    vi.stubEnv('OAUTH_GOOGLE_CLIENT_ID', 'integration-test-client');
    vi.stubEnv('OAUTH_GOOGLE_SECRET', 'integration-test-secret');
    vi.stubEnv('UFABC_PARSER_REQUESTER_KEY', 'integration-test-parser-key');
    vi.stubEnv('UFABC_PARSER_URL', scheduledUpstreamsUrl);
    vi.stubEnv('UFABC_PARSER_WEBHOOK_SECRET', 'integration-test-parser-secret');

    app = fastify();
    await buildApp(app);
    await app.ready();
    const token = await app.inject({ method: 'POST', url: '/_test/token' });
    expect(token.statusCode).toBe(200);
    adminAuthorization = `Bearer ${token.json().token}`;
  }, 90_000);

  afterAll(async () => {
    try {
      await communications?.close();
      await app?.close();
    } finally {
      vi.unstubAllEnvs();
      await Promise.all([
        scheduledUpstreams?.close(),
        redis?.stop(),
        mongo?.stop(),
      ]);
    }
  });

  async function campaignFixture(
    status: 'active' | 'closed' | 'draft',
    confirmationMessage = 'Inscrição confirmada.'
  ) {
    const slug = `campaign-${randomUUID()}`;
    await app!.mongoose.connection.db!.collection('campaigns').insertOne({
      slug,
      name: 'Campanha de integração',
      status,
      confirmationMessage,
    });
    return slug;
  }

  function signup(slug: string, whatsapp: string, nome = 'Pessoa Teste') {
    return app!.inject({
      method: 'POST',
      url: signupUrl(slug),
      payload: { nome, whatsapp },
      remoteAddress: `192.0.2.${++requestAddress}`,
    });
  }

  function csv(slug: string) {
    return app!.inject({
      url: csvUrl(slug),
      headers: { authorization: adminAuthorization },
    });
  }

  function webhook(
    idempotencyKey: string,
    status: 'awaiting_delivery' | 'delivered' | 'manual_review' | 'failed',
    occurredAt: string,
    token = communications.token
  ) {
    return app!.inject({
      method: 'POST',
      url: webhookUrl,
      headers: { 'x-internal-token': token },
      payload: {
        eventKey: `${idempotencyKey}:${status}`,
        eventType: 'communications.direct_message.status_change',
        occurredAt,
        data: {
          idempotencyKey,
          status,
          ...(status === 'failed'
            ? { reason: 'no_active_session' }
            : status === 'manual_review'
              ? {}
              : { messageId: 'test-message' }),
        },
      },
    });
  }

  it('accepts preflight and concurrent public signups only once for the same phone', async () => {
    const slug = await campaignFixture('active');
    const preflight = await app!.inject({
      method: 'OPTIONS',
      url: signupUrl(slug),
      headers: {
        origin: 'https://ufabcnext.com',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('*');

    const replies = await Promise.all([
      signup(slug, '(11) 99999-0001'),
      signup(slug, '5511999990001'),
    ]);
    expect(replies.map((reply) => reply.statusCode).sort()).toEqual([200, 201]);
    for (const reply of replies) expect(reply.json()).toEqual({ ok: true });
    await vi.waitFor(async () => {
      const result = await csv(slug);
      expect(result.body.match(/5511999990001/g)).toHaveLength(1);
      expect(result.body).toContain(',requested\r\n');
    });
  });

  it('asks Communications to send each campaign’s configured message', async () => {
    const first = await campaignFixture(
      'active',
      'Mensagem da primeira campanha.'
    );
    const second = await campaignFixture(
      'active',
      'Mensagem da segunda campanha.'
    );

    expect((await signup(first, '11999990002')).statusCode).toBe(201);
    expect((await signup(second, '11999990002')).statusCode).toBe(201);
    await vi.waitFor(() => {
      expect(
        communications.requests.filter(
          (request) => request.whatsapp === '5511999990002'
        )
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ text: 'Mensagem da primeira campanha.' }),
          expect.objectContaining({ text: 'Mensagem da segunda campanha.' }),
        ])
      );
    });
  });

  it('returns 410 for draft and closed campaigns and 404 for an unknown slug', async () => {
    const draft = await campaignFixture('draft');
    const closed = await campaignFixture('closed');

    expect((await signup(draft, '11999990003')).statusCode).toBe(410);
    expect((await signup(closed, '11999990003')).statusCode).toBe(410);
    expect((await signup('missing-campaign', '11999990003')).statusCode).toBe(
      404
    );
    expect((await csv(closed)).statusCode).toBe(200);
    expect((await csv(closed)).body).not.toContain('5511999990003');
  });

  it('validates the public request and restricts CSV export to admins', async () => {
    const slug = await campaignFixture('active');
    expect((await signup(slug, '123', 'Pessoa')).statusCode).toBe(400);
    const regularAuthorization = `Bearer ${app!.jwt.sign({ permissions: [] })}`;

    expect((await app!.inject({ url: csvUrl(slug) })).statusCode).toBe(401);
    expect(
      (
        await app!.inject({
          url: csvUrl(slug),
          headers: { authorization: regularAuthorization },
        })
      ).statusCode
    ).toBe(403);

    const result = await csv(slug);
    expect(result.statusCode).toBe(200);
    expect(result.headers['content-type']).toContain('text/csv');
    expect(result.headers['cache-control']).toBe('no-store');
    expect(result.headers['content-disposition']).toBe(
      `attachment; filename="${slug}-leads.csv"`
    );
    expect(result.body).toContain(
      'Nome,WhatsApp,Inscrição (UTC),Status WhatsApp'
    );
  });

  it('applies a definitive failure submitted to the webhook', async () => {
    const slug = await campaignFixture('active');
    const whatsapp = '5511999990006';
    expect((await signup(slug, whatsapp)).statusCode).toBe(201);
    await vi.waitFor(async () => {
      expect((await csv(slug)).body).toMatch(
        /5511999990006,[^\r\n]+,requested/
      );
    });
    const request = communications.requests.find(
      (message) => message.whatsapp === whatsapp
    )!;
    const response = await webhook(
      request.idempotencyKey,
      'failed',
      '2026-01-01T00:00:01.000Z'
    );
    expect(response.json()).toEqual({ ok: true });
    await vi.waitFor(async () => {
      expect((await csv(slug)).body).toMatch(/5511999990006,[^\r\n]+,failed/);
    });
  });

  it.each([
    {
      label: 'an unsupported event type',
      eventType: 'communications.unsupported',
      data: { status: 'manual_review' },
    },
    {
      label: 'an unsupported status',
      eventType: 'communications.direct_message.status_change',
      data: { status: 'queued' },
    },
    {
      label: 'an ACK without a message ID',
      eventType: 'communications.direct_message.status_change',
      data: { status: 'awaiting_delivery' },
    },
    {
      label: 'a delivery without a message ID',
      eventType: 'communications.direct_message.status_change',
      data: { status: 'delivered' },
    },
    {
      label: 'a failure without a valid reason',
      eventType: 'communications.direct_message.status_change',
      data: { status: 'failed', reason: 'unknown_reason' },
    },
  ])(
    'rejects $label before enqueueing the webhook',
    async ({ eventType, data }) => {
      const response = await app!.inject({
        method: 'POST',
        url: webhookUrl,
        headers: { 'x-internal-token': communications.token },
        payload: {
          eventKey: randomUUID(),
          eventType,
          occurredAt: '2026-01-01T00:00:01.000Z',
          data: { idempotencyKey: 'campaign-confirmation-test', ...data },
        },
      });
      expect(response.statusCode).toBe(400);
    }
  );

  it('honors the webhook before the POST reply and processes duplicate and older events safely', async () => {
    const slug = await campaignFixture('active');
    const whatsapp = '5511999990004';
    const release = communications.holdReply(whatsapp);

    try {
      expect((await signup(slug, whatsapp)).statusCode).toBe(201);
      await vi.waitFor(() => {
        expect(
          communications.requests.find(
            (request) => request.whatsapp === whatsapp
          )
        ).toBeDefined();
      });
      const { idempotencyKey } = communications.requests.find(
        (request) => request.whatsapp === whatsapp
      )!;
      const deliveredAt = '2026-01-01T00:00:02.000Z';
      const oldAck = '2026-01-01T00:00:01.000Z';
      expect(
        (await webhook(idempotencyKey, 'delivered', deliveredAt, 'wrong'))
          .statusCode
      ).toBe(401);
      expect(
        (await webhook(idempotencyKey, 'delivered', deliveredAt)).json()
      ).toEqual({ ok: true });
      await vi.waitFor(async () =>
        expect((await csv(slug)).body).toContain(',delivered\r\n')
      );

      release();
      expect(
        (await webhook(idempotencyKey, 'delivered', deliveredAt)).statusCode
      ).toBe(200);
      expect(
        (await webhook(idempotencyKey, 'awaiting_delivery', oldAck)).statusCode
      ).toBe(200);

      const laterPhone = '5511999990005';
      expect((await signup(slug, laterPhone)).statusCode).toBe(201);
      await vi.waitFor(async () => {
        expect((await csv(slug)).body).toMatch(
          /5511999990005,[^\r\n]+,requested/
        );
      });
      const laterRequest = communications.requests.find(
        (request) => request.whatsapp === laterPhone
      )!;
      expect(
        (
          await webhook(
            laterRequest.idempotencyKey,
            'manual_review',
            deliveredAt
          )
        ).statusCode
      ).toBe(200);

      await vi.waitFor(async () => {
        const { body } = await csv(slug);
        expect(body).toMatch(/5511999990004,[^\r\n]+,delivered/);
        expect(body).toMatch(/5511999990005,[^\r\n]+,pending_review/);
      });
    } finally {
      release();
    }
  });
});
