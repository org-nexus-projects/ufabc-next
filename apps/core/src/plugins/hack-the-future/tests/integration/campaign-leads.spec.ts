import { randomUUID } from 'node:crypto';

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

import communicationsConnectorPlugin from '../../../custom/communications-connector.js';
import zodPlugin from '../../../external/zod.js';
import { configureOptionalPlugins } from '../../../optional.js';
import {
  campaignLeadConfirmationRecoveryJob,
  requestCampaignLeadConfirmationJob,
} from '../../jobs.js';
import { CampaignLead, CAMPAIGN } from '../../model.js';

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

const leadUrl = '/public/campaigns/hack-the-future/lead';
const exportUrl = '/backoffice/campaigns/hack-the-future/leads.csv';
const developmentConfig = {
  NODE_ENV: 'dev' as const,
  INTERNAL_TOKEN: 'test-internal-token',
};
const communicationsUrl = 'https://communications.example.com';
const directMessagesUrl = `${communicationsUrl}/v2/messages/direct`;

it('disables campaign routes and jobs without touching MongoDB', async () => {
  const app = fastify();
  await app.register(zodPlugin);
  app.get('/health', async () => ({ ok: true }));
  const disabled = configureOptionalPlugins({
    HACK_THE_FUTURE_ENABLED: 'false',
  });
  await disabled.registerRoutes(app);
  try {
    expect(disabled.jobs).toEqual({});
    expect(disabled.privateCollections).toEqual([]);
    expect(
      (await app.inject({ method: 'POST', url: leadUrl })).statusCode
    ).toBe(404);
    expect((await app.inject({ url: exportUrl })).statusCode).toBe(404);
    expect((await app.inject({ url: '/health' })).statusCode).toBe(200);
  } finally {
    await app.close();
  }
});

it('registers notification jobs whenever the campaign is enabled', () => {
  expect(Object.keys(configureOptionalPlugins({}).jobs)).toEqual([
    requestCampaignLeadConfirmationJob.name,
    campaignLeadConfirmationRecoveryJob.name,
  ]);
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
  });

  beforeEach(async () => {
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
    await configureOptionalPlugins({}).registerRoutes(app);
    await app.ready();
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await app?.close();
    await CampaignLead.deleteMany({});
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1)
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await mongo?.stop();
  });

  it('creates only one lead when two public requests reach MongoDB together', async () => {
    await CampaignLead.init();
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
      { deduplication: { id: 'shirt-confirmation-' + lead._id } }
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
        whatsappStatus: 'pending',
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
    expect(result.body).toContain(',pending\r\n');
  });

  const submit = () =>
    app.inject({
      method: 'POST',
      url: leadUrl,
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
    result: { status: string; messageId?: string },
    options: { token?: string; occurredAt?: string } = {}
  ) =>
    app.inject({
      method: 'POST',
      url: '/internal/communications/events',
      headers: {
        'x-internal-token': options.token ?? developmentConfig.INTERNAL_TOKEN,
      },
      payload: {
        eventKey: id + ':' + result.status,
        eventType: 'communications.direct_message.status_change',
        occurredAt: options.occurredAt ?? '2026-01-01T00:00:00.000Z',
        data: { idempotencyKey: 'shirt-confirmation-' + id, ...result },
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

  it('recovers only old pending registrations after Redis rejects the initial dispatch', async () => {
    dispatch.mockRejectedValueOnce(new Error('Simulated Redis outage'));
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    const lead = await CampaignLead.findOne().orFail();
    expect(lead.whatsappStatus).toBe('pending');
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
      whatsappStatus: 'queued',
    });

    const leadId = String(lead._id);
    await runRecovery();
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(dispatch).toHaveBeenLastCalledWith(
      requestCampaignLeadConfirmationJob.name,
      { globalTraceId: leadId, leadId },
      { deduplication: { id: 'shirt-confirmation-' + leadId } }
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('skips an exhausted pending lead during recovery while allowing a manual retry', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({ status: 'queued' }, { status: 202 })
      );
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
      (await CampaignLead.findById(leadId))?.whatsappRequestExhaustedAt
    ).toBeUndefined();

    await expect(runJob(leadId, 4)).rejects.toMatchObject({ statusCode: 503 });
    expect(await CampaignLead.findById(leadId)).toMatchObject({
      whatsappRequestExhaustedAt: expect.any(Date),
      whatsappStatus: 'pending',
    });
    await runRecovery();
    expect(dispatch).not.toHaveBeenCalled();

    await runJob(leadId, 5);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect((await CampaignLead.findById(leadId))?.whatsappStatus).toBe(
      'queued'
    );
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
    const sent = { status: 'sent', messageId: 'abc' };
    expect(
      (await webhook(id, sent, { token: 'wrong' })).statusCode
    ).toBeGreaterThanOrEqual(400);
    expect((await webhook(id, { status: 'sent' })).statusCode).toBe(400);
    expect((await webhook(id, { status: 'queued' })).statusCode).toBe(400);
    expect((await webhook(id, sent)).statusCode).toBe(200);
    expect((await webhook(id, sent)).statusCode).toBe(200);
    expect((await webhook(id, { status: 'failed' })).statusCode).toBe(200);
    resolveResponse(Response.json({ status: 'queued' }, { status: 202 }));
    await attempt;
    expect((await CampaignLead.findOne())?.whatsappStatus).toBe('sent');
  });

  it('propagates the validation error for an invalid success body and leaves the status pending', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ status: 'sent' }, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    const lead = await CampaignLead.findOne().orFail();
    await expect(runJob(String(lead._id))).rejects.toMatchObject({
      message: expect.stringContaining('messageId'),
      name: 'ZodError',
    });
    expect((await CampaignLead.findById(lead._id))?.whatsappStatus).toBe(
      'pending'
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
      .mockResolvedValueOnce(
        Response.json({ status: 'queued' }, { status: 202 })
      );
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    const id = String((await CampaignLead.findOne().orFail())._id);
    await expect(runJob(id)).rejects.toMatchObject({
      data: upstreamError,
      name: 'FetchError',
      statusCode: 503,
    });
    expect((await CampaignLead.findById(id))?.whatsappStatus).toBe('pending');

    await runJob(id);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0][0]).toBe(directMessagesUrl);
    expect(fetch.mock.calls[0][1]?.body).toEqual(fetch.mock.calls[1][1]?.body);
    expect((await CampaignLead.findById(id))?.whatsappStatus).toBe('queued');
    await runJob(id);
    expect(fetch).toHaveBeenCalledTimes(2);

    const review = { status: 'manual_review' };
    expect((await webhook(id, review)).statusCode).toBe(200);
    const marked = await CampaignLead.findById(id);
    expect(marked?.whatsappStatus).toBe('manual_review');
    await expect(marked?.validate()).resolves.toBeUndefined();
    expect(marked?.whatsappReviewAt).toBeInstanceOf(Date);
    expect((await webhook(id, review)).statusCode).toBe(200);
    expect((await CampaignLead.findById(id))?.whatsappReviewAt).toEqual(
      marked?.whatsappReviewAt
    );

    expect(
      (
        await webhook(
          id,
          { messageId: 'abc', status: 'sent' },
          {
            occurredAt: '2026-01-01T00:00:01.000Z',
          }
        )
      ).statusCode
    ).toBe(200);
    expect((await webhook(id, review)).statusCode).toBe(200);
    expect((await CampaignLead.findById(id))?.whatsappReviewAt).toBeUndefined();
    expect(await CampaignLead.findOne()).toMatchObject({
      whatsappStatus: 'sent',
      whatsappMessageId: 'abc',
    });
  });

  it('records a definitive failure and skips it when a job is already queued', async () => {
    const lead = await CampaignLead.create({
      campaign: CAMPAIGN,
      name: 'Test Lead',
      whatsapp: '5511999990000',
      whatsappStatus: 'pending',
    });
    expect(
      (await webhook(String(lead._id), { status: 'failed' })).statusCode
    ).toBe(200);
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await runJob(String(lead._id));
    expect(fetch).not.toHaveBeenCalled();
    expect((await CampaignLead.findOne())?.whatsappStatus).toBe('failed');
  });
});
