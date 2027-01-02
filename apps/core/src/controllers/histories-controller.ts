import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireAuth } from '@/middlewares/auth.js';
import {
  coefficientDistributionResponseSchema,
  coefficientHistoryResponseSchema,
  graduationHistoryListResponseSchema,
  historyDistributionQuerySchema,
} from '@/schemas/histories.js';
import { HistoriesService } from '@/services/histories-service.js';

export const historiesController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const historiesService = new HistoriesService(request.context);
      const result = await historiesService.listCoefficients(request.user.ra);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      response: { 200: coefficientHistoryResponseSchema },
    },
    url: '/histories/coefficients',
  });

  app.route({
    handler: async (request, reply) => {
      const historiesService = new HistoriesService(request.context);
      const result = await historiesService.getDistribution(request.query.type);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      querystring: historyDistributionQuerySchema,
      response: { 200: coefficientDistributionResponseSchema },
    },
    url: '/histories/distribution',
  });

  app.route({
    handler: async (request, reply) => {
      const historiesService = new HistoriesService(request.context);
      const result = await historiesService.listGraduations(request.user.ra);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      response: { 200: graduationHistoryListResponseSchema },
    },
    url: '/histories/graduations',
  });
};
