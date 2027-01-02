import { randomUUID } from 'node:crypto';

import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { buildApp } from '../../../src/app.js';
import { UfabcParserConnector } from '../../../src/connectors/ufabc-parser.js';
import { createComponentJob } from '../../../src/jobs/components-processing.js';
import { ComponentModel } from '../../../src/models/Component.js';
import { SubjectModel } from '../../../src/models/Subject.js';

// Config reads the environment on import, before any test hook runs
vi.hoisted(() => {
  process.env.NEXT_JOBS_ENABLED = 'false';
});

type ComponentJobContext = {
  globalTraceId: string;
  job: { data: { data: { componentKey: string } } };
};

type ComponentFields = {
  credits: number;
  name: string;
  ufComponentCode: string;
};

let app: FastifyInstance;

async function runComponentJob(fields: ComponentFields) {
  const componentKey = randomUUID();
  const component = {
    ...fields,
    campus: 'sa',
    componentClass: 'A1',
    componentKey,
    courses: [],
    season: '2025:1',
    shift: 'morning',
    teachers: [],
    tpi: { individual: 4, practice: 0, theory: 4 },
    ufClassroomCode: `DA1${fields.ufComponentCode}SA`,
    ufComponentId: 1,
    vacancies: 40,
  };
  vi.spyOn(
    UfabcParserConnector.prototype,
    'getComponentByKey'
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the spec only needs the fields the job reads.
  ).mockResolvedValue([component] as never);

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- config.handler is generic; the spec only needs the fields the job reads.
  const handler = createComponentJob.config.handler as unknown as (
    context: ComponentJobContext
  ) => Promise<unknown>;
  await handler({
    globalTraceId: randomUUID(),
    job: { data: { data: { componentKey } } },
  });

  return await ComponentModel.findOne({ origin_key: componentKey }).lean();
}

describe('components processing job', () => {
  beforeAll(async () => {
    app = fastify({ logger: false });
    await app.register(fp(buildApp));
    await app.ready();
    // Production has these unique indexes, but the model doesn't declare them
    await SubjectModel.collection.createIndex({ name: 1 }, { unique: true });
    await SubjectModel.collection.createIndex({ search: 1 }, { unique: true });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  beforeEach(async () => {
    await ComponentModel.deleteMany({});
    await SubjectModel.deleteMany({});
  });

  it('uses the subject that already has the code', async () => {
    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'Geografia Política',
      search: 'Geografia Politica',
      uf_subject_code: ['ESHR007'],
    });

    const component = await runComponentJob({
      credits: 4,
      name: 'Geopolítica',
      ufComponentCode: 'ESHR007-21',
    });

    expect(component?.subject).toEqual(subject._id);
    expect(component?.disciplina).toBe('Geografia Política');
    expect(await SubjectModel.countDocuments()).toBe(1);
  });

  it('adds the code to a subject with the same name and credits', async () => {
    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'Bases Matemáticas',
      search: 'Bases Matematicas',
      uf_subject_code: ['BIS0003'],
    });

    const component = await runComponentJob({
      credits: 4,
      name: 'BASES MATEMÁTICAS',
      ufComponentCode: 'BCN0402-15',
    });

    const updated = await SubjectModel.findById(subject._id).lean();
    expect(component?.subject).toEqual(subject._id);
    expect(updated?.uf_subject_code).toEqual(['BIS0003', 'BCN0402']);
  });

  it('adds the code to a subject with parentheses in the name', async () => {
    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'Estágio em Física (nível médio)',
      search: 'Estagio Em Fisica Nivel Medio',
      uf_subject_code: ['NHT3004'],
    });

    const component = await runComponentJob({
      credits: 4,
      name: 'Estágio em Física (nível médio)',
      ufComponentCode: 'NHLP004-22',
    });

    expect(component?.subject).toEqual(subject._id);
    expect(await SubjectModel.countDocuments()).toBe(1);
  });

  it('creates a subject when the names only share some words', async () => {
    const existing = await SubjectModel.create({
      creditos: 4,
      name: 'Trabalho de Conclusão de Curso de Biotecnologia',
      search: 'Trabalho De Conclusao De Curso De Biotecnologia',
      uf_subject_code: ['NHZ6014'],
    });

    const component = await runComponentJob({
      credits: 4,
      name: 'Fundamentos de Navegação Inercial e GNSS',
      ufComponentCode: 'ESAE010-23',
    });

    const unchanged = await SubjectModel.findById(existing._id).lean();
    expect(component?.disciplina).toBe(
      'Fundamentos de Navegação Inercial e GNSS'
    );
    expect(component?.subject).not.toEqual(existing._id);
    expect(unchanged?.uf_subject_code).toEqual(['NHZ6014']);
  });

  it('adds the code to a subject with the same name and other credits', async () => {
    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'bases matemáticas',
      search: 'Bases Matematicas',
      uf_subject_code: ['BIS0003'],
    });

    const component = await runComponentJob({
      credits: 2,
      name: 'Bases Matematicas',
      ufComponentCode: 'BCN0402-15',
    });

    const updated = await SubjectModel.findById(subject._id).lean();
    expect(component?.subject).toEqual(subject._id);
    expect(updated?.uf_subject_code).toEqual(['BIS0003', 'BCN0402']);
  });
});
