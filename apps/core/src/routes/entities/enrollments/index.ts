import type { FastifyPluginAsyncZodOpenApi } from 'fastify-zod-openapi';

import { currentQuad } from '@next/utils';

import { listUserEnrollments } from '@/schemas/entities/enrollments.js';
import { getUserRas } from '@/utils/user-ras.js';

import {
  findComment,
  findOne,
  listByRa,
  listWithComponents,
} from './service.js';

const plugin: FastifyPluginAsyncZodOpenApi = async (app) => {
  app.get('/', { schema: listUserEnrollments }, async ({ user }) => {
    const userRas = await getUserRas(user._id, user.ra);
    const userEnrollments = await listByRa(userRas);
    return userEnrollments;
  });

  app.get('/wpp', async ({ user, query }, reply) => {
    const { season, ra } = query as {
      season?: ReturnType<typeof currentQuad>;
      ra?: string;
    };

    const actualSeason = season ?? currentQuad();

    const userRas = await getUserRas(user._id, user.ra);
    let targetRa = user.ra;
    if (ra !== undefined) {
      targetRa = Number(ra);
    }

    if (Number.isNaN(targetRa)) {
      return reply.badRequest('Invalid ra');
    }

    if (targetRa === null || !userRas.includes(targetRa)) {
      return reply.forbidden();
    }

    const wppEnrollments = await listWithComponents(targetRa, actualSeason);
    return wppEnrollments;
  });

  app.get('/:enrollmentId', async (request, reply) => {
    const { enrollmentId } = request.params as { enrollmentId: string };
    const userRas = await getUserRas(request.user._id, request.user.ra);
    const enrollment = await findOne(enrollmentId, userRas);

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
