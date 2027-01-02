import { randomUUID } from 'node:crypto';

import { fastify } from 'fastify';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { RedisConnector } from '@/connectors/redis.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import type { UfabcParserComponent } from '@/connectors/ufabc-parser.js';
import { COMPONENT_OFFERS_CACHE_TTL } from '@/constants.js';
import { componentsController } from '@/controllers/components-controller.js';
import contextPlugin from '@/plugins/custom/context.js';
import configPlugin from '@/plugins/external/config.js';
import zodPlugin from '@/plugins/external/zod.js';
import errorHandlerPlugin from '@/plugins/v2/error-handler.js';
import { setupV2Routes } from '@/plugins/v2/setup.js';
import { jobManager } from '@/utils/job-manager.js';

const SEASON = '2027:1';
const CACHE_KEY = `list:component-offers:${SEASON}`;

function buildParserComponent(): UfabcParserComponent {
  return {
    alternateUfabcComponentId: null,
    campus: 'sa',
    componentClass: 'A1',
    componentKey: randomUUID(),
    courses: [{ UFCourseId: 74, category: 'mandatory', name: 'Curso' }],
    credits: 4,
    freshmanVacancies: 10,
    highDemand: false,
    name: 'Disciplina de teste',
    season: SEASON,
    shift: 'morning',
    subjectKey: randomUUID(),
    teachers: [{ isSecondary: false, name: 'Docente', role: 'professor' }],
    timetable: [
      {
        classroomCode: null,
        dayOfTheWeek: 'monday',
        endTime: '10:00',
        frequency: null,
        periodicity: 'weekly',
        scheduleType: null,
        startTime: '08:00',
        unparsed: null,
      },
    ],
    tpi: { individual: 4, practice: 0, theory: 4 },
    ufClassroomCode: 'NA1TST0001-24SA',
    ufComponentCode: 'TST0001-24',
    ufComponentId: 1234,
    vacancies: 40,
    veteranVacancies: 30,
  };
}

describe('GET /v2/components/offers', () => {
  const app = fastify();

  beforeAll(async () => {
    jobManager.register({} as never);
    await app.register(configPlugin);
    await app.register(zodPlugin);
    await app.register(contextPlugin);
    await app.register(errorHandlerPlugin);
    await setupV2Routes(app, [componentsController]);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns every parser field and caches the list', async () => {
    const component = buildParserComponent();
    vi.spyOn(RedisConnector.prototype, 'getJSON').mockResolvedValue(null);
    const setJSON = vi
      .spyOn(RedisConnector.prototype, 'setJSON')
      .mockResolvedValue('OK');
    const getComponentsBySeason = vi
      .spyOn(UfabcParserConnector.prototype, 'getComponentsBySeason')
      .mockResolvedValue([component]);

    const response = await app.inject({
      method: 'GET',
      query: { season: SEASON },
      url: '/v2/components/offers',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([component]);
    expect(getComponentsBySeason).toHaveBeenCalledWith(SEASON);
    expect(setJSON).toHaveBeenCalledWith(
      CACHE_KEY,
      [component],
      COMPONENT_OFFERS_CACHE_TTL
    );
  });

  it('returns the cached list without calling the parser', async () => {
    const component = buildParserComponent();
    vi.spyOn(RedisConnector.prototype, 'getJSON').mockResolvedValue([
      component,
    ]);
    const getComponentsBySeason = vi.spyOn(
      UfabcParserConnector.prototype,
      'getComponentsBySeason'
    );

    const response = await app.inject({
      method: 'GET',
      query: { season: SEASON },
      url: '/v2/components/offers',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([component]);
    expect(getComponentsBySeason).not.toHaveBeenCalled();
  });

  it.each(['2027', '2027:4', '2027:1:extra', ''])(
    'rejects the season "%s"',
    async (season) => {
      const response = await app.inject({
        method: 'GET',
        query: { season },
        url: '/v2/components/offers',
      });

      expect(response.statusCode).toBe(400);
    }
  );
});
