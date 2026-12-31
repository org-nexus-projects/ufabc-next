import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireAuth } from '@/hooks/auth.js';
import {
  coefficientHistoryResponseSchema,
  crDistributionResponseSchema,
  graduationHistoryListResponseSchema,
} from '@/schemas/v2/performance.js';
import { PerformanceService } from '@/services/performance-service.js';

export const performanceController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const performanceService = new PerformanceService(request.context);
      const result = await performanceService.listCoefficients(request.user.ra);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      response: { 200: coefficientHistoryResponseSchema },
    },
    url: '/performance/coefficients',
  });

  app.route({
    handler: async (request, reply) => {
      const performanceService = new PerformanceService(request.context);
      const result = await performanceService.getCrDistribution();

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      response: { 200: crDistributionResponseSchema },
    },
    url: '/performance/cr-distribution',
  });

  app.route({
    handler: async (request, reply) => {
      const performanceService = new PerformanceService(request.context);
      const result = await performanceService.listGraduations(request.user.ra);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      response: { 200: graduationHistoryListResponseSchema },
    },
    url: '/performance/graduations',
  });
};
