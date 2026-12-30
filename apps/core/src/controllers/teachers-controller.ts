import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireAuth } from '@/hooks/auth.js';
import { studentAuth } from '@/hooks/student-auth.js';
import {
  searchTeachersQuerySchema,
  searchTeachersResponseSchema,
  teacherParamsSchema,
  teacherReviewsResponseSchema,
} from '@/schemas/v2/teachers.js';
import { TeachersService } from '@/services/teachers-service.js';

export const teachersController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const teachersService = new TeachersService(request.context);
      const result = await teachersService.search(request.query.q);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      querystring: searchTeachersQuerySchema,
      response: { 200: searchTeachersResponseSchema },
    },
    url: '/teachers',
  });

  app.route({
    handler: async (request, reply) => {
      const teachersService = new TeachersService(request.context);
      const result = await teachersService.findReviews(
        request.params.teacherId
      );

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      params: teacherParamsSchema,
      response: { 200: teacherReviewsResponseSchema },
    },
    url: '/teachers/:teacherId/reviews',
  });

  app.route({
    handler: async (request, reply) => {
      const teachersService = new TeachersService(request.context);
      const result = await teachersService.findReviews(
        request.params.teacherId
      );

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [studentAuth],
    schema: {
      params: teacherParamsSchema,
      response: { 200: teacherReviewsResponseSchema },
    },
    url: '/student/teachers/:teacherId/reviews',
  });
};
