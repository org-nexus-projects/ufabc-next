import { randomInt, randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import { lastQuad } from '@next/utils';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '@/app.js';
import { GraduationModel } from '@/models/Graduation.js';
import { GraduationHistoryModel } from '@/models/GraduationHistory.js';
import { HistoryModel } from '@/models/History.js';

let stack: TestStack;
let app: FastifyInstance;

const term = {
  accumulated_credits: 20,
  ca_acumulado: 3,
  ca_quad: 3,
  cr_acumulado: 2.5,
  cr_quad: 2.5,
  percentage_approved: 1,
  period_credits: 20,
};

function signToken(ra: number) {
  return app.jwt.sign({ _id: randomUUID(), permissions: [], ra });
}

describe('Histories v2', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await stack.stop();
  });

  it('requires authentication', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/v2/histories/coefficients',
    });

    expect(response.statusCode).toBe(401);
  });

  it('lists the terms of the latest history without CP', async () => {
    const ra = randomInt(1, 1_000_000_000);
    await HistoryModel.create({
      coefficients: {
        2025: {
          1: term,
          2: { ...term, cp_acumulado: 0.2 },
        },
      },
      curso: 'Course Test',
      disciplinas: [
        {
          ano: 2025,
          categoria: 'Obrigatória',
          codigo: 'TEST101',
          conceito: 'A',
          creditos: 4,
          disciplina: 'Subject Test',
          periodo: '1',
          situacao: 'Aprovado',
          turma: 'A1',
        },
      ],
      grade: '2025',
      ra,
    });

    const response = await app.inject({
      headers: { authorization: `Bearer ${signToken(ra)}` },
      method: 'GET',
      url: '/v2/histories/coefficients',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { ...term, quad: 1, season: '2025:1', year: 2025 },
      { ...term, cp_acumulado: 0.2, quad: 2, season: '2025:2', year: 2025 },
    ]);
  });

  it('calculates coefficients when the history has none stored', async () => {
    const ra = randomInt(1, 1_000_000_000);
    await GraduationModel.create({
      credits_total: 4,
      curso: 'Course Test',
      free_credits_number: 0,
      grade: '2025',
      limited_credits_number: 0,
      mandatory_credits_number: 4,
    });
    await HistoryModel.create({
      curso: 'Course Test',
      disciplinas: [
        {
          ano: 2025,
          categoria: 'Obrigatória',
          codigo: 'TEST104',
          conceito: 'A',
          creditos: 4,
          disciplina: 'Subject Test',
          periodo: '1',
          situacao: 'Aprovado',
          turma: 'A1',
        },
      ],
      grade: '2025',
      ra,
    });

    const response = await app.inject({
      headers: { authorization: `Bearer ${signToken(ra)}` },
      method: 'GET',
      url: '/v2/histories/coefficients',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        accumulated_credits: 4,
        ca_acumulado: 4,
        ca_quad: 4,
        cp_acumulado: 1,
        cr_acumulado: 4,
        cr_quad: 4,
        percentage_approved: 1,
        period_credits: 4,
        quad: 1,
        season: '2025:1',
        year: 2025,
      },
    ]);
  });

  it('returns 404 when the user has no history', async () => {
    const response = await app.inject({
      headers: {
        authorization: `Bearer ${signToken(randomInt(1, 1_000_000))}`,
      },
      method: 'GET',
      url: '/v2/histories/coefficients',
    });

    expect(response.statusCode).toBe(404);
  });

  it('returns coefficient distribution buckets by type', async () => {
    const { year, quad } = lastQuad();
    const ra = randomInt(1, 1_000_000_000);
    const distributionTerm = { ...term, cp_acumulado: 0.5 };
    await HistoryModel.create({
      coefficients: {
        [year]: {
          [quad]: distributionTerm,
        },
      },
      curso: 'Course Test',
      disciplinas: [
        {
          ano: year,
          categoria: 'Obrigatória',
          codigo: 'TEST102',
          conceito: 'A',
          creditos: 4,
          disciplina: 'Subject Test',
          periodo: String(quad),
          situacao: 'Aprovado',
          turma: 'A1',
        },
      ],
      grade: '2025',
      ra,
    });

    const crResponse = await app.inject({
      headers: { authorization: `Bearer ${signToken(ra)}` },
      method: 'GET',
      query: { type: 'cr' },
      url: '/v2/histories/distribution',
    });

    expect(crResponse.statusCode).toBe(200);
    const buckets = crResponse.json();
    expect(Array.isArray(buckets)).toBe(true);
    expect(buckets[0]).toEqual({
      _id: expect.any(String),
      total: expect.any(Number),
    });
    expect(Object.keys(buckets[0])).toEqual(['_id', 'total']);
    expect(
      buckets.find((bucket: { _id: string }) => bucket._id === '2.60')
    ).toBeDefined();

    const cpResponse = await app.inject({
      headers: { authorization: `Bearer ${signToken(ra)}` },
      method: 'GET',
      query: { type: 'cp' },
      url: '/v2/histories/distribution',
    });

    expect(cpResponse.statusCode).toBe(200);
    expect(
      cpResponse.json().find((bucket: { _id: string }) => bucket._id === '0.60')
    ).toBeDefined();

    const caResponse = await app.inject({
      headers: { authorization: `Bearer ${signToken(ra)}` },
      method: 'GET',
      query: { type: 'ca' },
      url: '/v2/histories/distribution',
    });

    expect(caResponse.statusCode).toBe(200);
    expect(
      caResponse.json().find((bucket: { _id: string }) => bucket._id === '3.10')
    ).toBeDefined();

    const invalidResponse = await app.inject({
      headers: { authorization: `Bearer ${signToken(ra)}` },
      method: 'GET',
      query: { type: 'invalid' },
      url: '/v2/histories/distribution',
    });

    expect(invalidResponse.statusCode).toBe(400);
  });

  it('returns trimmed graduation histories', async () => {
    const ra = randomInt(1, 1_000_000_000);
    await GraduationHistoryModel.create({
      coefficients: { 2025: { 1: term } },
      curso: 'Course Test',
      disciplinas: [
        {
          ano: 2025,
          categoria: 'Obrigatória',
          codigo: 'TEST103',
          conceito: 'A',
          creditos: 4,
          disciplina: 'Subject Test',
          periodo: '1',
          situacao: 'Aprovado',
        },
      ],
      grade: '2025',
      graduation: new Types.ObjectId(),
      ra,
    });

    const response = await app.inject({
      headers: { authorization: `Bearer ${signToken(ra)}` },
      method: 'GET',
      url: '/v2/histories/graduations',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      docs: [
        {
          coefficients: { 2025: { 1: term } },
          curso: 'Course Test',
          entryPeriod: null,
          grade: '2025',
          shift: null,
        },
      ],
    });
  });

  it('returns an empty list when the user has no graduation histories', async () => {
    const response = await app.inject({
      headers: {
        authorization: `Bearer ${signToken(randomInt(1, 1_000_000))}`,
      },
      method: 'GET',
      url: '/v2/histories/graduations',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ docs: [] });
  });
});
