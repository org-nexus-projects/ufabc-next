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

const SEASON = '2034:1';
const OTHER_SEASON = '2034:2';

let stack: TestStack;
let app: FastifyInstance;

async function createComponent(overrides: Record<string, unknown> = {}) {
  const subject = await SubjectModel.create({
    creditos: 4,
    name: 'Group URLs Subject',
    search: 'Group URLs Subject',
    uf_subject_code: [`GUS${randomInt(1000, 9999)}`],
  });

  const originKey = `origin-${randomUUID()}`;
  const ufCodTurma = `GUS-${randomUUID()}`;
  const component = await ComponentModel.create({
    campus: 'sbc',
    codigo: 'GUS001-A',
    disciplina: 'Group URLs Subject',
    groupURL: null,
    origin_key: originKey,
    quad: 1,
    season: SEASON,
    subject: subject._id,
    turma: 'A',
    turno: 'diurno',
    uf_cod_turma: ufCodTurma,
    vagas: 40,
    year: 2034,
    ...overrides,
  });

  onTestFinished(async () => {
    await ComponentModel.deleteOne({ _id: component._id });
    await SubjectModel.deleteOne({ _id: subject._id });
  });

  return { component, ufCodTurma };
}

describe('GET /v2/components/group-urls', () => {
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
    const response = await app.inject({
      method: 'GET',
      query: { season: SEASON },
      url: '/v2/components/group-urls',
    });

    expect(response.statusCode).toBe(401);
  });

  it('returns only group urls for the requested season', async () => {
    const groupURL = `https://chat.whatsapp.com/${randomUUID()}`;
    const { ufCodTurma } = await createComponent({ groupURL });
    await createComponent({ groupURL: null });
    const otherGroupURL = `https://chat.whatsapp.com/${randomUUID()}`;
    await createComponent({ groupURL: otherGroupURL, season: OTHER_SEASON });

    const response = await app.inject({
      headers: { 'x-internal-token': Config.INTERNAL_TOKEN },
      method: 'GET',
      query: { season: SEASON },
      url: '/v2/components/group-urls',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        groupURL,
        uf_cod_turma: ufCodTurma,
      },
    ]);
  });
});
