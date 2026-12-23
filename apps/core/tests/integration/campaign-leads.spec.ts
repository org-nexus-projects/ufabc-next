import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { fastifyAutoload } from '@fastify/autoload';
import fastifyCors from '@fastify/cors';
import fastifyJwt from '@fastify/jwt';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifySensible from '@fastify/sensible';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import mongoose from 'mongoose';
import {
  GenericContainer,
  type StartedTestContainer,
  Wait,
} from 'testcontainers';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { CommunicationsIncomingWebhookController } from '../../src/controllers/communications-webhook-controller.js';
import {
  campaignLeadConfirmationRecoveryJob,
  requestCampaignLeadConfirmationJob,
} from '../../src/jobs/campaign-lead-confirmation.js';
import { jobRegistry } from '../../src/jobs/registry.js';
import { Campaign } from '../../src/models/Campaign.js';
import { CampaignLead } from '../../src/models/CampaignLead.js';
import communicationsConnectorPlugin from '../../src/plugins/custom/communications-connector.js';
import zodPlugin from '../../src/plugins/external/zod.js';
import { setupV2Routes } from '../../src/plugins/v2/setup.js';

vi.mock('ofetch', async (importOriginal) => {
  const original = await importOriginal<typeof import('ofetch')>();
  return {
    ...original,
    ofetch: original.ofetch.create(
      {},
      { fetch: (...args) => globalThis.fetch(...args) }
    ),
  };
});

const CAMPAIGN = 'hack-the-future';
const confirmationMessage = 'Obrigado por se inscrever.';
const acceptedAt = '2025-12-31T23:59:59.000Z';
const queued = { status: 'queued', occurredAt: acceptedAt };
const failed = { status: 'failed', reason: 'no_active_session' };
const leadUrl = '/public/campaigns/hack-the-future/lead';
const exportUrl = '/backoffice/campaigns/hack-the-future/leads.csv';
const developmentConfig = {
  NODE_ENV: 'dev' as const,
  INTERNAL_TOKEN: 'test-internal-token',
};
const communicationsUrl = 'https://communications.example.com';
const directMessagesUrl = `${communicationsUrl}/v2/messages/direct`;

it('registers campaign notification jobs in the Core registry', () => {
  expect(jobRegistry['request-campaign-lead-confirmation']).toBe(
    requestCampaignLeadConfirmationJob
  );
  expect(jobRegistry.campaign_lead_confirmation_recovery).toBe(
    campaignLeadConfirmationRecoveryJob
  );
  const { jobOptions, schedule } = requestCampaignLeadConfirmationJob.config;
  expect(schedule).toBeUndefined();
  expect(campaignLeadConfirmationRecoveryJob.config.schedule).toBe(60_000);
  expect(jobOptions).toMatchObject({
    attempts: 5,
    backoff: { delay: 30_000, type: 'exponential' },
  });
});

describe('campaign leads', () => {
  let mongo: StartedTestContainer | undefined;
  let app: FastifyInstance;
  const dispatch = vi.fn();
  const writeLog = vi.fn<(line: string) => void>();

  beforeAll(async () => {
    let uri = process.env.CAMPAIGN_TEST_MONGODB_URL;
    if (uri) {
      expect(['127.0.0.1', 'localhost', '[::1]']).toContain(
        new URL(uri).hostname
      );
    } else {
      mongo = await new GenericContainer('mongo:6')
        .withExposedPorts(27017)
        .withWaitStrategy(Wait.forLogMessage(/Waiting for connections/))
        .start();
      uri = `mongodb://${mongo.getHost()}:${mongo.getMappedPort(27017)}`;
    }
    await mongoose.connect(uri, {
      autoCreate: false,
      autoIndex: false,
      dbName: `campaign_test_${randomUUID()}`,
    });
    await CampaignLead.collection.createIndex(
      { campaign: 1, whatsapp: 1 },
      { unique: true }
    );
  });

  beforeEach(async () => {
    await Campaign.create({
      slug: CAMPAIGN,
      name: 'Hack the Future',
      status: 'active',
      confirmationMessage,
    });
    writeLog.mockReset();
    app = fastify({ logger: { stream: { write: writeLog } } });
    dispatch.mockReset().mockResolvedValue(undefined);
    app.decorate('manager', {
      dispatch,
    } as unknown as FastifyInstance['manager']);
    await app.register(fastifyCors, { origin: '*' });
    await app.register(fastifyJwt, { secret: 'campaign-test-jwt-secret' });
    await app.register(fastifyRateLimit, { global: false });
    await app.register(fastifySensible);
    await app.register(zodPlugin);
    await app.register(
      fp(
        async (app) => {
          app.decorate('config', {
            ...developmentConfig,
          } as FastifyInstance['config']);
        },
        { name: 'config' }
      )
    );
    await app.register(communicationsConnectorPlugin);
    await app.register(fastifyAutoload, {
      autoHooks: true,
      cascadeHooks: true,
      dir: join(import.meta.dirname, '../../src/routes'),
      matchFilter: /^\/(?:backoffice\/)?campaigns\/index\.ts$/u,
    });
    await setupV2Routes(app, [CommunicationsIncomingWebhookController]);
    await app.ready();
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await app?.close();
    await CampaignLead.deleteMany({});
    await Campaign.deleteMany({});
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1)
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await mongo?.stop();
  });

  it('creates only one lead when two public requests reach MongoDB together', async () => {
    expect(await CampaignLead.listIndexes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: { campaign: 1, whatsapp: 1 },
          unique: true,
        }),
      ])
    );

    const preflight = await app.inject({
      method: 'OPTIONS',
      url: leadUrl,
      headers: {
        origin: 'https://ufabcnext.com',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });
    expect(preflight.statusCode).toBe(204);

    const replies = await Promise.all([
      app.inject({
        method: 'POST',
        url: leadUrl,
        payload: { nome: 'Lead A', whatsapp: '+55 (11) 99999-0000' },
      }),
      app.inject({
        method: 'POST',
        url: leadUrl,
        payload: { nome: 'Lead B', whatsapp: '11999990000' },
      }),
    ]);

    expect(replies.map((reply) => reply.statusCode).sort()).toEqual([200, 201]);
    expect(dispatch).toHaveBeenCalledTimes(1);
    const lead = await CampaignLead.findOne().orFail();
    expect(dispatch).toHaveBeenCalledWith(
      requestCampaignLeadConfirmationJob.name,
      { globalTraceId: expect.any(String), leadId: String(lead._id) },
      { deduplication: { id: 'campaign-confirmation-' + lead._id } }
    );
    expect(replies.map((reply) => reply.json())).toEqual([
      { ok: true },
      { ok: true },
    ]);
    expect(
      writeLog.mock.calls.map(([line]) => JSON.parse(line))
    ).toContainEqual(
      expect.objectContaining({
        campaign: CAMPAIGN,

        mongoCode: 11000,
        msg: 'Campaign lead already registered',
      })
    );
    expect(await CampaignLead.find().lean()).toMatchObject([
      {
        campaign: CAMPAIGN,
        whatsapp: '5511999990000',
        confirmationStatus: 'pending_request',
      },
    ]);

    const invalid = await app.inject({
      method: 'POST',
      url: leadUrl,
      payload: { nome: ' ', whatsapp: '123' },
    });
    expect(invalid.statusCode).toBe(400);
    expect(await CampaignLead.countDocuments()).toBe(1);
  });

  it('requires a full name and accepts accents, hyphens and apostrophes', async () => {
    const whatsapp = '11999990000';
    for (const nome of ['Ana', 'Ana 123', 'Ana\tSilva']) {
      const reply = await app.inject({
        method: 'POST',
        url: leadUrl,
        payload: { nome, whatsapp },
      });
      expect(reply.statusCode).toBe(400);
    }
    expect(await CampaignLead.countDocuments()).toBe(0);

    const reply = await app.inject({
      method: 'POST',
      url: leadUrl,
      payload: { nome: '  Ana-Maria D’Ávila  ', whatsapp },
    });
    expect(reply.statusCode).toBe(201);
    expect((await CampaignLead.findOne().orFail()).name).toBe(
      'Ana-Maria D’Ávila'
    );
  });

  it('does not confirm the registration when the write fails', async () => {
    vi.spyOn(CampaignLead, 'create').mockRejectedValueOnce(
      new Error('Simulated database outage')
    );
    const reply = await app.inject({
      method: 'POST',
      url: leadUrl,
      payload: { nome: 'Lead Cadastro Falhou', whatsapp: '11999990000' },
    });
    expect(reply.statusCode).toBe(503);
    expect(
      writeLog.mock.calls.map(([line]) => JSON.parse(line))
    ).toContainEqual(
      expect.objectContaining({
        campaign: CAMPAIGN,
        errorType: 'Error',
        msg: 'Failed to save a campaign lead',
      })
    );
    expect(writeLog.mock.calls.flat().join('')).not.toContain(
      'Simulated database outage'
    );
    expect(await CampaignLead.countDocuments()).toBe(0);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('exports the CSV to admins only and neutralizes formulas in names', async () => {
    await CampaignLead.create({
      campaign: CAMPAIGN,
      name: '=1+1',
      whatsapp: '5511999990000',
    });
    const auth = (permissions: string[]) => ({
      authorization: `Bearer ${app.jwt.sign({ permissions })}`,
    });

    expect((await app.inject({ url: exportUrl })).statusCode).toBe(401);
    expect(
      (await app.inject({ url: exportUrl, headers: auth([]) })).statusCode
    ).toBe(403);
    const result = await app.inject({
      url: exportUrl,
      headers: auth(['admin']),
    });
    expect(result.statusCode).toBe(200);
    expect(result.headers['content-type']).toContain('text/csv');
    expect(result.headers['cache-control']).toBe('no-store');
    expect(result.body).toContain(`"'=1+1",5511999990000,`);
    expect(result.body).toContain(',pending_request\r\n');
  });

  const submit = (slug = CAMPAIGN) =>
    app.inject({
      method: 'POST',
      url: `/public/campaigns/${slug}/lead`,
      payload: { nome: 'Test Lead', whatsapp: '11999990000' },
    });
  const runJob = async (leadId: string, attemptsMade = 0) => {
    const handler = requestCampaignLeadConfirmationJob.config.handler!;
    await handler({
      app,
      manager: app.manager,
      job: {
        attemptsMade,
        data: { globalTraceId: 'campaign-test-trace', leadId },
        opts: requestCampaignLeadConfirmationJob.config.jobOptions,
      },
    } as Parameters<typeof handler>[0]);
  };

  const webhook = (
    id: string,
    result: { status: string; messageId?: string; reason?: string },
    options: { token?: string; occurredAt?: string } = {}
  ) =>
    app.inject({
      method: 'POST',
      url: '/v2/webhooks/communications',
      headers: {
        'x-internal-token': options.token ?? developmentConfig.INTERNAL_TOKEN,
      },
      payload: {
        eventKey: id + ':' + result.status,
        eventType: 'communications.direct_message.status_change',
        occurredAt: options.occurredAt ?? '2026-01-01T00:00:00.000Z',
        data: { idempotencyKey: 'campaign-confirmation-' + id, ...result },
      },
    });

  const runRecovery = async () => {
    const handler = campaignLeadConfirmationRecoveryJob.config.handler!;
    await handler({
      app,
      manager: app.manager,
      job: {},
    } as Parameters<typeof handler>[0]);
  };

  it('gates signup by campaign status and sends the message for each lead', async () => {
    const otherSlug = 'outra-campanha';
    const otherMessage = 'Confirmação da outra campanha.';
    await Campaign.create({
      slug: otherSlug,
      name: 'Outra campanha',
      confirmationMessage: otherMessage,
      status: 'draft',
    });

    expect((await submit('ausente')).statusCode).toBe(404);
    expect((await submit(otherSlug)).statusCode).toBe(409);
    await Campaign.updateOne({ slug: otherSlug }, { status: 'active' });
    expect((await submit()).statusCode).toBe(201);
    expect((await submit(otherSlug)).statusCode).toBe(201);
    await Campaign.updateOne({ slug: otherSlug }, { status: 'closed' });
    expect((await submit(otherSlug)).statusCode).toBe(409);

    const csv = await app.inject({
      url: `/backoffice/campaigns/${otherSlug}/leads.csv`,
      headers: {
        authorization: `Bearer ${app.jwt.sign({ permissions: ['admin'] })}`,
      },
    });
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-disposition']).toContain(
      `${otherSlug}-leads.csv`
    );

    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementation(async () => Response.json(queued, { status: 202 }));
    vi.stubGlobal('fetch', fetch);
    for (const slug of [CAMPAIGN, otherSlug]) {
      const lead = await CampaignLead.findOne({ campaign: slug }).orFail();
      await runJob(String(lead._id));
    }
    expect(fetch.mock.calls[0]?.[1]?.body).toContain(confirmationMessage);
    expect(fetch.mock.calls[1]?.[1]?.body).toContain(otherMessage);
  });

  it('keeps the lead pending after an idempotency conflict', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({}, { status: 409 }));
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    const lead = await CampaignLead.findOne().orFail();
    await expect(runJob(String(lead._id))).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((await CampaignLead.findById(lead._id))?.confirmationStatus).toBe(
      'pending_request'
    );
  });

  it('recovers only old pending registrations after Redis rejects the initial dispatch', async () => {
    dispatch.mockRejectedValueOnce(new Error('Simulated Redis outage'));
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    const lead = await CampaignLead.findOne().orFail();
    expect(lead.confirmationStatus).toBe('pending_request');
    expect(fetch).not.toHaveBeenCalled();
    expect(
      writeLog.mock.calls.map(([line]) => JSON.parse(line))
    ).toContainEqual(
      expect.objectContaining({
        leadId: String(lead._id),
        msg: 'Failed to enqueue campaign lead confirmation',
      })
    );

    await runRecovery();
    expect(dispatch).toHaveBeenCalledTimes(1);

    const createdAt = new Date(Date.now() - 6 * 60_000);
    await CampaignLead.collection.updateOne(
      { _id: lead._id },
      { $set: { createdAt, updatedAt: new Date() } }
    );
    await CampaignLead.create({
      campaign: CAMPAIGN,
      createdAt,
      name: 'Queued Lead',
      whatsapp: '5511999990001',
      confirmationStatus: 'requested',
    });

    const leadId = String(lead._id);
    await runRecovery();
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(dispatch).toHaveBeenLastCalledWith(
      requestCampaignLeadConfirmationJob.name,
      { globalTraceId: leadId, leadId },
      { deduplication: { id: 'campaign-confirmation-' + leadId } }
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('skips an exhausted pending lead during recovery while allowing a manual retry', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(Response.json(queued, { status: 202 }));
    vi.stubGlobal('fetch', fetch);
    const lead = await CampaignLead.create({
      campaign: CAMPAIGN,
      createdAt: new Date(Date.now() - 6 * 60_000),
      name: 'Test Lead',
      whatsapp: '5511999990000',
    });
    const leadId = String(lead._id);
    await expect(runJob(leadId, 3)).rejects.toMatchObject({ statusCode: 503 });
    expect(
      (await CampaignLead.findById(leadId))?.confirmationStatusReason
    ).toBeUndefined();

    await expect(runJob(leadId, 4)).rejects.toMatchObject({ statusCode: 503 });
    expect(await CampaignLead.findById(leadId)).toMatchObject({
      confirmationStatusReason: 'request_retries_exhausted',
      confirmationStatus: 'pending_request',
    });
    await runRecovery();
    expect(dispatch).not.toHaveBeenCalled();

    await runJob(leadId, 5);
    expect(fetch).toHaveBeenCalledTimes(3);
    const accepted = await CampaignLead.findById(leadId).orFail();
    expect(accepted.confirmationStatus).toBe('requested');
    expect(accepted.confirmationStatusReason).toBeUndefined();
  });

  it('leaves the POST to the worker and preserves an early authenticated result', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    let resolveResponse!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    const fetch = vi.fn(() => pending);
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    expect(fetch).not.toHaveBeenCalled();

    const id = String((await CampaignLead.findOne().orFail())._id);
    const attempt = runJob(id);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    const delivered = { status: 'delivered', messageId: 'abc' };
    expect(
      (await webhook(id, delivered, { token: 'wrong' })).statusCode
    ).toBeGreaterThanOrEqual(400);
    expect((await webhook(id, { status: 'delivered' })).statusCode).toBe(400);
    expect((await webhook(id, { status: 'queued' })).statusCode).toBe(400);
    expect((await webhook(id, delivered)).statusCode).toBe(200);
    expect((await webhook(id, delivered)).statusCode).toBe(200);
    expect((await webhook(id, failed)).statusCode).toBe(200);
    resolveResponse(Response.json(queued, { status: 202 }));
    await attempt;
    expect((await CampaignLead.findOne())?.confirmationStatus).toBe(
      'delivered'
    );
  });

  it.each([
    new Response(null, { status: 204 }),
    Response.json(
      { status: 'delivered', messageId: 'abc', occurredAt: acceptedAt },
      { status: 200 }
    ),
  ])('records only acceptance for a successful POST (%s)', async (response) => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    expect((await submit()).statusCode).toBe(201);
    const lead = await CampaignLead.findOne().orFail();
    const id = String(lead._id);
    await runJob(id);
    expect(await CampaignLead.findById(id)).toMatchObject({
      confirmationStatus: 'requested',
      confirmationStatusAt: null,
    });
    expect(
      (await webhook(id, { status: 'delivered', messageId: 'abc' })).statusCode
    ).toBe(200);
    expect((await CampaignLead.findById(id))?.confirmationStatus).toBe(
      'delivered'
    );
  });

  it('reports a missing Communications URL as a typed error', async () => {
    expect((await submit()).statusCode).toBe(201);
    const lead = await CampaignLead.findOne().orFail();
    await expect(runJob(String(lead._id))).rejects.toMatchObject({
      code: 'COMMUNICATIONS_URL_NOT_CONFIGURED',
      message: 'COMMUNICATIONS_URL is not configured',
    });
  });

  it('keeps the original transport error and exposes the underlying connection failure', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const connectionError = new Error('connect ECONNREFUSED');
    const transportError = new TypeError('fetch failed', {
      cause: connectionError,
    });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(transportError));
    expect((await submit()).statusCode).toBe(201);
    const lead = await CampaignLead.findOne().orFail();
    await expect(runJob(String(lead._id))).rejects.toMatchObject({
      cause: transportError,
      name: 'FetchError',
    });
  });

  it('reuses the request after failure and skips leads after acceptance', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const upstreamError = {
      code: 'COM0010',
      description: 'No active WhatsApp session',
    };
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json(upstreamError, { status: 503 }))
      .mockResolvedValueOnce(Response.json(queued, { status: 202 }));
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    const id = String((await CampaignLead.findOne().orFail())._id);
    await expect(runJob(id)).rejects.toMatchObject({
      data: upstreamError,
      name: 'FetchError',
      statusCode: 503,
    });
    expect((await CampaignLead.findById(id))?.confirmationStatus).toBe(
      'pending_request'
    );

    await runJob(id);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0][0]).toBe(directMessagesUrl);
    expect(fetch.mock.calls[0][1]?.body).toEqual(fetch.mock.calls[1][1]?.body);
    expect((await CampaignLead.findById(id))?.confirmationStatus).toBe(
      'requested'
    );
    await runJob(id);
    expect(fetch).toHaveBeenCalledTimes(2);

    const review = { status: 'manual_review' };
    expect((await webhook(id, review)).statusCode).toBe(200);
    const marked = await CampaignLead.findById(id);
    expect(marked?.confirmationStatus).toBe('pending_review');
    await expect(marked?.validate()).resolves.toBeUndefined();
    expect(marked?.confirmationStatusAt).toBeInstanceOf(Date);
    expect((await webhook(id, review)).statusCode).toBe(200);
    expect((await CampaignLead.findById(id))?.confirmationStatusAt).toEqual(
      marked?.confirmationStatusAt
    );

    expect(
      (
        await webhook(
          id,
          { messageId: 'abc', status: 'delivered' },
          {
            occurredAt: '2026-01-01T00:00:01.000Z',
          }
        )
      ).statusCode
    ).toBe(200);
    expect((await webhook(id, review)).statusCode).toBe(200);
    expect(await CampaignLead.findOne()).toMatchObject({
      confirmationStatus: 'delivered',
      confirmationStatusAt: new Date('2026-01-01T00:00:01.000Z'),
    });
  });

  it('records a definitive failure and skips it when a job is already queued', async () => {
    const lead = await CampaignLead.create({
      campaign: CAMPAIGN,
      name: 'Test Lead',
      whatsapp: '5511999990000',
      confirmationStatus: 'pending_request',
    });
    expect((await webhook(String(lead._id), failed)).statusCode).toBe(200);
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await runJob(String(lead._id));
    expect(fetch).not.toHaveBeenCalled();
    expect(await CampaignLead.findOne()).toMatchObject({
      confirmationStatus: 'failed',
      confirmationStatusReason: 'no_active_session',
    });
  });
});
