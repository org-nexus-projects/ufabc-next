import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireAuth } from '@/hooks/auth.js';
import { courseListResponseSchema } from '@/schemas/v2/courses.js';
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
