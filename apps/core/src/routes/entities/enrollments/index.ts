import { currentQuad } from '@next/utils';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireAuth } from '@/hooks/auth.js';
import { listUserEnrollments } from '@/schemas/entities/enrollments.js';

import {
  findComment,
  findOne,
  listByRa,
  listWithComponents,
} from './service.js';

const plugin: FastifyPluginAsyncZod = async (app) => {
  app.addHook('preHandler', requireAuth);
  app.get('/', { schema: listUserEnrollments }, async ({ user }) => {
    const userEnrollments = await listByRa(user.ra);
    return userEnrollments;
  });

  app.get('/wpp', async ({ user, query }, reply) => {
    const { season } = query as {
      season?: ReturnType<typeof currentQuad>;
    };

    const actualSeason = season ?? currentQuad();

    if (!user.ra) {
      return reply.badRequest('Invalid ra');
    }

    const wppEnrollments = await listWithComponents(user.ra, actualSeason);
    return wppEnrollments;
  });

  app.get('/:enrollmentId', async (request, reply) => {
    const { enrollmentId } = request.params as { enrollmentId: string };
    const enrollment = await findOne(enrollmentId, request.user.ra);

    if (!enrollment) {
      return reply.badRequest('Enrollment not found');
    }

    const comments = await findComment(enrollmentId);

    if (!comments) {
      return reply.badRequest('No comments were found');
    }

    comments.forEach((c) => {
      // @ts-expect-error for now
      enrollment[c.type].comment = c;
    });

    const { ra, ...res } = enrollment;
    return res;
  });
};

export default plugin;
