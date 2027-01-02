import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireAuth } from '@/middlewares/auth.js';
import {
  enrollmentListResponseSchema,
  enrollmentParamsSchema,
  enrollmentResponseSchema,
  userComponentListResponseSchema,
  userComponentsQuerySchema,
} from '@/schemas/enrollments.js';
import { EnrollmentsService } from '@/services/enrollments-service.js';

export const enrollmentsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const enrollmentsService = new EnrollmentsService(request.context);
      const result = await enrollmentsService.listEnrollments(request.user.ra);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      response: { 200: enrollmentListResponseSchema },
    },
    url: '/enrollments',
  });

  app.route({
    handler: async (request, reply) => {
      const enrollmentsService = new EnrollmentsService(request.context);
      const result = await enrollmentsService.listComponents(
        request.user.ra,
        request.query.season
      );

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      querystring: userComponentsQuerySchema,
      response: { 200: userComponentListResponseSchema },
    },
    url: '/enrollments/components',
  });

  app.route({
    handler: async (request, reply) => {
      const enrollmentsService = new EnrollmentsService(request.context);
      const result = await enrollmentsService.findEnrollment(
        request.user.ra,
        request.params.enrollmentId
      );

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      params: enrollmentParamsSchema,
      response: { 200: enrollmentResponseSchema },
    },
    url: '/enrollments/:enrollmentId',
  });
};
