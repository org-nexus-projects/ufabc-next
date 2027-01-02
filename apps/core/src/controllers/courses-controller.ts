import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireAuth } from '@/middlewares/auth.js';
import { courseListResponseSchema } from '@/schemas/courses.js';
import { CoursesService } from '@/services/courses-service.js';

export const coursesController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const coursesService = new CoursesService(request.context);
      const result = await coursesService.listCourses();

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      response: { 200: courseListResponseSchema },
    },
    url: '/courses',
  });
};
