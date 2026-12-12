import { randomUUID } from 'node:crypto';

import fastifyCors from '@fastify/cors';
import fastifyJwt from '@fastify/jwt';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifySensible from '@fastify/sensible';
import type { Job } from 'bullmq';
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
  campaignLeadConfirmationJob,
  campaignLeadConfirmationRecoveryJob,
  confirmationJobName,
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
const productionConfig = {
  NODE_ENV: 'prod' as const,
  INTERNAL_TOKEN: 'test-internal-token',
};
const communicationsUrl = 'https://communications.example.com';
const directMessagesUrl = `${communicationsUrl}/v2/messages/direct`;

it('disables campaign routes and jobs without touching MongoDB', async () => {
  const app = fastify();
  app.get('/health', async () => ({ ok: true }));
  const disabled = configureOptionalPlugins(
    { ...productionConfig, COMMUNICATIONS_URL: communicationsUrl },
    { HACK_THE_FUTURE_ENABLED: 'false' }
  );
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

it('registers notification jobs only when enabled and configured for production', () => {
  const config = { ...productionConfig, COMMUNICATIONS_URL: communicationsUrl };
  expect(Object.keys(configureOptionalPlugins(config, {}).jobs)).toEqual([
    campaignLeadConfirmationJob.name,
    campaignLeadConfirmationRecoveryJob.name,
  ]);
  expect(
    configureOptionalPlugins({ ...config, NODE_ENV: 'dev' }, {}).jobs
  ).toEqual({});
  expect(configureOptionalPlugins(productionConfig, {}).jobs).toEqual({});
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
    dispatch.mockReset();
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
            ...productionConfig,
          } as FastifyInstance['config']);
        },
        { name: 'config' }
      )
    );
    await app.register(communicationsConnectorPlugin);
    await configureOptionalPlugins(app.config, {}).registerRoutes(app);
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
    expect(await CampaignLead.listIndexes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: { campaign: 1, whatsapp: 1 },
          unique: true,
        }),
        expect.objectContaining({
          key: { campaign: 1, whatsappStatus: 1, whatsappAttemptedAt: 1 },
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
    expect(replies.map((reply) => reply.json())).toEqual([
      { ok: true },
      { ok: true },
    ]);
    expect(
      writeLog.mock.calls.map(([line]) => JSON.parse(line))
    ).toContainEqual(
      expect.objectContaining({
        campaign: CAMPAIGN,
        name: expect.stringMatching(/^Lead [AB]$/),
        whatsapp: '5511999990000',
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
        name: 'Lead Cadastro Falhou',
        whatsapp: '5511999990000',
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

  it('recovers a saved lead after enqueue fails and claims the send only once', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    dispatch.mockRejectedValueOnce(new Error('Simulated queue outage'));

    const reply = await app.inject({
      method: 'POST',
      url: leadUrl,
      payload: { nome: 'Lead Teste', whatsapp: '11999990000' },
    });
    expect(reply.statusCode).toBe(201);
    const lead = await CampaignLead.findOne().orFail();
    expect(lead.whatsappStatus).toBe('pending');

    const leadId = lead._id.toString();
    const job = { data: { leadId } } as Job;
    const context = { app, manager: app.manager, job };
    await campaignLeadConfirmationRecoveryJob.config.handler!(context);
    expect(dispatch).toHaveBeenLastCalledWith(
      confirmationJobName,
      expect.objectContaining({ leadId }),
      { deduplication: { id: leadId } }
    );

    const send = vi.fn().mockResolvedValue(Response.json({ status: 'sent' }));
    vi.stubGlobal('fetch', send);
    await Promise.all([
      campaignLeadConfirmationJob.config.handler!(context),
      campaignLeadConfirmationJob.config.handler!(context),
    ]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      directMessagesUrl,
      expect.objectContaining({
        method: 'POST',
        redirect: 'error',
      })
    );
    expect(
      new Headers(send.mock.calls[0]?.[1].headers).get('x-internal-token')
    ).toBe(productionConfig.INTERNAL_TOKEN);
    expect((await CampaignLead.findById(leadId).orFail()).whatsappStatus).toBe(
      'sent'
    );
  });

  it('does not automatically retry a WhatsApp send with an uncertain outcome', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const lead = await CampaignLead.create({
      campaign: CAMPAIGN,
      name: 'Lead',
      whatsapp: '5511999990000',
    });
    const leadId = lead._id.toString();
    const context = {
      app,
      manager: app.manager,
      job: { data: { leadId } } as Job,
    };
    const send = vi
      .fn()
      .mockRejectedValue(new Error('Simulated transport timeout'));
    vi.stubGlobal('fetch', send);

    await campaignLeadConfirmationJob.config.handler!(context);
    await campaignLeadConfirmationRecoveryJob.config.handler!(context);
    expect(send).toHaveBeenCalledTimes(1);
    expect((await CampaignLead.findById(leadId).orFail()).whatsappStatus).toBe(
      'uncertain'
    );
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('reconciles an acknowledged send after a worker stops without sending again', async () => {
    app.config.COMMUNICATIONS_URL = communicationsUrl;
    const [acknowledged, unknown] = await CampaignLead.create([
      {
        campaign: CAMPAIGN,
        name: 'Acknowledged',
        whatsapp: '5511999990000',
        whatsappStatus: 'sending',
        whatsappAttemptedAt: new Date(Date.now() - 6 * 60_000),
      },
      {
        campaign: CAMPAIGN,
        name: 'Unknown',
        whatsapp: '5511999990001',
        whatsappStatus: 'uncertain',
        whatsappAttemptedAt: new Date(Date.now() - 6 * 60_000),
      },
    ]);
    const check = vi.fn(async (endpoint: string, _options: RequestInit) =>
      Response.json({
        status: new URL(endpoint).pathname.endsWith(
          acknowledged!._id.toString()
        )
          ? 'sent'
          : 'unknown',
      })
    );
    vi.stubGlobal('fetch', check);
    const context = { app, manager: app.manager, job: {} as Job };
    await campaignLeadConfirmationRecoveryJob.config.handler!(context);
    expect(check).toHaveBeenCalledWith(
      `${directMessagesUrl}/shirt-confirmation-${acknowledged!._id}`,
      expect.anything()
    );
    expect(
      new Headers(check.mock.calls[0]?.[1].headers).get('x-internal-token')
    ).toBe(productionConfig.INTERNAL_TOKEN);
    expect(
      check.mock.calls.map(([, options]) =>
        new Headers(options.headers).get('global-trace-id')
      )
    ).toEqual(
      expect.arrayContaining([
        acknowledged!._id.toString(),
        unknown!._id.toString(),
      ])
    );
    expect(
      (await CampaignLead.findById(acknowledged!._id).orFail()).whatsappStatus
    ).toBe('sent');
    expect(
      (await CampaignLead.findById(unknown!._id).orFail()).whatsappStatus
    ).toBe('uncertain');
    await campaignLeadConfirmationRecoveryJob.config.handler!(context);
    expect(check).toHaveBeenCalledTimes(2);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('fails both jobs without retrying when the Communications URL is missing', async () => {
    const lead = await CampaignLead.create({
      campaign: CAMPAIGN,
      name: 'Lead Teste',
      whatsapp: '5511999990000',
    });
    const context = {
      app,
      manager: app.manager,
      job: { data: { leadId: lead._id.toString() } } as Job,
    };
    const send = vi.fn();
    vi.stubGlobal('fetch', send);

    for (const { config } of [
      campaignLeadConfirmationJob,
      campaignLeadConfirmationRecoveryJob,
    ]) {
      await expect(config.handler!(context)).rejects.toMatchObject({
        name: 'UnrecoverableError',
        message: 'COMMUNICATIONS_URL is not configured',
      });
    }
    expect(send).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(
      (await CampaignLead.findById(lead._id).orFail()).whatsappStatus
    ).toBe('pending');
  });

  it.each([
    [429, 'COM0017'],
    [401, 'COM0012'],
  ])(
    'keeps the lead pending on a known pre-send rejection (%i)',
    async (status, code) => {
      app.config.COMMUNICATIONS_URL = communicationsUrl;
      const lead = await CampaignLead.create({
        campaign: CAMPAIGN,
        name: 'Lead',
        whatsapp: '5511999990000',
      });
      const leadId = lead._id.toString();
      const context = {
        app,
        manager: app.manager,
        job: { data: { leadId } } as Job,
      };
      const send = vi
        .fn()
        .mockResolvedValue(Response.json({ code }, { status }));
      vi.stubGlobal('fetch', send);

      app.config.COMMUNICATIONS_URL = communicationsUrl;
      await campaignLeadConfirmationJob.config.handler!(context);
      expect(send).toHaveBeenCalledTimes(1);
      expect(
        (await CampaignLead.findById(leadId).orFail()).whatsappStatus
      ).toBe('pending');
    }
  );
});
