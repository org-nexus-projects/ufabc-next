import { randomInt, randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '@/app.js';
import { HistoryModel } from '@/models/History.js';

let stack: TestStack;
let app: FastifyInstance;

describe('GET /courseStats/history', () => {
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

  it('lists the terms of a history saved without CP', async () => {
    const ra = randomInt(1, 1_000_000_000);
    const term = {
      accumulated_credits: 20,
      ca_acumulado: 3,
      ca_quad: 3,
      cr_acumulado: 2.5,
      cr_quad: 2.5,
      percentage_approved: 1,
      period_credits: 20,
    };
    await HistoryModel.create({
      coefficients: { 2025: { 1: term, 2: { ...term, cp_acumulado: 0.2 } } },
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
    const token = app.jwt.sign({ _id: randomUUID(), permissions: [], ra });

    const response = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'GET',
      url: '/courseStats/history',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { ...term, quad: 1, season: '2025:1', year: 2025 },
      { ...term, cp_acumulado: 0.2, quad: 2, season: '2025:2', year: 2025 },
    ]);
  });
});
