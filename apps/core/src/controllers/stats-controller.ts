import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import {
  statsClassesResponseSchema,
  statsCoursesResponseSchema,
  statsListQuerySchema,
  statsOverviewResponseSchema,
  statsSeasonQuerySchema,
  statsSubjectsResponseSchema,
  statsUsageResponseSchema,
} from '@/schemas/v2/stats.js';
import { StatsService } from '@/services/stats-service.js';

export const statsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const statsService = new StatsService(request.context);
      const result = await statsService.getUsage(request.query.season);

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: statsSeasonQuerySchema,
      response: { 200: statsUsageResponseSchema },
    },
    url: '/stats/usage',
  });

  app.route({
    handler: async (request, reply) => {
      const statsService = new StatsService(request.context);
      const result = await statsService.getOverview(request.query.season);

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: statsSeasonQuerySchema,
      response: { 200: statsOverviewResponseSchema },
    },
    url: '/stats/overview',
  });

  app.route({
    handler: async (request, reply) => {
      const statsService = new StatsService(request.context);
      const result = await statsService.listClasses(request.query);

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: statsListQuerySchema,
      response: { 200: statsClassesResponseSchema },
    },
    url: '/stats/classes',
  });

  app.route({
    handler: async (request, reply) => {
      const statsService = new StatsService(request.context);
      const result = await statsService.listSubjects(request.query);

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: statsListQuerySchema,
      response: { 200: statsSubjectsResponseSchema },
    },
    url: '/stats/subjects',
  });

  app.route({
    handler: async (request, reply) => {
      const statsService = new StatsService(request.context);
      const result = await statsService.listCourses(request.query);

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: statsListQuerySchema,
      response: { 200: statsCoursesResponseSchema },
    },
    url: '/stats/courses',
  });
};
