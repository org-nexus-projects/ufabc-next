import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { Types } from 'mongoose';

import { requireAuth } from '@/hooks/auth.js';
import { searchTeacherSchema } from '@/schemas/entities/teachers.js';

import {
  findOne,
  populateWithSubject,
  rawReviews,
  searchMany,
} from './service.js';

const plugin: FastifyPluginAsyncZod = async (app) => {
  app.addHook('preHandler', requireAuth);
  const teachersCache = app.cache<{}>();

  app.get('/search', { schema: searchTeacherSchema }, async (request) => {
    const { q } = request.query;

    const [searchResults] = await searchMany(q);

    return searchResults;
  });

  app.get('/reviews/:teacherId', async (request, reply) => {
    const { teacherId } = request.params as { teacherId: string };

    if (!teacherId) {
      return reply.badRequest('Missing SubjectId');
    }

    const cacheKey = `reviews:${teacherId.toString()}`;
    const cached = teachersCache.get(cacheKey);

    if (cached) {
      return cached;
    }

    const validTeacherId = new Types.ObjectId(teacherId);
    const stats = await rawReviews(validTeacherId);
    stats.forEach((s) => {
      s.cr_medio = s.numeric / s.amount;
    });

    const generalDistribution = stats
      .flatMap((stat) => stat.distribution)
      .reduce((acc, dist) => {
        if (!acc[dist.conceito]) {
          acc[dist.conceito] = [];
        }
        acc[dist.conceito].push(dist);
        return acc;
      }, {});

    const generalDistributions = Object.entries(generalDistribution).map(
      ([key, value]) => getMean(value as any, key)
    );

    const teacher = await findOne(teacherId);
    const populatedSubject = await populateWithSubject(stats);
    const resp = {
      teacher,
      general: {
        ...getMean(generalDistributions),
        distribution: generalDistributions,
      },
      specific: populatedSubject,
    };

    teachersCache.set(cacheKey, resp);

    return resp;
  });
};

function getMean(value: any[], key?: string): any {
  const count = value.reduce((sum, v) => sum + v.count, 0);
  const amount = value.reduce((sum, v) => sum + v.amount, 0);
  const eadCount = value.reduce((sum, v) => sum + v.eadCount, 0);
  const simpleSum = value
    .filter((v) => v.cr_medio != null)
    .reduce((sum, v) => sum + v.amount * v.cr_medio, 0);

  return {
    conceito: key,
    cr_medio: simpleSum / amount,
    cr_professor: value.reduce((sum, v) => sum + v.numericWeight, 0) / amount,
    count,
    eadCount,
    amount: amount,
    numeric: value.reduce((sum, v) => sum + v.numeric, 0),
    numericWeight: value.reduce((sum, v) => sum + v.numericWeight, 0),
    weight: 0, // Added to match the Distribution interface
  };
}

export default plugin;
