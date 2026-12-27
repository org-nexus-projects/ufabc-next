import { calculateCoefficients } from '@next/utils';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import {
  UfabcParserConnector,
  type StudentCourseEntry,
} from '@/connectors/ufabc-parser.js';
import { UfabcParserError } from '@/errors/ufabc-parser.js';
import type { GraduationHistory } from '@/models/GraduationHistory.js';
import {
  gradesStatsSchema,
  userGradesSchema,
  userCoursesSchema,
} from '@/schemas/courseStats.js';

import {
  findLatestHistory,
  findOneGraduation,
  getCrDistribution,
  getGraduationHistory,
  StudentCourseEntryService,
} from './service.js';

const plugin: FastifyPluginAsyncZod = async (app) => {
  app.get('/grades', { schema: gradesStatsSchema }, async (request, reply) => {
    // TODO: discover why points is a 40 constant
    const POINTS = 40;
    const INTERVAL = 4 / POINTS;
    const rawDistribution = await getCrDistribution(POINTS, INTERVAL);
    const distributions = [];
    for (const distribution of rawDistribution) {
      distribution._id = distribution._id.toFixed(2);
      distribution.point = distribution.point.toFixed(2);
      distributions.push(distribution);
    }

    return distributions;
  });

  app.get('/history', { schema: userGradesSchema }, async ({ user }, reply) => {
    // This code is necessary for show data to performance page - get the coefficients from the last history
    // Example: users with BCT concluded and BCC in progress will have the BCC coefficients showed on the performance screen.
    const lastHistory = await findLatestHistory(user.ra);

    // Next step
    // Needs to add a querie to get the coefficients from the first historyGraduatiation and show that on the performance screen.
    // that already exists its this endpoint  `/graduation/histories`

    if (!lastHistory) {
      return reply.notFound('User History not found');
    }

    let graduation = null;
    if (lastHistory.curso && lastHistory.grade) {
      graduation = await findOneGraduation(
        lastHistory.curso,
        lastHistory.grade
      );
    }

    const coefficients =
      lastHistory.coefficients ||
      // @ts-ignore for now
      calculateCoefficients(lastHistory.disciplinas ?? [], graduation);
    const normalizedHistory = normalizeHistory(coefficients);

    return normalizedHistory;
  });

  app.get('/user/grades', async ({ user }) => {
    const userHistory = await getGraduationHistory(user.ra);
    if (userHistory.length === 0) {
      return null;
    }
    return { docs: userHistory };
  });

  app.get('/user/courses', { schema: userCoursesSchema }, async (request) => {
    const { user } = request;
    const histories = await getGraduationHistory(user.ra);

    let courses: StudentCourseEntry[] = [];
    try {
      const connector = new UfabcParserConnector(request.context);
      const overview = await connector.getStudentCourses(String(user.ra));
      courses = overview.courses;
    } catch (error) {
      const isMissingStudent =
        error instanceof UfabcParserError && error.code === 'UFP0015';
      if (!isMissingStudent) {
        request.log.warn(
          { error, ra: user.ra },
          'Could not read the student vínculos from the parser, using the stored histories'
        );
      }
    }

    return {
      ra: user.ra,
      courses: new StudentCourseEntryService().listEntries({
        courses,
        histories,
      }),
    };
  });
};

function normalizeHistory(history: GraduationHistory['coefficients']) {
  const total = [];

  for (const graduationYear of Object.keys(history)) {
    const graduationQuad = history[Number.parseInt(graduationYear)];

    for (const month of Object.keys(graduationQuad)) {
      total.push(
        // @ts-expect-error Ignore for now
        Object.assign(graduationQuad[Number.parseInt(month)], {
          season: `${graduationYear}:${month}`,
          quad: Number.parseInt(month),
          year: Number.parseInt(graduationYear),
        })
      );
    }
  }

  return total;
}

export default plugin;
