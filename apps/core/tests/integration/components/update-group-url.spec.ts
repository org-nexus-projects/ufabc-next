import { randomInt, randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
} from 'vitest';

import { buildApp } from '@/app.js';
import { Config } from '@/config.js';
import { ComponentModel } from '@/models/Component.js';
import { SubjectModel } from '@/models/Subject.js';

const SEASON = '2033:1';

let stack: TestStack;
let app: FastifyInstance;

async function createComponent(overrides: Record<string, unknown> = {}) {
  const subject = await SubjectModel.create({
    creditos: 4,
    name: 'Group URL Subject',
    search: 'Group URL Subject',
    uf_subject_code: [`GRP${randomInt(1000, 9999)}`],
  });

  const originKey = `origin-${randomUUID()}`;
  const component = await ComponentModel.create({
    campus: 'sbc',
    codigo: 'GRP001-A',
    disciplina: 'Group URL Subject',
    groupURL: null,
    origin_key: originKey,
    quad: 1,
    season: SEASON,
    subject: subject._id,
    turma: 'A',
    turno: 'diurno',
    uf_cod_turma: 'GRP001-A',
    vagas: 40,
    year: 2033,
    ...overrides,
  });

  onTestFinished(async () => {
    await ComponentModel.deleteOne({ _id: component._id });
    await SubjectModel.deleteOne({ _id: subject._id });
  });

  return { component, originKey };
}

describe('PATCH /v2/components/update-group-urls/:originKey', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await stack.stop();
  });

  it('rejects requests without the internal token', async () => {
    const { originKey } = await createComponent();

    const response = await app.inject({
      method: 'PATCH',
      payload: { groupURL: 'https://chat.whatsapp.com/test' },
      query: { season: SEASON },
      url: `/v2/components/update-group-urls/${originKey}`,
    });

    expect(response.statusCode).toBe(401);
  });

  it('updates and clears the component group URL', async () => {
    const { originKey } = await createComponent();
    const groupURL = `https://chat.whatsapp.com/${randomUUID()}`;

    const updateResponse = await app.inject({
      headers: { 'x-internal-token': Config.INTERNAL_TOKEN },
      method: 'PATCH',
      payload: { groupURL },
      query: { season: SEASON },
      url: `/v2/components/update-group-urls/${originKey}`,
    });

    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.json()).toEqual({
      groupURL,
      message: 'GroupURL updated successfully',
      originKey,
      season: SEASON,
    });

    const updated = await ComponentModel.findOne({
      origin_key: originKey,
      season: SEASON,
    }).lean();
    expect(updated?.groupURL).toBe(groupURL);

    const clearResponse = await app.inject({
      headers: { 'x-internal-token': Config.INTERNAL_TOKEN },
      method: 'PATCH',
      payload: { groupURL: null },
      query: { season: SEASON },
      url: `/v2/components/update-group-urls/${originKey}`,
    });

    expect(clearResponse.statusCode).toBe(200);
    expect(clearResponse.json()).toEqual({
      groupURL: null,
      message: 'GroupURL updated successfully',
      originKey,
      season: SEASON,
    });

    const cleared = await ComponentModel.findOne({
      origin_key: originKey,
      season: SEASON,
    }).lean();
    expect(cleared?.groupURL).toBeNull();
  });

  it('accepts the same group URL again', async () => {
    const groupURL = `https://chat.whatsapp.com/${randomUUID()}`;
    const { originKey } = await createComponent({ groupURL });

    const response = await app.inject({
      headers: { 'x-internal-token': Config.INTERNAL_TOKEN },
      method: 'PATCH',
      payload: { groupURL },
      query: { season: SEASON },
      url: `/v2/components/update-group-urls/${originKey}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      groupURL,
      message: 'GroupURL updated successfully',
      originKey,
      season: SEASON,
    });
  });

  it('returns not found for an unknown component', async () => {
    const response = await app.inject({
      headers: { 'x-internal-token': Config.INTERNAL_TOKEN },
      method: 'PATCH',
      payload: { groupURL: 'https://chat.whatsapp.com/missing' },
      query: { season: SEASON },
      url: `/v2/components/update-group-urls/${randomUUID()}`,
    });

    expect(response.statusCode).toBe(404);
  });
});
