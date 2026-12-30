import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireAuth } from '@/hooks/auth.js';
import { studentAuth } from '@/hooks/student-auth.js';
import {
  searchSubjectsQuerySchema,
  searchSubjectsResponseSchema,
  subjectParamsSchema,
  subjectReviewsResponseSchema,
} from '@/schemas/v2/subjects.js';
import { SubjectsService } from '@/services/subjects-service.js';

export const subjectsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const subjectsService = new SubjectsService(request.context);
      const result = await subjectsService.search(request.query.q);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      querystring: searchSubjectsQuerySchema,
      response: { 200: searchSubjectsResponseSchema },
    },
    url: '/subjects',
  });

  app.route({
    handler: async (request, reply) => {
      const subjectsService = new SubjectsService(request.context);
      const result = await subjectsService.findReviews(
        request.params.subjectId
      );

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      params: subjectParamsSchema,
      response: { 200: subjectReviewsResponseSchema },
    },
    url: '/subjects/:subjectId/reviews',
  });

  app.route({
    handler: async (request, reply) => {
      const subjectsService = new SubjectsService(request.context);
      const result = await subjectsService.findReviews(
        request.params.subjectId
      );

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [studentAuth],
    schema: {
      params: subjectParamsSchema,
      response: { 200: subjectReviewsResponseSchema },
    },
    url: '/student/subjects/:subjectId/reviews',
  });
};
