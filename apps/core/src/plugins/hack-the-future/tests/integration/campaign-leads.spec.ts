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
  submitCampaignLeadConfirmation,
  recoverConfirmations,
  campaignLeadConfirmationRecoveryJob,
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
    campaignLeadConfirmationRecoveryJob.name,
  ]);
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
        expect.objectContaining({
          key: { campaign: 1, whatsappStatus: 1, whatsappNextAttemptAt: 1 },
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
    expect(dispatch).not.toHaveBeenCalled();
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
  });

  const submit = () =>
    app.inject({
      method: 'POST',
      url: leadUrl,
      payload: { nome: 'Test Lead', whatsapp: '11999990000' },
    });
  const webhook = (
    id: string,
    result: object,
    token = developmentConfig.INTERNAL_TOKEN
  ) =>
    app.inject({
      method: 'POST',
      url: '/internal/campaigns/hack-the-future/whatsapp',
      headers: { 'x-internal-token': token },
      payload: { idempotencyKey: 'shirt-confirmation-' + id, result },
    });
  it('responds before Communications and protects an early authenticated result', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    let resolveResponse!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    const fetch = vi.fn(() => pending);
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    const id = String((await CampaignLead.findOne())!._id);
    const sent = { status: 'sent', messageId: 'abc' };
    expect(
      (await webhook(id, sent, 'wrong')).statusCode
    ).toBeGreaterThanOrEqual(400);
    expect((await webhook(id, { status: 'sent' })).statusCode).toBe(400);
    expect((await webhook(id, { status: 'queued' })).statusCode).toBe(400);
    expect((await webhook(id, sent)).statusCode).toBe(200);
    expect((await webhook(id, sent)).statusCode).toBe(200);
    expect((await webhook(id, { status: 'failed' })).statusCode).toBe(409);
    resolveResponse(Response.json({ status: 'queued' }, { status: 202 }));
    await new Promise((resolve) => setImmediate(resolve));
    expect((await CampaignLead.findOne())?.whatsappStatus).toBe('sent');
  });
  it('keeps the lead pending when Communications responds with an invalid success body', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ status: 'sent' }, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    await vi.waitFor(() =>
      expect(
        writeLog.mock.calls.some(([line]) => line.includes('remains pending'))
      ).toBe(true)
    );
    const lead = await CampaignLead.findOne();
    expect(lead?.whatsappStatus).toBe('pending');
    expect(lead?.whatsappNextAttemptAt).toBeInstanceOf(Date);
  });

  it('backs off and submits pending leads without polling queued leads', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({ status: 'queued' }, { status: 202 })
      );
    vi.stubGlobal('fetch', fetch);
    expect((await submit()).statusCode).toBe(201);
    await vi.waitFor(() =>
      expect(
        writeLog.mock.calls.some(([line]) => line.includes('remains pending'))
      ).toBe(true)
    );
    const id = String((await CampaignLead.findOne())!._id);
    await recoverConfirmations(app);
    expect(fetch).toHaveBeenCalledTimes(1);
    await CampaignLead.updateOne(
      {},
      { $set: { whatsappNextAttemptAt: new Date(0) } }
    );
    await Promise.all([
      recoverConfirmations(app),
      submitCampaignLeadConfirmation(app, id),
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0][0]).toBe(directMessagesUrl);
    expect(fetch.mock.calls[0][1]?.body).toEqual(fetch.mock.calls[1][1]?.body);
    expect((await CampaignLead.findOne())?.whatsappStatus).toBe('queued');
    await recoverConfirmations(app);
    expect(fetch).toHaveBeenCalledTimes(2);

    const review = { status: 'manual_review' };
    expect((await webhook(id, review)).statusCode).toBe(200);
    const marked = await CampaignLead.findById(id);
    expect(marked?.whatsappStatus).toBe('manual_review');
    await expect(marked?.validate()).resolves.toBeUndefined();
    await recoverConfirmations(app);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(marked?.whatsappReviewAt).toBeInstanceOf(Date);
    expect((await webhook(id, review)).statusCode).toBe(200);
    expect((await CampaignLead.findById(id))?.whatsappReviewAt).toEqual(
      marked?.whatsappReviewAt
    );

    expect(
      (await webhook(id, { messageId: 'abc', status: 'sent' })).statusCode
    ).toBe(200);
    expect((await webhook(id, review)).statusCode).toBe(200);
    expect((await CampaignLead.findById(id))?.whatsappReviewAt).toBeUndefined();
    expect(await CampaignLead.findOne()).toMatchObject({
      whatsappStatus: 'sent',
      whatsappMessageId: 'abc',
    });
  });
  it('records a definitive failure and skips it during recovery', async () => {
    const lead = await CampaignLead.create({
      campaign: CAMPAIGN,
      name: 'Test Lead',
      whatsapp: '5511999990000',
    });
    expect(
      (await webhook(String(lead._id), { status: 'failed' })).statusCode
    ).toBe(200);
    await recoverConfirmations(app);
    expect((await CampaignLead.findOne())?.whatsappStatus).toBe('failed');
  });
});
